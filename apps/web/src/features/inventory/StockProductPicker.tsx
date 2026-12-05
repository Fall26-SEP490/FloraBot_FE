import { useId, useRef, useState } from 'react';
import { Check } from '@florabot/ui';
import styles from './stock-product-picker.module.css';

type Product = {
  id: string;
  name: string;
  price: number | string;
  quantity?: number | string | null;
};
const money = (value: number | string) => `${Number(value).toLocaleString('vi-VN')} đ`;
const fold = (s: string) =>
  s
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd');

export default function StockProductPicker({
  value,
  products,
  disabled,
  invalid,
  onChange,
}: {
  value: string;
  products: Product[];
  disabled: boolean;
  invalid: boolean;
  onChange: (id: string) => void;
}) {
  const listId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const selected = products.find((p) => p.id === value);
  const tokens = fold(draft ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const matches = products.filter((p) => tokens.every((token) => fold(p.name).includes(token)));
  function close() {
    setOpen(false);
    setDraft(null);
    setActive(-1);
  }
  function choose(p: Product) {
    if (Number(p.quantity) === 0 && p.quantity != null) return;
    onChange(p.id);
    close();
  }
  return (
    <div className={styles.field}>
      <input
        id="stock-product"
        ref={input}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && !disabled}
        aria-controls={open && !disabled ? listId : undefined}
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid}
        aria-describedby={invalid ? 'stock-product-error' : undefined}
        disabled={disabled}
        autoComplete="off"
        placeholder="Tìm và chọn mẫu hoa…"
        value={draft ?? selected?.name ?? ''}
        onFocus={() => {
          setDraft('');
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setDraft(e.target.value);
          setOpen(true);
          setActive(-1);
          if (value) onChange('');
        }}
        onBlur={close}
        onKeyDownCapture={(e) => {
          if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
            const indices = matches.flatMap((p, i) =>
              p.quantity != null && Number(p.quantity) === 0 ? [] : [i],
            );
            if (indices.length) {
              const at = indices.indexOf(active);
              const next =
                indices[
                  (at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + indices.length) %
                    indices.length
                ];
              setActive(next);
              requestAnimationFrame(() =>
                document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' }),
              );
            }
          }
          if (e.key === 'Enter' && open) {
            e.preventDefault();
            if (matches[active]) choose(matches[active]);
          }
        }}
      />
      {open && !disabled && (
        <div id={listId} role="listbox" aria-label="Mẫu hoa tại shop" className={styles.list}>
          {matches.map((p, i) => (
            <div
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              tabIndex={-1}
              data-value={p.id}
              aria-selected={p.id === value}
              aria-disabled={p.quantity != null && Number(p.quantity) === 0}
              data-active={active === i}
              className={styles.option}
              onMouseDown={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  choose(p);
                }
              }}
              onClick={() => choose(p)}
            >
              <span>
                <strong>{p.name}</strong>
                <small>
                  {money(p.price)} ·{' '}
                  {p.quantity == null
                    ? 'Chưa khai báo tồn'
                    : p.quantity === 0
                      ? 'Hết hàng'
                      : `Còn ${p.quantity} bó`}
                </small>
              </span>
              {p.id === value && <Check size={16} aria-hidden="true" />}
            </div>
          ))}
          {!matches.length && <p className={styles.empty}>Không tìm thấy mẫu hoa phù hợp.</p>}
        </div>
      )}
    </div>
  );
}
