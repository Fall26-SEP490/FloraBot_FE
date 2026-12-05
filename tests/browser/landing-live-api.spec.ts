import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { fixture } from './landing-test-data';
const mockOrigin = `http://127.0.0.1:${process.env.LANDING_FIXTURE_PORT || '9473'}`;
const tile = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
test.beforeEach(async ({ request, page }) => {
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00+07:00'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(
    await request.post(`${mockOrigin}/__test/state`, { data: { reset: true } }),
  ).toBeOK();
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: tile }),
  );
});
for (const width of [390, 1440])
  test(`API slot prices, catalog pagination and SEO at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'geolocation', {
        value: {
          getCurrentPosition: () => {
            throw new Error('Location permission must not be requested');
          },
        },
      });
    });
    await page.goto('/');
    const pricing = page.locator('#goi-thue');
    await expect(pricing).toContainText('770.000');
    await expect(pricing).toContainText('1.999.000');
    await expect(pricing.getByRole('link', { name: /Đăng ký thuê kiosk/ })).toHaveAttribute(
      'href',
      '/thue-kiosk',
    );
    await expect(page.getByRole('link', { name: 'Tìm kiosk nhận hoa' })).toHaveAttribute(
      'href',
      '/tim-kiosk',
    );
    const preview = page.locator('#mau-hoa');
    await expect(preview.locator('.storefront-flower')).toHaveCount(fixture.catalog.length);
    await expect(preview).toContainText('111.000');
    await expect(preview).toContainText('Shop API');
    await expect(
      preview.getByRole('link', { name: 'Xem tất cả mẫu', exact: true }),
    ).toHaveAttribute('href', '/dat-hoa');
    await expect(page).toHaveTitle(/FloraBot.*Đặt hoa/);
    const structuredData = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(structuredData.join('\n')).not.toMatch(/"(?:Product|Offer)"/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    await page
      .locator('#goi-thue')
      .screenshot({ path: `artifacts/landing-api-prices-${width}.png` });
  });

for (const endpoint of ['packages', 'locations', 'catalog'])
  for (const mode of ['empty', 'error'])
    test(`${endpoint} ${mode} is isolated and never replaced with demo data`, async ({
      page,
      request,
    }) => {
      await expect(
        await request.post(`${mockOrigin}/__test/state`, { data: { [endpoint]: mode } }),
      ).toBeOK();
      await page.goto('/');
      await expect(
        page.getByRole('heading', { name: 'Một bó hoa, nhiều yêu thương.' }),
      ).toBeVisible();
      if (endpoint === 'packages') {
        await expect(page.locator('#goi-thue')).toContainText(
          mode === 'empty' ? 'Chưa có bảng giá' : 'Chưa tải được bảng giá thuê ô',
        );
        await expect(
          page.locator('#goi-thue').getByRole('link', { name: /Đăng ký thuê kiosk/ }),
        ).toHaveCount(0);
        await expect(page.locator('#mau-hoa')).toContainText(fixture.catalog[0].name);
      } else if (endpoint === 'locations') {
        await expect(page.locator('#goi-thue')).toContainText('770.000');
        await page.getByRole('link', { name: 'Tìm kiosk nhận hoa' }).click();
        await expect(page).toHaveURL(/\/tim-kiosk$/);
        await expect(
          page.getByText(
            mode === 'empty' ? 'Chưa có điểm nhận hoa để hiển thị.' : 'Fixture unavailable',
          ),
        ).toBeVisible({ timeout: 10_000 });
        await expect(page.locator('.customer-kiosk-item')).toHaveCount(0);
      } else {
        await expect(page.locator('#mau-hoa')).toContainText(
          mode === 'empty' ? 'Hiện chưa có mẫu hoa' : 'Chưa tải được mẫu hoa',
        );
        await expect(page.locator('#mau-hoa .storefront-flower')).toHaveCount(0);
        await expect(
          page.locator('#mau-hoa').getByRole('link', { name: 'Xem tất cả mẫu', exact: true }),
        ).toBeVisible();
        for (const name of [
          'Hồng trắng dịu dàng',
          'Tulip hồng',
          'Hướng dương',
          'Hoa ly hồng',
          'Hồng đỏ',
        ])
          await expect(page.locator('#mau-hoa')).not.toContainText(name);
      }
    });

test('Loading pricing/catalog hides the rental action until slot prices arrive', async ({
  page,
}) => {
  let releasePackages = () => {};
  let releaseFlowers = () => {};
  const packagesGate = new Promise<void>((resolve) => {
    releasePackages = resolve;
  });
  const flowersGate = new Promise<void>((resolve) => {
    releaseFlowers = resolve;
  });
  await page.route('**/api/kiosk-packages', async (route) => {
    await packagesGate;
    return route.fulfill({ json: fixture.slotPricing });
  });
  await page.route('**/api/shop/catalog?**', async (route) => {
    await flowersGate;
    return route.fulfill({ json: { items: fixture.catalog, page: 1, hasMore: false } });
  });
  await page.goto('/');
  const pricing = page.locator('#goi-thue');
  const applyLink = pricing.getByRole('link', { name: /Đăng ký thuê kiosk/ });
  await expect(pricing.getByRole('status')).toContainText('Đang tải bảng giá');
  await expect(
    page.locator('#mau-hoa').getByRole('status', { name: 'Đang tải danh mục hoa' }),
  ).toBeVisible();
  await expect(applyLink).toHaveCount(0);
  releasePackages();
  releaseFlowers();
  await expect(pricing).toContainText('770.000');
  await expect(pricing).toContainText('1.999.000');
  await expect(applyLink).toHaveAttribute('href', '/thue-kiosk');
  await expect(page.locator('#mau-hoa')).toContainText(fixture.catalog[0].name);
});

test('Server-rendered kiosk and catalog links remain usable without JavaScript', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const page = await context.newPage();
    await page.goto('/');
    const navigation = page.getByRole('navigation', { name: 'Điều hướng chính' });
    await expect(navigation.getByRole('link', { name: 'Vị trí tủ' })).toHaveAttribute(
      'href',
      '/tim-kiosk',
    );
    await expect(navigation.getByRole('link', { name: 'Hoa đặt trước' })).toHaveAttribute(
      'href',
      '/dat-hoa',
    );
  } finally {
    await context.close();
  }
});

test('Map tile failure keeps kiosk addresses and directions usable', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
  await page.route(/https:\/\/[^/]*\.goong\.io\//, (route) => route.fulfill({ status: 403 }));
  await page.goto('/tim-kiosk');
  for (const kiosk of fixture.locations) {
    const item = page.locator(`#kiosk-item-${kiosk.id}`);
    await expect(item).toContainText(kiosk.address);
  }
  await expect(page.locator('.customer-kiosk-item').first()).toContainText(
    fixture.locations[0].name,
  );
  await expect(page.getByRole('link', { name: /Chỉ đường/ }).first()).toHaveAttribute(
    'href',
    /google.com\/maps/,
  );
  await expect(page.locator('.kiosk-map-tile-warning')).toBeVisible();
});

test('Kiosk retry recovers after a failed directory request', async ({ page, request }) => {
  await expect(
    await request.post(`${mockOrigin}/__test/state`, { data: { locations: 'error' } }),
  ).toBeOK();
  await page.goto('/tim-kiosk');
  const error = page.getByRole('alert').filter({ hasText: 'Fixture unavailable' });
  await expect(error).toBeVisible({ timeout: 10_000 });
  await expect(
    await request.post(`${mockOrigin}/__test/state`, { data: { locations: 'success' } }),
  ).toBeOK();
  await error.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.locator('.customer-kiosk-item')).toHaveCount(fixture.locations.length);
});

test('Homepage catalog retries when the second page fails', async ({ page, request }) => {
  await expect(
    await request.post(`${mockOrigin}/__test/state`, { data: { catalogSecondPage: 'error' } }),
  ).toBeOK();
  await page.goto('/');
  const preview = page.locator('#mau-hoa');
  await expect(preview.getByRole('alert')).toContainText('Chưa tải được mẫu hoa');
  await expect(
    await request.post(`${mockOrigin}/__test/state`, { data: { catalogSecondPage: 'success' } }),
  ).toBeOK();
  await preview.getByRole('button', { name: 'Tải lại mẫu hoa trên trang chủ' }).click();
  await expect(preview.locator('.storefront-flower')).toHaveCount(fixture.catalog.length);
  await expect(preview).toContainText(fixture.catalog.at(-1)!.name);
});
