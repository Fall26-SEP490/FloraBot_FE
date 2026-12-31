import { chooseOption } from '../fixtures/select';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockPayos } from './payos.fixture';

test.describe('Rental type picker', () => {
  test.use({ hasTouch: true });

  test('shows capacity and availability separately and disables sold-out rental types', async ({
    page,
  }) => {
    await page.route('**/api/**', (route) => {
      switch (new URL(route.request().url()).pathname) {
        case '/api/auth/me':
          return route.fulfill({ json: { id: 'customer-1', name: 'Lan Vy', role: 'CUSTOMER' } });
        case '/api/kiosk-rentals':
          return route.fulfill({
            json: {
              types: [
                {
                  id: 'type2',
                  name: 'Tủ hai ô',
                  slots: 2,
                  fee: 10000,
                  enabled: true,
                  available: 1,
                },
                {
                  id: 'type4',
                  name: 'Tủ bốn ô',
                  slots: 4,
                  fee: 20000,
                  enabled: true,
                  available: 0,
                },
              ],
              configured: true,
              units: [],
              requests: [],
            },
          });
        case '/api/member/kiosk-applications/current':
          return route.fulfill({ status: 404, json: { detail: 'Không tìm thấy hồ sơ' } });
        default:
          return route.fulfill({ json: [] });
      }
    });

    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/thue-kiosk');
      const available = page.locator('.rental-offer').filter({ hasText: 'Tủ hai ô' });
      const soldOut = page.locator('.rental-offer').filter({ hasText: 'Tủ bốn ô' });
      await expect(available.locator('.rental-offer-details')).toContainText('Sức chứa 2 ô');
      await expect(available.locator('.rental-offer-price')).toContainText('Còn 1 tủ');
      await expect(soldOut.locator('.rental-offer-price')).toContainText('Hết tủ');
      await expect(soldOut.getByRole('radio')).toBeDisabled();
      const help = available.getByRole('button', { name: 'Giải thích cách chia ô' });
      if (width === 390) await help.tap();
      else await help.hover();
      const tip = available.getByRole('tooltip');
      await expect(tip).toContainText('1 ô bán tại chỗ');
      await expect(tip).toContainText('1 ô đặt trước');
      await expect(tip).toBeInViewport({ ratio: 1 });
      await expect(available.getByRole('radio')).not.toBeChecked();
      if (width === 390) await page.locator('#slot-demand-heading').tap();
      else await page.keyboard.press('Escape');
      await expect(tip).toBeHidden();
      await available.getByRole('radio').check();
      await expect(available.getByRole('radio')).toBeChecked();
    }
  });
});

test.describe('Annual Kiosk Onboarding Workflow Tests', () => {
  test('Customer application: request a type, wait for approval, verify payment and request a refund', async ({
    page,
  }) => {
    let currentApp: Record<string, unknown> | null = null;
    let approved = false;
    let paymentLinkAttempts = 0;
    let submittedPayload: Record<string, unknown> | null = null;
    const outsideAddress = '123 Nguyễn Văn Linh, Đà Nẵng';
    const legacyAddress = 'Thành phố Dĩ An, Bình Dương, Việt Nam';
    const offer = {
      id: 'kiosk-rental-1',
      name: 'Kiosk Nguyễn Huệ',
      code: 'K-HCM-01',
      address: '123 Nguyễn Huệ, TP.HCM',
      status: 'OFFLINE',
      totalSlots: 2,
      walkInSlots: 1,
      preorderSlots: 1,
      annualRentalPrice: 10000,
    };

    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;

      if (path === '/api/auth/me') {
        return route.fulfill({
          json: {
            id: 'cust-101',
            name: 'Lan Vy',
            role: 'CUSTOMER',
            sellerId: null,
            sellerStatus: null,
            packageExpiresAt: null,
          },
        });
      }

      if (path === '/api/kiosk-rentals' && route.request().method() === 'GET') {
        return route.fulfill({
          json: {
            types: [
              { id: 'type2', name: 'Tủ hai ô', slots: 2, fee: 10000, enabled: true, available: 1 },
            ],
            regional: true,
            areas: [{ id: 'hcm', name: 'TP.HCM', stock: { type2: 1 } }],
            configured: true,
            units: [],
            requests: submittedPayload
              ? [
                  {
                    ...submittedPayload,
                    id: 'r',
                    typeName: 'Tủ hai ô',
                    state: approved ? 'APPROVED' : 'WAITING',
                    applicationId: approved ? 'app-999' : null,
                    deadline: approved ? new Date(Date.now() + 86400000).toISOString() : null,
                  },
                ]
              : [],
          },
        });
      }

      if (path === '/api/member/kiosk-applications/current') {
        if (!currentApp || !approved) {
          return route.fulfill({ status: 404, json: { detail: 'Không tìm thấy hồ sơ' } });
        }
        return route.fulfill({ json: { items: [currentApp], hasMore: false } });
      }

      if (path === '/api/kiosk-rentals' && route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        submittedPayload = body;
        currentApp = {
          id: 'app-999',
          customerId: 'cust-101',
          packageName: 'Kiosk K-HCM-01',
          pricingMode: 'KIOSK_FIXED',
          assignedKioskId: offer.id,
          annualFee: 10000,
          walkInSlots: 1,
          preorderSlots: 1,
          totalSlots: 2,
          shopName: body.shop,
          phone: body.phone,
          contactEmail: body.email,
          installationAddress: offer.address,
          bankName: null,
          bankHolder: null,
          bankAccountSuffix: null,
          status: 'AWAITING_PAYMENT',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          paymentStatus: 'PENDING',
          canVoluntaryCancel: true,
        };
        return route.fulfill({ json: { id: 'r' } });
      }

      if (path.endsWith('/payment-link') && route.request().method() === 'POST') {
        paymentLinkAttempts++;
        if (paymentLinkAttempts === 1) {
          return route.fulfill({
            status: 503,
            json: { detail: 'Cổng thanh toán payOS đang bảo trì (503)' },
          });
        }
        return route.fulfill({
          json: {
            orderCode: 888123,
            amount: 10000,
            checkoutUrl: 'https://pay.payos.vn/web/demo888123',
            qrCode: '000201TEST-KIOSK-RENTAL-QR',
          },
        });
      }

      if (path.endsWith('/reconcile') && route.request().method() === 'POST') {
        if (currentApp) {
          currentApp = {
            ...currentApp,
            status: 'PAID_REVIEW',
            paymentStatus: 'PAID',
          };
        }
        return route.fulfill({ json: currentApp });
      }

      if (path.endsWith('/cancel') && route.request().method() === 'POST') {
        if (currentApp) {
          currentApp = {
            ...currentApp,
            status: currentApp.status === 'PAID_REVIEW' ? 'REFUND_PENDING' : 'CANCELLED',
            canVoluntaryCancel: false,
          };
        }
        return route.fulfill({ json: currentApp });
      }

      return route.fulfill({ json: [] });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/thue-kiosk');

    await expect(page.getByRole('heading', { name: 'Chọn loại tủ thuê' })).toBeVisible();

    // Accessibility check on catalog & form
    const a11yResult = await new AxeBuilder({ page })
      .include('.kiosk-onboarding-container')
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules(['color-contrast'])
      .analyze();
    expect(a11yResult.violations).toEqual([]);

    await page.getByLabel('Khu vực kho tủ').selectOption('hcm');
    await expect(page.getByLabel('Địa chỉ muốn lắp')).toBeDisabled();
    await page.getByRole('radio', { name: /Chọn loại tủ Tủ hai ô/ }).check();
    await expect(page.getByLabel('Địa chỉ muốn lắp')).toBeEnabled();
    await page.route(/rsapi\.goong\.io\/Place\/AutoComplete/, (route) =>
      route.fulfill({
        json: {
          status: 'OK',
          predictions: [
            { place_id: 'outside', description: outsideAddress },
            { place_id: 'inside', description: offer.address },
          ],
        },
      }),
    );
    await page.route(/rsapi\.goong\.io\/Place\/Detail/, (route) =>
      route.fulfill({
        json: {
          status: 'OK',
          result: {
            formatted_address:
              new URL(route.request().url()).searchParams.get('place_id') === 'outside'
                ? outsideAddress
                : legacyAddress,
            geometry: { location: { lat: 10.91, lng: 106.77 } },
          },
        },
      }),
    );
    await page.getByLabel('Địa chỉ muốn lắp').fill(outsideAddress);
    await page.getByRole('option', { name: outsideAddress }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'thuộc khu vực TP.HCM' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nộp hồ sơ thuê kiosk' })).toBeDisabled();
    await page.getByLabel('Địa chỉ muốn lắp').fill(offer.address);
    await page.getByRole('option', { name: offer.address }).click();
    await expect(page.getByText('Đã xác định vị trí kiosk.')).toBeVisible();
    await expect(page.getByLabel('Phân chia ô')).toHaveCount(0);

    // Verify manual Latitude & Longitude inputs are removed from UI
    await expect(page.getByLabel('Vĩ độ (Latitude)')).toHaveCount(0);
    await expect(page.getByLabel('Kinh độ (Longitude)')).toHaveCount(0);

    await page.getByLabel('Tên shop hoa').fill('Tiệm Hoa Xinh');
    await page.getByLabel('Số điện thoại kinh doanh').fill('0901234567');
    await page.getByLabel('Email liên hệ công việc').fill('contact@tiemhoaxinh.vn');
    await expect(page.getByLabel('Số tài khoản ngân hàng')).toHaveCount(0);

    // Check responsive layout has no horizontal overflow at 390px and 1280px
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.setViewportSize({ width: 1280, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await expect(page.getByLabel('Vĩ độ (Latitude)')).toHaveCount(0);
    await expect(page.getByLabel('Kinh độ (Longitude)')).toHaveCount(0);

    // Submit form successfully
    await page.getByRole('button', { name: 'Xem hợp đồng' }).click();
    await page.getByRole('button', { name: 'Đồng ý và xác nhận' }).click();
    await page.getByRole('button', { name: 'Nộp hồ sơ thuê kiosk' }).click();
    await expect
      .poll(() => submittedPayload)
      .toMatchObject({
        action: 'request',
        areaId: 'hcm',
        id: 'type2',
        address: legacyAddress,
        walk: 1,
      });
    await expect(page.getByRole('region', { name: 'Yêu cầu thuê đang chờ duyệt' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thanh toán phí thuê' })).toHaveCount(0);
    approved = true;
    await page.reload();
    expect(submittedPayload).not.toHaveProperty('latitude');

    // Verify Application Status Timeline rendered
    await expect(page.getByText('Hồ sơ thuê: Tiệm Hoa Xinh')).toBeVisible();
    await expect(page.getByText('Chờ thanh toán phí thuê')).toBeVisible();
    await expect(
      page.getByText('Hồ sơ đã được duyệt. Thanh toán trong thời gian giữ tủ.'),
    ).toBeVisible();

    // Test Payment link 503 handling:
    await page.getByRole('button', { name: 'Thanh toán phí thuê' }).click();
    const checkout = page.getByRole('dialog', { name: 'Thanh toán phí thuê kiosk' });
    await expect(checkout.getByRole('alert')).toContainText('Cổng thanh toán payOS đang bảo trì');

    await mockPayos(page);
    // Retry opens the checkout immediately after the payment-link response.
    await checkout.getByRole('button', { name: 'Tải lại mã QR' }).click();
    await expect(
      page
        .getByRole('dialog', { name: 'Thanh toán phí thuê kiosk' })
        .getByRole('img', { name: 'Mã QR thanh toán PayOS' }),
    ).toBeVisible();
    await expect(checkout.getByRole('link')).toHaveCount(0);

    // Test Server Reconciliation:
    await page
      .getByRole('dialog', { name: 'Thanh toán phí thuê kiosk' })
      .getByRole('button', { name: 'Kiểm tra trạng thái', exact: true })
      .click();
    await expect(page.getByText('Đã thanh toán - Chờ xác nhận liên hệ')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Đã nhận phí thuê' })).toBeVisible();

    // Test Pre-confirmation voluntary cancellation:
    await page.getByRole('button', { name: 'Hủy hồ sơ' }).click();
    await page.getByPlaceholder(/Ví dụ: Thay đổi kế hoạch/).fill('Thay đổi kế hoạch mở điểm');
    await page.getByRole('button', { name: 'Xác nhận hủy' }).click();

    // Moves to REFUND_PENDING
    await expect(page.getByRole('heading', { name: 'Đang xử lý hoàn tiền' })).toBeVisible();
  });

  test('Operations Manager: view queue, confirm contact, schedule tech with existing offline stock, review evidence and handover', async ({
    page,
  }) => {
    let appStatus = 'PAID_REVIEW';
    let assignedKiosk: string | null = null;
    const enrolledKiosks = [
      {
        id: 'kiosk-01',
        code: 'K-HCM-01',
        name: 'Kiosk Quận 1',
        slotCount: 2,
        status: 'OFFLINE',
      },
    ];

    const currentAppDetail = () => ({
      application: {
        id: 'app-500',
        customerId: 'cust-200',
        packageId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        packageName: 'Trial',
        annualFee: 10000,
        totalSlots: 2,
        shopName: 'Hoa Tươi Sài Gòn',
        phone: '0909888777',
        contactEmail: 'contact@hoatuoisaigon.vn',
        installationAddress: '45 Lê Duẩn, Bến Nghé, Quận 1',
        latitude: 10.7812,
        longitude: 106.6983,
        bankName: 'MB Bank',
        bankHolder: 'TRAN VAN B',
        bankAccountSuffix: '9988',
        status: appStatus,
        createdAt: '2026-10-15T08:00:00Z',
        updatedAt: '2026-10-15T08:00:00Z',
        reviewNote: appStatus !== 'PAID_REVIEW' ? 'Đã gọi điện xác nhận vị trí mặt bằng' : null,
        assignedTechnicianId: assignedKiosk ? 'tech-01' : null,
        assignedTechnicianName: assignedKiosk ? 'Nguyễn Kỹ Thuật' : null,
        assignedKioskCode: assignedKiosk,
        assignedKioskId: enrolledKiosks.find((kiosk) => kiosk.code === assignedKiosk)?.id ?? null,
        scheduledDate: '2026-10-18',
        timeWindow: '09:00 - 12:00',
        technicianReport:
          appStatus === 'AWAITING_HANDOVER' || appStatus === 'ACTIVE'
            ? 'Đã lắp đặt hoàn chỉnh, kết nối nguồn điện an toàn.'
            : null,
        canVoluntaryCancel: appStatus === 'PAID_REVIEW',
      },
      evidencePhotos: [
        {
          id: 'ev-1',
          url: '/api/operations/kiosk-applications/app-500/evidence/ev-1',
          reference: 'evidence:v1:photo-kiosk-front',
          createdAt: '2026-10-18T10:00:00Z',
        },
      ],
    });

    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;

      if (path === '/api/auth/me') {
        return route.fulfill({
          json: {
            id: 'manager-01',
            name: 'Phan Quản Lý',
            role: 'OPERATIONS_MANAGER',
            sellerId: null,
            sellerStatus: null,
            packageExpiresAt: null,
          },
        });
      }

      if (path === '/api/operations/kiosk-applications') {
        return route.fulfill({
          json: {
            items: [currentAppDetail().application],
            page: 1,
            hasMore: false,
          },
        });
      }

      if (path === '/api/operations/kiosk-applications/app-500') {
        return route.fulfill({ json: currentAppDetail() });
      }

      if (path === '/api/operations/technicians') {
        return route.fulfill({
          json: [
            {
              id: 'tech-01',
              fullName: 'Nguyễn Kỹ Thuật',
              email: 'tech@florabot.vn',
              phone: '0912345678',
              status: 'ACTIVE',
              role: 'TECHNICIAN',
              createdAt: '2026-10-01T00:00:00Z',
            },
          ],
        });
      }

      if (path === '/api/operations/kiosks/rental-inventory') return route.fulfill({ json: [] });
      if (path === '/api/operations/eligible-kiosks') {
        return route.fulfill({
          json: enrolledKiosks.filter((kiosk) => kiosk.code !== assignedKiosk),
        });
      }

      if (path === '/api/operations/kiosks/enroll' && route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        expect(body.applicationId).toBe('app-500');
        expect(body).not.toHaveProperty('slotCount');
        expect(body.mqttClientId).toBeNull();
        expect(body).not.toHaveProperty('walkInSlots');
        expect(body).not.toHaveProperty('preorderSlots');
        const newKiosk = {
          id: 'kiosk-02',
          code: body.code,
          name: body.name,
          slotCount: 2,
          status: 'OFFLINE',
          apiKey: 'kiosk-device-api-key-xyz',
        };
        enrolledKiosks.push(newKiosk);
        return route.fulfill({ status: 201, json: newKiosk });
      }

      if (path.endsWith('/confirm') && route.request().method() === 'POST') {
        appStatus = 'CONFIRMED';
        return route.fulfill({ json: currentAppDetail().application });
      }

      if (path.endsWith('/schedule') && route.request().method() === 'POST') {
        expect(route.request().postDataJSON()).toEqual({
          technicianId: 'tech-01',
          kioskId: 'kiosk-01',
          scheduledDate: '2026-10-18',
          timeWindow: '09:00',
        });
        appStatus = 'SCHEDULED';
        assignedKiosk = 'K-HCM-01';
        return route.fulfill({ json: currentAppDetail().application });
      }

      if (path.endsWith('/handover') && route.request().method() === 'POST') {
        appStatus = 'ACTIVE';
        return route.fulfill({ json: currentAppDetail().application });
      }

      if (path.includes('/evidence/ev-1')) {
        return route.fulfill({
          contentType: 'image/png',
          body: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            'base64',
          ),
        });
      }

      return route.fulfill({ json: [] });
    });

    await page.clock.setFixedTime(new Date('2026-10-17T02:00:00Z'));
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/operations/installations');

    await expect(page.getByText('Hoa Tươi Sài Gòn')).toBeVisible();
    // The deployed application DTO exposes totalSlots without a W/P breakdown.
    const applicationRow = page.getByRole('row').filter({ hasText: 'Hoa Tươi Sài Gòn' });
    await expect(applicationRow).toContainText('2 ô');
    await expect(applicationRow).not.toContainText('W +');
    await page.getByRole('row').filter({ hasText: 'Hoa Tươi Sài Gòn' }).getByRole('button').click();

    // Verify detail panel
    await expect(page.getByText('Chi tiết: Hoa Tươi Sài Gòn')).toBeVisible();
    await page.locator('.manager-registration > summary').click();
    await expect(
      page.locator('.manager-registration').getByText('Tài khoản nhận tiền', { exact: true }),
    ).toHaveCount(0);
    const packageSummary = page
      .locator('.detail-info-grid > div')
      .filter({ hasText: 'Nhu cầu thuê' });
    await expect(packageSummary).toContainText('Trial · 2 ô');
    await expect(packageSummary).toContainText('Tổng phí thuê');
    await expect(packageSummary).not.toContainText('ô vãng lai');
    await expect(packageSummary).not.toContainText('ô đặt trước');

    // Step 1: Confirm contact note
    await page
      .getByLabel('Ghi chú xác nhận liên hệ (bắt buộc):')
      .fill('Đã gọi điện xác nhận vị trí mặt bằng');
    await page.getByRole('button', { name: /Xác nhận liên hệ/ }).click();
    await expect(page.getByText('Đã xác nhận liên hệ cho shop Hoa Tươi Sài Gòn')).toBeVisible();

    // The menu renders options only while open. Choose through the visible controls.
    await chooseOption(page.getByLabel('Kỹ thuật viên phụ trách'), 'tech-01');
    await chooseOption(page.getByLabel('Tủ kiosk cấp phát'), 'kiosk-01');
    await expect(page.getByLabel('Tủ kiosk cấp phát')).toContainText(/K-HCM-01.*OFFLINE/);
    await expect(page.getByRole('combobox', { name: 'Ngày dự kiến lắp đặt' })).toContainText(
      '18/10/2026',
    );
    await page.getByRole('button', { name: /Lưu lịch & Phân công/ }).click();
    await expect(page.getByText('Đã phân công KTV và lên lịch')).toBeVisible();
    await expect(page.getByLabel('Lịch lắp đặt đã phân công')).toContainText('K-HCM-01');
    await expect(page.getByRole('button', { name: /Lưu lịch & Phân công/ })).toHaveCount(0);
    await expect(page.getByRole('combobox', { name: 'Tủ kiosk cấp phát' })).toHaveCount(0);

    // Advance to AWAITING_HANDOVER
    appStatus = 'AWAITING_HANDOVER';
    await page.goto('/operations/installations');
    await applicationRow.getByRole('button').click();

    // Step 3: Review Evidence & Handover
    await expect(page.getByText('Minh chứng #1')).toBeVisible();
    await expect(page.getByText('Đã lắp đặt hoàn chỉnh')).toBeVisible();
    await page.getByRole('button', { name: /Nghiệm thu Đạt & Bàn giao Kiosk/ }).click();
    await expect(page.getByText(/Đã nghiệm thu bàn giao và kích hoạt Chủ shop/)).toBeVisible();
  });

  test('Admin viewing operations installations has NO write buttons (strict role boundary)', async ({
    page,
  }) => {
    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/me') {
        return route.fulfill({
          json: {
            id: 'admin-01',
            name: 'Võ Admin',
            role: 'ADMIN',
            sellerId: null,
            sellerStatus: null,
            packageExpiresAt: null,
          },
        });
      }
      if (path === '/api/operations/kiosk-applications') {
        return route.fulfill({
          json: {
            items: [
              {
                id: 'app-1',
                shopName: 'Hoa Bách Hợp',
                packageName: 'Pro',
                annualFee: 15000,
                walkInSlots: 4,
                preorderSlots: 4,
                totalSlots: 8,
                phone: '0988776655',
                contactEmail: 'bachhop@flower.vn',
                installationAddress: '10 Hai Bà Trưng, Quận 1',
                latitude: 10.778,
                longitude: 106.701,
                bankName: 'VCB',
                bankHolder: 'LE THI C',
                bankAccountSuffix: '1122',
                status: 'PAID_REVIEW',
                createdAt: '2026-10-15T08:00:00Z',
                canVoluntaryCancel: true,
              },
            ],
            page: 1,
            hasMore: false,
          },
        });
      }
      if (path === '/api/operations/kiosk-applications/app-1') {
        return route.fulfill({
          json: {
            application: {
              id: 'app-1',
              shopName: 'Hoa Bách Hợp',
              packageName: 'Pro',
              annualFee: 15000,
              walkInSlots: 4,
              preorderSlots: 4,
              totalSlots: 8,
              phone: '0988776655',
              contactEmail: 'bachhop@flower.vn',
              installationAddress: '10 Hai Bà Trưng, Quận 1',
              latitude: 10.778,
              longitude: 106.701,
              bankName: 'VCB',
              bankHolder: 'LE THI C',
              bankAccountSuffix: '1122',
              status: 'PAID_REVIEW',
              createdAt: '2026-10-15T08:00:00Z',
              canVoluntaryCancel: true,
            },
            evidencePhotos: [],
          },
        });
      }
      return route.fulfill({ json: [] });
    });

    await page.goto('/operations/installations');

    // Admin sees monitor notice
    await expect(page.getByText('Chỉ xem · Manager phụ trách xử lý và bàn giao.')).toBeVisible();

    // Click details
    await page.getByRole('button', { name: 'Xem', exact: true }).click();

    // Verify operational write buttons are NOT present for Admin!
    await expect(page.getByRole('button', { name: /Xác nhận liên hệ/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Từ chối hồ sơ' })).toHaveCount(0);
  });

  test('Technician workspace: shows assigned jobs only, directions link, start visit, photo evidence upload, and report submission', async ({
    page,
  }) => {
    let jobStatus = 'SCHEDULED';
    const attachedPhotos: { id: string; reference: string }[] = [];

    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname;

      if (path === '/api/auth/me') {
        return route.fulfill({
          json: {
            id: 'tech-99',
            name: 'Lê Kỹ Thuật',
            role: 'TECHNICIAN',
            sellerId: null,
            sellerStatus: null,
            packageExpiresAt: null,
          },
        });
      }

      if (path === '/api/staff/kiosk-installations') {
        return route.fulfill({
          json: [
            {
              id: 'job-101',
              shopName: 'Tiệm Hoa Hồng Đỏ',
              phone: '0903334445',
              contactEmail: 'hongdo@gmail.com',
              installationAddress: '88 Nguyễn Trãi, Phường 3, Quận 5',
              latitude: 10.758,
              longitude: 106.678,
              kioskCode: 'K-Q5-01',
              scheduledDate: '2026-10-18',
              timeWindow: '09:00 - 12:00',
              status: jobStatus,
              reworkReason: null,
            },
          ],
        });
      }

      if (path === '/api/staff/kiosk-installations/job-101') {
        return route.fulfill({
          json: {
            id: 'job-101',
            shopName: 'Tiệm Hoa Hồng Đỏ',
            phone: '0903334445',
            contactEmail: 'hongdo@gmail.com',
            installationAddress: '88 Nguyễn Trãi, Phường 3, Quận 5',
            latitude: 10.758,
            longitude: 106.678,
            kioskCode: 'K-Q5-01',
            scheduledDate: '2026-10-18',
            timeWindow: '09:00 - 12:00',
            status: jobStatus,
            reworkReason: null,
          },
        });
      }

      if (path.endsWith('/start') && route.request().method() === 'POST') {
        jobStatus = 'INSTALLING';
        return route.fulfill({
          json: {
            id: 'job-101',
            shopName: 'Tiệm Hoa Hồng Đỏ',
            status: 'INSTALLING',
          },
        });
      }

      if (path.endsWith('/evidence/upload') && route.request().method() === 'POST') {
        return route.fulfill({
          json: {
            reference: 'evidence:v1:valid-actual-ticket-token-888',
          },
        });
      }

      if (path.endsWith('/evidence') && route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        attachedPhotos.push({ id: body.id, reference: body.reference });
        return route.fulfill({ json: { success: true } });
      }

      if (path.endsWith('/evidence') && route.request().method() === 'GET') {
        return route.fulfill({
          json: attachedPhotos.map((p) => ({
            id: p.id,
            reference: p.reference,
            createdAt: new Date().toISOString(),
          })),
        });
      }

      if (path.endsWith('/submit') && route.request().method() === 'POST') {
        jobStatus = 'AWAITING_HANDOVER';
        return route.fulfill({
          json: {
            id: 'job-101',
            shopName: 'Tiệm Hoa Hồng Đỏ',
            status: 'AWAITING_HANDOVER',
          },
        });
      }

      return route.fulfill({ json: [] });
    });

    await page.goto('/technician/installations');
    await page.locator('#technician-installations tbody tr').first().click();

    await expect(page.locator('.technician-task-detail-modal h2')).toContainText(
      'Tiệm Hoa Hồng Đỏ',
    );
    await expect(page.locator('.installation-facts')).toContainText('88 Nguyễn Trãi');

    // Verify Google Maps directions link
    const directionsLink = page.getByRole('link', { name: 'Chỉ đường Google Maps' });
    await expect(directionsLink).toBeVisible();
    await expect(directionsLink).toHaveAttribute('href', /google\.com\/maps\/dir/);

    // Start visit
    await page.getByRole('button', { name: 'Bắt đầu lắp đặt' }).click();
    await expect(page.getByText('Đã bắt đầu công việc tại điểm: Tiệm Hoa Hồng Đỏ')).toBeVisible();

    // Upload Photo Evidence (PNG simulation)
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'kiosk-photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from('fake-png-binary-data'),
    });

    await expect(
      page.getByText('Đã tải lên và đính kèm ảnh kiosk-photo.png thành công.'),
    ).toBeVisible();

    // Submit Report
    await page
      .getByLabel('Nội dung báo cáo chi tiết:')
      .fill('Đã kết nối nguồn điện ổn định, khóa tủ hoạt động bình thường.');
    await page.getByRole('button', { name: /Nộp báo cáo hoàn thành/ }).click();
    await expect(page.getByText(/Đã nộp báo cáo lắp đặt cho Tiệm Hoa Hồng Đỏ/)).toBeVisible();
  });

  test('Manager manual refund: the same Manager approves and confirms payout', async ({ page }) => {
    const adminId = 'admin-02';
    let refundApprovedBy: string | null = null;
    let refundStatus = 'REFUND_PENDING';
    let hasRefundDestination = false;

    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname;

      if (path === '/api/auth/me') {
        return route.fulfill({
          json: {
            id: adminId,
            name: 'Đặng Admin Chi Trả',
            role: 'OPERATIONS_MANAGER',
            sellerId: null,
            sellerStatus: null,
            packageExpiresAt: null,
          },
        });
      }

      if (path === '/api/operations/kiosk-applications/refunds') {
        return route.fulfill({
          json:
            refundStatus === 'REFUNDED'
              ? []
              : [
                  {
                    id: 'ref-100',
                    shopName: 'Hoa Sen Trắng',
                    amount: 15000,
                    hasRefundDestination,
                    bankName: hasRefundDestination ? 'Techcombank' : null,
                    bankHolder: hasRefundDestination ? 'HOANG THI D' : null,
                    bankAccountSuffix: hasRefundDestination ? '5566' : null,
                    refundReason: 'Khách hủy trước khi xác nhận',
                    status: refundStatus,
                    refundApprovedBy,
                    createdAt: '2026-10-15T08:00:00Z',
                  },
                ],
        });
      }

      if (path.endsWith('/refund/approve') && route.request().method() === 'POST') {
        refundApprovedBy = adminId;
        return route.fulfill({ json: { success: true } });
      }

      if (path.endsWith('/refund/bank-details') && route.request().method() === 'POST') {
        return route.fulfill({
          json: {
            bankName: 'Techcombank',
            holder: 'HOANG THI D',
            accountNumber: '1903001234567',
            contactPhone: '0901234567',
          },
        });
      }

      if (path.endsWith('/refund/evidence/upload') && route.request().method() === 'POST') {
        return route.fulfill({
          json: {
            reference: 'evidence:v1:admin-proof-ref-888',
          },
        });
      }

      if (path.endsWith('/refund/confirm') && route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        expect(body.reference).toBe('TCB-FT-991288');
        expect(body.evidenceReference).toBe('evidence:v1:admin-proof-ref-888');
        refundStatus = 'REFUNDED';
        return route.fulfill({ json: { success: true } });
      }

      return route.fulfill({ json: [] });
    });

    await page.goto('/operations/kiosk-refunds');

    await expect(page.getByText('Hoa Sen Trắng')).toBeVisible();
    await expect(page.getByText('15.000 đ')).toBeVisible();
    await expect(page.getByRole('table').getByText('Chờ bổ sung thông tin')).toBeVisible();
    await page.getByRole('button', { name: 'Xử lý' }).click();
    await expect(page.getByRole('button', { name: 'Phê duyệt hoàn tiền (Bước 1)' })).toHaveCount(0);

    // The shop submits its refund destination before an administrator can approve.
    hasRefundDestination = true;
    await page.reload();
    await expect(page.getByText('••••5566 (HOANG THI D)')).toBeVisible();
    await page.getByRole('button', { name: 'Xử lý' }).click();

    // Step 1: Approve
    await page.getByRole('button', { name: 'Phê duyệt hoàn tiền (Bước 1)' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Đã phê duyệt hoàn tiền (Bước 1)' }),
    ).toContainText('Bạn có thể chuyển khoản và xác nhận chi trả (Bước 2).');

    // Step 2: Reveal full recipient bank account
    await page.getByRole('button', { name: 'Xem số tài khoản đầy đủ để chuyển tiền' }).click();
    await expect(page.getByText('1903001234567')).toBeVisible();
    await expect(page.getByText('0901234567')).toBeVisible();

    // Upload proof receipt
    const proofInput = page.locator('#proof-file-input');
    await proofInput.setInputFiles({
      name: 'bank-receipt.png',
      mimeType: 'image/png',
      buffer: Buffer.from('fake-bank-transfer-receipt'),
    });
    await page.getByRole('button', { name: 'Tải chứng từ' }).click();
    await expect(page.getByText(/Đã có mã chứng từ/)).toBeVisible();

    const confirmTransfer = page.getByRole('button', { name: /Xác nhận đã chuyển khoản/ });
    await expect(confirmTransfer).toBeDisabled();
    await page.getByLabel('Mã giao dịch ngân hàng / Mã chuẩn chi *').fill('XY');
    await expect(confirmTransfer).toBeDisabled();
    await proofInput.setInputFiles({
      name: 'replacement.png',
      mimeType: 'image/png',
      buffer: Buffer.from('replacement'),
    });
    await expect(page.getByText(/Đã có mã chứng từ/)).toHaveCount(0);
    await page.getByLabel('Mã giao dịch ngân hàng / Mã chuẩn chi *').fill('TCB-FT-991288');
    await expect(confirmTransfer).toBeDisabled();
    await page.getByRole('button', { name: 'Tải chứng từ' }).click();
    await expect(confirmTransfer).toBeEnabled();

    // Confirm payout with transfer reference
    await page.getByLabel('Mã giao dịch ngân hàng / Mã chuẩn chi *').fill('TCB-FT-991288');
    await page.getByRole('button', { name: /Xác nhận đã chuyển khoản/ }).click();

    await expect(page.getByText(/Đã ghi nhận chuyển khoản hoàn tiền thành công/)).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Không có yêu cầu hoàn tiền nào đang chờ' }),
    ).toBeVisible();
    await expect(page.getByText('1903001234567')).toHaveCount(0);
  });
});
