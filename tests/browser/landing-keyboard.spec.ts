import { mockLandingClientData } from './landing-test-data';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00+07:00'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockLandingClientData(page);
});

const focusable = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]';

for (const path of ['/', '/chinh-sach-rieng-tu']) {
  test(`Expanded page keeps 44px targets and a complete keyboard path: ${path}`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    if (path === '/') {
      await expect(page.locator('#mau-hoa .storefront-flower').first()).toBeVisible();
      await expect(
        page.locator('#goi-thue').getByRole('link', { name: /Đăng ký thuê kiosk/ }),
      ).toBeVisible();
    }
    // Include controls inside all optional disclosures, not just the initial fold.
    await page.locator('details').evaluateAll((elements) =>
      elements.forEach((element) => {
        (element as HTMLDetailsElement).open = true;
      }),
    );
    await page.evaluate(() => document.fonts.ready);
    const targets = await page.locator(focusable).evaluateAll((elements) =>
      elements
        .filter((element) => {
          const target = element as HTMLElement;
          return (
            target.tabIndex >= 0 &&
            !target.matches(':disabled') &&
            !target.closest('[inert]') &&
            getComputedStyle(target).visibility === 'visible' &&
            target.getClientRects().length > 0
          );
        })
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            width: rect.width,
            height: rect.height,
            name: element.textContent?.trim() || element.id,
          };
        }),
    );
    expect(targets.length).toBeGreaterThan(10);
    expect(targets.filter((target) => target.width < 44 || target.height < 44)).toEqual([]);

    const skipLink = page.getByRole('link', { name: 'Bỏ qua tới nội dung', exact: true });
    await page.keyboard.press('Tab');
    await skipLink.focus();
    await expect(skipLink).toBeFocused();
    const seen = new Set<number>();
    for (let index = 0; index < targets.length; index++) {
      const focused = await page.evaluate((selector) => {
        const elements = [...document.querySelectorAll<HTMLElement>(selector)].filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.matches(':disabled') &&
            !element.closest('[inert]') &&
            getComputedStyle(element).visibility === 'visible' &&
            element.getClientRects().length > 0,
        );
        const active = document.activeElement as HTMLElement;
        const rect = active.getBoundingClientRect();
        const style = getComputedStyle(active);
        const left = Math.max(0, rect.left),
          right = Math.min(innerWidth, rect.right);
        const top = Math.max(0, rect.top),
          bottom = Math.min(innerHeight, rect.bottom);
        const visible =
          right - left >= Math.min(44, rect.width) && bottom - top >= Math.min(44, rect.height);
        const hit = visible
          ? document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
          : null;
        return {
          index: elements.indexOf(active),
          name:
            active.getAttribute('aria-label') ||
            active.textContent?.trim().slice(0, 60).slice(0, 80) ||
            active.id ||
            active.tagName,
          visible: visible && hit !== null && active.contains(hit),
          outline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
        };
      }, focusable);
      expect(
        focused.index,
        `Tab ${index + 1} of ${targets.length}: ${focused.name}`,
      ).toBeGreaterThanOrEqual(0);
      expect(
        seen.has(focused.index),
        `Repeated focus before reaching all controls: ${focused.name}`,
      ).toBe(false);
      expect(focused.visible, `Focus hidden or obscured: ${focused.name}`).toBe(true);
      expect(focused.outline, `Missing visible outline: ${focused.name}`).toBe(true);
      seen.add(focused.index);
      if (index < targets.length - 1) await page.keyboard.press('Tab');
    }
    expect(seen.size).toBe(targets.length);
    // Reverse navigation must reach the first control.
    for (let index = 1; index < targets.length; index++) await page.keyboard.press('Shift+Tab');
    await expect(
      page.getByRole('link', { name: 'Bỏ qua tới nội dung', exact: true }),
    ).toBeFocused();
  });
}
