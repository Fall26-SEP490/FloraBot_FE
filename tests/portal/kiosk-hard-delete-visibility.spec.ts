import { test, expect } from '@playwright/test';
for (const scenario of [
  { state: 'STOCK', status: 'OFFLINE', mine: true, visible: true },
  { state: 'RETIRED', status: 'DISABLED', mine: true, visible: true },
  { state: 'REPAIR', status: 'OFFLINE', mine: true, visible: true },
  { state: 'STOCK', status: 'ONLINE', mine: true, visible: false },
  { state: 'STOCK', status: 'OFFLINE', mine: false, visible: false },
  { state: 'RENTED', status: 'OFFLINE', mine: true, visible: false },
]) {
  test(`Hard-delete visibility ${scenario.state} ${scenario.status} assigned=${scenario.mine}`, async ({
    page,
  }) => {
    let deleted = false;
    await page.route('**/api/**', (r) => {
      const path = new URL(r.request().url()).pathname;
      if (path === '/api/auth/me')
        return r.fulfill({ json: { id: 'manager', name: 'Manager', role: 'OPERATIONS_MANAGER' } });
      if (path === '/api/kiosk-rentals')
        return r.fulfill({
          json: {
            configured: true,
            types: [
              { id: 't1', name: 'Tủ 4 ô', slots: 4, fee: 20000, enabled: true, available: 1 },
            ],
            units: deleted
              ? []
              : [
                  {
                    id: 'k1',
                    typeId: 't1',
                    name: 'Tủ thử',
                    code: 'FB-TEST',
                    state: scenario.state,
                    managedByMe: scenario.mine,
                  },
                ],
            requests: [],
          },
        });
      if (path === '/api/operations/kiosks/rental-inventory')
        return r.fulfill({
          json: deleted
            ? []
            : [
                {
                  id: 'k1',
                  name: 'Tủ thử',
                  code: 'FB-TEST',
                  status: scenario.status,
                  totalSlots: 4,
                  walkInSlots: 2,
                  preorderSlots: 2,
                  rentalStatus: scenario.state,
                  canEdit: false,
                  availableForRent: false,
                  shopName: scenario.state === 'RENTED' ? 'Shop' : null,
                },
              ],
        });
      if (path === '/api/operations/kiosks/k1/hard-delete') {
        expect(r.request().method()).toBe('DELETE');
        deleted = true;
        return r.fulfill({ status: 204 });
      }
      return r.fulfill({ json: [] });
    });
    await page.goto('/operations/kiosks');
    await expect(page.getByRole('button', { name: 'Xem tủ FB-TEST', exact: true })).toBeVisible();
    const remove = page.getByRole('button', { name: 'Xóa vĩnh viễn tủ FB-TEST', exact: true });
    if (!scenario.visible) {
      await expect(page.getByRole('button', { name: 'Có thể xóa (0)' })).toBeDisabled();
      await expect(remove).toHaveCount(0);
      return;
    }
    await page.getByRole('button', { name: 'Có thể xóa (1)' }).click();
    await expect(page.getByRole('button', { name: 'Bỏ lọc tủ có thể xóa' })).toBeVisible();
    await remove.click();
    const detail = page.getByRole('dialog', { name: 'Xóa vĩnh viễn tủ?' });
    const submit = detail.getByRole('button', { name: 'Xóa vĩnh viễn', exact: true });
    await expect(submit).toBeDisabled();
    await detail.getByLabel('Nhập mã FB-TEST để xác nhận').fill('FB-TEST');
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(detail).toHaveCount(0);
    await expect(
      page.getByRole('status').filter({ hasText: 'Đã xóa vĩnh viễn tủ FB-TEST' }),
    ).toBeVisible();
  });
}
