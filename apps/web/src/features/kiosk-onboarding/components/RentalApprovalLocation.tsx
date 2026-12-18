import { useState } from 'react';
import { KioskAddressField } from '../../kiosk-location/components/KioskAddressField';
import KioskPickerMap from '../../kiosk-location/components/KioskPickerMap';

export function RentalApprovalLocation({
  address = '',
  lat,
  lng,
  region,
  fee,
}: {
  address?: string;
  lat?: number | null;
  lng?: number | null;
  region?: string | null;
  fee?: number;
}) {
  const [point, setPoint] = useState({ address, lat: lat ?? null, lng: lng ?? null });
  const located = point.lat !== null && point.lng !== null;
  const parts = point.address
    .split(',')
    .map((x) => x.trim())
    .filter((x) => !/^việt nam$|^vietnam$/i.test(x));
  const area = /hồ chí minh|ho chi minh/i.test(point.address)
    ? 'HCM'
    : /hà nội|ha noi/i.test(point.address)
      ? 'HN'
      : /đà nẵng|da nang/i.test(point.address)
        ? 'DN'
        : (parts.at(-1) ?? '');
  const [custom, setCustom] = useState(region ?? '');
  return (
    <div className="rental-approval-location">
      <KioskAddressField
        label={fee ? 'Địa chỉ kiosk' : 'Địa chỉ muốn lắp'}
        value={point.address}
        located={located}
        onChange={(address) => {
          setPoint({ address, lat: null, lng: null });
          setCustom('');
        }}
        onSelect={(address, lat, lng) => {
          setPoint({ address, lat, lng });
          setCustom('');
        }}
      />
      <input type="hidden" name="address" value={point.address} />
      <input type="hidden" name="lat" value={point.lat ?? ''} />
      <input type="hidden" name="lng" value={point.lng ?? ''} />
      {located && (
        <>
          <KioskPickerMap
            latitude={point.lat}
            longitude={point.lng}
            scrollZoom={false}
            onLocationSelect={(lat, lng) => setPoint({ ...point, lat, lng })}
          />
          <label>
            Khu vực
            <input
              required
              maxLength={50}
              name="region"
              value={custom || area}
              onChange={(e) => setCustom(e.target.value)}
            />
          </label>
        </>
      )}
      {!located && <p role="status">Chọn địa chỉ từ gợi ý để xác nhận trên bản đồ.</p>}
      {fee !== undefined && (
        <button disabled={!located}>Duyệt · {fee.toLocaleString('vi-VN')} đ / năm</button>
      )}
    </div>
  );
}
