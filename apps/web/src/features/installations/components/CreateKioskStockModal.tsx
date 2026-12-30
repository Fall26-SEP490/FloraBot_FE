import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import Select from '@/shared/components/Select';
import { Modal } from '@/shared/components/Modal';
import { ApiError, request, queryClient } from '@/shared/lib/api';
import {
  rentalBoardQuery,
  type CreatedStock,
  type Plan,
} from '../../kiosk-rentals/rental-board.api';

export function CreateKioskStockModal({
  actor,
  initialTypeId,
  onClose,
  onCreated,
}: {
  actor: string;
  initialTypeId: string;
  onClose: () => void;
  onCreated: (ids: string[]) => void;
}) {
  const query = useQuery(rentalBoardQuery(actor));
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      title="Nhập tủ vào kho"
      size="lg"
      className="installation-modal enroll-dialog"
      onClose={onClose}
      closeDisabled={busy}
    >
      {query.isPending ? (
        <p role="status" className="enroll-scroll">
          Đang tải loại tủ…
        </p>
      ) : query.isError || !query.data ? (
        <div className="enroll-scroll">
          <p role="alert">Chưa tải được loại tủ.</p>
          <Button onClick={() => void query.refetch()}>Thử lại</Button>
        </div>
      ) : (
        <CreateStockForm
          onBusyChange={setBusy}
          actor={actor}
          types={query.data.types.filter((t) => t.enabled)}
          areas={query.data.areas ?? []}
          initialTypeId={initialTypeId}
          onClose={onClose}
          onCreated={onCreated}
        />
      )}
    </Modal>
  );
}
function CreateStockForm({
  onBusyChange,
  actor,
  areas,
  types,
  initialTypeId,
  onClose,
  onCreated,
}: {
  onBusyChange: (busy: boolean) => void;
  actor: string;
  areas: { id: string; name: string }[];
  types: Plan[];
  initialTypeId: string;
  onClose: () => void;
  onCreated: (ids: string[]) => void;
}) {
  const [areaId, setAreaId] = useState(areas.length === 1 ? areas[0].id : '');
  const [typeId, setTypeId] = useState(initialTypeId || types[0]?.id || '');
  const [count, setCount] = useState('1');
  const [uncertain, setUncertain] = useState(false);
  const selected = types.find((t) => t.id === typeId);
  const save = useMutation({
    mutationFn: async () => {
      const id = typeId;
      const created = await request<CreatedStock>('/kiosk-rentals', {
        action: 'add',
        areaId,
        id,
        count: Number(count),
      });
      // Older servers only return the last id for a batch.
      return created.ids?.length
        ? created.ids
        : Number(count) === 1 && created.id
          ? [created.id]
          : [];
    },
    onSuccess: onCreated,
    onError: (cause) => {
      if (!(cause instanceof ApiError) || cause.status >= 500) setUncertain(true);
    },
    onSettled: async () => {
      await Promise.all(
        [
          ['rental-board', actor],
          ['available-kiosks-inventory', actor],
          ['eligible-kiosks', actor],
          ['kiosk-rental-offers'],
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
  useEffect(() => {
    onBusyChange(save.isPending);
    return () => onBusyChange(false);
  }, [onBusyChange, save.isPending]);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (save.isPending || uncertain) return;
    save.mutate();
  }
  return (
    <form className="installation-enroll-form" onSubmit={submit} aria-busy={save.isPending}>
      <div className="enroll-scroll">
        <fieldset className="kiosk-form-group" disabled={save.isPending || uncertain}>
          <legend>Loại tủ</legend>
          <div className="kiosk-form-field">
            <label htmlFor="warehouse-area">Kho khu vực</label>
            <Select
              id="warehouse-area"
              required
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
            >
              <option value="">Chọn kho</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            {!areas.length && <p>Liên hệ Admin để được phân công khu vực.</p>}
            {!types.length && <p>Admin chưa mở loại tủ nào.</p>}
          </div>
          <div className="kiosk-form-field">
            <label htmlFor="stock-type">Chọn loại tủ</label>
            <Select
              id="stock-type"
              required
              value={typeId}
              onChange={(e) => setTypeId(e.target.value)}
            >
              <option value="">Chọn loại tủ</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {t.slots} ô
                </option>
              ))}
            </Select>
          </div>
          {selected && (
            <p className="quiet">
              Giá thuê {selected.fee.toLocaleString('vi-VN')} đ / tủ / năm
              {!selected.enabled ? ' · Tạm ngừng nhận đăng ký thuê' : ''}
            </p>
          )}
        </fieldset>
        <fieldset className="kiosk-form-group" disabled={save.isPending || uncertain}>
          <legend>Nhập kho</legend>
          <div className="kiosk-form-field">
            <label htmlFor="stock-count">Số tủ cần tạo</label>
            <input
              id="stock-count"
              type="number"
              required
              min={1}
              max={50}
              step={1}
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </div>
          <p className="quiet">Mã tủ được tạo tự động. Hệ thống tự chia ô khi đăng ký thuê.</p>
        </fieldset>
      </div>
      <footer className="enroll-footer">
        {save.isError && (
          <p role="alert" className="kiosk-field-error">
            {save.error.message}
          </p>
        )}
        {uncertain && (
          <p role="status" className="kiosk-field-error">
            Chưa xác nhận được kết quả. Đóng và kiểm tra kho trước khi tạo lại.
          </p>
        )}
        <div className="kiosk-modal-actions">
          <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={save.isPending || uncertain || !areaId || !selected}>
            {save.isPending ? 'Đang nhập kho…' : 'Nhập tủ vào kho'}
          </Button>
        </div>
      </footer>
    </form>
  );
}
