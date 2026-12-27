'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button, Eye, EyeOff } from '@florabot/ui';
import { ConfirmDialog } from '@/shared/components/Modal';
import { downloadEsp32, Esp32RequestError, readEsp32 } from './esp32-config';
import { Esp32PortDialog } from './Esp32PortDialog';
import { parseConfigHeader, validateConfig, type DeviceFields } from './usb/config.mjs';

const supported = () =>
  typeof window !== 'undefined' && window.isSecureContext && 'serial' in navigator;

async function awaitHeartbeat(
  path: string,
  hardwareId: string,
  previous: number,
  signal: AbortSignal,
) {
  const deadline = Date.now() + 90_000;
  while (!signal.aborted && Date.now() < deadline) {
    const info = await readEsp32(path, signal);
    if (info.hardwareId !== hardwareId) throw new Error('Định danh tủ đã thay đổi.');
    const received = Date.parse(info.lastHeartbeatAt ?? '') || 0;
    if (info.status === 'ONLINE' && received > previous) return info.lastHeartbeatAt;
    await new Promise((resolve) => window.setTimeout(resolve, 4500));
  }
  return null;
}

export function Esp32UsbProvisioner({
  path,
  hardwareId,
  onClose,
  onHeartbeat,
}: {
  path: string;
  hardwareId: string;
  onClose: () => void;
  onHeartbeat?: () => void;
}) {
  const fields = useRef<DeviceFields | null>(null);
  const active = useRef<AbortController | null>(null);
  const label = useId();
  const wifiFormId = useId();
  const wifiPasswordId = useId();
  const [showWifiPassword, setShowWifiPassword] = useState(false);
  const [portPrompt, setPortPrompt] = useState<{
    installFirmware: boolean;
    resolve: (port: SerialPort | null) => void;
  } | null>(null);
  const [ready, setReady] = useState(false);
  const available = supported();
  const [busy, setBusy] = useState(false);
  const [written, setWritten] = useState(false);
  const showWifiForm = available && ready && !written;
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [transferPrompt, setTransferPrompt] = useState<{
    from: string;
    to: string;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const transferPromptRef = useRef<{ resolve: (ok: boolean) => void } | null>(null);

  const openTransferPrompt = (from: string, to: string) =>
    new Promise<boolean>((resolve) => {
      transferPromptRef.current = { resolve };
      setTransferPrompt({ from, to, resolve });
    });

  const settleTransferPrompt = (ok: boolean) => {
    transferPromptRef.current = null;
    transferPrompt?.resolve(ok);
    setTransferPrompt(null);
  };

  useEffect(() => {
    return () => {
      transferPromptRef.current?.resolve(false);
      transferPromptRef.current = null;
      active.current?.abort();
      fields.current = null;
    };
  }, []);

  async function authorize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const input = event.currentTarget.elements.namedItem('password') as HTMLInputElement;
    const password = input.value;
    input.value = '';
    if (!password || new TextEncoder().encode(password).length > 72) {
      setError('Kiểm tra lại mật khẩu hiện tại.');
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError('');
    try {
      const file = await downloadEsp32(path, password, controller.signal);
      if (file.size > 16 * 1024) throw new Error('File cấu hình vượt kích thước cho phép.');
      const parsed = parseConfigHeader(await file.text());
      if (parsed.hardwareId !== hardwareId) throw new Error('File cấu hình chưa đúng với tủ này.');
      if (controller.signal.aborted) return;
      fields.current = parsed;
      setReady(true);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Esp32RequestError
            ? cause.message
            : 'Chưa lấy được cấu hình cho đúng tủ.',
        );
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function flash(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || !fields.current) return;
    const data = new FormData(event.currentTarget);
    const secret = event.currentTarget.elements.namedItem('wifiPassword') as HTMLInputElement;
    const config = {
      ...fields.current,
      wifiSsid: String(data.get('wifiSsid') ?? ''),
      wifiPassword: secret.value,
    };
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setShowWifiPassword(false);
    setError('');
    setMessage('');
    setProgress(0);
    try {
      validateConfig(config);
      const installFirmware = data.has('installFirmware');
      const port = await new Promise<SerialPort | null>((resolve) => {
        controller.signal.addEventListener('abort', () => resolve(null), { once: true });
        setPortPrompt({ installFirmware, resolve });
      });
      if (controller.signal.aborted) return;
      setPortPrompt(null);
      if (!port) return;
      const [flasher, tools] = await Promise.all([import('./usb/flash.mjs'), import('esptool-js')]);
      controller.signal.throwIfAborted();
      let previous = 0;
      await flasher.flashEsp32(
        {
          port,
          config,
          installFirmware,
          firmwareBase: '/api/esp32-firmware',
          confirmTransfer: openTransferPrompt,
          beforeWrite: async () => {
            const current = await readEsp32(path, controller.signal);
            controller.signal.throwIfAborted();
            if (
              !current.canDownload ||
              !current.mqttClientIdsMatch ||
              current.hardwareId !== hardwareId
            ) {
              throw new Error('Ca lắp đặt hoặc định danh tủ đã thay đổi.');
            }
            previous = Date.parse(current.lastHeartbeatAt ?? '') || 0;
          },
          onProgress(percent) {
            if (controller.signal.aborted) return;
            setProgress(percent);
            setMessage('Đang nạp qua USB…');
          },
          onStatus(status) {
            if (!controller.signal.aborted) setMessage(status);
          },
        },
        tools,
      );
      if (controller.signal.aborted) return;
      fields.current = null;
      secret.value = '';
      setWritten(true);
      setProgress(100);
      setMessage('Đã nạp qua USB. Vùng journal giữ nguyên. Đang chờ heartbeat mới.');
      const heartbeat = await awaitHeartbeat(path, hardwareId, previous, controller.signal);
      if (!controller.signal.aborted) {
        if (heartbeat) onHeartbeat?.();
        setMessage(
          heartbeat
            ? 'Tủ đã gửi heartbeat mới về hệ thống.'
            : 'Chưa thấy heartbeat mới. Kiểm tra Wi-Fi và trạng thái tủ.',
        );
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : 'Chưa hoàn tất kiểm tra thiết bị.');
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="esp32-usb" aria-labelledby={label}>
      <h3 id={label}>Nạp ESP32 qua USB</h3>
      {!available && <p>Dùng Chrome hoặc Edge trên máy tính để kết nối USB.</p>}
      {available && !ready && (
        <form className="esp32-password" onSubmit={authorize}>
          <label>
            Mật khẩu hiện tại
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              disabled={busy}
            />
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang xác thực…' : 'Xác thực để nạp'}
          </Button>
        </form>
      )}
      {showWifiForm && (
        <form id={wifiFormId} className="esp32-password" onSubmit={flash}>
          <label>
            Tên Wi-Fi
            <input name="wifiSsid" maxLength={32} required disabled={busy} />
          </label>
          <div className="esp32-wifi-field">
            <label htmlFor={wifiPasswordId}>Mật khẩu Wi-Fi</label>
            <div className="esp32-wifi-input">
              <input
                id={wifiPasswordId}
                name="wifiPassword"
                type={showWifiPassword ? 'text' : 'password'}
                maxLength={64}
                autoComplete="new-password"
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
              />
              <button
                type="button"
                aria-label={showWifiPassword ? 'Ẩn mật khẩu Wi-Fi' : 'Hiện mật khẩu Wi-Fi'}
                aria-controls={wifiPasswordId}
                aria-pressed={showWifiPassword}
                disabled={busy}
                onClick={() => setShowWifiPassword((visible) => !visible)}
              >
                {showWifiPassword ? (
                  <EyeOff size={19} aria-hidden />
                ) : (
                  <Eye size={19} aria-hidden />
                )}
              </button>
            </div>
          </div>
          <label className="esp32-usb-checkbox">
            <input name="installFirmware" type="checkbox" disabled={busy} />
            Nạp cả firmware lần đầu hoặc khi đổi phiên bản
          </label>
        </form>
      )}
      {portPrompt && (
        <Esp32PortDialog
          hardwareId={hardwareId}
          installFirmware={portPrompt.installFirmware}
          onChoose={portPrompt.resolve}
        />
      )}
      {(progress > 0 || written) && (
        <progress max={100} value={progress} aria-label="Tiến độ nạp ESP32" />
      )}
      {written && <p>Ghi USB và kiểm tra journal thành công.</p>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      <div className={showWifiForm ? 'esp32-usb-actions' : 'esp32-actions'}>
        {showWifiForm && (
          <Button
            type="submit"
            form={wifiFormId}
            aria-haspopup="dialog"
            disabled={busy && !portPrompt}
          >
            Chọn cổng USB
          </Button>
        )}
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          Đóng
        </Button>
      </div>
      <ConfirmDialog
        open={!!transferPrompt}
        title="Chuyển cấu hình bo ESP32?"
        description={
          transferPrompt ? `Chuyển bo từ ${transferPrompt.from} sang ${transferPrompt.to}?` : ''
        }
        confirmLabel="Chuyển bo"
        variant="danger"
        onCancel={() => settleTransferPrompt(false)}
        onConfirm={() => settleTransferPrompt(true)}
      />
    </section>
  );
}
