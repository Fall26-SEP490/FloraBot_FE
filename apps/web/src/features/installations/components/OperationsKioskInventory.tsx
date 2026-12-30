'use client';

import { rentalBoardQuery, rentalStateLabels } from '../../kiosk-rentals/rental-board.api';
import './inventory-groups.css';
import { matchesTaskSearch } from '../../task-management/task-list.utils';
import { groupInventory, inventorySection, rentalInventory } from '../rental-inventory';
import RentalBoard from '@/features/RentalBoard';
import { TablePagination } from '@/shared/components/DataTable';
import { pageRange } from '@/shared/pagination';
import IconActionButton from '@/shared/components/IconActionButton';
import '@/features/portal/styles/operations-registers.css';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { liveListOptions } from '@/shared/lib/live-list';
import Select from '@/shared/components/Select';
import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Archive,
  ArrowUpRight,
  Boxes,
  Button,
  RotateCcw,
  Search,
  Trash2,
  User,
} from '@florabot/ui';
import { queryClient, request, type Session } from '@/shared/lib/api';
import { ConfirmDialog, Modal } from '../../../shared/components/Modal';
import { rentalMoney } from '../../kiosk-pricing/kiosk-pricing';
import type { ManagerKioskRentalInventory } from '../installations.types';
import { CreateKioskStockModal } from './CreateKioskStockModal';
import { RemoveStock } from './RemoveStock';
import { KioskConnectionKeyPanel } from './KioskConnectionKeyPanel';
import { DeleteKioskModal } from './DeleteKioskModal';
import { EditKioskModal } from './EditKioskModal';
import { FlowerPresencePanel } from '../../kiosk-management/FlowerPresencePanel';
import { Esp32ConfigurationPanel } from '../../kiosk-management/Esp32ConfigurationPanel';
import '../styles/installation-ui.css';
import '../../../shared/styles/kiosk-shared.css';

const pageSize = 10;
const inventoryTabs = [
  ['all', 'Tất cả tủ'],
  ['stock', 'Trong kho'],
  ['rented', 'Đang cho thuê'],
  ['reserved', 'Đã giữ'],
  ['repair', 'Kiểm tra / sửa'],
  ['other', 'Lưu trữ / khác'],
  ['new', 'Vừa nhập'],
] as const;

const rentalStatusLabels: Record<string, string> = {
  ...rentalStateLabels,
  UNRENTED: 'Chưa cho thuê',
  ARCHIVED: 'Đã lưu trữ',
};
const deviceStatusLabels: Record<string, string> = {
  ONLINE: 'Đang kết nối',
  OFFLINE: 'Ngoại tuyến',
  MAINTENANCE: 'Bảo trì',
  DISABLED: 'Ngừng sử dụng',
};

type InventoryItem = ReturnType<typeof rentalInventory>[number];

function canRemoveStock(kiosk: InventoryItem) {
  return (
    kiosk.managedByMe === true &&
    !kiosk.shopName &&
    ['OFFLINE', 'DISABLED'].includes(kiosk.status) &&
    ['UNRENTED', 'STOCK', 'INSPECTION', 'REPAIR', 'ARCHIVED', 'RETIRED'].includes(
      kiosk.rentalStatus,
    )
  );
}

function annualFeeLabel(kiosk: InventoryItem) {
  const fee = kiosk.rentalTypeId ? kiosk.typeAnnualFee : kiosk.annualRentalPrice;
  return fee == null ? 'Chưa có giá' : rentalMoney(fee) + ' / năm';
}

function stockNote(kiosk: InventoryItem) {
  if (kiosk.rentalStatus !== 'STOCK') return null;
  if (kiosk.typeAvailable) return 'Có thể cấp khi duyệt thuê';
  return kiosk.typeEnabled ? 'Chưa đủ điều kiện cấp' : 'Loại tủ tạm ngừng nhận đăng ký';
}

function slotSummary(kiosk: InventoryItem) {
  if (
    ['UNRENTED', 'STOCK', 'INSPECTION', 'REPAIR', 'ARCHIVED', 'RETIRED'].includes(
      kiosk.rentalStatus,
    )
  )
    return 'Tự chia ô khi đăng ký thuê';
  return `${kiosk.walkInSlots} bán sẵn · ${kiosk.preorderSlots} đặt trước`;
}

export default function OperationsKioskInventory({ session }: { session: Session }) {
  const [typesOpen, setTypesOpen] = useState(false);
  const [scope, setScope] = useState<(typeof inventoryTabs)[number][0]>('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [createdIds, setCreatedIds] = useState<string[]>([]);
  const [createTypeId, setCreateTypeId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [stockId, setStockId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<ManagerKioskRentalInventory | null>(null);
  const [hardDeleteId, setHardDeleteId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagerKioskRentalInventory | null>(null);
  const [inventoryNotice, setInventoryNotice] = useState('');
  const isManager = session.role === 'OPERATIONS_MANAGER';
  const rentalQuery = useQuery({ ...rentalBoardQuery(session.id), enabled: isManager });
  const cancelDelete = useCallback(() => setDeleteTarget(null), []);
  const removeFromInventory = async (id: string) => {
    for (const key of ['available-kiosks-inventory', 'eligible-kiosks']) {
      const queryKey = [key, session.id];
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueriesData<ManagerKioskRentalInventory[]>({ queryKey }, (items) =>
        items?.filter((item) => item.id !== id),
      );
      void queryClient.invalidateQueries({ queryKey });
    }
    void queryClient.invalidateQueries({ queryKey: ['kiosk-rental-offers'] });
    void queryClient.invalidateQueries({ queryKey: ['rental-board', session.id] });
  };
  const handleDeleted = async (kiosk: ManagerKioskRentalInventory) => {
    await removeFromInventory(kiosk.id);
    setInventoryNotice(
      `Đã ngừng sử dụng và lưu trữ tủ ${kiosk.code}. Tủ không còn trong kho khả dụng.`,
    );
    setDeleteTarget(null);
  };
  const [slotFilter, setSlotFilter] = useState('ALL');
  const [rentalFilter, setRentalFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const inventoryLive = liveListOptions(
    !deleteTarget && !hardDeleteId && !stockId && !editTarget && createTypeId === null,
  );
  const kiosksQuery = useQuery({
    ...inventoryLive,
    refetchInterval:
      selectedId && inventoryLive.refetchInterval ? 10_000 : inventoryLive.refetchInterval,
    queryKey: ['available-kiosks-inventory', session.id, 'all'],
    queryFn: () =>
      request<ManagerKioskRentalInventory[]>(
        '/operations/kiosks/rental-inventory?includeArchived=true',
      ),
    enabled: isManager,
  });
  const refreshInventory = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['available-kiosks-inventory', session.id] }),
      queryClient.invalidateQueries({ queryKey: ['eligible-kiosks', session.id] }),
      queryClient.invalidateQueries({ queryKey: ['kiosk-rental-offers'] }),
      queryClient.invalidateQueries({ queryKey: ['rental-board', session.id] }),
    ]);
  };
  const allKiosks = useMemo(
    () => rentalInventory(kiosksQuery.data ?? [], rentalQuery.data),
    [kiosksQuery.data, rentalQuery.data],
  );
  const slotCounts = useMemo(
    () => Array.from(new Set(allKiosks.map((k) => Number(k.totalSlots)))).sort((a, b) => a - b),
    [allKiosks],
  );
  const selectedKiosk = allKiosks.find((k) => k.id === selectedId);
  const hardDeleteKiosk = allKiosks.find((k) => k.id === hardDeleteId);
  const stockKiosk = allKiosks.find((k) => k.id === stockId);
  const [groupKey, setGroupKey] = useState('');
  const changeScope = (next: typeof scope) => {
    setScope(next);
    setGroupKey('');
    setRentalFilter('ALL');
    setPage(1);
  };
  const resetFilters = (next: typeof scope) => {
    changeScope(next);
    setMineOnly(false);
    setSearchTerm('');
    setSlotFilter('ALL');
  };
  const matching = allKiosks.filter(
    (k) =>
      (slotFilter === 'ALL' || String(k.totalSlots) === slotFilter) &&
      matchesTaskSearch([k.code, k.name, k.shopName, k.address, k.rentalTypeName], searchTerm),
  );
  const mine = matching.filter((k) => k.managedByMe);
  const pool = mineOnly ? mine : matching;
  const sections = {
    all: pool,
    stock: pool.filter((k) => inventorySection(k) === 'stock'),
    rented: pool.filter((k) => inventorySection(k) === 'rented'),
    reserved: pool.filter((k) => inventorySection(k) === 'reserved'),
    repair: pool.filter((k) => inventorySection(k) === 'repair'),
    other: pool.filter((k) => inventorySection(k) === 'other'),
    new: pool.filter((k) => createdIds.includes(k.id)),
  };
  const removable = rentalQuery.isSuccess ? pool.filter(canRemoveStock) : [];
  const matches =
    rentalFilter === 'REMOVABLE'
      ? removable
      : sections[scope].filter((k) => rentalFilter === 'ALL' || k.rentalStatus === rentalFilter);
  const groups = groupInventory(matches);
  const selectedGroup = groups.get(groupKey);
  const filteredKiosks = groupKey ? (selectedGroup?.items ?? []) : matches;
  const showGroups = scope === 'stock' && !groupKey;
  const totalRows = showGroups ? groups.size : filteredKiosks.length;
  const currentPage = Math.min(page, Math.max(1, Math.ceil(totalRows / pageSize)));
  const { start, end } = pageRange(currentPage, totalRows, pageSize);
  const visibleKiosks = filteredKiosks.slice(start, end);
  const hasMultiplePages = totalRows > pageSize;

  if (!isManager) return null;

  return (
    <>
      <section
        className="installation-modal installation-inventory-modal inventory-page"
        aria-label="Tra cứu kiosk"
      >
        {rentalQuery.isError && (
          <p role="alert" className="kiosk-field-error-banner">
            Chưa tải được giá loại tủ và trạng thái kho.{' '}
            <Button variant="outline" onClick={() => void rentalQuery.refetch()}>
              Tải lại giá và kho
            </Button>
          </p>
        )}
        {inventoryNotice && (
          <p role="status" className="inventory-delete-success">
            {inventoryNotice}
          </p>
        )}
        <div className="inventory-head">
          <div className="inventory-scope" role="group" aria-label="Phạm vi danh sách tủ">
            {inventoryTabs.map(([key, label]) =>
              key === 'new' && !createdIds.length ? null : (
                <button
                  type="button"
                  key={key}
                  aria-pressed={scope === key}
                  onClick={() => changeScope(key)}
                >
                  {label}
                  {kiosksQuery.isSuccess && !rentalQuery.isPending && (
                    <span className="inventory-scope-count"> ({sections[key].length})</span>
                  )}
                </button>
              ),
            )}
          </div>
          <div className="inventory-toolbar">
            <Button variant="outline" onClick={() => setTypesOpen(true)}>
              Loại tủ và giá thuê
            </Button>
            <Button onClick={() => setCreateTypeId('')}>Nhập tủ vào kho</Button>
            <IconActionButton
              action="reload"
              label="Làm mới danh sách tủ"
              onClick={() => void refreshInventory()}
            />
          </div>
        </div>
        <div className="inventory-filters" data-scope={scope}>
          <div className="kiosk-form-field">
            <label htmlFor="inventory-search">Tìm kiosk</label>
            <div className="installation-search">
              <Search size={17} aria-hidden="true" />
              <input
                id="inventory-search"
                type="search"
                placeholder="Mã tủ, tên kiosk, shop hoặc địa chỉ"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
          <div className="kiosk-form-field">
            <label htmlFor="inventory-slot-filter">Số ô</label>
            <Select
              id="inventory-slot-filter"
              value={slotFilter}
              onChange={(event) => {
                setSlotFilter(event.target.value);
                setGroupKey('');
                setPage(1);
              }}
            >
              <option value="ALL">Tất cả</option>
              {slotCounts.map((count) => (
                <option key={count} value={String(count)}>
                  {count} ô
                </option>
              ))}
            </Select>
          </div>
          {scope === 'all' && (
            <div className="kiosk-form-field">
              <label htmlFor="inventory-rental-filter">Tình trạng cho thuê</label>
              <Select
                id="inventory-rental-filter"
                value={rentalFilter}
                onChange={(event) => {
                  setRentalFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">Tất cả tình trạng</option>
                <option value="REMOVABLE">Có thể xóa ({removable.length})</option>
                {Object.entries(rentalStatusLabels).map(([status, label]) => (
                  <option key={status} value={status}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <label className="inventory-mine">
            <input
              type="checkbox"
              checked={mineOnly}
              disabled={!rentalQuery.isSuccess && !mineOnly}
              onChange={(event) => {
                setMineOnly(event.target.checked);
                setPage(1);
              }}
            />
            Chỉ xem tủ tôi quản lý
            {rentalQuery.isSuccess && kiosksQuery.isSuccess ? ' (' + mine.length + ')' : ''}
          </label>
        </div>
        {groupKey && (
          <div className="inventory-group-heading">
            <Button
              variant="outline"
              onClick={() => {
                setGroupKey('');
                setPage(1);
              }}
            >
              ← Quay lại kho
            </Button>
            <strong>{selectedGroup?.label ?? 'Loại tủ đã chọn'}</strong>
          </div>
        )}
        {kiosksQuery.isPending || rentalQuery.isPending ? (
          <p role="status" className="installation-loading">
            Đang tải danh sách kho tủ...
          </p>
        ) : kiosksQuery.isError ? (
          <div role="alert" className="kiosk-field-error-banner">
            <div>
              <p>Không thể tải kho kiosk lúc này. Vui lòng thử lại.</p>
              <Button variant="outline" onClick={() => void kiosksQuery.refetch()}>
                Thử lại
              </Button>
            </div>
          </div>
        ) : filteredKiosks.length === 0 ? (
          <div className="installation-empty">
            <Boxes size={32} aria-hidden="true" />
            <h3>{allKiosks.length === 0 ? 'Chưa có kiosk' : 'Không tìm thấy tủ phù hợp'}</h3>
            {(mineOnly ||
              scope !== 'all' ||
              searchTerm.trim() ||
              slotFilter !== 'ALL' ||
              rentalFilter !== 'ALL') && (
              <Button type="button" variant="outline" onClick={() => resetFilters('all')}>
                <RotateCcw size={16} aria-hidden="true" />
                Đặt lại bộ lọc
              </Button>
            )}
          </div>
        ) : showGroups ? (
          <section aria-label="Kho theo loại tủ">
            <div className="inventory-group-heading">
              <strong>
                {groups.size} nhóm · {matches.length} tủ
              </strong>
            </div>
            <div className="inventory-groups">
              {Array.from(groups)
                .slice(start, end)
                .map(([key, g]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setGroupKey(key);
                      setPage(1);
                    }}
                  >
                    <span>
                      <strong>{g.label}</strong>
                      <small>{g.items[0].totalSlots} ô / tủ</small>
                    </span>
                    <span>
                      <b>
                        {g.items.every((k) => annualFeeLabel(k) === annualFeeLabel(g.items[0]))
                          ? annualFeeLabel(g.items[0])
                          : 'Nhiều mức giá'}
                      </b>
                      Giá thuê
                    </span>
                    <span>
                      <b>{g.items.length}</b>Trong kho
                    </span>
                    <span>
                      <b>{g.available}</b>Sẵn sàng cho thuê
                    </span>
                    <span>Chi tiết →</span>
                  </button>
                ))}
            </div>
            {hasMultiplePages && (
              <TablePagination
                centered
                page={currentPage}
                pageSize={pageSize}
                totalItems={totalRows}
                onPageChange={setPage}
                ariaLabel="Phân trang loại tủ"
              />
            )}
          </section>
        ) : (
          <>
            <div className="inventory-result-count inventory-summary">
              <span role="status">
                {hasMultiplePages
                  ? `Hiển thị ${start + 1}–${end} / ${filteredKiosks.length} tủ`
                  : `Hiển thị ${filteredKiosks.length} / ${allKiosks.length} tủ`}
              </span>
              {scope === 'all' && rentalQuery.isSuccess && (
                <button
                  type="button"
                  aria-pressed={rentalFilter === 'REMOVABLE'}
                  disabled={!removable.length}
                  onClick={() => {
                    setRentalFilter(rentalFilter === 'REMOVABLE' ? 'ALL' : 'REMOVABLE');
                    setPage(1);
                  }}
                >
                  {rentalFilter === 'REMOVABLE'
                    ? 'Bỏ lọc tủ có thể xóa'
                    : `Có thể xóa (${removable.length})`}
                </button>
              )}
              {scope === 'all' && rentalQuery.isSuccess && !removable.length && (
                <span>
                  Chỉ quản lý phụ trách mới được xóa tủ trống đã ngoại tuyến hoặc ngừng sử dụng.
                </span>
              )}
            </div>
            <WorkspaceTable label="Danh sách tủ">
              <table className="available-kiosk-table inventory-table" aria-label="Danh sách tủ">
                <thead>
                  <tr>
                    <th scope="col">Kiosk</th>
                    <th scope="col">Số ô</th>
                    <th scope="col">Cho thuê</th>
                    <th scope="col">Shop đang thuê</th>
                    <th scope="col">Giá tủ / năm</th>
                    <th scope="col">Kết nối</th>
                    <th scope="col">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleKiosks.map((kiosk) => (
                    <tr key={kiosk.id}>
                      <td data-label="Kiosk">
                        <strong title={kiosk.name}>{kiosk.name}</strong>
                        <code>
                          {kiosk.code}
                          {kiosk.managedByMe && !mineOnly && (
                            <span
                              className="inventory-owner"
                              role="img"
                              title="Tôi phụ trách"
                              aria-label="Tôi phụ trách"
                            >
                              <User size={14} aria-hidden="true" />
                            </span>
                          )}
                        </code>
                      </td>
                      <td data-label="Số ô">
                        <span className="inventory-slot-count" title={slotSummary(kiosk)}>
                          {kiosk.totalSlots} ô
                        </span>
                      </td>
                      <td data-label="Cho thuê">
                        <span
                          className="table-badge"
                          data-state={
                            kiosk.rentalStatus === 'RENTED'
                              ? 'ACTIVE'
                              : ['RESERVED', 'INSPECTION', 'REPAIR'].includes(kiosk.rentalStatus)
                                ? 'PENDING'
                                : undefined
                          }
                        >
                          {rentalStatusLabels[kiosk.rentalStatus] ?? 'Chưa rõ'}
                        </span>
                        {kiosk.rentalStatus === 'STOCK' &&
                          !kiosk.typeAvailable &&
                          rentalQuery.isSuccess && (
                            <small
                              className="inventory-unavailable"
                              title={stockNote(kiosk) ?? undefined}
                            >
                              {kiosk.typeEnabled ? 'Chưa thể cấp' : 'Ngừng đăng ký'}
                            </small>
                          )}
                      </td>
                      <td
                        data-label="Shop đang thuê"
                        className="inventory-tenant"
                        data-empty={!kiosk.shopName?.trim() || undefined}
                        title={kiosk.shopName?.trim() || undefined}
                      >
                        {kiosk.shopName?.trim() || '—'}
                      </td>
                      <td data-label="Giá / năm" className="inventory-price">
                        {rentalQuery.isPending ? (
                          '…'
                        ) : rentalQuery.isError ? (
                          'Chưa tải'
                        ) : kiosk.rentalTypeId ? (
                          <button
                            type="button"
                            className="inventory-rate"
                            aria-label={`Giá loại tủ ${kiosk.rentalTypeName ?? kiosk.code}, ${annualFeeLabel(kiosk)}`}
                            title={`Giá loại tủ ${kiosk.rentalTypeName ?? ''}. Hồ sơ thuê giữ giá đã chốt.`}
                            onClick={() => setTypesOpen(true)}
                          >
                            {kiosk.typeAnnualFee == null
                              ? 'Chưa có giá'
                              : rentalMoney(kiosk.typeAnnualFee)}
                            <ArrowUpRight size={15} aria-hidden="true" />
                          </button>
                        ) : kiosk.annualRentalPrice != null ? (
                          <span title="Giá tủ đã lưu">{rentalMoney(kiosk.annualRentalPrice)}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td data-label="Trạng thái thiết bị">
                        <span
                          className="inventory-connection"
                          data-online={kiosk.status === 'ONLINE'}
                        >
                          <span aria-hidden="true" />
                          {deviceStatusLabels[kiosk.status] ?? kiosk.status}
                        </span>
                      </td>
                      <td data-label="Thao tác" className="inventory-row-actions">
                        <div className="inventory-action-group">
                          <Button
                            variant="outline"
                            aria-label={`Xem tủ ${kiosk.code}`}
                            onClick={() => setSelectedId(kiosk.id)}
                          >
                            Xem
                          </Button>
                          {kiosk.rentalTypeId &&
                            ['STOCK', 'INSPECTION', 'REPAIR'].includes(kiosk.rentalStatus) && (
                              <Button
                                variant="outline"
                                aria-label={`Đổi trạng thái tủ ${kiosk.code}`}
                                aria-haspopup="dialog"
                                title="Đổi trạng thái kho"
                                onClick={() => setStockId(kiosk.id)}
                              >
                                Kho
                              </Button>
                            )}
                          {!kiosk.rentalTypeId && kiosk.rentalStatus !== 'ARCHIVED' && (
                            <>
                              <Button
                                variant="outline"
                                aria-label={`Sửa tủ ${kiosk.code}`}
                                disabled={!kiosk.canEdit || !rentalQuery.isSuccess}
                                title={
                                  !kiosk.canEdit
                                    ? 'Tủ phải trống, chưa được giữ chỗ hoặc gán cho shop.'
                                    : undefined
                                }
                                onClick={() => {
                                  setInventoryNotice('');
                                  setEditTarget(kiosk);
                                }}
                              >
                                Sửa
                              </Button>
                              <Button
                                variant="outline"
                                className="inventory-delete-button"
                                aria-label={`Lưu trữ tủ ${kiosk.code}`}
                                aria-describedby="inventory-delete-policy"
                                disabled={
                                  kiosk.status !== 'OFFLINE' ||
                                  !rentalQuery.isSuccess ||
                                  ['RENTED', 'RESERVED'].includes(kiosk.rentalStatus)
                                }
                                title={
                                  kiosk.status !== 'OFFLINE'
                                    ? 'Chỉ có thể lưu trữ tủ ngoại tuyến.'
                                    : 'Lưu trữ tủ'
                                }
                                onClick={() => {
                                  setInventoryNotice('');
                                  setDeleteTarget(kiosk);
                                }}
                              >
                                <Archive size={16} aria-hidden="true" />
                              </Button>
                            </>
                          )}
                          {rentalQuery.isSuccess && canRemoveStock(kiosk) && (
                            <Button
                              variant="outline"
                              className="inventory-delete-button"
                              aria-label={`Xóa vĩnh viễn tủ ${kiosk.code}`}
                              title="Xóa vĩnh viễn tủ"
                              aria-haspopup="dialog"
                              onClick={() => {
                                setInventoryNotice('');
                                setHardDeleteId(kiosk.id);
                              }}
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </WorkspaceTable>
            {hasMultiplePages && (
              <TablePagination
                centered
                page={currentPage}
                pageSize={pageSize}
                totalItems={filteredKiosks.length}
                onPageChange={setPage}
                ariaLabel="Phân trang danh sách tủ"
              />
            )}
          </>
        )}
        <p id="inventory-delete-policy" className="sr-only">
          Chỉ lưu trữ tủ OFFLINE và đủ điều kiện. Lịch sử được giữ lại.
        </p>
      </section>
      {typesOpen && (
        <Modal
          open
          title="Loại tủ và giá thuê"
          size="lg"
          className="inventory-management-dialog"
          onClose={() => setTypesOpen(false)}
        >
          <RentalBoard
            actor={session.id}
            role={session.role}
            view="types"
            onCreate={(typeId) => {
              setTypesOpen(false);
              setCreateTypeId(typeId ?? '');
            }}
          />
        </Modal>
      )}
      {createTypeId !== null && (
        <CreateKioskStockModal
          actor={session.id}
          initialTypeId={createTypeId}
          onClose={() => setCreateTypeId(null)}
          onCreated={(ids) => {
            setCreateTypeId(null);
            setCreatedIds(ids);
            resetFilters(ids.length ? 'new' : 'all');
            setInventoryNotice(
              ids.length
                ? 'Đã nhập ' + ids.length + ' tủ. Chọn Xem để kiểm tra cấu hình ESP32.'
                : 'Đã tạo kiosk và nhập kho.',
            );
          }}
        />
      )}
      {stockKiosk && (
        <StockStateAction
          key={stockKiosk.id}
          kiosk={stockKiosk}
          onSaved={refreshInventory}
          onClose={() => setStockId(null)}
        />
      )}
      {selectedKiosk && (
        <Modal
          open
          title={selectedKiosk.name}
          description={[selectedKiosk.code, selectedKiosk.address].filter(Boolean).join(' · ')}
          size="lg"
          placement="right"
          className="installation-modal inventory-device-dialog"
          onClose={() => setSelectedId(null)}
        >
          <div className="manager-device-body">
            <dl className="manager-device-summary">
              <div>
                <dt>Kết nối</dt>
                <dd>
                  <span
                    className="inventory-connection"
                    data-online={selectedKiosk.status === 'ONLINE'}
                  >
                    <span aria-hidden="true" />
                    {deviceStatusLabels[selectedKiosk.status] ?? selectedKiosk.status}
                  </span>
                </dd>
                {selectedKiosk.managedByMe && <dd>Tôi phụ trách</dd>}
              </div>
              <div>
                <dt>Shop đang thuê</dt>
                <dd>{selectedKiosk.shopName?.trim() || '—'}</dd>
              </div>
              <div>
                <dt>Số ô tủ</dt>
                <dd>{selectedKiosk.totalSlots} ô</dd>
                <dd>{slotSummary(selectedKiosk)}</dd>
              </div>
              <div>
                <dt>Cho thuê</dt>
                <dd>{rentalStatusLabels[selectedKiosk.rentalStatus] ?? 'Chưa rõ'}</dd>
                {rentalQuery.isSuccess && stockNote(selectedKiosk) && (
                  <dd>{stockNote(selectedKiosk)}</dd>
                )}
              </div>
              <div>
                <dt>Loại tủ</dt>
                <dd>
                  {selectedKiosk.rentalTypeName ??
                    (rentalQuery.isSuccess ? 'Chưa gắn loại tủ' : '—')}
                </dd>
              </div>
              <div>
                <dt>{selectedKiosk.rentalTypeId ? 'Giá loại tủ' : 'Giá tủ đã lưu'}</dt>
                <dd>
                  {rentalQuery.isPending
                    ? 'Đang tải…'
                    : rentalQuery.isError
                      ? 'Chưa tải được giá'
                      : annualFeeLabel(selectedKiosk)}
                </dd>
                {selectedKiosk.rentalTypeId &&
                  ['RENTED', 'RESERVED'].includes(selectedKiosk.rentalStatus) && (
                    <dd>Hồ sơ thuê giữ giá đã chốt</dd>
                  )}
              </div>
            </dl>
            {selectedKiosk.status !== 'DISABLED' && (
              <>
                <FlowerPresencePanel kioskId={selectedKiosk.id} />
                {rentalQuery.isSuccess &&
                (!selectedKiosk.rentalTypeId || selectedKiosk.managedByMe === true) ? (
                  <>
                    <KioskConnectionKeyPanel
                      key={selectedKiosk.id}
                      scope="manager"
                      resourceId={selectedKiosk.id}
                      kioskCode={selectedKiosk.code}
                    />
                    <Esp32ConfigurationPanel
                      onHeartbeat={() => void kiosksQuery.refetch()}
                      actorId={session.id}
                      scope="manager"
                      resourceId={selectedKiosk.id}
                    />
                  </>
                ) : (
                  <p className="inventory-access-note" role="status">
                    {selectedKiosk.managedByMe === false
                      ? 'Chỉ quản lý được phân công cho tủ này mới có thể cấu hình ESP32.'
                      : 'Chưa xác minh được quyền cấu hình ESP32. Hãy làm mới danh sách tủ.'}
                  </p>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
      {hardDeleteKiosk && (
        <RemoveStock
          key={hardDeleteKiosk.id}
          id={hardDeleteKiosk.id}
          code={hardDeleteKiosk.code}
          onClose={() => setHardDeleteId(null)}
          onRemoved={async () => {
            setHardDeleteId(null);
            await removeFromInventory(hardDeleteKiosk.id);
            setInventoryNotice('Đã xóa vĩnh viễn tủ ' + hardDeleteKiosk.code);
          }}
        />
      )}
      {deleteTarget && (
        <DeleteKioskModal
          key={deleteTarget.id}
          kiosk={deleteTarget}
          session={session}
          onCancel={cancelDelete}
          onDeleted={handleDeleted}
          onMissing={removeFromInventory}
        />
      )}
      {editTarget && (
        <EditKioskModal
          key={editTarget.id}
          kiosk={editTarget}
          onClose={() => setEditTarget(null)}
          onRefresh={refreshInventory}
          onSaved={async (capacityIncreased) => {
            await refreshInventory();
            setSlotFilter('ALL');
            setSearchTerm('');
            setInventoryNotice(
              `Đã cập nhật tủ ${editTarget.code}.${capacityIncreased ? ' Hãy mở Cấu hình ESP32 để kiểm tra các ô mới.' : ''}`,
            );
            setEditTarget(null);
          }}
        />
      )}
    </>
  );
}

function StockStateAction({
  kiosk,
  onSaved,
  onClose,
}: {
  kiosk: InventoryItem;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [action, setAction] = useState('');
  const [confirming, setConfirming] = useState(false);
  const save = useMutation({
    mutationFn: () => request('/kiosk-rentals', { action, id: kiosk.id }),
    onSuccess: async () => {
      setConfirming(false);
      setAction('');
      await onSaved();
      onClose();
    },
    onError: () => setConfirming(false),
  });
  return (
    <>
      <Modal
        open
        title="Đổi trạng thái kho"
        size="sm"
        description={`${kiosk.name} · ${kiosk.code}`}
        onClose={onClose}
        closeDisabled={save.isPending || confirming}
      >
        <form
          className="inventory-state-action"
          onSubmit={(e) => {
            e.preventDefault();
            if (!action || save.isPending) return;
            setConfirming(true);
          }}
        >
          <p>
            Hiện tại <strong>{rentalStatusLabels[kiosk.rentalStatus]}</strong>
          </p>
          <Select
            aria-label={'Đổi trạng thái tủ ' + kiosk.code}
            value={action}
            disabled={save.isPending}
            onChange={(e) => setAction(e.target.value)}
          >
            <option value="">Chọn trạng thái mới</option>
            {['STOCK', 'REPAIR', 'RETIRED']
              .filter((state) => state !== kiosk.rentalStatus)
              .map((state) => (
                <option key={state} value={state}>
                  {rentalStateLabels[state]}
                </option>
              ))}
          </Select>
          {action && (
            <Button type="submit" variant="outline" disabled={save.isPending}>
              {save.isPending ? 'Đang lưu…' : 'Lưu'}
            </Button>
          )}
          {save.isError && <p role="alert">{save.error.message}</p>}
        </form>
      </Modal>
      <ConfirmDialog
        open={confirming}
        title={
          action === 'STOCK'
            ? 'Đưa tủ về kho cho thuê?'
            : action === 'RETIRED'
              ? 'Ngừng khai thác tủ?'
              : 'Chuyển tủ sang bảo trì?'
        }
        description={
          action === 'STOCK'
            ? 'Đã kiểm tra, xóa cấu hình của khách cũ và sẵn sàng cho thuê lại?'
            : `Xác nhận đổi trạng thái tủ ${kiosk.code}?`
        }
        confirmLabel="Xác nhận"
        variant={action === 'RETIRED' ? 'danger' : 'primary'}
        pending={save.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => save.mutate()}
      />
    </>
  );
}
