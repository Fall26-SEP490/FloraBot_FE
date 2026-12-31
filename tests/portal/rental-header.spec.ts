import { expect, test } from '@playwright/test';

test('Rental navigation follows login, customer requests and seller role', async ({ page }) => {
  test.setTimeout(120000);
  let role = '';
  let waiting = false;
  let status = '';
  const user = () => ({ id: role, name: 'Nguyễn Thị Ngọc Anh', role });
  await page.route('**/api/**', (route) => {
    switch (new URL(route.request().url()).pathname) {
      case '/api/auth/config':
        return route.fulfill({ json: { googleEnabled: false, registrationEmailEnabled: true } });
      case '/api/auth/login':
        role = 'CUSTOMER';
        return route.fulfill({ json: user() });
      case '/api/auth/me':
        return role ? route.fulfill({ json: user() }) : route.fulfill({ status: 401 });
      case '/api/member/kiosk-applications/current':
        return route.fulfill({ json: status ? [{ id: 'app', status }] : [] });
      case '/api/kiosk-rentals':
        return route.fulfill({
          json: { requests: waiting ? [{ state: 'WAITING' }] : [], types: [], units: [] },
        });
      default:
        return route.fulfill({ json: [] });
    }
  });
  const home = '/huong-dan-dat-hoa';
  const link = page.locator('#main-navigation a').last();
  await page.goto(home);
  await expect(page.locator('.site-account-link')).toBeVisible();
  await expect(link).toHaveText('Thuê kiosk');
  await link.click();
  await expect(page).toHaveURL(/dang-nhap\?returnUrl=%2Fthue-kiosk/, { timeout: 30000 });
  await page.getByLabel('Email', { exact: true }).fill('customer@example.com');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Test-password-123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/thue-kiosk$/, { timeout: 30000 });
  await expect(link).toHaveAttribute('href', '/thue-kiosk');
  await expect(link).toHaveText('Thuê kiosk');
  waiting = true;
  await page.goto(home);
  await expect(link).toHaveText('Hồ sơ thuê');
  waiting = false;
  status = 'AWAITING_PAYMENT';
  await page.reload();
  await expect(link).toHaveText('Hồ sơ thuê');
  role = 'SELLER';
  await page.setViewportSize({ width: 1025, height: 850 });
  await page.reload();
  await expect(link).toHaveText('Thuê thêm kiosk');
  await expect(page.locator('.site-header-right')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 850 });
  await page.locator('[aria-controls="main-navigation"]').click();
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/thue-kiosk');
});
