import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Boxes,
  Archive,
  Banknote,
  Wallet,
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
      { key: 'kiosk-refunds', title: 'Hoàn phí thuê kiosk', icon: Wallet },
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
const hrefFor = (key: string) => (key === 'overview' ? '/operations' : '/operations/' + key);

export default function ManagerNavigation({
  section,
  closeMenu,
  setExpanded,
  onEscape,
}: {
  section: string;
  closeMenu: () => void;
  setExpanded: (open: boolean) => void;
  onEscape: (event: KeyboardEvent<HTMLElement>) => void;
}) {
  const [search, setSearch] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const terms = normalize(search.trim()).split(/\s+/);
  const matches = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const keywords = normalize([group.title, item.title, item.key].join(' '));
        return terms.every((term) => keywords.includes(term));
      }),
    }))
    .filter((group) => group.items.length > 0);

  useEffect(() => {
    let frame = 0;
    function focusSearch(event: globalThis.KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== 'k' ||
        document.querySelector('[aria-modal="true"]')
      )
        return;
      event.preventDefault();
      if (window.matchMedia('(max-width: 900px)').matches) setExpanded(true);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        searchInput.current?.focus();
        searchInput.current?.select();
      });
    }
    document.addEventListener('keydown', focusSearch);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', focusSearch);
    };
  }, [setExpanded]);

  function clearSearch() {
    setSearch('');
    searchInput.current?.focus();
  }
  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      if (search) {
        event.preventDefault();
        clearSearch();
      } else onEscape(event);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter') return;
    const input = searchInput.current;
    const links = Array.from(
      input?.closest('nav')?.querySelectorAll<HTMLAnchorElement>('.workspace-nav-group a') ?? [],
    );
    if (event.key === 'Enter') {
      if (event.target === input && search.trim()) {
        event.preventDefault();
        links[0]?.click();
      }
      return;
    }
    event.preventDefault();
    const index = links.findIndex((link) => link === event.target);
    const next =
      event.key === 'ArrowDown' ? index + 1 : index === -1 ? links.length - 1 : index - 1;
    (links[next] ?? input)?.focus();
  }
  function navLink({ key, title, icon: Icon }: typeof overview) {
    return (
      <Link
        key={key}
        href={hrefFor(key)}
        onClick={closeMenu}
        onKeyDown={handleKey}
        aria-label={title}
        title={title}
        aria-current={section === key ? 'page' : undefined}
      >
        <Icon size={18} aria-hidden="true" />
        <span className="workspace-nav-label">{title}</span>
      </Link>
    );
  }
  return (
    <>
      {navLink(overview)}
      <div className="seller-nav-search" role="search">
        <Search size={18} aria-hidden="true" />
        <input
          ref={searchInput}
          type="search"
          aria-label="Tìm chức năng vận hành"
          placeholder="Tìm việc cần làm…"
          aria-keyshortcuts="Control+k Meta+k"
          value={search}
          autoComplete="off"
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={handleKey}
        />
        {search && (
          <button type="button" aria-label="Xóa tìm kiếm" onClick={clearSearch}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {matches.map((group) => (
        <div className="workspace-nav-group" key={group.title}>
          <p>{group.title}</p>
          {group.items.map(navLink)}
        </div>
      ))}
      {!matches.length && (
        <p className="seller-nav-empty" role="status">
          Không tìm thấy chức năng.
        </p>
      )}
    </>
  );
}
