import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const appId = 'test-installation-101';
const techId = 'test-technician-101';
const photo = {
  name: 'test-installation.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
};

async function installationFixture(page: Page, initialStatus = 'SCHEDULED') {
  const model = {
    role: 'TECHNICIAN',
    status: initialStatus,
    report: '',
    customerRole: 'CUSTOMER',
    photos: [] as { id: string; createdAt: string }[],
    writes: [] as { role: string; path: string }[],
    attachIds: [] as string[],
    uploadCount: 0,
    uploadDelayMs: 0,
    attachFailures: 0,
    loseAttachResponse: false,
    evidenceReadFailure: false,
    denySubmit: false,
    loseStartResponse: false,
    denyList: false,
    denyDetail: false,
    loginBody: null as Record<string, string> | null,
  };
  const job = () => ({
    id: appId,
    shopName: 'Shop Hoa Kiểm Thử',
    phone: '0901234567',
    contactEmail: 'installation@example.test',
    installationAddress: 'Địa chỉ lắp đặt kiểm thử',
    latitude: 10.78,
    longitude: 106.69,
    kioskId: 'test-kiosk-101',
    kioskCode: 'K-TEST-101',
    scheduledDate: '2026-11-02',
    timeWindow: '09:00 - 12:00',
    status: model.status,
    technicianReport: model.report || null,
    reworkReason: null,
    evidence: model.photos,
  });
  const application = () => ({
    ...job(),
    customerId: 'test-customer-101',
    packageId: 'test-package-trial',
    packageName: 'Trial',
    annualFee: 10000,
    totalSlots: 2,
    assignedTechnicianId: techId,
    assignedTechnicianName: 'Kỹ thuật viên kiểm thử',
    assignedKioskId: 'test-kiosk-101',
    assignedKioskCode: 'K-TEST-101',
    bankName: 'Ngân hàng kiểm thử',
    bankHolder: 'TEST ACCOUNT',
    bankAccountSuffix: '1234',
    createdAt: '2026-10-30T08:00:00Z',
    updatedAt: '2026-10-30T08:00:00Z',
  });
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (method !== 'GET') model.writes.push({ role: model.role, path });
    const session = {
      id: model.role === 'TECHNICIAN' ? techId : 'test-manager-101',
      role: model.role,
      name: 'Nhân sự kiểm thử',
      sellerId: null,
      sellerStatus: null,
      packageExpiresAt: null,
    };
    if (path === '/api/auth/me') return route.fulfill({ json: session });
    if (path === '/api/auth/login') return route.fulfill({ status: 401 });
    if (path === '/api/auth/admin/login') {
      model.loginBody = request.postDataJSON();
      return route.fulfill({ json: session });
    }
    if (path.startsWith('/api/staff/kiosk-installations')) {
      if (model.denyList || model.role !== 'TECHNICIAN') {
        return route.fulfill({ status: 403, json: { detail: 'Forbidden' } });
      }
      if (path === '/api/staff/kiosk-installations') return route.fulfill({ json: [job()] });
      if (path.endsWith('/sensors')) return route.fulfill({ json: [] });
      if (model.denyDetail) return route.fulfill({ status: 404, json: {} });
      if (path.endsWith('/evidence/upload')) {
        model.uploadCount++;
        if (model.uploadDelayMs)
          await new Promise((resolve) => setTimeout(resolve, model.uploadDelayMs));
        expect(request.headers()['content-type']).toBe('image/png');
        return route.fulfill({
          json: {
            reference: 'evidence:v1:test-photo-ticket',
            expiresAt: new Date(Date.now() + 3600000).toISOString(),
          },
        });
      }
      if (path.endsWith('/evidence')) {
        if (method === 'GET')
          return model.evidenceReadFailure
            ? route.fulfill({ status: 503, json: { detail: 'Evidence unavailable' } })
            : route.fulfill({ json: model.photos });
        const body = request.postDataJSON();
        expect(body.reference).toBe('evidence:v1:test-photo-ticket');
        model.attachIds.push(body.id);
        if (model.attachFailures > 0) {
          model.attachFailures--;
          return route.fulfill({ status: 503, json: { detail: 'Đính kèm tạm thời gián đoạn.' } });
        }
        const item = { id: body.id, createdAt: new Date().toISOString() };
        model.photos.push(item);
        if (model.loseAttachResponse) {
          model.loseAttachResponse = false;
          return route.abort('connectionreset');
        }
        return route.fulfill({ json: item });
      }
      if (path.includes('/evidence/'))
        return route.fulfill({ contentType: 'image/png', body: photo.buffer });
      if (path.endsWith('/start')) {
        expect(model.status).toBe('SCHEDULED');
        model.status = 'INSTALLING';
        if (model.loseStartResponse) {
          model.loseStartResponse = false;
          return route.abort('connectionreset');
        }
        return route.fulfill({ json: job() });
      }
      if (path.endsWith('/submit')) {
        if (model.denySubmit)
          return route.fulfill({ status: 403, json: { detail: 'Wrong technician' } });
        expect(model.status).toBe('INSTALLING');
        expect(model.photos.length).toBeGreaterThan(0);
        model.report = request.postDataJSON().report;
        expect(model.report.length).toBeGreaterThanOrEqual(10);
        model.status = 'AWAITING_HANDOVER';
        return route.fulfill({ json: job() });
      }
      return route.fulfill({ json: job() });
    }
    if (path === '/api/operations/kiosk-applications') {
      return route.fulfill({ json: { items: [application()], page: 1, hasMore: false } });
    }
    if (path === `/api/operations/kiosk-applications/${appId}`) {
      return route.fulfill({ json: { application: application(), evidencePhotos: model.photos } });
    }
    if (path.includes('/operations/kiosk-applications/') && path.includes('/evidence/')) {
      return route.fulfill({ contentType: 'image/png', body: photo.buffer });
    }
    if (path.endsWith('/handover')) {
      expect(model.role).toBe('OPERATIONS_MANAGER');
      expect(model.status).toBe('AWAITING_HANDOVER');
      expect(model.customerRole).toBe('CUSTOMER');
      model.status = 'ACTIVE';
      model.customerRole = 'SELLER';
      return route.fulfill({ json: application() });
    }
    return route.fulfill({ status: method === 'GET' ? 200 : 405, json: [] });
  });
  return model;
}

test('Assigned Technician can reveal the kiosk API key without entering a password', async ({
  page,
}) => {
  const model = await installationFixture(page);
  await page.route(`**/api/staff/kiosk-installations/${appId}/connection-key`, (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postData()).toBeNull();
    return route.fulfill({
      json: { kioskId: 'test-kiosk-101', apiKey: 'synthetic-technician-key' },
    });
  });
  await page.goto('/technician/installations');
  await page.getByRole('button', { name: /Shop Hoa Kiểm Thử/ }).click();
  await page.getByText('Thiết bị và khóa kết nối', { exact: true }).click();
  await page.getByRole('button', { name: 'Xem khóa API' }).click();
  await expect(page.locator('.kiosk-connection-key')).toContainText('Mã tủ');
  await expect(page.getByLabel('Khóa API kết nối tủ')).toHaveValue('synthetic-technician-key');
  await expect(page.getByLabel('Mật khẩu hiện tại')).toHaveCount(0);
  await page.getByText('Thiết bị và khóa kết nối', { exact: true }).click();
  await expect(page.getByLabel('Khóa API kết nối tủ')).toHaveCount(0);

  model.status = 'ACTIVE';
  await page.reload();
  await page.getByRole('button', { name: /Shop Hoa Kiểm Thử/ }).click();
  await expect(page.getByText('Thiết bị và khóa kết nối', { exact: true })).toHaveCount(0);
});

for (const width of [390, 1440]) {
  test(`Technician evidence/report → Manager handover with role boundaries at ${width}`, async ({
    page,
  }) => {
    const model = await installationFixture(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/technician/installations');
    await page.getByRole('button', { name: /Shop Hoa Kiểm Thử/ }).click();
    await expect(page.locator('.technician-task-detail-modal h2')).toContainText(
      'Shop Hoa Kiểm Thử',
    );
    await expect(page.getByRole('button', { name: /Nghiệm thu Đạt/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole('button', { name: /Bắt đầu lắp đặt/ }).click();
    const report = page.getByLabel('Nội dung báo cáo chi tiết:');
    await report.fill('Đã kiểm tra nguồn điện và hoàn thành lắp đặt tại hiện trường.');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({
      path: `artifacts/installation-technician-${width}.png`,
      fullPage: true,
    });
    const submit = page.getByRole('button', { name: 'Nộp báo cáo hoàn thành', exact: true });
    await expect(submit).toBeDisabled();
    await page.locator('input[type=file]').setInputFiles(photo);
    await expect(
      page.getByText('Đã tải lên và đính kèm ảnh test-installation.png thành công.'),
    ).toBeVisible();
    await submit.click();
    await expect(page.getByText(/Đã nộp báo cáo lắp đặt cho/)).toBeVisible();
    await expect(page.getByText(model.report, { exact: true })).toBeVisible();
    expect(model.customerRole).toBe('CUSTOMER');
    model.role = 'OPERATIONS_MANAGER';
    await page.goto('/operations/installations');
    await page.getByRole('button', { name: 'Kiểm tra bàn giao', exact: true }).click();
    await expect(page.getByText(model.report, { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Minh chứng #1', exact: true })).toBeVisible();
    await page
      .getByRole('button', { name: 'Nghiệm thu Đạt & Bàn giao Kiosk', exact: true })
      .click();
    await expect(page.getByText(/Đã nghiệm thu bàn giao và kích hoạt Chủ shop/)).toBeVisible();
    expect(model.status).toBe('ACTIVE');
    expect(model.customerRole).toBe('SELLER');
    expect(
      model.writes.filter((w) => w.role === 'TECHNICIAN' && w.path.endsWith('/handover')),
    ).toEqual([]);
  });
}

test('Attachment retry reuses the uploaded ticket and ID and keeps the report draft', async ({
  page,
}) => {
  const model = await installationFixture(page, 'INSTALLING');
  model.attachFailures = 1;
  await page.goto('/technician/installations');
  await page.locator('#technician-installations tbody tr').first().click();
  const draft = page.getByLabel('Nội dung báo cáo chi tiết:');
  await draft.fill('Báo cáo đang soạn trước khi tải ảnh.');
  await page.locator('input[type=file]').setInputFiles(photo);
  await expect(page.getByText('Đính kèm tạm thời gián đoạn.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Thử tải lại ảnh', exact: true }).click();
  await expect(
    page.getByText('Đã tải lên và đính kèm ảnh test-installation.png thành công.'),
  ).toBeVisible();
  expect(model.uploadCount).toBe(1);
  expect(model.attachIds).toHaveLength(2);
  expect(new Set(model.attachIds).size).toBe(1);
  await expect(draft).toHaveValue('Báo cáo đang soạn trước khi tải ảnh.');
});

test('A lost attachment response is reconciled by GET without a duplicate upload or attach', async ({
  page,
}) => {
  const model = await installationFixture(page, 'INSTALLING');
  model.loseAttachResponse = true;
  await page.goto('/technician/installations');
  await page.locator('#technician-installations tbody tr').first().click();
  await page.locator('input[type=file]').setInputFiles(photo);
  await expect(
    page.getByText('Đã tải lên và đính kèm ảnh test-installation.png thành công.'),
  ).toBeVisible();
  expect(model.uploadCount).toBe(1);
  expect(model.attachIds).toHaveLength(1);
  expect(model.photos).toHaveLength(1);
});

test('Report submission stays blocked while evidence cannot be read', async ({ page }) => {
  const model = await installationFixture(page, 'INSTALLING');
  model.photos.push({ id: 'test-existing-evidence', createdAt: new Date().toISOString() });
  model.evidenceReadFailure = true;
  await page.goto('/technician/installations');
  await page.locator('#technician-installations tbody tr').first().click();
  await page.getByLabel('Nội dung báo cáo chi tiết:').fill('Đã lắp đặt và kiểm tra thiết bị.');
  const submit = page.getByRole('button', { name: 'Nộp báo cáo hoàn thành', exact: true });
  await expect(page.getByText('Chưa đọc được minh chứng lắp đặt.')).toBeVisible();
  await expect(submit).toBeDisabled();
  expect(model.writes.filter((w) => w.path.endsWith('/submit'))).toHaveLength(0);
  model.evidenceReadFailure = false;
  await page.getByRole('button', { name: 'Tải lại minh chứng', exact: true }).click();
  await expect(submit).toBeEnabled();
});

test('403 on submit explains assigned Technician access and preserves the report', async ({
  page,
}) => {
  const model = await installationFixture(page, 'INSTALLING');
  model.photos.push({ id: 'test-existing-evidence', createdAt: new Date().toISOString() });
  model.denySubmit = true;
  await page.goto('/technician/installations');
  await page.locator('#technician-installations tbody tr').first().click();
  const report = page.getByLabel('Nội dung báo cáo chi tiết:');
  await report.fill('Báo cáo chưa được gửi vì quyền phân công đã đổi.');
  await page.getByRole('button', { name: 'Nộp báo cáo hoàn thành', exact: true }).click();
  await expect(
    page.getByText(/Hãy dùng tài khoản TECHNICIAN được Manager phân công/),
  ).toBeVisible();
  await expect(report).toHaveValue('Báo cáo chưa được gửi vì quyền phân công đã đổi.');
  expect(model.status).toBe('INSTALLING');
});

for (const failure of ['list403', 'detail404']) {
  test(`An inaccessible Technician job exposes no action controls: ${failure}`, async ({
    page,
  }) => {
    const model = await installationFixture(page);
    model.denyList = failure === 'list403';
    model.denyDetail = failure === 'detail404';
    await page.goto('/technician/installations');
    if (failure === 'detail404')
      await page.locator('#technician-installations tbody tr').first().click();
    await expect(
      page.getByText(
        failure === 'list403'
          ? /Hãy dùng tài khoản TECHNICIAN được Manager phân công/
          : /Không tìm thấy công việc được phân công/,
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /Bắt đầu lắp đặt/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Thử tải lại ảnh', exact: true })).toHaveCount(0);
    expect(model.writes).toHaveLength(0);
  });
}

test('Shared login accepts an existing BE-issued legacy staff identifier', async ({ page }) => {
  const model = await installationFixture(page);
  await page.route('**/api/auth/me', (route) =>
    model.loginBody ? route.fallback() : route.fulfill({ status: 401 }),
  );
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ status: 401 }));
  await page.goto('/dang-nhap');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByLabel('Email', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  expect(model.loginBody).toBeNull();
  await page.getByLabel('Email', { exact: true }).fill('legacy@.florabot.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Mock-password-123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/technician$/);
  expect(model.loginBody).toEqual({
    email: 'legacy@.florabot.test',
    password: 'Mock-password-123',
  });
});

for (const missing of ['photo', 'report']) {
  test(`Manager cannot hand over before required evidence is available: ${missing}`, async ({
    page,
  }) => {
    const model = await installationFixture(page, 'AWAITING_HANDOVER');
    model.role = 'OPERATIONS_MANAGER';
    if (missing !== 'photo')
      model.photos.push({ id: 'test-evidence-101', createdAt: new Date().toISOString() });
    if (missing !== 'report') model.report = 'Đã hoàn tất lắp đặt, chờ người quản lý kiểm tra.';
    await page.goto('/operations/installations');
    await page.getByRole('button', { name: 'Kiểm tra bàn giao', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Nghiệm thu Đạt & Bàn giao Kiosk', exact: true }),
    ).toBeDisabled();
    expect(model.writes.filter((w) => w.path.endsWith('/handover'))).toHaveLength(0);
    expect(model.customerRole).toBe('CUSTOMER');
  });
}

test('Selecting evidence uploads automatically and blocks report submission until attached', async ({
  page,
}) => {
  const model = await installationFixture(page, 'INSTALLING');
  model.uploadDelayMs = 600;
  await page.goto('/technician/installations');
  await page.locator('#technician-installations tbody tr').first().click();
  await page
    .getByLabel('Nội dung báo cáo chi tiết:')
    .fill('Đã hoàn thành lắp đặt và kiểm tra thiết bị.');
  const submit = page.getByRole('button', { name: 'Nộp báo cáo hoàn thành', exact: true });
  await page.locator('input[type=file]').setInputFiles(photo);
  await expect(page.getByRole('button', { name: 'Đang tải ảnh…', exact: true })).toBeDisabled();
  await expect(submit).toBeDisabled();
  await expect(
    page.getByText('Đã tải lên và đính kèm ảnh test-installation.png thành công.'),
  ).toBeVisible();
  await expect(submit).toBeEnabled();
  expect(model.uploadCount).toBe(1);
  expect(model.photos).toHaveLength(1);
  await expect(page.getByRole('button', { name: 'Tải ảnh lên', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thêm ảnh', exact: true })).toBeEnabled();
});

test('Invalid evidence does not upload and allows choosing a valid replacement', async ({
  page,
}) => {
  const model = await installationFixture(page, 'INSTALLING');
  await page.goto('/technician/installations');
  await page.locator('#technician-installations tbody tr').first().click();
  const input = page.locator('input[type=file]');
  await input.setInputFiles({
    name: 'invalid.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('invalid'),
  });
  await expect(page.getByRole('button', { name: 'Thử tải lại ảnh', exact: true })).toBeVisible();
  expect(model.uploadCount).toBe(0);
  await input.setInputFiles(photo);
  await expect(
    page.getByText('Đã tải lên và đính kèm ảnh test-installation.png thành công.'),
  ).toBeVisible();
  expect(model.uploadCount).toBe(1);
});

test('Installation report draft survives reload without submitting it', async ({ page }) => {
  const model = await installationFixture(page, 'INSTALLING');
  await page.goto('/technician/installations');
  await page.locator('#technician-installations tbody tr').first().click();
  const report = 'Đã kiểm tra nguồn điện. Đang bổ sung ảnh minh chứng.';
  await page.getByLabel('Nội dung báo cáo chi tiết:').fill(report);
  await page.reload();
  await page.locator('#technician-installations tbody tr').first().click();
  await expect(page.getByLabel('Nội dung báo cáo chi tiết:')).toHaveValue(report);
  await expect(
    page.getByRole('status').filter({ hasText: 'Đã lưu nháp, chưa gửi.' }),
  ).toBeVisible();
  expect(model.writes.filter((write) => write.path.endsWith('/submit'))).toHaveLength(0);
});

test('A lost start response requires reading the committed state without starting again', async ({
  page,
}) => {
  const model = await installationFixture(page);
  model.loseStartResponse = true;
  await page.goto('/technician/installations');
  await page.locator('#technician-installations tbody tr').first().click();
  await page.getByRole('button', { name: /Bắt đầu lắp đặt/ }).click();
  const recheck = page.getByRole('button', { name: 'Kiểm tra trạng thái mới nhất', exact: true });
  await expect(recheck).toBeVisible();
  model.denyDetail = true;
  await recheck.click();
  await expect(recheck).toBeEnabled();
  await expect(page.getByText('Cần kiểm tra trạng thái trước khi gửi lại')).toBeVisible();
  model.denyDetail = false;
  await recheck.click();
  await expect(recheck).toHaveCount(0);
  await expect(page.getByLabel('Nội dung báo cáo chi tiết:')).toBeVisible();
  expect(model.writes.filter((write) => write.path.endsWith('/start'))).toHaveLength(1);
});

for (const role of ['TECHNICIAN', 'OPERATIONS_MANAGER']) {
  test(`${role} toggles Wi-Fi visibility and explicitly chooses an ESP32 USB port`, async ({
    page,
  }) => {
    const model = await installationFixture(page, 'INSTALLING');
    model.role = role;
    await page.addInitScript(() => {
      const usb = { getInfo: () => ({ usbVendorId: 0x10c4, usbProductId: 0xea60 }) };
      const bluetooth = { getInfo: () => ({}) };
      let paired = false;
      let requests = 0;
      const serial = Object.assign(new EventTarget(), {
        async getPorts() {
          return paired ? [bluetooth, usb] : [bluetooth];
        },
        async requestPort() {
          if (++requests === 1) throw new DOMException('No port selected', 'NotFoundError');
          paired = true;
          return usb;
        },
      });
      window.addEventListener('unplug', () => {
        paired = false;
        serial.dispatchEvent(new Event('disconnect'));
      });
      Object.defineProperty(navigator, 'serial', { value: serial });
    });
    let flashes = 0;
    await page.route('**/api/esp32-firmware/manifest.json', (route) => {
      flashes++;
      return route.fulfill({ status: 503 });
    });
    const endpoint =
      role === 'TECHNICIAN'
        ? '**/api/staff/kiosk-installations/test-installation-101/esp32-config'
        : '**/api/operations/kiosks/test-kiosk-101/esp32-config';
    await page.route(endpoint, (route) =>
      route.fulfill({
        json: {
          kioskId: 'test-kiosk-101',
          kioskCode: 'K-TEST-101',
          status: 'ONLINE',
          lastHeartbeatAt: '2026-11-27T01:00:00Z',
          hardwareId: 'TEST-KIOSK',
          mqttClientId: 'esp32-TEST-KIOSK',
          firmwareMqttClientId: 'esp32-TEST-KIOSK',
          mqttClientIdsMatch: true,
          canDownload: true,
        },
      }),
    );
    await page.route(endpoint + '/download', (route) => {
      if (route.request().postDataJSON().password !== 'synthetic-current-password') {
        return route.fulfill({
          status: 401,
          json: { code: 'ESP32_CONFIG_REAUTHENTICATION_FAILED' },
        });
      }
      return route.fulfill({
        contentType: 'text/x-c++hdr',
        headers: { 'Content-Disposition': 'attachment; filename=config.local.h' },
        body: [
          'inline constexpr char hardwareId[] = "TEST-KIOSK";',
          'inline constexpr char mqttHost[] = "broker.test";',
          'inline constexpr uint16_t mqttPort = 8883;',
          'inline constexpr char mqttPassword[] = "synthetic-mqtt";',
          'inline constexpr char hmacKeyHex[] = "' + 'ab'.repeat(32) + '";',
          'inline constexpr char caCertificate[] = "-----BEGIN CERTIFICATE-----\\012TEST\\012-----END CERTIFICATE-----";',
        ].join('\r\n'),
      });
    });

    if (role === 'TECHNICIAN') {
      await page.goto('/technician/installations');
      await page.getByRole('button', { name: /Shop Hoa Kiểm Thử/ }).click();
    } else {
      await page.goto(`/operations/installations?application=${appId}`);
    }
    await page.getByText('Cấu hình ESP32', { exact: true }).click();
    await page.getByRole('button', { name: 'Nạp qua USB', exact: true }).click();
    await page.getByLabel('Mật khẩu hiện tại').fill('wrong');
    await page.getByRole('button', { name: 'Xác thực để nạp' }).click();
    await expect(page.locator('.esp32-usb').getByRole('alert')).toContainText('Mật khẩu chưa đúng');
    await expect(page.getByLabel('Mật khẩu hiện tại')).toHaveValue('');

    await page.getByLabel('Mật khẩu hiện tại').fill('synthetic-current-password');
    await page.getByRole('button', { name: 'Xác thực để nạp' }).click();
    await page.getByLabel('Tên Wi-Fi').fill('Phòng thử kiosk');
    await expect(page.getByRole('checkbox', { name: /Nạp cả firmware/ })).not.toBeChecked();
    const password = page.getByLabel('Mật khẩu Wi-Fi', { exact: true });
    await password.fill('test-wifi-123');
    await expect(password).toHaveAttribute('type', 'password');
    const show = page.getByRole('button', { name: 'Hiện mật khẩu Wi-Fi' });
    await show.click();
    await expect(password).toHaveAttribute('type', 'text');
    await expect(password).toHaveValue('test-wifi-123');
    await page.getByRole('button', { name: 'Ẩn mật khẩu Wi-Fi' }).click();
    await expect(password).toHaveAttribute('type', 'password');
    const usb = page.locator('.esp32-usb');
    const close = usb.getByRole('button', { name: 'Đóng', exact: true });
    const choose = page.getByRole('button', { name: 'Chọn cổng USB', exact: true });
    await usb.screenshot({ path: `artifacts/esp32-wifi-${role}.png` });
    const chooseBox = await choose.boundingBox();
    const closeBox = await close.boundingBox();
    expect(closeBox!.y).toBeCloseTo(chooseBox!.y, 0);
    expect(closeBox!.x).toBeGreaterThan(chooseBox!.x + chooseBox!.width);
    await show.click();
    await choose.click();
    const dialog = page.getByRole('dialog', { name: 'Chọn cổng USB', exact: true });
    await expect(dialog).toBeVisible();
    await expect(password).toHaveAttribute('type', 'password');
    const request = dialog.getByRole('button', { name: 'Chọn cổng qua trình duyệt' });
    const flash = dialog.getByRole('button', { name: 'Bắt đầu nạp' });
    await expect(flash).toBeDisabled();
    await request.click();
    await expect(dialog.getByRole('alert')).toContainText('Bạn chưa chọn cổng USB');
    await request.click();
    const port = dialog.getByRole('radio', { name: /CP210x/ });
    await expect(port).toBeChecked();
    await expect(dialog.getByRole('radio')).toHaveCount(1);
    await page.screenshot({ path: `artifacts/esp32-ports-${role}.png` });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(choose).toBeFocused();
    if (role === 'OPERATIONS_MANAGER') {
      await expect(page.locator('body')).toHaveClass(/\bmodal-open\b/);
    }
    await expect(password).toHaveValue('test-wifi-123');
    await choose.click();
    await expect(port).not.toBeChecked();
    await port.check();
    await expect(flash).toBeEnabled();
    await page.evaluate(() => window.dispatchEvent(new Event('unplug')));
    await expect(port).toHaveCount(0);
    await expect(flash).toBeDisabled();
    await request.click();
    await expect(port).toBeChecked();
    expect(flashes).toBe(0);
    await flash.click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.esp32-usb').getByRole('alert')).toContainText(
      'Dịch vụ firmware chưa được cấu hình',
    );
    expect(flashes).toBe(1);
    await expect(choose).toBeEnabled();
    await close.click();
    await expect(usb).toBeHidden();
    expect(flashes).toBe(1);
    if (role === 'OPERATIONS_MANAGER') {
      await page.keyboard.press('Escape');
      await expect(page.locator('body')).not.toHaveClass(/\bmodal-open\b/);
    }
  });
}

test('Technician can provision a new assigned ESP32 before downloading its config', async ({
  page,
}) => {
  await installationFixture(page, 'INSTALLING');
  const endpoint = '**/api/staff/kiosk-installations/test-installation-101/esp32-config';
  let state: 'PENDING' | 'READY' | null = null;
  let submissions = 0;

  await page.route(endpoint, (route) =>
    route.fulfill({
      json: {
        kioskId: 'test-kiosk-101',
        kioskCode: 'K-TEST-101',
        status: 'OFFLINE',
        lastHeartbeatAt: null,
        hardwareId: 'TEST-KIOSK',
        mqttClientId: 'esp32-TEST-KIOSK',
        firmwareMqttClientId: 'esp32-TEST-KIOSK',
        mqttClientIdsMatch: true,
        canDownload: state !== 'PENDING',
        provisioning: state ? { state, attempts: state === 'READY' ? 1 : 0 } : null,
      },
    }),
  );
  await page.route(endpoint + '/provision', (route) => {
    expect(route.request().method()).toBe('POST');
    submissions++;
    state = 'PENDING';
    return route.fulfill({ status: 202, json: { state, attempts: 0 } });
  });

  await page.goto('/technician/installations');
  await page.getByRole('button', { name: /Shop Hoa Kiểm Thử/ }).click();
  await page.getByText('Cấu hình ESP32', { exact: true }).click();
  const provision = page.getByRole('button', { name: 'Cấp cấu hình lần đầu' });
  await provision.click();
  await expect(page.getByText('Chờ cấp cấu hình', { exact: true })).toBeVisible();
  await expect(provision).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tải cấu hình ESP32' })).toHaveCount(0);

  state = 'READY';
  await expect(page.getByText('Cấu hình sẵn sàng', { exact: true })).toBeVisible({
    timeout: 10000,
  });
  await expect(page.getByRole('button', { name: 'Tải cấu hình ESP32' })).toBeVisible();
  expect(submissions).toBe(1);
});

test('Installation sensor verification requires both checks before enabling monitoring', async ({
  page,
}) => {
  await installationFixture(page, 'INSTALLING');
  let enabled = false;
  let supportsManualRetry = false;
  await page.route('**/api/staff/kiosk-installations/*/sensors/slot1/manual-unlock-retry', (r) => {
    expect(r.request().method()).toBe('PUT');
    expect(r.request().postDataJSON()).toEqual({
      enabled: !supportsManualRetry,
      firmwareVerified: !supportsManualRetry,
    });
    supportsManualRetry = !supportsManualRetry;
    return r.fulfill({ json: {} });
  });
  await page.route('**/api/staff/kiosk-installations/*/sensors', (r) =>
    r.fulfill({
      json: [
        {
          slotId: 'slot1',
          slotCode: 'S01',
          doorVerified: enabled,
          presenceVerified: enabled,
          supportsManualRetry,
          enabled,
        },
      ],
    }),
  );
  await page.route('**/api/staff/kiosk-installations/*/sensors/slot1', (r) => {
    expect(r.request().method()).toBe('PUT');
    expect(r.request().postDataJSON()).toEqual({
      enabled: true,
      doorVerified: true,
      presenceVerified: true,
    });
    enabled = true;
    return r.fulfill({ json: {} });
  });
  await page.goto('/technician/installations');
  await page.getByRole('button', { name: /Shop Hoa Kiểm Thử/ }).click();
  await page.getByRole('button', { name: 'Kiểm tra ô S01' }).click();
  const sensors = page.getByRole('dialog', { name: 'Kiểm tra cảm biến ô S01' });
  const viewport = page.viewportSize()!;
  const bounds = await sensors.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.width).toBeLessThanOrEqual(480);
  expect(Math.abs(bounds!.x + bounds!.width / 2 - viewport.width / 2)).toBeLessThan(2);
  await page.getByLabel('Đã kiểm tra cảm biến cửa').check();
  await expect(page.getByLabel('Bật giám sát cho ô')).toBeDisabled();
  await page.getByLabel('Đã kiểm tra cảm biến hoa').check();
  await page.getByLabel('Bật giám sát cho ô').check();
  await page.getByRole('button', { name: 'Lưu cấu hình', exact: true }).click();
  await expect(page.getByText(/1\/1 ô đã bật/)).toBeVisible();
  const access = page.getByRole('button', { name: 'Quyền thử mở lại cửa ô S01' });
  await access.click();
  await page.setViewportSize({ width: 360, height: 700 });
  const retry = page.getByRole('dialog', { name: 'Quyền thử mở lại cửa ô S01' });
  const retryBounds = await retry.boundingBox();
  expect(retryBounds).not.toBeNull();
  expect(retryBounds!.width).toBeLessThan(360);
  expect(Math.abs(retryBounds!.x + retryBounds!.width / 2 - 180)).toBeLessThan(2);
  expect(Math.abs(retryBounds!.y + retryBounds!.height / 2 - 350)).toBeLessThan(2);
  const enable = retry.getByRole('button', { name: 'Bật quyền thử mở lại' });
  await expect(enable).toBeDisabled();
  await page.getByLabel(/Đã kiểm tra đúng bộ điều khiển/).check();
  await enable.click();
  await expect(page.getByText(/Thử mở lại cửa · Đang bật/)).toBeVisible();
  await page.setViewportSize(viewport);
  await access.click();
  await page.getByRole('button', { name: 'Tắt quyền thử mở lại' }).click();
  await expect(page.getByText(/Thử mở lại cửa · Đang tắt/)).toBeVisible();
});
