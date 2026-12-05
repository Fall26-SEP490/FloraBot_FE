import { expect, test } from '@playwright/test';
import { setupSellerUsability, sampleRequest, shopId } from '../fixtures/seller-usability';

test('seller quote separates quantity, line totals and payment total', async ({
  page,
}, testInfo) => {
  await setupSellerUsability(page);
  const row = {
    ...sampleRequest,
    state: 'ORDERED',
    orderStatus: 'COMPLETED',
    quotedFlowerPrice: 20000,
    quotedAccessoryTotal: 70000,
    quotedPrice: 90000,
    instructions: 'Tôi muốn một bó hoa tặng bạn gái\nTặng sinh nhật, hoa tông pastel',
    quoteNote: 'Shop đồng ý nhận',
    quotedAccessories: [
      { accessoryId: 'a1', name: 'Nơ', quantity: 2, unitPrice: 10000, lineTotal: 20000 },
      { accessoryId: 'a2', name: 'Ruy băng', quantity: 2, unitPrice: 5000, lineTotal: 10000 },
      { accessoryId: 'a3', name: 'Túi cắm hoa', quantity: 2, unitPrice: 20000, lineTotal: 40000 },
    ],
  };
  await page.route(`**/api/sellers/${shopId}/preorders?*`, (route) =>
    route.fulfill({ json: { items: [row], page: 1, hasMore: false } }),
  );
  await page.goto('/seller/orders');
  await page.locator(`#preorder-${row.id} > summary > span`).last().click();
  const detail = page.getByRole('region', { name: 'Chi tiết báo giá' });
  await expect(detail.getByRole('columnheader', { name: 'SL', exact: true })).toBeVisible();
  await expect(detail.getByRole('row', { name: /Ruy băng/ })).toContainText('10.000');
  await expect(detail.getByText('90.000 đ', { exact: true })).toBeVisible();
  await expect(page.getByText('Ghi chú của shop', { exact: true })).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await detail.screenshot({ path: testInfo.outputPath(`quote-${width}.png`) });
  }
});
