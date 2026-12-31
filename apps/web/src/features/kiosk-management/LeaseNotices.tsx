import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, CircleAlert } from '@florabot/ui';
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
const returnItems: Record<string, [string, string, string, string]> = {
  flowers: ['Hoa còn trong tủ', 'bó', 'stock', 'Quản lý hoa'],
  slots: ['Ô đang giữ hoặc chưa sẵn sàng', 'ô', 'stock', 'Xem ô tủ'],
  extras: ['Phụ kiện còn trong tủ', 'phụ kiện', 'accessories', 'Xem phụ kiện'],
  orders: ['Đơn chưa hoàn tất', 'đơn', 'orders', 'Xem đơn'],
  requests: ['Yêu cầu đặt trước', 'yêu cầu', 'orders', 'Xem yêu cầu'],
  tasks: ['Công việc đang mở', 'việc', 'tasks', 'Xem công việc'],
  issues: ['Khiếu nại chưa xử lý', 'khiếu nại', 'complaints', 'Xem phản ánh'],
  payments: ['Thanh toán đang chờ', 'giao dịch', 'commerce', 'Xem giao dịch'],
  unlocks: ['Lượt mở tủ chưa kết thúc', 'lượt', 'stock', 'Xem ô tủ'],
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
export function ReturnWarning({
  row,
  busy,
  onRetry,
  onClose,
}: {
  row?: Lease;
  busy: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <div className="lease-check">
      <div className="lease-check-message" role="status">
        <CircleAlert size={20} aria-hidden="true" />
        <div>
          <strong>{row ? 'Chưa thể trả tủ' : 'Chưa kiểm tra được điều kiện trả tủ'}</strong>
          <p>
            {row ? 'Hãy xử lý các mục bên dưới rồi kiểm tra lại.' : 'Vui lòng thử lại sau ít phút.'}
          </p>
        </div>
      </div>
      {row && (
        <ul aria-label="Các mục cần xử lý">
          {blockers(row).map(([key, count]) => {
            const [label, unit, route, action] = returnItems[key] ?? [key, ''];
            return (
              <li key={key}>
                <span>{label}</span>
                <strong>
                  {count} {unit}
                </strong>
                {route && (
                  <Link href={`/seller/${route}`} className="button button-outline">
                    {action}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {row && (row.checks.flowers > 0 || row.checks.extras > 0) && (
        <p>Hoàn tất đơn của khách trước khi thu hồi hàng trong tủ.</p>
      )}
      <div className="lease-check-actions">
        <Button type="button" variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button type="button" disabled={busy} onClick={onRetry}>
          {busy ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
        </Button>
      </div>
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
