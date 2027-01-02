import { useState, type ComponentProps } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { request } from '@/shared/lib/api';
import { Modal } from '@/shared/components/Modal';
import './installation-sensors.css';

type Sensor = {
  slotId: string;
  slotCode: string;
  doorVerified: boolean;
  presenceVerified: boolean;
  enabled: boolean;
  supportsManualRetry: boolean;
};
function ready(s: Sensor) {
  return s.doorVerified && s.presenceVerified && s.enabled;
}

function SensorModal(props: ComponentProps<typeof Modal>) {
  return createPortal(<Modal {...props} size="sm" />, document.body);
}

export function InstallationSensors({
  id,
  manager = false,
  readOnly = false,
}: {
  id: string;
  manager?: boolean;
  readOnly?: boolean;
}) {
  const path =
    (manager ? '/operations/kiosk-applications/' : '/staff/kiosk-installations/') + id + '/sensors';
  const [selected, setSelected] = useState('');
  const [firmware, setFirmware] = useState(false);
  const [door, setDoor] = useState(false);
  const [flower, setFlower] = useState(false);
  const [enable, setEnable] = useState(false);
  const list = useQuery({
    queryKey: ['installation-sensors', path],
    queryFn: () => request<Sensor[]>(path),
    retry: false,
    refetchInterval: 30000,
  });
  const rows = Array.isArray(list.data) ? list.data : [];
  const count = rows.filter(ready).length;
  const slot = rows.find((s) => s.slotId === selected);
  const save = useMutation({
    mutationFn: (slotId: string) =>
      request(
        path + '/' + slotId,
        { doorVerified: door, presenceVerified: flower, enabled: enable },
        true,
        'PUT',
      ),
    onSuccess: async () => {
      setSelected('');
      await list.refetch();
    },
  });
  const retryAccess = useMutation({
    mutationFn: ({ slotId, enabled }: { slotId: string; enabled: boolean }) =>
      request(
        path + '/' + slotId + '/manual-unlock-retry',
        { enabled, firmwareVerified: enabled && firmware },
        true,
        'PUT',
      ),
    onSuccess: async () => {
      setSelected('');
      await list.refetch();
    },
  });
  const busy = save.isPending || retryAccess.isPending;
  return (
    <section className="installation-sensors" aria-label="Kiểm tra cảm biến">
      <div>
        <strong>Cảm biến từng ô</strong>
        <Button
          type="button"
          variant="outline"
          disabled={list.isFetching || busy}
          onClick={() => void list.refetch()}
        >
          Làm mới
        </Button>
      </div>
      {list.isPending ? (
        <p>Đang tải cấu hình…</p>
      ) : list.isError ? (
        <p role="alert">
          Chưa đọc được cấu hình cảm biến. Kiểm tra quyền và kết nối trước khi tiếp tục.
        </p>
      ) : rows.length === 0 ? (
        <p>Chưa tìm thấy ô tủ.</p>
      ) : (
        <>
          <p role="status">
            {count}/{rows.length} ô đã bật giám sát.{' '}
            {count !== rows.length &&
              (readOnly
                ? 'Báo quản lý kiểm tra các ô còn thiếu.'
                : manager
                  ? 'Kiểm tra các ô còn thiếu hoặc yêu cầu kỹ thuật viên làm lại trước khi bàn giao.'
                  : 'Kiểm tra trực tiếp cửa và cảm biến hoa trước khi gửi báo cáo.')}
          </p>
          {rows.map((s) => (
            <div key={s.slotId}>
              <strong>{s.slotCode}</strong>
              <span>
                {ready(s) ? 'Đã bật giám sát' : 'Chưa xác minh đủ'}
                <br />
                Thử mở lại cửa · {s.supportsManualRetry ? 'Đang bật' : 'Đang tắt'}
              </span>
              {!readOnly && ready(s) && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || list.isFetching}
                  aria-label={'Quyền thử mở lại cửa ô ' + s.slotCode}
                  onClick={() => {
                    setSelected(s.slotId);
                    setFirmware(false);
                    retryAccess.reset();
                  }}
                >
                  Quyền thử mở lại
                </Button>
              )}
              {!readOnly && !ready(s) && (
                <Button
                  type="button"
                  variant="outline"
                  aria-label={'Kiểm tra ô ' + s.slotCode}
                  onClick={() => {
                    setSelected(s.slotId);
                    setDoor(false);
                    setFlower(false);
                    setEnable(false);
                    save.reset();
                  }}
                >
                  Kiểm tra
                </Button>
              )}
            </div>
          ))}
        </>
      )}
      {slot && !readOnly && ready(slot) && (
        <SensorModal
          open
          title={'Quyền thử mở lại cửa ô ' + slot.slotCode}
          onClose={() => setSelected('')}
          closeDisabled={busy}
        >
          <div className="sensor-verification">
            <p>
              Quyền hiện {slot.supportsManualRetry ? 'đang bật' : 'đang tắt'}. Thay đổi này không mở
              cửa tủ.
            </p>
            {!slot.supportsManualRetry && (
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={firmware}
                  onChange={(e) => setFirmware(e.target.checked)}
                />
                Đã kiểm tra đúng bộ điều khiển và firmware hỗ trợ thử mở lại
              </label>
            )}
            {retryAccess.isError && <p role="alert">{retryAccess.error.message}</p>}
            <Button
              type="button"
              disabled={busy || list.isError || (!slot.supportsManualRetry && !firmware)}
              onClick={() =>
                retryAccess.mutate({ slotId: slot.slotId, enabled: !slot.supportsManualRetry })
              }
            >
              {slot.supportsManualRetry ? 'Tắt quyền thử mở lại' : 'Bật quyền thử mở lại'}
            </Button>
          </div>
        </SensorModal>
      )}
      {slot && !readOnly && !ready(slot) && (
        <SensorModal
          open
          title={'Kiểm tra cảm biến ô ' + slot.slotCode}
          onClose={() => setSelected('')}
          closeDisabled={save.isPending}
        >
          <div className="sensor-verification">
            <label>
              <input
                type="checkbox"
                checked={door}
                onChange={(e) => {
                  setDoor(e.target.checked);
                  setEnable(false);
                }}
              />
              Đã kiểm tra cảm biến cửa
            </label>
            <label>
              <input
                type="checkbox"
                checked={flower}
                onChange={(e) => {
                  setFlower(e.target.checked);
                  setEnable(false);
                }}
              />
              Đã kiểm tra cảm biến hoa
            </label>
            <label>
              <input
                type="checkbox"
                checked={enable}
                disabled={!door || !flower}
                onChange={(e) => setEnable(e.target.checked)}
              />
              Bật giám sát cho ô
            </label>
            {slot.supportsManualRetry && (
              <p>Lưu cấu hình mới sẽ tắt quyền thử lại lệnh mở cửa của ô này.</p>
            )}
            {save.isError && <p role="alert">{save.error.message}</p>}
            <Button
              type="button"
              disabled={
                !door ||
                !flower ||
                !enable ||
                save.isPending ||
                readOnly ||
                list.isError ||
                ready(slot)
              }
              onClick={() => save.mutate(slot.slotId)}
            >
              Lưu cấu hình
            </Button>
          </div>
        </SensorModal>
      )}
    </section>
  );
}
