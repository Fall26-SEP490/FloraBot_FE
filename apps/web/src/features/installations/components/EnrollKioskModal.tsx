import Select from '@/shared/components/Select';
import { ApplicationRentalSummary } from '../../kiosk-pricing/ApplicationRentalSummary';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, CircleAlert } from '@florabot/ui';
import { ApiError, queryClient, request, type Session } from '@/shared/lib/api';
import { Modal } from '../../../shared/components/Modal';
import { KIOSK_REGIONS } from '../installations.constants';
import type {
  EnrollKioskRequest,
  EnrollKioskResponse,
  KioskApplicationResponse,
} from '../installations.types';
import { validateEnrollKioskForm } from '../installations.utils';
import { hasRentalLocation, RentalKioskFields } from './RentalKioskFields';

interface EnrollKioskModalProps {
  open: boolean;
  onClose: () => void;
  session: Session;
  application: KioskApplicationResponse | null;
  onSuccess: (created: EnrollKioskResponse) => void;
}

interface EnrollKioskFormProps {
  session: Session;
  onClose: () => void;
  application: KioskApplicationResponse | null;
  onSuccess: (created: EnrollKioskResponse) => void;
}

function EnrollKioskForm({ session, onClose, application, onSuccess }: EnrollKioskFormProps) {
  const [newKioskCode, setNewKioskCode] = useState('');
  const [newKioskName, setNewKioskName] = useState('');
  const [newHardwareId, setNewHardwareId] = useState('');
  const [newMqttClientId, setNewMqttClientId] = useState('');
  const [newRegion, setNewRegion] = useState('HCM');
  const [physical, setPhysical] = useState({
    address: '',
    latitude: '',
    longitude: '',
    walkInSlots: '2',
    preorderSlots: '2',
    annualRentalPrice: '',
  });
  const walkInSlots = Number(physical.walkInSlots);
  const preorderSlots = Number(physical.preorderSlots);
  const slotCount = application ? Number(application.totalSlots) : walkInSlots + preorderSlots;
  const [enrollError, setEnrollError] = useState('');

  const enrollKioskMutation = useMutation({
    mutationFn: (data: EnrollKioskRequest) =>
      request<EnrollKioskResponse>('/operations/kiosks/enroll', data),
    onSuccess: (created) => {
      setNewKioskCode('');
      setNewKioskName('');
      setNewHardwareId('');
      setNewMqttClientId('');
      setEnrollError('');
      void queryClient.invalidateQueries({ queryKey: ['eligible-kiosks', session.id] });
      void queryClient.invalidateQueries({ queryKey: ['available-kiosks-inventory', session.id] });
      void queryClient.invalidateQueries({ queryKey: ['kiosk-rental-offers'] });
      onSuccess(created);
    },
    onError: (err) => {
      setEnrollError(err instanceof ApiError ? err.message : 'Chưa thêm được thiết bị kiosk.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (enrollKioskMutation.isPending) return;
    const validation = validateEnrollKioskForm({
      code: newKioskCode,
      name: newKioskName,
      hardwareId: newHardwareId,
      slotCount,
    });
    if (!validation.valid) {
      setEnrollError(validation.error || 'Dữ liệu không hợp lệ.');
      return;
    }

    if (application && application.status !== 'CONFIRMED') {
      setEnrollError('Chỉ tạo tủ cho hồ sơ đã thanh toán và xác nhận.');
      return;
    }
    const latitude = Number(physical.latitude);
    const longitude = Number(physical.longitude);
    const annualRentalPrice = Number(physical.annualRentalPrice);
    if (
      !application &&
      (!hasRentalLocation(physical) ||
        !Number.isInteger(walkInSlots) ||
        walkInSlots < 0 ||
        !Number.isInteger(preorderSlots) ||
        preorderSlots < 0 ||
        !Number.isSafeInteger(annualRentalPrice) ||
        annualRentalPrice <= 0)
    ) {
      setEnrollError('Kiểm tra vị trí, số ô và giá thuê năm.');
      return;
    }
    setEnrollError('');
    enrollKioskMutation.mutate({
      ...(application
        ? { applicationId: application.id }
        : {
            address: physical.address.trim(),
            latitude,
            longitude,
            walkInSlots,
            preorderSlots,
            annualRentalPrice,
          }),
      code: newKioskCode.trim(),
      name: newKioskName.trim(),
      hardwareId: newHardwareId.trim(),
      mqttClientId: newMqttClientId.trim() || null,
      region: newRegion,
    });
  };

  return (
    <form className="installation-enroll-form" onSubmit={handleSubmit}>
      <div className="enroll-scroll">
        <fieldset className="kiosk-form-group">
          <legend>Thông tin thiết bị</legend>
          <div className="form-fields-grid-2 enroll-identity">
            <div className="kiosk-form-field">
              <label htmlFor="new-kiosk-code">Mã tủ (Code) *</label>
              <input
                id="new-kiosk-code"
                type="text"
                value={newKioskCode}
                onChange={(e) => setNewKioskCode(e.target.value)}
                placeholder="K-HCM-03"
                required
              />
            </div>
            <div className="kiosk-form-field">
              <label htmlFor="new-kiosk-name">Tên tủ *</label>
              <input
                id="new-kiosk-name"
                type="text"
                value={newKioskName}
                onChange={(e) => setNewKioskName(e.target.value)}
                placeholder="Kiosk Bình Thạnh"
                required
              />
            </div>
            <div className="kiosk-form-field">
              <label htmlFor="new-region-select">Khu vực</label>
              <Select
                id="new-region-select"
                value={newRegion}
                onChange={(e) => setNewRegion(e.target.value)}
              >
                {KIOSK_REGIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="form-fields-grid-2">
            <div className="kiosk-form-field">
              <label htmlFor="new-hardware-id">Hardware ID *</label>
              <input
                id="new-hardware-id"
                aria-describedby="hardware-help"
                type="text"
                value={newHardwareId}
                onChange={(e) => setNewHardwareId(e.target.value)}
                placeholder="ESP32-SN-998811"
                required
              />
              <p className="quiet" id="hardware-help">
                Lấy <code>hardwareId</code> trong <code>config.h</code> của ESP32.
              </p>
            </div>
            <div className="kiosk-form-field">
              <label htmlFor="new-mqtt-client-id">MQTT Client ID (nếu có)</label>
              <input
                id="new-mqtt-client-id"
                aria-describedby="mqtt-help"
                type="text"
                value={newMqttClientId}
                onChange={(e) => setNewMqttClientId(e.target.value)}
                placeholder="Để trống nếu đã bật tự cấp"
              />
              <p className="quiet" id="mqtt-help">
                Mã tự cấp: <code>esp32-{newHardwareId.trim() || 'HardwareId'}</code>
              </p>
            </div>
          </div>
        </fieldset>
        {application ? (
          <ApplicationRentalSummary application={application} />
        ) : (
          <RentalKioskFields physical={physical} onChange={setPhysical} />
        )}
        <p className="quiet">
          Tủ mới ở trạng thái ngoại tuyến. Mở Cấu hình ESP32 để tải tệp, nạp qua USB và kiểm tra kết
          nối.
        </p>
      </div>
      <footer className="enroll-footer">
        {enrollError && (
          <p role="alert" className="kiosk-field-error">
            {enrollError}
          </p>
        )}

        <div className="kiosk-modal-actions">
          <p>
            <CircleAlert size={16} aria-hidden="true" />
            Khóa API chỉ hiện một lần sau khi lưu.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={enrollKioskMutation.isPending}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            disabled={
              enrollKioskMutation.isPending || (!application && !hasRentalLocation(physical))
            }
          >
            {enrollKioskMutation.isPending
              ? 'Đang thêm...'
              : application
                ? 'Đăng ký thiết bị (OFFLINE)'
                : 'Tạo tủ trong kho'}
          </Button>
        </div>
      </footer>
    </form>
  );
}

export function EnrollKioskModal({
  open,
  onClose,
  session,
  application,
  onSuccess,
}: EnrollKioskModalProps) {
  return (
    <Modal
      open={open}
      title={application ? 'Đăng ký thiết bị kiosk mới' : 'Tạo kiosk cho thuê'}
      onClose={onClose}
      className="installation-modal enroll-dialog"
      size="lg"
    >
      {open && (
        <EnrollKioskForm
          session={session}
          onClose={onClose}
          application={application}
          onSuccess={onSuccess}
        />
      )}
    </Modal>
  );
}
