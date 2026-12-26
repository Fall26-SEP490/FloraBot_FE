import { expect, test } from '@playwright/test';
import { setupManagerUsability } from '../fixtures/manager-usability';

test('Count only order refunds, keep rental refunds separate and open the right list', async ({
  page,
}) => {
  const model = await setupManagerUsability(page);
  const mixed = [
    { id: 'ref-kiosk', orderId: null, status: 'PENDING', amount: 500000 },
    {
      id: 'ref-flower',
      orderId: 'ord',
      orderCode: 'FB-EXAMPLE',
      status: 'PENDING',
      amount: 50000,
      requiresApproval: true,
    },
  ];
  await page.route('**/api/operations/refunds?*', (r) =>
    r.fulfill({ json: { items: mixed, page: 1, hasMore: false } }),
  );
  await page.route('**/api/operations/kiosk-applications/refunds', (r) =>
    r.fulfill({
      json: [
        {
          id: 'app1',
          shopName: 'Hoa Sen',
          status: 'REFUND_PENDING',
          hasRefundDestination: false,
          createdAt: '2026-12-16T12:00:00Z',
          amount: 500000,
        },
        {
          id: 'app2',
          shopName: 'Lily',
          status: 'REFUND_PENDING',
          hasRefundDestination: true,
          refundApprovedBy: 'manager-test',
          createdAt: '2026-12-16T12:00:00Z',
          amount: 150000,
        },
      ],
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/operations');
  const jobs = page.getByRole('navigation', { name: 'Chọn việc cần xử lý' });
  await expect(jobs.getByRole('link', { name: /Hoàn phí thuê kiosk/ })).toContainText('2');
  const orders = jobs.getByRole('link', { name: /Hoàn tiền đơn hàng/ });
  await expect(orders).toContainText('1');
  await orders.click();
  await expect(page.locator('.admin-shop-list summary')).toHaveCount(1);
  await expect(page.locator('.admin-shop-list')).toContainText('FB-EXAMPLE');
  await page.getByRole('link', { name: 'Xem hoàn phí thuê kiosk' }).click();
  await page.getByLabel('Tiến độ', { exact: true }).selectOption('missing');
  await expect(page.getByText('Hoa Sen', { exact: true })).toBeVisible();
  await expect(page.getByText('Lily', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
  await page.getByRole('searchbox', { name: 'Tìm theo shop' }).fill('lily');
  await expect(page.getByText('Lily', { exact: true })).toBeVisible();
  await expect(page.getByText('Hoa Sen', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Đã cung cấp', { exact: true })).toBeVisible();
  const phone = page.locator('.site-support .site-hotline-button');
  const chat = page.locator('.site-support .flower-advisor-launch');
  await expect(phone).toHaveCSS('position', 'fixed');
  await expect(chat).toHaveCSS('position', 'fixed');
  await expect(phone).toHaveAttribute('href', /^tel:/);
  const top = await phone.boundingBox();
  const bottom = await chat.boundingBox();
  expect(top!.x).toBeGreaterThan(300);
  expect(top!.x).toBeCloseTo(bottom!.x, 0);
  expect(top!.y + top!.height).toBeLessThan(bottom!.y);
  await page.screenshot({ path: 'artifacts/manager-rental-refunds.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(model.writes).toEqual([]);
});

test('Manager sees assigned stock after a reload, no ESP32 actions for other managers', async ({
  page,
}) => {
  const model = await setupManagerUsability(page);
  const units = [true, false].map((managedByMe, i) => ({
    id: 'unit' + i,
    code: 'K-00' + i,
    name: 'Tủ ' + i,
    typeId: 't',
    state: 'STOCK',
    managedByMe,
    status: 'OFFLINE',
    totalSlots: 4,
    rentalStatus: 'UNRENTED',
  }));
  await page.route('**/api/operations/kiosks/rental-inventory?*', (r) =>
    r.fulfill({ json: units }),
  );
  await page.route('**/api/kiosk-rentals', (r) =>
    r.fulfill({
      json: {
        configured: true,
        types: [{ id: 't', slots: 4, name: 'Standard', fee: 1200000, enabled: true, available: 2 }],
        units,
        requests: [],
      },
    }),
  );
  await page.goto('/operations');
  await page
    .getByRole('navigation', { name: 'Chọn việc cần xử lý' })
    .getByRole('link', { name: /Yêu cầu thuê chờ duyệt/ })
    .click();
  await expect(page.getByRole('region', { name: 'Yêu cầu thuê kiosk', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Về danh sách hồ sơ' }).click();
  await expect(page).toHaveURL(/operations\/installations/);
  await expect(page.getByText('Hàng đợi hồ sơ')).toHaveCount(0);
  await page.goto('/operations/kiosks');
  await expect(page.getByRole('button', { name: /^Yêu cầu thuê/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem tủ K-001' }).click();
  await expect(page.getByText(/Chỉ quản lý được phân công/)).toBeVisible();
  await expect(page.getByText('Cấu hình ESP32', { exact: true })).toHaveCount(0);
  await page.goto('/operations/kiosks');
  await page.reload();
  await page.getByRole('checkbox', { name: 'Chỉ xem tủ tôi quản lý (1)' }).click();
  await expect(page.getByRole('button', { name: 'Xem tủ K-001' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem tủ K-000' }).click();
  await expect(page.getByText('Cấu hình ESP32', { exact: true })).toBeVisible();
  expect(model.writes).toEqual([]);
});

test('Old rental request links open the installation queue', async ({ page }) => {
  await setupManagerUsability(page);
  await page.goto('/operations/kiosks?view=requests');
  await expect(page).toHaveURL(/\/operations\/installations\?view=requests$/);
  await expect(page.getByRole('region', { name: 'Yêu cầu thuê kiosk', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Về danh sách hồ sơ' }).click();
  await expect(page.getByRole('button', { name: 'Xem yêu cầu thuê' })).toBeVisible();
});

test('Manager can use the navigation on a tablet with the keyboard', async ({ page }) => {
  await setupManagerUsability(page);
  await page.setViewportSize({ width: 820, height: 1024 });
  await page.goto('/operations');
  const nav = page.locator('.manager-workspace .workspace-sidebar');
  const link = nav.getByRole('link', { name: 'Hoàn phí thuê kiosk' });
  const toggle = nav.getByRole('button', { name: 'Mở danh mục quản lý' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Control+k');
  const search = nav.getByRole('searchbox', { name: 'Tìm chức năng vận hành' });
  await expect(search).toBeFocused();
  await search.fill('hoan phi');
  await page.keyboard.press('ArrowDown');
  await expect(link).toBeFocused();
  await page.screenshot({ path: 'artifacts/manager-search-820.png' });
  await expect(link.locator('span')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/operations\/kiosk-refunds$/);
  await expect(
    page.getByRole('heading', { name: 'Hoàn phí thuê kiosk', exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
