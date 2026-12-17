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
          types={query.data.types}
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
  types,
  initialTypeId,
  onClose,
  onCreated,
}: {
  onBusyChange: (busy: boolean) => void;
  actor: string;
  types: Plan[];
  initialTypeId: string;
  onClose: () => void;
  onCreated: (ids: string[]) => void;
}) {
  const [addingType, setAddingType] = useState(!types.length);
  const [typeId, setTypeId] = useState(initialTypeId || types[0]?.id || '');
  const [name, setName] = useState(''),
    [slots, setSlots] = useState('4'),
    [fee, setFee] = useState(''),
    [count, setCount] = useState('1');
  const [createdTypeId, setCreatedTypeId] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const selected = types.find((t) => t.id === typeId);
  const save = useMutation({
    mutationFn: async () => {
      let id = createdTypeId || typeId;
      if (addingType && !createdTypeId) {
        const created = await request<{ id: string }>('/kiosk-rentals', {
          action: 'type',
          name: name.trim(),
          slots: Number(slots),
          fee: Number(fee),
        });
        id = created.id;
        setCreatedTypeId(id);
      }
      const created = await request<CreatedStock>('/kiosk-rentals', {
        action: 'add',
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
          {!createdTypeId && types.length > 0 && (
            <div className="stock-mode-options">
              <label>
                <input
                  type="radio"
                  name="stock-mode"
                  checked={!addingType}
                  onChange={() => setAddingType(false)}
                />
                Loại tủ có sẵn
              </label>
              <label>
                <input
                  type="radio"
                  name="stock-mode"
                  checked={addingType}
                  onChange={() => setAddingType(true)}
                />
                Thêm loại tủ mới
              </label>
            </div>
          )}
          {addingType ? (
            <fieldset className="kiosk-form-group" disabled={!!createdTypeId}>
              <div className="kiosk-form-field">
                <label htmlFor="stock-type-name">Tên loại tủ</label>
                <input
                  id="stock-type-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={100}
                  placeholder="Ví dụ: Tủ 4 ô"
                />
              </div>
              <div className="form-fields-grid-2">
                <div className="kiosk-form-field">
                  <label htmlFor="stock-type-slots">Số ô mỗi tủ</label>
                  <input
                    id="stock-type-slots"
                    type="number"
                    min={1}
                    max={50}
                    step={1}
                    required
                    value={slots}
                    onChange={(e) => setSlots(e.target.value)}
                  />
                </div>
                <div className="kiosk-form-field">
                  <label htmlFor="stock-type-fee">Giá thuê cả tủ trong 12 tháng (đ)</label>
                  <input
                    id="stock-type-fee"
                    type="number"
                    min={1}
                    max={Number.MAX_SAFE_INTEGER}
                    step={1}
                    required
                    value={fee}
                    onChange={(e) => setFee(e.target.value)}
                  />
                </div>
              </div>
            </fieldset>
          ) : (
            <>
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
            </>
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
          <p className="quiet">
            Mã tủ được tạo tự động. Địa chỉ lắp đặt và cách chia ô được chốt khi duyệt yêu cầu thuê.
          </p>
        </fieldset>
      </div>
      <footer className="enroll-footer">
        {save.isError && (
          <p role="alert" className="kiosk-field-error">
            {createdTypeId ? 'Loại tủ đã được tạo. ' : ''}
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
          <Button type="submit" disabled={save.isPending || uncertain || (!addingType && !typeId)}>
            {save.isPending ? 'Đang nhập kho…' : 'Nhập tủ vào kho'}
          </Button>
        </div>
      </footer>
    </form>
  );
}
