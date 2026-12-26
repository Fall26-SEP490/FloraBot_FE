import { chooseOption } from '../fixtures/select';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function fixture(page: Page, mode: 'data' | 'empty' | 'error' | 'slow' = 'data') {
  const writes: string[] = [];
  const jobs = [
    { id: 'job-a', shopName: 'Shop Hoa Dĩ An', status: 'SCHEDULED', kioskCode: 'K-DIAN-01' },
    { id: 'job-b', shopName: 'Shop Bình Thạnh', status: 'INSTALLING', kioskCode: 'K-BT-02' },
    { id: 'job-c', shopName: 'Shop đã bàn giao', status: 'ACTIVE', kioskCode: 'K-ACTIVE-03' },
  ].map((job) => ({
    ...job,
    installationAddress: '219 Nguyễn Văn Tăng, Thủ Đức',
    phone: '0901234567',
    contactEmail: 'test@example.test',
    scheduledDate: '2026-11-02',
    timeWindow: '09:00 - 12:00',
    latitude: 10.78,
    longitude: 106.69,
    reworkReason: null,
    technicianReport: null,
  }));
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (route.request().method() !== 'GET') {
      writes.push(path);
      return route.fulfill({ status: 400, json: {} });
    }
    if (path === '/api/auth/me')
      return route.fulfill({ json: { id: 'tech-ui', name: 'Kỹ thuật viên', role: 'TECHNICIAN' } });
    if (
      mode === 'slow' &&
      (path === '/api/staff/tasks' || path === '/api/staff/kiosk-installations')
    )
      await new Promise((resolve) => setTimeout(resolve, 1200));
    if (mode === 'error') return route.fulfill({ status: 503, json: { detail: 'Tạm gián đoạn' } });
    if (path === '/api/staff/tasks') {
      const items =
        mode === 'empty'
          ? []
          : [
              {
                id: 'task-a',
                kind: 'INCIDENT',
                status: 'ASSIGNED',
                version: 1,
                kioskId: 'kiosk-a',
                kioskName: 'Tủ Thủ Đức',
                address: '219 Nguyễn Văn Tăng',
                assigneeName: 'Kỹ thuật viên',
                instructions: 'Kiểm tra chốt cửa bị kẹt',
                report: null,
              },
            ];
      return route.fulfill({
        json: {
          items: url.searchParams.get('status') === 'COMPLETED' ? [] : items,
          page: 1,
          hasMore: false,
        },
      });
    }
    if (path === '/api/staff/kiosk-installations')
      return route.fulfill({ json: mode === 'empty' ? [] : jobs });
    if (path === '/api/staff/tasks/task-a')
      return route.fulfill({
        json: { kioskStatus: 'ONLINE', lastHeartbeatAt: null, history: [], hasMore: false },
      });
    if (path.endsWith('/evidence')) return route.fulfill({ json: [] });
    const job = jobs.find((item) => path === `/api/staff/kiosk-installations/${item.id}`);
    if (job) return route.fulfill({ json: job });
    return route.fulfill({ status: 404, json: {} });
  });
  return { writes };
}

test('Technician task filters fit the desktop and mobile toolbar', async ({ page }) => {
  await fixture(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/technician');

  const search = page.getByRole('searchbox', { name: 'Tìm công việc', exact: true });
  const kiosk = page.getByRole('combobox', { name: 'Kiosk', exact: true });
  const reload = page.getByRole('button', { name: 'Tải lại công việc', exact: true });
  const clear = page.getByRole('button', { name: 'Xóa bộ lọc công việc', exact: true });
  await search.fill('Thủ Đức');
  await chooseOption(kiosk, 'kiosk-a');
  await expect(kiosk).toContainText('Tủ Thủ Đức');
  await expect(clear).toBeVisible();

  const desktop = await Promise.all(
    [search, kiosk, reload, clear].map((control) => control.boundingBox()),
  );
  for (const [i, box] of desktop.entries()) {
    expect(box).not.toBeNull();
    expect(Math.abs(box!.y + box!.height - (desktop[0]!.y + desktop[0]!.height))).toBeLessThan(7);
    if (i > 0) expect(box!.x).toBeGreaterThan(desktop[i - 1]!.x + desktop[i - 1]!.width);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await Promise.all(
    [search, kiosk, reload, clear].map((control) => control.boundingBox()),
  );
  expect(mobile[1]!.y).toBeGreaterThan(mobile[0]!.y + mobile[0]!.height);
  expect(mobile[2]!.x).toBeGreaterThan(mobile[1]!.x + mobile[1]!.width);
  expect(mobile[3]!.x + mobile[3]!.width).toBeLessThanOrEqual(390);
  await clear.click();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(kiosk).toContainText('Tất cả kiosk');

  await expect(reload).toBeEnabled();
  const refreshed = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/staff/tasks',
  );
  await reload.click();
  await refreshed;
});

test('Technician opens the kiosk health tab and reads all four slots', async ({
  page,
}, testInfo) => {
  await fixture(page);
  await page.route('**/api/staff/kiosk-health', (route) =>
    route.fulfill({
      json: [
        { id: 'kiosk12', code: 'K-HCM-12', name: 'Kiosk 12', status: 'ONLINE' },
        { id: 'kiosk10', code: 'K-HCM-10', name: 'Kiosk 10', status: 'OFFLINE' },
      ],
    }),
  );
  await page.route('**/api/staff/kiosk-health/*', (route) => {
    const fresh = route.request().url().endsWith('/kiosk12');
    return route.fulfill({
      json: {
        kioskStatus: fresh ? 'ONLINE' : 'OFFLINE',
        isFresh: fresh,
        observedAt: new Date().toISOString(),
        slots: [1, 2, 3, 4].map((i) => ({
          slotCode: `S0${i}`,
          flowerDetected: i === 1,
          doorClosed: true,
          lastCycle: null,
        })),
      },
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/technician');
  await page.getByRole('link', { name: 'Sức khỏe kiosk' }).click();
  await expect(page).toHaveURL(/\/technician\/kiosk-health$/);
  await expect(page.getByRole('link', { name: 'Sức khỏe kiosk' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const panel = page.getByRole('region', { name: 'Sức khỏe thiết bị IoT' });
  for (const slot of ['S01', 'S02', 'S03', 'S04']) {
    await expect(panel.getByRole('heading', { name: `Ô ${slot}` })).toBeVisible();
  }
  expect(
    (await new AxeBuilder({ page }).include('.technician-kiosk-health').analyze()).violations,
  ).toEqual([]);
  await panel.screenshot({ path: testInfo.outputPath('kiosk-health-1440.png') });
  await page.setViewportSize({ width: 390, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await panel.screenshot({ path: testInfo.outputPath('kiosk-health-390.png') });
  await chooseOption(page.getByLabel('Kiosk được giao'), 'kiosk10');
  await expect(panel.getByText('Mất kết nối', { exact: false })).toBeVisible();
  await expect(panel.getByText('Phát hiện vật', { exact: true })).toHaveCount(0);
});

for (const width of [390, 1440]) {
  test(`Technical can distinguish a door timeout from stale readings at ${width}`, async ({
    page,
  }, testInfo) => {
    const { writes } = await fixture(page);
    let isFresh = true;
    const observedAt = new Date().toISOString();
    await page.route('**/api/staff/tasks/task-a/iot-health', (route) =>
      route.fulfill({
        json: {
          kioskStatus: 'ONLINE',
          observedAt,
          isFresh,
          slots: [
            {
              slotCode: 'S01',
              flowerDetected: false,
              doorClosed: true,
              lastCycle: 'OPEN_TIMEOUT',
              lastCycleAt: observedAt,
            },
          ],
        },
      }),
    );
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/technician');
    await page.locator('.technician-task-body > summary').click();
    await page.locator('.staff-task-details > summary').click();
    const panel = page.getByRole('region', { name: 'Sức khỏe thiết bị IoT' });
    await expect(panel.getByText('Không phát hiện vật')).toBeVisible();
    await expect(panel.getByText('Báo cửa đóng')).toBeVisible();
    await expect(panel.getByText(/hết thời gian chờ tín hiệu mở/)).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include('.staff-task-details').analyze()).violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await panel.screenshot({ path: testInfo.outputPath(`technician-iot-${width}.png`) });
    isFresh = false;
    await panel.getByRole('button', { name: 'Đọc lại tín hiệu' }).click();
    await expect(panel.getByText(/Đang chờ dữ liệu mới/)).toBeVisible();
    await expect(panel.getByText(/hết thời gian chờ tín hiệu mở/)).toHaveCount(0);
    expect(writes).toEqual([]);
  });

  test(`Technician work first, disclosure preserves draft at ${width}`, async ({
    page,
  }, testInfo) => {
    const { writes } = await fixture(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/technician');
    await expect(
      page.getByRole('heading', { name: 'Công việc kỹ thuật', exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('Tổng công việc', { exact: true })).toHaveCount(0);
    const disclosure = page.locator('.technician-task-body > summary');
    await expect(disclosure).toContainText('Bắt đầu công việc');
    await expect(page.getByRole('navigation', { name: 'Chọn trạng thái công việc' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Chỉ đường Google Maps' })).toHaveAttribute(
      'href',
      /google.com\/maps\/dir\/.*destination=/,
    );
    const initialAction = await disclosure.boundingBox();
    expect(initialAction!.y + initialAction!.height).toBeLessThanOrEqual(844);
    await disclosure.click();
    await page
      .getByLabel('Nội dung cập nhật', { exact: true })
      .fill('Tôi đã đến tủ để kiểm tra cửa.');
    await page.getByLabel('Tìm công việc trong trang', { exact: true }).fill('khong-co-tu-nay');
    await expect(page.getByText(/Không có công việc khớp tìm kiếm trong trang này/)).toBeVisible();
    await page.getByRole('button', { name: 'Xóa tìm kiếm', exact: true }).click();
    await disclosure.click();
    await disclosure.click();
    await expect(page.getByLabel('Nội dung cập nhật', { exact: true })).toHaveValue(
      'Tôi đã đến tủ để kiểm tra cửa.',
    );
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
    });
    await page.screenshot({
      path: testInfo.outputPath(`technician-tasks-${width}.png`),
      fullPage: true,
    });
    expect(
      await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        viewport: innerWidth,
        overflowing: [...document.querySelectorAll('main *')]
          .filter(
            (node) =>
              node.getBoundingClientRect().right > innerWidth + 1 &&
              node.getBoundingClientRect().width > 1,
          )
          .slice(0, 5)
          .map((node) => node.className),
      })),
    ).toMatchObject({ width, viewport: width });
    expect(writes).toEqual([]);
  });

  test(`Technician installation search, detail and draft at ${width}`, async ({
    page,
  }, testInfo) => {
    const { writes } = await fixture(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/technician/installations');
    await expect(page.getByRole('heading', { name: 'Lắp đặt kiosk', exact: true })).toBeVisible();
    await page.getByLabel('Tìm phiếu lắp đặt', { exact: true }).fill('binh thanh');
    await expect(page.locator('.tech-job-card')).toHaveCount(1);
    await page.getByRole('button', { name: /Shop Bình Thạnh/ }).click();
    await expect(page.locator('#job-detail-title')).toHaveText('Shop Bình Thạnh');
    const list = page.locator('.technician-list-pane');
    const detail = page.locator('.technician-detail-pane');
    if (width >= 1050) {
      await expect(list).toBeVisible();
      const left = await list.boundingBox();
      const right = await detail.boundingBox();
      expect(right!.x).toBeGreaterThanOrEqual(left!.x + left!.width);
      expect(Math.abs(left!.y - right!.y)).toBeLessThan(5);
    } else {
      await expect(list).toBeHidden();
    }
    await expect(page.getByLabel('Nội dung báo cáo chi tiết:')).toBeVisible();
    await page
      .getByLabel('Nội dung báo cáo chi tiết:')
      .fill('Đã đến hiện trường, đang kiểm tra nguồn điện.');
    {
      await page.getByRole('button', { name: 'Danh sách lắp đặt', exact: true }).click();
      await expect(page.locator('.technician-list-pane')).toBeFocused();
      await page.getByRole('button', { name: /Shop Bình Thạnh/ }).click();
      await expect(page.getByLabel('Nội dung báo cáo chi tiết:')).toHaveValue(
        'Đã đến hiện trường, đang kiểm tra nguồn điện.',
      );
    }
    await expect(
      page.getByRole('button', { name: 'Nộp báo cáo hoàn thành', exact: true }),
    ).toBeDisabled();
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
    });
    await page.screenshot({
      path: testInfo.outputPath(`technician-installations-${width}.png`),
      fullPage: true,
    });
    expect(
      await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        viewport: innerWidth,
        overflowing: [...document.querySelectorAll('main *')]
          .filter(
            (node) =>
              node.getBoundingClientRect().right > innerWidth + 1 &&
              node.getBoundingClientRect().width > 1,
          )
          .slice(0, 5)
          .map((node) => node.className),
      })),
    ).toMatchObject({ width, viewport: width });
    expect(writes).toEqual([]);
  });
}

for (const route of ['/technician', '/technician/installations']) {
  for (const mode of ['empty', 'error', 'slow'] as const) {
    test(`Technician ${mode} state ${route}`, async ({ page }) => {
      const { writes } = await fixture(page, mode);
      await page.goto(route);
      if (mode === 'empty')
        await expect(
          page.getByRole('heading', {
            name: route.endsWith('installations')
              ? 'Chưa có công việc lắp đặt nào'
              : 'Chưa có công việc',
            exact: true,
          }),
        ).toBeVisible();
      if (mode === 'error') {
        await expect(page.locator('main [role="alert"]').first()).toBeVisible();
        await expect(page.getByRole('button', { name: /Bắt đầu lắp đặt|Nộp báo cáo/ })).toHaveCount(
          0,
        );
      }
      if (mode === 'slow') {
        await expect(
          page
            .locator('main [role="status"]')
            .filter({ hasText: /Đang tải/ })
            .first(),
        ).toBeVisible();
        await expect(
          page.getByText(
            route.endsWith('installations') ? '3 / 3 phiếu được giao' : '1 công việc trong trang 1',
            { exact: false },
          ),
        ).toBeVisible();
      }
      expect(writes).toEqual([]);
    });
  }
}

for (const width of [390, 768, 1440]) {
  for (const status of ['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED', 'CANCELLED']) {
    test(`Technician drawer layout ${status} at ${width}`, async ({ page }, testInfo) => {
      await fixture(page);
      await page.setViewportSize({ width, height: 900 });
      await page.route('**/api/staff/tasks?*', (route) =>
        route.fulfill({
          json: {
            items: [
              {
                id: 'task-a',
                kind: 'INCIDENT',
                status,
                version: 1,
                kioskName: 'Kiosk HCM 14',
                address: '219 Nguyễn Văn Tăng',
                assigneeName: 'Kỹ thuật viên',
                instructions: 'Kiểm tra chốt cửa bị kẹt',
                report:
                  status === 'SUBMITTED' || status === 'COMPLETED'
                    ? 'Đã kiểm tra cửa và cảm biến.'
                    : null,
              },
            ],
            page: 1,
            hasMore: false,
          },
        }),
      );
      await page.route('**/api/staff/tasks/task-a/evidence?*', (route) =>
        route.fulfill({ json: { items: [], page: 1, hasMore: false } }),
      );
      await page.goto('/technician');
      await page.getByRole('button', { name: /công việc task-a/ }).click();
      const drawer = page.locator('.technician-task-detail-modal');
      await expect(drawer).toBeVisible();
      const content = drawer.locator(':scope > .staff-task-card');
      await expect(content).toHaveCSS('overflow-y', 'auto');
      await expect(content).toHaveCSS('display', 'block');
      await expect(drawer).toHaveCSS('display', 'flex');
      const bounds = await drawer.boundingBox();
      expect(bounds!.width).toBeLessThanOrEqual(width + 1);
      await expect(drawer.getByText('Kiểm tra chốt cửa bị kẹt', { exact: true })).toBeVisible();
      if (status === 'SUBMITTED' || status === 'COMPLETED') {
        await expect(
          drawer.getByRole('heading', {
            name:
              status === 'SUBMITTED' ? 'Nội dung báo cáo gửi duyệt' : 'Kết quả công việc đã duyệt',
          }),
        ).toBeVisible();
        await expect(drawer.getByText('Chưa có ảnh minh chứng.', { exact: true })).toBeVisible();
      } else {
        await drawer.locator('.staff-task-details > summary').click();
      }
      await expect(drawer.getByRole('button', { name: 'Lịch sử', exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(drawer.getByText('Chưa có lịch sử ở trang này.', { exact: true })).toBeVisible();
      await expect(drawer.getByText('Tình trạng tủ', { exact: true })).toHaveCount(0);
      await drawer.getByRole('button', { name: 'Thiết bị & cảm biến', exact: true }).click();
      await expect(drawer.getByText('Tình trạng tủ', { exact: true })).toBeVisible();
      await expect(drawer.getByText('Chưa có lịch sử ở trang này.', { exact: true })).toHaveCount(
        0,
      );
      await drawer.getByRole('button', { name: 'Lịch sử', exact: true }).click();
      if (status === 'SUBMITTED' && width === 768) {
        const accessibility = await new AxeBuilder({ page })
          .include('.technician-task-detail-modal')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze();
        expect(accessibility.violations).toEqual([]);
      }
      await page.mouse.move(0, 0);
      await page.screenshot({ path: testInfo.outputPath(`drawer-${status}-${width}.png`) });
      await page.keyboard.press('Escape');
      await expect(drawer).toHaveCount(0);
      await expect(page.getByRole('button', { name: /công việc task-a/ })).toBeFocused();
    });
  }
}

test('Evidence viewer stays centered over a scrolled Technician drawer', async ({ page }) => {
  await fixture(page);
  await page.route('**/api/staff/tasks/task-a/evidence?*', (route) =>
    route.fulfill({
      json: {
        items: [{ id: 'photo-a', createdAt: '2026-12-07T07:00:00Z' }],
        page: 1,
        hasMore: false,
      },
    }),
  );
  await page.route(/\/api\/staff\/tasks\/task-a\/evidence\/photo-a(?:\?.*)?$/, (route) =>
    new URL(route.request().url()).searchParams.has('retry')
      ? route.fulfill({
          contentType: 'image/png',
          body: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
            'base64',
          ),
        })
      : route.fulfill({ status: 503 }),
  );
  await page.goto('/technician');
  await page.getByRole('button', { name: /công việc task-a/ }).click();
  const drawer = page.locator('.technician-task-detail-modal');
  await drawer.locator('.staff-evidence > summary').click();
  await expect(drawer.getByText('Không thể tải ảnh.', { exact: true })).toBeVisible();
  await drawer.getByRole('button', { name: 'Thử lại', exact: true }).click();
  const photo = drawer.getByRole('button', { name: 'Xem lớn ảnh minh chứng 1', exact: true });
  await photo.scrollIntoViewIfNeeded();
  const thumbnail = await photo.boundingBox();
  const zoom = await photo.locator('.task-evidence-zoom').boundingBox();
  expect(zoom!.x).toBeGreaterThanOrEqual(thumbnail!.x);
  expect(zoom!.y).toBeGreaterThanOrEqual(thumbnail!.y);
  expect(zoom!.x + zoom!.width).toBeLessThanOrEqual(thumbnail!.x + thumbnail!.width + 1);
  expect(zoom!.y + zoom!.height).toBeLessThanOrEqual(thumbnail!.y + thumbnail!.height + 1);

  const scroll = await drawer.locator(':scope > article').evaluate((el) => el.scrollTop);
  await photo.click();
  const viewer = page.locator('.task-evidence-viewer');
  await expect(viewer).toBeVisible();
  const box = await viewer.boundingBox();
  const viewport = page.viewportSize()!;
  expect(Math.abs(box!.x + box!.width / 2 - viewport.width / 2)).toBeLessThan(2);
  expect(Math.abs(box!.y + box!.height / 2 - viewport.height / 2)).toBeLessThan(2);
  await viewer.getByRole('button', { name: 'Đóng hộp thoại', exact: true }).click();
  await expect(drawer).toBeVisible();
  expect(await drawer.locator(':scope > article').evaluate((el) => el.scrollTop)).toBe(scroll);
});

for (const width of [390, 1440])
  test('Technician removal summary ' + width, async ({ page }) => {
    await fixture(page);
    await page.setViewportSize({ width, height: 960 });
    const task = {
      id: 'task-a',
      kind: 'KIOSK_REMOVAL',
      status: 'COMPLETED',
      version: 1,
      kioskId: 'kiosk-a',
      kioskName: 'Kiosk HCM 12',
      address: 'Trong kho',
      assigneeName: 'Kỹ thuật viên',
      instructions: 'Tháo dỡ kiosk tại shop hoa',
      report: 'Đã tháo dỡ và bàn giao tủ.',
    };
    await page.route('**/api/staff/tasks?*', (r) =>
      r.fulfill({ json: { items: [task], page: 1, hasMore: false } }),
    );
    const history = ['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED'].map(
      (toStatus, i, all) => ({
        id: String(i),
        toStatus,
        fromStatus: all[i - 1],
        createdAt: '2026-12-17T14:2' + i + ':00Z',
        actorName: i === 3 ? 'Manager' : 'Kỹ thuật viên',
        report: i > 1 ? task.report : null,
        action: 'STAFF_TASK_ASSIGNED',
      }),
    );
    await page.route('**/api/staff/tasks/task-a?*', (r) =>
      r.fulfill({
        json: {
          kioskStatus: 'DISABLED',
          lastHeartbeatAt: history[3].createdAt,
          history,
          hasMore: false,
        },
      }),
    );
    await page.route('**/api/staff/tasks/task-a/evidence?*', (r) =>
      r.fulfill({
        json: {
          items: [{ id: 'photo-a', createdAt: history[1].createdAt }],
          page: 1,
          hasMore: false,
        },
      }),
    );
    await page.route('**/api/staff/tasks/task-a/evidence/photo-a*', (r) =>
      r.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
          'base64',
        ),
      }),
    );
    await page.route('**/api/staff/tasks/task-a/iot-health', (r) =>
      r.fulfill({
        json: {
          isFresh: false,
          kioskStatus: 'DISABLED',
          observedAt: history[3].createdAt,
          slots: [1, 2, 3, 4].map((i) => ({ slotCode: 'S0' + i })),
        },
      }),
    );
    await page.goto('/technician');
    await page.getByRole('button', { name: /công việc task-a/ }).click();
    const d = page.locator('.technician-task-detail-modal');
    await expect(d.locator('.tech-maps-link')).toHaveCount(0);
    await expect(d.locator('.staff-task-history li')).toHaveCount(3);
    await d.screenshot({ path: 'artifacts/removal-' + width + '.png', animations: 'disabled' });
    await d.getByText('Xem thêm 1 hoạt động').click();
    await expect(d.locator('.staff-task-history li')).toHaveCount(4);
    await d.getByText('Thiết bị & cảm biến').click();
    await expect(d.locator('.inactive-telemetry')).toContainText('4 ô tủ');
    await expect(d.locator('.staff-task-card')).toBeVisible();
    expect(
      await d.locator('.staff-task-card').evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  });
