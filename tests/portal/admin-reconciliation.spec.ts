import { chooseVietnamDate } from '../fixtures/vietnam-date';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function setup(page: Page) {
  await page.route('**/hub/**', (route) => route.fulfill({ status: 503 }));
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 501, json: { detail: 'Unmocked test API' } }),
  );
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { id: 'admin', name: 'Quản trị', role: 'ADMIN' } }),
  );
  await page.route('**/api/admin/sellers?*', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/admin/slots', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/packages', (route) => route.fulfill({ json: [] }));
  for (const name of ['incidents', 'withdrawals', 'complaints', 'refunds'])
    await page.route(`**/api/admin/${name}?*`, (route) =>
      route.fulfill({ json: { items: [], page: 1, hasMore: false } }),
    );
}
const daily = {
  result: [
    {
      muc: 'Tiền vào VietQR (đơn + phí gói)',
      chung_tu: 100000,
      so_cai: 100000,
      lech: 0,
      ghi_chu: '',
    },
    { muc: 'Sổ cái cân (tổng mọi bút toán)', chung_tu: 0, so_cai: 0, lech: 0, ghi_chu: '' },
    { muc: 'Lệnh hoàn chờ chi quá 48 giờ (số lệnh)', chung_tu: 3, so_cai: 0, lech: 0, ghi_chu: '' },
    {
      muc: 'Tiền đang chờ hoàn (REFUND_CLEARING)',
      chung_tu: 0,
      so_cai: 40000,
      lech: 0,
      ghi_chu: '',
    },
  ],
};
async function openGatewayEditor(page: Page) {
  const section = page.getByRole('region', { name: 'Đối soát', exact: true });
  await section.getByRole('button', { name: 'So sánh sao kê PayOS' }).click();
  await section.getByRole('button', { name: /^(Nhập sao kê PayOS|Sửa sao kê)$/ }).click();
  return page.getByRole('dialog', { name: 'Sao kê PayOS', exact: true });
}

for (const width of [390, 1440])
  test('Reconciliation review, report units and accessibility at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await setup(page);
    let sent = 0;
    await page.route('**/flows/reconcile_daily', (route) => {
      expect(route.request().postDataJSON()).toEqual({ p_date: '2026-10-07' });
      return route.fulfill({ json: daily });
    });
    await page.route('**/flows/reconcile_gateway', (route) => {
      sent++;
      expect(route.request().postDataJSON()).toEqual({
        p_date: '2026-10-07',
        p_statement: [{ txn: 'fixture-1', amount: 150000 }],
      });
      return route.fulfill({
        json: {
          result: [
            {
              loai: 'MISSING_IN_DB',
              gateway_txn_id: 'fixture-1',
              he_thong: null,
              sao_ke: 150000,
              ghi_chu: '',
            },
          ],
        },
      });
    });
    await page.goto('/admin/reconciliation');
    const section = page.getByRole('region', { name: 'Đối soát', exact: true });
    await chooseVietnamDate(section, 'Ngày đối soát', '2026-10-07');
    await section.getByRole('button', { name: 'Kiểm tra ngày', exact: true }).click();
    await expect(section.getByRole('heading', { name: 'Thu chi ngày 07/10/2026' })).toBeVisible();
    const balances = section.getByRole('region', { name: 'Bảng số dư và khoản chờ xử lý' });
    await expect(balances.getByRole('row', { name: /Lệnh hoàn quá 48 giờ/ })).toContainText(
      '3 lệnh',
    );
    await expect(balances.getByRole('row', { name: /Tiền chờ hoàn/ })).toContainText('40.000 ₫');

    const editor = await openGatewayEditor(page);
    await editor.getByRole('button', { name: 'Dán từ Excel' }).click();
    const paste = editor.getByLabel('Hai cột: mã giao dịch và số tiền (đồng)');
    await paste.fill('invalid');
    await editor.getByRole('button', { name: 'Dùng dữ liệu' }).click();
    await expect(editor.getByRole('alert')).toContainText('dán hai cột');
    await expect(editor.getByRole('button', { name: 'Đối chiếu', exact: true })).toBeDisabled();
    await paste.fill('fixture-1\t100000\nfixture-1\t50000');
    await editor.getByRole('button', { name: 'Dùng dữ liệu' }).click();
    await expect(editor.getByLabel('Số tiền dòng 1')).toHaveValue('150000');
    expect(sent).toBe(0);
    await editor.getByRole('button', { name: 'Đối chiếu', exact: true }).click();
    await expect(editor).toBeHidden();
    await expect(section.getByRole('row', { name: /fixture-1/ })).toContainText(
      'Chỉ có trên sao kê',
    );
    expect(sent).toBe(1);
    expect(
      await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })),
    ).not.toContain('fixture-1');
    expect(
      (
        await new AxeBuilder({ page })
          .include('.admin-reconciliation')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await section.screenshot({ path: '.impeccable/review/admin-reconciliation-' + width + '.png' });
    await chooseVietnamDate(section, 'Ngày đối soát', '2026-10-08');
    await expect(section.getByRole('row', { name: /fixture-1/ })).toHaveCount(0);
    await section.getByRole('button', { name: 'Kiểm tra tiền trong hệ thống' }).click();
    await expect(section.getByRole('heading', { name: 'Thu chi ngày 07/10/2026' })).toHaveCount(0);
  });

test('Empty statements, amount bounds and failed requests never retry automatically', async ({
  page,
}) => {
  await setup(page);
  let attempts = 0;
  await page.route('**/flows/reconcile_gateway', (route) => {
    attempts++;
    expect(route.request().postDataJSON()).toEqual({ p_date: '2026-10-07', p_statement: [] });
    return route.abort();
  });
  await page.goto('/admin/reconciliation');
  const section = page.getByRole('region', { name: 'Đối soát', exact: true });
  await chooseVietnamDate(section, 'Ngày đối soát', '2026-10-07');
  const editor = await openGatewayEditor(page);
  const submit = editor.getByRole('button', { name: 'Đối chiếu', exact: true });
  await editor.getByLabel('Mã giao dịch dòng 1').fill('x');
  for (const [amount, validation] of [
    [0, 'Giá trị tối thiểu là 1.'],
    [-1, 'Giá trị tối thiểu là 1.'],
    [1.5, 'Giá trị chưa đúng bước cho phép.'],
    [9007199254740992, 'số tiền phải là số nguyên dương'],
  ] as const) {
    await editor.getByLabel('Số tiền dòng 1').fill(String(amount));
    await submit.click();
    await expect(editor.getByRole('alert')).toContainText(validation);
  }
  await editor.getByRole('button', { name: 'Xóa dòng giao dịch 1' }).click();
  await submit.click();
  await expect(editor.getByRole('alert')).toContainText(
    'Xác nhận sao kê ngày này không có giao dịch',
  );
  expect(attempts).toBe(0);
  await editor.getByRole('checkbox', { name: 'Sao kê ngày này không có giao dịch' }).check();
  await submit.click();
  await expect(editor.getByRole('alert')).toBeVisible();
  expect(attempts).toBe(1);
});

test('Hidden reports cannot reappear from a late response', async ({ page }) => {
  await setup(page);
  let release!: () => void;
  let started = false;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/flows/reconcile_daily', async (route) => {
    started = true;
    await held;
    await route.fulfill({ json: daily });
  });
  await page.goto('/admin/reconciliation');
  const section = page.getByRole('region', { name: 'Đối soát', exact: true });
  await chooseVietnamDate(section, 'Ngày đối soát', '2026-10-07');
  await section.getByRole('button', { name: 'Kiểm tra ngày' }).click();
  await expect.poll(() => started).toBe(true);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(section.getByRole('button', { name: 'Kiểm tra ngày' })).toBeEnabled();
  const response = page.waitForResponse('**/flows/reconcile_daily');
  release();
  await (await response).finished();
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(section.getByText('Chọn ngày và kiểm tra giao dịch.')).toBeVisible();
  await expect(section.getByRole('heading', { name: 'Thu chi ngày 07/10/2026' })).toHaveCount(0);
});

test('Differences paginate and a fresh empty result is not confused with an error', async ({
  page,
}) => {
  await setup(page);
  let empty = false;
  await page.route('**/flows/reconcile_gateway', (route) =>
    route.fulfill({
      json: {
        result: empty
          ? []
          : Array.from({ length: 21 }, (_, index) => ({
              loai: 'MISSING_IN_STATEMENT',
              gateway_txn_id: 'row-' + index,
              he_thong: '9223372036854775807',
              sao_ke: null,
              ghi_chu: '',
            })),
      },
    }),
  );
  await page.goto('/admin/reconciliation');
  const section = page.getByRole('region', { name: 'Đối soát', exact: true });
  await chooseVietnamDate(section, 'Ngày đối soát', '2026-10-07');
  const editor = await openGatewayEditor(page);
  await editor.getByRole('button', { name: 'Xóa dòng giao dịch 1' }).click();
  await editor.getByRole('checkbox', { name: 'Sao kê ngày này không có giao dịch' }).check();
  const submit = editor.getByRole('button', { name: 'Đối chiếu', exact: true });
  await submit.click();
  const results = section.getByRole('region', { name: 'Bảng chênh lệch PayOS' });
  await expect(results.getByRole('row')).toHaveCount(21);
  await section
    .getByRole('navigation', { name: 'Phân trang chênh lệch' })
    .getByRole('button', { name: 'Trang sau' })
    .click();
  await expect(results.getByRole('row')).toHaveCount(2);
  await expect(results.getByRole('row', { name: /row-20/ })).toContainText(
    '9.223.372.036.854.775.807 ₫',
  );
  empty = true;
  await chooseVietnamDate(section, 'Ngày đối soát', '2026-10-08');
  await expect(results.getByRole('row', { name: /row-20/ })).toHaveCount(0);
  await openGatewayEditor(page);
  await editor.getByRole('checkbox', { name: 'Sao kê ngày này không có giao dịch' }).check();
  await submit.click();
  await expect(results.getByText('Không phát hiện chênh lệch với sao kê đã nhập.')).toBeVisible();
  await expect(section.getByRole('alert')).toHaveCount(0);
});
