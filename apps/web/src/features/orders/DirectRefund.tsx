import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { Modal } from '@/shared/components/Modal';
import { ApiError, request, queryClient } from '@/shared/lib/api';
import { money } from './orders.utils';

export function DirectRefund({
  sellerId,
  orderId,
  code,
}: {
  sellerId: string;
  orderId: string;
  code: string;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const valid =
    /^[1-9]\d*$/.test(amount) &&
    Number.isSafeInteger(Number(amount)) &&
    reason.trim().length >= 5 &&
    reason.length <= 500;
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
        {create.isSuccess || uncertain ? 'Kiểm tra yêu cầu hoàn tiền' : 'Tạo yêu cầu hoàn tiền'}
      </Button>
      {open && (
        <Modal
          open
          size="sm"
          title={'Hoàn tiền đơn ' + code}
          onClose={() => setOpen(false)}
          closeDisabled={create.isPending}
        >
          {create.isSuccess ? (
            <p role="status">
              Đã tạo yêu cầu. Khách cung cấp tài khoản qua hóa đơn điện tử. Vào mục Hoàn tiền để xem
              thông tin và gửi chứng từ sau khi chuyển khoản.
            </p>
          ) : uncertain ? (
            <p role="alert">Chưa rõ kết quả. Kiểm tra danh sách hoàn tiền trước khi tạo lại.</p>
          ) : (
            <div style={{ display: 'grid', gap: 16 }}>
              <p>
                Áp dụng cho đơn thanh toán trực tiếp cho shop. Shop tự chuyển khoản sau khi khách
                cung cấp tài khoản qua hóa đơn điện tử.
              </p>
              <label>
                Số tiền (đồng)
                <input
                  inputMode="numeric"
                  value={amount}
                  disabled={create.isPending}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setConfirmed(false);
                  }}
                />
              </label>
              <label>
                Lý do hoàn tiền (5–500 ký tự)
                <input
                  maxLength={500}
                  value={reason}
                  disabled={create.isPending}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setConfirmed(false);
                  }}
                />
              </label>
              {valid && (
                <label>
                  <input
                    type="checkbox"
                    disabled={create.isPending}
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />{' '}
                  Xác nhận yêu cầu hoàn {money(Number(amount))} cho đơn {code}
                </label>
              )}
              {create.error && <p role="alert">{create.error.message}</p>}
              <Button
                disabled={!valid || !confirmed || create.isPending}
                onClick={() => create.mutate()}
              >
                Tạo yêu cầu
              </Button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
