import { Button, CheckCircle2, CircleAlert } from '@florabot/ui';
import type { KioskApplicationResponse } from '../../installations/installations.types';

interface ApplicationStatusActionsProps {
  appData: KioskApplicationResponse;
  onEditRefundDestination?: () => void;
}

export function ApplicationStatusActions({
  appData,
  onEditRefundDestination,
}: ApplicationStatusActionsProps) {
  if (appData.status === 'PAID_REVIEW') {
    return (
      <div className="status-action-box" data-action="paid-review">
        <h3>
          <CheckCircle2 className="payos-confirmed-icon" size={18} aria-hidden="true" />
          Đã nhận phí thuê
        </h3>
        <p>
          Đã nhận {Number(appData.annualFee).toLocaleString('vi-VN')} đ. Quản lý vận hành sẽ gọi{' '}
          <strong>{appData.phone}</strong> để xác nhận địa điểm và hẹn lắp đặt.
        </p>
        <p className="kiosk-help-text">Lịch hẹn sẽ hiển thị tại đây khi quản lý xác nhận.</p>
        <p className="kiosk-help-text">
          Nếu thay đổi kế hoạch, bạn có thể hủy hồ sơ và gửi yêu cầu hoàn phí.
        </p>
      </div>
    );
  }

  if (appData.status === 'SCHEDULED') {
    return (
      <div className="status-action-box" data-action="scheduled">
        <h3>Lịch lắp đặt đã được ấn định</h3>
        <dl className="kiosk-detail-list">
          <div>
            <dt>Ngày dự kiến:</dt>
            <dd>
              <strong>{appData.scheduledDate || 'Đang cập nhật'}</strong>
            </dd>
          </div>
          <div>
            <dt>Khung giờ:</dt>
            <dd>
              <strong>{appData.timeWindow || 'Trong giờ hành chính'}</strong>
            </dd>
          </div>
          <div>
            <dt>Mã tủ phân bổ:</dt>
            <dd>
              <code>{appData.assignedKioskCode || 'Đang cấp phát'}</code>
            </dd>
          </div>
          <div>
            <dt>Kỹ thuật viên phụ trách:</dt>
            <dd>{appData.assignedTechnicianName || 'Kỹ thuật viên FloraBot'}</dd>
          </div>
        </dl>
        <p className="kiosk-help-text">
          Kỹ thuật viên sẽ liên hệ trước khi đến địa chỉ lắp đặt. Vui lòng đảm bảo điểm đặt có nguồn
          điện khả dụng.
        </p>
      </div>
    );
  }

  if (appData.status === 'INSTALLING') {
    return (
      <div className="status-action-box" data-action="installing">
        <h3>Kỹ thuật viên đang tiến hành lắp đặt</h3>
        <p>
          Kỹ thuật viên đang kiểm tra cảm biến cửa, kết nối tủ và tải lên hình ảnh minh chứng hiện
          trường.
        </p>
        {appData.reworkReason && (
          <div role="alert" className="kiosk-field-error-banner">
            <CircleAlert size={18} aria-hidden="true" />
            <div>
              <strong>Yêu cầu chỉnh sửa / kiểm tra lại từ quản lý:</strong>
              <p>{appData.reworkReason}</p>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (appData.status === 'AWAITING_HANDOVER') {
    return (
      <div className="status-action-box" data-action="handover">
        <h3>Đã hoàn tất lắp đặt - Chờ nghiệm thu bàn giao</h3>
        <p>
          Kỹ thuật viên đã nộp báo cáo hoàn thành cùng hình ảnh minh chứng. Quản lý vận hành đang
          kiểm tra hồ sơ để kích hoạt quyền Chủ shop và bắt đầu kỳ hạn 1 năm của bạn.
        </p>
      </div>
    );
  }

  if (appData.status === 'REFUND_PENDING') {
    const hasDestination = Boolean(
      appData.bankName && appData.bankHolder && appData.bankAccountSuffix,
    );
    return (
      <div className="status-action-box" data-action="refund-pending">
        <h3>
          {hasDestination || !onEditRefundDestination
            ? 'Đang xử lý hoàn tiền'
            : 'Cần bổ sung thông tin nhận hoàn'}
        </h3>
        <p>
          {hasDestination
            ? `Tài khoản nhận hoàn: ${appData.bankName} · ••••${appData.bankAccountSuffix} (${appData.bankHolder}).`
            : 'Quản trị viên cần thông tin tài khoản để duyệt và chuyển khoản hoàn phí.'}
        </p>
        {onEditRefundDestination && (
          <>
            {hasDestination && (
              <p className="kiosk-help-text">
                Bạn có thể cập nhật trước khi Quản trị viên phê duyệt.
              </p>
            )}
            <Button
              variant={hasDestination ? 'outline' : 'default'}
              onClick={onEditRefundDestination}
            >
              {hasDestination ? 'Cập nhật tài khoản nhận hoàn' : 'Bổ sung tài khoản nhận hoàn'}
            </Button>
          </>
        )}
      </div>
    );
  }

  return null;
}
