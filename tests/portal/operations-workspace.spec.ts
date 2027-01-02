import { chooseOption } from '../fixtures/select';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const application = {
  id: 'app-operations',
  customerId: 'customer-1',
  packageId: 'package-1',
  packageName: 'Trial',
  annualFee: 10000,
  walkInSlots: 1,
  preorderSlots: 1,
  totalSlots: 2,
  shopName: 'Hoa Nhà Mình',
  phone: '0901234567',
  contactEmail: 'shop@example.test',
  installationAddress: '12 Nguyễn Huệ, TP. Hồ Chí Minh',
  latitude: 10.77,
  longitude: 106.7,
  bankName: 'MB',
  bankHolder: 'NGUYEN AN',
  bankAccountSuffix: '1234',
  status: 'SCHEDULED',
  assignedTechnicianId: 'tech-1',
  assignedTechnicianName: 'Minh Kỹ Thuật',
  assignedKioskId: 'kiosk-1',
  assignedKioskCode: 'K-HCM-01',
  scheduledDate: '2026-11-10T08:30:00Z',
  timeWindow: '10:00 - 12:00',
  createdAt: '2026-10-20T08:00:00Z',
  updatedAt: '2026-10-20T08:00:00Z',
  technicianReport: null,
};

async function setup(
  page: Page,
  options: {
    role?: string;
    detailError?: boolean;
    noEvidence?: boolean;
    overviewError?: boolean;
    unassigned?: boolean;
  } = {},
) {
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  let failDetail = !!options.detailError;
  let failOverview = !!options.overviewError;
  let detail = options.unassigned
    ? {
        ...application,
        status: 'CONFIRMED',
        assignedTechnicianId: null,
        assignedTechnicianName: null,
      }
    : application;
  await page.route('**/api/**', async (route) => {
    const { pathname: path, searchParams } = new URL(route.request().url());
    const post = route.request().method() === 'POST';
    if (path === '/api/auth/me')
      return route.fulfill({
        json: {
          id: 'manager-1',
          name: 'An Điều Phối',
          role: options.role ?? 'OPERATIONS_MANAGER',
          sellerId: null,
          sellerStatus: null,
          packageExpiresAt: null,
        },
      });
    if (path === '/api/operations/kiosk-applications' && !post) {
      if (failOverview) {
        failOverview = false;
        return route.fulfill({ status: 503, json: { detail: 'Tạm ngưng' } });
      }
      return route.fulfill({
        json: { items: searchParams.get('status') ? [] : [application], page: 1, hasMore: false },
      });
    }
    if (path === `/api/operations/kiosk-applications/${application.id}`) {
      if (failDetail) {
        failDetail = false;
        return route.fulfill({ status: 503, json: { detail: 'Hồ sơ tạm thời chưa sẵn sàng' } });
      }
      return route.fulfill({
        json: {
          application: options.noEvidence
            ? { ...application, status: 'AWAITING_HANDOVER', technicianReport: 'Lắp đặt hoàn tất' }
            : detail,
          evidencePhotos: [],
        },
      });
    }
    if (path === '/api/operations/technicians')
      return route.fulfill({
        json: [
          {
            id: 'tech-1',
            fullName: 'Minh Kỹ Thuật',
            email: 'tech@example.test',
            phone: '0901234568',
            status: 'ACTIVE',
            role: 'TECHNICIAN',
          },
        ],
      });
    if (path === '/api/operations/eligible-kiosks') return route.fulfill({ json: [] });
    if (path === '/api/operations/staff-tasks')
      return route.fulfill({ json: { items: [], page: 1, hasMore: false } });
    if (path === '/api/operations/staff') return route.fulfill({ json: [] });
    if (path === '/api/operations/incidents')
      return route.fulfill({ json: { items: [], page: 1, hasMore: false } });
    if (post) {
      const data = route.request().postData();
      writes.push({ path, body: data ? route.request().postDataJSON() : {} });
      if (path.endsWith('/schedule')) {
        const schedule = route.request().postDataJSON() as {
          scheduledDate: string;
          timeWindow: string;
        };
        detail = { ...application, ...schedule };
        return route.fulfill({ json: detail });
      }
      if (path.includes('/provision-key')) {
        return route.fulfill({
          json: { kioskId: 'kiosk-1', apiKey: 'test-reprovisioned-key-xyz' },
        });
      }
      return route.fulfill({ json: application });
    }
    return route.fulfill({ json: [] });
  });
  return writes;
}

test('Overview uses backend data, recovers failed reads and opens the correct application', async ({
  page,
}) => {
  const writes = await setup(page, { overviewError: true });
  await page.goto('/operations');
  await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan vận hành' })).toBeVisible();
  await expect(page.getByText('Chưa tải được hồ sơ. Hãy thử làm mới.')).toBeVisible();
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await page.getByRole('link').filter({ hasText: 'Hoa Nhà Mình' }).click();
  await expect(page.getByRole('heading', { name: 'Chi tiết: Hoa Nhà Mình' })).toBeVisible();
  expect(writes).toEqual([]);
});

test('Installation queue refreshes when the detail shows a newer handover status', async ({
  page,
}) => {
  const writes = await setup(page);
  let detailRead = false;
  const awaitingHandover = { ...application, status: 'AWAITING_HANDOVER' };
  await page.route('**/api/operations/kiosk-applications?**', (route) =>
    route.fulfill({
      json: {
        items: [detailRead ? awaitingHandover : { ...application, status: 'INSTALLING' }],
        page: 1,
        hasMore: false,
      },
    }),
  );
  await page.route(`**/api/operations/kiosk-applications/${application.id}`, (route) => {
    detailRead = true;
    return route.fulfill({ json: { application: awaitingHandover, evidencePhotos: [] } });
  });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.route(`**/api/operations/kiosk-applications/${application.id}/sensors`, (route) =>
    route.fulfill({
      json: [false, true].map((enabled, index) => ({
        slotId: `slot${index + 1}`,
        slotCode: `S0${index + 1}`,
        doorVerified: enabled,
        presenceVerified: enabled,
        enabled,
        supportsManualRetry: false,
      })),
    }),
  );
  await page.goto('/operations/installations');
  const row = page.getByRole('row').filter({ hasText: application.shopName });
  await expect(row).toContainText('Đang lắp đặt tại điểm');
  await row.getByRole('button', { name: 'Theo dõi lắp đặt' }).click();
  const dialog = page.getByRole('dialog', { name: 'Hồ sơ thuê kiosk' });
  await expect(dialog.getByText('Chờ nghiệm thu bàn giao', { exact: true })).toBeVisible();
  await expect(page.locator('tbody tr').filter({ hasText: application.shopName })).toContainText(
    'Chờ nghiệm thu bàn giao',
  );
  for (const [trigger, title] of [
    ['Kiểm tra ô S01', 'Kiểm tra cảm biến ô S01'],
    ['Quyền thử mở lại cửa ô S02', 'Quyền thử mở lại cửa ô S02'],
  ] as const) {
    const button = dialog.getByRole('button', { name: trigger, exact: true });
    await button.click();
    const popup = page.getByRole('dialog', { name: title, exact: true });
    await expect(popup).toBeVisible();
    const bounds = await popup.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.width).toBeLessThanOrEqual(480);
    expect(Math.abs(bounds!.x + bounds!.width / 2 - 720)).toBeLessThan(2);
    expect(Math.abs(bounds!.y + bounds!.height / 2 - 480)).toBeLessThan(2);
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
    await expect(button).toBeFocused();
  }
  await dialog.getByRole('button', { name: 'Đóng hộp thoại' }).click();
  await expect(row).toContainText('Chờ nghiệm thu bàn giao');
  expect(writes).toEqual([]);
});

for (const [status, label, reasonLabel, width] of [
  ['REJECTED', 'Đã từ chối', 'Lý do từ chối', 390],
  ['REJECTED', 'Đã từ chối', 'Lý do từ chối', 1440],
  ['CANCELLED', 'Đã hủy', 'Lý do hủy', 390],
  ['CANCELLED', 'Đã hủy', 'Lý do hủy', 1440],
] as const) {
  test(`Closed rental request ${status} keeps the details compact at ${width}px`, async ({
    page,
  }) => {
    await setup(page);
    await page.setViewportSize({ width, height: 960 });
    await page.route('**/api/operations/kiosk-applications?**', (route) =>
      route.fulfill({
        json: {
          items: [],
          page: 1,
          hasMore: false,
          rentalRequests: [
            {
              id: 'closed-request',
              status,
              createdAt: application.createdAt,
              shopName: application.shopName,
              phone: application.phone,
              typeName: 'Tủ 6 ô',
              address: '21 Nguyễn Huệ, TP. Hồ Chí Minh',
              reason: 'Địa chỉ không phù hợp',
            },
          ],
        },
      }),
    );
    await page.goto('/operations/installations');
    await page
      .getByRole('row')
      .filter({ hasText: application.shopName })
      .getByRole('button', { name: 'Chi tiết', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Yêu cầu thuê kiosk', exact: true });
    await expect(dialog.getByText(label, { exact: true })).toBeVisible();
    await expect(dialog.getByText(reasonLabel, { exact: true })).toBeVisible();
    const reason = dialog.getByText('Địa chỉ không phù hợp', { exact: true });
    await expect(reason).toBeVisible();
    const first = await dialog.getByText('Shop', { exact: true }).boundingBox();
    const last = await reason.boundingBox();
    expect(last!.y - first!.y).toBeLessThan(460);
  });
}

test('Rental queue keeps the contact action inside its cell at supported widths', async ({
  page,
}) => {
  const writes = await setup(page);
  await page.route('**/api/operations/kiosk-applications?*', (route) =>
    route.fulfill({
      json: { items: [{ ...application, status: 'PAID_REVIEW' }], page: 1, hasMore: false },
    }),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/operations/installations');

  const queue = page.getByRole('table', { name: 'Danh sách hồ sơ thuê kiosk' });
  const action = queue.getByRole('button', { name: 'Xác nhận liên hệ', exact: true });
  await expect(action).toBeVisible();

  for (const width of [1440, 1000, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await action.evaluate((button) => {
        const cell = button.closest('td')!.getBoundingClientRect();
        const bounds = button.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(button);
        const content = range.getBoundingClientRect();
        return {
          buttonFits: bounds.left >= cell.left && bounds.right <= cell.right,
          labelAndIconFit: content.left >= bounds.left && content.right <= bounds.right,
          pageFits: document.documentElement.scrollWidth <= window.innerWidth,
        };
      }),
      `Rental queue at ${width}px`,
    ).toEqual({ buttonFits: true, labelAndIconFit: true, pageFits: true });
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await action.click();
  await expect(page.locator('#installation-detail')).toBeVisible();
  expect(writes).toEqual([]);
});

for (const role of ['OPERATIONS_MANAGER', 'ADMIN']) {
  test(`Rental details show one installation address without coordinates for ${role}`, async ({
    page,
  }) => {
    const writes = await setup(page, { role });
    await page.goto(`/operations/installations?application=${application.id}`);
    const detail = page.locator('#installation-detail');
    const address = detail.getByText(application.installationAddress, { exact: true });
    await expect(address).toBeVisible();
    const title = detail.getByText('Thông tin thuê tủ', { exact: true });
    await expect(title).toBeVisible();
    if (role === 'OPERATIONS_MANAGER') await title.click();
    await expect(detail.getByText('Tổng phí thuê')).toBeVisible();
    await expect(address).toHaveCount(1);
    await expect(detail).not.toContainText('Tọa độ');
    await expect(detail).not.toContainText(String(application.latitude));
    await expect(detail).not.toContainText(String(application.longitude));
    expect(writes).toEqual([]);
  });
}

test('Manager assigns a reserved kiosk once using a valid installation time', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-10T02:45:00Z'));
  const writes = await setup(page, { unassigned: true });
  await page.goto(`/operations/installations?application=${application.id}`);
  await expect(page.locator('.operations-detail-progress li[aria-current="step"]')).toContainText(
    'Xếp lịch lắp đặt',
  );
  await expect(page.getByLabel('Tủ kiosk cấp phát')).toContainText('K-HCM-01');
  await chooseOption(page.getByRole('combobox', { name: 'Kỹ thuật viên phụ trách' }), 'tech-1');
  await expect(page.getByLabel('Ngày dự kiến lắp đặt')).toContainText('10/11/2026');
  const start = page.getByRole('combobox', { name: 'Giờ bắt đầu' });
  const save = page.getByRole('button', { name: 'Lưu lịch & Phân công' });
  await expect(start).toContainText('10:00');
  await expect(page.getByRole('combobox', { name: 'Giờ kết thúc' })).toHaveCount(0);
  await start.click();
  await expect(page.getByRole('option', { name: '09:30', exact: true })).toHaveCount(0);
  await page.getByRole('option', { name: '13:00', exact: true }).click();
  await expect(save).toBeEnabled();
  expect(writes).toHaveLength(0);
  await save.click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toEqual({
    path: `/api/operations/kiosk-applications/${application.id}/schedule`,
    body: {
      technicianId: 'tech-1',
      kioskId: 'kiosk-1',
      scheduledDate: '2026-11-10',
      timeWindow: '13:00',
    },
  });

  await expect(save).toHaveCount(0);
  await expect(page.getByLabel('Lịch lắp đặt đã phân công')).toContainText('13:00');
  await page.reload();
  await expect(page.getByLabel('Lịch lắp đặt đã phân công')).toContainText('Minh Kỹ Thuật');
  await expect(save).toHaveCount(0);

  // Re-provisioning API key displays real kiosk code (K-HCM-01) from assignedKioskCode
  await page.getByText('Thiết bị và khóa kết nối', { exact: true }).click();
  await page.getByRole('button', { name: 'Cấp lại khóa API' }).click();
  await page
    .getByRole('dialog', { name: 'Cấp lại khóa API thiết bị?' })
    .getByRole('button', { name: 'Cấp lại khóa', exact: true })
    .click();
  await expect(page.getByText('Cấu hình khóa thiết bị Kiosk (API Key)')).toBeVisible();
  await expect(page.locator('.provision-field-row strong')).toHaveText('K-HCM-01');
  await page.getByRole('button', { name: 'Tôi đã sao chép khóa - Đóng bảng này' }).click();
  await expect(page.getByText('Cấu hình khóa thiết bị Kiosk (API Key)')).not.toBeVisible();
});

test('Detail failure is recoverable and handover requires evidence', async ({ page }) => {
  const writes = await setup(page, { detailError: true, noEvidence: true });
  await page.goto(`/operations/installations?application=${application.id}`);
  await expect(page.locator('main').getByRole('alert')).toContainText(
    'Hồ sơ tạm thời chưa sẵn sàng',
  );
  await page.getByRole('button', { name: 'Thử lại chi tiết' }).click();
  await expect(
    page.getByRole('button', { name: 'Nghiệm thu Đạt & Bàn giao Kiosk' }),
  ).toBeDisabled();
  await expect(page.getByText('Không thể tiếp tục lắp đặt?', { exact: true })).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('Admin can inspect applications without manager mutations or directory queries', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/operations/')) requests.push(new URL(request.url()).pathname);
  });
  const writes = await setup(page, { role: 'ADMIN' });
  await page.goto(`/operations/installations?application=${application.id}`);
  await expect(page.getByText('Chỉ xem · Manager phụ trách xử lý và bàn giao.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu lịch & Phân công' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thêm tủ mới', exact: true })).toHaveCount(0);
  expect(requests).not.toContain('/api/operations/technicians');
  expect(requests).not.toContain('/api/operations/eligible-kiosks');
  expect(writes).toEqual([]);
});

for (const width of [390, 1440]) {
  test(`Operations overview and installation form reflow and accessibility at ${width}px`, async ({
    page,
  }) => {
    await setup(page);
    await page.setViewportSize({ width, height: 1000 });
    for (const path of ['/operations', `/operations/installations?application=${application.id}`]) {
      await page.goto(path);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      if (path.includes('installations')) await expect(page.getByLabel('Khung giờ')).toBeVisible();
      else await expect(page.getByText('Hoa Nhà Mình')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const audit = await new AxeBuilder({ page }).analyze();
      expect(audit.violations).toEqual([]);
      await page.screenshot({
        path: `artifacts/operations-${path.includes('installations') ? 'installations' : 'overview'}-${width}.png`,
        fullPage: true,
      });
    }
  });
}

test('Enrollment modal traps focus and restores it on Escape without writing data', async ({
  page,
}) => {
  const writes = await setup(page);
  await page.route('**/api/operations/kiosk-applications/app-operations', (route) =>
    route.fulfill({
      json: {
        application: {
          ...application,
          status: 'CONFIRMED',
          assignedTechnicianId: null,
          assignedKioskId: null,
          assignedKioskCode: null,
        },
        evidencePhotos: [],
      },
    }),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/operations/installations?application=app-operations');
  const trigger = page.getByRole('link', { name: 'Chuẩn bị tủ trong Danh sách tủ', exact: true });
  await expect(trigger).toBeVisible();

  const controls = [
    page.getByRole('combobox', { name: 'Kỹ thuật viên phụ trách' }),
    page.getByRole('combobox', { name: 'Tủ kiosk cấp phát' }),
    page.getByRole('combobox', { name: 'Ngày dự kiến lắp đặt' }),
    page.getByRole('combobox', { name: 'Giờ bắt đầu' }),
  ];
  const bounds = () => Promise.all(controls.map((control) => control.boundingBox()));
  const [technician, kiosk, date, time] = await bounds();
  expect(technician!.y).toBeCloseTo(kiosk!.y, 0);
  expect(date!.y).toBeCloseTo(time!.y, 0);
  for (const control of [kiosk, date, time]) {
    expect(control!.height).toBeCloseTo(technician!.height, 0);
  }

  await page.setViewportSize({ width: 390, height: 900 });
  const mobile = await bounds();
  for (const [index, control] of mobile.entries()) {
    expect(control!.x + control!.width).toBeLessThanOrEqual(390);
    if (index > 0) {
      expect(control!.y).toBeGreaterThan(mobile[index - 1]!.y + mobile[index - 1]!.height);
    }
  }

  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Đăng ký thiết bị kiosk mới' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/operations\/kiosks$/);
  const create = page.getByRole('button', { name: 'Tạo kiosk mới' });
  await create.click();
  await expect(page.getByRole('dialog', { name: 'Tạo kiosk cho thuê' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(create).toBeFocused();
  expect(writes).toEqual([]);
});

for (const width of [390, 1440]) {
  test(`Kiosk inventory filters and reflows without writes at ${width}px`, async ({ page }) => {
    const writes = await setup(page);
    await page.route('**/api/operations/kiosks/rental-inventory?*', (route) =>
      route.fulfill({
        json: [
          {
            id: 'stock-1',
            code: 'K-TRIAL-01',
            name: 'Tủ thử nghiệm',
            totalSlots: 2,
            status: 'OFFLINE',
          },
          {
            id: 'stock-2',
            code: 'K-PRO-01',
            name: 'Tủ cửa hàng trung tâm',
            totalSlots: 8,
            status: 'ONLINE',
          },
        ],
      }),
    );
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/operations/kiosks');
    const dialog = page.getByRole('region', { name: 'Tra cứu kiosk' });
    await expect(dialog.getByText('Hiển thị 2 / 2 tủ', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Ngoại tuyến', { exact: true })).toBeVisible();
    await chooseOption(dialog.getByLabel('Số ô', { exact: true }), '8');
    await expect(dialog.getByText('K-PRO-01', { exact: true })).toBeVisible();
    await expect(dialog.getByText('K-TRIAL-01', { exact: true })).toHaveCount(0);
    await dialog.getByLabel('Tìm kiosk').fill('không có thiết bị này');
    await expect(dialog.getByRole('heading', { name: 'Không tìm thấy tủ phù hợp' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Đặt lại bộ lọc' }).click();
    await expect(dialog.getByText('K-TRIAL-01', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const bounds = await dialog.boundingBox();
    expect(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({
      path: `artifacts/installation-inventory-${width}.png`,
      fullPage: true,
    });
    expect(writes).toEqual([]);
  });
}

test('Manager reviews location without a slot layout approval queue', async ({ page }) => {
  await setup(page);
  const kioskId = 'kiosk-1';
  const requestDetails = { id: 'request-1', kioskId, reason: 'Cập nhật theo yêu cầu của shop' };
  let locationReviewed = false;
  await page.route('**/api/operations/kiosk-termination-requests?*', (route) =>
    route.fulfill({ json: { items: [], page: 1, hasMore: false } }),
  );
  await page.route('**/api/operations/kiosk-location-requests?*', (route) => {
    const status = new URL(route.request().url()).searchParams.get('status');
    if (status !== 'REQUESTED') return route.fulfill({ status: 400, json: {} });
    return route.fulfill({
      json: locationReviewed
        ? []
        : [
            {
              ...requestDetails,
              status: 'REQUESTED',
              address: '21 Nguyễn Huệ',
              latitude: 10.77,
              longitude: 106.7,
            },
          ],
    });
  });
  await page.route('**/api/operations/kiosk-location-requests/request-1/review', (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({
      decision: 'REJECTED',
      note: 'Thiếu xác nhận địa chỉ',
    });
    locationReviewed = true;
    return route.fulfill({ json: { ...requestDetails, status: 'REJECTED' } });
  });
  await page.goto('/operations/terminations');
  await page.getByText('Đổi vị trí kiosk', { exact: true }).click();
  await expect(page.getByText('21 Nguyễn Huệ')).toBeVisible();
  const rejectLocation = page.getByRole('button', { name: 'Từ chối', exact: true });
  await expect(rejectLocation).toBeDisabled();
  await page.getByLabel(/Ghi chú xem xét \(lý do từ chối/).fill('Thiếu xác nhận địa chỉ');
  await rejectLocation.click();
  await expect(page.getByText('Không có yêu cầu đổi vị trí kiosk đang chờ duyệt.')).toBeVisible();
  await expect(page.getByText('Đổi cơ cấu ô', { exact: true })).toHaveCount(0);
});

test('Manager assigns dismantling technician and confirms removal without archiving the kiosk', async ({
  page,
}) => {
  await setup(page);
  const terminationId = '01a1d855-fe9d-7221-86bf-f75603597d4c';
  const kioskId = '01a1c35c-3858-724e-8627-016e26b7e6c6';
  let record = {
    id: terminationId,
    kioskId,
    kioskCode: 'K-HCM-06',
    kioskName: 'Kiosk Nguyễn Thị Minh Khai',
    sellerId: '20000000-0000-0000-0000-000000000001',
    shopName: 'Dalat Hasfarm',
    status: 'ACCEPTED',
    reason: 'Shop dừng kinh doanh tại điểm đặt này.',
    requestedAt: '2026-11-14T02:00:00Z',
    requestedBy: '20000000-0000-0000-0000-000000000001',
    reviewAction: 'ACCEPT',
    reviewReason: 'Chấp thuận chấm dứt thuê theo yêu cầu của shop.',
    reviewedAt: '2026-11-14T03:00:00Z',
    reviewedBy: '10000000-0000-0000-0000-000000000099',
    correlatedTaskId: null as string | null,
    removalTaskStatus: null as string | null,
    lifecycleStatus: 'DISMANTLING_PENDING_ASSIGNMENT',
    completedAt: null as string | null,
    completedBy: null as string | null,
    completionNotes: null as string | null,
    version: 2,
    createdAt: '2026-11-14T02:00:00Z',
    updatedAt: '2026-11-14T03:00:00Z',
  };
  let kioskDeletes = 0;
  await page.route('**/api/operations/staff-tasks/01a1d899-0000-7000-8000-000000000001', (route) =>
    route.fulfill({
      json: {
        kioskStatus: 'OFFLINE',
        slotCode: null,
        slotStatus: null,
        incident: null,
        history: [],
        page: 1,
        hasMore: false,
      },
    }),
  );

  await page.route('**/api/operations/kiosk-termination-requests?*', (route) =>
    route.fulfill({ json: { items: [record], page: 1, limit: 20, hasMore: false } }),
  );
  await page.route('**/api/operations/staff?*', (route) =>
    route.fulfill({
      json: [{ id: '01a1b43b-3170-7bd5-b10f-e8fb79680984', name: 'Trần Kỹ Thuật' }],
    }),
  );
  await page.route(
    `**/api/operations/kiosk-termination-requests/${terminationId}/assign`,
    (route) => {
      expect(route.request().postDataJSON()).toEqual({
        assigneeId: '01a1b43b-3170-7bd5-b10f-e8fb79680984',
      });
      record = {
        ...record,
        correlatedTaskId: '01a1d899-0000-7000-8000-000000000001',
        removalTaskStatus: 'SUBMITTED',
        lifecycleStatus: 'AWAITING_MANAGER_CONFIRMATION',
        version: 3,
      };
      return route.fulfill({ json: { id: record.correlatedTaskId } });
    },
  );
  await page.route(
    `**/api/operations/kiosk-termination-requests/${terminationId}/complete`,
    (route) => {
      expect(route.request().postDataJSON()).toEqual({
        notes: null,
        evidenceReference: null,
      });
      record = {
        ...record,
        status: 'COMPLETED',
        removalTaskStatus: 'COMPLETED',
        lifecycleStatus: 'TERMINATION_COMPLETED',
        version: 4,
      };
      return route.fulfill({ json: record });
    },
  );
  await page.route(`**/api/operations/kiosks/${kioskId}`, (route) => {
    expect(route.request().method()).toBe('DELETE');
    kioskDeletes += 1;
    return route.fulfill({ status: 204 });
  });

  await page.goto('/operations/terminations');
  await page.getByRole('button', { name: 'Mở hồ sơ K-HCM-06', exact: true }).click();
  await expect(page.getByText('Chờ phân công kỹ thuật viên tháo dỡ').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xác nhận tháo dỡ' })).toHaveCount(0);

  await chooseOption(
    page.getByLabel('Kỹ thuật viên phụ trách'),
    '01a1b43b-3170-7bd5-b10f-e8fb79680984',
  );
  await expect(page.getByLabel('Hướng dẫn tháo dỡ (10–2.000 ký tự)')).toHaveCount(0);
  await page.getByRole('button', { name: 'Phân công tháo dỡ' }).click();

  await expect(
    page.getByText('Kỹ thuật viên đã gửi báo cáo tháo dỡ, chờ quản lý duyệt'),
  ).toBeVisible();
  const completeButton = page.getByRole('button', { name: 'Xác nhận tháo dỡ' });
  await expect(completeButton).toBeEnabled();
  await expect(page.getByLabel('Ghi chú bàn giao (tùy chọn)')).toHaveCount(0);
  await expect(
    page.getByText('Đính kèm thêm ảnh biên bản từ quản lý (không bắt buộc)'),
  ).toHaveCount(0);
  await completeButton.click();

  const termination = page.getByRole('dialog');
  await expect(termination.getByText('Đã tháo dỡ', { exact: true }).first()).toBeVisible();
  await expect(termination.getByText('Đã bàn giao', { exact: true })).toHaveCount(0);
  await expect(page.getByText('4 · Lưu trữ', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cập nhật trạng thái tủ' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Lưu trữ tủ/ })).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Mở hồ sơ K-HCM-06', exact: true }).click();
  await expect(termination.getByText('Đã tháo dỡ', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Lưu trữ tủ/ })).toHaveCount(0);
  expect(kioskDeletes).toBe(0);
});
