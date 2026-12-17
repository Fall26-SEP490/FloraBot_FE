import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { request } from '@/shared/lib/api';
import { Banknote, Button, CircleAlert, RefreshCw } from '@florabot/ui';

interface PaymentActionsProps {
  annualFee: number | string;
  applicationId?: string;
  paymentLinkError: string;
  isGeneratingLink: boolean;
  isReconciling: boolean;
  onGenerateLink: () => void;
  onReconcile: () => void;
}

export function PaymentActions({
  applicationId,
  paymentLinkError,
  isGeneratingLink,
  isReconciling,
  onGenerateLink,
  onReconcile,
}: PaymentActionsProps) {
  const [now, setNow] = useState(() => Date.now());
  const rental = useQuery({
    queryKey: ['rental-deadline', applicationId],
    queryFn: () =>
      request<{ requests?: { applicationId?: string; deadline?: string; state: string }[] }>(
        '/kiosk-rentals',
      ),
    enabled: !!applicationId,
    refetchInterval: 30000,
  });
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const booking = rental.data?.requests?.find((r) => r.applicationId === applicationId);
  const expired =
    !!booking &&
    (booking.state === 'EXPIRED' ||
      (!!booking.deadline && new Date(booking.deadline).getTime() <= now));
  return (
    <div className="status-action-box ue-focus-box ue-payment-box" data-action="payment">
      <div className="ue-focus-head">
        <span className="ue-focus-icon ue-focus-icon--accent" aria-hidden="true">
          <Banknote size={18} />
        </span>
        <div className="ue-focus-copy">
          <h3>Thanh toán phí thuê kiosk</h3>
          <p>
            {expired
              ? 'Đã hết thời gian giữ tủ. Kiểm tra lại trạng thái hồ sơ.'
              : booking
                ? 'Hồ sơ đã được duyệt. Thanh toán trong thời gian giữ tủ.'
                : 'Thanh toán phí đã chốt trong hồ sơ thuê.'}
          </p>
          {booking?.deadline && (
            <p>
              Hạn thanh toán{' '}
              <time dateTime={booking.deadline}>
                {new Date(booking.deadline).toLocaleString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                }) + ' (giờ Việt Nam)'}
              </time>
            </p>
          )}
        </div>
      </div>

      {paymentLinkError && (
        <div role="alert" className="kiosk-field-error-banner ue-payment-error">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{paymentLinkError}</span>
        </div>
      )}

      <div className="action-buttons-row ue-payment-actions">
        <Button
          onClick={onGenerateLink}
          disabled={isGeneratingLink || expired}
          className="ue-payment-btn"
        >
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
