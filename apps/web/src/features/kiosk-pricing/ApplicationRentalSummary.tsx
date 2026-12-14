import type { KioskApplicationResponse } from '../installations/installations.types';
import { rentalMoney } from './kiosk-pricing';

export function rentalAllocation(
  app: Pick<
    KioskApplicationResponse,
    'walkInSlots' | 'preorderSlots' | 'totalSlots' | 'pricingMode' | 'packageName'
  >,
) {
  return ['SLOT_PRICING', 'KIOSK_FIXED'].includes(String(app.pricingMode))
    ? `${app.totalSlots} ô tủ (${app.walkInSlots ?? 0} bán sẵn · ${app.preorderSlots ?? 0} đặt trước)`
    : `${app.packageName} · ${app.totalSlots} ô`;
}

type ApplicationWithUniformPrice = KioskApplicationResponse & {
  annualSlotPrice?: number | null;
};

function getPaymentStatusLine(status: KioskApplicationResponse['status']): {
  text: string;
  tone: 'success' | 'warning' | 'neutral';
} {
  if (status === 'AWAITING_PAYMENT') {
    return { text: 'Chưa thanh toán', tone: 'warning' };
  }
  if (status === 'REFUND_PENDING') {
    return { text: 'Đang hoàn phí', tone: 'warning' };
  }
  if (status === 'REFUNDED') {
    return { text: 'Đã hoàn phí', tone: 'neutral' };
  }
  if (status === 'CANCELLED' || status === 'REJECTED') {
    return { text: 'Đã đóng', tone: 'neutral' };
  }
  return { text: 'Đã thanh toán', tone: 'success' };
}

export function ApplicationRentalSummary({
  application: app,
}: {
  application: ApplicationWithUniformPrice;
}) {
  const unitPrice = app.annualSlotPrice ?? app.walkInAnnualPrice ?? app.preorderAnnualPrice ?? null;
  const paymentLine = getPaymentStatusLine(app.status);
  const isSlotBreakdown = ['SLOT_PRICING', 'KIOSK_FIXED'].includes(String(app.pricingMode));
  const isRefundState = app.status === 'REFUND_PENDING' || app.status === 'REFUNDED';
  const isInactiveLease = isRefundState || app.status === 'CANCELLED' || app.status === 'REJECTED';

  return (
    <div className="ue-receipt-summary" aria-label="Tóm tắt gói thuê">
      <h3 className="ue-receipt-heading">Tóm tắt gói thuê</h3>

      <dl className="ue-receipt-rows">
        <div className="ue-receipt-row">
          <dt>Quy mô tủ</dt>
          <dd className="ue-receipt-stack kiosk-summary-tabular">
            <span className="ue-receipt-primary">
              {isSlotBreakdown
                ? `${app.totalSlots} ô tủ`
                : `${app.packageName} · ${app.totalSlots} ô`}
            </span>
            {isSlotBreakdown && (
              <span className="ue-receipt-sub">
                {app.walkInSlots ?? 0} bán sẵn, {app.preorderSlots ?? 0} đặt trước
              </span>
            )}
          </dd>
        </div>

        {app.pricingMode === 'SLOT_PRICING' && (
          <div className="ue-receipt-row">
            <dt>Đơn giá</dt>
            <dd className="kiosk-summary-tabular">
              {unitPrice == null ? '—' : `${rentalMoney(unitPrice)}/ô/năm`}
            </dd>
          </div>
        )}

        {!isInactiveLease && (
          <div className="ue-receipt-row">
            <dt>Thời hạn</dt>
            <dd>12 tháng từ bàn giao</dd>
          </div>
        )}

        <div className="ue-receipt-row">
          <dt>Thanh toán</dt>
          <dd className={`ue-receipt-status ue-receipt-status--${paymentLine.tone}`}>
            {paymentLine.text}
          </dd>
        </div>
      </dl>

      <div className="ue-receipt-total">
        <span>{isRefundState ? 'Số tiền hoàn' : 'Tổng phí thuê'}</span>
        <strong className="kiosk-summary-tabular">
          {isRefundState ? rentalMoney(app.annualFee) : `${rentalMoney(app.annualFee)}/năm`}
        </strong>
      </div>
    </div>
  );
}
