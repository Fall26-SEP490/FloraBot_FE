import { test, expect } from '@playwright/test';

for (const [width, slotCount] of [
  [1440, 4],
  [390, 4],
  [390, 5],
  [390, 6],
  [1440, 8],
  [390, 10],
  [1440, 12],
  [390, 14],
  [1440, 18],
]) {
  test(`seller switches only selected empty slots for ${slotCount} compartments at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const writes: unknown[] = [];
    const codes = Array.from({ length: slotCount }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);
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
          json: codes.map((code, i) => ({
            id: `slot-${i}`,
            slotCode: code,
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
            slots: codes.map((code, i) => ({
              id: 'slot-' + i,
              code,
              zone: i === 2 && !writes.length ? 'PREORDER' : 'WALK_IN',
              reason:
                i === 3
                  ? 'Đang giữ cho khách'
                  : i === 1
                    ? 'Cần kỹ thuật viên xác nhận cảm biến hoa'
                    : null,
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
    const doorLabels = codes.map((code) => new RegExp(code));
    await expect(doors).toHaveText(doorLabels);
    const positions = await doors.evaluateAll((items) =>
      items.map((item) => {
        const { x, y } = item.getBoundingClientRect();
        return { x, y };
      }),
    );
    const leftCount = Math.ceil(slotCount / 2);
    const topLeft = positions[0];
    const topRight = positions[leftCount];
    expect(topRight.x).toBeGreaterThan(topLeft.x);
    for (let row = 0; row < leftCount; row++) {
      const left = positions[row];
      const right = positions[leftCount + row];
      expect(left.x).toBe(topLeft.x);
      if (right) {
        expect(right.x).toBe(topRight.x);
        expect(right.y).toBe(left.y);
      }
      if (row > 0) expect(left.y).toBeGreaterThan(positions[row - 1].y);
    }
    await expect(doors.nth(1)).toBeDisabled();
    await expect(doors.nth(1)).toContainText('Cần kỹ thuật viên xác nhận cảm biến hoa');
    await expect(doors.nth(3)).toBeDisabled();
    await expect(doors.nth(3)).toContainText('Đang giữ cho khách');
    await doors.nth(0).click();
    await expect(doors.nth(0)).toHaveAttribute('aria-pressed', 'true');
    await doors.nth(2).click();
    await expect(doors.nth(0)).toHaveAttribute('aria-pressed', 'false');
    await expect(doors.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await expect(doors).toHaveText(doorLabels);
    await expect(
      modal.getByText(`Sau khi đổi · ${slotCount} bán tại chỗ · 0 đặt trước`),
    ).toBeVisible();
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
