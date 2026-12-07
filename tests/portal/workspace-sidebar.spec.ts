import { expect, test } from '@playwright/test';
import { setupSellerUsability, shopId } from '../fixtures/seller-usability';

for (const [role, path] of [
  ['SELLER', '/seller'],
  ['SELLER_STAFF', '/staff'],
  ['TECHNICIAN', '/technician'],
] as const) {
  test(`${role} sidebar keeps its top edge below the resized header`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 620 });
    if (role === 'SELLER') {
      await setupSellerUsability(page);
    } else {
      await page.route('**/api/**', (route) =>
        route.fulfill({ json: { items: [], page: 1, hasMore: false } }),
      );
      await page.route('**/api/auth/me', (route) =>
        route.fulfill({ json: { id: 'staff', name: 'Nhân viên', role, sellerId: shopId } }),
      );
    }
    await page.goto(path);
    const header = page.locator('.dashboard-header');
    const sidebar = page.locator('.workspace-sidebar');
    await expect(sidebar).toBeVisible();
    await page.addStyleTag({
      content:
        '.dashboard-content { min-height: 1800px; } .dashboard-header { min-height: 120px !important; }',
    });
    await page.evaluate(() => window.scrollTo(0, 450));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    await expect
      .poll(async () => (await sidebar.boundingBox())!.y - (await header.boundingBox())!.height)
      .toBeCloseTo(0, 0);
    await sidebar.hover();
    await expect
      .poll(async () => (await sidebar.boundingBox())!.y - (await header.boundingBox())!.height)
      .toBeCloseTo(0, 0);
  });
}
