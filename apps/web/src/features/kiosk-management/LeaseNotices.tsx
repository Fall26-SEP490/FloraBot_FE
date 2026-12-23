import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ConfirmDialog } from '@/shared/components/Modal';
import { request, queryClient } from '@/shared/lib/api';
import './lease-notices.css';

type Lease = {
  id: string;
  code: string;
  name: string;
  ends: string | null;
  cutoff: string | null;
  collectBy: string | null;
  alerts: { id: string; message: string }[];
  checks: Record<string, number>;
  terminating: boolean;
};
const names: Record<string, string> = {
  flowers: 'Bó hoa còn trong tủ',
  slots: 'Ô đang giữ hoặc chưa sẵn sàng',
  extras: 'Phụ kiện',
  orders: 'Đơn chưa xong',
  requests: 'Yêu cầu đặt trước',
  tasks: 'Công việc đang mở',
  issues: 'Khiếu nại',
  payments: 'Giao dịch đang chờ',
  unlocks: 'Lượt mở tủ chưa kết thúc',
};
const format = (s: string) =>
  new Date(s).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  });
export function useLeases(scope: string, enabled = true) {
  return useQuery({
    queryKey: ['lease-checks', scope],
    queryFn: async () => {
      const rows = await request<Lease[]>('/kiosk-leases');
      return Array.isArray(rows) ? rows : [];
    },
    enabled,
    refetchInterval: 30000,
    retry: false,
  });
}
export function blockers(row: Lease) {
  return Object.entries(row.checks).filter(([, count]) => count > 0);
}
export function ReturnWarning({ row }: { row: Lease }) {
  return (
    <div role="alert" className="lease-note">
      <strong>Chưa thể trả tủ</strong>
      <ul>
        {blockers(row).map(([k, n]) => (
          <li key={k}>
            {names[k] ?? k} · {n}
          </li>
        ))}
      </ul>
      <p>Hoàn tất đơn của khách trước khi lấy hàng ra khỏi tủ.</p>
      <Link href="/seller/stock">Quản lý hoa</Link> · <Link href="/seller/orders">Xem đơn</Link> ·{' '}
      <Link href="/seller/accessories">Phụ kiện</Link>
    </div>
  );
}
function Notice({ row, manager }: { row: Lease; manager: boolean }) {
  const [reason, setReason] = useState('');
  const [confirmExtend, setConfirmExtend] = useState<boolean | null>(null);
  const save = useMutation({
    mutationFn: (extend: boolean) =>
      request('/operations/kiosks/' + row.id + '/collection', { reason, extend }, true, 'POST'),
    onSuccess: () => {
      setReason('');
      void queryClient.invalidateQueries();
    },
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const expired = row.ends && Date.parse(row.ends) <= now,
    minutes = row.collectBy ? Math.ceil((Date.parse(row.collectBy) - now) / 60000) : 0;
  return (
    <article className="lease-note">
      <strong>
        {row.name} · {row.code}
      </strong>
      {row.alerts.map((a) => (
        <p key={a.id}>{a.message}</p>
      ))}
      {row.ends && (
        <p>
          Hết hạn thuê {format(row.ends)}.{' '}
          {expired && row.collectBy
            ? minutes > 0
              ? 'Còn ' +
                Math.floor(minutes / 60) +
                ' giờ ' +
                (minutes % 60) +
                ' phút thu hồi, đến ' +
                format(row.collectBy)
              : 'Đã hết thời gian tự thu hồi.'
            : row.cutoff
              ? 'Lịch nhận hoa muộn nhất ' + format(row.cutoff)
              : ''}
        </p>
      )}
      {!manager && minutes > 0 && (
        <>
          <Link href="/seller/subscriptions">Xem kỳ thuê</Link> ·{' '}
          <Link href="/seller/stock">Thu hồi hoa</Link>
        </>
      )}
      {manager && expired && !row.terminating && (
        <details>
          <summary>Xử lý thu hồi</summary>
          <p>
            Chỉ thêm thời gian khi thiết bị gặp sự cố. Ghi nhận hàng còn lại và liên hệ shop trước
            khi thu hồi.
          </p>
          <label>
            Lý do
            <input
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Tối thiểu 10 ký tự"
            />
          </label>
          {[true, false].map((extend) => {
            const title = extend ? 'Thêm 24 giờ thu hồi' : 'Lập hồ sơ thu hồi';
            return (
              (extend || minutes <= 0) && (
                <button
                  className="button button-outline"
                  type="button"
                  key={title}
                  disabled={save.isPending || reason.trim().length < 10}
                  onClick={() => setConfirmExtend(extend)}
                >
                  {title}
                </button>
              )
            );
          })}
          {save.error && <p role="alert">{save.error.message}</p>}
          {save.isSuccess && <p role="status">Đã ghi nhận.</p>}
          <ConfirmDialog
            open={confirmExtend !== null}
            title={confirmExtend ? 'Thêm 24 giờ thu hồi?' : 'Lập hồ sơ thu hồi?'}
            description={`${confirmExtend ? 'Thêm 24 giờ thu hồi' : 'Lập hồ sơ thu hồi'} cho ${row.code}?`}
            confirmLabel={confirmExtend ? 'Thêm 24 giờ' : 'Lập hồ sơ thu hồi'}
            variant={confirmExtend ? 'primary' : 'danger'}
            pending={save.isPending}
            onCancel={() => setConfirmExtend(null)}
            onConfirm={() => {
              if (confirmExtend === null) return;
              save.mutate(confirmExtend, { onSettled: () => setConfirmExtend(null) });
            }}
          />
        </details>
      )}
    </article>
  );
}
export function LeaseNotices({ scope, manager = false }: { scope: string; manager?: boolean }) {
  const { data } = useLeases(scope);
  return (
    <>
      {data
        ?.filter((row) => row.alerts?.length)
        .map((row) => (
          <Notice key={row.id} row={row} manager={manager} />
        ))}
    </>
  );
}
