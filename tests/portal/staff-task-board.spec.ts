import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`Staff sheet sorts all API pages, filters and paginates at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 960 });
    const task = (n: number, status = 'ASSIGNED') => ({
      id: `task-${n}`,
      kioskId: `kiosk-${n}`,
      kioskName: `Kiosk ${n}`,
      kind: 'DELIVERY',
      status,
      version: 1,
      address: 'Thủ Đức',
      instructions: `Giao hoa theo yêu cầu ${n}`,
      report: `Báo cáo ${n}`,
      createdAt: new Date(Date.UTC(2026, 10, n)).toISOString(),
      updatedAt: new Date(Date.UTC(2026, 11, 32 - n)).toISOString(),
    });
    await page.route('**/hub/**', (route) => route.abort());
    await page.route('**/api/**', (route) => {
      const u = new URL(route.request().url());
      if (u.pathname === '/api/auth/me')
        return route.fulfill({
          json: {
            id: 'staff',
            name: 'Nhân viên Hoa',
            role: 'SELLER_STAFF',
            sellerId: 'shop',
          },
        });
      if (u.pathname === '/api/staff/tasks') {
        const status = u.searchParams.get('status');
        const number = Number(u.searchParams.get('page'));
        const items =
          status === 'ASSIGNED'
            ? Array.from({ length: 10 }, (_, i) => task((number - 1) * 10 + i + 1))
            : status === 'COMPLETED'
              ? [task(1, status), task(2, status)]
              : [];
        return route.fulfill({
          json: { items, page: number, hasMore: status === 'ASSIGNED' && number === 1 },
        });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/staff');
    async function checkToolbarAlignment() {
      const search = await page.getByRole('searchbox').locator('..').boundingBox();
      const kiosk = await page.getByRole('combobox', { name: 'Kiosk', exact: true }).boundingBox();
      const reload = await page
        .getByRole('button', { name: 'Tải lại công việc', exact: true })
        .boundingBox();
      expect(search!.height).toBe(44);
      expect(kiosk!.height).toBe(44);
      expect(reload!.height).toBe(44);
      expect(Math.abs(search!.y - reload!.y)).toBeLessThanOrEqual(1);
      if (width > 640) expect(Math.abs(search!.y - kiosk!.y)).toBeLessThanOrEqual(1);
    }
    const table = page.getByRole('table', { name: 'Công việc tại tủ', exact: true });
    const rows = table.locator('tbody tr');
    await expect(rows).toHaveCount(15);
    await checkToolbarAlignment();
    await expect(rows.first()).toContainText('Kiosk 20');
    await expect(page.getByRole('button', { name: 'Xóa bộ lọc' })).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Phân trang công việc' })).toContainText(
      'Trang 1 / 2',
    );
    await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
    await expect(rows).toHaveCount(5);
    await expect(rows.first()).toContainText('Kiosk 5');
    await page.getByRole('searchbox').fill('kiosk 20');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Kiosk 20');
    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
    await page.getByRole('button', { name: 'Đang thực hiện', exact: true }).click();
    await expect(table).toContainText('Không tìm thấy công việc phù hợp.');
    await expect(page.getByRole('navigation', { name: 'Phân trang công việc' })).toBeHidden();
    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
    await expect(rows).toHaveCount(15);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `test-results/staff-sheet-${width}.png`, fullPage: true });
    await page.goto('/staff/history');
    const history = page.getByRole('table', { name: 'Lịch sử công việc', exact: true });
    await expect(history.locator('tbody tr')).toHaveCount(2);
    await checkToolbarAlignment();
    // The older assignment has the more recent completion/update.
    await expect(history.locator('tbody tr').first()).toContainText('Kiosk 1');
    await history.getByRole('button', { name: 'Xem công việc tại Kiosk 1', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
}
