import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MapPin, Search } from '@florabot/ui';
import { fetchGoongPlaceDetail, fetchGoongPlacePredictions } from '../kiosk-location.api';
import type { GoongPrediction } from '../kiosk-location.types';
import './kiosk-address-field.css';

type AddressSearch =
  | { status: 'idle' | 'loading' | 'empty' | 'error' }
  | { status: 'ready'; predictions: GoongPrediction[] };

interface KioskAddressFieldProps {
  label?: string;
  labelAction?: ReactNode;
  hint?: string;
  placeholder?: string;
  value: string;
  located: boolean;
  onChange: (address: string) => void;
  onSelect: (address: string, latitude: number, longitude: number) => void;
}

export function KioskAddressField({
  label = 'Địa chỉ kiosk',
  labelAction,
  hint = 'Chọn địa chỉ trong danh sách gợi ý hoặc ghim trên bản đồ.',
  placeholder = 'Nhập số nhà, tên đường hoặc địa điểm',
  value,
  located,
  onChange,
  onSelect,
}: KioskAddressFieldProps) {
  const id = useId();
  const listId = `${id}-suggestions`;
  const hintId = `${id}-hint`;
  const request = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [search, setSearch] = useState<AddressSearch>({ status: 'idle' });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [detail, setDetail] = useState<'idle' | 'loading' | 'error'>('idle');
  const options = search.status === 'ready' ? search.predictions : [];
  const expanded = open && options.length > 0;

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      request.current?.abort();
    },
    [],
  );

  function startRequest() {
    clearTimeout(timer.current);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    return controller.signal;
  }

  function changeAddress(address: string) {
    const signal = startRequest();
    onChange(address);
    setDetail('idle');
    setActive(-1);
    const searchable = address.trim().length >= 3;
    setOpen(searchable);
    setSearch({ status: searchable ? 'loading' : 'idle' });
    if (!searchable) return;

    timer.current = setTimeout(() => {
      void fetchGoongPlacePredictions(address, { signal })
        .then((predictions) => {
          if (signal.aborted) return;
          setSearch(predictions.length ? { status: 'ready', predictions } : { status: 'empty' });
        })
        .catch(() => {
          if (!signal.aborted) setSearch({ status: 'error' });
        });
    }, 300);
  }

  async function selectAddress(prediction: GoongPrediction) {
    const signal = startRequest();
    setOpen(false);
    setSearch({ status: 'idle' });
    setActive(-1);
    setDetail('loading');

    try {
      const place = await fetchGoongPlaceDetail(prediction.place_id, { signal });
      if (signal.aborted) return;
      const address = [place.formatted_address, prediction.description]
        .map((candidate) => candidate?.trim())
        .find((candidate) => candidate && candidate.length <= 200);
      if (!address) {
        setDetail('error');
        return;
      }
      setDetail('idle');
      onSelect(address, place.geometry.location.lat, place.geometry.location.lng);
    } catch {
      if (!signal.aborted) setDetail('error');
    }
  }

  return (
    <div className="kiosk-form-field">
      {labelAction ? (
        <div className="kiosk-address-heading">
          <label htmlFor={id}>{label}</label>
          {labelAction}
        </div>
      ) : (
        <label htmlFor={id}>{label}</label>
      )}
      <div className="kiosk-address-combobox-wrap">
        <div className="kiosk-address-input-shell">
          <Search size={16} aria-hidden="true" className="kiosk-address-search-icon" />
          <input
            id={id}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
            aria-describedby={hintId}
            autoComplete="off"
            placeholder={placeholder}
            required
            pattern=".*\S.*"
            maxLength={200}
            value={value}
            onChange={(event) => changeAddress(event.target.value)}
            onFocus={() => setOpen(search.status !== 'idle')}
            onBlur={() => setOpen(false)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && open) {
                event.preventDefault();
                event.stopPropagation();
                setOpen(false);
                setActive(-1);
              } else if (options.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                event.preventDefault();
                setOpen(true);
                setActive((index) =>
                  event.key === 'ArrowDown'
                    ? (index + 1) % options.length
                    : index <= 0
                      ? options.length - 1
                      : index - 1,
                );
              } else if (event.key === 'Enter' && expanded) {
                event.preventDefault();
                void selectAddress(options[Math.max(active, 0)]);
              }
            }}
          />
        </div>
        {expanded ? (
          <div className="kiosk-address-dropdown">
            <div
              id={listId}
              role="listbox"
              aria-label="Địa chỉ gợi ý"
              className="kiosk-address-listbox"
            >
              {options.map((option, index) => (
                <button
                  type="button"
                  role="option"
                  tabIndex={-1}
                  id={`${listId}-${index}`}
                  key={option.place_id}
                  aria-selected={index === active}
                  className="kiosk-address-option"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void selectAddress(option)}
                >
                  <MapPin size={16} aria-hidden="true" className="kiosk-address-option-icon" />
                  <span className="kiosk-address-main">{option.description}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          open &&
          search.status !== 'idle' && (
            <p role="status" className="kiosk-address-detail-status">
              {search.status === 'loading'
                ? 'Đang tìm địa chỉ…'
                : search.status === 'empty'
                  ? 'Không tìm thấy địa chỉ phù hợp. Bạn có thể nhập địa chỉ và chọn ghim trên bản đồ.'
                  : 'Chưa tải được gợi ý. Bạn có thể nhập địa chỉ và chọn ghim trên bản đồ.'}
            </p>
          )
        )}
      </div>
      <small id={hintId} role="status">
        {located ? 'Đã xác định vị trí kiosk.' : detail === 'idle' && !open ? hint : null}
      </small>
      {detail === 'loading' && (
        <p role="status" className="kiosk-address-detail-status">
          Đang xác định vị trí…
        </p>
      )}
      {detail === 'error' && (
        <p role="alert" className="kiosk-field-error">
          Chưa xác định được vị trí. Hãy chọn lại địa chỉ hoặc ghim trên bản đồ.
        </p>
      )}
    </div>
  );
}
