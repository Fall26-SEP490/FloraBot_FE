import { expect, test } from '@playwright/test';
import { chooseVietnamBank } from '../fixtures/vietnam-bank';

const base = '/api/member/kiosk-applications/app-1';
const bankDetails = {
  bankName: 'Quân đội',
  bankHolder: 'TEST HOLDER',
  bankAccountNumber: '0012345678',
  contactPhone: '0901234567',
};
const application = {
  id: 'app-1',
  shopName: 'Shop Hoa',
  phone: bankDetails.contactPhone,
  annualFee: 440000,
  installationAddress: '123 Nguyễn Huệ',
  latitude: 10.77,
  longitude: 106.7,
  walkInSlots: 2,
  preorderSlots: 2,
  totalSlots: 4,
  createdAt: '2026-11-04T03:00:00Z',
  bankName: null as string | null,
  bankHolder: null as string | null,
  bankAccountSuffix: null as string | null,
  canVoluntaryCancel: true,
  status: 'AWAITING_PAYMENT',
};

for (const status of ['AWAITING_PAYMENT', 'PAID_REVIEW', 'REFUND_PENDING']) {
  test(`Seller refund destination is captured per application (${status})`, async ({ page }) => {
    const pending = status === 'REFUND_PENDING';
    const unpaid = status === 'AWAITING_PAYMENT';
    const requestPath = pending ? `${base}/refund/bank-details` : `${base}/cancel`;
    let current = { ...application, status, canVoluntaryCancel: !pending };
    const writes: unknown[] = [];
    if (pending) await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/hub/**', (route) => route.abort());
    await page.route('**/api/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/me') {
        return route.fulfill({
          json: {
            id: 'seller',
            role: 'SELLER',
            sellerId: 'shop',
            name: 'Shop Hoa',
            sellerStatus: 'ACTIVE',
          },
        });
      }
      if (path === '/api/member/kiosk-applications/current')
        return route.fulfill({ json: current });
      if (path === requestPath) {
        expect(route.request().method()).toBe('POST');
        writes.push(route.request().postDataJSON());
        if (pending && writes.length === 1) return route.fulfill({ status: 503, json: {} });
        current = {
          ...current,
          status: unpaid ? 'CANCELLED' : 'REFUND_PENDING',
          canVoluntaryCancel: false,
          ...(unpaid
            ? {}
            : {
                bankName: bankDetails.bankName,
                bankHolder: bankDetails.bankHolder,
                bankAccountSuffix: '5678',
              }),
        };
        return pending ? route.fulfill({ status: 204 }) : route.fulfill({ json: current });
      }
      return route.fulfill({ json: [] });
    });

    await page.goto('/thue-kiosk');
    await page
      .getByRole('button', {
        name: pending ? 'Bổ sung tài khoản nhận hoàn' : 'Hủy hồ sơ',
        exact: true,
      })
      .click();
    const dialog = page.getByRole('dialog');
    if (!pending) await dialog.getByLabel('Lý do hủy (bắt buộc):').fill('Không còn nhu cầu');
    if (unpaid) {
      await expect(dialog.getByLabel('Số tài khoản ngân hàng')).toHaveCount(0);
    } else {
      await chooseVietnamBank(page, 'Tên ngân hàng', 'MBB', 'Quân đội');
      await dialog.getByLabel('Tên chủ tài khoản').fill(bankDetails.bankHolder);
      await dialog.getByLabel('Số tài khoản ngân hàng').fill(bankDetails.bankAccountNumber);
      await expect(dialog.getByLabel('Số điện thoại liên hệ')).toHaveValue(
        bankDetails.contactPhone,
      );
    }
    const submit = dialog.getByRole('button', {
      name: pending ? 'Lưu thông tin' : 'Xác nhận hủy',
      exact: true,
    });
    await submit.click();
    if (pending) {
      await expect(dialog.getByRole('alert')).toContainText('Chưa lưu được yêu cầu');
      await expect(dialog.getByLabel('Số tài khoản ngân hàng')).toHaveValue(
        bankDetails.bankAccountNumber,
      );
      await submit.click();
    }
    await expect(dialog).toHaveCount(0);
    expect(writes.at(-1)).toEqual({
      ...(!pending ? { reason: 'Không còn nhu cầu' } : {}),
      ...(!unpaid ? bankDetails : {}),
    });
    if (unpaid) {
      await expect(page.getByRole('heading', { name: /Hồ sơ trước.*Đã hủy/ })).toBeVisible();
    } else {
      await expect(
        page.getByRole('button', { name: 'Cập nhật tài khoản nhận hoàn' }),
      ).toBeVisible();
      await expect(page.getByText(/Tài khoản nhận hoàn:.*5678/)).toBeVisible();
      await expect(page.getByText(bankDetails.bankAccountNumber)).toHaveCount(0);
    }
  });
}
