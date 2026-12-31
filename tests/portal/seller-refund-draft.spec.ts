import { expect, test } from '@playwright/test';
import { chooseVietnamDate } from '../fixtures/vietnam-date';

for (const width of [1440, 390])
  test(`Seller keeps refund proof while bank details are hidden at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(90000);
    await page.clock.install();
    await page.setViewportSize({ width, height: 850 });
    const refund = {
      id: 'refund-test',
      orderCode: 'FB-REFUND-TEST',
      amount: 120000,
      status: 'PENDING',
      isApproved: true,
      reason: 'Hoàn tiền theo yêu cầu của khách',
      canAccessBank: true,
      canSubmitTransfer: true,
      submission: null,
    };
    let submitted = false;
    await page.route('**/api/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/me')
        return route.fulfill({
          json: {
            id: 'seller-user',
            name: 'Shop',
            role: 'SELLER',
            sellerId: 'shop',
            sellerStatus: 'ACTIVE',
          },
        });
      if (path === '/api/sellers/shop/refunds')
        return route.fulfill({ json: { items: [refund], hasMore: false } });
      if (path.endsWith('/submit-transfer')) {
        submitted = true;
        return route.fulfill({ json: {} });
      }
      if (path === '/api/sellers/shop/refunds/refund-test')
        return route.fulfill({
          json: submitted
            ? {
                ...refund,
                status: 'SUCCEEDED',
                canAccessBank: false,
                canSubmitTransfer: false,
                submission: {
                  providerReference: 'REF-TEST-123',
                  attemptCount: 1,
                  status: 'CONFIRMED',
                },
              }
            : refund,
        });
      if (path.endsWith('/evidence/upload'))
        return route.fulfill({ json: { reference: 'evidence:v1:test' } });
      if (path.endsWith('/bank-details'))
        return route.fulfill({
          json: { bankName: 'Ngân hàng thử', holder: 'Người nhận thử', account: '100200300' },
        });
      return route.fulfill({ json: { items: [], hasMore: false } });
    });
    await page.goto('/seller/refunds');
    await page.locator('.finance-clickable-row').click();
    await page.getByLabel('Lý do xem tài khoản nhận hoàn').fill('Đối chiếu giao dịch hoàn tiền');
    await page.getByRole('button', { name: 'Xem tài khoản nhận tiền' }).click();
    await expect(page.getByRole('button', { name: 'Sao chép số tài khoản' })).toBeVisible();
    const reference = page.getByLabel('Mã giao dịch ngân hàng');
    await reference.fill('REF-TEST-123');
    await chooseVietnamDate(page, 'Thời điểm chuyển khoản', '2026-11-16');
    const calendar = page.locator('[data-vietnam-calendar]');
    await calendar.getByRole('combobox', { name: 'Giờ', exact: true }).click();
    await page.getByRole('option', { name: '10', exact: true }).click();
    await calendar.getByRole('combobox', { name: 'Phút', exact: true }).click();
    await page.getByRole('option', { name: '15', exact: true }).click();
    await calendar.getByRole('button', { name: 'Xong', exact: true }).click();
    await page.locator('input[type=file]').setInputFiles({
      name: 'chung-tu.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
    });
    await expect(page.getByText('100200300')).toBeVisible();
    await expect(page.getByText(/Đã lưu ảnh/)).toBeVisible();
    const modal = page.getByRole('dialog', { name: 'Chi tiết khoản hoàn' });
    await expect(modal.locator('.refund-footer')).toBeInViewport({ ratio: 0.99 });
    expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await modal.getByRole('button', { name: 'Phóng to ảnh minh chứng' }).click();
    await expect(page.getByRole('img', { name: 'Ảnh minh chứng phóng to' })).toHaveJSProperty(
      'naturalWidth',
      1,
    );
    await page.getByRole('button', { name: 'Đóng ảnh' }).click();
    await modal.getByRole('checkbox').check();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.fastForward(61000);
    await expect(page.getByText('100200300')).toBeVisible();
    await expect(modal.getByRole('checkbox')).toBeChecked();
    await modal.getByRole('button', { name: 'Ẩn', exact: true }).click();
    await expect(page.getByText('100200300')).toHaveCount(0);
    await expect(reference).toHaveValue('REF-TEST-123');
    await expect(
      page.getByRole('combobox', { name: 'Thời điểm chuyển khoản', exact: true }),
    ).toContainText('16/11/2026 10:15');
    await expect(page.getByText('chung-tu.png')).toBeVisible();
    const submit = modal.getByRole('button', { name: 'Gửi xác nhận chuyển khoản' });
    await expect(submit).toBeEnabled();
    await modal.getByRole('checkbox').uncheck();
    await expect(submit).toBeDisabled();
    await modal.getByRole('checkbox').check();
    await expect(submit).toBeEnabled();
    const revealAgain = page.getByRole('button', { name: 'Hiện lại tài khoản nhận tiền' });
    await expect(revealAgain).toHaveCount(1);
    await expect(modal.locator('.refund-recheck + label input[type=checkbox]')).toBeEnabled();
    await expect(modal.locator('.refund-recheck button')).toHaveText(
      'Hiện lại tài khoản nhận tiền',
    );
    if (width === 390) {
      const transfer = page.waitForRequest('**/refund-test/submit-transfer');
      await submit.click();
      expect((await transfer).postDataJSON()).toMatchObject({
        accountNumber: '100200300',
        amount: 120000,
        providerReference: 'REF-TEST-123',
        evidenceTicket: 'evidence:v1:test',
      });
      await expect(modal.getByText('Đã hoàn tiền')).toBeVisible();
      const proof = modal.getByRole('region', { name: 'Chứng từ chuyển khoản' });
      await expect(proof.getByText('REF-TEST-123')).toBeVisible();
      await expect(proof.getByText('Đã ghi nhận')).toBeVisible();
      await expect(proof.getByText('Lần gửi')).toBeVisible();
      await expect(modal.getByText(/Kiểm tra trạng thái bên dưới/)).toHaveCount(0);
      return;
    }
    await revealAgain.scrollIntoViewIfNeeded();
    await expect(revealAgain).toBeInViewport();
    await revealAgain.click();
    await expect(modal.locator('.refund-recheck')).toHaveCount(0);
    await expect(page.getByText('100200300')).toBeVisible();
    await expect(page.getByText('chung-tu.png')).toBeVisible();
    await modal.getByRole('checkbox').check();
    await expect(submit).toBeEnabled();
    await modal.getByRole('button', { name: 'Gỡ ảnh' }).click();
    await expect(submit).toBeDisabled();
    await expect(page.getByText('chung-tu.png')).toHaveCount(0);
    await modal.getByRole('button', { name: 'Đóng', exact: true }).click();
    await page.locator('.finance-clickable-row').click();
    await expect(modal.getByRole('button', { name: 'Xem tài khoản nhận tiền' })).toBeVisible();
    await expect(page.getByText('100200300')).toHaveCount(0);
  });
