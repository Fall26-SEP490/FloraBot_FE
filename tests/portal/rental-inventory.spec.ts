import { chooseOption } from '../fixtures/select';
import { test, expect } from '@playwright/test';
for (const width of [390, 1440]) {
  test('Inventory synchronizes type price and warehouse states at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 });
    let fee = 20000,
      state = 'STOCK',
      enabled = true,
      connection = 'OFFLINE';
    const updates: unknown[] = [];
    let keyReads = 0;
    await page.route('**/api/**', (r) => {
      const path = new URL(r.request().url()).pathname;
      if (path === '/api/auth/me')
        return r.fulfill({ json: { id: 'manager', name: 'Manager', role: 'OPERATIONS_MANAGER' } });
      if (path === '/api/kiosk-rentals' && r.request().method() === 'POST') {
        const change = r.request().postDataJSON();
        updates.push(change);
        state = change.action;
        return r.fulfill({ json: {} });
      }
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
              {
                id: 'k1',
                typeId: 't1',
                code: 'FB-4-NEW',
                name: 'Tủ mới',
                state,
                nextFee: fee,
                managedByMe: true,
              },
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
              status: connection,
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
      if (path === '/api/operations/kiosks/k1/connection-key') {
        expect(r.request().method()).toBe('POST');
        expect(r.request().postData()).toBeNull();
        keyReads++;
        return r.fulfill({ json: { kioskId: 'k1', apiKey: 'synthetic-kiosk-key' } });
      }
      return r.fulfill({ json: [] });
    });
    await page.clock.install();
    if (width === 1440) {
      await page.goto('/operations');
      await page.getByRole('link', { name: 'Danh sách tủ', exact: true }).click();
    } else await page.goto('/operations/kiosks');
    const table = page.getByRole('table', { name: 'Danh sách tủ' });
    const row = table.getByRole('row').filter({ hasText: 'FB-4-NEW' });
    const rate = row.getByRole('button', { name: /Giá loại tủ/ });
    await expect(rate).toContainText(/20\.000\s*[đ₫]/);
    await expect(row.getByText('Trong kho', { exact: true })).toBeVisible();
    await expect(row).not.toContainText('Có thể cấp khi duyệt thuê');
    await row.getByRole('button', { name: 'Xem tủ FB-4-NEW' }).click();
    const detail = page.getByRole('dialog', { name: 'Tủ mới' });
    await expect(detail).toContainText('Tự chia ô khi đăng ký thuê');
    await expect(detail).toContainText('Có thể cấp khi duyệt thuê');
    await expect(detail).toContainText(/20\.000\s*[đ₫] \/ năm/);
    await expect(detail.getByText('Ngoại tuyến', { exact: true })).toBeVisible();
    connection = 'ONLINE';
    await page.clock.fastForward(11_000);
    await expect(detail.getByText('Đang kết nối', { exact: true })).toBeVisible();
    await detail.getByText('Thiết bị và khóa kết nối', { exact: true }).click();
    expect(keyReads).toBe(0);
    await detail.getByRole('button', { name: 'Xem khóa API' }).click();
    await expect(detail.locator('.kiosk-connection-key')).toContainText('Mã tủ');
    await expect(detail.getByLabel('Khóa bí mật thiết bị')).toHaveValue('synthetic-kiosk-key');
    await expect(detail.getByLabel('Mật khẩu hiện tại')).toHaveCount(0);
    await detail.getByRole('button', { name: 'Ẩn khóa' }).click();
    await expect(detail.getByLabel('Khóa bí mật thiết bị')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(detail).toHaveCount(0);
    await expect(row.getByText('Đang kết nối', { exact: true })).toBeVisible();
    await row.getByRole('button', { name: 'Đổi trạng thái tủ FB-4-NEW' }).click();
    const stock = page.getByRole('dialog', { name: 'Đổi trạng thái kho' });
    await expect(stock).toContainText('Trong kho');
    await chooseOption(stock.getByRole('combobox'), 'REPAIR');
    expect(updates).toEqual([]);
    await stock.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Chuyển tủ sang bảo trì?' })
      .getByRole('button', { name: 'Xác nhận', exact: true })
      .click();
    await expect(stock).toHaveCount(0);
    await expect(row.getByText('Bảo trì', { exact: true })).toBeVisible();
    expect(updates).toEqual([{ action: 'REPAIR', id: 'k1' }]);
    await expect(row).not.toContainText('Chưa có giá');
    await expect(row.getByRole('button', { name: /Sửa tủ|Lưu trữ tủ/ })).toHaveCount(0);
    await expect(page.locator('.inventory-page')).toHaveCount(1);
    await expect(page.locator('.rent-board')).toHaveCount(0);
    await rate.click();
    const management = page.getByRole('dialog', { name: 'Loại tủ và giá thuê', exact: true });
    await expect(management).toBeVisible();
    await expect(management.getByText(/Danh sách tủ/)).toHaveCount(0);
    await management.getByRole('button', { name: /Đóng/ }).click();
    const legacy = table.getByRole('row').filter({ hasText: 'OLD-1' });
    await expect(legacy.getByTitle('Giá tủ đã lưu')).toContainText(/15\.000\s*[đ₫]/);
    await expect(table.getByRole('columnheader', { name: 'Shop đang thuê' })).toHaveCount(1);
    const tenant = width === 390 ? 'Shop đang thuê Shop cũ' : 'Shop cũ';
    await expect(legacy.getByRole('cell', { name: tenant, exact: true })).toBeVisible();
    fee = 30000;
    state = 'REPAIR';
    await page.getByRole('button', { name: 'Làm mới danh sách tủ', exact: true }).click();
    await expect(rate).toContainText(/30\.000\s*[đ₫]/);
    await expect(row.getByText('Bảo trì', { exact: true })).toBeVisible();
    await expect(row).not.toContainText('Có thể cấp khi duyệt thuê');
    state = 'STOCK';
    enabled = false;
    await page.getByRole('button', { name: 'Làm mới danh sách tủ', exact: true }).click();
    await expect(row.getByTitle('Loại tủ tạm ngừng nhận đăng ký')).toHaveText('Ngừng đăng ký');
    await expect(legacy.getByTitle('Giá tủ đã lưu')).toContainText(/15\.000\s*[đ₫]/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: 'artifacts/type-inventory-' + width + '.png', fullPage: true });
  });
}
