import { useState } from 'react';
import Select from '@/shared/components/Select';
import { KIOSK_REGIONS } from '../../installations/installations.constants';
import { KioskAddressField } from '../../kiosk-location/components/KioskAddressField';

export function RentalApprovalLocation({ address, fee }: { address: string; fee: number }) {
  const [location, setLocation] = useState({ address, lat: '', lng: '' });
  const located = Boolean(location.lat && location.lng);
  return (
    <div className="rental-approval-location">
      <KioskAddressField
        value={location.address}
        located={located}
        onChange={(address) => setLocation({ address, lat: '', lng: '' })}
        onSelect={(address, lat, lng) =>
          setLocation({ address, lat: String(lat), lng: String(lng) })
        }
      />
      <input type="hidden" name="address" value={location.address} />
      <input type="hidden" name="lat" value={location.lat} />
      <input type="hidden" name="lng" value={location.lng} />
      <label>
        Khu vực
        <Select name="region" required defaultValue="HCM">
          {KIOSK_REGIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
      </label>
      <button disabled={!located}>Duyệt · {fee.toLocaleString('vi-VN')} đ / năm</button>
      {!located && <p role="status">Chọn địa chỉ từ gợi ý để xác nhận vị trí trước khi duyệt.</p>}
    </div>
  );
}
