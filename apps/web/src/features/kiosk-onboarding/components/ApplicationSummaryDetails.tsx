import { RefundProfilePreview } from './RefundProfilePreview';
import { Boxes, ChevronDown, CreditCard, MapPin, Phone } from '@florabot/ui';
import type { KioskApplicationResponse } from '../../installations/installations.types';

interface ApplicationSummaryDetailsProps {
  appData: KioskApplicationResponse;
  summaryLabel?: string;
  showRefundNote?: boolean;
  className?: string;
  variant?: 'card' | 'collapsible';
  onEditRefundDestination?: () => void;
}

function formatEmailWithBreaks(email: string) {
  const [local, domain] = email.split('@');
  if (!domain) return email;
  return (
    <>
      {local}@<wbr />
      {domain}
    </>
  );
}

function SummaryRows({
  appData,
  showRefundNote,
  showCapacity,
  onEditRefundDestination,
}: {
  appData: KioskApplicationResponse;
  showRefundNote: boolean;
  showCapacity: boolean;
  onEditRefundDestination?: () => void;
}) {
  const hasRefundAccount = Boolean(
    appData.bankName && appData.bankHolder && appData.bankAccountSuffix,
  );

  return (
    <dl className="ue-detail-list">
      <div className="ue-detail-row">
        <span className="ue-detail-icon" aria-hidden="true">
          <MapPin size={18} />
        </span>
        <div className="ue-detail-body">
          <dt>Điểm lắp đặt</dt>
          <dd>
            <span className="ue-detail-primary">{appData.installationAddress}</span>
          </dd>
        </div>
      </div>

      <div className="ue-detail-row">
        <span className="ue-detail-icon" aria-hidden="true">
          <Phone size={18} />
        </span>
        <div className="ue-detail-body">
          <dt>Liên hệ</dt>
          <dd>
            {appData.phone?.trim() && (
              <a
                className="ue-detail-link kiosk-summary-tabular"
                href={`tel:${appData.phone.replace(/\s+/g, '')}`}
              >
                {appData.phone}
              </a>
            )}
            {appData.contactEmail?.trim() && (
              <a
                className="ue-detail-link ue-detail-secondary"
                href={`mailto:${appData.contactEmail}`}
              >
                {formatEmailWithBreaks(appData.contactEmail)}
              </a>
            )}
            {!appData.phone?.trim() && !appData.contactEmail?.trim() && 'Chưa cập nhật'}
          </dd>
        </div>
      </div>

      <div className="ue-detail-row">
        <span className="ue-detail-icon" aria-hidden="true">
          <CreditCard size={18} />
        </span>
        <div className="ue-detail-body">
          <dt>Tài khoản nhận hoàn phí</dt>
          <dd>
            {hasRefundAccount ? (
              <span className="ue-detail-primary kiosk-summary-tabular">
                {appData.bankName} (số cuối {appData.bankAccountSuffix}, {appData.bankHolder})
              </span>
            ) : onEditRefundDestination ? (
              <RefundProfilePreview />
            ) : (
              <span className="ue-detail-empty">Chưa cung cấp</span>
            )}
            {showRefundNote && !onEditRefundDestination && !hasRefundAccount && (
              <span className="ue-detail-secondary">Dùng khi cần chuyển khoản hoàn phí.</span>
            )}
          </dd>
        </div>
        {onEditRefundDestination && hasRefundAccount && (
          <button type="button" className="ue-pill-action" onClick={onEditRefundDestination}>
            {hasRefundAccount ? 'Cập nhật' : 'Bổ sung'}
          </button>
        )}
      </div>

      {showCapacity && (
        <div className="ue-detail-row">
          <span className="ue-detail-icon" aria-hidden="true">
            <Boxes size={18} />
          </span>
          <div className="ue-detail-body">
            <dt>Sức chứa kiosk</dt>
            <dd>
              <span className="ue-detail-primary kiosk-summary-tabular">
                {appData.totalSlots} ô tủ
              </span>
              {appData.walkInSlots != null && appData.preorderSlots != null && (
                <span className="ue-detail-secondary kiosk-summary-tabular">
                  {appData.walkInSlots} bán sẵn, {appData.preorderSlots} đặt trước
                </span>
              )}
            </dd>
          </div>
        </div>
      )}
    </dl>
  );
}

export function ApplicationSummaryDetails({
  appData,
  summaryLabel = 'Xem lại thông tin đã đăng ký trong hồ sơ',
  showRefundNote = true,
  className = '',
  variant = 'collapsible',
  onEditRefundDestination,
}: ApplicationSummaryDetailsProps) {
  if (variant === 'card') {
    return (
      <div className={`ue-details-section ${className}`.trim()}>
        <h3 className="ue-section-heading">Thông tin đăng ký</h3>
        <SummaryRows
          appData={appData}
          showRefundNote={showRefundNote}
          showCapacity={false}
          onEditRefundDestination={onEditRefundDestination}
        />
      </div>
    );
  }

  const detailsClass = className
    ? `kiosk-app-summary-details ${className}`
    : 'kiosk-app-summary-details';

  return (
    <details className={detailsClass}>
      <summary>
        <span className="kiosk-summary-trigger-text">{summaryLabel}</span>
        <ChevronDown className="kiosk-summary-chevron" size={18} aria-hidden="true" />
      </summary>
      <div className="ue-details-collapsible-body">
        <SummaryRows
          appData={appData}
          showRefundNote={showRefundNote}
          showCapacity={true}
          onEditRefundDestination={onEditRefundDestination}
        />
      </div>
    </details>
  );
}
