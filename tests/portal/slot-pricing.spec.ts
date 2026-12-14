import { expect, test, type Page } from '@playwright/test';
import { chooseVietnamBank } from '../fixtures/vietnam-bank';
import { chooseSelect } from '../fixtures/select';
import { chooseVietnamDate } from '../fixtures/vietnam-date';
import AxeBuilder from '@axe-core/playwright';

const pricing = {
  walkInAnnualPrice: 100000,
  preorderAnnualPrice: 120000,
  version: 1,
  configured: true,
  updatedAt: '2026-11-04T03:00:00Z',
  termMonths: 12,
  minSlots: 1,
  maxSlots: 50,
};
const kiosk = {
  id: 'kiosk-1',
  code: 'K-TEST',
  name: 'Tủ kiểm thử',
  address: '123 Nguyễn Huệ',
  region: 'HCM',
  status: 'OFFLINE',
  totalSlots: 4,
  walkInSlots: 2,
  preorderSlots: 2,
  annualRentalPrice: 440000,
};
const application = {
  id: 'app-slot-1',
  customerId: 'user-slot-1',
  shopName: 'Shop kiểm thử',
  phone: '0901234567',
  contactEmail: 'shop@example.com',
  installationAddress: '123 Nguyễn Huệ',
  latitude: 10.77,
  longitude: 106.7,
  bankName: 'MB',
  bankHolder: 'NGUYEN VAN A',
  bankAccountSuffix: '0123',
  totalSlots: 4,
  walkInSlots: 2,
  preorderSlots: 2,
  annualFee: 440000,
  walkInAnnualPrice: 100000,
  preorderAnnualPrice: 120000,
  pricingVersion: 1,
  pricingMode: 'SLOT_PRICING',
  packageId: null,
  packageName: '',
  status: 'AWAITING_PAYMENT',
  createdAt: '2026-11-04T03:00:00Z',
  updatedAt: '2026-11-04T03:00:00Z',
  paymentId: 'payment-1',
  paymentStatus: 'PENDING',
  canVoluntaryCancel: true,
};
async function setup(page: Page, role = 'CUSTOMER') {
  const state = {
    pricing: { ...pricing },
    offers: [kiosk],
    current: null as Record<string, unknown> | null,
    writes: [] as { path: string; body: Record<string, unknown> }[],
    conflict: false,
    legacyBankRequests: 0,
    eligibleQuery: '',
  };
  await page.route('**/hub/**', (route) => route.abort());
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (path === '/api/auth/me')
      return route.fulfill({
        json: {
          id: 'user-slot-1',
          name: 'Shop kiểm thử',
          role,
          sellerId: role === 'SELLER' ? 'seller-1' : null,
          sellerStatus: 'ACTIVE',
        },
      });
    if (path === '/api/kiosk-rental-inventory') return route.fulfill({ json: state.offers });
    if (path === '/api/me/shop') return route.fulfill({ json: { shopName: 'Shop kiểm thử' } });
    if (path === '/api/sellers/seller-1/bank') {
      state.legacyBankRequests++;
      return route.fulfill({ status: 404 });
    }
    if (path.endsWith('/esp32-config/download'))
      return route.fulfill({
        contentType: 'text/x-c++hdr',
        headers: { 'content-disposition': 'attachment; filename=config.local.h' },
        body: '// Synthetic test configuration',
      });
    if (path.endsWith('/esp32-config'))
      return route.fulfill({
        json: {
          kioskId: kiosk.id,
          kioskCode: kiosk.code,
          status: 'OFFLINE',
          hardwareId: 'TEST-HARDWARE',
          mqttClientId: 'esp32-TEST-HARDWARE',
          firmwareMqttClientId: 'esp32-TEST-HARDWARE',
          mqttClientIdsMatch: true,
          canDownload: true,
          requiresReauthentication: true,
          provisioning: { state: 'READY', attempts: 1 },
        },
      });
    if (path === '/api/kiosk-packages') return route.fulfill({ json: state.pricing });
    if (req.method() !== 'GET') {
      state.writes.push({ path, body: req.postDataJSON() });
      if (path === '/api/operations/kiosk-pricing') {
        state.pricing = { ...state.pricing, ...req.postDataJSON(), version: 2 };
        return route.fulfill({ json: state.pricing });
      }
      if (path === '/api/operations/kiosks/enroll')
        return route.fulfill({
          json: {
            id: 'kiosk-1',
            code: 'K-TEST',
            name: 'Tủ kiểm thử',
            slotCount: 4,
            walkInSlots: 2,
            preorderSlots: 2,
            status: 'OFFLINE',
            apiKey: 'test-device-key-only',
          },
        });
      if (state.conflict) {
        state.conflict = false;
        state.offers = [{ ...kiosk, annualRentalPrice: 580000 }];
        return route.fulfill({ status: 409, json: { detail: 'Bảng giá đã thay đổi.' } });
      }
      state.current = {
        ...application,
        pricingMode: 'KIOSK_FIXED',
        annualFee: state.offers[0]?.annualRentalPrice ?? 440000,
      };
      return route.fulfill({ status: 201, json: state.current });
    }
    if (path === '/api/member/kiosk-applications/current')
      return state.current
        ? route.fulfill({ json: state.current })
        : route.fulfill({ status: 404 });
    if (path === '/api/operations/kiosk-applications')
      return route.fulfill({
        json: { items: [{ ...application, status: 'CONFIRMED' }], page: 1, hasMore: false },
      });
    if (path === '/api/operations/kiosk-applications/app-slot-1')
      return route.fulfill({
        json: { application: { ...application, status: 'CONFIRMED' }, evidencePhotos: [] },
      });
    if (path === '/api/operations/eligible-kiosks') {
      state.eligibleQuery = url.search;
      return route.fulfill({ json: [] });
    }
    if (path === '/api/operations/technicians') return route.fulfill({ json: [] });
    return route.fulfill({ json: [] });
  });
  return state;
}
async function chooseOffer(page: Page) {
  await page.getByRole('radio', { name: /K-TEST/ }).check();
  await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra tủ và phí thuê.' }).check();
}

for (const width of [390, 1440]) {
  test(`Customer selects a priced kiosk and submits the kiosk ID at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 });
    const state = await setup(page);
    await page.goto('/thue-kiosk');
    await chooseOffer(page);
    await page.getByLabel('Tên shop hoa').fill('Shop kiểm thử');
    await page.getByLabel('Số điện thoại kinh doanh').fill('0901234567');
    await page.getByLabel('Email liên hệ công việc').fill('shop@example.com');
    await chooseVietnamBank(page, 'Tên ngân hàng', 'VCB', 'Ngoại thương Việt Nam');
    await page.getByLabel(/chủ tài khoản/i).fill('NGUYEN VAN A');
    await page.getByLabel(/số tài khoản/i).fill('00123456789');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const violations = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(violations.violations).toEqual([]);
    await page.getByRole('button', { name: 'Nộp hồ sơ thuê kiosk' }).click();
    await expect.poll(() => state.writes.length).toBe(1);
    expect(state.writes[0]).toMatchObject({
      path: '/api/member/kiosk-applications',
      body: { kioskId: kiosk.id, shopName: 'Shop kiểm thử' },
    });
    expect(state.writes[0].body).not.toHaveProperty('pricingVersion');
    expect(state.writes[0].body).not.toHaveProperty('latitude');
  });
}

test('Seller sends only the kiosk ID and must confirm again after an offer conflict', async ({
  page,
}) => {
  const state = await setup(page, 'SELLER');
  state.conflict = true;
  await page.goto('/thue-kiosk');
  await chooseOffer(page);
  const submit = page.getByRole('button', { name: 'Nộp hồ sơ thuê kiosk' });
  await submit.click();
  await expect(page.getByRole('radio', { name: /580.000/ })).toBeVisible();
  await expect(submit).toBeDisabled();
  await chooseOffer(page);
  await submit.click();
  await expect.poll(() => state.writes.length).toBe(2);
  expect(state.writes.map((write) => write.body)).toEqual([
    { kioskId: kiosk.id },
    { kioskId: kiosk.id },
  ]);
  expect(state.writes.every((write) => write.path === '/api/me/kiosk-applications')).toBe(true);
  expect(state.legacyBankRequests).toBe(0);
});

test('An empty rental inventory prevents submission', async ({ page }) => {
  const state = await setup(page);
  state.offers = [];
  await page.goto('/thue-kiosk');
  await expect(page.getByText('Hiện chưa có tủ mở cho thuê.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nộp hồ sơ thuê kiosk' })).toBeDisabled();
});

test('Manager paginates kiosks and searches and filters the entire inventory', async ({ page }) => {
  await setup(page, 'OPERATIONS_MANAGER');
  const inventory = Array.from({ length: 23 }, (_, index) => ({
    ...kiosk,
    id: `paged-${index + 1}`,
    code: `K-PAGED-${index + 1}`,
    totalSlots: index >= 11 ? 6 : 4,
    rentalStatus: index >= 12 ? 'RENTED' : 'UNRENTED',
  }));
  await page.route('**/api/operations/kiosks/rental-inventory?*', (route) =>
    route.fulfill({ json: inventory }),
  );
  await page.goto('/operations/kiosks');
  const table = page.getByRole('table', { name: 'Danh sách tủ' });
  const pagination = page.getByRole('navigation', { name: 'Phân trang danh sách tủ' });
  const next = pagination.getByRole('button', { name: 'Trang sau' });
  const previous = pagination.getByRole('button', { name: 'Trang trước' });
  const search = page.getByRole('searchbox', { name: 'Tìm kiosk' });
  const rowFor = (code: string) =>
    table.getByRole('row').filter({ has: page.getByText(code, { exact: true }) });

  await expect(table.getByRole('row')).toHaveCount(11);
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(pagination).toContainText('Trang 2 / 3');
  await expect(rowFor('K-PAGED-11')).toBeVisible();
  await next.click();
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(next).toBeDisabled();

  await search.fill('K-PAGED-1');
  await expect(pagination).toContainText('Trang 1 / 2');
  await expect(rowFor('K-PAGED-1')).toBeVisible();
  await search.fill('K-PAGED-23');
  await expect(rowFor('K-PAGED-23')).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(pagination).toHaveCount(0);

  await search.clear();
  await chooseSelect(page, 'Số ô', '6');
  await chooseSelect(page, 'Tình trạng cho thuê', 'RENTED');
  await expect(pagination).toContainText('Trang 1 / 2');
  await expect(rowFor('K-PAGED-13')).toBeVisible();
  await next.click();
  await expect(rowFor('K-PAGED-23')).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(2);
});

for (const width of [390, 1440]) {
  test(`Manager opens the kiosk list and filters rental status at ${width}px`, async ({ page }) => {
    const model = await setup(page, 'OPERATIONS_MANAGER');
    let includeArchived: string | null = null;
    await page.route('**/api/operations/kiosks/rental-inventory?*', (route) => {
      includeArchived = new URL(route.request().url()).searchParams.get('includeArchived');
      return route.fulfill({
        json: [
          {
            ...kiosk,
            rentalStatus: 'UNRENTED',
            canEdit: true,
            availableForRent: true,
            shopName: null,
          },
          {
            ...kiosk,
            id: 'rented',
            code: 'K-RENTED',
            rentalStatus: 'RENTED',
            status: 'OFFLINE',
            shopName: 'Shop Hoa An Phú',
          },
          {
            ...kiosk,
            id: 'reserved',
            code: 'K-RESERVED',
            rentalStatus: 'RESERVED',
            status: 'ONLINE',
            shopName: null,
          },
          {
            ...kiosk,
            id: 'archived',
            code: 'K-ARCHIVED',
            rentalStatus: 'ARCHIVED',
            status: 'DISABLED',
          },
        ],
      });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/operations/installations');
    const openMenu = page.getByRole('button', { name: 'Mở danh mục quản lý' });
    await expect(page.getByRole('heading', { name: 'Hồ sơ thuê & lắp đặt' })).toBeVisible();
    if (await openMenu.isVisible()) await openMenu.click();
    await page.getByRole('link', { name: 'Danh sách tủ', exact: true }).click();
    await expect(page).toHaveURL(/\/operations\/kiosks$/);
    const table = page.getByRole('table', { name: 'Danh sách tủ' });
    await expect(table.getByRole('row')).toHaveCount(5);
    await expect(table.getByRole('columnheader', { name: 'Shop đang thuê' })).toHaveCount(1);
    expect(includeArchived).toBe('true');
    await expect(table.getByRole('row').filter({ hasText: kiosk.code })).toContainText(
      'Chưa cho thuê',
    );
    await expect(table.getByRole('row').filter({ hasText: 'K-RESERVED' })).toContainText(
      'Đang giữ chỗ',
    );
    for (const code of [kiosk.code, 'K-RESERVED']) {
      await expect(
        table
          .getByRole('row')
          .filter({ hasText: code })
          .getByRole('cell', { name: '—', exact: true }),
      ).toBeVisible();
    }
    await expect(table.getByRole('row').filter({ hasText: 'K-ARCHIVED' })).toContainText(
      'Đã lưu trữ',
    );
    await chooseSelect(page, 'Tình trạng cho thuê', 'RENTED');
    await expect(table.getByRole('row')).toHaveCount(2);
    await expect(table.getByRole('row').filter({ hasText: 'K-RENTED' })).toContainText(
      'Ngoại tuyến',
    );
    await expect(table.getByRole('row').filter({ hasText: 'K-RENTED' })).toContainText(
      'Đã cho thuê',
    );
    await expect(
      table
        .getByRole('row')
        .filter({ hasText: 'K-RENTED' })
        .getByRole('cell', { name: 'Shop Hoa An Phú', exact: true }),
    ).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).include('#main').analyze()).violations).toEqual([]);
    expect(model.writes).toEqual([]);
  });
}

test('Manager creates a rental kiosk from a suggested address and can provision the device', async ({
  page,
}) => {
  const state = await setup(page, 'OPERATIONS_MANAGER');
  await page.route(/rsapi\.goong\.io\/Place\/AutoComplete\?/, (route) =>
    route.fulfill({
      json: {
        status: 'OK',
        predictions: [{ place_id: 'manager-place', description: kiosk.address }],
      },
    }),
  );
  await page.route(/rsapi\.goong\.io\/Place\/Detail\?/, (route) =>
    route.fulfill({
      json: {
        status: 'OK',
        result: {
          formatted_address: kiosk.address,
          geometry: { location: { lat: 10.77, lng: 106.7 } },
        },
      },
    }),
  );
  await page.route(/(tile\.openstreetmap\.org|tiles\.goong\.io)/, (route) => route.abort());
  await page.goto('/operations/installations');
  await expect(page.getByRole('heading', { name: 'Hồ sơ thuê & lắp đặt' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Tạo kiosk mới|Quản lý kho|Kho tủ khả dụng/ }),
  ).toHaveCount(0);
  await page.getByRole('link', { name: 'Danh sách tủ', exact: true }).click();
  await page.getByRole('button', { name: 'Tạo kiosk mới' }).click();
  await expect(page).toHaveURL(/\/operations\/kiosks$/);
  const dialog = page.getByRole('dialog', { name: 'Tạo kiosk cho thuê' });
  await dialog.getByLabel('Mã tủ (Code)').fill(kiosk.code);
  await dialog.getByLabel('Tên tủ').fill(kiosk.name);
  await dialog.getByLabel('Hardware ID').fill('TEST-HARDWARE');
  const address = dialog.getByRole('combobox', { name: 'Địa chỉ kiosk' });
  await address.fill('Nguyễn Huệ');
  const suggestion = dialog.getByRole('option', { name: kiosk.address });
  await expect(suggestion).toBeVisible();
  await address.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(suggestion).toBeHidden();
  await address.press('ArrowDown');
  await address.press('Enter');
  await expect(address).toHaveValue(kiosk.address);
  await expect(dialog.getByLabel('Vĩ độ')).toHaveValue('10.77');
  await expect(dialog.getByLabel('Kinh độ')).toHaveValue('106.7');
  await dialog.getByRole('button', { name: 'Chọn tọa độ trên bản đồ' }).click();
  const map = dialog.getByRole('region', { name: 'Bản đồ chọn vị trí tủ cho thuê' });
  await expect(map).toHaveAttribute('data-pin-lat', '10.770000');
  await expect(map).toHaveAttribute('data-pin-lon', '106.700000');
  await address.fill('Địa chỉ khác');
  await expect(dialog.getByLabel('Vĩ độ')).toHaveValue('');
  await expect(dialog.getByLabel('Kinh độ')).toHaveValue('');
  await suggestion.click();
  await expect(dialog.getByLabel('Vĩ độ')).toHaveValue('10.77');
  await dialog.getByLabel('Giá thuê cả tủ trong 12 tháng (đ)').fill('440000');
  await dialog.getByRole('button', { name: 'Tạo tủ trong kho' }).click();
  await expect.poll(() => state.writes.length).toBe(1);
  expect(state.writes[0]).toMatchObject({
    path: '/api/operations/kiosks/enroll',
    body: {
      code: kiosk.code,
      address: kiosk.address,
      latitude: 10.77,
      longitude: 106.7,
      walkInSlots: 2,
      preorderSlots: 2,
      annualRentalPrice: 440000,
    },
  });
  expect(state.writes[0].body).not.toHaveProperty('applicationId');
  await page.getByRole('button', { name: /Đóng bảng này/ }).click();
  await expect(page).toHaveURL(/\/operations\/kiosks$/);
  await expect(page.getByRole('region', { name: 'Cấu hình tủ vừa tạo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nạp qua USB' })).toBeVisible();
  await page.getByRole('button', { name: 'Tải cấu hình ESP32' }).click();
  await page.getByLabel('Mật khẩu hiện tại').fill('test-password-only');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Xác thực và tải/ }).click();
  expect((await download).suggestedFilename()).toBe('config.local.h');
  await page.getByRole('button', { name: 'Nạp qua USB' }).click();
  await expect(page.getByRole('heading', { name: 'Nạp ESP32 qua USB' })).toBeVisible();
});

test('Manager downloads ESP32 configuration and schedules a technician from a reserved application', async ({
  page,
}) => {
  const state = await setup(page, 'OPERATIONS_MANAGER');
  let detail = {
    ...application,
    status: 'CONFIRMED',
    assignedKioskId: kiosk.id,
    assignedKioskCode: kiosk.code,
  };
  await page.route(`**/api/operations/kiosk-applications/${application.id}`, (route) =>
    route.fulfill({ json: { application: detail, evidencePhotos: [] } }),
  );
  await page.route('**/api/operations/technicians', (route) =>
    route.fulfill({
      json: [
        {
          id: 'tech-install',
          fullName: 'Kỹ thuật viên kiểm thử',
          email: 'tech@example.test',
          status: 'ACTIVE',
        },
      ],
    }),
  );
  let scheduled: unknown;
  await page.route(`**/api/operations/kiosk-applications/${application.id}/schedule`, (route) => {
    scheduled = route.request().postDataJSON();
    detail = { ...detail, status: 'SCHEDULED' };
    return route.fulfill({ json: detail });
  });

  await page.goto(`/operations/installations?application=${application.id}`);
  await page.getByText('Cấu hình ESP32', { exact: true }).click();
  await page.getByRole('button', { name: 'Tải cấu hình ESP32' }).click();
  await page.getByLabel('Mật khẩu hiện tại').fill('test-password-only');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Xác thực và tải/ }).click();
  expect((await download).suggestedFilename()).toBe('config.local.h');

  await expect(page.getByLabel('Tủ kiosk cấp phát')).toHaveValue(kiosk.code);
  await chooseSelect(page, 'Kỹ thuật viên phụ trách', 'tech-install');
  await chooseVietnamDate(page, 'Ngày dự kiến lắp đặt', '2026-12-20');
  await page.getByLabel('Khung giờ').fill('09:00 - 12:00');
  await page.getByRole('button', { name: 'Lưu lịch & Phân công' }).click();
  await expect(page.getByText(/Đã phân công KTV và lên lịch/)).toBeVisible();
  expect(scheduled).toEqual({
    technicianId: 'tech-install',
    kioskId: kiosk.id,
    scheduledDate: '2026-12-20',
    timeWindow: '09:00 - 12:00',
  });
  expect(state.eligibleQuery).toBe('');
});

test('Manager edits the existing inventory offer and cannot reduce slot capacity', async ({
  page,
}) => {
  await setup(page, 'OPERATIONS_MANAGER');
  let stock = {
    ...kiosk,
    latitude: 10.77,
    longitude: 106.7,
    availableForRent: true,
  };
  const writes: unknown[] = [];
  await page.route('**/api/operations/kiosks/rental-inventory?*', (route) =>
    route.fulfill({
      json: [stock, { ...stock, id: 'reserved', code: 'K-RESERVED', canEdit: false }],
    }),
  );
  await page.route(`**/api/operations/kiosks/${kiosk.id}`, async (route) => {
    expect(route.request().method()).toBe('PUT');
    const body = route.request().postDataJSON();
    writes.push(body);
    if (writes.length === 1)
      return route.fulfill({ status: 409, json: { detail: 'Tủ đang được giữ chỗ.' } });
    stock = { ...stock, ...body, totalSlots: body.walkInSlots + body.preorderSlots };
    return route.fulfill({ json: stock });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/operations/kiosks');
  const inventory = page.getByRole('region', { name: 'Tra cứu kiosk' });
  await expect(inventory.getByRole('button', { name: 'Sửa tủ K-RESERVED' })).toBeDisabled();
  await inventory.getByRole('button', { name: `Sửa tủ ${kiosk.code}` }).click();
  const edit = page.getByRole('dialog', { name: 'Sửa kiosk cho thuê' });
  await expect(edit.getByLabel('Tên tủ')).toHaveValue(kiosk.name);
  await expect(edit.getByLabel('Vĩ độ')).toHaveValue('10.77');
  await edit.getByLabel('Tên tủ').fill('Kiosk cập nhật');
  await edit.getByLabel('Số ô bán sẵn').fill('0');
  await edit.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(edit.getByRole('alert')).toContainText('Tổng số ô phải từ');
  expect(writes).toHaveLength(0);
  await edit.getByLabel('Số ô bán sẵn').fill('4');
  await edit.getByLabel('Giá thuê cả tủ trong 12 tháng (đ)').fill('1500000');
  await edit.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(edit.getByRole('alert')).toHaveText('Tủ đang được giữ chỗ.');
  await expect(edit.getByLabel('Tên tủ')).toHaveValue('Kiosk cập nhật');
  await edit.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(inventory.getByText('Kiosk cập nhật', { exact: true }).first()).toBeVisible();
  const row = inventory.getByRole('row').filter({ hasText: kiosk.code });
  await expect(row).toContainText(`${4 + kiosk.preorderSlots} ô`);
  expect(writes[1]).toEqual({
    name: 'Kiosk cập nhật',
    address: kiosk.address,
    region: kiosk.region,
    latitude: 10.77,
    longitude: 106.7,
    walkInSlots: 4,
    preorderSlots: kiosk.preorderSlots,
    annualRentalPrice: 1500000,
  });
});
