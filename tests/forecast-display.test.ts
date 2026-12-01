import { expect, it } from 'vitest';
import { forecastDisplay } from '../apps/web/src/features/product-management/forecast-display';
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
