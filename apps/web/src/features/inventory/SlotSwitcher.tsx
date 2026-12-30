import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, Button, Check, Lock } from '@florabot/ui';
import { queryClient, request } from '@/shared/lib/api';
import './styles/slot-switcher.css';

type Zone = 'WALK_IN' | 'PREORDER';
type Slot = { id: string; code: string; zone: Zone | null; reason: string | null };
type Layout = {
  slots: Slot[];
  revision: string;
  blocked: string | null;
};
const labels = { WALK_IN: 'Bán tại chỗ', PREORDER: 'Đặt trước' };
const zones = ['WALK_IN', 'PREORDER'] as const;

export default function SlotSwitcher({
  kioskId,
  occupied,
  onApplied,
}: {
  kioskId: string;
  occupied?: ReadonlySet<string>;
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
  if (!Array.isArray(layout.data?.slots) || !layout.data.revision || layout.isError)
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
        key={layout.data.revision + ':' + [...(occupied ?? [])].join(',')}
        occupied={occupied}
        layout={layout.data}
        path={path}
        notify={setNotice}
        onApplied={onApplied}
      />
    </div>
  );
}

function SlotSelection({
  occupied,
  layout,
  path,
  notify,
  onApplied,
}: {
  occupied?: ReadonlySet<string>;
  layout: Layout;
  path: string;
  notify: (message: string) => void;
  onApplied?: () => void;
}) {
  const [ids, setIds] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const selected = layout.slots.filter((slot) => ids.includes(slot.id));
  const source = selected[0]?.zone;
  const target = source === 'WALK_IN' ? 'PREORDER' : 'WALK_IN';
  const preorder = layout.slots.filter((s) => s.zone === 'PREORDER').length;
  const next = preorder + (target === 'PREORDER' ? ids.length : -ids.length);
  const walk = layout.slots.filter((s) => s.zone === 'WALK_IN').length;
  const nextWalk = walk + preorder - next;
  const counts = { WALK_IN: walk, PREORDER: preorder };
  const cabinetRows = Math.max(1, Math.ceil(layout.slots.length / 2));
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
      {layout.blocked ? (
        <p role="alert" className="zone-warning">
          {layout.blocked}
        </p>
      ) : null}
      <div className="slot-switcher-workspace">
        <figure className="slot-cabinet">
          <figcaption>Sơ đồ tủ hoa</figcaption>
          <div
            className="slot-cabinet-doors"
            style={{ gridTemplateRows: `repeat(${cabinetRows}, auto)` }}
          >
            {layout.slots.map((slot) => {
              const { zone } = slot;
              const pressed = ids.includes(slot.id);
              const hasFlowers =
                occupied?.has(slot.id) ||
                slot.reason === 'Cảm biến báo có hoa' ||
                slot.reason === 'Chờ khách lấy hoặc thu hồi hoa';
              const unavailable = !zone || Boolean(slot.reason) || hasFlowers;
              return (
                <button
                  className="slot-cabinet-door"
                  type="button"
                  key={slot.id}
                  data-zone={zone}
                  data-unavailable={unavailable}
                  data-flowers={hasFlowers}
                  disabled={disabled || unavailable}
                  aria-pressed={pressed}
                  onClick={() =>
                    choose(
                      source !== zone
                        ? [slot.id]
                        : pressed
                          ? ids.filter((id) => id !== slot.id)
                          : [...ids, slot.id],
                    )
                  }
                >
                  <span className="slot-door-name">
                    <strong>{slot.code}</strong>
                    {hasFlowers ? (
                      <Lock className="slot-flower-lock" size={24} aria-label="Có hoa trong ô" />
                    ) : pressed ? (
                      <Check size={16} aria-hidden="true" />
                    ) : unavailable ? (
                      <Lock size={14} aria-hidden="true" />
                    ) : null}
                  </span>
                  <span className="slot-door-zone">{zone ? labels[zone] : 'Chưa phân loại'}</span>
                  <small>
                    {slot.reason || (hasFlowers ? 'Có hoa' : zone ? 'Trống' : 'Chưa thể đổi')}
                  </small>
                </button>
              );
            })}
            {layout.slots.length === 0 && <p className="slot-cabinet-empty">Tủ chưa có ô.</p>}
          </div>
        </figure>
        <div className="slot-switcher-controls">
          <div className="zone-totals">
            {zones.map((zone) => {
              const free = layout.slots.filter(
                (slot) => slot.zone === zone && !slot.reason && !occupied?.has(slot.id),
              );
              return (
                <div key={zone} data-zone={zone} className="zone-total">
                  <p>
                    <span>{labels[zone]}</span>
                    <b>{counts[zone]}</b>
                  </p>
                  {free.length > 0 && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => choose(free.map((slot) => slot.id))}
                    >
                      Chọn tất cả {free.length} ô trống
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {source && (
            <div className="zone-review">
              <div className="zone-review-summary" aria-live="polite">
                <strong>{selected.map((slot) => slot.code).join(', ')}</strong>
                <p className="zone-direction">
                  <span>{labels[source]}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                  <span>{labels[target]}</span>
                </p>
                <p>
                  Sau khi đổi · {nextWalk} bán tại chỗ · {next} đặt trước
                </p>
              </div>
              {confirming && (
                <p>
                  Xác nhận chuyển {selected.map((slot) => slot.code).join(', ')} sang{' '}
                  {labels[target].toLowerCase()}?
                </p>
              )}
              <div className="zone-review-actions">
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
        </div>
      </div>
    </>
  );
}
