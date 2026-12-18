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
              { id: 'b', name: 'Standard', fee: 80000, slots: 4, enabled: true, available: 1 },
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
      await page.getByRole('combobox', { name: /Tên ngân hàng/ }).fill('Vietcombank');
      await page.getByRole('option').first().click();
      await page.getByLabel('Tên chủ tài khoản').fill('NGUYEN VAN A');
      await page.getByLabel('Số tài khoản ngân hàng').fill('123456789');
    } else await page.getByLabel('Điện thoại', { exact: true }).fill('0901234567');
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
    } else if (role === 'SELLER') {
      await address.fill('Nguyễn Huệ');
      await page.getByRole('option', { name: mappedAddress }).click();
      await expect(address).toHaveValue(mappedAddress);
    } else {
      await address.fill('Quận 9');
    }
    await page.getByLabel('Phân chia ô').selectOption('2');
    await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra tủ và phí thuê.' }).check();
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
      walk: 2,
      address: role === 'SELLER' ? mappedAddress : 'Quận 9',
      phone: '0901234567',
    });
    if (role === 'CUSTOMER')
      expect(submitted).toMatchObject({
        shop: 'Shop Hoa Demo',
        email: 'shop@example.com',
        holder: 'NGUYEN VAN A',
        account: '123456789',
      });
    else expect(submitted).not.toHaveProperty('account');
  });
}

for (const mapped of [true, false]) {
  test(
    'Manager confirms a suggested installation address and snapshots the current whole-kiosk fee ' +
      String(mapped),
    async ({ page }) => {
      let body: Record<string, unknown> | undefined;
      page.on('dialog', (d) => d.accept());
      await page.route('**/api/**', (r) => {
        const path = new URL(r.request().url()).pathname;
        if (path === '/api/auth/me')
          return r.fulfill({
            json: { id: 'manager', name: 'Manager', role: 'OPERATIONS_MANAGER' },
          });
        if (path === '/api/operations/kiosk-applications')
          return r.fulfill({ json: { items: [], page: 1, hasMore: false } });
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
      await page.route(/rsapi\.goong\.io\/Place\/AutoComplete/, (r) =>
        r.fulfill({
          json: {
            status: 'OK',
            predictions: [{ place_id: 'p', description: '12 Nguyễn Huệ, Hồ Chí Minh' }],
          },
        }),
      );
      await page.route(/rsapi\.goong\.io\/Place\/Detail/, (r) =>
        r.fulfill({
          json: {
            status: 'OK',
            result: {
              formatted_address: '12 Nguyễn Huệ, Hồ Chí Minh',
              geometry: { location: { lat: 10.78, lng: 106.69 } },
            },
          },
        }),
      );
      await page.goto('/operations/installations');
      await page.getByRole('button', { name: 'Yêu cầu thuê (1)' }).click();
      const board = page.locator('.rent-board');
      await board.getByText('Duyệt và cấp tủ', { exact: true }).click();
      await board.getByLabel('Tủ trong kho').selectOption('unit-1');
      const approve = board.getByRole('button', { name: 'Duyệt · 1.200.000 đ / năm' });
      if (mapped) {
        await expect(approve).toBeEnabled();
      } else {
        await expect(approve).toBeDisabled();
        const address = board.getByRole('combobox', { name: 'Địa chỉ kiosk' });
        await address.fill('Nguyễn Huệ');
        await board.getByRole('option', { name: '12 Nguyễn Huệ, Hồ Chí Minh' }).click();
        await expect(approve).toBeEnabled();
        await address.fill('Địa chỉ khác');
        await expect(approve).toBeDisabled();
        await board.getByRole('option', { name: '12 Nguyễn Huệ, Hồ Chí Minh' }).click();
      }
      await approve.click();
      await expect
        .poll(() => body)
        .toMatchObject({
          action: 'approve',
          id: 'request-1',
          unit: 'unit-1',
          fee: 1200000,
          address: mapped ? 'Địa chỉ mong muốn' : '12 Nguyễn Huệ, Hồ Chí Minh',
          lat: '10.78',
          lng: '106.69',
          region: 'HCM',
        });
      await expect(board.getByLabel(/Vĩ độ|Kinh độ/)).toHaveCount(0);
    },
  );
}

for (const width of [390, 1440]) {
  test('Manager creates stock through the familiar modal at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 });
    page.on('dialog', (d) => d.accept());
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
    await expect(page.getByRole('button', { name: 'Tôi phụ trách (2)' })).toBeVisible();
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
