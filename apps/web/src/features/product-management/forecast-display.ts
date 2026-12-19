type ForecastDisplayItem = {
  modelStatus?: string | null;
  forecastUnits?: string | number | null;
  explanationSource?: string | null;
  explanation?: string | null;
};

export function forecastDisplay(item: ForecastDisplayItem, warnings: readonly string[] = []) {
  const aiComment = item.explanationSource === 'GEMINI' && Boolean(item.explanation?.trim());
  const unavailable =
    item.modelStatus === 'SERVICE_UNAVAILABLE' ||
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

export function historicalReference(values: (number | undefined)[]) {
  const units = values.filter((n): n is number => n != null && Number.isFinite(n) && n >= 0);
  if (!units.length) return null;
  const average = units.reduce((a, b) => a + b, 0) / units.length;
  return {
    label: units.length === 1 ? 'Đã bán cùng tháng' : 'Trung bình cùng tháng',
    value: quantityFormat.format(average),
    detail:
      units.length === 1
        ? 'Chỉ có một tháng đầy đủ để đối chiếu.'
        : '(' +
          units.join(' + ') +
          ') ÷ ' +
          units.length +
          ' = ' +
          quantityFormat.format(average) +
          ' bó.',
  };
}
