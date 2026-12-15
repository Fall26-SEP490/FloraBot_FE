import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { queryClient, request } from '@/shared/lib/api';
import './styles/slot-switcher.css';

type Zone = 'WALK_IN' | 'PREORDER';
type Slot = { id: string; code: string; zone: Zone | null; reason: string | null };
type Layout = {
  slots: Slot[];
  revision: string;
  waiting: number;
  otherPreorder: boolean;
  blocked: string | null;
};
const labels = { WALK_IN: 'Bán tại chỗ', PREORDER: 'Đặt trước' };

export default function SlotSwitcher({
  kioskId,
  onApplied,
}: {
  kioskId: string;
  onApplied?: () => void;
}) {
  const path = `/me/kiosks/${kioskId}/slot-layout`;
  const layout = useQuery({
    queryKey: ['slot-layout', kioskId],
    queryFn: () => request<Layout>(path),
    refetchInterval: 30000,
  });
  const [notice, setNotice] = useState('');
  if (layout.isPending) return <p role="status">Đang kiểm tra các ô…</p>;
  if (!layout.data || layout.isError)
    return (
      <p role="alert">
        Chưa tải được sơ đồ ô.{' '}
        <button type="button" onClick={() => layout.refetch()}>
          Tải lại
        </button>
      </p>
    );
  return (
    <div className="slot-switcher">
      {notice && <p role="status">{notice}</p>}
      <SlotSelection
        key={layout.data.revision}
        layout={layout.data}
        path={path}
        notify={setNotice}
        onApplied={onApplied}
      />
    </div>
  );
}

function SlotSelection({
  layout,
  path,
  notify,
  onApplied,
}: {
  layout: Layout;
  path: string;
  notify: (message: string) => void;
  onApplied?: () => void;
}) {
  const [ids, setIds] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const source = layout.slots.find((s) => ids.includes(s.id))?.zone;
  const target = source === 'WALK_IN' ? 'PREORDER' : 'WALK_IN';
  const preorder = layout.slots.filter((s) => s.zone === 'PREORDER').length;
  const next = preorder + (target === 'PREORDER' ? ids.length : -ids.length);
  const walk = layout.slots.filter((s) => s.zone === 'WALK_IN').length;
  const nextWalk = walk + preorder - next;
  const mutation = useMutation({
    mutationFn: () =>
      request<void>(path, { slotIds: ids, zone: target, revision: layout.revision }, true, 'POST'),
    onSuccess: async () => {
      notify(`Đã chuyển ${ids.length} ô sang ${labels[target].toLowerCase()}.`);
      setIds([]);
      setConfirming(false);
      await Promise.all(
        [
          'slot-layout',
          'seller-kiosk-slots',
          'kiosk-layout-requests',
          'web-catalog',
          'catalog-kiosk-availability',
          'preorder-availability',
        ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      );
      onApplied?.();
    },
    onError: async (error) => {
      setIds([]);
      setConfirming(false);
      notify(error instanceof Error ? error.message : 'Chưa đổi được ô. Hãy tải lại.');
      await queryClient.invalidateQueries({ queryKey: ['slot-layout'] });
    },
  });
  const disabled = !!layout.blocked || mutation.isPending;
  function choose(selection: string[]) {
    notify('');
    setIds(selection);
    setConfirming(false);
  }
  return (
    <>
      <div className="zone-totals">
        <span>
          Bán tại chỗ <b>{walk}</b>
        </span>
        <span>
          Đặt trước <b>{preorder}</b>
        </span>
      </div>
      {layout.blocked ? (
        <p role="alert">{layout.blocked}</p>
      ) : (
        <p>Chọn một hoặc nhiều ô trống cùng loại.</p>
      )}
      {layout.waiting > 0 && (
        <p className="zone-warning">
          Cần giữ {layout.waiting} ô cho đơn chưa nạp. Hãy chuyển đủ ô sang đặt trước khi giao hoa.
        </p>
      )}
      {(['WALK_IN', 'PREORDER'] as const).map((zone) => {
        const slots = layout.slots.filter((s) => s.zone === zone);
        const free = slots.filter((s) => !s.reason);
        if (!slots.length) return null;
        return (
          <div key={zone} className="zone-group" data-zone={zone}>
            <div>
              <strong>{labels[zone]}</strong>
              <button
                type="button"
                disabled={disabled || !free.length}
                onClick={() => choose(free.map((s) => s.id))}
              >
                Chọn tất cả ({free.length})
              </button>
            </div>
            <div className="zone-grid">
              {slots.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  disabled={disabled || !!s.reason}
                  aria-pressed={ids.includes(s.id)}
                  onClick={() =>
                    choose(
                      source !== zone
                        ? [s.id]
                        : ids.includes(s.id)
                          ? ids.filter((id) => id !== s.id)
                          : [...ids, s.id],
                    )
                  }
                >
                  <strong>
                    {s.code} {ids.includes(s.id) && '✓'}
                  </strong>
                  <small>{s.reason || 'Trống'}</small>
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {layout.slots
        .filter((s) => !s.zone)
        .map((s) => (
          <p key={s.id}>
            {s.code} · {s.reason || 'Chưa phân loại'}
          </p>
        ))}
      {ids.length > 0 && (
        <div className="zone-review" aria-live="polite">
          <strong>
            Sau khi đổi · {nextWalk} bán tại chỗ · {next} đặt trước
          </strong>
          {next === 0 && (
            <p className="zone-warning">
              {layout.otherPreorder
                ? 'Tủ này sẽ tạm ngừng nhận đơn đặt trước mới.'
                : 'Shop sẽ tạm ẩn khỏi danh mục đặt trước đến khi có lại ô đặt trước.'}{' '}
              Đơn đã nhận vẫn cần giao đúng hẹn.
            </p>
          )}
          {nextWalk === 0 && <p>Tủ sẽ tạm ngừng bán tại chỗ.</p>}
          {confirming && (
            <p>
              Xác nhận chuyển{' '}
              {layout.slots
                .filter((s) => ids.includes(s.id))
                .map((s) => s.code)
                .join(', ')}{' '}
              sang {labels[target].toLowerCase()}?
            </p>
          )}
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => choose([])}
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={disabled}
              onClick={() => (confirming ? mutation.mutate() : setConfirming(true))}
            >
              {mutation.isPending
                ? 'Đang đổi…'
                : confirming
                  ? 'Xác nhận đổi'
                  : `Chuyển ${ids.length} ô sang ${labels[target].toLowerCase()}`}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
