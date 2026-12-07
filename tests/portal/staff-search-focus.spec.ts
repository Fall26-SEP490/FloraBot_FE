import { expect, test } from '@playwright/test';

test('staff search draws one focus ring around the icon and input', async ({ page }) => {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') {
      return route.fulfill({
        json: { id: 'staff-1', name: 'Nhân viên', role: 'SELLER_STAFF', sellerId: 'shop-1' },
      });
    }
    if (path === '/api/staff/tasks') {
      return route.fulfill({ json: { items: [], page: 1, hasMore: false } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto('/staff');
  const search = page.getByRole('searchbox', { name: 'Tìm công việc trong danh sách' });
  const field = search.locator('..');
  await search.click();
  await expect(search).toBeFocused();
  await expect(search).toHaveCSS('outline-style', 'none');
  await expect(search).toHaveCSS('box-shadow', 'none');
  await expect(field).toHaveCSS('outline-width', '2px');
  await search.fill('Bình An');
  await expect(search).toHaveValue('Bình An');

  await page.keyboard.press('Shift+Tab');
  await expect(field).toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Tab');
  await expect(search).toBeFocused();
  await expect(search).toHaveCSS('outline-style', 'none');
  await expect(field).toHaveCSS('outline-style', 'solid');

  await page.emulateMedia({ forcedColors: 'active' });
  await expect(search).toHaveCSS('outline-style', 'none');
  await expect(field).toHaveCSS('outline-style', 'solid');
});
