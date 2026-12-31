import { test, expect } from '@playwright/test';
test('Admin assigns legacy units separately from stock transfers', async ({ page }) => {
  const units = [
    { id: 'a', state: 'STOCK', areaId: 'q1' },
    { id: 'b', state: 'RENTED', areaId: 'q1' },
    { id: 'c', state: 'LEGACY', areaId: '' },
    { id: 'd', state: 'STOCK', areaId: '' },
  ].map((u) => ({ ...u, code: 'K-' + u.id, name: 'Tủ ' + u.id }));
  const writes: string[] = [];
  await page.route('**/hub/**', (r) => r.fulfill({ status: 503 }));
  await page.route('**/api/**', async (r) => {
    const req = r.request();
    const path = new URL(req.url()).pathname;
    if (path === '/api/auth/me')
      return r.fulfill({ json: { id: 'admin', role: 'ADMIN', name: 'Admin' } });
    if (path === '/api/kiosk-rentals') {
      if (req.method() === 'POST') {
        const body = req.postDataJSON();
        writes.push(body.id);
        const unit = units.find((u) => u.id === body.id);
        if (unit && body.action === 'transfer') unit.areaId = body.areaId;
        return r.fulfill({ json: {} });
      }
      return r.fulfill({
        json: {
          types: [],
          units,
          requests: [],
          areas: ['q1', 'q9'].map((id) => ({ id, name: id, managerId: 'm', stock: {} })),
        },
      });
    }
    return r.fulfill({ json: [] });
  });
  await page.goto('/admin/slots');
  const button = (name: RegExp) => page.getByRole('button', { name });
  await button(/^Tủ chưa phân vùng/).click();
  await expect(page.locator('.unit-choice input[type=checkbox]')).toHaveCount(3);
  await page.getByLabel(/Chọn cả trang/).check();
  await page.getByLabel('Khu vực tiếp nhận').selectOption('q9');
  await button(/^Gán khu vực/).click();
  expect(writes).toEqual([]);
  await button(/^Xác nhận$/).click();
  await expect(page.getByText('Không còn tủ chưa phân vùng.')).toBeVisible();
  expect(writes).toEqual(['c', 'd']);
  await button(/^Điều chuyển kho/).click();
  await expect(page.getByRole('radio')).toHaveCount(2);
  await page.getByLabel(/K-a/).check();
  await expect(page.getByLabel('Chuyển đến kho').locator('option')).toHaveCount(2);
  await page.getByLabel('Chuyển đến kho').selectOption('q9');
});
