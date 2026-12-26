import { expect, test } from '@playwright/test';
import { chooseOption } from '../fixtures/select';
import { setupSellerUsability, sampleRequest, shopId, kioskId } from '../fixtures/seller-usability';

test('seller assigns preorder without self-loading controls and cannot assign twice or cancel', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await setupSellerUsability(page);
  const row = {
    ...sampleRequest,
    state: 'ORDERED',
    orderStatus: 'PAID',
    orderCode: 'FB-OTP',
    quotedPrice: 350000,
  };
  await page.route(`**/api/sellers/${shopId}/preorders?*`, (route) =>
    route.fulfill({ json: { items: [row], page: 1, hasMore: false } }),
  );
  await page.route(`**/api/me/kiosks/${kioskId}/slots?*`, (route) =>
    route.fulfill({
      json: [
        {
          id: 'slot-p',
          kioskId,
          slotCode: 'P01',
          zone: 'PREORDER',
          status: 'RENTED_EMPTY',
          sensorReady: true,
        },
      ],
    }),
  );
  await page.route(`**/api/me/preorders/${row.id}/loading-access`, (route) => {
    expect(route.request().postDataJSON()).toEqual({ slotId: 'slot-p' });
    return route.fulfill({
      json: {
        id: 'otp-loading',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
        resendAfterSeconds: 30,
        requiresCode: true,
      },
    });
  });
  await page.route('**/api/me/maintenance-access/otp-loading/confirm', (route) => {
    expect(route.request().postDataJSON()).toEqual({ code: '012345' });
    return route.fulfill({
      json: { status: 'ACCEPTED', expiresAt: new Date(Date.now() + 300_000).toISOString() },
    });
  });
  await page.goto('/seller/orders');
  await page.locator(`#preorder-${row.id} > summary > span`).last().click();
  await page.getByRole('button', { name: 'Nạp hoa cho đơn này', exact: true }).click();

  let assigned = false;
  await page.route(`**/api/sellers/${shopId}/staff-tasks/task-1`, (route) =>
    route.fulfill({ json: { status: 'ASSIGNED' } }),
  );
  await page.route(`**/api/sellers/${shopId}/staff?*`, (route) =>
    route.fulfill({ json: [{ id: 'staff-1', name: 'Nguyễn Minh Anh' }] }),
  );
  await page.route(`**/api/sellers/${shopId}/preorders/${row.id}/assignment`, (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      assigneeId: 'staff-1',
      slotId: 'slot-p',
      instructions: 'Nạp bó hoa của đơn này vào ô đã chọn.',
    });
    assigned = true;
    return route.fulfill({ json: { id: 'task-1' } });
  });
  await page.getByRole('button', { name: 'Giao nhân viên', exact: true }).click();
  await chooseOption(page.getByLabel('Ô trống tại tủ nhận'), 'slot-p');
  await expect(page.getByRole('button', { name: 'Tiếp tục kiểm tra' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Yêu cầu mở ô', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xác nhận giao nhân viên' })).toBeDisabled();
  await chooseOption(page.getByLabel('Nhân viên của shop'), 'staff-1');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1100 });
    await page.mouse.move(0, 0);
    await page.locator('form[data-action="fulfill"]').screenshot({
      path: testInfo.outputPath(`preorder-assignment-${width}.png`),
    });
  }
  let checks = 0;
  await page.route(`**/api/me/kiosks/${kioskId}/slots?*`, (route) => {
    checks++;
    return checks === 1 ? route.fulfill({ status: 503, json: {} }) : route.fallback();
  });
  const submit = page.getByRole('button', { name: 'Xác nhận giao nhân viên' });
  await submit.click();
  await expect(submit).toBeEnabled();
  expect(assigned).toBe(false);
  await submit.click();
  await expect.poll(() => checks).toBe(2);
  await expect(page.getByText('Đã giao nhân viên nạp đúng đơn và ô đã chọn.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hủy yêu cầu', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Nạp hoa cho đơn này' })).toHaveCount(0);
  expect(assigned).toBe(true);
});
