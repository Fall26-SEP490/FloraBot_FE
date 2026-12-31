import { useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './direct-refund.module.css';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { Modal } from '@/shared/components/Modal';
import { ApiError, request, queryClient } from '@/shared/lib/api';
import { money } from './orders.utils';

export function DirectRefund({
  sellerId,
  orderId,
  code,
  orderAmount,
}: {
  sellerId: string;
  orderId: string;
  code: string;
  orderAmount?: number;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const validAmount = /^[1-9]\d*$/.test(amount) && Number.isSafeInteger(Number(amount));
  const valid = validAmount && reason.trim().length >= 5 && reason.length <= 500;
  const create = useMutation({
    retry: false,
    mutationFn: () =>
      request(
        '/sellers/' + sellerId + '/refunds',
        { orderId, amount: Number(amount), reason: reason.trim() },
        false,
        'POST',
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['seller-refunds', sellerId] }),
  });
  const uncertain =
    create.isError &&
    (!(create.error instanceof ApiError) ||
      create.error.status >= 500 ||
      create.error.status === 0 ||
      create.error.status === 408);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {create.isSuccess || uncertain ? 'Kiểm tra yêu cầu' : 'Hoàn tiền'}
      </Button>
      {open &&
        createPortal(
          <Modal
            open
            size="md"
            className={styles.dialog}
            title="Tạo yêu cầu hoàn tiền"
            onClose={() => setOpen(false)}
            closeDisabled={create.isPending}
          >
            <div className={styles.summary}>
              <strong>Đơn {code}</strong>
              {orderAmount != null && (
                <span>
                  Giá trị đơn <strong>{money(orderAmount)}</strong>
                </span>
              )}
            </div>
            {create.isSuccess ? (
              <p role="status">
                Đã tạo yêu cầu. Khách cung cấp tài khoản qua hóa đơn điện tử. Vào mục Hoàn tiền để
                xem thông tin và gửi chứng từ sau khi chuyển khoản.
              </p>
            ) : uncertain ? (
              <p role="alert">Chưa rõ kết quả. Kiểm tra danh sách hoàn tiền trước khi tạo lại.</p>
            ) : (
              <div className={styles.fields}>
                <p>
                  Với đơn thanh toán trực tiếp cho shop, bạn tự chuyển khoản sau khi khách cung cấp
                  tài khoản trên biên nhận.
                </p>
                <label>
                  Số tiền hoàn (đồng)
                  <input
                    inputMode="numeric"
                    required
                    placeholder="Nhập số tiền cần hoàn"
                    aria-invalid={!!amount && !validAmount}
                    value={amount}
                    disabled={create.isPending}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setConfirmed(false);
                    }}
                  />
                  {amount && !validAmount && (
                    <small role="alert">Nhập số nguyên dương, không dùng dấu phân cách.</small>
                  )}
                </label>
                <label>
                  Lý do hoàn tiền (5–500 ký tự)
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    placeholder="Nhập lý do hoàn tiền"
                    maxLength={500}
                    value={reason}
                    disabled={create.isPending}
                    onChange={(e) => {
                      setReason(e.target.value.replace(/[\r\n]+/g, ' '));
                      setConfirmed(false);
                    }}
                  />
                </label>
                <label className={styles.confirm}>
                  <input
                    type="checkbox"
                    disabled={!valid || create.isPending}
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />{' '}
                  <span>
                    Tôi xác nhận yêu cầu hoàn{' '}
                    {validAmount ? <strong>{money(Number(amount))}</strong> : 'tiền'} cho đơn này.
                  </span>
                </label>
                {create.error && <p role="alert">{create.error.message}</p>}
                <div className={styles.actions}>
                  <Button
                    variant="outline"
                    disabled={create.isPending}
                    onClick={() => setOpen(false)}
                  >
                    Hủy
                  </Button>
                  <Button
                    disabled={!valid || !confirmed || create.isPending}
                    onClick={() => create.mutate()}
                  >
                    {create.isPending ? 'Đang gửi…' : 'Tạo yêu cầu'}
                  </Button>
                </div>
              </div>
            )}
          </Modal>,
          document.body,
        )}
    </>
  );
}
