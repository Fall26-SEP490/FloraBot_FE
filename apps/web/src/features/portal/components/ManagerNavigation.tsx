import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Boxes,
  Archive,
  Banknote,
  Wrench,
  RotateCcw,
  UserRoundCog,
  User,
  LayoutDashboard,
  Search,
  Store,
  X,
} from '@florabot/ui';
const groups = [
  {
    title: 'Kiosk & hợp đồng',
    items: [
      { key: 'kiosks', title: 'Danh sách tủ', icon: Boxes },
      { key: 'installations', title: 'Thuê & lắp đặt kiosk', icon: CalendarDays },
      { key: 'terminations', title: 'Chấm dứt & lưu trữ tủ', icon: Archive },
    ],
  },
  {
    title: 'Sự cố & khôi phục',
    items: [
      { key: 'tasks', title: 'Sự cố & công việc', icon: Wrench },
      { key: 'maintenance-recovery', title: 'Khôi phục phiên thao tác', icon: RotateCcw },
    ],
  },
  {
    title: 'Hoàn tiền',
    items: [
      { key: 'refunds', title: 'Hoàn tiền đơn hàng', icon: Banknote },
      { key: 'kiosk-refunds', title: 'Hoàn phí thuê kiosk', icon: Banknote },
    ],
  },
  {
    title: 'Nguồn lực & tài khoản',
    items: [
      { key: 'technicians', title: 'Kỹ thuật viên', icon: UserRoundCog },
      { key: 'sellers', title: 'Quản lý shop hoa', icon: Store },
      { key: 'customers', title: 'Khách hàng', icon: User },
    ],
  },
];
const normalize = (text: string) =>
  text
    .toLocaleLowerCase('vi-VN')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

const overview = { key: 'overview', title: 'Tổng quan vận hành', icon: LayoutDashboard };
const destinations = [
  { ...overview, keywords: normalize(overview.title) },
  ...groups.flatMap((group) =>
    group.items.map((item) => ({
      ...item,
      keywords: normalize([item.title, group.title, item.key].join(' ')),
    })),
  ),
];
const hrefFor = (key: string) => (key === 'overview' ? '/operations' : '/operations/' + key);

export function ManagerSearch() {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLElement>(null);
  const terms = normalize(search.trim()).split(/\s+/);
  const matches = destinations.filter((item) =>
    terms.every((term) => item.keywords.includes(term)),
  );
  useEffect(() => {
    function focusSearch(event: globalThis.KeyboardEvent) {
      if (
        event.target instanceof Node &&
        searchInput.current?.closest('.manager-search')?.contains(event.target)
      ) {
        if (event.key === 'Escape') {
          event.preventDefault();
          searchInput.current?.focus();
          setOpen(false);
          setSearch('');
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setOpen(true);
          const links = Array.from(results.current?.querySelectorAll('a') ?? []);
          const index = links.findIndex((link) => link === document.activeElement);
          const next =
            event.key === 'ArrowDown' ? index + 1 : index < 0 ? links.length - 1 : index - 1;
          (links[next] ?? searchInput.current)?.focus();
        }
      }

      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('[aria-modal="true"]')
      ) {
        event.preventDefault();
        searchInput.current?.focus();
        searchInput.current?.select();
        setOpen(true);
      }
    }
    function blurSearch(event: FocusEvent) {
      const container = searchInput.current?.closest('.manager-search');
      if (
        event.target instanceof Node &&
        container?.contains(event.target) &&
        !(event.relatedTarget instanceof Node && container.contains(event.relatedTarget))
      )
        setOpen(false);
    }
    document.addEventListener('keydown', focusSearch);
    document.addEventListener('focusout', blurSearch);
    return () => {
      document.removeEventListener('keydown', focusSearch);
      document.removeEventListener('focusout', blurSearch);
    };
  }, []);
  return (
    <div className="manager-search" role="search">
      <Search size={17} aria-hidden="true" />
      <input
        ref={searchInput}
        type="text"
        aria-label="Tìm chức năng vận hành"
        aria-controls={open ? 'manager-search-results' : undefined}
        placeholder="Tìm chức năng…"
        value={search}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setSearch(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && open) results.current?.querySelector('a')?.click();
        }}
      />
      {search ? (
        <button
          type="button"
          aria-label="Xóa tìm kiếm"
          onClick={() => {
            setSearch('');
            searchInput.current?.focus();
          }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      ) : (
        <kbd aria-hidden="true">Ctrl K</kbd>
      )}
      {open && (
        <nav
          id="manager-search-results"
          className="manager-results"
          ref={results}
          aria-label="Kết quả tìm chức năng"
        >
          {matches.map(({ key, title, icon: Icon }) => (
            <Link
              key={key}
              href={hrefFor(key)}
              onClick={() => {
                setOpen(false);
                setSearch('');
              }}
            >
              <Icon size={17} aria-hidden="true" />
              {title}
            </Link>
          ))}
          {!matches.length && <p role="status">Không tìm thấy chức năng.</p>}
        </nav>
      )}
    </div>
  );
}

export default function ManagerNavigation({
  section,
  closeMenu,
  onEscape,
}: {
  section: string;
  closeMenu: () => void;
  onEscape: (event: KeyboardEvent<HTMLElement>) => void;
}) {
  function navLink({ key, title, icon: Icon }: typeof overview) {
    return (
      <Link
        key={key}
        href={hrefFor(key)}
        onClick={closeMenu}
        onKeyDown={onEscape}
        aria-current={section === key ? 'page' : undefined}
      >
        <Icon size={18} aria-hidden="true" />
        <span>{title}</span>
      </Link>
    );
  }
  return (
    <>
      {navLink(overview)}
      {groups.map((group) => (
        <div className="workspace-nav-group" key={group.title}>
          <p>{group.title}</p>
          {group.items.map(navLink)}
        </div>
      ))}
    </>
  );
}
