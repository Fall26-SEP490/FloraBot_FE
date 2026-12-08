import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fixture, mockLandingClientData } from './landing-test-data';

test.beforeEach(async ({ page }) => {
  await mockLandingClientData(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const width of [390, 820, 1440]) {
  test(`Landing WCAG and layout ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /Một bó hoa,\s*nhiều yêu thương\./,
    );
    await expect(page.locator('#goi-thue .pricing-amount')).toHaveCount(2);
    await page.evaluate(() => document.fonts.ready);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

test('Keyboard skip and text spacing preserve the narrow storefront layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Bỏ qua tới nội dung' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await page.addStyleTag({
    content:
      '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }',
  });
  await expect(page.getByRole('link', { name: 'Xem tất cả mẫu' })).toHaveAttribute(
    'href',
    '/dat-hoa',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Flower type photos load and link to the matching catalog filters', async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const items = page.locator('.home-occasions-carousel .occasion-item');
    await expect(items).toHaveCount(13);
    const photos = await items.locator('img').all();
    expect(photos).toHaveLength(4);
    const sources = [];
    for (const photo of photos) {
      await photo.scrollIntoViewIfNeeded();
      await expect
        .poll(() => photo.evaluate((image) => (image as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
      await expect(photo.locator('xpath=ancestor::a')).toHaveAttribute('href', /^\/dat-hoa\?.+/);
      sources.push(await photo.getAttribute('src'));
    }
    expect(new Set(sources).size).toBe(4);
  }
});

for (const width of [390, 1440]) {
  test(`Privacy WCAG and keyboard navigation ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/chinh-sach-rieng-tu');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bảo vệ thông tin của bạn.');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Bỏ qua tới nội dung' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole('link', { name: 'Trở về trang chủ' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /Một bó hoa,\s*nhiều yêu thương\./,
    );
  });

  test(`Landing FAQ and privacy disclosures are keyboard accessible ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const faq = page.locator('.home-faq details').first();
    await expect(page.locator('#mau-hoa .storefront-flower').first()).toBeVisible();
    const question = faq.locator('summary');
    await expect(faq.locator('p')).toBeHidden();
    await question.press('Enter');
    await expect(question).toBeFocused();
    await expect(faq.locator('p')).toBeVisible();
    await question.press('Enter');
    await expect(faq.locator('p')).toBeHidden();
    await page.goto('/chinh-sach-rieng-tu');
    await page
      .getByRole('navigation', { name: 'Nội dung chính sách' })
      .getByRole('link', { name: 'Quyền của bạn' })
      .click();
    await expect(page).toHaveURL(/#quyen-du-lieu$/);
    await expect(page.locator('#quyen-du-lieu')).toBeInViewport();
    const retention = page.locator('#quyen-du-lieu details');
    await retention.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(retention.locator('.info-content')).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([]);
  });
}

test('Narrow rental pricing remains legible and links to the current application flow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');
  const pricing = page.locator('#goi-thue');
  const prices = pricing.locator('.pricing-amount');
  await expect(prices).toHaveCount(2);
  for (const price of await prices.all()) {
    await expect(price).toContainText(fixture.pricing.annualSlotPrice.toLocaleString('vi-VN'));
    expect(
      await price.evaluate(
        (element) =>
          element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight),
      ),
    ).toBeLessThan(1.2);
  }
  await expect(pricing.getByRole('link', { name: /Đăng ký thuê kiosk/ })).toHaveAttribute(
    'href',
    '/thue-kiosk',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Pricing connection failure has Vietnamese feedback and can recover', async ({ page }) => {
  await page.route('**/api/kiosk-packages', (route) => route.abort(), { times: 1 });
  await page.goto('/');
  await expect(page.locator('#goi-thue').getByRole('alert')).toContainText(
    'Chưa tải được bảng giá thuê ô.',
  );
  await page.getByRole('button', { name: 'Tải lại bảng giá' }).click();
  await expect(page.locator('#goi-thue .pricing-amount')).toHaveCount(2);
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
