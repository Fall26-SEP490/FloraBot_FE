import IconActionButton from '@/shared/components/IconActionButton';
import Select from '@/shared/components/Select';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { ApiError, queryClient, request } from '@/shared/lib/api';
import PreorderLoadingButton from '@/features/orders/PreorderLoadingButton';
import { usePreorderLoadingAccess } from '@/features/orders/usePreorderLoadingAccess';
import { PreorderPackingList } from '@/features/orders/PreorderAccessories';
import type { QuotedPreorderAccessory } from '@/features/orders/orders.types';
import styles from './staff-preorder-fulfillment.module.css';

type Preorder = {
  requestId: string;
  orderCode: string;
  productName: string;
  pickupAt: string;
  accessories?: QuotedPreorderAccessory[];
};
type Slot = { id: string; slotCode: string; zone: string | null };
type Options = { preorders: Preorder[]; slots: Slot[] };

export function staffPreordersQuery(taskId: string, actorId?: string) {
  return {
    queryKey: ['staff-preorders', taskId, actorId],
    queryFn: () => request<Options>(`/staff/tasks/${taskId}/preorders`),
  };
}

export function preorderBlocker(options: Options) {
  if (!options.preorders.length) return 'Không có đơn đặt trước đủ điều kiện nạp.';
  if (!options.slots.some((slot) => slot.zone === 'PREORDER'))
    return 'Không có ô trống phù hợp cho đơn đặt trước.';
  return null;
}

export default function StaffPreorderFulfillment({
  taskId,
  actorId,
  active,
}: {
  taskId: string;
  actorId: string;
  active: boolean;
}) {
  const [requestId, setRequestId] = useState('');
  const [slotId, setSlotId] = useState('');
  const {
    setAccess: setLoadingAccess,
    expired: loadingAccessExpired,
    loadingAccessId,
    getCurrentAccessId,
  } = usePreorderLoadingAccess();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [checking, setChecking] = useState(false);
  const options = useQuery({
    ...staffPreordersQuery(taskId, actorId),
    enabled: active,
  });
  const validSlots = options.data?.slots.filter((slot) => slot.zone === 'PREORDER') ?? [];

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || uncertain || !active) return;
    const loadingAccessId = getCurrentAccessId();
    if (
      !options.data?.preorders.some((order) => order.requestId === requestId) ||
      !validSlots.some((slot) => slot.id === slotId)
    ) {
      setError('Chọn đơn đã thanh toán và ô PREORDER trống.');
      return;
    }
    if (!loadingAccessId) {
      setError('Yêu cầu mã mở ô còn hiệu lực trước khi xác nhận nạp hoa.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`/staff/tasks/${taskId}/preorders/${requestId}/fulfill`, {
        slotId,
        loadingAccessId,
      });
      setRequestId('');
      setSlotId('');
      setLoadingAccess(null);
      setNotice('Đã ghi nhận hoa của đơn vào ô PREORDER.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['staff-preorders', taskId] }),
        queryClient.invalidateQueries({ queryKey: ['staff-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['web-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['products'], refetchType: 'none' }),
      ]);
    } catch (cause) {
      const ambiguous = !(cause instanceof ApiError) || cause.status >= 500;
      setUncertain(ambiguous);
      setError(
        ambiguous
          ? 'Chưa xác nhận được kết quả nạp. Tải lại danh sách và kiểm tra đơn/ô trước khi thử lại để tránh nạp trùng.'
          : cause.message,
      );
      if (!ambiguous) void options.refetch();
    } finally {
      setBusy(false);
    }
  }

  if (options.isSuccess && options.data.preorders.length === 0 && !notice && !uncertain)
    return null;

  return (
    <section className={styles.panel} aria-label="Nạp hoa cho đơn đặt trước">
      <header>
        <h3>Nạp hoa cho đơn đặt trước</h3>
        <p>Chọn đơn và ô, mở cửa rồi xác nhận sau khi đặt hoa vào.</p>
      </header>
      {!active ? (
        <p>Chuyển công việc sang “Đang thực hiện” trước khi nạp đơn đặt trước.</p>
      ) : options.isPending ? (
        <p role="status">Đang tải đơn và ô PREORDER phù hợp…</p>
      ) : options.isError ? (
        <p role="alert">
          Chưa tải được đơn và ô phù hợp.{' '}
          <IconActionButton
            type="button"
            onClick={() => void options.refetch()}
            action="reload"
            label="Tải lại"
          />
        </p>
      ) : options.data.preorders.length === 0 ? (
        <p>Chưa có đơn đã thanh toán đến giờ nạp tại tủ này.</p>
      ) : validSlots.length === 0 ? (
        <p>Chưa có ô trống dành cho đơn đặt trước.</p>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          <div className={styles.fields}>
            <div className={styles.field}>
              <label htmlFor={`preorder-${taskId}`}>Đơn đặt trước</label>
              <Select
                id={`preorder-${taskId}`}
                value={requestId}
                onChange={(event) => {
                  setRequestId(event.target.value);
                  setLoadingAccess(null);
                }}
                required
                disabled={busy || uncertain}
              >
                <option value="">Chọn đơn</option>
                {options.data.preorders.map((order) => (
                  <option key={order.requestId} value={order.requestId}>
                    {order.orderCode} · {order.productName} ·{' '}
                    {new Date(order.pickupAt).toLocaleString('vi-VN', {
                      timeZone: 'Asia/Ho_Chi_Minh',
                    })}
                  </option>
                ))}
              </Select>
            </div>
            <div className={styles.field}>
              <label htmlFor={`preorder-slot-${taskId}`}>Chọn ô</label>
              <Select
                id={`preorder-slot-${taskId}`}
                value={slotId}
                onChange={(event) => {
                  setSlotId(event.target.value);
                  setLoadingAccess(null);
                }}
                required
                disabled={busy || uncertain}
              >
                <option value="">Chọn ô</option>
                {validSlots.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    {slot.slotCode}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <PreorderPackingList
            items={
              options.data.preorders.find((order) => order.requestId === requestId)?.accessories
            }
          />
          <div className={styles.actions}>
            {requestId && slotId && (
              <div hidden={Boolean(loadingAccessId)} className={styles.openAction}>
                <PreorderLoadingButton
                  primary
                  key={`${requestId}:${slotId}`}
                  path={`/staff/tasks/${taskId}/preorders/${requestId}/loading-access`}
                  slotId={slotId}
                  onAccess={setLoadingAccess}
                  expired={loadingAccessExpired}
                  disabled={busy || uncertain || !validSlots.some((slot) => slot.id === slotId)}
                />
              </div>
            )}
            {loadingAccessId && (
              <>
                <p className={styles.actionHint}>
                  Đặt đúng hoa và phụ kiện vào ô, đóng cửa rồi xác nhận.
                </p>
                <Button
                  type="submit"
                  disabled={
                    busy ||
                    uncertain ||
                    !loadingAccessId ||
                    options.data.preorders.length === 0 ||
                    validSlots.length === 0
                  }
                >
                  {busy ? 'Đang ghi nhận…' : 'Xác nhận đã nạp vào ô'}
                </Button>
              </>
            )}
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {uncertain && (
        <div className="staff-stock-result">
          <IconActionButton
            type="button"
            variant="outline"
            disabled={checking || busy}
            onClick={async () => {
              setChecking(true);
              try {
                const fresh = await options.refetch();
                if (fresh.isError || !fresh.data) throw new Error('Chưa đọc được trạng thái mới.');
                if (!fresh.data.preorders.some((order) => order.requestId === requestId))
                  setRequestId('');
                if (
                  !fresh.data.slots.some((slot) => slot.id === slotId && slot.zone === 'PREORDER')
                )
                  setSlotId('');
                setLoadingAccess(null);
                setUncertain(false);
                setError('');
                setNotice('Đã cập nhật đơn và ô. Kiểm tra lại trước khi nạp tiếp.');
              } catch {
                setError('Chưa kiểm tra được kết quả. Giữ nguyên thông tin và thử kiểm tra lại.');
              } finally {
                setChecking(false);
              }
            }}
            action="reload"
            label="Tải lại để kiểm tra"
          />
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
