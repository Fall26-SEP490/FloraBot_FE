import { test, expect } from '@playwright/test';
for (const width of [390, 1440]) {
  test('Inventory synchronizes type price and warehouse states at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 });
    let fee = 20000,
      state = 'STOCK',
      enabled = true;
    await page.route('**/api/**', (r) => {
      const path = new URL(r.request().url()).pathname;
      if (path === '/api/auth/me')
        return r.fulfill({ json: { id: 'manager', name: 'Manager', role: 'OPERATIONS_MANAGER' } });
      if (path === '/api/kiosk-rentals')
        return r.fulfill({
          json: {
            configured: true,
            types: [
              {
                id: 't1',
                name: 'Tủ 4 ô',
                slots: 4,
                fee,
                enabled,
                available: state === 'STOCK' ? 1 : 0,
              },
            ],
            units: [
              { id: 'k1', typeId: 't1', code: 'FB-4-NEW', name: 'Tủ mới', state, nextFee: fee },
            ],
            requests: [],
          },
        });
      if (path === '/api/operations/kiosks/rental-inventory')
        return r.fulfill({
          json: [
            {
              id: 'k1',
              code: 'FB-4-NEW',
              name: 'Tủ mới',
              status: 'OFFLINE',
              totalSlots: 4,
              walkInSlots: 4,
              preorderSlots: 0,
              rentalStatus: 'UNRENTED',
              annualRentalPrice: null,
              availableForRent: false,
              canEdit: false,
            },
            {
              id: 'old',
              code: 'OLD-1',
              name: 'Tủ cũ',
              status: 'OFFLINE',
              totalSlots: 4,
              rentalStatus: 'RENTED',
              shopName: 'Shop cũ',
              annualRentalPrice: 15000,
              walkInSlots: 2,
              preorderSlots: 2,
            },
          ],
        });
      if (path === '/api/operations/kiosk-applications' || path === '/api/operations/staff-tasks')
        return r.fulfill({ json: { items: [], page: 1, hasMore: false } });
      return r.fulfill({ json: [] });
    });
    if (width === 1440) {
      await page.goto('/operations');
      await page.getByRole('link', { name: 'Danh sách tủ', exact: true }).click();
    } else await page.goto('/operations/kiosks');
    const table = page.getByRole('table', { name: 'Danh sách tủ' });
    const row = table.getByRole('row').filter({ hasText: 'FB-4-NEW' });
    await expect(row).toContainText(/20\.000\s*[đ₫] \/ năm · Giá loại tủ/);
    await expect(row.getByText('Trong kho', { exact: true })).toBeVisible();
    await expect(row).toContainText('Có thể cấp khi duyệt thuê');
    await expect(row).not.toContainText('Chưa có giá');
    await expect(row.getByRole('button', { name: /Sửa tủ|Lưu trữ tủ/ })).toHaveCount(0);
    await expect(page.locator('.inventory-page')).toHaveCount(1);
    await expect(page.locator('.rent-board')).toHaveCount(0);
    await row.getByRole('button', { name: 'Giá loại tủ', exact: true }).click();
    const management = page.getByRole('dialog', { name: 'Loại tủ và giá thuê', exact: true });
    await expect(management).toBeVisible();
    await expect(management.getByText(/Danh sách tủ/)).toHaveCount(0);
    await management.getByRole('button', { name: /Đóng/ }).click();
    const legacy = table.getByRole('row').filter({ hasText: 'OLD-1' });
    await expect(legacy).toContainText(/15\.000\s*[đ₫] \/ năm · Giá tủ đã lưu/);
    fee = 30000;
    state = 'REPAIR';
    await page.getByRole('button', { name: 'Làm mới danh sách tủ', exact: true }).click();
    await expect(row).toContainText(/30\.000\s*[đ₫] \/ năm · Giá loại tủ/);
    await expect(row.getByText('Bảo trì', { exact: true })).toBeVisible();
    await expect(row).not.toContainText('Có thể cấp khi duyệt thuê');
    state = 'STOCK';
    enabled = false;
    await page.getByRole('button', { name: 'Làm mới danh sách tủ', exact: true }).click();
    await expect(row).toContainText('Loại tủ tạm ngừng nhận đăng ký');
    await expect(legacy).toContainText(/15\.000\s*[đ₫] \/ năm · Giá tủ đã lưu/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: 'artifacts/type-inventory-' + width + '.png', fullPage: true });
  });
}
