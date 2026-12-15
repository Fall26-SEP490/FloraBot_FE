import dynamic from 'next/dynamic';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { Button } from '@florabot/ui';
import { KioskAddressField } from '../../kiosk-location/components/KioskAddressField';

export interface RentalKioskDraft {
  address: string;
  latitude: string;
  longitude: string;
  walkInSlots: string;
  preorderSlots: string;
  annualRentalPrice: string;
}

const KioskPickerMap = dynamic(() => import('../../kiosk-location/components/KioskPickerMap'), {
  ssr: false,
  loading: () => <p role="status">Đang tải bản đồ…</p>,
});

export function hasRentalLocation({ address, latitude, longitude }: RentalKioskDraft) {
  return (
    Boolean(address.trim() && latitude.trim() && longitude.trim()) &&
    Math.abs(Number(latitude)) <= 90 &&
    Math.abs(Number(longitude)) <= 180
  );
}

export function RentalKioskFields({
  physical,
  onChange,
  minimumSlots,
}: {
  physical: RentalKioskDraft;
  onChange: Dispatch<SetStateAction<RentalKioskDraft>>;
  minimumSlots?: number;
}) {
  const [mapOpen, setMapOpen] = useState(false);
  const slotCount = Number(physical.walkInSlots) + Number(physical.preorderSlots);
  return (
    <>
      <fieldset className="kiosk-form-group">
        <legend>Vị trí kiosk</legend>
        <KioskAddressField
          value={physical.address}
          located={hasRentalLocation(physical)}
          onChange={(address) =>
            onChange((current) => ({ ...current, address, latitude: '', longitude: '' }))
          }
          onSelect={(address, latitude, longitude) => {
            onChange((current) =>
              current.address === physical.address &&
              current.latitude === physical.latitude &&
              current.longitude === physical.longitude
                ? { ...current, address, latitude: String(latitude), longitude: String(longitude) }
                : current,
            );
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="rental-map-toggle"
          aria-expanded={mapOpen}
          onClick={() => setMapOpen((current) => !current)}
        >
          {mapOpen ? 'Ẩn bản đồ' : 'Chọn trên bản đồ'}
        </Button>
        {mapOpen && (
          <KioskPickerMap
            latitude={physical.latitude.trim() ? Number(physical.latitude) : null}
            longitude={physical.longitude.trim() ? Number(physical.longitude) : null}
            ariaLabel="Bản đồ chọn vị trí tủ cho thuê"
            scrollZoom={false}
            onLocationSelect={(lat, lon) => {
              onChange((current) => ({
                ...current,
                latitude: lat.toFixed(6),
                longitude: lon.toFixed(6),
              }));
            }}
          />
        )}
      </fieldset>
      <fieldset className="kiosk-form-group">
        <legend>Bố trí ô và giá cho thuê</legend>
        <div className="form-fields-grid-2">
          {(
            [
              ['walkInSlots', 'Số ô bán sẵn'],
              ['preorderSlots', 'Số ô đặt trước'],
            ] as const
          ).map(([key, label]) => (
            <div className="kiosk-form-field" key={key}>
              <label htmlFor={`rental-inventory-${key}`}>{label}</label>
              <input
                id={`rental-inventory-${key}`}
                type="number"
                min={0}
                max={50}
                step={1}
                required
                value={physical[key]}
                onChange={(event) => onChange({ ...physical, [key]: event.target.value })}
              />
            </div>
          ))}
        </div>
        <p className="quiet">
          Tổng {slotCount} ô.{' '}
          {minimumSlots
            ? `Tủ hiện có ${minimumSlots} ô. Chỉ được giữ nguyên hoặc tăng số ô.`
            : 'Nhập đúng số cửa vật lý trên thiết bị.'}
        </p>
        <div className="kiosk-form-field">
          <label htmlFor="rental-inventory-annual-price">Giá thuê cả tủ trong 12 tháng (đ)</label>
          <input
            id="rental-inventory-annual-price"
            required
            type="number"
            min={1}
            max={Number.MAX_SAFE_INTEGER}
            step={1}
            value={physical.annualRentalPrice}
            onChange={(event) => onChange({ ...physical, annualRentalPrice: event.target.value })}
          />
        </div>
      </fieldset>
    </>
  );
}
