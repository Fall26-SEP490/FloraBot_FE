import { expect, test, type Page } from '@playwright/test';
import { setupManagerUsability } from '../fixtures/manager-usability';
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

async function workspaceStyles(page: Page) {
  await expect(page.locator('.workspace-sidebar')).toHaveCSS('background-color', 'rgb(23, 62, 51)');
  await expect(page.locator('.dashboard-header')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  );
  await page.locator('.dashboard-brand img').evaluate((image: HTMLImageElement) => image.decode());
  await expect(page.locator('.site-support-control')).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  return page.evaluate(() => {
    const measure = (selector: string) => {
      const node = document.querySelector(selector)!;
      const style = getComputedStyle(node);
      const { width, height, x, y } = node.getBoundingClientRect();
      return { width, height, x, y, background: style.backgroundColor, radius: style.borderRadius };
    };
    return {
      header: measure('.dashboard-header'),
      logo: measure('.dashboard-brand img'),
      sidebar: measure('.workspace-sidebar'),
      phone: measure('.site-hotline-button .site-support-icon'),
      chat: measure('.flower-advisor-launch .site-support-icon'),
    };
  });
}

for (const width of [390, 1440]) {
  test(
    'Manager uses the Seller header, sidebar and support controls at ' + width,
    async ({ page, context }) => {
      const seller = await context.newPage();
      for (const tab of [page, seller]) await tab.setViewportSize({ width, height: 900 });
      await setupSellerUsability(seller);
      await seller.goto('/seller');
      const expected = await workspaceStyles(seller);
      await seller.close();
      await setupManagerUsability(page);
      await page.goto('/operations');
      expect(await workspaceStyles(page)).toEqual(expected);
      const role = page.locator('.dashboard-header .user-menu-caption');
      await expect(role).toHaveText('Quản lý vận hành');
      expect(await role.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.getByRole('button', { name: 'Tư vấn FloraBot', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Tư vấn FloraBot' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Tư vấn FloraBot' })).toHaveCount(0);
      if (width === 390) {
        await page.getByRole('button', { name: 'Mở danh mục quản lý' }).click();
        await expect(page.getByRole('link', { name: 'Sự cố & công việc' })).toBeVisible();
        await page.screenshot({ path: 'artifacts/manager-menu-mobile.png' });
      }
    },
  );
}
