import { test, expect } from '@playwright/test';
import { managerApplication } from '../fixtures/manager-usability';
test('An approved rental shows its deadline and blocks new payment links when the reservation expires', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-16T10:00:00Z') });
  await page.route('**/api/**', (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p === '/api/auth/me')
      return r.fulfill({ json: { id: 'customer', role: 'CUSTOMER', name: 'An' } });
    if (p === '/api/member/kiosk-applications/current')
      return r.fulfill({
        json: { ...managerApplication, status: 'AWAITING_PAYMENT', canVoluntaryCancel: true },
      });
    if (p === '/api/kiosk-rentals')
      return r.fulfill({
        json: {
          types: [],
          units: [],
          configured: true,
          requests: [
            {
              id: 'request-1',
              applicationId: managerApplication.id,
              state: 'APPROVED',
              deadline: '2026-12-16T10:01:00Z',
            },
          ],
        },
      });
    return r.fulfill({ json: [] });
  });
  await page.goto('/thue-kiosk');
  await expect(page.getByText('Hạn thanh toán', { exact: false })).toBeVisible();
  const pay = page.getByRole('button', { name: 'Thanh toán phí thuê', exact: true });
  await expect(pay).toBeEnabled();
  await page.clock.fastForward(90000);
  await expect(pay).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Kiểm tra trạng thái', exact: true }),
  ).toBeEnabled();
});
test('Seller cancellation sends only a reason and refund bank instructions use the personal profile', async ({
  page,
}) => {
  let application = { ...managerApplication, status: 'PAID_REVIEW', canVoluntaryCancel: true };
  let body: unknown;
  await page.route('**/api/**', (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p === '/api/auth/me')
      return r.fulfill({
        json: {
          id: 'seller',
          role: 'SELLER',
          sellerId: 'shop',
          sellerStatus: 'ACTIVE',
          name: 'An',
        },
      });
    if (p === '/api/member/kiosk-applications/current') return r.fulfill({ json: application });
    if (p.endsWith('/cancel')) {
      body = r.request().postDataJSON();
      application = { ...application, status: 'REFUND_PENDING', canVoluntaryCancel: false };
      return r.fulfill({ json: application });
    }
    return r.fulfill({ json: [] });
  });
  await page.goto('/thue-kiosk');
  await page.getByRole('button', { name: 'Hủy hồ sơ', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Xác nhận hủy hồ sơ thuê kiosk' });
  await expect(dialog.getByLabel('Số tài khoản', { exact: false })).toHaveCount(0);
  await dialog.getByRole('textbox').fill('Thay đổi kế hoạch kinh doanh');
  await dialog.getByRole('button', { name: 'Xác nhận hủy', exact: true }).click();
  await expect.poll(() => body).toEqual({ reason: 'Thay đổi kế hoạch kinh doanh' });
  await expect(page.getByRole('button', { name: 'Cập nhật hồ sơ cá nhân' })).toBeVisible();
});
test('Admin has no refund processing menu and cannot open Manager refund actions', async ({
  page,
}) => {
  const paths: string[] = [];
  await page.route('**/api/**', (r) => {
    const p = new URL(r.request().url()).pathname;
    paths.push(p);
    if (p === '/api/auth/me')
      return r.fulfill({ json: { id: 'admin', name: 'Admin', role: 'ADMIN' } });
    return r.fulfill({ json: { items: [], page: 1, hasMore: false } });
  });
  await page.goto('/operations/refunds');
  await expect(
    page.getByText('Các thao tác điều phối và quản lý kỹ thuật viên dành cho Quản lý vận hành.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo khoản hoàn', exact: true })).toHaveCount(0);
  expect(paths.some((p) => p.startsWith('/api/operations/refunds'))).toBe(false);
  await page.goto('/admin');
  await expect(page.locator('a[href="/admin/refunds"],a[href="/admin/kiosk-refunds"]')).toHaveCount(
    0,
  );
});

test('Manager creates a manual refund with the completed order ID, amount and reason', async ({
  page,
}) => {
  let body: unknown;
  await page.route('**/api/**', (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p === '/api/auth/me')
      return r.fulfill({ json: { id: 'manager', name: 'Manager', role: 'OPERATIONS_MANAGER' } });
    if (p === '/api/operations/flows/admin_refund') {
      body = r.request().postDataJSON();
      return r.fulfill({ json: { result: null } });
    }
    return r.fulfill({ json: { items: [], hasMore: false, page: 1 } });
  });
  await page.goto('/operations/refunds');
  await page.getByText('Tạo khoản hoàn cho đơn đã hoàn tất', { exact: true }).click();
  await page.getByLabel('Mã đơn hàng UUID').fill('01a23a7a-5f3c-7c91-9d6c-b0d0aa594565');
  await page.getByLabel('Số tiền hoàn (đ)').fill('150000');
  await page
    .getByLabel('Lý do hoàn', { exact: true })
    .fill('Đơn đã nhận nhưng hoa không đúng yêu cầu');
  await page.getByRole('button', { name: 'Tạo khoản hoàn', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Tạo khoản hoàn thủ công?' })
    .getByRole('button', { name: 'Xác nhận tạo', exact: true })
    .click();
  await expect
    .poll(() => body)
    .toMatchObject({
      p_order: '01a23a7a-5f3c-7c91-9d6c-b0d0aa594565',
      p_amount: 150000,
      p_reason: 'Đơn đã nhận nhưng hoa không đúng yêu cầu',
    });
  await expect(page.getByText('Đã tạo khoản hoàn chờ duyệt.', { exact: true })).toBeVisible();
});
