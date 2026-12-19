import { expect, it } from 'vitest';
import {
  defaultForecastHistory,
  forecastDisplay,
  historicalReference,
  forecastEquation,
  sameMonthHistory,
} from '../apps/web/src/features/product-management/forecast-display';
it('shows Gemini comments even when quantitative forecast is unavailable', () => {
  expect(
    forecastDisplay({
      forecastUnits: null,
      explanationSource: 'GEMINI',
      explanation: 'Cần thêm lịch sử bán hàng.',
    }),
  ).toEqual({ aiComment: true, emptyLabel: 'Chưa đủ dữ liệu' });
});
it('distinguishes an upstream outage from insufficient history', () => {
  expect(
    forecastDisplay({ explanationSource: 'FALLBACK' }, [
      'Dịch vụ dự báo AI tạm thời không khả dụng. Bạn vẫn có thể xem số đã bán và gợi ý theo dịp.',
    ]).emptyLabel,
  ).toBe('AI tạm thời không khả dụng');
  expect(
    forecastDisplay({ explanationSource: 'FALLBACK', explanation: 'Thiếu lịch sử.' }).emptyLabel,
  ).toBe('Chưa đủ dữ liệu');
});
it('does not label local fallback text or empty text as AI-generated', () => {
  expect(
    forecastDisplay({ explanationSource: 'FALLBACK', explanation: 'Gợi ý theo dữ liệu.' })
      .aiComment,
  ).toBe(false);
  expect(forecastDisplay({ explanationSource: 'GEMINI', explanation: '' }).aiComment).toBe(false);
});

it('shows the real monthly calculation with Vietnamese decimal formatting', () => {
  expect(
    forecastEquation({
      observedUnits: 35,
      observedInvoiceCount: 28,
      forecastInvoiceCount: '2.39',
      forecastUnits: 2.99,
    }),
  ).toBe('2,39 đơn × (35 bó ÷ 28 đơn) ≈ 2,99 bó');
  expect(
    forecastEquation({
      observedUnits: 0,
      observedInvoiceCount: 0,
      forecastInvoiceCount: null,
      forecastUnits: null,
    }),
  ).toBeNull();
});

it('starts January forecasting in January two years earlier and clips comparison months', () => {
  expect(defaultForecastHistory('2026-12-06')).toEqual({ from: '2025-01-01', to: '2026-12-06' });
  expect(sameMonthHistory('2027-01-01', '2025-01-15', '2026-12-06')).toEqual([
    { label: 'Tháng 1/2025', from: '2025-01-15', to: '2025-01-31', covered: true, partial: true },
    { label: 'Tháng 1/2026', from: '2026-01-01', to: '2026-01-31', covered: true, partial: false },
  ]);
  expect(sameMonthHistory('2027-01-01', '2026-01-01', '2026-12-06')[0].covered).toBe(false);
});

it('uses only known complete comparison months, including measured zero', () => {
  expect(historicalReference([undefined, undefined])).toBeNull();
  expect(historicalReference([0, 9])?.value).toBe('4,5');
  expect(historicalReference([undefined, 9])?.value).toBe('9');
  expect(forecastDisplay({ modelStatus: 'SERVICE_UNAVAILABLE' }).emptyLabel).toContain('tạm thời');
});
