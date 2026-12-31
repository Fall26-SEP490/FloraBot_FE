import { expect, test } from '@playwright/test';

test('Seller sees a product cover only beside occupied slots', async ({ page }) => {
  const sellerId = '20000000-0000-0000-0000-000000000099';
  const kioskId = '50000000-0000-0000-0000-000000000099';
  const productId = '30000000-0000-0000-0000-000000000099';
  const url =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const data: Record<string, unknown> = {
    '/api/auth/me': {
      id: 'seller-user',
      role: 'SELLER',
      name: 'Shop',
      sellerId,
      sellerStatus: 'ACTIVE',
    },
    [`/api/sellers/${sellerId}/kiosks`]: [{ id: kioskId, name: 'Tủ kiểm thử', code: 'K01' }],
    [`/api/me/kiosks/${kioskId}/slots`]: [
      {
        id: 'a',
        kioskId,
        slotCode: 'S01',
        zone: 'WALK_IN',
        status: 'STOCKED',
        bouquetId: 'b',
        productId,
      },
      { id: 'c', kioskId, slotCode: 'S02', zone: 'PREORDER', status: 'RENTED_EMPTY' },
    ],
    '/api/me/products': [{ id: productId, name: 'Bạch Nguyệt', status: 'ACTIVE' }],
    [`/api/me/products/${productId}/photos`]: { items: [{ url }] },
  };
  await page.route('**/api/**', (route) =>
    route.fulfill({ json: data[new URL(route.request().url()).pathname] ?? { items: [] } }),
  );
  await page.goto('/seller/stock');
  const rows = page.locator('.stock-slots-table tbody tr');
  const flower = rows.filter({ hasText: 'S01' });
  const image = flower.locator('img');
  await expect(image).toHaveJSProperty('naturalWidth', 1);
  await expect(image.locator('..')).toHaveCSS('width', '48px');
  await expect(image.locator('..')).toHaveCSS('height', '48px');
  expect((await image.boundingBox())!.x).toBeLessThan(
    (await flower.getByText('Bạch Nguyệt').boundingBox())!.x,
  );
  const empty = rows.filter({ hasText: 'S02' });
  await expect(empty).toContainText('Ô trống');
  await expect(empty.locator('.stock-product-thumb')).toHaveCount(0);
});
