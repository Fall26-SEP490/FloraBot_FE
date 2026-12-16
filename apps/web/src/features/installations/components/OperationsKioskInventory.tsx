'use client';

import { rentalBoardQuery, rentalStateLabels } from '../../kiosk-rentals/rental-board.api';
import { rentalInventory } from '../rental-inventory';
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
import { Boxes, Button, Search } from '@florabot/ui';
import { queryClient, request, type Session } from '@/shared/lib/api';
import { Modal } from '../../../shared/components/Modal';
import { rentalMoney } from '../../kiosk-pricing/kiosk-pricing';
import type { ManagerKioskRentalInventory } from '../installations.types';
import { CreateKioskStockModal } from './CreateKioskStockModal';
import { DeleteKioskModal } from './DeleteKioskModal';
import { EditKioskModal } from './EditKioskModal';
import { FlowerPresencePanel } from '../../kiosk-management/FlowerPresencePanel';
import { Esp32ConfigurationPanel } from '../../kiosk-management/Esp32ConfigurationPanel';
import '../styles/installation-ui.css';
import '../../../shared/styles/kiosk-shared.css';

const pageSize = 10;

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

export default function OperationsKioskInventory({ session }: { session: Session }) {
  const [managementView, setManagementView] = useState<'types' | 'requests' | null>(null);
  const [createTypeId, setCreateTypeId] = useState<string | null>(null);
  const [selectedKiosk, setSelectedKiosk] = useState<ManagerKioskRentalInventory | null>(null);
  const [editTarget, setEditTarget] = useState<ManagerKioskRentalInventory | null>(null);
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
  const kiosksQuery = useQuery({
    ...liveListOptions(!deleteTarget && !selectedKiosk && !editTarget && createTypeId === null),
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
  const filteredKiosks = allKiosks.filter(
    (k) =>
      (slotFilter === 'ALL' || String(k.totalSlots) === slotFilter) &&
      (rentalFilter === 'ALL' || k.rentalStatus === rentalFilter) &&
      (!searchTerm.trim() ||
        `${k.code} ${k.name} ${k.shopName ?? ''} ${k.address ?? ''}`
          .toLocaleLowerCase('vi')
          .includes(searchTerm.trim().toLocaleLowerCase('vi'))),
  );

  const { start, end } = pageRange(page, filteredKiosks.length, pageSize);
  const visibleKiosks = filteredKiosks.slice(start, end);
  const hasMultiplePages = filteredKiosks.length > pageSize;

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
        <div className="inventory-toolbar">
          <Button variant="outline" onClick={() => setManagementView('types')}>
            Loại tủ và giá thuê
          </Button>
          <Button variant="outline" onClick={() => setManagementView('requests')}>
            Yêu cầu thuê (
            {rentalQuery.data?.requests.filter((r) => r.state === 'WAITING').length ?? 0})
          </Button>
          <Button onClick={() => setCreateTypeId('')}>Nhập tủ vào kho</Button>
          <IconActionButton
            action="reload"
            label="Làm mới danh sách tủ"
            onClick={() => void refreshInventory()}
          />
        </div>
        <div className="inventory-filters">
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
              {Object.entries(rentalStatusLabels).map(([status, label]) => (
                <option key={status} value={status}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {kiosksQuery.isPending ? (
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
            {(searchTerm.trim() || slotFilter !== 'ALL' || rentalFilter !== 'ALL') && (
              <IconActionButton
                variant="outline"
                onClick={() => {
                  setSearchTerm('');
                  setSlotFilter('ALL');
                  setRentalFilter('ALL');
                  setPage(1);
                }}
                action="clear"
                label="Xóa bộ lọc"
              />
            )}
          </div>
        ) : (
          <>
            <p className="inventory-result-count" role="status">
              {hasMultiplePages
                ? `Hiển thị ${start + 1}–${end} / ${filteredKiosks.length} tủ`
                : `Hiển thị ${filteredKiosks.length} / ${allKiosks.length} tủ`}
            </p>
            <WorkspaceTable label="Danh sách tủ">
              <table className="available-kiosk-table inventory-table" aria-label="Danh sách tủ">
                <thead>
                  <tr>
                    <th scope="col">Thiết bị</th>
                    <th scope="col">Số ô</th>
                    <th scope="col">Cho thuê</th>
                    <th scope="col">Shop đang thuê</th>
                    <th scope="col">Kết nối</th>
                    <th scope="col">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleKiosks.map((kiosk) => (
                    <tr key={kiosk.id}>
                      <td data-label="Thiết bị">
                        <strong>{kiosk.name}</strong>
                        <code>{kiosk.code}</code>
                        {kiosk.address && <small title={kiosk.address}>{kiosk.address}</small>}
                      </td>
                      <td data-label="Quy mô">
                        <span className="inventory-slot-count">{kiosk.totalSlots} ô</span>
                        <small>
                          {[
                            'UNRENTED',
                            'STOCK',
                            'INSPECTION',
                            'REPAIR',
                            'ARCHIVED',
                            'RETIRED',
                          ].includes(kiosk.rentalStatus)
                            ? 'Chia ô khi duyệt thuê'
                            : `${kiosk.walkInSlots} bán sẵn · ${kiosk.preorderSlots} đặt trước`}
                        </small>
                      </td>
                      <td data-label="Giá và tình trạng cho thuê">
                        <span
                          className="table-badge"
                          data-state={
                            kiosk.rentalStatus === 'RENTED'
                              ? 'ACTIVE'
                              : kiosk.rentalStatus === 'RESERVED'
                                ? 'PENDING'
                                : undefined
                          }
                        >
                          {rentalStatusLabels[kiosk.rentalStatus] ?? 'Chưa rõ'}
                        </span>
                        <small>
                          {rentalQuery.isPending
                            ? 'Đang tải giá loại tủ…'
                            : rentalQuery.isError
                              ? 'Chưa tải được giá loại tủ'
                              : kiosk.rentalTypeId
                                ? kiosk.typeAnnualFee != null
                                  ? `${rentalMoney(kiosk.typeAnnualFee)} / năm · Giá loại tủ`
                                  : 'Chưa có giá loại tủ'
                                : kiosk.annualRentalPrice
                                  ? `${rentalMoney(kiosk.annualRentalPrice)} / năm · Giá tủ đã lưu`
                                  : 'Chưa gắn loại tủ'}
                        </small>
                        {kiosk.rentalTypeName && <small>{kiosk.rentalTypeName}</small>}
                        {kiosk.rentalTypeId &&
                          ['RENTED', 'RESERVED'].includes(kiosk.rentalStatus) && (
                            <small>Hồ sơ thuê giữ giá đã chốt</small>
                          )}
                        {kiosk.rentalStatus === 'STOCK' && (
                          <small>
                            {kiosk.typeAvailable
                              ? 'Có thể cấp khi duyệt thuê'
                              : kiosk.typeEnabled
                                ? 'Chưa đủ điều kiện cấp'
                                : 'Loại tủ tạm ngừng nhận đăng ký'}
                          </small>
                        )}
                      </td>
                      <td className="inventory-shop" data-label="Shop đang thuê">
                        <small className="inventory-shop-label" aria-hidden="true">
                          Shop đang thuê
                        </small>
                        {kiosk.shopName?.trim() || '—'}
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
                        <Button
                          variant="outline"
                          aria-label={`Xem tủ ${kiosk.code}`}
                          disabled={kiosk.status === 'DISABLED'}
                          onClick={() => setSelectedKiosk(kiosk)}
                        >
                          Xem
                        </Button>
                        {kiosk.rentalTypeId &&
                          ['STOCK', 'INSPECTION', 'REPAIR'].includes(kiosk.rentalStatus) && (
                            <StockStateAction kiosk={kiosk} onSaved={refreshInventory} />
                          )}
                        {kiosk.rentalTypeId ? (
                          <Button variant="outline" onClick={() => setManagementView('types')}>
                            Giá loại tủ
                          </Button>
                        ) : (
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
                              disabled={kiosk.status !== 'OFFLINE' || !rentalQuery.isSuccess}
                              title={
                                kiosk.status !== 'OFFLINE'
                                  ? 'Chỉ có thể lưu trữ tủ ngoại tuyến.'
                                  : undefined
                              }
                              onClick={() => {
                                setInventoryNotice('');
                                setDeleteTarget(kiosk);
                              }}
                            >
                              Lưu trữ
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </WorkspaceTable>
            {hasMultiplePages && (
              <TablePagination
                centered
                page={page}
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
      {managementView && (
        <Modal
          open
          title={managementView === 'types' ? 'Loại tủ và giá thuê' : 'Yêu cầu thuê kiosk'}
          size="lg"
          className="inventory-management-dialog"
          onClose={() => setManagementView(null)}
        >
          <RentalBoard
            actor={session.id}
            role={session.role}
            view={managementView}
            onCreate={() => {
              setManagementView(null);
              setCreateTypeId('');
            }}
          />
        </Modal>
      )}
      {createTypeId !== null && (
        <CreateKioskStockModal
          actor={session.id}
          initialTypeId={createTypeId}
          onClose={() => setCreateTypeId(null)}
          onCreated={() => {
            setCreateTypeId(null);
            setInventoryNotice('Đã tạo kiosk và nhập kho.');
          }}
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
          onClose={() => setSelectedKiosk(null)}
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
              </div>
              <div>
                <dt>Shop đang thuê</dt>
                <dd>{selectedKiosk.shopName?.trim() || '—'}</dd>
              </div>
              <div>
                <dt>Số ô tủ</dt>
                <dd>{selectedKiosk.totalSlots} ô</dd>
              </div>
            </dl>
            <FlowerPresencePanel kioskId={selectedKiosk.id} />
            <Esp32ConfigurationPanel
              actorId={session.id}
              scope="manager"
              resourceId={selectedKiosk.id}
            />
          </div>
        </Modal>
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
}: {
  kiosk: ManagerKioskRentalInventory;
  onSaved: () => Promise<void>;
}) {
  const [action, setAction] = useState('');
  const save = useMutation({
    mutationFn: () => request('/kiosk-rentals', { action, id: kiosk.id }),
    onSuccess: async () => {
      setAction('');
      await onSaved();
    },
  });
  return (
    <form
      className="inventory-state-action"
      onSubmit={(e) => {
        e.preventDefault();
        if (!action || save.isPending) return;
        if (
          !window.confirm(
            action === 'STOCK'
              ? 'Đã kiểm tra, xóa cấu hình của khách cũ và sẵn sàng cho thuê lại?'
              : 'Xác nhận đổi trạng thái tủ ' + kiosk.code + '?',
          )
        )
          return;
        save.mutate();
      }}
    >
      <Select
        aria-label={'Đổi trạng thái tủ ' + kiosk.code}
        value={action}
        disabled={save.isPending}
        onChange={(e) => setAction(e.target.value)}
      >
        <option value="">Đổi trạng thái kho</option>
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
  );
}
