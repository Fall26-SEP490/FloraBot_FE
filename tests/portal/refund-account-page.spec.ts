import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { chooseVietnamBank } from '../fixtures/vietnam-bank';

const token = 'ABCD2345';
const orderId = (index: number) => `80000000-0000-0000-0000-00000000000${index}`;
const order = (index: number, orderStatus: string) => ({
  id: `70000000-0000-0000-0000-00000000000${index}`,
  kind: 'CUSTOM',
  state: 'ORDERED',
  orderStatus,
  ready: false,
  productId: 'p1',
  kioskId: 'k1',
  sellerId: 's1',
  createdAt: `2026-12-0${index}T03:00:00Z`,
  pickupAt: '2026-12-10T03:00:00Z',
  pickupBefore: '2026-12-10T05:00:00Z',
  quotedPrice: 55000,
  quoteNote: null,
  quoteExpiresAt: null,
  orderId: orderId(index),
  checkoutId: null,
  orderCode: `FB-${index}`,
  trackingToken: token,
  payBefore: null,
  productName: 'Hoa hồng pastel',
  shopName: 'Shop Hoa An Nhiên',
  kioskName: 'Kiosk Nguyễn Huệ',
  address: '12 Nguyễn Huệ',
  instructions: 'Hoa hồng trắng',
});

async function setup(page: Page) {
  const state = { provided: false, pendingAmount: 55000, paidAmount: 0, failLookup: false };
  const submitted: unknown[] = [];
  await page.route('**/hub/**', (route) => route.abort());
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/receipts/lookup') {
      expect(route.request().postDataJSON()).toEqual({
        orderId: orderId(1),
        trackingToken: token,
      });
      if (state.failLookup) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({
        json: {
          orderId: orderId(1),
          orderCode: 'FB-1',
          status: 'DISPENSE_FAILED',
          createdAt: '2026-12-01T03:00:00Z',
          subtotal: 55000,
          discount: 0,
          total: 55000,
          completedAt: null,
          disputeDeadline: null,
          hasComplaint: false,
          canComplain: false,
          refundInformationProvided: state.provided,
          refunds: { pendingAmount: state.pendingAmount, paidAmount: state.paidAmount },
          items: [
            {
              name: 'Hoa hồng pastel',
              quantity: 1,
              unitPrice: 55000,
              total: 55000,
              status: 'REFUNDED',
            },
          ],
        },
      });
    }
    if (path === '/api/receipts/flows/submit_refund_info') {
      submitted.push(route.request().postDataJSON());
      state.provided = true;
      return route.fulfill({ json: { result: null } });
    }
    if (route.request().method() !== 'GET') return route.abort();
    if (path === '/api/auth/me')
      return route.fulfill({ json: { id: 'customer', name: 'Minh Anh', role: 'CUSTOMER' } });
    if (path === '/api/member/preorders')
      return route.fulfill({
        json: {
          items: [order(1, 'DISPENSE_FAILED'), order(2, 'PAID'), order(3, 'REFUNDED')],
          page: 1,
          hasMore: false,
        },
      });
    if (path === '/api/member/kiosk-applications/current')
      return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ json: { items: [], page: 1, hasMore: false } });
  });
  return { state, submitted };
}

for (const width of [390, 1440])
  test(`Refunding order opens its own refund account page at ${width}`, async ({ page }) => {
    const { submitted } = await setup(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/tai-khoan');
    const link = page.getByRole('link', { name: 'Tài khoản nhận hoàn', exact: true });
    const card = (index: number) => page.locator(`#preorder-${order(index, '').id}`);
    await card(3).locator('summary').first().click();
    await expect(card(3).getByRole('link', { name: 'Xem biên nhận' })).toBeVisible();
    await expect(link).toHaveCount(0);
    await card(1).locator('summary').first().click();
    await expect(link).toBeVisible();
    await page.screenshot({ path: `artifacts/refund-order-list-${width}.png`, fullPage: true });
    await link.click();
    await expect(page).toHaveURL(/\/hoan-tien$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nhận tiền hoàn' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Đơn FB-1' })).toBeVisible();
    await chooseVietnamBank(page, 'Tên ngân hàng', 'a chau', 'Ngân hàng Á Châu');
    await page.getByLabel('Tên chủ tài khoản', { exact: true }).fill('Nguyen Van A');
    await page.getByLabel('Số tài khoản ngân hàng', { exact: true }).fill('001234567890');
    await page.screenshot({ path: `artifacts/refund-page-form-${width}.png`, fullPage: true });
    expect(
      (await new AxeBuilder({ page }).include('#main').analyze()).violations.map(({ id }) => id),
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole('button', { name: 'Kiểm tra tài khoản', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận gửi tài khoản', exact: true }).click();
    await expect(page.getByText(/Đã gửi tài khoản nhận hoàn/)).toBeVisible();
    expect(submitted).toHaveLength(1);
    expect(submitted[0]).toMatchObject({ p_order: orderId(1), p_tracking: token });
    // Reload keeps the order without exposing its codes in the address bar.
    await page.reload();
    await expect(page.getByRole('button', { name: 'Đổi tài khoản nhận hoàn' })).toBeVisible();
    await expect(page).toHaveURL(/\/hoan-tien$/);
    await page.screenshot({ path: `artifacts/refund-page-saved-${width}.png`, fullPage: true });
    await page.getByRole('link', { name: 'Quay lại đơn hàng' }).click();
    await expect(page).toHaveURL(/\/tai-khoan\?requestId=/);
    await expect(link).toBeVisible();
  });

test('Refund page recovers from a failed load and reports a finished refund', async ({ page }) => {
  const { state } = await setup(page);
  state.failLookup = true;
  await page.goto(`/hoan-tien#order=${orderId(1)}&token=${token}`);
  await expect(page.getByText('Chưa tải được khoản hoàn. Bạn thử lại nhé.')).toBeVisible();
  state.failLookup = false;
  state.pendingAmount = 0;
  state.paidAmount = 55000;
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByText(/Đã hoàn 55\.000 đ cho đơn này/)).toBeVisible();
  await expect(page.getByLabel('Số tài khoản ngân hàng')).toHaveCount(0);
});

test('Refund page without an order points back to the order list', async ({ page }) => {
  await setup(page);
  await page.goto('/hoan-tien');
  await expect(page.getByText(/Chọn đơn đang chờ hoàn tiền/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Quay lại đơn hàng' })).toHaveAttribute(
    'href',
    '/tai-khoan#web-orders',
  );
});
