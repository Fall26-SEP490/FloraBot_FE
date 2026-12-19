'use client';

import { useState } from 'react';
import { seasonalExcel } from '../seasonal-excel';
import {
  defaultForecastHistory,
  forecastDisplay,
  historicalReference,
  forecastEquation,
  sameMonthHistory,
} from '../forecast-display';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import type { components } from '../../../../../../packages/contracts/src/generated/api';
import { request, type Session } from '@/shared/lib/api';
import VietnamDateInput from '@/shared/components/VietnamDateInput';
import { vietnamDate, displayVietnamDate } from '@/shared/lib/vietnam-date';
import IconActionButton from '@/shared/components/IconActionButton';
import RefreshRegion from '@/shared/components/RefreshRegion';
import '../../finance/styles/commerce-subscriptions.css';
import '../../finance/styles/seller-finance.css';

type Sales = components['schemas']['SeasonalSalesResponse'];
type Forecast = components['schemas']['SeasonalForecastResponse'];
type SellingSuggestion = components['schemas']['SeasonalSellingSuggestion'];
const forecastTimeoutMs = 30_000;
const date = vietnamDate;

function forecastWarning(message: string) {
  if (message.startsWith('Forecasts represent observed sales/invoice frequency'))
    return 'Số dự báo chỉ để tham khảo, có thể thấp hơn nhu cầu thực tế nếu từng hết hàng.';
  if (message.startsWith('Annual seasonality is not validated'))
    return 'Các dịp lễ và nhu cầu từng năm có thể thay đổi, nên số bán thực tế có thể khác dự báo.';
  if (
    message ===
    'Some products have insufficient history (< 70 covered days or < 10 invoice observations) and return null forecasts.'
  )
    return 'Mẫu hoa cần ít nhất 70 ngày dữ liệu và 10 ngày có đơn để dự báo.';
  if (message.startsWith('Poisson regression')) {
    const product = message.match(/for product (.*?);/)?.[1];
    return product
      ? `${product}: dùng cách ước tính đơn giản theo ngày trong tuần vì mô hình chính chưa cho kết quả ổn định.`
      : 'Đang dùng cách ước tính theo ngày trong tuần vì mô hình chính chưa cho kết quả ổn định.';
  }
  return message;
}

export default function SellerSeasonal({ session }: { session: Session }) {
  const sellerId = session.sellerId;
  const [range, setRange] = useState(() => defaultForecastHistory(date()));
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const [target, setTarget] = useState(() => {
    const [year, month] = vietnamDate().split('-').map(Number);
    return `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, '0')}`;
  });
  const [historyYear, historyMonth] = range.to.split('-').map(Number);
  const minTarget = `${historyMonth === 12 ? historyYear + 1 : historyYear}-${String(historyMonth === 12 ? 1 : historyMonth + 1).padStart(2, '0')}`;
  const forecastMonth = target && target >= minTarget ? target : minTarget;
  const sales = useQuery({
    queryKey: ['seller-seasonal-sales', sellerId, range],
    enabled: Boolean(sellerId),
    queryFn: () =>
      request<Sales>(`/sellers/${sellerId}/ai/seasonal-sales?from=${range.from}&to=${range.to}`),
  });
  const [forecastYear, forecastMonthNumber] = forecastMonth.split('-').map(Number);
  const advice = useQuery({
    queryKey: ['seller-seasonal-advice', sellerId, forecastMonth, range],
    enabled: Boolean(sellerId && forecastMonth),
    retry: false,
    queryFn: () =>
      request<SellingSuggestion[]>(
        '/sellers/' +
          sellerId +
          '/ai/seasonal-advice?' +
          new URLSearchParams({
            year: String(forecastYear),
            month: String(forecastMonthNumber),
            historyFrom: range.from,
            historyTo: range.to,
          }),
      ),
  });
  const forecast = useMutation({
    mutationFn: () =>
      request<Forecast>(
        `/sellers/${sellerId}/ai/seasonal-forecast`,
        {
          year: forecastYear,
          month: forecastMonthNumber,
          historyFrom: range.from,
          historyTo: range.to,
        },
        true,
        'POST',
        undefined,
        'json',
        forecastTimeoutMs,
      ),
  });
  const historyStart = forecast.data?.historyStart ?? range.from;
  const historyEnd = forecast.data?.historyEnd ?? range.to;
  const comparisonMonths = forecast.data
    ? sameMonthHistory(forecast.data.forecastStart, historyStart, historyEnd)
    : [];
  const forecastComparisons = useQuery({
    queryKey: ['seller-seasonal-comparison', sellerId, comparisonMonths],
    enabled: Boolean(sellerId && forecast.data?.products.length),
    queryFn: async () =>
      Promise.allSettled(
        comparisonMonths.map((month) =>
          month.covered
            ? request<Sales>(
                `/sellers/${sellerId}/ai/seasonal-sales?from=${month.from}&to=${month.to}`,
              )
            : Promise.resolve(null),
        ),
      ),
  });
  const exportCsv = useMutation({
    mutationFn: async (exportRange: typeof range) => {
      const raw = await request<string>(
        `/sellers/${sellerId}/ai/sales.csv?from=${exportRange.from}&to=${exportRange.to}`,
        undefined,
        true,
        'GET',
        undefined,
        'text',
      );
      const blob = new Blob([seasonalExcel(raw)], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      try {
        link.href = url;
        link.download = `doanh-so-${exportRange.from}-${exportRange.to}.xlsx`;
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    },
  });
  const rangeChanged = from !== range.from || to !== range.to;
  const warnings = [...new Set((forecast.data?.warnings ?? []).map(forecastWarning))];
  if (!sellerId) return <p role="alert">Tài khoản chưa liên kết với shop.</p>;
  return (
    <RefreshRegion className="seller-finance">
      <div className="business-stack seller-seasonal">
        <section className="business-panel seasonal-sales-panel">
          <div className="business-heading">
            <h2>Lịch sử bán hàng</h2>
            <div className="finance-actions">
              <Button
                variant="outline"
                disabled={exportCsv.isPending}
                onClick={() => exportCsv.mutate(range)}
              >
                {exportCsv.isPending ? 'Đang tải…' : 'Tải Excel'}
              </Button>
              <IconActionButton
                action="reload"
                label="Tải lại doanh số"
                disabled={sales.isFetching}
                onClick={() => sales.refetch()}
              />
            </div>
          </div>
          {exportCsv.isError && <p role="alert">{exportCsv.error.message}</p>}
          <form
            className="business-inline seasonal-filter-form"
            onSubmit={(event) => {
              event.preventDefault();
              setRange({ from, to });
              forecast.reset();
            }}
          >
            <div className="seasonal-filter-fields">
              <label className="seasonal-date-label" htmlFor="seasonal-from">
                <span>Từ ngày</span>
                <VietnamDateInput
                  id="seasonal-from"
                  label="Từ ngày"
                  value={from}
                  max={to < vietnamDate() ? to : vietnamDate()}
                  onValueChange={setFrom}
                  required
                />
              </label>
              <label className="seasonal-date-label" htmlFor="seasonal-to">
                <span>Đến ngày</span>
                <VietnamDateInput
                  id="seasonal-to"
                  label="Đến ngày"
                  value={to}
                  min={from}
                  max={vietnamDate()}
                  onValueChange={setTo}
                  required
                />
              </label>
            </div>
            <Button type="submit" className="seasonal-submit-btn">
              Áp dụng khoảng ngày
            </Button>
          </form>
          <p className="finance-muted">
            Đang dùng lịch sử {displayVietnamDate(range.from)} – {displayVietnamDate(range.to)}.
            {rangeChanged && ' Bấm Áp dụng khoảng ngày để dùng khoảng ngày mới.'}
          </p>
          {sales.isPending ? (
            <p role="status">Đang tải số liệu…</p>
          ) : sales.isError ? (
            <p role="alert">{sales.error.message}</p>
          ) : (
            sales.data && (
              <>
                <div className="business-facts">
                  <div>
                    <span>Hóa đơn</span>
                    <strong>{sales.data.totalInvoices}</strong>
                  </div>
                  <div>
                    <span>Số bó đã bán</span>
                    <strong>{sales.data.totalUnits}</strong>
                  </div>
                </div>
                {(sales.data.products ?? []).length ? (
                  <details className="seasonal-sales-details">
                    <summary>Xem doanh số từng mẫu</summary>
                    <div className="business-table-scroll">
                      <table className="business-table">
                        <thead>
                          <tr>
                            <th>Mẫu hoa</th>
                            <th>Hóa đơn</th>
                            <th>Số bó</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(sales.data.products ?? []).map((item) => (
                            <tr key={item.productId}>
                              <td>{item.name}</td>
                              <td>{item.totalInvoices}</td>
                              <td>{item.totalUnits}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                ) : (
                  <p>Chưa có giao dịch trong khoảng ngày này.</p>
                )}
              </>
            )
          )}
        </section>
        <section className="business-panel seasonal-forecast-panel">
          <h2>Dự báo số bó bán theo tháng</h2>
          <p className="finance-muted">
            Chọn tháng bạn muốn lên kế hoạch. Số dự báo là ước tính cho cả tháng.
          </p>
          <div className="business-inline seasonal-forecast-form">
            <label className="seasonal-date-label" htmlFor="seasonal-month">
              <span>Tháng dự báo</span>
              <VietnamDateInput
                id="seasonal-month"
                label="Tháng dự báo"
                kind="month"
                value={forecastMonth}
                min={minTarget}
                required
                showToday={false}
                onValueChange={(value) => {
                  setTarget(value);
                  forecast.reset();
                }}
              />
            </label>
            <Button
              className="seasonal-submit-btn"
              disabled={forecast.isPending || sales.isPending || rangeChanged || !forecastMonth}
              onClick={() => forecast.mutate()}
            >
              {forecast.isPending ? 'Đang tính…' : 'Tính dự báo'}
            </Button>
          </div>
          {forecast.isError && (
            <p role="alert">
              {forecast.error.name === 'TimeoutError'
                ? 'Dự báo mất nhiều thời gian hơn dự kiến. Bạn có thể xem gợi ý theo dịp hoặc thử tính lại.'
                : forecast.error.message}
            </p>
          )}
          {forecast.isPending && <p role="status">Đang tạo dự báo…</p>}
          {forecast.data && (
            <>
              <p>
                Dự kiến bán trong kỳ {displayVietnamDate(forecast.data.forecastStart)} –{' '}
                {displayVietnamDate(forecast.data.forecastEnd)}
              </p>
              {forecast.data.products.some(
                (item) => item.modelStatus === 'SERVICE_UNAVAILABLE',
              ) && (
                <p role="status">
                  Tạm thời chưa tính được dự báo. Bạn vẫn xem được số đã bán cùng tháng và gợi ý
                  theo dịp bên dưới.
                </p>
              )}
              {warnings.length > 0 && (
                <details className="seasonal-forecast-notes">
                  <summary>Điều kiện và giới hạn dự báo</summary>
                  {warnings.map((warning) => (
                    <p key={warning}>{warning}</p>
                  ))}
                </details>
              )}
              {forecast.data.products.length > 0 ? (
                <ul className="seasonal-result-list" aria-label="Dự báo theo mẫu hoa">
                  {forecast.data.products.map((item) => {
                    const display = forecastDisplay(item, forecast.data.warnings ?? []);
                    const equation = forecastEquation(item);
                    const reference =
                      item.forecastUnits == null
                        ? historicalReference(
                            comparisonMonths.map((month, index) => {
                              const result = forecastComparisons.data?.[index];
                              if (
                                !month.covered ||
                                month.partial ||
                                (item.availableSince && item.availableSince > month.from) ||
                                result?.status !== 'fulfilled'
                              )
                                return undefined;
                              const sale = result.value?.products?.find(
                                (s) => s.productId === item.productId,
                              );
                              return sale?.totalUnits == null ? undefined : Number(sale.totalUnits);
                            }),
                          )
                        : null;
                    return (
                      <li key={item.productId}>
                        <div className="seasonal-result-top">
                          <div>
                            <h3>{item.name}</h3>
                            <p className="finance-muted">
                              Lịch sử · {item.observedUnits} bó đã bán · {item.observedInvoiceCount}{' '}
                              hóa đơn
                            </p>
                          </div>
                          <div className="seasonal-result-estimate">
                            <span>{reference?.label ?? 'Dự kiến bán'}</span>
                            <strong>
                              {item.forecastUnits == null
                                ? reference
                                  ? reference.value + ' bó'
                                  : display.emptyLabel
                                : `≈ ${Math.round(Number(item.forecastUnits)).toLocaleString('vi-VN')} bó`}
                            </strong>
                          </div>
                        </div>
                        {reference && (
                          <p className="finance-muted">
                            {display.emptyLabel}. Số trên là lịch sử bán hàng, chưa phải dự báo.{' '}
                            {reference.detail} Hãy kiểm tra tồn kho và đơn đã nhận trước khi làm
                            thêm.
                          </p>
                        )}
                        <details className="forecast-explanation">
                          <summary>Vì sao có kết quả này?</summary>
                          <p>
                            Dữ liệu dùng để dự báo từ {displayVietnamDate(historyStart)} đến{' '}
                            {displayVietnamDate(historyEnd)}. Mẫu này bán được {item.observedUnits}{' '}
                            bó trong {item.observedInvoiceCount} đơn trong kỳ.
                          </p>
                          {comparisonMonths.map((month, index) => {
                            const comparison = forecastComparisons.data?.[index];
                            const product =
                              comparison?.status === 'fulfilled'
                                ? comparison.value?.products?.find(
                                    (sale) => sale.productId === item.productId,
                                  )
                                : undefined;
                            const salesLabel = !month.covered
                              ? 'Ngoài kỳ dữ liệu đã chọn'
                              : item.availableSince && item.availableSince > month.to
                                ? 'Mẫu chưa có trong danh mục'
                                : !comparison
                                  ? 'Đang tải số bán…'
                                  : comparison.status === 'rejected'
                                    ? 'Chưa tải được số bán'
                                    : `${product?.totalUnits ?? 0} bó · ${product?.totalInvoices ?? 0} đơn`;
                            return (
                              <p key={month.label}>
                                <strong>{month.label}</strong> · {salesLabel}
                                {month.covered && month.partial && (
                                  <>
                                    {' '}
                                    ({displayVietnamDate(month.from)} đến{' '}
                                    {displayVietnamDate(month.to)})
                                  </>
                                )}
                              </p>
                            );
                          })}
                          {item.forecastUnits == null ? (
                            <p>
                              {display.emptyLabel === 'Chưa đủ dữ liệu'
                                ? 'Mẫu này cần ít nhất 70 ngày theo dõi và 10 ngày có đơn. Bạn có thể chọn khoảng lịch sử dài hơn hoặc xem gợi ý bán theo dịp.'
                                : 'Bạn có thể thử lại sau hoặc xem gợi ý bán theo dịp bên dưới.'}
                            </p>
                          ) : (
                            <>
                              <p>
                                Số đơn dự kiến cả tháng = tổng số đơn ước tính của từng ngày.
                                {item.modelStatus === 'WEEKDAY_BASELINE'
                                  ? ' Mỗi ngày lấy số đơn trung bình của cùng thứ trong lịch sử.'
                                  : item.modelStatus === 'POISSON_REGRESSION'
                                    ? ' Hệ thống ước tính theo lịch bán hàng, gồm thứ trong tuần, tháng và dịp lễ.'
                                    : ''}
                              </p>
                              <p>
                                <strong>Công thức:</strong> Số bó dự kiến = số đơn dự kiến × (số bó
                                đã bán ÷ số đơn đã bán).
                              </p>
                              {equation && (
                                <p>
                                  <strong>{equation}</strong>
                                </p>
                              )}
                              <p>
                                Số trên thẻ được làm tròn đến bó gần nhất để tham khảo khi chuẩn bị
                                hàng. Số bán cùng tháng các năm trước giúp đối chiếu với lịch sử.
                              </p>
                            </>
                          )}
                        </details>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p>Chưa có mẫu hoa để dự báo.</p>
              )}
            </>
          )}
          <section className="seasonal-selling-ideas" aria-labelledby="seasonal-selling-title">
            <h3 id="seasonal-selling-title">Gợi ý bán theo dịp</h3>
            {advice.isPending ? (
              <p role="status">Đang xem dịp trong tháng đã chọn…</p>
            ) : advice.data?.length ? (
              <>
                <p className="finance-muted">
                  Ý tưởng dựa trên lịch và mẫu đang bán của shop. Có thể thử đặt trước để đo mức
                  quan tâm của khách.
                </p>
                <ul>
                  {advice.data.map((idea) => (
                    <li key={idea.occasion}>
                      <h4>
                        {idea.occasion}
                        {idea.date && (
                          <time dateTime={idea.date}>{displayVietnamDate(idea.date)}</time>
                        )}
                      </h4>
                      <p>{idea.offer}</p>
                      <p>{idea.nextStep}</p>
                      {idea.matchingProducts.length > 0 && (
                        <p className="finance-muted">
                          <strong>Mẫu phù hợp trong shop</strong> ·{' '}
                          {idea.matchingProducts.join(', ')}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p>
                  Thử đăng một bó gọn và một mẫu kèm thiệp, rồi dùng lượt hỏi và đơn đặt trước để
                  chọn mẫu làm thêm.
                </p>
                {advice.isError && (
                  <Button
                    variant="outline"
                    disabled={advice.isFetching}
                    onClick={() => void advice.refetch()}
                  >
                    Thử lại gợi ý theo tháng
                  </Button>
                )}
              </>
            )}
          </section>
        </section>
      </div>
    </RefreshRegion>
  );
}
