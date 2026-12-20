import { test, expect } from '@playwright/test';
import { setupSellerUsability, shopId } from '../fixtures/seller-usability';
import { chooseVietnamDate } from '../fixtures/vietnam-date';

test('Forecast month follows applied history and excludes today shortcut', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-20T05:00:00Z'));
  await setupSellerUsability(page);
  const payloads: Record<string, unknown>[] = [];
  await page.route(`**/api/sellers/${shopId}/ai/seasonal-forecast`, (route) => {
    payloads.push(route.request().postDataJSON());
    return route.fulfill({
      json: { forecastStart: '2026-12-01', forecastEnd: '2026-12-31', warnings: [], products: [] },
    });
  });
  await page.goto('/seller/seasonal');
  await page.getByRole('tab', { name: 'Dự báo theo tháng' }).click();
  const month = page.getByRole('combobox', { name: 'Tháng dự báo', exact: true });
  await expect(month).toContainText('12/2026');
  await month.click();
  const popup = page.locator('[data-vietnam-calendar]');
  await expect(popup.getByRole('button', { name: 'Tháng 11', exact: true })).toBeDisabled();
  await expect(popup.getByRole('button', { name: 'Tháng 12', exact: true })).toBeEnabled();
  await expect(popup.getByRole('button', { name: /Hôm nay|Tháng này|Xóa/ })).toHaveCount(0);
  await popup.getByRole('button', { name: 'Xong', exact: true }).click();
  await page.getByRole('button', { name: 'Tính dự báo', exact: true }).click();
  await expect.poll(() => payloads.length).toBe(1);
  expect(payloads[0]).toMatchObject({ year: 2026, month: 12, historyTo: '2026-11-20' });
  await page.getByRole('tab', { name: 'Lịch sử bán hàng' }).click();
  await chooseVietnamDate(page, 'Đến ngày', '2026-10-31');
  await page.getByRole('button', { name: 'Áp dụng khoảng ngày', exact: true }).click();
  await page.getByRole('tab', { name: 'Dự báo theo tháng' }).click();
  await chooseVietnamDate(page, 'Tháng dự báo', '2026-11', 'month');
  await expect(month).toContainText('11/2026');
  await page.getByRole('button', { name: 'Tính dự báo', exact: true }).click();
  await expect.poll(() => payloads.length).toBe(2);
  expect(payloads[1]).toMatchObject({ year: 2026, month: 11, historyTo: '2026-10-31' });
  await page.getByRole('tab', { name: 'Lịch sử bán hàng' }).click();
  await chooseVietnamDate(page, 'Đến ngày', '2026-11-20');
  await page.getByRole('button', { name: 'Áp dụng khoảng ngày', exact: true }).click();
  await page.getByRole('tab', { name: 'Dự báo theo tháng' }).click();
  await expect(month).toContainText('12/2026');
});

const christmasSuggestion = {
  occasion: 'Giáng sinh',
  date: '2026-12-25',
  offer: 'Thử bó hồng phối đỏ và kem.',
  nextStep: 'Mở đặt trước rồi theo dõi lượt hỏi.',
};

test('A shop with no products sees advice before the forecast and during a forecast outage', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-20T05:00:00Z'));
  await setupSellerUsability(page);
  await page.route('**/api/sellers/' + shopId + '/ai/seasonal-advice?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get('year')).toBe('2026');
    expect(query.get('month')).toBe('12');
    expect(query.get('historyTo')).toBe('2026-11-20');
    return route.fulfill({ json: [{ ...christmasSuggestion, matchingProducts: [] }] });
  });

  let sendForecast: () => void = () => {};
  const forecastReply = new Promise<void>((resolve) => {
    sendForecast = resolve;
  });
  let forecastRequested = false;
  await page.route('**/api/sellers/' + shopId + '/ai/seasonal-forecast', async (route) => {
    forecastRequested = true;
    await forecastReply;
    return route.fulfill({ status: 503, json: { detail: 'Dự báo đang tạm gián đoạn.' } });
  });

  await page.goto('/seller/seasonal');
  await page.getByRole('tab', { name: 'Dự báo theo tháng' }).click();
  const advice = page.getByRole('region', { name: 'Gợi ý bán theo dịp' });
  await expect(advice.getByRole('heading', { name: /Giáng sinh/ })).toBeVisible();
  await expect(advice.getByText('25/12/2026')).toBeVisible();
  await expect(advice.getByText('Mẫu phù hợp trong shop')).toHaveCount(0);
  expect(forecastRequested).toBe(false);

  try {
    await page.getByRole('button', { name: 'Tính dự báo', exact: true }).click();
    await expect.poll(() => forecastRequested).toBe(true);
    await expect(page.getByText('Đang tạo dự báo…')).toBeVisible();
    await expect(advice.getByText('Mở đặt trước rồi theo dõi lượt hỏi.')).toBeVisible();
  } finally {
    sendForecast();
  }
  await expect(
    page.getByRole('alert').filter({ hasText: 'Dự báo đang tạm gián đoạn.' }),
  ).toBeVisible();
  await expect(advice.getByText('Mở đặt trước rồi theo dõi lượt hỏi.')).toBeVisible();
});

test('A shop with little history can retry advice and still sees null forecast units', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-20T05:00:00Z'));
  await setupSellerUsability(page);
  let firstRequest = true;
  await page.route('**/api/sellers/' + shopId + '/ai/seasonal-advice?*', (route) => {
    if (firstRequest) {
      firstRequest = false;
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({
      json: [{ ...christmasSuggestion, matchingProducts: ['Bó hồng của shop'] }],
    });
  });
  await page.route('**/api/sellers/' + shopId + '/ai/seasonal-forecast', (route) =>
    route.fulfill({
      json: {
        forecastStart: '2026-12-01',
        forecastEnd: '2026-12-31',
        warnings: [],
        products: [
          {
            productId: 'rose',
            name: 'Bó hồng của shop',
            observedUnits: 0,
            observedInvoiceCount: 0,
            forecastUnits: null,
          },
        ],
      },
    }),
  );

  await page.goto('/seller/seasonal');
  await page.getByRole('tab', { name: 'Dự báo theo tháng' }).click();
  const advice = page.getByRole('region', { name: 'Gợi ý bán theo dịp' });
  await expect(advice.getByText(/Thử đăng một bó gọn/)).toBeVisible();
  await advice.getByRole('button', { name: 'Thử lại gợi ý theo tháng' }).click();
  await expect(advice.getByText('Mẫu phù hợp trong shop')).toBeVisible();
  await page.getByRole('button', { name: 'Tính dự báo', exact: true }).click();
  await expect(page.getByText('Chưa đủ dữ liệu')).toBeVisible();
  await expect(advice.getByText('Bó hồng của shop', { exact: false })).toBeVisible();
});

for (const unavailable of [false, true]) {
  test(`Forecast distinguishes insufficient history from service outage: ${unavailable}`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-01T05:00:00Z'));
    await setupSellerUsability(page);
    await page.route('**/api/sellers/' + shopId + '/ai/seasonal-forecast', (route) =>
      route.fulfill({
        json: {
          forecastStart: '2027-01-01',
          forecastEnd: '2027-01-31',
          warnings: unavailable
            ? [
                'Dịch vụ dự báo AI tạm thời không khả dụng. Bạn vẫn có thể xem số đã bán và gợi ý theo dịp.',
              ]
            : [],
          products: [
            {
              productId: 'rose',
              name: 'Bó hoa của shop',
              observedUnits: 13,
              observedInvoiceCount: 13,
              forecastUnits: null,
              modelStatus: 'INSUFFICIENT_HISTORY',
              explanationSource: unavailable ? 'FALLBACK' : 'GEMINI',
              explanation: unavailable
                ? 'Dịch vụ dự báo tạm thời không khả dụng; hệ thống hiển thị số liệu thực tế đo lường được.'
                : 'Lịch sử bán hàng chưa đủ để dự báo số bó trong tháng.',
            },
          ],
        },
      }),
    );
    await page.goto('/seller/seasonal');
    await page.getByRole('tab', { name: 'Dự báo theo tháng' }).click();
    await page.getByRole('button', { name: 'Tính dự báo', exact: true }).click();
    const row = page.getByRole('listitem').filter({ hasText: 'Bó hoa của shop' });
    if (unavailable) {
      await expect(row.getByText('AI tạm thời không khả dụng', { exact: true })).toBeVisible();
      await expect(row.getByText('Chưa đủ dữ liệu', { exact: true })).toHaveCount(0);
      await expect(row.getByText('Nhận xét AI', { exact: true })).toHaveCount(0);
    } else {
      await row.getByText('Vì sao có kết quả này?').click();
      await expect(row.getByText(/Mẫu này cần ít nhất 70 ngày/)).toBeVisible();
      await expect(row.getByText('Chưa đủ dữ liệu', { exact: true })).toBeVisible();
    }
  });
}

test('January forecast shows actual sales and the bouquet formula', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-06T05:00:00Z'));
  await setupSellerUsability(page);
  await page.route(`**/api/sellers/${shopId}/ai/seasonal-sales?*`, (route) => {
    const { searchParams } = new URL(route.request().url());
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const count = to === '2025-01-31' ? 8 : to === '2026-01-31' ? 12 : 35;
    return route.fulfill({
      json: {
        from,
        to,
        totalUnits: count,
        totalInvoices: count,
        products: [
          { productId: 'rose', name: 'Bó hoa hồng', totalUnits: count, totalInvoices: count },
        ],
      },
    });
  });
  await page.route(`**/api/sellers/${shopId}/ai/seasonal-forecast`, (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      year: 2027,
      month: 1,
      historyFrom: '2025-01-01',
      historyTo: '2026-12-06',
    });
    return route.fulfill({
      json: {
        historyStart: '2025-01-01',
        historyEnd: '2026-12-06',
        forecastStart: '2027-01-01',
        forecastEnd: '2027-01-31',
        warnings: [],
        products: [
          {
            productId: 'rose',
            name: 'Bó hoa hồng',
            availableSince: '2024-12-01',
            observedUnits: 35,
            observedInvoiceCount: 28,
            forecastInvoiceCount: 2.39,
            forecastUnits: 2.99,
            modelStatus: 'WEEKDAY_BASELINE',
          },
        ],
      },
    });
  });

  await page.goto('/seller/seasonal');
  await page.getByRole('tab', { name: 'Dự báo theo tháng' }).click();
  await page.getByRole('button', { name: 'Tính dự báo', exact: true }).click();
  const result = page.getByRole('list', { name: 'Dự báo theo mẫu hoa' }).getByRole('listitem');
  await expect(result.getByText('≈ 3 bó', { exact: true })).toBeVisible();
  const controls = await page.locator('.seasonal-forecast-panel').boundingBox();
  const results = await page.locator('.seasonal-results').boundingBox();
  expect(results!.x).toBeCloseTo(controls!.x, 0);
  expect(results!.x + results!.width).toBeCloseTo(controls!.x + controls!.width, 0);
  expect(results!.y).toBeGreaterThanOrEqual(controls!.y + controls!.height);
  await result.getByText('Vì sao có kết quả này?', { exact: true }).click();
  await expect(result.getByText('Tháng 1/2025 · 8 bó · 8 đơn', { exact: true })).toBeVisible();
  await expect(result.getByText('Tháng 1/2026 · 12 bó · 12 đơn', { exact: true })).toBeVisible();
  await expect(result.getByText('2,39 đơn × (35 bó ÷ 28 đơn) ≈ 2,99 bó')).toBeVisible();
  await page.route('**/api/sellers/*/ai/seasonal-forecast', (route) =>
    route.fulfill({
      json: {
        forecastStart: '2027-01-01',
        forecastEnd: '2027-01-31',
        warnings: [],
        products: [
          {
            productId: 'rose',
            name: 'Bó hoa hồng',
            availableSince: '2024-12-01',
            observedUnits: 35,
            observedInvoiceCount: 28,
            forecastUnits: null,
            modelStatus: 'SERVICE_UNAVAILABLE',
          },
        ],
      },
    }),
  );
  await page.getByRole('button', { name: 'Tính dự báo', exact: true }).click();
  await expect(result.getByText('Trung bình cùng tháng')).toBeVisible();
  await expect(result.getByText('10 bó', { exact: true })).toBeVisible();
  await expect(page.locator('.seasonal-results').getByText(/chưa phải dự báo/)).toBeVisible();
});

test('Sales and forecast use full rows with independent pages', async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 950 });
  await page.clock.setFixedTime(new Date('2026-12-06T05:00:00Z'));
  await setupSellerUsability(page);
  const products = Array.from({ length: 13 }, (_, i) => ({
    productId: String(i),
    name: 'Hoa mẫu ' + (i + 1),
    totalInvoices: 1,
    totalUnits: 2,
    observedUnits: 2,
    observedInvoiceCount: 1,
    forecastUnits: null,
    modelStatus: 'SERVICE_UNAVAILABLE',
  }));
  await page.route(`**/api/sellers/${shopId}/ai/seasonal-sales?*`, (route) =>
    route.fulfill({ json: { totalUnits: 26, totalInvoices: 13, products } }),
  );
  await page.route(`**/api/sellers/${shopId}/ai/seasonal-forecast`, (route) =>
    route.fulfill({
      json: {
        historyStart: '2025-01-01',
        historyEnd: '2026-12-06',
        forecastStart: '2027-01-01',
        forecastEnd: '2027-01-31',
        warnings: [],
        products,
      },
    }),
  );
  await page.goto('/seller/seasonal');
  const history = page.locator('.seasonal-sales-details');
  const historyTab = page.getByRole('tab', { name: 'Lịch sử bán hàng' });
  const forecastTab = page.getByRole('tab', { name: 'Dự báo theo tháng' });
  const results = page.locator('.seasonal-results');
  await expect(historyTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.seasonal-totals strong')).toHaveText(['13', '26']);
  const form = await page.locator('.seasonal-filter-form').boundingBox();
  const totals = await page.locator('.seasonal-totals').boundingBox();
  expect(totals!.x).toBeGreaterThan(form!.x + form!.width);
  expect(Math.abs(totals!.y - form!.y)).toBeLessThan(20);
  await expect(page.locator('.seasonal-forecast-panel')).toBeHidden();
  await expect(history.locator('tbody tr')).toHaveCount(6);
  await history.getByRole('button', { name: 'Trang sau' }).click();
  await history.getByRole('button', { name: 'Trang sau' }).click();
  await expect(history.locator('tbody tr')).toHaveCount(1);
  await expect(history.getByText('Hoa mẫu 13')).toBeVisible();
  await historyTab.press('ArrowRight');
  await expect(forecastTab).toBeFocused();
  await expect(history).toBeHidden();
  await page.getByRole('button', { name: 'Tính dự báo', exact: true }).click();
  await expect(results.locator('li')).toHaveCount(6);
  await results.getByRole('button', { name: 'Trang sau' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(results.getByText('Hoa mẫu 7', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Đổi khoảng ngày' }).click();
  await expect(history.getByText('Hoa mẫu 13')).toBeVisible();
  await expect(results).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await forecastTab.click();
  await expect(results.getByText('Hoa mẫu 7', { exact: true })).toBeVisible();
});

test('history refreshes visible sales totals without changing dates', async ({ page }) => {
  await setupSellerUsability(page);
  let count = 1;
  await page.route(`**/api/sellers/${shopId}/ai/seasonal-sales?*`, (route) =>
    route.fulfill({ json: { totalInvoices: count, totalUnits: count * 2, products: [] } }),
  );
  await page.clock.install();
  await page.goto('/seller/seasonal');
  const totals = page.locator('.seasonal-totals strong');
  await expect(totals).toHaveText(['1', '2']);
  await expect(page.getByText('Cập nhật lúc', { exact: false })).toBeVisible();
  count = 2;
  await page.clock.fastForward(31000);
  await expect(totals).toHaveText(['2', '4']);
  count = 3;
  await page.getByRole('button', { name: 'Tải lại doanh số' }).click();
  await expect(totals).toHaveText(['3', '6']);
});
