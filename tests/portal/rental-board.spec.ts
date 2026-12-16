import { test, expect } from '@playwright/test';
for (const width of [375, 1440]) {
  test('Renter submits a type for approval at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 980 });
    let submitted: Record<string, unknown> | undefined;
    await page.route('**/api/**', (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === '/api/auth/me')
        return route.fulfill({
          json: {
            id: 'owner',
            name: 'Lan',
            role: 'SELLER',
            sellerId: 'shop',
            sellerStatus: 'ACTIVE',
          },
        });
      if (p.endsWith('/current')) return route.fulfill({ status: 404, json: {} });
      if (p === '/api/kiosk-rentals') {
        if (route.request().method() === 'POST') {
          submitted = route.request().postDataJSON();
          return route.fulfill({ json: { id: 'r' } });
        }
        return route.fulfill({
          json: {
            configured: true,
            types: [
              { id: 'a', name: 'Mini', fee: 50000, slots: 2, enabled: true, available: 0 },
              { id: 'b', name: 'Standard', fee: 80000, slots: 4, enabled: true, available: 1 },
            ],
            requests: submitted
              ? [{ ...submitted, id: 'r', state: 'WAITING', typeName: 'Standard' }]
              : [],
            units: [],
          },
        });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/thue-kiosk');
    const board = page.locator('.rent-board');
    await expect(board.getByRole('button', { name: 'Hết hàng' })).toBeDisabled();
    await board.locator('summary').filter({ hasText: 'Đăng ký thuê' }).click();
    await board.getByLabel('Điện thoại').fill('0901234567');
    await board.getByLabel('Địa chỉ muốn lắp').fill('Quận 9');
    await board.getByLabel('Phân chia ô').selectOption('2');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await board.getByRole('button', { name: 'Gửi hồ sơ chờ duyệt' }).click();
    await expect(board.getByText(/Chờ duyệt · Standard/)).toBeVisible();
    expect(submitted).toMatchObject({ id: 'b', action: 'request', walk: '2' });
  });
}
