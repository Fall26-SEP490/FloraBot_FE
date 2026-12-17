import { test, expect } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`seller switches only selected empty slots at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    const writes: unknown[] = [];
    await page.setViewportSize({ width, height: 960 });
    await page.route('**/api/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/me')
        return route.fulfill({
          json: {
            id: 'layout-user',
            name: 'Shop',
            role: 'SELLER',
            sellerId: 'layout-shop',
            sellerStatus: 'ACTIVE',
          },
        });
      if (path === '/api/sellers/layout-shop/kiosks')
        return route.fulfill({
          json: [{ id: 'layout-kiosk', name: 'Kiosk', code: 'K01', status: 'ONLINE' }],
        });
      if (path === '/api/me/kiosks/layout-kiosk/slots')
        return route.fulfill({
          json: Array.from({ length: 4 }, (_, i) => ({
            id: `slot-${i}`,
            slotCode: `A0${i + 1}`,
            kioskId: 'layout-kiosk',
            status: 'RENTED_EMPTY',
            zone: i < 2 ? 'WALK_IN' : 'PREORDER',
            bouquetId: null,
            sensorEnabled: false,
          })),
        });
      if (path === '/api/me/kiosks/layout-kiosk/slot-layout') {
        if (route.request().method() === 'POST') {
          writes.push(route.request().postDataJSON());
          return route.fulfill({ status: 204 });
        }
        return route.fulfill({
          json: {
            revision: 'r' + writes.length,
            waiting: 1,
            otherPreorder: false,
            slots: Array.from({ length: 4 }, (_, i) => ({
              id: 'slot-' + i,
              code: 'A0' + (i + 1),
              zone: i === 2 && !writes.length ? 'PREORDER' : 'WALK_IN',
              reason: i === 3 ? 'Đang giữ cho khách' : null,
            })),
          },
        });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/seller/stock');
    const modal = page.getByRole('region', { name: 'Đổi ô tủ', exact: true });
    await expect(modal).toBeVisible();
    const doors = modal.getByRole('figure').getByRole('button');
    await expect(doors).toHaveText([/A01/, /A02/, /A03/, /A04/]);
    await expect(doors.nth(3)).toBeDisabled();
    await expect(doors.nth(3)).toContainText('Đang giữ cho khách');
    await doors.nth(0).click();
    await expect(doors.nth(0)).toHaveAttribute('aria-pressed', 'true');
    await doors.nth(2).click();
    await expect(doors.nth(0)).toHaveAttribute('aria-pressed', 'false');
    await expect(doors.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await expect(doors).toHaveText([/A01/, /A02/, /A03/, /A04/]);
    await expect(modal.getByText('Sau khi đổi · 4 bán tại chỗ · 0 đặt trước')).toBeVisible();
    await expect(modal.getByText(/Cần giữ|Chạm vào|Shop sẽ tạm ẩn/)).toHaveCount(0);
    await modal.getByRole('button', { name: 'Chuyển 1 ô sang bán tại chỗ' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await modal.getByRole('button', { name: 'Xác nhận đổi' }).click();
    await expect(modal.getByText('Đã chuyển 1 ô sang bán tại chỗ.')).toBeVisible();
    expect(writes).toEqual([{ slotIds: ['slot-2'], zone: 'WALK_IN', revision: 'r0' }]);
  });
}
