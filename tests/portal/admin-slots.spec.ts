import { chooseOption } from '../fixtures/select';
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
  test(`Admin assigns a whole kiosk with conflict handling and accessible focus ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const seller = {
      id: '20000000-0000-0000-0000-000000000099',
      shopName: 'Tiệm Hoa Ban Mai',
      phone: '0901234567',
      address: 'Thủ Đức',
      status: 'ACTIVE',
      packageId: null,
      packageExpiresAt: '2099-12-31',
    };
    const kiosk = {
      id: '40000000-0000-0000-0000-000000000099',
      code: 'FPT-01',
      name: 'Đại học FPT',
      status: 'ONLINE',
      sellerId: null as string | null,
      sellerName: null as string | null,
      slotCount: 6,
    };
    let attempts = 0;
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
    await page.route('**/api/packages', (route) => route.fulfill({ json: [] }));
    await page.route('**/api/admin/sellers*', (route) =>
      route.fulfill({
        json:
          new URL(route.request().url()).searchParams.get('status') === 'ACTIVE' ? [seller] : [],
      }),
    );
    await page.route('**/api/admin/kiosks', (route) =>
      route.fulfill(ready ? { json: [kiosk] } : { status: 503 }),
    );
    await page.route('**/api/admin/flows/assign_kiosk', (route) => {
      expect(route.request().postDataJSON()).toEqual({ p_kiosk: kiosk.id, p_seller: seller.id });
      attempts++;
      if (attempts === 1) {
        return route.fulfill({
          status: 409,
          json: { detail: 'Kiosk còn hoa hoặc đang có giao dịch.' },
        });
      }
      kiosk.sellerId = seller.id;
      kiosk.sellerName = seller.shopName;
      return route.fulfill({ json: { result: null } });
    });

    await page.goto('/admin/slots');
    const section = page.locator('.admin-slots');
    await expect(section.getByRole('alert')).toContainText('Chưa tải được kiosk');
    ready = true;
    await section.getByRole('button', { name: 'Làm mới danh sách kiosk' }).click();
    await expect(section.getByLabel('Lọc phân bổ')).toHaveCount(0);
    await section.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
    await expect(section.getByRole('combobox', { name: 'Lọc phân bổ' })).toHaveText('Tất cả kiosk');
    await section.getByLabel('Tìm kiosk hoặc shop').fill('không tìm thấy');
    await expect(section.getByText('Không có kiosk phù hợp với bộ lọc hiện tại.')).toBeVisible();
    await section.getByLabel('Tìm kiosk hoặc shop').fill('FPT-01');
    await chooseOption(section.getByLabel('Lọc phân bổ'), 'UNASSIGNED');
    const viewAssignment = section.getByRole('button', { name: 'Xem phân bổ FPT-01', exact: true });
    await viewAssignment.evaluate((button) => button.scrollIntoView({ block: 'center' }));
    await viewAssignment.click();
    const assignment = page.getByRole('dialog', { name: kiosk.name, exact: true });

    await assignment.getByRole('button', { name: 'Gán kiosk cho shop' }).click();
    await expect(
      assignment.getByRole('combobox', { name: 'Shop quản lý toàn bộ kiosk' }),
    ).toBeFocused();
    expect(attempts).toBe(0);

    await chooseOption(
      assignment.getByRole('combobox', { name: 'Shop quản lý toàn bộ kiosk' }),
      seller.id,
    );
    await assignment.getByRole('button', { name: 'Gán kiosk cho shop' }).click();
    await page.getByRole('button', { name: 'Gán toàn bộ kiosk' }).click();
    await expect(
      assignment.getByRole('alert').filter({ hasText: 'Kiosk còn hoa hoặc đang có giao dịch.' }),
    ).toBeVisible();

    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await section.screenshot({
      path: `.impeccable/review/portal-kiosks-${width}.png`,
    });

    await assignment.getByRole('button', { name: 'Gán kiosk cho shop' }).click();
    await page.getByRole('button', { name: 'Gán toàn bộ kiosk' }).click();
    await expect(
      section.getByRole('status').filter({ hasText: 'Đã gán toàn bộ kiosk Đại học FPT' }),
    ).toBeFocused();
    await expect(section.locator('.allocation-shop-table tbody tr')).toHaveCount(0);
    await chooseOption(section.getByLabel('Lọc phân bổ'), 'ASSIGNED');
    await viewAssignment.evaluate((button) => button.scrollIntoView({ block: 'center' }));
    await viewAssignment.click();
    await expect(assignment.getByText('6 ô · Tiệm Hoa Ban Mai', { exact: true })).toBeVisible();
    await expect(
      assignment.getByRole('button', { name: 'Chuyển kiosk sang shop khác' }),
    ).toBeVisible();
    expect(attempts).toBe(2);
  });
}

test('Admin explicitly assigns and removes a kiosk manager', async ({ page }) => {
  const kiosk = { id: 'kiosk-1', name: 'Tủ Dĩ An', code: 'K-DIAN', status: 'ONLINE', slotCount: 2 };
  const manager = {
    id: 'manager-1',
    fullName: 'An Điều Phối',
    email: 'manager@example.test',
    status: 'ACTIVE',
  };
  let managerId: string | null = null;
  const changes: (string | null)[] = [];
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') {
      return route.fulfill({ json: { id: 'admin-1', name: 'Admin', role: 'ADMIN' } });
    }
    if (path === '/api/admin/kiosks') return route.fulfill({ json: [kiosk] });
    if (path === '/api/admin/managers') return route.fulfill({ json: [manager] });
    if (path === '/api/admin/kiosk-manager-assignments') {
      return route.fulfill({
        json: {
          page: 1,
          hasMore: false,
          items: [
            {
              kioskId: kiosk.id,
              kioskCode: kiosk.code,
              managerId,
              managerName: managerId ? manager.fullName : null,
              assignedAt: managerId ? '2026-11-08T01:00:00Z' : null,
            },
          ],
        },
      });
    }
    if (path === '/api/admin/kiosks/kiosk-1/operations-manager') {
      expect(route.request().method()).toBe('PUT');
      managerId = route.request().postDataJSON().managerId;
      changes.push(managerId);
      return route.fulfill({ json: { kioskId: kiosk.id, managerId } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto('/admin/slots');
  await page.getByRole('button', { name: 'Phân công quản lý', exact: true }).click();
  await expect(page.getByText('Chưa phân công', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Chọn quản lý cho K-DIAN' }).click();
  await expect(page.getByRole('dialog', { name: 'Phân công quản lý', exact: true })).toContainText(
    kiosk.code,
  );
  const save = page.getByRole('button', { name: 'Lưu phân công' });
  const managerSelect = page.getByLabel('Quản lý vận hành phụ trách', { exact: true });
  await expect(save).toBeDisabled();
  await chooseOption(managerSelect, manager.id);
  await save.click();
  await expect(page.getByRole('cell', { name: 'An Điều Phối', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Chọn quản lý cho K-DIAN' }).click();
  await expect(save).toBeDisabled();
  await chooseOption(managerSelect, { label: 'Gỡ phân công hiện tại' });
  await save.click();
  await expect(page.getByText('Chưa phân công', { exact: true })).toBeVisible();
  expect(changes).toEqual([manager.id, null]);
});
