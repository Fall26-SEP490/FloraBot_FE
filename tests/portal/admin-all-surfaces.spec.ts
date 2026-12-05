import { chooseOption } from '../fixtures/select';
import { chooseVietnamDate } from '../fixtures/vietnam-date';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { setupAdminSurfaces } from '../fixtures/admin-surfaces';

const sections = [
  ['accounts', 'Tài khoản hệ thống'],
  ['managers', 'Quản lý vận hành'],
  ['shops', 'Shop hoa'],
  ['slots', 'Phân bổ kiosk'],
  ['installations', 'Hồ sơ thuê kiosk'],
  ['tasks', 'Giám sát công việc'],
  ['orders', 'Giám sát đơn đặt trước'],
  ['incidents', 'Giám sát sự cố tủ'],
  ['complaints', 'Phản ánh'],
  ['refunds', 'Hoàn tiền cho khách'],
  ['kiosk-refunds', 'Hoàn tiền thuê kiosk'],
  ['reconciliation', 'Đối soát'],
  ['reports', 'Báo cáo vận hành'],
] as const;

for (const width of [390, 1440])
  for (const [section, title] of sections) {
    test(`Admin ${section} is readable, accessible and has no overflow at ${width}`, async ({
      page,
    }) => {
      const model = await setupAdminSurfaces(page);
      await page.setViewportSize({ width, height: 960 });
      await page.goto('/admin/' + section);
      await expect(page.getByRole('heading', { level: 1, exact: true, name: title })).toBeVisible();
      await expect(page.locator('#main > :last-child')).toBeAttached();
      // Wait for the actual section rather than only the route shell.
      const selectors: Record<string, string> = {
        accounts: '.platform-management',
        managers: '.account-management-workspace',
        shops: '.admin-sellers',
        slots: '.admin-slots',
        installations: '.operations-queue-section',
        tasks: '#staff-tasks',
        orders: '.web-orders',
        incidents: '.admin-incidents',
        complaints: '.admin-complaints',
        refunds: '.admin-refunds',
        'kiosk-refunds': '.admin-kiosk-refunds-view',
        reconciliation: '.admin-reconciliation',
        reports: '.api-reports',
      };
      await expect(page.locator(selectors[section])).toBeVisible();
      await expect(page.locator('#main h1')).toHaveCount(1);
      const menu = page.getByRole('button', { name: 'Mở danh mục quản lý', exact: true });
      if (width === 390) await menu.click();
      await expect(
        page
          .getByRole('navigation', { name: 'Điều hướng quản lý' })
          .locator('[aria-current="page"]'),
      ).toHaveAttribute('href', '/admin/' + section);
      if (width === 390) {
        await page
          .getByRole('button', { name: 'Đóng danh mục quản lý', exact: true })
          .press('Escape');
        await expect(menu).toBeFocused();
      }
      expect(
        await page.evaluate(() => {
          if (document.documentElement.scrollWidth <= innerWidth) return [];
          return [
            { documentWidth: document.documentElement.scrollWidth, viewport: innerWidth },
            ...[...document.querySelectorAll('body *')]
              .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
              .slice(0, 12)
              .map((element) => [
                element.tagName,
                element.className,
                Math.round(element.getBoundingClientRect().right),
              ]),
          ];
        }),
      ).toEqual([]);
      const results = await new AxeBuilder({ page })
        .include('#main')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
      expect(model.writes).toEqual([]);
    });
  }

test('Admin narrow installation cards keep details reachable without horizontal scrolling', async ({
  page,
}) => {
  const model = await setupAdminSurfaces(page);
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto('/admin/installations');
  const details = page
    .getByRole('row', { name: /Shop kiểm thử giao diện/ })
    .getByRole('button', { name: 'Xem', exact: true });
  await expect(details).toBeVisible();
  const bounds = await details.boundingBox();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(1000);
  await details.click();
  await expect(
    page.getByRole('heading', { name: 'Chi tiết: Shop kiểm thử giao diện', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: /Xác nhận liên hệ|Lưu lịch & Phân công|Nghiệm thu Đạt|Thêm tủ mới/,
    }),
  ).toHaveCount(0);
  expect(model.writes).toEqual([]);
});

test('Admin shop and kiosk filters reset and the shop report opens with keyboard', async ({
  page,
}) => {
  const model = await setupAdminSurfaces(page);
  await page.goto('/admin/shops');
  await page.getByRole('searchbox', { name: 'Tìm kiếm', exact: true }).fill('Khongco');
  await expect(page.getByText('Không có hồ sơ phù hợp với bộ lọc hiện tại.')).toBeVisible();
  await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  const shop = page.getByRole('row', { name: /Shop kiểm thử giao diện/ });
  await expect(shop).toContainText('Địa chỉ shop');
  await shop.getByRole('link', { name: 'Báo cáo', exact: true }).press('Enter');
  await expect(page).toHaveURL('/admin/reports?sellerId=ui-shop');
  await page.goto('/admin/slots');
  await expect(page.getByLabel('Lọc phân bổ', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
  await expect(page.getByLabel('Lọc phân bổ', { exact: true })).toContainText('Tất cả kiosk');
  await chooseOption(page.getByLabel('Lọc phân bổ', { exact: true }), 'UNASSIGNED');
  await page.getByRole('button', { name: 'Đặt lại bộ lọc', exact: true }).click();
  await expect(page.getByLabel('Lọc phân bổ', { exact: true })).toContainText('Tất cả kiosk');
  expect(model.writes).toEqual([]);
});

test('Admin recovers the accounts table from an API error', async ({ page }) => {
  const model = await setupAdminSurfaces(page);
  model.fail.add('/admin/accounts');
  await page.goto('/admin/accounts');
  await expect(page.locator('#main').getByRole('alert')).toContainText(/Chưa|gián đoạn/);
  await expect(page.locator('.management-table')).toHaveCount(0);
  model.fail.delete('/admin/accounts');
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.locator('.management-table')).toBeVisible();
  expect(model.writes).toEqual([]);
});

test('Admin recovers the audit report from an API error', async ({ page }) => {
  const model = await setupAdminSurfaces(page);
  model.fail.add('/admin/audit-logs');
  await page.goto('/admin/reports');
  await page.getByRole('button', { name: 'Nhật ký hệ thống', exact: true }).click();
  const audit = page.getByRole('region', { name: 'Nhật ký hệ thống', exact: true });
  await expect(audit.getByRole('alert')).toContainText('Chưa tải được nhật ký.');
  await expect(audit.getByRole('table')).toHaveCount(0);
  model.fail.delete('/admin/audit-logs');
  await audit.getByRole('button', { name: 'Thử lại nhật ký', exact: true }).click();
  await expect(audit.getByRole('row', { name: /Tạo mẫu hoa/ })).toBeVisible();
  expect(model.writes).toEqual([]);
});

async function openStatementEditor(page: Page) {
  await page.getByRole('button', { name: 'Nhập sao kê PayOS', exact: true }).click();
  return page.getByRole('dialog', { name: 'Sao kê PayOS', exact: true });
}

for (const width of [390, 1440])
  test(`Admin statement rows validate and combine matching transactions at ${width}`, async ({
    page,
  }) => {
    const model = await setupAdminSurfaces(page);
    await page.setViewportSize({ width, height: 960 });
    await page.goto('/admin/reconciliation');
    const section = page.getByRole('region', { name: 'Đối soát', exact: true });
    await chooseVietnamDate(section, 'Ngày đối soát', '2026-10-31');
    await section.getByRole('button', { name: 'So sánh sao kê PayOS', exact: true }).click();

    const editor = await openStatementEditor(page);
    const submit = editor.getByRole('button', { name: 'Đối chiếu', exact: true });
    await editor.getByLabel('Mã giao dịch dòng 1').fill('TEST-ROW');
    await submit.click();
    await expect(editor.getByRole('alert')).toBeVisible();
    expect(model.writes).toEqual([]);

    await editor.getByLabel('Số tiền dòng 1').fill('100000');
    await editor.getByRole('button', { name: 'Thêm giao dịch', exact: true }).click();
    await editor.getByLabel('Mã giao dịch dòng 2').fill('TEST-ROW');
    await editor.getByLabel('Số tiền dòng 2').fill('50000');
    expect(model.writes).toEqual([]);
    await submit.click();
    await expect(editor).toHaveCount(0);
    await expect(section.getByText('Không phát hiện chênh lệch với sao kê đã nhập.')).toBeVisible();
    expect(model.writes).toEqual([
      {
        path: '/admin/flows/reconcile_gateway',
        body: { p_date: '2026-10-31', p_statement: [{ txn: 'TEST-ROW', amount: 150000 }] },
      },
    ]);
    expect(
      await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })),
    ).not.toContain('TEST-ROW');
  });

test('Admin clears hidden statement drafts and rejects unsafe amounts before calling the API', async ({
  page,
}) => {
  const model = await setupAdminSurfaces(page);
  await page.goto('/admin/reconciliation');
  await page.getByRole('button', { name: 'So sánh sao kê PayOS', exact: true }).click();
  const editor = await openStatementEditor(page);
  await editor.getByLabel('Mã giao dịch dòng 1').fill('PRIVATE-DRAFT');
  await editor.getByLabel('Số tiền dòng 1').fill('9007199254740992');
  await editor.getByRole('button', { name: 'Dán từ Excel', exact: true }).click();
  await editor.getByLabel('Hai cột: mã giao dịch và số tiền (đồng)').fill('PRIVATE-EXCEL\t100');
  await editor.getByRole('button', { name: 'Hủy', exact: true }).click();
  await editor.getByRole('button', { name: 'Đối chiếu', exact: true }).click();
  await expect(editor.getByRole('alert')).toContainText('số tiền phải là số nguyên dương');
  expect(model.writes).toEqual([]);

  await editor.getByRole('button', { name: 'Dán từ Excel', exact: true }).click();
  await editor.getByLabel('Hai cột: mã giao dịch và số tiền (đồng)').fill('PRIVATE-EXCEL\t100');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(editor).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await openStatementEditor(page);
  await expect(editor.getByLabel('Mã giao dịch dòng 1')).toHaveValue('');
  await expect(editor.getByLabel('Số tiền dòng 1')).toHaveValue('');
  await expect(
    editor.getByRole('textbox', { name: 'Hai cột: mã giao dịch và số tiền (đồng)' }),
  ).toHaveCount(0);
  expect(model.writes).toEqual([]);
});

test('Admin manager form stays inside mobile viewport and Escape returns focus', async ({
  page,
}) => {
  const model = await setupAdminSurfaces(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/managers');
  const add = page.getByRole('button', { name: 'Thêm Quản lý vận hành', exact: true });
  await add.click();
  const dialog = page.getByRole('dialog', { name: 'Thêm Quản lý vận hành', exact: true });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(390);
  expect(box!.height).toBeLessThanOrEqual(844);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(add).toBeFocused();
  expect(model.writes).toEqual([]);
});
