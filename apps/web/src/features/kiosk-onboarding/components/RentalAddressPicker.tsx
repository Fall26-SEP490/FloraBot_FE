import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { MapPin } from '@florabot/ui';
import { KioskAddressField } from '../../kiosk-location/components/KioskAddressField';
import { fetchGoongAddressAtPoint } from '../../kiosk-location/kiosk-location.api';

const KioskPickerMap = dynamic(() => import('../../kiosk-location/components/KioskPickerMap'), {
  ssr: false,
  loading: () => (
    <p className="rental-map-loading" role="status">
      Đang tải bản đồ…
    </p>
  ),
});

function normalizeArea(value: string) {
  const name = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(?:tp|thanh pho|tinh) /, '')
    .replace(/ city$/, '');

  if (['hcm', 'h c m', 'ho chi minh', 'sai gon', 'saigon'].includes(name)) {
    return 'ho chi minh';
  }
  return name;
}

export function isRentalAddressInArea(address: string, areaName: string) {
  const area = normalizeArea(areaName);
  const parts = address.split(',').map(normalizeArea).filter(Boolean);
  if (['viet nam', 'vietnam'].includes(parts.at(-1) ?? '')) parts.pop();
  // Do not match a street or venue name against the configured area.
  const administrativeParts = parts.length > 1 ? parts.slice(1) : parts;
  if (area === 'ho chi minh') {
    // Goong can still return province names from before the 2025 merger.
    const province = parts.at(-1);
    return province === area || province === 'binh duong' || province === 'ba ria vung tau';
  }
  return Boolean(area) && administrativeParts.includes(area);
}

export function RentalAddressPicker({
  address,
  areaName,
  onChange,
}: {
  address: string;
  areaName?: string;
  onChange: (value: string, pin?: { latitude: number; longitude: number } | null) => void;
}) {
  const [mapOpen, setMapOpen] = useState(false);
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [lookup, setLookup] = useState<'idle' | 'loading' | 'error'>('idle');
  const [outsideArea, setOutsideArea] = useState(false);
  const [searchVersion, setSearchVersion] = useState(0);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  function updateAddress(value: string, point: typeof pin = null) {
    request.current?.abort();
    setLookup('idle');
    const rejected = Boolean(point && areaName && !isRentalAddressInArea(value, areaName));
    const acceptedPin = rejected ? null : point;
    setOutsideArea(rejected);
    setPin(acceptedPin);
    onChange(value, acceptedPin);
  }

  async function selectPin(latitude: number, longitude: number) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setSearchVersion((version) => version + 1);
    setPin({ latitude, longitude });
    setOutsideArea(false);
    setLookup('loading');
    onChange('');
    try {
      const value = await fetchGoongAddressAtPoint(latitude, longitude, controller.signal);
      if (controller.signal.aborted) return;
      if (value.length > 200) throw new Error('Địa chỉ vượt quá 200 ký tự.');
      updateAddress(value, { latitude, longitude });
    } catch {
      if (!controller.signal.aborted) setLookup('error');
    }
  }

  return (
    <div className="rental-address-picker">
      <KioskAddressField
        key={searchVersion}
        label="Địa chỉ muốn lắp"
        placeholder="Tìm đường hoặc địa điểm"
        hint={
          mapOpen || lookup !== 'idle'
            ? ''
            : areaName
              ? `Chọn gợi ý hoặc ghim vị trí trong khu vực ${areaName}.`
              : 'Chọn gợi ý hoặc ghim vị trí. Quản lý sẽ dùng địa chỉ này để duyệt.'
        }
        labelAction={
          <button
            type="button"
            className="rental-map-toggle"
            aria-expanded={mapOpen}
            aria-label={mapOpen ? 'Ẩn bản đồ' : 'Chọn trên bản đồ'}
            onClick={() => setMapOpen((open) => !open)}
          >
            <MapPin size={16} aria-hidden="true" />
            {mapOpen ? 'Ẩn bản đồ' : 'Bản đồ'}
          </button>
        }
        value={address}
        located={pin !== null && Boolean(address)}
        onChange={updateAddress}
        onSelect={(value, latitude, longitude) => updateAddress(value, { latitude, longitude })}
      />
      {mapOpen && (
        <KioskPickerMap
          latitude={pin?.latitude ?? null}
          longitude={pin?.longitude ?? null}
          onLocationSelect={selectPin}
          ariaLabel="Bản đồ chọn địa chỉ lắp đặt"
          scrollZoom={false}
        />
      )}
      {lookup === 'loading' && <p role="status">Đang tìm địa chỉ…</p>}
      {outsideArea && (
        <p role="alert" className="kiosk-field-error">
          Địa chỉ này chưa được xác nhận thuộc khu vực {areaName}. Hãy chọn địa chỉ khác hoặc đổi
          khu vực kho tủ.
        </p>
      )}
      {lookup === 'error' && (
        <p role="alert" className="kiosk-field-error">
          Chưa lấy được địa chỉ tại ghim. Hãy đổi vị trí hoặc chọn gợi ý.
        </p>
      )}
    </div>
  );
}
