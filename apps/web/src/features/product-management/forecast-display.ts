type ForecastDisplayItem = {
  forecastUnits?: string | number | null;
  explanationSource?: string | null;
  explanation?: string | null;
};

export function forecastDisplay(item: ForecastDisplayItem, warnings: readonly string[] = []) {
  const aiComment = item.explanationSource === 'GEMINI' && Boolean(item.explanation?.trim());
  const unavailable =
    warnings.some((warning) => warning.includes('Dịch vụ dự báo AI tạm thời không khả dụng')) ||
    (item.explanationSource === 'FALLBACK' &&
      Boolean(item.explanation?.startsWith('Dịch vụ dự báo tạm thời không khả dụng')));
  return {
    aiComment,
    emptyLabel: unavailable ? 'AI tạm thời không khả dụng' : 'Chưa đủ dữ liệu',
  };
}
