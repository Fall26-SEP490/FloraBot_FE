import { acceptedRental } from '../fixtures/rental-contract';
import { setupSellerUsability } from '../fixtures/seller-usability';
import { test, expect } from '@playwright/test';
for (const { width, role } of [
  { width: 375, role: 'SELLER' },
  { width: 1440, role: 'SELLER' },
  { width: 1440, role: 'CUSTOMER' },
]) {
  test(role + ' submits a type for approval at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 980 });
    let submitted: Record<string, unknown> | undefined;
    const mappedAddress = '12 Nguyễn Huệ, Phường Sài Gòn, Hồ Chí Minh';
    await page.route(/rsapi\.goong\.io\/Place\/AutoComplete/, (route) =>
      route.fulfill({
        json: { status: 'OK', predictions: [{ place_id: 'p', description: mappedAddress }] },
      }),
    );
    await page.route(/rsapi\.goong\.io\/Place\/Detail/, (route) =>
      route.fulfill({
        json: {
          status: 'OK',
          result: {
            formatted_address: mappedAddress,
            geometry: { location: { lat: 10.78, lng: 106.69 } },
          },
        },
      }),
    );
    let pinRequests = 0;
    await page.route(/rsapi\.goong\.io\/Geocode/, (route) => {
      const points = new URL(route.request().url()).searchParams.get('latlng')?.split(',');
      expect(points).toHaveLength(2);
      expect(points?.every((point) => Number.isFinite(Number(point)))).toBe(true);
      pinRequests += 1;
      return route.fulfill({
        json:
          pinRequests === 1
            ? { status: 'ZERO_RESULTS', results: [] }
            : { status: 'OK', results: [{ formatted_address: mappedAddress }] },
      });
    });
    await page.route('**/api/**', (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === '/api/account/profile')
        return route.fulfill({
          json: {
            bank: {
              bankName: 'Bank Demo',
              accountHolder: 'NGUYEN LAN',
              accountLast4: '6789',
              accountNumber: '123456789',
              hasAccount: true,
            },
          },
        });
      if (p === '/api/auth/me')
        return route.fulfill({
          json: {
            id: 'owner',
            name: 'Lan',
            role,
            sellerId: 'shop',
            sellerStatus: 'ACTIVE',
          },
        });
      if (p.endsWith('/current')) return route.fulfill({ status: 404, json: {} });
      if (p === '/api/kiosk-rentals') {
        if (route.request().method() === 'POST') {
          submitted = route.request().postDataJSON();
          return route.fulfill({ json: { id: 'r' } });
        }
        return route.fulfill({
          json: {
            configured: true,
            types: [
              { id: 'a', name: 'Mini', fee: 50000, slots: 2, enabled: true, available: 0 },
              {
                id: 'b',
                name: 'Standard',
                fee: 80000,
                slots: role === 'SELLER' ? 5 : 4,
                enabled: true,
                available: 1,
              },
            ],
            requests: submitted
              ? [{ ...submitted, id: 'r', state: 'WAITING', typeName: 'Standard' }]
              : [],
            units: [],
          },
        });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/thue-kiosk');
    await expect(page.locator('.kiosk-registration-layout')).toBeVisible();
    await expect(page.getByText('Đổi tên tủ đang thuê', { exact: true })).toHaveCount(0);
    await expect(
      page.getByRole('radio', { name: 'Chọn loại tủ Mini', exact: true }),
    ).toBeDisabled();
    await page.getByRole('radio', { name: 'Chọn loại tủ Standard', exact: true }).check();
    if (role === 'CUSTOMER') {
      await page.getByLabel('Tên shop hoa').fill('Shop Hoa Demo');
      await page.getByLabel('Số điện thoại kinh doanh').fill('+84901234567');
      await page.getByLabel('Email liên hệ công việc').fill('shop@example.com');
      await expect(page.getByLabel('Số tài khoản ngân hàng')).toHaveCount(0);
    } else await page.getByLabel('Điện thoại liên hệ', { exact: true }).fill('0901234567');
    await expect(page.getByText('Bank Demo · •••• 6789')).toBeVisible();
    await expect(page.getByText('NGUYEN LAN')).toBeVisible();
    await expect(page.getByText('123456789')).toHaveCount(0);
    const address = page.getByRole('combobox', { name: 'Địa chỉ muốn lắp' });
    if (width === 375) {
      await page.getByRole('button', { name: 'Chọn trên bản đồ' }).click();
      const map = page.getByRole('region', { name: 'Bản đồ chọn địa chỉ lắp đặt' });
      await page
        .locator('.kiosk-picker-map.maplibregl-map, .kiosk-picker-map.leaflet-container')
        .waitFor();
      await map.click({ position: { x: 100, y: 85 } });
      await expect(page.getByText(/Chưa lấy được địa chỉ tại ghim/)).toBeVisible();
      await expect(address).toHaveValue('');
      await map.click({ position: { x: 140, y: 105 } });
      await expect(address).toHaveValue(mappedAddress);
      await expect(page.getByText(/Chưa lấy được địa chỉ tại ghim/)).toHaveCount(0);
      await page.getByRole('button', { name: 'Ẩn bản đồ' }).click();
    } else {
      await address.fill('Nguyễn Huệ');
      await page.getByRole('option', { name: mappedAddress }).click();
      await expect(address).toHaveValue(mappedAddress);
    }
    await expect(page.getByLabel('Phân chia ô')).toHaveCount(0);
    await expect(
      page.getByText(
        'Mặc định 2 ô bán tại chỗ · ' + (role === 'SELLER' ? 3 : 2) + ' ô đặt trước.',
        { exact: false },
      ),
    ).toBeVisible();
    const consent = page.getByRole('checkbox', { name: /Tôi đã đọc và đồng ý/ });
    const submit = page.getByRole('button', { name: 'Nộp hồ sơ thuê kiosk' });
    const dialog = page.getByRole('dialog', { name: 'Hợp đồng thuê kiosk' });
    await expect(submit).toBeDisabled();
    await page.setViewportSize({ width, height: width === 375 ? 667 : 768 });
    await consent.click();
    await expect(dialog).toContainText(mappedAddress);
    await expect(dialog).toContainText('Standard');
    await expect(dialog.getByRole('tab')).toHaveCount(0);
    const body = dialog.getByRole('region', { name: 'Nội dung hợp đồng' });
    await expect(body.getByRole('heading')).toHaveText([
      'Thông tin thuê',
      'Điều khoản thuê',
      'Quy định hết hạn',
    ]);
    expect(
      await body.evaluate((el) => {
        const sections = Array.from(el.querySelectorAll('h3,dl>div,li')).map((item) =>
          item.getBoundingClientRect(),
        );
        return sections.every((item, i) => i === 0 || item.top >= sections[i - 1].bottom - 1);
      }),
    ).toBe(true);
    await expect(dialog.locator('h2')).toHaveCSS('color', 'rgb(0, 0, 0)');
    expect(
      await body
        .locator('h3,dt,dd,p,li,strong')
        .evaluateAll((nodes) =>
          nodes.every((node) => getComputedStyle(node).color === 'rgb(0, 0, 0)'),
        ),
    ).toBe(true);
    await expect(body.locator('ol').first().locator('li').nth(2)).toHaveText(
      `Shop có thể đổi trạng thái ô tủ trống nếu đủ điều kiện, mặc định tủ bàn giao cho shop có 2 ô bán tại chỗ và ${role === 'SELLER' ? 3 : 2} ô đặt trước.`,
    );
    await expect(body).toContainText(mappedAddress);
    await expect(body).toContainText('Nhắc lần 2');
    await expect(body).toContainText('Trước 48 giờ');
    await expect(body).toContainText('Shop có 72 giờ');
    await expect(body).not.toContainText('Hết hạn lấy hàng');
    await expect(body).not.toContainText('Thêm 24 giờ lấy hàng');
    const confirm = dialog.getByRole('button', { name: 'Đồng ý và xác nhận' });
    await expect(confirm).toBeInViewport({ ratio: 1 });
    expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await body.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect(confirm).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await dialog.getByRole('button', { name: 'Không đồng ý' }).click();
    await expect(consent).not.toBeChecked();
    await expect(submit).toBeDisabled();
    await page.getByRole('button', { name: 'Xem hợp đồng' }).click();
    await page.keyboard.press('Escape');
    await expect(submit).toBeDisabled();
    await consent.click();
    await dialog.getByRole('button', { name: 'Đồng ý và xác nhận' }).click();
    await expect(consent).toBeChecked();
    await expect(submit).toBeEnabled();
    await page.getByLabel('Tên tủ mong muốn').fill('Kiosk mới');
    await expect(consent).not.toBeChecked();
    await expect(submit).toBeDisabled();
    await consent.click();
    await dialog.getByRole('button', { name: 'Đồng ý và xác nhận' }).click();
    expect(submitted).toBeUndefined();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: 'artifacts/restored-rental-' + role + '-' + width + '.png',
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Nộp hồ sơ thuê kiosk' }).click();
    await expect(page.getByRole('region', { name: 'Yêu cầu thuê đang chờ duyệt' })).toBeVisible();
    expect(submitted).toMatchObject({
      id: 'b',
      action: 'request',
      contractAccepted: true,
      contractVersion: 'kiosk-lease-v1',
      fee: 80000,
      slots: role === 'SELLER' ? 5 : 4,
      typeName: 'Standard',
      walk: 2,
      address: mappedAddress,
      phone: '0901234567',
    });
    if (role === 'CUSTOMER')
      expect(submitted).toMatchObject({
        shop: 'Shop Hoa Demo',
        email: 'shop@example.com',
      });
    for (const key of ['bank', 'holder', 'account']) expect(submitted).not.toHaveProperty(key);
  });
}

for (const mapped of [true, false]) {
  test(
    'Manager cannot change rental details, mapped address ' + String(mapped),
    async ({ page }) => {
      let body: Record<string, unknown> | undefined;
      await page.route('**/api/**', (r) => {
        const path = new URL(r.request().url()).pathname;
        if (path === '/api/auth/me')
          return r.fulfill({
            json: { id: 'manager', name: 'Manager', role: 'OPERATIONS_MANAGER' },
          });
        if (path === '/api/operations/kiosk-applications') {
          const params = new URL(r.request().url()).searchParams;
          const requests = [
            { id: 'request-1', status: 'WAITING', shopName: 'Hoa An' },
            { id: 'request-2', status: 'CANCELLED', shopName: 'Hoa Bình' },
          ].map((item) => ({
            ...item,
            address: 'Địa chỉ mong muốn',
            typeName: 'Tủ 4 ô',
            phone: '0901234567',
            createdAt: '2026-12-18T04:30:00Z',
          }));
          return r.fulfill({
            json: {
              items: [],
              page: 1,
              hasMore: false,
              rentalRequests: requests.filter(
                (item) => !params.has('status') || item.status === params.get('status'),
              ),
            },
          });
        }
        if (path === '/api/kiosk-rentals') {
          if (r.request().method() === 'POST') {
            body = r.request().postDataJSON();
            return r.fulfill({ json: { id: 'request-1' } });
          }
          return r.fulfill({
            json: {
              configured: true,
              types: [
                {
                  id: 'type-1',
                  name: 'Tủ 4 ô',
                  slots: 4,
                  fee: 1200000,
                  available: 1,
                  enabled: true,
                },
              ],
              units: [{ id: 'unit-1', typeId: 'type-1', code: 'K-01', state: 'STOCK' }],
              requests: [
                {
                  id: 'request-1',
                  typeId: 'type-1',
                  typeName: 'Tủ 4 ô',
                  state: 'WAITING',
                  address: 'Địa chỉ mong muốn',
                  ...(mapped ? { lat: 10.78, lng: 106.69, region: 'HCM' } : {}),
                  phone: '0901234567',
                  walk: 2,
                  shop: 'Hoa An',
                },
              ],
            },
          });
        }
        return r.fulfill({ json: [] });
      });
      await page.goto('/operations/installations');
      const table = page.getByRole('table', { name: 'Danh sách hồ sơ thuê kiosk' });
      await expect(table.getByRole('row', { name: /Hoa Bình.*Đã hủy/ })).toBeVisible();
      const statusFilter = page.getByRole('combobox', { name: 'Trạng thái' });
      await statusFilter.click();
      await page.getByRole('option', { name: 'Đã hủy', exact: true }).click();
      await expect(table.getByRole('row', { name: /Hoa Bình.*Đã hủy/ })).toBeVisible();
      await expect(table.getByRole('row', { name: /Hoa An/ })).toHaveCount(0);
      await statusFilter.click();
      await page.getByRole('option', { name: 'Tất cả trạng thái', exact: true }).click();
      await table
        .getByRole('row', { name: /Hoa An.*Yêu cầu thuê chờ duyệt/ })
        .getByRole('button', { name: 'Xem yêu cầu' })
        .click();
      const board = page.getByRole('dialog', { name: 'Yêu cầu thuê kiosk', exact: true });
      await board.getByText('Duyệt và cấp tủ', { exact: true }).click();
      await board.getByLabel('Tủ trong kho').selectOption('unit-1');
      const approve = board.getByRole('button', { name: 'Duyệt · 1.200.000 đ / năm' });
      await expect(board.getByText('Địa chỉ mong muốn', { exact: true })).toBeVisible();
      await expect(
        board.locator(
          'input[name="address"], input[name="lat"], input[name="lng"], input[name="region"], input[name="phone"]',
        ),
      ).toHaveCount(0);
      await expect(board.getByRole('combobox', { name: 'Địa chỉ kiosk' })).toHaveCount(0);
      if (!mapped) {
        await expect(approve).toBeDisabled();
        await expect(board.getByText(/Hồ sơ thiếu vị trí/)).toBeVisible();
        await board.getByText('Từ chối', { exact: true }).click();
        const reason = 'Vui lòng chọn địa chỉ trên bản đồ.';
        await board.getByLabel('Lý do', { exact: true }).fill(reason);
        const submit = board.getByRole('button', { name: 'Gửi lý do' });
        await submit.click();
        const dialog = page.getByRole('dialog', { name: 'Từ chối yêu cầu thuê?' });
        await expect(dialog).toBeVisible();
        await page.screenshot({ path: 'artifacts/rental-confirm-reject.png' });
        await expect(board.locator('.management-modal-dismiss')).toHaveCSS(
          'background-color',
          'rgba(0, 0, 0, 0)',
        );
        await dialog.getByRole('button', { name: 'Hủy' }).click();
        await expect(dialog).toHaveCount(0);
        await expect(board.getByLabel('Lý do', { exact: true })).toHaveValue(reason);
        expect(body).toBeUndefined();
        await page.setViewportSize({ width: 390, height: 844 });
        await submit.click();
        await expect(dialog).toBeInViewport({ ratio: 1 });
        await page.screenshot({ path: 'artifacts/rental-confirm-reject-mobile.png' });
        await dialog.getByRole('button', { name: 'Từ chối', exact: true }).click();
        await expect.poll(() => body).toEqual({ action: 'reject', id: 'request-1', reason });
        return;
      }
      await approve.click();
      const confirm = board.getByRole('button', { name: 'Giữ tủ và mời thanh toán' });
      await expect(board.getByRole('status')).toContainText('Giữ tủ K-01 cho Hoa An trong 24 giờ');
      expect(body).toBeUndefined();
      await board.getByRole('button', { name: 'Quay lại' }).click();
      await expect(confirm).toHaveCount(0);
      expect(body).toBeUndefined();
      await approve.click();
      await confirm.click();
      await expect
        .poll(() => body)
        .toEqual({ action: 'approve', id: 'request-1', unit: 'unit-1', fee: 1200000 });
      await expect(board.getByLabel(/Vĩ độ|Kinh độ/)).toHaveCount(0);
    },
  );
}

for (const width of [390, 1440]) {
  test('Manager creates stock through the familiar modal at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 });
    let types: Record<string, unknown>[] = [];
    let units: Record<string, unknown>[] = [];
    const writes: Record<string, unknown>[] = [];
    const urls: string[] = [];
    await page.route('**/api/**', (r) => {
      const path = new URL(r.request().url()).pathname;
      urls.push(path);
      if (path === '/api/auth/me')
        return r.fulfill({
          json: { id: 'manager', name: 'Manager', role: 'OPERATIONS_MANAGER' },
        });
      if (path === '/api/kiosk-rentals') {
        if (r.request().method() === 'POST') {
          const body = r.request().postDataJSON();
          writes.push(body);
          if (body.action === 'type')
            types = [
              {
                ...body,
                id: 'type-4',
                slots: Number(body.slots),
                fee: Number(body.fee),
                enabled: true,
                available: 0,
              },
            ];
          if (body.action === 'add') {
            types = types.map((t) => ({ ...t, available: Number(body.count) }));
            units = Array.from({ length: Number(body.count) }, (_, i) => ({
              id: 'unit-' + i,
              typeId: 'type-4',
              name: 'Tủ 4 ô',
              code: 'K-NEW-' + i,
              state: 'STOCK',
              status: 'OFFLINE',
              totalSlots: 4,
              walkInSlots: 4,
              preorderSlots: 0,
              rentalStatus: 'UNRENTED',
              managedByMe: true,
              annualRentalPrice: 1200000,
              availableForRent: true,
            }));
          }
          return r.fulfill({
            json:
              body.action === 'type'
                ? { id: 'type-4' }
                : { id: units.at(-1)?.id, ids: units.map((unit) => unit.id) },
          });
        }
        return r.fulfill({ json: { types, units, requests: [], configured: types.length > 0 } });
      }
      if (path === '/api/operations/kiosks/rental-inventory') return r.fulfill({ json: units });
      return r.fulfill({ status: 501, json: { detail: 'Unexpected ' + path } });
    });
    await page.goto('/operations/kiosks?application=old-application');
    await expect(page.getByRole('button', { name: 'Nhập tủ vào kho', exact: true })).toBeVisible();
    await expect(page.getByRole('dialog', { name: /Tạo kiosk|Đăng ký thiết bị/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Nhập tủ vào kho', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Nhập tủ vào kho', exact: true });
    await dialog.getByLabel('Tên loại tủ').fill('Tủ 4 ô');
    await dialog.getByLabel('Số ô mỗi tủ').fill('4');
    await dialog.getByLabel('Giá thuê cả tủ trong 12 tháng (đ)').fill('1200000');
    await dialog.getByLabel('Số tủ cần tạo').fill('2');
    await dialog.screenshot({ path: 'artifacts/create-stock-modal-' + width + '.png' });
    await expect(
      dialog.getByLabel(/Hardware ID|Địa chỉ kiosk|Số ô bán sẵn|Số ô đặt trước/),
    ).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Nhập tủ vào kho', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('table', { name: 'Danh sách tủ' })).toContainText('K-NEW-0');
    await expect(page.getByRole('button', { name: 'Vừa nhập (2)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('checkbox', { name: 'Chỉ xem tủ tôi quản lý (2)' })).toBeVisible();
    expect(writes).toMatchObject([
      { action: 'type', name: 'Tủ 4 ô', slots: 4, fee: 1200000 },
      { action: 'add', id: 'type-4', count: 2 },
    ]);
    await page.getByRole('button', { name: 'Nhập tủ vào kho', exact: true }).click();
    await expect(dialog.getByRole('combobox', { name: 'Chọn loại tủ' })).toContainText('Tủ 4 ô');
    const radio = dialog.getByRole('radio', { name: 'Loại tủ có sẵn', exact: true });
    const bounds = await radio.boundingBox();
    expect(bounds?.width).toBe(16);
    expect(bounds?.height).toBe(16);
    await dialog.screenshot({ path: 'artifacts/stock-type-options-' + width + '.png' });
    await dialog.getByLabel('Số tủ cần tạo').fill('1');
    await dialog.getByRole('button', { name: 'Nhập tủ vào kho', exact: true }).click();
    await expect.poll(() => writes.length).toBe(3);
    expect(writes[2]).toMatchObject({ action: 'add', id: 'type-4', count: 1 });
    expect(urls).not.toContain('/api/operations/kiosks/enroll');
    expect(urls).not.toContain('/api/operations/kiosk-applications/old-application');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: 'artifacts/new-stock-only-' + width + '.png', fullPage: true });
  });
}

test('Retrying failed stock addition reuses the newly saved type', async ({ page }) => {
  let types: Record<string, unknown>[] = [];
  const writes: Record<string, unknown>[] = [];
  let adds = 0;
  await page.route('**/api/**', (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === '/api/auth/me')
      return r.fulfill({ json: { id: 'manager', name: 'Manager', role: 'OPERATIONS_MANAGER' } });
    if (path === '/api/kiosk-rentals') {
      if (r.request().method() === 'POST') {
        const body = r.request().postDataJSON();
        writes.push(body);
        if (body.action === 'type') {
          types = [{ ...body, id: 'new-type', slots: 4, fee: 20000, enabled: true, available: 0 }];
          return r.fulfill({ json: { id: 'new-type' } });
        }
        if (body.action === 'add' && ++adds === 1)
          return r.fulfill({ status: 409, json: { detail: 'Kho thay đổi, vui lòng thử lại.' } });
        return r.fulfill({ json: { id: 'new-unit' } });
      }
      return r.fulfill({ json: { types, units: [], requests: [], configured: types.length > 0 } });
    }
    return r.fulfill({ json: [] });
  });
  await page.goto('/operations/kiosks');
  await page.getByRole('button', { name: 'Nhập tủ vào kho', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Nhập tủ vào kho', exact: true });
  await dialog.getByLabel('Tên loại tủ').fill('Tủ 4 ô');
  await dialog.getByLabel('Giá thuê cả tủ trong 12 tháng (đ)').fill('20000');
  await dialog.getByRole('button', { name: 'Nhập tủ vào kho', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Loại tủ đã được tạo.');
  await dialog.getByRole('button', { name: 'Nhập tủ vào kho', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes.map((b) => b.action)).toEqual(['type', 'add', 'add']);
  expect(writes[2]).toMatchObject({ action: 'add', id: 'new-type', count: 1 });
});
test('seller reviews accepted lease with original price and without a server template', async ({
  page,
}) => {
  await setupSellerUsability(page);
  await page.route('**/api/kiosk-rentals*', (route) =>
    route.fulfill({
      json: {
        acceptances: Array.from({ length: 11 }, (_, i) => ({
          ...acceptedRental,
          requestId: String(i),
        })),
        requests: [],
        units: [],
        types: [],
      },
    }),
  );
  await page.goto('/seller/subscriptions?view=history');
  await expect(page.getByRole('heading', { name: 'Lịch sử kỳ thuê' })).toBeVisible();
  const contracts = page.getByRole('link', { name: 'Lịch sử & hợp đồng', exact: true });
  await expect(contracts).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: /Hợp đồng đã xác nhận/ })).toBeVisible();
  await expect(page.locator('.lease-accepted tbody tr')).toHaveCount(10);
  await page.locator('.lease-accepted').getByRole('button', { name: 'Trang sau' }).click();
  await expect(page.locator('.lease-accepted tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Xem hợp đồng', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Hợp đồng thuê kiosk' });
  await expect(sheet).toContainText('Tủ cũ');
  await expect(sheet).toContainText('80.000');
  await expect(sheet).toContainText('Trước 48 giờ');
  await expect(sheet.getByText('Đồng ý và xác nhận')).toHaveCount(0);
  await expect(sheet).not.toContainText('kiosk-lease-v1');
  await sheet.locator('.lease-contract-actions').getByRole('button', { name: 'Đóng' }).click();
  await expect(sheet).toHaveCount(0);
});
