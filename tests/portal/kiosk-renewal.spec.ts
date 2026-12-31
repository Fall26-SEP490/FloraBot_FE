import { expect, test, type Page } from '@playwright/test';

const pending = {
  id: 'pending-hcm',
  kioskId: 'hcm',
  status: 'PENDING_PAYMENT',
  price: 40000,
  periodFrom: '2027-11-08',
  periodTo: '2028-11-08',
};
async function fixture(page: Page, initialPending = true) {
  const state = {
    pending: initialPending,
    conflict: false,
    readError: false,
    paid: false,
    unsafeLink: false,
    qrCode: '000201TEST-RENEWAL-QR' as string | null,
    creates: 0,
    cancels: 0,
    cancelConflict: false,
    links: [] as string[],
  };
  await page.route('**/hub/**', (r) => r.abort());
  await page.route('**/api/**', (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === '/api/auth/me')
      return r.fulfill({
        json: {
          id: 'renewal-user',
          role: 'SELLER',
          sellerId: 'shop',
          name: 'Test',
          sellerStatus: 'ACTIVE',
          packageExpiresAt: '2028-11-08',
        },
      });
    if (path === '/api/member/kiosk-applications/current')
      return r.fulfill({ status: 404, json: {} });
    if (path === '/api/kiosk-leases')
      return r.fulfill({
        json: ['hcm', 'q1'].map((id) => ({ id, terminating: false, checks: {}, alerts: [] })),
      });
    if (path.endsWith('/termination-requests/current')) return r.fulfill({ status: 404, json: {} });
    if (path === '/api/me/kiosks')
      return r.fulfill({
        json: [
          { id: 'hcm', code: 'K-HCM', name: 'Kiosk HCM', status: 'OFFLINE', slotCount: 4 },
          { id: 'q1', code: 'K-Q1', name: 'Kiosk Q1', status: 'OFFLINE', slotCount: 2 },
        ],
      });
    if (path === '/api/sellers/shop/subscriptions')
      return state.readError
        ? r.fulfill({ status: 503, json: {} })
        : r.fulfill({
            json: {
              subscriptions: [
                {
                  id: 'active-hcm',
                  kioskId: 'hcm',
                  status: 'ACTIVE',
                  price: 40000,
                  periodFrom: '2026-11-08',
                  periodTo: '2027-11-08',
                },
                ...(state.pending
                  ? [{ ...pending, status: state.paid ? 'ACTIVE' : 'PENDING_PAYMENT' }]
                  : []),
              ],
            },
          });
    if (path === '/api/me/kiosks/hcm/renewals') {
      state.creates++;
      state.pending = true;
      return state.conflict
        ? r.fulfill({
            status: 409,
            json: { detail: 'Kiosk đã có yêu cầu gia hạn đang chờ thanh toán.' },
          })
        : r.fulfill({
            json: {
              subscriptionId: pending.id,
              kioskId: 'hcm',
              sellerId: 'shop',
              amount: 40000,
              periodFrom: pending.periodFrom,
              periodTo: pending.periodTo,
              status: 'PENDING_PAYMENT',
            },
          });
    }
    if (path === '/api/sellers/shop/subscriptions/pending-hcm/cancel') {
      state.cancels++;
      if (state.cancelConflict) {
        state.paid = true;
        return r.fulfill({ status: 409, json: { detail: 'Kỳ gia hạn đã được thanh toán.' } });
      }
      state.pending = false;
      return r.fulfill({ status: 204 });
    }
    if (path.endsWith('/payment-link')) {
      state.links.push(path);
      return r.fulfill({
        json: {
          checkoutUrl: state.unsafeLink
            ? 'https://untrusted.example/pay'
            : 'https://pay.payos.vn/web/test-renewal',
          amount: 40000,
          orderCode: 123,
          qrCode: state.qrCode,
        },
      });
    }
    return r.fulfill({ json: { items: [], page: 1, hasMore: false } });
  });
  return state;
}

test('Payment callback opens the exact kiosk renewal from shared browser storage', async ({
  page,
}) => {
  await fixture(page);
  const kioskId = '40000000-0000-4000-8000-000000000020';
  const renewalId = '50000000-0000-4000-8000-000000000020';
  await page.addInitScript(
    ({ kioskId, renewalId }) => {
      localStorage.setItem(
        'florabot-payment-return:renewal-user',
        JSON.stringify([
          {
            code: '123',
            target: { kind: 'renewal', resourceId: renewalId, kioskId },
            savedAt: Date.now(),
          },
        ]),
      );
    },
    { kioskId, renewalId },
  );
  await page.route('**/api/me/kiosks*', (r) =>
    r.fulfill({
      json: [{ id: kioskId, code: 'K-02', name: 'Kiosk cần gia hạn', status: 'OFFLINE' }],
    }),
  );
  await page.route('**/api/sellers/shop/subscriptions*', (r) =>
    r.fulfill({
      json: { subscriptions: [{ ...pending, id: renewalId, kioskId, status: 'ACTIVE' }] },
    }),
  );
  await page.goto('/tai-khoan?orderCode=123');
  await expect(page).toHaveURL(new RegExp(`renewalId=${renewalId}#renewal-${kioskId}$`));
  await expect(page.locator(`#renewal-${kioskId}`).getByRole('status')).toContainText(
    'Đã thanh toán',
  );
});

test('Rental rows and details show the slot count of the matching kiosk', async ({ page }) => {
  await fixture(page, false);
  await page.route('**/api/me/kiosks*', (r) =>
    r.fulfill({
      json: {
        items: [
          { id: 'hcm', code: 'K-HCM', name: 'Kiosk HCM', slotCount: 4, status: 'ONLINE' },
          { id: 'q1', code: 'K-Q1', name: 'Kiosk Q1', status: 'OFFLINE' },
        ],
        hasMore: false,
      },
    }),
  );
  await page.route('**/api/kiosk-rentals*', (r) =>
    r.fulfill({
      json: {
        requests: [],
        types: [],
        units: [{ id: 'q1', slots: 12, nextFee: 80000 }],
      },
    }),
  );
  await page.goto('/seller/subscriptions');
  for (const [name, slots] of [
    ['Kiosk HCM', '4'],
    ['Kiosk Q1', '12'],
  ]) {
    const row = page.locator('.rental-data-row').filter({ hasText: name });
    await expect(row.locator('td[data-label="Số ô"]')).toHaveText(slots);
    await row.getByRole('button', { name: 'Gia hạn', exact: true }).click();
    await expect(
      page.getByRole('dialog').getByText(slots + ' ô tủ', { exact: true }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
  }
});

for (const width of [390, 1366]) {
  test(`Pending renewal modal fits at ${width}`, async ({ page }) => {
    await fixture(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/seller/subscriptions');
    await page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' }).click();
    const dialog = page.getByRole('dialog', { name: 'Kỳ thuê: Kiosk HCM' });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.subscription-kiosk-status')).toHaveCSS(
      'color',
      'rgb(176, 46, 46)',
    );
    await expect(dialog.getByRole('button', { name: 'Hủy gia hạn', exact: true })).toBeVisible();
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}

test('Current lease modal keeps the renewal action next to its information', async ({ page }) => {
  await fixture(page, false);
  await page.goto('/seller/subscriptions');
  await page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' }).click();
  const dialog = page.getByRole('dialog', { name: 'Kỳ thuê: Kiosk HCM' });
  await expect(dialog.locator('.subscription-kiosk-status')).toHaveCSS('color', 'rgb(176, 46, 46)');
  const information = await dialog.locator('.subscription-kiosk-main').boundingBox();
  const button = await dialog.getByRole('button', { name: 'Gia hạn thêm 12 tháng' }).boundingBox();
  expect(information).not.toBeNull();
  expect(button).not.toBeNull();
  expect(button!.y - (information!.y + information!.height)).toBeLessThanOrEqual(24);
});

for (const conflict of [false, true]) {
  test(`Cancel renewal ${conflict ? 'payment conflict' : 'success'} preserves the current lease`, async ({
    page,
  }) => {
    const state = await fixture(page);
    state.cancelConflict = conflict;
    await page.goto('/seller/subscriptions');
    await page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' }).click();
    const card = page.getByRole('article', { name: 'Kiosk HCM', exact: true });
    await card.getByRole('button', { name: 'Hủy gia hạn', exact: true }).click();
    const confirmation = page.getByRole('dialog', { name: 'Hủy kỳ gia hạn?' });
    await expect(confirmation).toContainText('Kỳ thuê hiện tại giữ nguyên');
    expect(state.cancels).toBe(0);
    await confirmation.getByRole('button', { name: 'Hủy gia hạn', exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    if (conflict) await expect(card).toContainText('Kỳ gia hạn đã được thanh toán.');
    else {
      await expect(card.getByRole('status')).toContainText('Đã hủy kỳ gia hạn');
      await expect(card).toContainText('8/11/2026');
      await expect(card).toContainText('8/11/2027');
    }
    await expect(card.getByRole('button', { name: 'Hủy gia hạn', exact: true })).toHaveCount(0);
    expect(state.cancels).toBe(1);
    expect(state.creates).toBe(0);
    expect(state.links).toHaveLength(0);
  });
}

test('Reload restores the pending kiosk renewal and pays its existing subscription', async ({
  page,
}) => {
  const state = await fixture(page);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/seller/subscriptions');
  await page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' }).click();
  const card = page.getByRole('article', { name: 'Kiosk HCM', exact: true });
  await expect(card.getByRole('button', { name: 'Gia hạn thêm 12 tháng' })).toHaveCount(0);
  await page.reload();
  await page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' }).click();
  await card.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();
  const dialog = page.getByRole('dialog', { name: 'Thanh toán gia hạn kiosk' });
  await expect(dialog.getByRole('img', { name: 'Mã QR thanh toán PayOS' })).toBeVisible();
  await expect(
    dialog.getByRole('link', { name: 'Thanh toán trên thiết bị này qua PayOS' }),
  ).toBeVisible();
  expect(state.creates).toBe(0);
  expect(state.links).toEqual(['/api/sellers/shop/subscriptions/pending-hcm/payment-link']);
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  await expect(card.getByRole('button', { name: 'Tiếp tục thanh toán' })).toBeVisible();
  await card.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();
  state.paid = true;
  await dialog.getByRole('button', { name: 'Kiểm tra trạng thái', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Gia hạn thêm 12 tháng' })).toBeVisible();
});

for (const conflict of [false, true]) {
  test(`Creation ${conflict ? 'conflict' : 'success'} reloads the authoritative pending renewal`, async ({
    page,
  }) => {
    const state = await fixture(page, false);
    state.conflict = conflict;
    await page.goto('/seller/subscriptions');
    await page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' }).click();
    const card = page.getByRole('article', { name: 'Kiosk HCM', exact: true });
    await card.getByRole('button', { name: 'Gia hạn thêm 12 tháng' }).click();
    await card.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();
    await expect(page.getByRole('dialog', { name: 'Thanh toán gia hạn kiosk' })).toBeVisible();
    expect(state.creates).toBe(1);
    expect(state.links).toEqual(['/api/sellers/shop/subscriptions/pending-hcm/payment-link']);
  });
}

test('Unreadable subscriptions block duplicate creation and unsafe payment links are rejected', async ({
  page,
}) => {
  const state = await fixture(page);
  state.readError = true;
  await page.goto('/seller/subscriptions');
  await page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' }).click();
  const card = page.getByRole('article', { name: 'Kiosk HCM', exact: true });
  await expect(card.getByRole('button', { name: 'Gia hạn thêm 12 tháng' })).toBeDisabled();
  state.readError = false;
  await card.getByRole('button', { name: 'Tải lại kỳ thuê trong chi tiết', exact: true }).click();
  state.unsafeLink = true;
  await card.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();
  const dialog = page.getByRole('dialog', { name: 'Thanh toán gia hạn kiosk' });
  await expect(dialog.getByRole('alert')).toContainText('không thuộc cổng thanh toán');
  await expect(dialog.getByRole('link')).toHaveCount(0);
  expect(state.creates).toBe(0);
});

test('Missing renewal QR retries the same subscription without opening PayOS', async ({ page }) => {
  const state = await fixture(page);
  state.qrCode = null;
  await page.goto('/seller/subscriptions');
  await page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' }).click();
  await page
    .getByRole('article', { name: 'Kiosk HCM', exact: true })
    .getByRole('button', { name: 'Tiếp tục thanh toán' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Thanh toán gia hạn kiosk' });
  await expect(dialog.getByRole('alert')).toContainText('Chưa có mã VietQR');
  await expect(dialog.getByRole('link')).toHaveCount(0);
  state.qrCode = '000201TEST-RENEWAL-QR';
  await dialog.getByRole('button', { name: 'Tải lại mã QR', exact: true }).click();
  await expect(dialog.getByRole('img', { name: 'Mã QR thanh toán PayOS' })).toBeVisible();
  expect(state.creates).toBe(0);
  expect(state.links).toEqual(
    Array(2).fill('/api/sellers/shop/subscriptions/pending-hcm/payment-link'),
  );
  expect(page.context().pages()).toHaveLength(1);
});
for (const width of [390, 1366]) {
  test(`return checks only show relevant actions and unlock the form at ${width}`, async ({
    page,
  }) => {
    await fixture(page, false);
    await page.setViewportSize({ width, height: 800 });
    let flowers = 2;
    await page.route('**/api/kiosk-leases*', (r) =>
      r.fulfill({
        json: [
          {
            id: 'hcm',
            terminating: false,
            checks: { flowers, orders: 0, extras: 0 },
            alerts: [],
          },
        ],
      }),
    );
    await page.goto('/seller/subscriptions');
    await page.getByRole('button', { name: 'Trả tủ', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Trả tủ: Kiosk HCM' });
    await expect(dialog.getByRole('listitem')).toHaveText([/Hoa còn trong tủ.*2 bó/]);
    await expect(dialog.getByRole('link')).toHaveCount(1);
    await expect(dialog.getByRole('link', { name: 'Quản lý hoa' })).toHaveAttribute(
      'href',
      '/seller/stock',
    );
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    flowers = 0;
    await dialog.getByRole('button', { name: 'Kiểm tra lại' }).click();
    await expect(dialog.getByRole('textbox')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Gửi yêu cầu' })).toBeDisabled();
  });
}

test('cancel rental opens only the termination dialog and reflects submit and withdrawal', async ({
  page,
}) => {
  await fixture(page, false);
  await page.route('**/api/kiosk-rentals*', (r) =>
    r.fulfill({ json: { requests: [], types: [], units: [] } }),
  );
  let status = '';
  const item = () => ({ id: 'return-hcm', status, kioskId: 'hcm', version: 1 });
  const url = '**/api/sellers/shop/kiosks/hcm/termination-requests';
  await page.route('**/api/kiosk-leases*', (r) =>
    r.fulfill({
      json: [{ id: 'hcm', terminating: status === 'REQUESTED', checks: {}, alerts: [] }],
    }),
  );
  await page.route(url + '/current', (r) =>
    status ? r.fulfill({ json: item() }) : r.fulfill({ status: 404, json: {} }),
  );
  await page.route(url, (r) => {
    status = 'REQUESTED';
    return r.fulfill({ status: 201, json: item() });
  });
  await page.route(url + '/return-hcm/withdraw', (r) => {
    status = 'CANCELLED';
    return r.fulfill({ json: item() });
  });
  await page.goto('/seller/subscriptions');
  await page.getByRole('button', { name: 'Trả tủ', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toContainText('Trả tủ: Kiosk HCM');
  await expect(dialog.getByRole('textbox')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Gửi yêu cầu' })).toBeDisabled();
  await dialog.getByRole('textbox').fill('Chuyển địa điểm kinh doanh');
  await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(dialog.getByText('Chờ duyệt chấm dứt')).toBeVisible();
  await page.keyboard.press('Escape');
  const row = page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' });
  await expect(row.getByText('Chờ duyệt chấm dứt')).toBeVisible();
  await row.getByRole('button', { name: 'Xem yêu cầu trả tủ' }).click();
  await dialog.getByRole('button', { name: 'Rút yêu cầu chấm dứt' }).click();
  await dialog.getByRole('textbox').fill('Tiếp tục sử dụng kiosk');
  await dialog.getByRole('button', { name: 'Xác nhận rút yêu cầu' }).click();
  await expect(dialog.getByText('Đã rút yêu cầu', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(row.getByRole('button', { name: 'Trả tủ', exact: true })).toBeVisible();
  await expect(row.getByText('Chờ duyệt chấm dứt')).toHaveCount(0);
});

test('the open rental list follows new requests, withdrawal and technician progress', async ({
  page,
}) => {
  await fixture(page, false);
  await page.clock.install();
  let status = '';
  await page.route('**/api/kiosk-leases*', (r) =>
    r.fulfill({
      json: [{ id: 'hcm', terminating: !!status, checks: {}, alerts: [] }],
    }),
  );
  await page.route('**/api/sellers/shop/kiosks/hcm/termination-requests/current', (r) =>
    r.fulfill({
      json: {
        id: 'return-hcm',
        status: status || 'CANCELLED',
        removalTaskStatus: status === 'ACCEPTED' ? 'IN_PROGRESS' : null,
      },
    }),
  );
  await page.goto('/seller/subscriptions');
  const row = page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' });
  await expect(row.getByRole('button', { name: 'Trả tủ', exact: true })).toBeVisible();
  status = 'REQUESTED';
  await page.clock.fastForward(31_000);
  await expect(row.getByText('Chờ duyệt chấm dứt')).toBeVisible();
  status = '';
  await page.clock.fastForward(31_000);
  await expect(row.getByRole('button', { name: 'Trả tủ', exact: true })).toBeVisible();
  await expect(row.getByText('Chờ duyệt chấm dứt')).toHaveCount(0);
  status = 'REQUESTED';
  await page.clock.fastForward(31_000);
  await expect(row.getByText('Chờ duyệt chấm dứt')).toBeVisible();
  status = 'ACCEPTED';
  await page.clock.fastForward(31_000);
  await expect(row.getByText('Đang tháo dỡ')).toBeVisible();
  await expect(row.getByRole('button', { name: 'Xem yêu cầu trả tủ' })).toBeVisible();
});

test('return progress refreshes independently of renewal payment and recovers from a failed read', async ({
  page,
}) => {
  await fixture(page);
  let task = 'IN_PROGRESS';
  await page.route('**/api/kiosk-leases*', (r) => r.fulfill({ json: [] }));
  await page.route('**/api/sellers/shop/kiosks/hcm/termination-requests/current', (r) =>
    task
      ? r.fulfill({ json: { id: 'return-hcm', status: 'ACCEPTED', removalTaskStatus: task } })
      : r.fulfill({ status: 503, json: {} }),
  );
  await page.goto('/seller/subscriptions');
  const row = page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' });
  await expect(row.getByText('Đang tháo dỡ')).toBeVisible();
  await expect(row.getByText('Chờ thanh toán')).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Thanh toán', exact: true })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Xem yêu cầu trả tủ' })).toBeVisible();
  task = 'SUBMITTED';
  await page.getByRole('button', { name: 'Làm mới danh sách kiosk' }).click();
  await expect(row.getByText('Chờ duyệt báo cáo')).toBeVisible();
  task = '';
  await page.reload();
  await expect(row.getByText('Chưa tải được trạng thái trả tủ')).toBeVisible();
  await expect(row.getByRole('button', { name: 'Trả tủ', exact: true })).toHaveCount(0);
  task = 'ASSIGNED';
  await row.getByRole('button', { name: 'Thử lại' }).click();
  await expect(row.getByText('Đã phân công kỹ thuật viên')).toBeVisible();
});

for (const width of [390, 1024, 1366]) {
  test(`Rental actions fit their labels at ${width}`, async ({ page }) => {
    await fixture(page, false);
    await page.route('**/api/sellers/shop/subscriptions*', (r) =>
      r.fulfill({
        json: {
          subscriptions: [
            { ...pending, id: 'active-hcm', status: 'ACTIVE' },
            { ...pending, id: 'active-q1', kioskId: 'q1', price: 1200000, status: 'ACTIVE' },
          ],
        },
      }),
    );
    const detailReads: string[] = [];
    await page.route('**/api/kiosk-leases*', (r) =>
      r.fulfill({
        json: [
          { id: 'q1', terminating: false, checks: {}, alerts: [] },
          { id: 'hcm', terminating: true, checks: {}, alerts: [] },
        ],
      }),
    );
    page.on('request', (request) => {
      if (request.url().endsWith('/termination-requests/current'))
        detailReads.push(new URL(request.url()).pathname);
    });
    await page.route('**/api/sellers/shop/kiosks/hcm/termination-requests/current', (r) =>
      r.fulfill({ json: { id: 'return-hcm', status: 'REQUESTED', kioskId: 'hcm' } }),
    );
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/seller/subscriptions');
    const row = page.locator('.rental-data-row').filter({ hasText: 'Kiosk HCM' });
    const returnRequest = row.getByRole('button', { name: 'Xem yêu cầu trả tủ', exact: true });
    await expect(returnRequest).toBeVisible();
    await expect(row.getByText('Chờ duyệt chấm dứt')).toBeVisible();
    await expect(row.getByText('Đang hiệu lực')).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'Trả tủ', exact: true })).toHaveCount(0);
    const normalRow = page.locator('.rental-data-row').filter({ hasText: 'Kiosk Q1' });
    const renew = normalRow.getByRole('button', { name: 'Gia hạn', exact: true });
    const cancel = normalRow.getByRole('button', { name: 'Trả tủ', exact: true });
    await expect(cancel).toBeVisible();
    expect(detailReads).toEqual(['/api/sellers/shop/kiosks/hcm/termination-requests/current']);
    const renewBox = await renew.boundingBox();
    const cancelBox = await cancel.boundingBox();
    expect(renewBox!.y).toBeCloseTo(cancelBox!.y, 0);
    expect(renewBox!.x + renewBox!.width).toBeLessThan(cancelBox!.x);
    if (width === 1366) {
      expect(renewBox!.height).toBeLessThanOrEqual(36);
      expect((await row.boundingBox())!.height).toBeLessThan(80);
    }
    const table = page.locator('.subscription-kiosk-section .business-table-scroll');
    if (width === 390) {
      await table.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      const lastButton = table.getByRole('button', { name: 'Trả tủ', exact: true }).last();
      expect(
        await lastButton.evaluate((button) => {
          const { right, top, height } = button.getBoundingClientRect();
          return button.contains(document.elementFromPoint(right - 10, top + height / 2));
        }),
      ).toBe(true);
    }
    await table.screenshot({ path: `artifacts/seller-rental-table-${width}.png` });
    await returnRequest.click();
    await expect(page.getByRole('dialog')).toContainText('Chờ duyệt chấm dứt');
    await page.keyboard.press('Escape');
    await expect(returnRequest).toBeVisible();
    const labelFits = await returnRequest.evaluate((button) => {
      const text = document.createRange();
      text.selectNodeContents(button);
      const label = text.getBoundingClientRect();
      const frame = button.getBoundingClientRect();
      return (
        label.left >= frame.left &&
        label.right <= frame.right &&
        label.top >= frame.top &&
        label.bottom <= frame.bottom
      );
    });
    expect(labelFits).toBe(true);
    const renewHcm = row.getByRole('button', { name: 'Gia hạn', exact: true });
    await expect(renewHcm).toHaveCount(0);
    expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await table.screenshot({ path: `artifacts/seller-rental-actions-${width}.png` });
  });
}

test('seller filters rented kiosks and pages ten at a time', async ({ page }) => {
  await fixture(page, false);
  const kiosks = Array.from({ length: 12 }, (_, i) => ({
    id: 'k' + i,
    code: 'FB-' + i,
    name: 'Tủ ' + i,
  }));
  await page.route('**/api/me/kiosks*', (r) => r.fulfill({ json: kiosks }));
  await page.route('**/api/kiosk-leases*', (r) =>
    r.fulfill({
      json: kiosks.map((k) => ({ ...k, terminating: k.id === 'k11', checks: {}, alerts: [] })),
    }),
  );
  await page.route('**/api/sellers/shop/subscriptions*', (r) =>
    r.fulfill({
      json: {
        subscriptions: kiosks
          .filter((k) => k.id !== 'k10')
          .map((k) => ({
            ...pending,
            id: 's' + k.id,
            kioskId: k.id,
            status: 'ACTIVE',
            periodTo: '2099-01-01',
          })),
      },
    }),
  );
  await page.goto('/seller/subscriptions');
  const rows = page.locator('.rental-data-row');
  await expect(rows).toHaveCount(10);
  await page.getByRole('button', { name: 'Trang sau' }).click();
  await expect(rows).toHaveCount(2);
  await page.getByPlaceholder('Tên hoặc mã kiosk').fill('fb-0');
  await expect(rows).toHaveCount(1);
  await page.getByPlaceholder('Tên hoặc mã kiosk').clear();
  await page.locator('.lease-filters select').selectOption('returning');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('FB-11');
  await page.locator('.lease-filters select').selectOption('none');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('FB-10');
  await expect(page.locator('.business-facts strong').filter({ hasText: 'tủ' })).toHaveText([
    '10 tủ',
    '1 tủ',
    '1 tủ',
  ]);
});
