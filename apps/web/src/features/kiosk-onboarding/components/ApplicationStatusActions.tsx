import {
  Button,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  Clock,
  Wrench,
} from '@florabot/ui';
import type { KioskApplicationResponse } from '../../installations/installations.types';
import { formatDateVN } from '../../installations/installations.utils';

interface ApplicationStatusActionsProps {
  appData: KioskApplicationResponse;
  onEditRefundDestination?: () => void;
}

export function ApplicationStatusActions({
  appData,
  onEditRefundDestination,
}: ApplicationStatusActionsProps) {
  if (appData.status === 'PAID_REVIEW' || appData.status === 'UNDER_REVIEW') {
    return (
      <div className="status-action-box ue-focus-box" data-action="paid-review">
        <div className="ue-focus-head">
          <span className="ue-focus-icon ue-focus-icon--accent" aria-hidden="true">
            <CheckCircle2 size={18} />
          </span>
          <div className="ue-focus-copy">
            <h3>Đã nhận phí thuê</h3>
            <p>
              Quản lý sẽ gọi <strong className="kiosk-summary-tabular">{appData.phone}</strong> để
              xác nhận điểm đặt và hẹn lịch lắp đặt.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (appData.status === 'CONFIRMED') {
    return (
      <div className="status-action-box ue-focus-box" data-action="confirmed">
        <div className="ue-focus-head">
          <span className="ue-focus-icon ue-focus-icon--accent" aria-hidden="true">
            <CalendarDays size={18} />
          </span>
          <div className="ue-focus-copy">
            <h3>Đã xác nhận điểm đặt</h3>
            <p>Quản lý đang phân công tủ và kỹ thuật viên. Lịch hẹn sẽ hiển thị tại đây.</p>
          </div>
        </div>
      </div>
    );
  }

  if (appData.status === 'SCHEDULED') {
    return (
      <div className="status-action-box ue-focus-box" data-action="scheduled">
        <div className="ue-focus-head">
          <span className="ue-focus-icon ue-focus-icon--accent" aria-hidden="true">
            <CalendarDays size={18} />
          </span>
          <div className="ue-focus-copy">
            <h3>Lịch lắp đặt</h3>
          </div>
        </div>
        <dl className="ue-schedule-grid">
          <div>
            <dt>Ngày hẹn</dt>
            <dd className="kiosk-summary-tabular">
              <strong>{formatDateVN(appData.scheduledDate)}</strong>
            </dd>
          </div>
          <div>
            <dt>Khung giờ</dt>
            <dd>
              <strong>{appData.timeWindow || 'Trong giờ hành chính'}</strong>
            </dd>
          </div>
          <div>
            <dt>Mã tủ</dt>
            <dd>{appData.assignedKioskCode || 'Đang cấp phát'}</dd>
          </div>
          <div>
            <dt>Kỹ thuật viên</dt>
            <dd>{appData.assignedTechnicianName || 'Kỹ thuật viên FloraBot'}</dd>
          </div>
        </dl>
        <p className="ue-schedule-note">Vui lòng chuẩn bị nguồn điện tại điểm lắp trước giờ hẹn.</p>
      </div>
    );
  }

  if (appData.status === 'INSTALLING') {
    return (
      <div className="status-action-box ue-focus-box" data-action="installing">
        <div className="ue-focus-head">
          <span className="ue-focus-icon" aria-hidden="true">
            <Wrench size={18} />
          </span>
          <div className="ue-focus-copy">
            <h3>Đang lắp đặt tại điểm</h3>
            <p>Kỹ thuật viên đang kiểm tra cảm biến, kết nối tủ và cập nhật ảnh hiện trường.</p>
          </div>
        </div>
        {appData.reworkReason && (
          <div role="alert" className="kiosk-field-error-banner">
            <CircleAlert size={18} aria-hidden="true" />
            <div>
              <strong>Yêu cầu kiểm tra lại:</strong>
              <p>{appData.reworkReason}</p>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (appData.status === 'AWAITING_HANDOVER') {
    return (
      <div className="status-action-box ue-focus-box" data-action="handover">
        <div className="ue-focus-head">
          <span className="ue-focus-icon ue-focus-icon--accent" aria-hidden="true">
            <ClipboardCheck size={18} />
          </span>
          <div className="ue-focus-copy">
            <h3>Chờ nghiệm thu bàn giao</h3>
            <p>Kỹ thuật viên đã hoàn tất. Quản lý đang kiểm tra để kích hoạt shop của bạn.</p>
          </div>
        </div>
      </div>
    );
  }

  if (appData.status === 'REFUND_PENDING') {
    const hasDestination = Boolean(
      appData.bankName && appData.bankHolder && appData.bankAccountSuffix,
    );
    return (
      <div
        className="status-action-box ue-focus-box ue-focus-box--warning ue-focus-box--inline-action"
        data-action="refund-pending"
      >
        <div className="ue-focus-head">
          <span className="ue-focus-icon ue-focus-icon--warning" aria-hidden="true">
            <Clock size={18} />
          </span>
          <div className="ue-focus-copy">
            <h3>Đang xử lý hoàn tiền</h3>
            <p>
              {onEditRefundDestination
                ? 'Tiền hoàn sử dụng số điện thoại và tài khoản ngân hàng trong hồ sơ cá nhân của bạn tại thời điểm quản lý duyệt. Kiểm tra hồ sơ để tránh chậm hoàn tiền.'
                : hasDestination
                  ? `Tài khoản nhận hoàn: ${appData.bankName} · ••••${appData.bankAccountSuffix} (${appData.bankHolder})`
                  : 'Liên hệ quản lý vận hành để kiểm tra thông tin nhận hoàn trong hồ sơ thuê.'}
            </p>
          </div>
        </div>
        {onEditRefundDestination && (
          <div className="ue-focus-action">
            <Button
              variant={hasDestination ? 'outline' : 'default'}
              className="ue-focus-btn"
              onClick={onEditRefundDestination}
            >
              Cập nhật hồ sơ cá nhân
            </Button>
          </div>
        )}
      </div>
    );
  }

  return null;
}
