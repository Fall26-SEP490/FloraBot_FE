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

export function RentalAddressPicker({
  address,
  onChange,
}: {
  address: string;
  onChange: (value: string, pin?: { latitude: number; longitude: number } | null) => void;
}) {
  const [mapOpen, setMapOpen] = useState(false);
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [lookup, setLookup] = useState<'idle' | 'loading' | 'error'>('idle');
  const [searchVersion, setSearchVersion] = useState(0);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  function updateAddress(value: string, point: typeof pin = null) {
    request.current?.abort();
    setLookup('idle');
    setPin(point);
    onChange(value, point);
  }

  async function selectPin(latitude: number, longitude: number) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setSearchVersion((version) => version + 1);
    setPin({ latitude, longitude });
    setLookup('loading');
    onChange('');
    try {
      const value = await fetchGoongAddressAtPoint(latitude, longitude, controller.signal);
      if (controller.signal.aborted) return;
      if (value.length > 200) throw new Error('Địa chỉ vượt quá 200 ký tự.');
      onChange(value, { latitude, longitude });
      setLookup('idle');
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
      {lookup === 'error' && (
        <p role="alert" className="kiosk-field-error">
          Chưa lấy được địa chỉ tại ghim. Hãy đổi vị trí hoặc chọn gợi ý.
        </p>
      )}
    </div>
  );
}
