import { Banknote, Button, CircleAlert, RefreshCw } from '@florabot/ui';

interface PaymentActionsProps {
  annualFee: number | string;
  paymentLinkError: string;
  isGeneratingLink: boolean;
  isReconciling: boolean;
  onGenerateLink: () => void;
  onReconcile: () => void;
}

export function PaymentActions({
  paymentLinkError,
  isGeneratingLink,
  isReconciling,
  onGenerateLink,
  onReconcile,
}: PaymentActionsProps) {
  return (
    <div className="status-action-box ue-focus-box ue-payment-box" data-action="payment">
      <div className="ue-focus-head">
        <span className="ue-focus-icon ue-focus-icon--accent" aria-hidden="true">
          <Banknote size={18} />
        </span>
        <div className="ue-focus-copy">
          <h3>Thanh toán phí thuê kiosk</h3>
          <p>Hồ sơ đã gửi. Thanh toán để FloraBot tiếp tục xử lý.</p>
        </div>
      </div>

      {paymentLinkError && (
        <div role="alert" className="kiosk-field-error-banner ue-payment-error">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{paymentLinkError}</span>
        </div>
      )}

      <div className="action-buttons-row ue-payment-actions">
        <Button onClick={onGenerateLink} disabled={isGeneratingLink} className="ue-payment-btn">
          <Banknote size={16} aria-hidden="true" />
          {isGeneratingLink ? 'Đang tải mã QR…' : 'Thanh toán phí thuê'}
        </Button>
        <Button
          variant="outline"
          onClick={onReconcile}
          disabled={isReconciling}
          className="ue-payment-btn ue-payment-btn--secondary"
        >
          <RefreshCw className={isReconciling ? 'kiosk-spin' : ''} size={16} aria-hidden="true" />
          Kiểm tra trạng thái
        </Button>
      </div>

      <p className="ue-payment-note">
        Quét VietQR bằng ứng dụng ngân hàng. Hệ thống cập nhật hồ sơ sau khi ghi nhận thanh toán.
      </p>
    </div>
  );
}
