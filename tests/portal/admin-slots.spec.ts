import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/admin/withdrawals?*', (route) =>
    route.fulfill({ json: { items: [], page: 1, hasMore: false } }),
  );
  await page.route('**/api/admin/incidents?*', (route) =>
    route.fulfill({ json: { items: [], page: 1, hasMore: false } }),
  );
});

for (const width of [390, 1440]) {
  test(`Admin warehouse keeps device tools without direct assignments ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const kiosk = {
      id: '40000000-0000-0000-0000-000000000099',
      code: 'FPT-01',
      name: 'Đại học FPT',
      status: 'ONLINE',
      sellerId: null as string | null,
      sellerName: null as string | null,
      slotCount: 6,
    };

    let ready = false;
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          id: '10000000-0000-0000-0000-000000000001',
          name: 'Quản trị viên',
          role: 'ADMIN',
          sellerId: null,
          sellerStatus: null,
          packageExpiresAt: null,
        },
      }),
    );

    await page.route('**/api/admin/kiosks*', (r) =>
      r.fulfill(ready ? { json: [kiosk] } : { status: 503 }),
    );
    await page.route('**/api/admin/slots*', (r) => r.fulfill({ json: [] }));
    await page.goto('/admin/slots');
    const section = page.locator('.admin-slots');
    await expect(section.getByRole('alert')).toContainText('Chưa tải được kiosk');
    ready = true;
    await section.getByRole('button', { name: 'Làm mới danh sách kiosk' }).click();
    await section.getByLabel('Tìm kiosk hoặc shop').fill('không tìm thấy');
    await expect(section.getByText('Không có kiosk phù hợp với bộ lọc hiện tại.')).toBeVisible();
    await section.getByLabel('Tìm kiosk hoặc shop').fill('FPT-01');
    await expect(section.getByText('Phân công quản lý')).toHaveCount(0);
    await section.getByRole('button', { name: 'Xem thiết bị FPT-01' }).click();
    await expect(page.getByRole('button', { name: 'Xem các ô tủ' })).toBeVisible();
    await expect(page.getByText('Gán kiosk cho shop')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(section.getByRole('button', { name: 'Xem thiết bị FPT-01' })).toBeFocused();
    const audit = await new AxeBuilder({ page }).include('.admin-slots').analyze();
    expect(audit.violations.filter((x) => x.impact === 'critical')).toEqual([]);
  });
}
