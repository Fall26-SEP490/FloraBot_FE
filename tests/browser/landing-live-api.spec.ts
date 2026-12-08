import { test, expect } from '@playwright/test';
import { fixture } from './landing-test-data';

const fixtureState = 'http://127.0.0.1:9473/__test/state';
const tile = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j86QAAAAASUVORK5CYII=',
  'base64',
);

test.beforeEach(async ({ request, page }) => {
  await request.post(fixtureState, { data: { reset: true } });
  await page.route('https://*.tile.openstreetmap.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: tile }),
  );
});

for (const width of [390, 1440]) {
  test(`Landing shows current rental prices and catalog results from the API at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const pricing = page.locator('#goi-thue');
    await expect(pricing.locator('.pricing-amount')).toHaveCount(2);
    await expect(pricing).toContainText('770.000');
    await expect(pricing.getByRole('link', { name: /Đăng ký thuê kiosk/ })).toHaveAttribute(
      'href',
      '/thue-kiosk',
    );

    const catalog = page.locator('#mau-hoa');
    await expect(catalog).toContainText(fixture.catalog[0].name);
    await expect(catalog).toContainText('111.000');
    await expect(catalog).toContainText(fixture.catalog[0].shopName);
    await expect(catalog.getByRole('link', { name: 'Xem tất cả mẫu' })).toHaveAttribute(
      'href',
      '/dat-hoa',
    );
  });
}

for (const endpoint of ['packages', 'catalog'] as const) {
  for (const mode of ['empty', 'error']) {
    test(`${endpoint} ${mode} shows feedback and leaves the other landing section usable`, async ({
      page,
      request,
    }) => {
      await request.post(fixtureState, { data: { [endpoint]: mode } });
      await page.goto('/');
      const pricing = page.locator('#goi-thue');
      const catalog = page.locator('#mau-hoa');
      if (endpoint === 'packages') {
        await expect(pricing).toContainText(
          mode === 'empty' ? 'Chưa có bảng giá.' : 'Chưa tải được bảng giá thuê ô.',
        );
        await expect(pricing.locator('.pricing-amount')).toHaveCount(0);
        await expect(catalog).toContainText(fixture.catalog[0].name);
      } else {
        await expect(catalog).toContainText(
          mode === 'empty' ? 'Hiện chưa có mẫu hoa' : 'Chưa tải được mẫu hoa',
        );
        await expect(catalog.locator('.storefront-flower')).toHaveCount(0);
        await expect(pricing).toContainText('770.000');
      }
    });
  }
}

for (const mode of ['empty', 'error']) {
  test(`Kiosk directory ${mode} is visible without demo data`, async ({ page, request }) => {
    await request.post(fixtureState, { data: { locations: mode } });
    await page.goto('/tim-kiosk');
    if (mode === 'empty') {
      await expect(page.getByRole('heading', { name: 'Không tìm thấy kiosk nào' })).toBeVisible();
    } else {
      await expect(
        page.locator('.customer-error-state').getByRole('button', { name: 'Thử lại' }),
      ).toBeVisible();
    }
    await expect(page.locator('.customer-kiosk-item')).toHaveCount(0);
  });
}

test('Pending price and catalog API responses do not show placeholder prices or flowers', async ({
  page,
  request,
}) => {
  await request.post(fixtureState, { data: { packagesDelay: 1000, catalogDelay: 1000 } });
  await page.goto('/');
  await expect(page.locator('#goi-thue').getByRole('status')).toContainText('Đang tải bảng giá');
  await expect(page.locator('#goi-thue .pricing-amount')).toHaveCount(0);
  await expect(page.locator('#mau-hoa .storefront-flower')).toHaveCount(0);
  await expect(page.locator('#goi-thue .pricing-amount')).toHaveCount(2);
  await expect(page.locator('#mau-hoa')).toContainText(fixture.catalog[0].name);
});

test('Public navigation and catalog fallback are available without JavaScript', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const page = await context.newPage();
    await page.goto('/');
    await expect(
      page
        .getByRole('navigation', { name: 'Điều hướng chính' })
        .getByRole('link', { name: 'Vị trí tủ' }),
    ).toHaveAttribute('href', '/tim-kiosk');
    await expect(
      page.locator('#mau-hoa').getByRole('link', { name: 'mở danh sách hoa' }),
    ).toHaveAttribute('href', '/dat-hoa');
  } finally {
    await context.close();
  }
});

test('Map tile failure keeps kiosk addresses and directions available', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const tileUrl = 'https://tile.openstreetmap.org/**';
  await page.route(tileUrl, (route) => route.abort());
  const failedTile = page.waitForEvent('requestfailed', (request) =>
    request.url().startsWith('https://tile.openstreetmap.org/'),
  );
  await page.goto('/tim-kiosk');
  await failedTile;
  const list = page.getByRole('list', { name: 'Danh sách các kiosk FloraBot' });
  for (const kiosk of fixture.locations) {
    await expect(list).toContainText(kiosk.address);
    await expect(
      list.getByRole('link', { name: new RegExp(`Chỉ đường đến ${kiosk.name}`) }),
    ).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/dir\//);
  }
});

test('Kiosk directory recovers after an API failure', async ({ page, request }) => {
  await request.post(fixtureState, { data: { locations: 'error' } });
  await page.goto('/tim-kiosk');
  const retry = page.locator('.customer-error-state').getByRole('button', { name: 'Thử lại' });
  await expect(retry).toBeVisible();
  await request.post(fixtureState, { data: { locations: 'success' } });
  await retry.click();
  await expect(
    page.getByRole('list', { name: 'Danh sách các kiosk FloraBot' }).getByRole('listitem'),
  ).toHaveCount(fixture.locations.length);
});

test('Catalog preview recovers after a failed page in the API response', async ({ page }) => {
  await page.route(
    '**/api/shop/catalog?page=2&search=',
    (route) => route.fulfill({ status: 503, json: { detail: 'Thử tải lại' } }),
    { times: 1 },
  );
  await page.goto('/');
  const catalog = page.locator('#mau-hoa');
  await expect(catalog.getByRole('alert')).toContainText('Chưa tải được mẫu hoa');
  await catalog.getByRole('button', { name: 'Tải lại mẫu hoa trên trang chủ' }).click();
  await expect(catalog).toContainText(fixture.catalog[0].name);
});
