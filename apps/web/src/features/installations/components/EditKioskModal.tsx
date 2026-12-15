import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import Select from '@/shared/components/Select';
import { Modal } from '@/shared/components/Modal';
import { ApiError, request } from '@/shared/lib/api';
import { KIOSK_REGIONS } from '../installations.constants';
import type {
  ManagerKioskRentalInventory,
  UpdateManagerKioskRequest,
} from '../installations.types';
import { hasRentalLocation, RentalKioskFields } from './RentalKioskFields';

interface EditKioskModalProps {
  kiosk: ManagerKioskRentalInventory;
  onClose: () => void;
  onSaved: (capacityIncreased: boolean) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function EditKioskModal({ kiosk, onClose, onSaved, onRefresh }: EditKioskModalProps) {
  const [name, setName] = useState(kiosk.name);
  const [region, setRegion] = useState(kiosk.region);
  const [physical, setPhysical] = useState({
    address: kiosk.address ?? '',
    latitude: kiosk.latitude?.toString() ?? '',
    longitude: kiosk.longitude?.toString() ?? '',
    walkInSlots: String(kiosk.walkInSlots),
    preorderSlots: String(kiosk.preorderSlots),
    annualRentalPrice: kiosk.annualRentalPrice?.toString() ?? '',
  });
  const [formError, setFormError] = useState('');
  const save = useMutation({
    mutationFn: (payload: UpdateManagerKioskRequest) =>
      request(`/operations/kiosks/${encodeURIComponent(kiosk.id)}`, payload, true, 'PUT'),
    onSuccess: (_, payload) =>
      onSaved(Number(payload.walkInSlots) + Number(payload.preorderSlots) > kiosk.totalSlots),
    onError: (error) => {
      if (error instanceof ApiError && [404, 409].includes(error.status)) void onRefresh();
    },
  });
  const missing = save.error instanceof ApiError && save.error.status === 404;
  const errorMessage =
    formError ||
    (save.error instanceof ApiError
      ? save.error.message
      : save.isError
        ? 'Chưa cập nhật được kiosk. Hãy thử lại.'
        : '');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending || missing || !hasRentalLocation(physical)) return;
    const payload = {
      name: name.trim(),
      region: region.trim(),
      address: physical.address.trim(),
      latitude: Number(physical.latitude),
      longitude: Number(physical.longitude),
      walkInSlots: Number(physical.walkInSlots),
      preorderSlots: Number(physical.preorderSlots),
      annualRentalPrice: Number(physical.annualRentalPrice),
    };
    const total = payload.walkInSlots + payload.preorderSlots;
    save.reset();
    if (payload.name.length < 2 || !payload.address || !payload.region) {
      setFormError('Nhập tên tủ, địa chỉ và khu vực hợp lệ.');
    } else if (total < kiosk.totalSlots || total > 50) {
      setFormError(`Tổng số ô phải từ ${kiosk.totalSlots} đến 50.`);
    } else {
      setFormError('');
      save.mutate(payload);
    }
  }

  return (
    <Modal
      open
      title="Sửa kiosk cho thuê"
      description={`Mã tủ ${kiosk.code}`}
      size="lg"
      className="installation-modal enroll-dialog"
      closeDisabled={save.isPending}
      onClose={onClose}
    >
      <form className="installation-enroll-form" onSubmit={submit} aria-busy={save.isPending}>
        <div className="enroll-scroll">
          <fieldset disabled={save.isPending || missing} className="inventory-edit-fields">
            <fieldset className="kiosk-form-group">
              <legend>Thông tin thiết bị</legend>
              <div className="form-fields-grid-2">
                <div className="kiosk-form-field">
                  <label htmlFor="edit-kiosk-name">Tên tủ</label>
                  <input
                    id="edit-kiosk-name"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    data-autofocus
                  />
                </div>
                <div className="kiosk-form-field">
                  <label htmlFor="edit-kiosk-region">Khu vực</label>
                  <Select
                    id="edit-kiosk-region"
                    value={region}
                    required
                    onChange={(event) => setRegion(event.target.value)}
                  >
                    {!KIOSK_REGIONS.some((option) => option.value === region) && (
                      <option value={region}>{region || 'Chọn khu vực'}</option>
                    )}
                    {KIOSK_REGIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </fieldset>
            <RentalKioskFields
              physical={physical}
              onChange={setPhysical}
              minimumSlots={kiosk.totalSlots}
            />
          </fieldset>
          {Number(physical.walkInSlots) + Number(physical.preorderSlots) > kiosk.totalSlots && (
            <p className="quiet">Hãy cấu hình ESP32 và kiểm tra các ô mới trước khi vận hành.</p>
          )}
        </div>
        <footer className="enroll-footer">
          {errorMessage && (
            <p role="alert" className="kiosk-field-error">
              {errorMessage}
            </p>
          )}
          <div className="kiosk-modal-actions">
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
              {missing ? 'Quay lại kho' : 'Hủy'}
            </Button>
            <Button
              type="submit"
              disabled={save.isPending || missing || !hasRentalLocation(physical)}
            >
              {save.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}
