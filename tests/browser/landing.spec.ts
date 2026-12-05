import { mockLandingClientData } from './landing-test-data';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await mockLandingClientData(page);
});
import AxeBuilder from '@axe-core/playwright';
for (const width of [390, 820, 1440]) {
  test(`Landing WCAG and layout ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(
      page.getByRole('heading', { name: 'Một bó hoa, nhiều yêu thương.' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Tìm kiosk nhận hoa' })).toHaveAttribute(
      'href',
      '/tim-kiosk',
    );
    await expect(
      page
        .locator('#danh-cho-shop')
        .getByRole('link', { name: /thuê kiosk/i })
        .first(),
    ).toHaveAttribute('href', '/thue-kiosk');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect.soft(results.violations).toEqual([]);
    expect
      .soft(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `.impeccable/review/landing-${width}.png`, fullPage: true });
  });
}
test('Keyboard skip, narrow reflow, text spacing, and a catalog link', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Bỏ qua tới nội dung' })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.addStyleTag({
    content:
      '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }',
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await expect(
    page.locator('#mau-hoa').getByRole('link', { name: 'Xem tất cả mẫu' }),
  ).toHaveAttribute('href', '/dat-hoa');
  await expect(page.locator('.gift-tool, .gift-demo')).toHaveCount(0);
});

test('Homepage illustration loads on desktop and mobile', async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/');
    const photo = page.locator('.home-hero-photo');
    await expect(photo).toBeAttached();
    await expect
      .poll(() => photo.evaluate((element) => (element as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});

for (const width of [390, 1440]) {
  test('Privacy WCAG 2.0 and navigation ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/chinh-sach-rieng-tu');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bảo vệ thông tin của bạn.');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Bỏ qua tới nội dung' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: '.impeccable/review/privacy-' + width + '.png', fullPage: true });
    await page.getByRole('link', { name: 'Trở về trang chủ' }).click();
    await expect(
      page.getByRole('heading', { name: 'Một bó hoa, nhiều yêu thương.' }),
    ).toBeVisible();
  });
}

test('Landing honors reduced motion and opens the kiosk map only on its own page', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const mapRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('tile.openstreetmap.org')) mapRequests.push(request.url());
  });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Tìm kiosk nhận hoa' })).toBeVisible();
  expect(mapRequests).toHaveLength(0);
  await expect(page.locator('.hero-cabinet')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.garden-photo')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.gift-tool, .gift-demo')).toHaveCount(0);
});

test('Both slot prices remain readable on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/');
  const pricing = page.locator('#goi-thue');
  await expect(pricing.locator('.pricing-card')).toHaveCount(2);
  await expect(pricing).toContainText('770.000');
  await expect(pricing).toContainText('1.999.000');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Both landing pages support text resized to 200 percent', async ({ page }) => {
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/chinh-sach-rieng-tu']) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      await page.addStyleTag({ content: ':root { font-size: 36px !important; }' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
});

for (const width of [390, 1440]) {
  test(
    'Landing removes info dropdowns and keeps FAQ keyboard access ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto('/');
      await expect(page.locator('.info-hint')).toHaveCount(0);
      await expect(
        page.locator('#goi-thue').getByRole('link', { name: /Đăng ký thuê kiosk/ }),
      ).toBeVisible();
      const faq = page.locator('.home-faq details').first();
      await faq.locator('summary').focus();
      await page.keyboard.press('Enter');
      await expect(faq).toHaveAttribute('open', '');
      await expect(faq.locator('p')).toBeVisible();
      expect(
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
      ).toEqual([]);
      await page.keyboard.press('Enter');
      await expect(faq.locator('p')).not.toBeVisible();
      await page.goto('/chinh-sach-rieng-tu');
      await page
        .getByRole('navigation', { name: 'Nội dung chính sách' })
        .getByRole('link', { name: 'Quyền của bạn' })
        .click();
      await expect(page).toHaveURL(/#quyen-du-lieu$/);
      await expect(page.locator('#quyen-du-lieu')).toBeInViewport();
      const retention = page.locator('#quyen-du-lieu .info-hint');
      await retention.locator('summary').focus();
      await page.keyboard.press('Enter');
      await expect(retention.locator('.info-content')).toBeVisible();
      expect(
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
      ).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    },
  );
}
