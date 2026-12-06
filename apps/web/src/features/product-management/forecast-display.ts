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

export function defaultForecastHistory(today: string) {
  const [year, month] = today.split('-').map(Number);
  const start = new Date(Date.UTC(year - 2, month, 1)).toISOString().slice(0, 10);
  return { from: start, to: today };
}

export function sameMonthHistory(target: string, historyStart: string, historyEnd: string) {
  const [year, month] = target.split('-').map(Number);
  return [year - 2, year - 1].map((priorYear) => {
    const from = `${priorYear}-${String(month).padStart(2, '0')}-01`;
    const to = new Date(Date.UTC(priorYear, month, 0)).toISOString().slice(0, 10);
    const start = from > historyStart ? from : historyStart;
    const end = to < historyEnd ? to : historyEnd;
    return {
      label: `Tháng ${month}/${priorYear}`,
      from: start,
      to: end,
      covered: start <= end,
      partial: start !== from || end !== to,
    };
  });
}

const quantityFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

export function forecastEquation(item: {
  observedUnits: number | string;
  observedInvoiceCount: number | string;
  forecastInvoiceCount: number | string | null;
  forecastUnits: number | string | null;
}) {
  if (item.forecastInvoiceCount == null || item.forecastUnits == null) return null;
  const [units, invoices, estimated, result] = [
    item.observedUnits,
    item.observedInvoiceCount,
    item.forecastInvoiceCount,
    item.forecastUnits,
  ].map(Number);
  if (
    invoices <= 0 ||
    [units, invoices, estimated, result].some((v) => !Number.isFinite(v) || v < 0)
  ) {
    return null;
  }
  const format = (value: number) => quantityFormat.format(value);
  return `${format(estimated)} đơn × (${format(units)} bó ÷ ${format(invoices)} đơn) ≈ ${format(result)} bó`;
}
