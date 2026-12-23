import { useState, type FormEvent } from 'react';
import { Button } from '@florabot/ui';
import { ConfirmDialog } from '@/shared/components/Modal';
import { ApiError, request, queryClient } from '@/shared/lib/api';

interface PendingRefund {
  order: string;
  amount: number;
  reason: string;
  form: HTMLFormElement;
}

export default function ManualOrderRefund() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [uncertain, setUncertain] = useState(false),
    [notice, setNotice] = useState(''),
    [pendingRefund, setPendingRefund] = useState<PendingRefund | null>(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || uncertain) return;
    const form = e.currentTarget,
      values = new FormData(form);
    const order = String(values.get('order')).trim(),
      reason = String(values.get('reason')).trim(),
      amount = Number(values.get('amount'));
    if (
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(order) ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      reason.length < 5
    ) {
      setError('Kiểm tra mã đơn UUID, số tiền và lý do tối thiểu 5 ký tự.');
      return;
    }
    setError('');
    setPendingRefund({ order, amount, reason, form });
  }

  async function confirmCreate() {
    if (!pendingRefund || busy) return;
    const { order, amount, reason, form } = pendingRefund;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request('/operations/flows/admin_refund', {
        p_order: order,
        p_amount: amount,
        p_reason: reason,
      });
      form.reset();
      setNotice('Đã tạo khoản hoàn chờ duyệt.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa tạo được khoản hoàn.');
      setUncertain(!(cause instanceof ApiError) || cause.status >= 500);
    } finally {
      setBusy(false);
      setPendingRefund(null);
      await queryClient.invalidateQueries({ queryKey: ['operations-refunds'] });
    }
  }

  return (
    <>
      <details className="manual-refund">
        <summary>Tạo khoản hoàn cho đơn đã hoàn tất</summary>
        <p>
          Nhập mã đơn đầy đủ. Hệ thống kiểm tra trạng thái đơn và khoản hoàn đã tồn tại trước khi
          tạo.
        </p>
        <form onSubmit={submit}>
          <fieldset disabled={busy || uncertain}>
            <label>
              Mã đơn hàng UUID
              <input name="order" required />
            </label>
            <label>
              Số tiền hoàn (đ)
              <input name="amount" type="number" min={1} step={1} required />
            </label>
            <label>
              Lý do hoàn
              <textarea name="reason" required minLength={5} maxLength={1000} />
            </label>
            <Button type="submit">{busy ? 'Đang tạo…' : 'Tạo khoản hoàn'}</Button>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          {uncertain && (
            <p role="status">Tải lại danh sách và kiểm tra đơn trước khi tạo lại yêu cầu.</p>
          )}
        </form>
      </details>
      <ConfirmDialog
        open={!!pendingRefund}
        title="Tạo khoản hoàn thủ công?"
        description="Tạo khoản hoàn cho đơn đã hoàn tất? Khoản hoàn sẽ chờ phê duyệt."
        confirmLabel="Xác nhận tạo"
        variant="danger"
        pending={busy}
        onCancel={() => setPendingRefund(null)}
        onConfirm={() => void confirmCreate()}
      />
    </>
  );
}
