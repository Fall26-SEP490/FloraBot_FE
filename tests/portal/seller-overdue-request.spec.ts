import { test, expect } from '@playwright/test';
import { setupSellerUsability, sampleRequest, shopId } from '../fixtures/seller-usability';

for (const width of [1440, 390]) {
  test(`overdue request detail is compact and actionable at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const model = await setupSellerUsability(page);
    await page.route(`**/api/sellers/${shopId}/preorders?*`, (route) =>
      route.fulfill({
        json: {
          items: [
            {
              ...sampleRequest,
              id: 'overdue-request',
              pickupAt: '2026-01-01T15:00:00Z',
              pickupBefore: '2026-01-01T17:00:00Z',
              instructions: 'Tặng sinh nhật, hoa tông pastel',
              requestedAccessories: [
                { accessoryId: 'bow', name: 'Nơ', quantity: 1 },
                { accessoryId: 'paper', name: 'Giấy gói hoa', quantity: 1 },
              ],
            },
          ],
          page: 1,
          hasMore: false,
        },
      }),
    );
    await page.goto('/seller/orders');
    await page.locator('#preorder-overdue-request > summary').click();
    const drawer = page.getByRole('dialog', { name: 'Yêu cầu overdue-' });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText('Đã quá lịch nhận', { exact: true })).toHaveCount(1);
    await expect(drawer.getByText(/Lịch nhận đã qua khi chưa có báo giá/)).toHaveCount(1);
    await expect(drawer.getByRole('button', { name: 'Báo giá hoặc từ chối' })).toHaveCount(0);
    await expect(drawer.getByRole('button', { name: 'Nhắn khách', exact: true })).toBeVisible();
    await expect(drawer.getByRole('button', { name: 'Hủy yêu cầu', exact: true })).toBeVisible();
    await expect(drawer.getByText('00:00 02/01/2026', { exact: false })).toHaveCount(0);
    expect(await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await drawer.screenshot({ path: testInfo.outputPath(`overdue-request-${width}.png`) });
    expect(model.writes).toEqual([]);
  });
}
