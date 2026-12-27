'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Button, ChevronDown, KeyRound } from '@florabot/ui';
import { ApiError, request } from '@/shared/lib/api';
import { ConfirmDialog } from '@/shared/components/Modal';
import type { KioskConnectionKey } from '../installations.types';

type PanelProps = {
  scope: 'manager' | 'technician';
  resourceId: string;
  kioskCode?: string | null;
};

export function KioskConnectionKeyPanel(props: PanelProps) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="manager-device-settings kiosk-connection-key"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="connection-key-icon">
          <KeyRound size={18} aria-hidden="true" />
        </span>
        <span>Thiết bị và khóa kết nối</span>
        <ChevronDown className="connection-key-chevron" size={18} aria-hidden="true" />
      </summary>
      {open && <KeyActions key={props.resourceId} {...props} />}
    </details>
  );
}

function KeyActions({ scope, resourceId, kioskCode }: PanelProps) {
  const active = useRef<AbortController | null>(null);
  const fieldId = useId();
  const [pending, setPending] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [keyInfo, setKeyInfo] = useState<KioskConnectionKey | null>(null);
  const [error, setError] = useState<{ message: string; unavailable: boolean } | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const base =
    scope === 'manager'
      ? `/operations/kiosks/${encodeURIComponent(resourceId)}`
      : `/staff/kiosk-installations/${encodeURIComponent(resourceId)}`;

  useEffect(() => () => active.current?.abort(), []);

  async function loadKey(rotate = false) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError(null);
    setCopyStatus('');
    setKeyInfo(null);
    try {
      const result = await request<KioskConnectionKey>(
        base + (rotate ? '/provision-key' : '/connection-key'),
        undefined,
        !rotate,
        'POST',
        undefined,
        'json',
        15_000,
        controller.signal,
      );
      if (!controller.signal.aborted) setKeyInfo(result);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError({
          message: cause instanceof Error ? cause.message : 'Không tải được khóa API.',
          unavailable: !rotate && cause instanceof ApiError && cause.status === 409,
        });
      }
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setPending(false);
        setConfirmRotate(false);
      }
    }
  }

  return (
    <div className="connection-key-body">
      {keyInfo ? (
        <>
          <dl className="connection-key-device">
            {kioskCode && (
              <div>
                <dt>Mã tủ</dt>
                <dd>
                  <strong>{kioskCode}</strong>
                </dd>
              </div>
            )}
            <div>
              <dt>Kiosk ID</dt>
              <dd>
                <code>{keyInfo.kioskId}</code>
              </dd>
            </div>
          </dl>
          <div className="connection-key-field">
            <label htmlFor={fieldId}>Khóa bí mật thiết bị (Device API Key)</label>
            <input id={fieldId} type="text" value={keyInfo.apiKey} readOnly spellCheck={false} />
          </div>
          <div className="connection-key-actions">
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(JSON.stringify(keyInfo));
                  setCopyStatus('Đã sao chép cấu hình kiosk.');
                } catch {
                  setCopyStatus('Không sao chép được. Hãy sao chép khóa từ ô phía trên.');
                }
              }}
            >
              Sao chép cấu hình
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setKeyInfo(null);
                setCopyStatus('');
              }}
            >
              Ẩn khóa
            </Button>
          </div>
          {copyStatus && (
            <p className="connection-key-feedback" role="status">
              {copyStatus}
            </p>
          )}
        </>
      ) : (
        <div className="connection-key-actions">
          <Button variant="outline" disabled={pending} onClick={() => void loadKey()}>
            {pending ? 'Đang tải…' : 'Xem khóa API'}
          </Button>
          {scope === 'manager' && error?.unavailable && (
            <Button variant="outline" onClick={() => setConfirmRotate(true)}>
              Cấp lại khóa API
            </Button>
          )}
        </div>
      )}
      {error && (
        <p className="connection-key-feedback" role="alert">
          {error.message}
        </p>
      )}
      <ConfirmDialog
        open={confirmRotate}
        title="Cấp lại khóa API thiết bị?"
        description="Khóa cũ sẽ hết hiệu lực. Cần dùng khóa mới để cấu hình lại màn hình kiosk."
        confirmLabel="Cấp lại khóa"
        onCancel={() => setConfirmRotate(false)}
        onConfirm={() => void loadKey(true)}
        pending={pending}
      />
    </div>
  );
}
