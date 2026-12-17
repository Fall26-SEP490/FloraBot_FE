import { test, expect } from '@playwright/test';

for (const width of [390, 1440]) {
  test('group inventory and search across types ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const units = Array.from({ length: 12 }, (_, index) => ({
      id: 'unit' + index,
      typeId: index < 11 ? 'a' : 'b',
      code: 'TU-' + index,
      name: 'Kiosk ' + index,
      state: 'STOCK',
      status: 'OFFLINE',
      totalSlots: index < 11 ? 4 : 6,
      rentalStatus: 'UNRENTED',
      walkInSlots: 0,
      preorderSlots: 0,
    }));
    await page.route('**/api/**', (r) => {
      const path = new URL(r.request().url()).pathname;
      if (path === '/api/auth/me')
        return r.fulfill({ json: { id: 'manager', role: 'OPERATIONS_MANAGER', name: 'Manager' } });
      if (path === '/api/kiosk-rentals')
        return r.fulfill({
          json: {
            types: [
              { id: 'a', name: 'Tiêu chuẩn', fee: 20000, slots: 4, available: 11, enabled: true },
              { id: 'b', name: 'Cỡ lớn', fee: 30000, slots: 6, available: 1, enabled: true },
            ],
            units,
            requests: [],
            configured: true,
          },
        });
      if (path === '/api/operations/kiosks/rental-inventory') return r.fulfill({ json: units });
      return r.fulfill({ json: [] });
    });
    await page.goto('/operations/kiosks');
    const groups = page.getByRole('region', { name: 'Kho theo loại tủ' });
    await expect(groups).toContainText('2 nhóm · 12 tủ', { timeout: 45000 });
    expect(await groups.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await groups.getByRole('button', { name: /Tiêu chuẩn/ }).click();
    await expect(page.getByText('TU-11', { exact: true })).toHaveCount(0);
    await page.locator('#inventory-search').fill('co lon');
    await expect(page.getByText('TU-11', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Loại tủ và giá thuê', exact: true }).click();
    const catalog = page.getByRole('region', { name: 'Kho và giá thuê' });
    await expect(catalog.getByText('11 tủ', { exact: true })).toBeVisible();
    await page.screenshot({ path: 'artifacts/type-catalog-' + width + '.png' });
    await catalog.getByRole('button', { name: 'Giá và thông tin Tiêu chuẩn' }).click();
    await expect(catalog.getByRole('spinbutton', { name: 'Giá thuê 12 tháng (đ)' })).toHaveValue(
      '20000',
    );
    expect(await catalog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
}
test('seller refund is in rental history even without active subscriptions', async ({ page }) => {
  await page.route('**/api/**', (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === '/api/auth/me')
      return r.fulfill({
        json: {
          id: 'owner',
          sellerId: 'shop',
          role: 'SELLER',
          sellerStatus: 'ACTIVE',
          packageExpiresAt: '2030-12-01',
          name: 'Seller',
        },
      });
    if (path === '/api/kiosk-rentals')
      return r.fulfill({ json: { types: [], units: [], requests: [], configured: true } });
    if (path === '/api/member/kiosk-applications/current')
      return r.fulfill({
        json: {
          id: 'application1',
          status: 'REFUNDED',
          shopName: 'Hoa Mai',
          contactEmail: 'shop@example.test',
          phone: '0900000000',
          installationAddress: 'Q1',
          totalSlots: 4,
          bankName: 'MB',
          bankAccountSuffix: '7272',
          annualFee: 20000,
          createdAt: '2026-12-01T00:00:00Z',
        },
      });
    if (path.endsWith('/subscriptions')) return r.fulfill({ json: { subscriptions: [] } });
    return r.fulfill({ json: [] });
  });
  await page.goto('/seller/subscriptions');
  await expect(page.getByText(/Đã hoàn tiền về MB/)).toBeVisible({ timeout: 45000 });
  await page.goto('/thue-kiosk');
  await expect(page.getByText('Thuê thêm kiosk', { exact: true }).first()).toBeVisible({
    timeout: 45000,
  });
  await expect(page.locator('[data-terminal-status="REFUNDED"]')).toHaveCount(0);
});

test('stock history identifies the kiosk and occupied slots cannot be bulk-selected', async ({
  page,
}) => {
  const slots = ['S01', 'S02', 'S03'].map((code, index) => ({
    id: code,
    code,
    slotCode: code,
    kioskId: 'unit',
    zone: 'WALK_IN',
    status: index ? 'RENTED_EMPTY' : 'STOCKED',
    bouquetId: index ? null : 'bouquet',
    reason: index === 2 ? 'Đang giữ cho khách' : null,
  }));
  await page.route('**/api/**', (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === '/api/auth/me')
      return r.fulfill({
        json: {
          id: 'owner',
          sellerId: 'shop',
          role: 'SELLER',
          sellerStatus: 'ACTIVE',
          name: 'Seller',
        },
      });
    if (path.endsWith('/kiosks'))
      return r.fulfill({
        json: [{ id: 'unit', name: 'Tủ Hoa Mai', code: 'K01', status: 'ONLINE' }],
      });
    if (path.endsWith('/slots')) return r.fulfill({ json: slots });
    if (path.endsWith('/slot-layout'))
      return r.fulfill({ json: { slots, revision: '1', blocked: null } });
    if (path.endsWith('/inventory-history'))
      return r.fulfill({ json: { items: [], hasMore: false } });
    return r.fulfill({ json: [] });
  });
  await page.goto('/seller/stock');
  const layout = page.getByRole('region', { name: 'Đổi ô tủ', exact: true });
  await expect(layout.locator('[data-flowers=true]')).toBeDisabled();
  await expect(layout.locator('.slot-flower-lock')).toHaveCount(1);
  await layout.getByRole('button', { name: 'Chọn tất cả 1 ô trống' }).click();
  await expect(layout.getByRole('button', { name: /S01/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await page.getByRole('button', { name: 'Lịch sử', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tủ Hoa Mai · K01' })).toBeVisible();
});
