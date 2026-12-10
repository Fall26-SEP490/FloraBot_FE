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
  const [pairedAddress, setPairedAddress] = useState(
    physical.latitude && physical.longitude ? physical.address.trim() || null : null,
  );
  const slotCount = Number(physical.walkInSlots) + Number(physical.preorderSlots);
  return (
    <>
      <fieldset className="kiosk-form-group">
        <legend>Vị trí kiosk</legend>
        <KioskAddressField
          value={physical.address}
          onChange={(address) => {
            const resetPin = pairedAddress !== null && address.trim() !== pairedAddress;
            if (resetPin) setPairedAddress(null);
            onChange((current) => ({
              ...current,
              address,
              ...(resetPin ? { latitude: '', longitude: '' } : {}),
            }));
          }}
          onSelect={(address, latitude, longitude) => {
            setPairedAddress(address.trim());
            onChange((current) =>
              current.address === physical.address &&
              current.latitude === physical.latitude &&
              current.longitude === physical.longitude
                ? { ...current, address, latitude: String(latitude), longitude: String(longitude) }
                : current,
            );
          }}
        />
        <div className="form-fields-grid-2">
          {(
            [
              ['latitude', 'Vĩ độ', 90],
              ['longitude', 'Kinh độ', 180],
            ] as const
          ).map(([key, label, limit]) => (
            <div className="kiosk-form-field" key={key}>
              <label htmlFor={`rental-inventory-${key}`}>{label}</label>
              <input
                id={`rental-inventory-${key}`}
                type="number"
                step="any"
                min={-limit}
                max={limit}
                required
                value={physical[key]}
                onChange={(event) => {
                  setPairedAddress(physical.address.trim() || null);
                  const value = event.target.value;
                  onChange((current) => ({ ...current, [key]: value }));
                }}
              />
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          aria-expanded={mapOpen}
          onClick={() => setMapOpen((current) => !current)}
        >
          {mapOpen ? 'Ẩn bản đồ' : 'Chọn tọa độ trên bản đồ'}
        </Button>
        {mapOpen && (
          <KioskPickerMap
            latitude={physical.latitude.trim() ? Number(physical.latitude) : null}
            longitude={physical.longitude.trim() ? Number(physical.longitude) : null}
            ariaLabel="Bản đồ chọn vị trí tủ cho thuê"
            scrollZoom={false}
            onLocationSelect={(lat, lon) => {
              setPairedAddress(physical.address.trim() || null);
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
            ? `Tủ hiện có ${minimumSlots} ô. Bạn có thể giữ nguyên hoặc tăng tổng số ô.`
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
