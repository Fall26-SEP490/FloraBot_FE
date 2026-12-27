'use client';

import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Plus } from '@florabot/ui';
import { Modal } from '@/shared/components/Modal';

function isUsb(port: SerialPort) {
  return port.getInfo().usbVendorId != null;
}

function usbLabel(port: SerialPort) {
  const { usbVendorId, usbProductId } = port.getInfo();
  const device = [usbVendorId, usbProductId]
    .map((id) => id?.toString(16).padStart(4, '0').toUpperCase() ?? '—')
    .join(':');
  const name = device === '10C4:EA60' ? 'CP210x' : device === '1A86:7523' ? 'CH340' : 'USB Serial';
  return { name, device };
}

export function Esp32PortDialog({
  hardwareId,
  installFirmware,
  onChoose,
}: {
  hardwareId: string;
  installFirmware: boolean;
  onChoose: (port: SerialPort | null) => void;
}) {
  const group = useId();
  const [ports, setPorts] = useState<SerialPort[] | null>(null);
  const [selected, setSelected] = useState<SerialPort | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const serial = navigator.serial;
    let version = 0;
    async function refresh() {
      const current = ++version;
      try {
        const available = (await serial.getPorts()).filter(isUsb);
        if (current !== version) return;
        setPorts(available);
        setSelected((port) => (port && available.includes(port) ? port : null));
      } catch {
        if (current !== version) return;
        setPorts([]);
        setError('Không đọc được danh sách cổng. Hãy chọn cổng qua trình duyệt.');
      }
    }
    void refresh();
    serial.addEventListener('connect', refresh);
    serial.addEventListener('disconnect', refresh);
    return () => {
      version++;
      serial.removeEventListener('connect', refresh);
      serial.removeEventListener('disconnect', refresh);
    };
  }, []);

  async function requestPort() {
    setRequesting(true);
    setSelected(null);
    setError('');
    try {
      // The browser requires a direct user gesture for a new port grant.
      const port = await navigator.serial.requestPort();
      if (!isUsb(port)) {
        setError('Hãy chọn cổng USB của bo ESP32.');
        return;
      }
      setPorts((current) => (current?.includes(port) ? current : [...(current ?? []), port]));
      setSelected(port);
    } catch (cause) {
      setError(
        cause instanceof DOMException && cause.name === 'NotFoundError'
          ? 'Bạn chưa chọn cổng USB.'
          : 'Không kết nối được với cổng USB. Kiểm tra quyền của trình duyệt rồi thử lại.',
      );
    } finally {
      setRequesting(false);
    }
  }

  return createPortal(
    <Modal
      open
      title="Chọn cổng USB"
      description={`${installFirmware ? 'Nạp firmware và cấu hình' : 'Nạp cấu hình'} cho ${hardwareId}`}
      size="sm"
      className="esp32-port-dialog"
      onClose={() => onChoose(null)}
      closeDisabled={requesting}
    >
      {ports === null ? (
        <p role="status">Đang tìm cổng USB…</p>
      ) : ports.length ? (
        <fieldset>
          <legend>Cổng đã ghép nối</legend>
          {ports.map((port, index) => {
            const { name, device } = usbLabel(port);
            return (
              <label key={device + index} htmlFor={group + index}>
                <input
                  id={group + index}
                  type="radio"
                  name={group}
                  checked={selected === port}
                  disabled={requesting}
                  onChange={() => {
                    setError('');
                    setSelected(port);
                  }}
                />
                <span>
                  {name}
                  {ports.length > 1 && ` · Thiết bị ${index + 1}`}
                  <small>USB {device}</small>
                </span>
              </label>
            );
          })}
        </fieldset>
      ) : (
        <p role="status">
          Chưa có cổng USB đã ghép nối. Cắm bo ESP32 vào máy tính rồi chọn cổng bên dưới.
        </p>
      )}
      {ports && ports.length > 1 && (
        <p>Nếu các bo giống nhau, hãy chọn cổng qua trình duyệt để xem số COM.</p>
      )}
      <Button variant="outline" type="button" disabled={requesting || !ports} onClick={requestPort}>
        <Plus size={17} aria-hidden /> Chọn cổng qua trình duyệt
      </Button>
      {error && <p role="alert">{error}</p>}
      <div className="management-modal-actions">
        <Button
          type="button"
          variant="outline"
          disabled={requesting}
          onClick={() => onChoose(null)}
        >
          Hủy
        </Button>
        <Button
          type="button"
          disabled={requesting || !selected || !ports?.includes(selected)}
          onClick={() => onChoose(selected)}
        >
          Bắt đầu nạp
        </Button>
      </div>
    </Modal>,
    document.body,
  );
}
