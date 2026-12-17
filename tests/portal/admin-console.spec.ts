import { test, expect } from '@playwright/test';
import { setupAdminSurfaces } from '../fixtures/admin-surfaces';
for (const width of [390, 1440]) {
  test('Admin dashboard and review links ' + width, async ({ page }) => {
    await setupAdminSurfaces(page);
    await page.setViewportSize({ width, height: 940 });
    const check = async (name: string) => {
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        .toBe(true);
      await page.screenshot({ path: 'artifacts/admin-console-' + name + '-' + width + '.png' });
    };
    await page.goto('/admin');
    await expect(page.locator('.admin-work-queue .admin-queue-count')).toHaveCount(2);
    await expect(page.locator('.admin-feed')).toHaveCount(3);
    await check('overview');
    await page.goto('/admin/approvals');
    await expect(page.locator('.admin-queue-count')).toHaveCount(4);
    if (width > 1000) {
      const heights = await page
        .locator('.admin-approval-center .admin-section-heading')
        .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().bottom));
      expect(heights[0]).toBe(heights[1]);
    }
    await check('approval');
    await page.getByRole('checkbox', { name: 'Chỉ hiện mục có yêu cầu', exact: true }).click();
    await expect(page.locator('.admin-monitor-section article')).toHaveCount(2);
    for (const path of ['tasks', 'incidents', 'orders', 'shops']) {
      await page.goto('/admin/' + path);
      await expect(page.locator('main table').first()).toBeVisible();
      await check(path);
    }
    await page.route('**/api/kiosk-rentals', (r) =>
      r.fulfill({
        json: {
          types: [
            {
              id: 'type',
              name: 'Tủ tiêu chuẩn',
              slots: 4,
              fee: 20000,
              available: 1,
              enabled: true,
            },
          ],
          units: [{ typeId: 'type', id: 'test', name: 'Tủ A', code: 'TU01', state: 'STOCK' }],
          requests: [],
          configured: true,
        },
      }),
    );
    await page.goto('/admin/installations');
    await page.locator('.admin-rental-stock>summary').click();
    await page.getByRole('button', { name: 'Giá và thông tin Tủ tiêu chuẩn' }).click();
    await expect(page.getByText('Danh sách tủ (1)')).toBeVisible();
    await check('stock');
  });
}
for (const width of [390, 1440]) {
  test('Admin scoped details ' + width, async ({ page }) => {
    await setupAdminSurfaces(page);
    await page.setViewportSize({ width, height: 870 });
    await page.route('**/api/sellers/ui-shop/subscriptions*', (r) =>
      r.fulfill({ json: { subscriptions: [], hasMore: false } }),
    );
    const photoUrl = '/api/admin/evidence/11111111-1111-1111-1111-111111111111';
    await page.route('**' + photoUrl, (r) =>
      r.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
          'base64',
        ),
      }),
    );
    await page.route('**/api/admin/sellers/ui-shop/report-kiosks', (r) => r.fulfill({ json: [] }));
    await page.route('**/api/admin/complaints/ui-complaint', (r) =>
      r.fulfill({
        json: {
          complaint: { status: 'OPEN', orderTotal: 150000, reason: 'Hoa nhỏ hơn mô tả' },
          items: [{ name: 'Hoa hồng', quantity: 1, unitPrice: 150000 }],
          evidence: { items: [{ id: 'one', url: photoUrl }], hasMore: false },
        },
      }),
    );
    const check = async (name: string) => {
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        .toBe(true);
      await page.screenshot({
        animations: 'disabled',
        path: 'artifacts/detail-' + name + '-' + width + '.png',
      });
    };
    await page.goto('/admin/shops');
    await expect(page.locator('.shop-actions button')).toHaveCount(1);
    await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).first().click();
    await expect(page.locator('.admin-seller-report-tabs [aria-pressed=true]')).toContainText(
      'Đơn mua',
    );
    await expect(page).toHaveURL(/admin\/shops$/);
    await check('report');
    await page.getByRole('button', { name: 'Lịch sử thuê & kỳ hạn' }).click();
    await expect(page.getByRole('region', { name: /Lịch sử thuê kiosk của/ })).toBeVisible();
    await check('leases');
    await page.goto('/admin/incidents');
    await page.locator('.admin-incidents tbody button').first().click();
    await expect(page.locator('.admin-monitor-dialog .incident-detail h3').first()).toBeVisible();
    await expect
      .poll(
        async () =>
          (await page.locator('.admin-monitor-dialog .management-modal-header').boundingBox())
            ?.height,
      )
      .toBeLessThan(140);
    await check('incident');
    await page.goto('/admin/complaints');
    await page.locator('.admin-complaints summary').first().click();
    await expect(page.locator('.complaint-decision form')).toBeVisible();
    if (width > 1000)
      expect(
        await page
          .locator('.complaint-decision')
          .evaluate(
            (el) =>
              el.getBoundingClientRect().left >
              el.previousElementSibling!.getBoundingClientRect().right,
          ),
      ).toBe(true);
    const img = page.locator('.complaint-proof img');
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth))
      .toBeGreaterThan(0);
    await check('complaint');
    await img.dispatchEvent('error');
    await expect(page.getByText('Không tải được ảnh xem trước.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Xem ảnh phản ánh 1' })).toHaveAttribute(
      'href',
      photoUrl,
    );
    await page.route('**/api/admin/accounts/ui-manager/profile', (r) =>
      r.fulfill({
        json: {
          fullName: 'Quản lý thử nghiệm',
          status: 'ACTIVE',
          role: 'OPERATIONS_MANAGER',
          updatedAt: '2026-12-01T12:00:00Z',
        },
      }),
    );
    for (const [path, button, detail] of [
      ['slots', '.allocation-shop-table tbody button', '.allocation-kiosk-body'],
      ['tasks', '#staff-tasks tbody button', '.admin-monitor-dialog .staff-task-card'],
      [
        'installations',
        '.operations-queue-section tbody button',
        '.installation-record-dialog .detail-panel-content',
      ],
      [
        'accounts',
        '.management-table tbody button',
        '.admin-account-profile-dialog .management-details',
      ],
    ]) {
      await page.goto('/admin/' + path);
      await page.locator(button).first().click();
      await expect(page.locator(detail).first()).toBeVisible();
      if (path === 'installations') {
        await expect(page.locator('.admin-rental-info')).toBeVisible();
        await page.locator('.admin-rental-info').scrollIntoViewIfNeeded();
      }
      await check(path);
    }
  });
}
