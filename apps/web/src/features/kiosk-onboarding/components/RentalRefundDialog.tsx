import { useState } from 'react';
import { Button } from '@florabot/ui';
import { Modal } from '@/shared/components/Modal';
import { ApiError } from '@/shared/lib/api';
import type { KioskApplicationResponse } from '../../installations/installations.types';
import { PayoutAccountFields } from './PayoutAccountFields';

type RefundDestination = {
  bankName: string;
  bankHolder: string;
  bankAccountNumber: string;
  contactPhone: string;
};

export function RentalRefundDialog({
  mode,
  application,
  additional,
  onClose,
  onSubmit,
}: {
  mode: 'cancel' | 'destination';
  application: KioskApplicationResponse;
  additional: boolean;
  onClose: () => void;
  onSubmit: (payload: { reason?: string } & Partial<RefundDestination>) => Promise<void>;
}) {
  const cancelling = mode === 'cancel';
  const paid = application.status === 'PAID_REVIEW';
  const needsDestination = !cancelling || (additional && paid);
  const [reason, setReason] = useState('');
  const [bankName, setBankName] = useState(application.bankName ?? '');
  const [bankHolder, setBankHolder] = useState(application.bankHolder ?? '');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [contactPhone, setContactPhone] = useState(application.phone ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const destination = {
      bankName: bankName.trim(),
      bankHolder: bankHolder.trim(),
      bankAccountNumber: bankAccountNumber.trim(),
      contactPhone: contactPhone.trim(),
    };
    if (cancelling && !reason.trim()) {
      setError('Vui lòng nhập lý do hủy hồ sơ.');
      return;
    }
    if (needsDestination) {
      if (!destination.bankName || !destination.bankHolder) {
        setError('Chọn ngân hàng và nhập tên chủ tài khoản.');
        return;
      }
      if (!/^[A-Za-z0-9]{4,34}$/.test(destination.bankAccountNumber)) {
        setError('Số tài khoản phải có từ 4 đến 34 ký tự chữ hoặc số.');
        return;
      }
      if (!/^(?:0|\+84)[35789][0-9]{8}$/.test(destination.contactPhone)) {
        setError('Nhập số điện thoại di động Việt Nam hợp lệ, bắt đầu bằng 0 hoặc +84.');
        return;
      }
    }
    setPending(true);
    setError('');
    try {
      await onSubmit({
        ...(cancelling ? { reason: reason.trim() } : {}),
        ...(needsDestination ? destination : {}),
      });
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.status === 409
          ? 'Hồ sơ đã đổi trạng thái hoặc đã được phê duyệt. Đóng cửa sổ và tải lại hồ sơ để kiểm tra.'
          : 'Chưa lưu được yêu cầu. Vui lòng kiểm tra thông tin và thử lại.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      open
      size={needsDestination ? 'md' : 'sm'}
      title={cancelling ? 'Xác nhận hủy hồ sơ thuê kiosk' : 'Tài khoản nhận hoàn phí'}
      description={
        !cancelling
          ? 'Bạn có thể gửi hoặc sửa thông tin trước khi Quản trị viên phê duyệt hoàn phí.'
          : paid
            ? 'Hồ sơ đã thanh toán. Sau khi hủy, Quản trị viên sẽ xử lý hoàn phí.'
            : 'Hồ sơ chưa thanh toán. Sau khi hủy, bạn có thể chọn một kiosk khác.'
      }
      onClose={onClose}
      closeDisabled={pending}
    >
      <form className="kiosk-application-form rental-refund-form" onSubmit={submit} noValidate>
        {cancelling && (
          <div className="kiosk-form-field">
            <label htmlFor="cancel-reason">Lý do hủy (bắt buộc):</label>
            <textarea
              id="cancel-reason"
              rows={3}
              maxLength={500}
              placeholder="Ví dụ: Thay đổi kế hoạch mở điểm bán"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
            />
          </div>
        )}
        {needsDestination && (
          <>
            <PayoutAccountFields
              bankName={bankName}
              onBankNameChange={setBankName}
              bankHolder={bankHolder}
              onBankHolderChange={setBankHolder}
              bankAccountNumber={bankAccountNumber}
              onBankAccountNumberChange={setBankAccountNumber}
            />
            <div className="kiosk-form-field">
              <label htmlFor="refund-contact-phone">Số điện thoại liên hệ</label>
              <input
                id="refund-contact-phone"
                required
                type="tel"
                autoComplete="tel"
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
              />
            </div>
          </>
        )}
        {error && (
          <p className="kiosk-field-error-banner" role="alert">
            {error}
          </p>
        )}
        <div className="kiosk-modal-actions">
          <Button
            type="button"
            variant="outline"
            className="rental-refund-cancel-btn"
            onClick={onClose}
            disabled={pending}
          >
            {cancelling ? 'Giữ lại hồ sơ' : 'Đóng'}
          </Button>
          <Button
            type="submit"
            className={cancelling ? 'rental-refund-danger-btn' : undefined}
            disabled={pending}
          >
            {pending ? 'Đang gửi…' : cancelling ? 'Xác nhận hủy' : 'Lưu thông tin'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
