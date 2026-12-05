import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const sellerId = '20000000-0000-0000-0000-000000000001';

const sampleSellerKiosks = [
  {
    id: 'kiosk-01',
    code: 'KS-01',
    name: 'Kiosk Landmark 81',
    address: '720A Điện Biên Phủ, P. 22, Bình Thạnh, TP.HCM',
    region: 'TP. Hồ Chí Minh',
    status: 'ONLINE',
    latitude: 10.795,
    longitude: 106.7218,
    locationComplete: true,
    canEditLocation: true,
  },
  {
    id: 'kiosk-02',
    code: 'KS-02',
    name: 'Kiosk FPT University',
    address: null,
    region: 'TP. Thủ Đức',
    status: 'ONLINE',
    latitude: null,
    longitude: null,
    locationComplete: false,
    canEditLocation: true,
  },
  {
    id: 'kiosk-03',
    code: 'KS-03',
    name: 'Kiosk Shared Central',
    address: '123 Lê Lợi, Quận 1, TP.HCM',
    region: 'TP. Hồ Chí Minh',
    status: 'MAINTENANCE',
    latitude: 10.7769,
    longitude: 106.7009,
    locationComplete: true,
    canEditLocation: false, // shared legacy / not wholly assigned
  },
];

// Deployed public contract: GET /api/kiosks returns an array and accepts no parameters.
const sampleCustomerLocations = [
  {
    id: 'kiosk-01',
    code: 'KS-01',
    name: 'Kiosk Landmark 81',
    address: '720A Điện Biên Phủ, P. 22, Bình Thạnh, TP.HCM',
    region: 'TP. Hồ Chí Minh',
    status: 'ONLINE',
    latitude: 10.795,
    longitude: 106.7218,
    locationComplete: true,
  },
  {
    id: 'kiosk-02',
    code: 'KS-02',
    name: 'Kiosk Maintenance Hub',
    address: '456 Hai Ba Trung, District 3',
    region: 'TP. Hồ Chí Minh',
    status: 'MAINTENANCE',
    latitude: 10.788,
    longitude: 106.692,
    locationComplete: true,
  },
  {
    id: 'kiosk-03',
    code: 'KS-03',
    name: 'Kiosk Shared Central',
    address: '123 Lê Lợi, Quận 1, TP.HCM',
    region: 'TP. Hồ Chí Minh',
    status: 'OFFLINE',
    latitude: 10.7769,
    longitude: 106.7009,
    locationComplete: true,
  },
  {
    id: 'kiosk-04',
    code: 'KS-XSS',
    name: 'Safe XSS Test <script>window.__xss_fired=true</script>',
    address: '999 XSS Ave <img src="x" onerror="window.__xss_fired=true">',
    region: 'TP. Hồ Chí Minh',
    status: 'ONLINE',
    latitude: 10.78,
    longitude: 106.7,
    locationComplete: true,
  },
];

test.beforeEach(async ({ page }) => {
  // Mock tiles so tests are fast and reliable offline
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: (
        globalThis as unknown as { Buffer: { from: (s: string, enc: string) => unknown } }
      ).Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        'base64',
      ),
    }),
  );

  // Common workspace mocks
  await page.route('**/api/**/wallet', (route) =>
    route.fulfill({
      json: {
        balance: null,
        entries: [],
        bankConfigured: false,
        minimumWithdrawal: 50000,
        withdrawals: [],
        hasMoreEntries: false,
        hasMoreWithdrawals: false,
      },
    }),
  );
  await page.route('**/api/**/slots', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/**/products', (route) => route.fulfill({ json: [] }));
});

test.describe('Seller Kiosks Management (/seller/kiosks)', () => {
  test('SELLER can access /seller/kiosks, see required banner, and view kiosks', async ({
    page,
  }) => {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          id: 'user-seller',
          name: 'Chủ shop Hoa Tươi',
          role: 'SELLER',
          sellerId,
          sellerStatus: 'ACTIVE',
        },
      }),
    );

    await page.route(`**/api/sellers/${sellerId}/kiosks`, (route) =>
      route.fulfill({ json: sampleSellerKiosks }),
    );

    await page.goto('/seller/kiosks');

    // Page heading in workspace
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vị trí kiosk');

    // Missing-location required-action banner
    const banner = page.locator('.kiosk-required-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Yêu cầu cập nhật vị trí kiosk');
    await expect(banner).toContainText('1'); // 1 kiosk incomplete

    // Check kiosk cards rendered
    await expect(page.getByRole('heading', { name: 'Kiosk Landmark 81' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kiosk FPT University' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kiosk Shared Central' })).toBeVisible();

    // Check MAINTENANCE status is labeled 'Bảo trì', NOT 'Hoạt động'
    const maintenanceCard = page.locator('.kiosk-card').filter({ hasText: 'Kiosk Shared Central' });
    await expect(maintenanceCard.locator('.kiosk-status-badge')).toHaveText('Bảo trì');

    // All kiosks have a map even when the location editor is closed.
    await expect(page.locator('.kiosk-card .kiosk-picker-map')).toHaveCount(3);
    await expect(maintenanceCard.locator('.kiosk-permission-notice')).toContainText(
      'Tủ kiosk này dùng chung hoặc chưa được gán toàn quyền cho shop',
    );
    await expect(
      maintenanceCard.getByRole('region', { name: 'Bản đồ vị trí của Kiosk Shared Central' }),
    ).toBeVisible();
    await expect(maintenanceCard.locator('input[name="address"]')).toHaveCount(0);
    await expect(page.locator('.kiosks-list')).not.toContainText(/Vĩ độ|Kinh độ/i);
  });

  test('SELLER_STAFF is restricted from writing/updating kiosk locations', async ({ page }) => {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          id: 'user-staff',
          name: 'Nhân viên giao nhận',
          role: 'SELLER_STAFF',
          sellerId,
          sellerStatus: 'ACTIVE',
        },
      }),
    );

    await page.goto('/seller/kiosks');

    // Role guard in Workspace redirects non-SELLER to their assigned workspace (/staff)
    await expect(page).toHaveURL('/staff');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Công việc tại tủ');
    // Staff navigation does not expose /seller/kiosks
    await expect(page.getByRole('link', { name: 'Vị trí kiosk' })).toBeHidden();
  });

  test('Requires address and selected map pin before saving', async ({ page }) => {
    let savedPayload: unknown = null;
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          id: 'user-seller',
          name: 'Chủ shop',
          role: 'SELLER',
          sellerId,
          sellerStatus: 'ACTIVE',
        },
      }),
    );

    await page.route(
      `**/api/sellers/${sellerId}/kiosks`,
      (route) => route.fulfill({ json: [sampleSellerKiosks[1]] }), // incomplete kiosk
    );

    await page.route(`**/api/sellers/${sellerId}/kiosks/kiosk-02/location`, (route) => {
      savedPayload = route.request().postDataJSON();
      return route.fulfill({
        json: {
          ...sampleSellerKiosks[1],
          latitude: 10.8414,
          longitude: 106.8098,
          locationComplete: true,
        },
      });
    });

    await page.goto('/seller/kiosks');

    const card = page.locator('.kiosk-card').filter({ hasText: 'Kiosk FPT University' });
    const addressInput = card.locator('input[name="address"]');
    const submitBtn = card.locator('button[type="submit"]');

    // 1. Submit with empty address
    await submitBtn.click();
    await expect(card.locator('.kiosk-feedback-error')).toContainText(
      'Vui lòng nhập địa chỉ cụ thể của kiosk.',
    );

    // Address text alone must not reuse stale coordinates.
    await addressInput.fill('Khu Công Nghệ Cao, TP. Thủ Đức');
    await submitBtn.click();
    await expect(card.locator('.kiosk-feedback-error')).toContainText(
      'Chọn địa chỉ gợi ý hoặc ghim vị trí trên bản đồ trước khi lưu.',
    );

    await card
      .locator('.kiosk-picker-map.maplibregl-map, .kiosk-picker-map.leaflet-container')
      .waitFor();
    await card.locator('.kiosk-picker-map').click({ position: { x: 35, y: 35 } });
    await expect(card.locator('.kiosk-location-selection')).toContainText('Đã chọn vị trí ghim');
    await submitBtn.click();
    await expect(card.locator('.kiosk-feedback-success')).toContainText('thành công');
    expect(savedPayload).toMatchObject({ address: 'Khu Công Nghệ Cao, TP. Thủ Đức' });
    expect((savedPayload as { latitude: number }).latitude).toBeGreaterThan(-90);
    expect((savedPayload as { longitude: number }).longitude).toBeGreaterThan(-180);
  });

  test('Selects an address suggestion and saves its coordinates with a map preview', async ({
    page,
  }) => {
    let putPayload: unknown = null;

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          id: 'user-seller',
          name: 'Chủ shop',
          role: 'SELLER',
          sellerId,
          sellerStatus: 'ACTIVE',
        },
      }),
    );

    await page.route(`**/api/sellers/${sellerId}/kiosks`, (route) =>
      route.fulfill({ json: [sampleSellerKiosks[1]] }),
    );

    await page.route(/rsapi\.goong\.io\/Place\/AutoComplete/, (route) =>
      route.fulfill({
        json: {
          status: 'OK',
          predictions: [{ place_id: 'fpt-place', description: 'Khu Công Nghệ Cao, TP. Thủ Đức' }],
        },
      }),
    );
    await page.route(/rsapi\.goong\.io\/Place\/Detail/, (route) =>
      route.fulfill({
        json: {
          status: 'OK',
          result: {
            place_id: 'fpt-place',
            name: 'Khu Công Nghệ Cao',
            formatted_address: 'Khu Công Nghệ Cao, TP. Thủ Đức',
            geometry: { location: { lat: 10.8414, lng: 106.8098 } },
          },
        },
      }),
    );

    await page.route(`**/api/sellers/${sellerId}/kiosks/kiosk-02/location`, (route) => {
      putPayload = route.request().postDataJSON();
      return route.fulfill({
        json: {
          ...sampleSellerKiosks[1],
          address: 'Khu Công Nghệ Cao, TP. Thủ Đức',
          latitude: 10.8414,
          longitude: 106.8098,
          locationComplete: true,
        },
      });
    });

    await page.goto('/seller/kiosks');

    const card = page.locator('.kiosk-card').filter({ hasText: 'Kiosk FPT University' });
    await card.locator('input[name="address"]').fill('Khu Công Nghệ Cao');
    const hasGoongSuggestions = (await card.locator('.kiosk-address-hint').count()) === 0;
    if (hasGoongSuggestions) {
      await card.getByRole('option', { name: 'Khu Công Nghệ Cao, TP. Thủ Đức' }).click();
      await expect(card.locator('input[name="address"]')).toHaveValue(
        'Khu Công Nghệ Cao, TP. Thủ Đức',
      );
    } else {
      await card.locator('input[name="address"]').fill('Khu Công Nghệ Cao, TP. Thủ Đức');
      await card
        .locator('.kiosk-picker-map.maplibregl-map, .kiosk-picker-map.leaflet-container')
        .waitFor();
      await card.locator('.kiosk-picker-map').click({ position: { x: 35, y: 35 } });
    }

    // Google Maps preview link check: no key, destination coords only, target="_blank", rel="noopener noreferrer"
    const previewLink = card.locator('.kiosk-external-link');
    await expect(previewLink).toBeVisible();
    const href = await previewLink.getAttribute('href');
    expect(href).toContain('google.com/maps/search/?api=1&query=');
    if (hasGoongSuggestions) expect(href).toContain('10.8414%2C106.8098');
    expect(href).not.toContain('key=');
    await expect(previewLink).toHaveAttribute('target', '_blank');
    await expect(previewLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Submit
    await card.locator('button[type="submit"]').click();

    await expect(card.locator('.kiosk-feedback-success')).toContainText(
      'Đã lưu vị trí cho kiosk Kiosk FPT University thành công.',
    );

    expect(putPayload).toMatchObject({ address: 'Khu Công Nghệ Cao, TP. Thủ Đức' });
    if (hasGoongSuggestions) {
      expect(putPayload).toMatchObject({ latitude: 10.8414, longitude: 106.8098 });
    }
  });

  test('Handles empty and error states in Seller Kiosks', async ({ page }) => {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          id: 'user-seller',
          name: 'Chủ shop',
          role: 'SELLER',
          sellerId,
          sellerStatus: 'ACTIVE',
        },
      }),
    );

    // Empty list
    await page.route(`**/api/sellers/${sellerId}/kiosks`, (route) => route.fulfill({ json: [] }));

    await page.goto('/seller/kiosks');
    await expect(page.locator('.kiosk-empty-state')).toContainText(
      'Chưa có kiosk nào được phân bổ',
    );

    // Error state with retry
    await page.route(`**/api/sellers/${sellerId}/kiosks`, (route) =>
      route.fulfill({ status: 500, json: { message: 'Máy chủ gặp lỗi' } }),
    );

    await page.locator('.kiosk-reload-btn').click();
    await expect(page.locator('.kiosk-error-state')).toContainText('Máy chủ gặp lỗi');
  });

  test('Kiosk picker map uses Goong when configured or OSM with safe tile referrer policy', async ({
    page,
  }) => {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          id: 'user-seller',
          name: 'Chủ shop',
          role: 'SELLER',
          sellerId,
          sellerStatus: 'ACTIVE',
        },
      }),
    );

    await page.route(`**/api/sellers/${sellerId}/kiosks`, (route) =>
      route.fulfill({ json: sampleSellerKiosks }),
    );

    await page.goto('/seller/kiosks');
    const card = page.locator('.kiosk-card').filter({ hasText: 'Kiosk Landmark 81' });
    await card.getByText('Chỉnh địa chỉ và ghim bản đồ', { exact: true }).click();

    await card
      .locator('.kiosk-picker-map.maplibregl-map, .kiosk-picker-map.leaflet-container')
      .waitFor();
    const goongMap = card.locator('.kiosk-picker-map.maplibregl-map');
    if (await goongMap.count()) {
      await expect(card.locator('.kiosk-map-attribution')).toContainText('Goong Maps');
      await expect(goongMap.locator('canvas.maplibregl-canvas')).toBeVisible();
    } else {
      const tile = card.locator('.kiosk-picker-map img.leaflet-tile').first();
      await expect(tile).toBeVisible();
      await expect(tile).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    }

    const originalHref = await card.locator('.kiosk-external-link').getAttribute('href');
    await card.locator('.kiosk-picker-map').click({ position: { x: 35, y: 35 } });
    await expect(card.locator('.kiosk-location-selection')).toContainText('Đã chọn vị trí ghim');
    await expect
      .poll(() => card.locator('.kiosk-external-link').getAttribute('href'))
      .not.toBe(originalHref);
    await card.locator('input[name="address"]').fill('Địa chỉ mới');
    await expect(card.locator('.kiosk-external-link')).toHaveCount(0);
    await card.locator('button[type="submit"]').click();
    await expect(card.locator('.kiosk-feedback-error')).toContainText('Chọn địa chỉ gợi ý');
  });

  test('Kiosk picker map shows fallback warning on tileerror and protects manual inputs', async ({
    page,
  }) => {
    // Simulate OSM 403 / tile loading error
    await page.route('https://tile.openstreetmap.org/**', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'text/plain',
        body: '403 Forbidden: OSM policy',
      }),
    );
    await page.route('https://tiles.goong.io/**', (route) =>
      route.fulfill({ status: 403, contentType: 'text/plain', body: '403 Forbidden' }),
    );

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          id: 'user-seller',
          name: 'Chủ shop',
          role: 'SELLER',
          sellerId,
          sellerStatus: 'ACTIVE',
        },
      }),
    );

    await page.route(`**/api/sellers/${sellerId}/kiosks`, (route) =>
      route.fulfill({ json: sampleSellerKiosks }),
    );

    await page.goto('/seller/kiosks');

    const card = page.locator('.kiosk-card').filter({ hasText: 'Kiosk Landmark 81' });
    await card.getByText('Chỉnh địa chỉ và ghim bản đồ', { exact: true }).click();
    const tileWarning = card.locator('.kiosk-map-tile-warning');
    await expect(tileWarning).toBeVisible();
    await expect(tileWarning).toContainText('Bản đồ chưa tải được đầy đủ hình ảnh.');

    // Address search and saving remain available even when map tiles fail.
    await expect(card.locator('input[name="address"]')).toBeEnabled();
    await expect(card.locator('button[type="submit"]')).toBeEnabled();
  });
});

test.describe('Public Customer Kiosk Locator (/tim-kiosk)', () => {
  for (const width of [390, 1440]) {
    test(`Simple pins match card statuses and select the list without opening a map detail card at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 950 });
      await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401, json: {} }));
      await page.route('**/api/kiosks', (route) =>
        route.fulfill({ json: sampleCustomerLocations }),
      );
      await page.goto('/tim-kiosk');
      const item = page.locator('#kiosk-item-kiosk-01');
      await item.locator('.customer-btn-focus').click();
      const selectedPin = page.locator('.customer-map-kiosk-marker.is-selected');
      await expect(selectedPin).toHaveCount(1);
      await expect(selectedPin).toHaveAttribute('aria-pressed', 'true');
      await expect(selectedPin.locator('svg circle')).toBeVisible();
      await expect(
        page.locator('.customer-map-floating-card, .maplibregl-popup, .leaflet-popup'),
      ).toHaveCount(0);
      for (const [index, state] of ['active', 'maintenance', 'offline'].entries()) {
        const badge = page.locator(
          `#kiosk-item-${sampleCustomerLocations[index].id} .customer-status-badge`,
        );
        await expect(badge).toHaveText(['Đang hoạt động', 'Bảo trì', 'Ngoại tuyến'][index]);
        const dot = page.locator(`.dot-${state}`);
        await expect(dot).toBeVisible();
        const legendColor = await dot.evaluate((el) => getComputedStyle(el).backgroundColor);
        await expect(page.locator(`.marker-${state} .customer-map-kiosk-pin`).first()).toHaveCSS(
          'color',
          legendColor,
        );
      }
      await expect(item).toHaveCSS('box-shadow', 'none');
      await page.screenshot({
        path: test.info().outputPath(`locator-${width}.png`),
        fullPage: false,
      });
      const offlinePin = page.locator('.customer-map-kiosk-marker.marker-offline');
      await offlinePin.focus();
      await page.keyboard.press('Enter');
      await expect(offlinePin).toHaveAttribute('aria-pressed', 'true');
      const offlineCard = page.locator('#kiosk-item-kiosk-03');
      await expect(offlineCard).toHaveClass(/is-selected/);
      await expect(offlineCard).toBeVisible();
      await expect(page.locator('.customer-map-floating-card')).toHaveCount(0);
      await page.locator('.customer-quick-search-input').fill('Maintenance');
      await expect(page.locator('.customer-results-count')).toHaveText('1');
    });
  }

  test('Customer page displays array response, handles status labels (MAINTENANCE=Bảo trì) and XSS prevention', async ({
    page,
  }) => {
    let callCount = 0;
    await page.route('**/api/kiosks', (route) => {
      callCount++;
      if (callCount === 1) {
        return route.fulfill({ status: 500, json: { message: 'Lỗi tải danh sách' } });
      }
      // Return ARRAY per backend contract
      return route.fulfill({ json: sampleCustomerLocations });
    });

    await page.goto('/tim-kiosk');

    // Heading
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tìm kiosk nhận hoa FloraBot');

    // 1. Error state first
    await expect(page.locator('.customer-error-state')).toContainText('Lỗi tải danh sách');

    // Click retry
    await page.locator('.customer-error-state button').click();

    // 2. Success state with array items
    await expect(page.getByRole('heading', { name: 'Kiosk Landmark 81' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kiosk Shared Central' })).toBeVisible();

    // Status verification:
    // ONLINE = Đang hoạt động
    await expect(
      page.locator('.customer-kiosk-item').filter({ hasText: 'Kiosk Landmark 81' }),
    ).toContainText('Đang hoạt động');

    // MAINTENANCE = Bảo trì (NOT Hoạt động)
    const maintItem = page
      .locator('.customer-kiosk-item')
      .filter({ hasText: 'Kiosk Maintenance Hub' });
    await expect(maintItem.locator('.customer-status-badge')).toHaveText('Bảo trì');
    // OFFLINE = Ngoại tuyến
    const offlineItem = page
      .locator('.customer-kiosk-item')
      .filter({ hasText: 'Kiosk Shared Central' });
    await expect(offlineItem.locator('.customer-status-badge')).toHaveText('Ngoại tuyến');

    // Directions anchor has google.com/maps/dir with api=1 destination coords only, noopener
    const dirLink = page
      .locator('.customer-kiosk-item')
      .filter({ hasText: 'Kiosk Landmark 81' })
      .locator('.customer-btn-directions');
    const href = await dirLink.getAttribute('href');
    expect(href).toContain('https://www.google.com/maps/dir/?api=1&destination=');
    expect(href).not.toContain('key=');
    await expect(dirLink).toHaveAttribute('target', '_blank');
    await expect(dirLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Link to flower shop without claiming unsupported filters
    const shopLink = page
      .locator('.customer-kiosk-item')
      .filter({ hasText: 'Kiosk Landmark 81' })
      .locator('.customer-btn-shop');
    await expect(shopLink).toHaveAttribute('href', '/dat-hoa');

    // 3. Stored XSS Prevention Regression Check:
    // The XSS kiosk address or name must not execute scripts
    const xssFired = await page.evaluate(
      () => (window as unknown as { __xss_fired?: boolean }).__xss_fired,
    );
    expect(xssFired).toBeUndefined();

    // Click "Xem trên bản đồ" to trigger map popup creation
    const xssItem = page.locator('.customer-kiosk-item').filter({ hasText: 'Safe XSS Test' });
    const mapMarkers = page.locator(
      '.customer-kiosk-map .maplibregl-marker, .customer-kiosk-map .leaflet-interactive',
    );
    await expect(mapMarkers).toHaveCount(sampleCustomerLocations.length);
    await xssItem.locator('.customer-btn-focus').click();
    await expect(xssItem.locator('img, script')).toHaveCount(0);
    await expect(
      page.locator('.customer-map-floating-card, .maplibregl-popup, .leaflet-popup'),
    ).toHaveCount(0);

    // Selecting a pin never inserts HTML from kiosk data.
    const xssFiredAfterPopup = await page.evaluate(
      () => (window as unknown as { __xss_fired?: boolean }).__xss_fired,
    );
    expect(xssFiredAfterPopup).toBeUndefined();
  });

  test('Unified search filters kiosk list client-side and supports clearing query', async ({
    page,
  }) => {
    await page.route('**/api/kiosks', (route) => route.fulfill({ json: sampleCustomerLocations }));

    await page.goto('/tim-kiosk');

    const searchInput = page.locator('.customer-quick-search-input');
    await expect(searchInput).toBeVisible();

    // Filter by keyword "Landmark"
    await searchInput.fill('Landmark');
    await expect(page.locator('.customer-kiosk-item')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Kiosk Landmark 81' })).toBeVisible();

    // Clear search using clear button
    await page.locator('.customer-search-clear-btn').click();
    await expect(searchInput).toHaveValue('');
    await expect(page.locator('.customer-kiosk-item')).toHaveCount(sampleCustomerLocations.length);

    // Search for non-existent keyword -> shows empty state inside unified card
    await searchInput.fill('DiaDiemKhongTonTai123');
    await expect(page.locator('.customer-empty-state')).toContainText('Không có kiosk phù hợp');

    // Click "Xóa bộ lọc tìm kiếm"
    await page.locator('.customer-empty-state button').click();
    await expect(page.locator('.customer-kiosk-item')).toHaveCount(sampleCustomerLocations.length);
  });

  test('Geolocation button displays the browser position without changing the public kiosk request', async ({
    page,
    context,
  }) => {
    let requestCount = 0;
    await page.route('**/api/kiosks', (route) => {
      requestCount++;
      return route.fulfill({ json: sampleCustomerLocations });
    });

    await page.goto('/tim-kiosk');

    await expect.poll(() => requestCount).toBe(1);

    // Grant geolocation and click locate button
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 10.78, longitude: 106.7 });
    await page.locator('.customer-btn-geolocate').click();

    const activeLocation = page.locator('.customer-geo-active-bar');
    await expect(activeLocation).toContainText('Đang dùng vị trí của bạn');
    await expect(activeLocation).not.toContainText(/10\.780|106\.700/);
    await expect.poll(() => requestCount).toBe(1);

    // Clear origin
    await page.locator('.customer-btn-clear').click();
    await expect(activeLocation).toBeHidden();
  });

  test('Geolocation denied handles gracefully without requesting on mount', async ({
    page,
    context,
  }) => {
    await context.clearPermissions();

    await page.route('**/api/kiosks', (route) => route.fulfill({ json: sampleCustomerLocations }));

    await page.goto('/tim-kiosk');

    // On mount, no message shown
    await expect(page.locator('.customer-geo-notice')).toBeHidden();

    // Click locate icon
    await page.locator('.customer-btn-geolocate').click();

    // Denial message is shown gracefully
    await expect(page.locator('.customer-geo-message')).toContainText(
      'Quyền truy cập vị trí đã bị từ chối',
    );
  });

  test('Public directory prioritizes active kiosks across regions and hides incomplete locations', async ({
    page,
  }) => {
    const [active, maintenance, offline] = sampleCustomerLocations;
    const northernKiosk = {
      ...active,
      id: 'kiosk-hanoi',
      code: 'HN-01',
      name: 'Kiosk Hà Nội',
      address: 'Hồ Hoàn Kiếm, Hà Nội',
      region: 'Hà Nội',
      latitude: 21.0287,
      longitude: 105.8524,
    };
    const incomplete = {
      ...active,
      id: 'kiosk-incomplete',
      code: 'KS-MISSING',
      name: 'Kiosk thiếu tọa độ',
      latitude: null,
      longitude: null,
      locationComplete: false,
    };
    await page.route('**/api/kiosks', (route) =>
      route.fulfill({ json: [offline, incomplete, maintenance, northernKiosk, active] }),
    );

    await page.goto('/tim-kiosk');

    const list = page.getByRole('list', { name: 'Danh sách các kiosk FloraBot', exact: true });
    await expect(list.getByRole('heading', { level: 3 })).toHaveText([
      northernKiosk.name,
      active.name,
      maintenance.name,
      offline.name,
    ]);
    await expect(page.locator('.customer-map-kiosk-marker')).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'Bộ lọc', exact: true })).toHaveCount(0);
  });

  test('Responsive design and accessibility at mobile (390px) and tablet (1024px)', async ({
    page,
  }) => {
    await page.route('**/api/kiosks', (route) => route.fulfill({ json: sampleCustomerLocations }));

    for (const width of [390, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/tim-kiosk');

      // Check no horizontal overflow
      await expect(page.locator('body')).toHaveJSProperty('scrollWidth', width);

      // Verify touch targets are at least 44px
      if (width === 390) {
        await page.locator('.customer-tab-btn').filter({ hasText: 'Bản đồ' }).click();
      }
      const geolocateBtn = page.locator('.customer-btn-geolocate');
      const geoBox = await geolocateBtn.boundingBox();
      expect(geoBox).not.toBeNull();
      expect(geoBox!.height).toBeGreaterThanOrEqual(44);

      if (width === 390) {
        await page.locator('.customer-tab-btn').filter({ hasText: 'Danh sách' }).click();
      }

      const reloadBtn = page.locator('.customer-reload-btn');
      const box = await reloadBtn.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);

      const searchInput = page.locator('.customer-quick-search-input');
      const inputBbox = await searchInput.boundingBox();
      expect(inputBbox).not.toBeNull();
      expect(inputBbox!.height).toBeGreaterThanOrEqual(44);

      // Run Axe accessibility scan
      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(axe.violations).toEqual([]);
    }
  });

  test('Customer kiosk map renders securely and initializes interactive map display', async ({
    page,
  }) => {
    await page.route('**/api/kiosks', (route) => route.fulfill({ json: sampleCustomerLocations }));

    await page.goto('/tim-kiosk');

    // Either MapLibre GL canvas (Goong Maps) or Leaflet tiles (fallback with strict referrer policy)
    const mapCanvas = page.locator('.customer-kiosk-map canvas.maplibregl-canvas');
    const tile = page.locator('.customer-kiosk-map img.leaflet-tile').first();

    await expect(mapCanvas.or(tile)).toBeVisible();
    if (await tile.isVisible()) {
      await expect(tile).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    }
  });

  test('Customer kiosk map shows tile error warning on failure and protects manual kiosk list and directions', async ({
    page,
  }) => {
    // Simulate map tile network failure for Goong or OSM
    await page.route('**/*goong*/**', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'text/plain',
        body: '403 Forbidden: tile error',
      }),
    );
    await page.route('https://tile.openstreetmap.org/**', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'text/plain',
        body: '403 Forbidden: OSM policy',
      }),
    );

    await page.route('**/api/kiosks', (route) => route.fulfill({ json: sampleCustomerLocations }));

    await page.goto('/tim-kiosk');

    const warning = page.locator('.customer-kiosk-map-container .kiosk-map-tile-warning');
    await expect(warning).toBeVisible();
    await expect(warning).toContainText(
      'Bản đồ chưa tải được đầy đủ hình ảnh. Bạn vẫn có thể xem danh sách địa chỉ và bấm chỉ đường bên dưới.',
    );

    // Kiosk cards and directions button remain accessible as manual fallback
    await expect(page.locator('.customer-kiosk-item')).toHaveCount(sampleCustomerLocations.length);
    const dirLink = page
      .locator('.customer-kiosk-item')
      .filter({ hasText: 'Kiosk Landmark 81' })
      .locator('.customer-btn-directions');
    await expect(dirLink).toBeVisible();
    await expect(dirLink).toHaveAttribute('href', /google\.com\/maps\/dir/);
  });
});
