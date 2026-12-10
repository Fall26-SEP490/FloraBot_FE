'use client';

import IconActionButton from '@/shared/components/IconActionButton';
import '@/features/portal/styles/operations-registers.css';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { liveListOptions } from '@/shared/lib/live-list';
import Select from '@/shared/components/Select';
import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Boxes, Button, Search } from '@florabot/ui';
import { queryClient, request, type Session } from '@/shared/lib/api';
import { Modal } from '../../../shared/components/Modal';
import { rentalMoney } from '../../kiosk-pricing/kiosk-pricing';
import type { ManagerKioskRentalInventory } from '../installations.types';
import { DeleteKioskModal } from './DeleteKioskModal';
import { EditKioskModal } from './EditKioskModal';
import { FlowerPresencePanel } from '../../kiosk-management/FlowerPresencePanel';
import { Esp32ConfigurationPanel } from '../../kiosk-management/Esp32ConfigurationPanel';
import '../styles/installation-ui.css';

const rentalStatusLabels: Record<string, string> = {
  UNRENTED: 'Chưa cho thuê',
  RESERVED: 'Đang giữ chỗ',
  RENTED: 'Đã cho thuê',
  ARCHIVED: 'Đã lưu trữ',
};

const deviceStatusLabels: Record<string, string> = {
  ONLINE: 'Đang kết nối',
  OFFLINE: 'Ngoại tuyến',
  MAINTENANCE: 'Bảo trì',
  DISABLED: 'Ngừng sử dụng',
};

interface AvailableKiosksModalProps {
  open: boolean;
  onClose?: () => void;
  fullPage?: boolean;
  onCreate: () => void;
  session: Session;
}

export function AvailableKiosksModal({
  open,
  onClose,
  onCreate,
  session,
  fullPage = false,
}: AvailableKiosksModalProps) {
  const [selectedKiosk, setSelectedKiosk] = useState<ManagerKioskRentalInventory | null>(null);
  const [editTarget, setEditTarget] = useState<ManagerKioskRentalInventory | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagerKioskRentalInventory | null>(null);
  const [inventoryNotice, setInventoryNotice] = useState('');
  const [lastDeleteId, setLastDeleteId] = useState<string | null>(null);
  const isManager = session.role === 'OPERATIONS_MANAGER';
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
  const kiosksQuery = useQuery({
    ...liveListOptions(!deleteTarget && !selectedKiosk && !editTarget),
    queryKey: ['available-kiosks-inventory', session.id, fullPage ? 'all' : 'current'],
    queryFn: () =>
      request<ManagerKioskRentalInventory[]>(
        fullPage
          ? '/operations/kiosks/rental-inventory?includeArchived=true'
          : '/operations/kiosks/rental-inventory',
      ),
    enabled: open && isManager,
  });
  const refreshInventory = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['available-kiosks-inventory', session.id] }),
      queryClient.invalidateQueries({ queryKey: ['eligible-kiosks', session.id] }),
      queryClient.invalidateQueries({ queryKey: ['kiosk-rental-offers'] }),
    ]);
  };
  const allKiosks = useMemo(
    () =>
      (kiosksQuery.data ?? []).map((kiosk) => ({
        ...kiosk,
        // Older inventory responses only report whether the active offer is rentable.
        canEdit: kiosk.status !== 'DISABLED' && (kiosk.canEdit ?? kiosk.availableForRent === true),
        rentalStatus:
          kiosk.rentalStatus ??
          (kiosk.status === 'DISABLED'
            ? 'ARCHIVED'
            : kiosk.availableForRent
              ? 'UNRENTED'
              : 'UNKNOWN'),
      })),
    [kiosksQuery.data],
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
        `${k.code} ${k.name} ${k.address ?? ''}`
          .toLocaleLowerCase('vi')
          .includes(searchTerm.trim().toLocaleLowerCase('vi'))),
  );

  if (!isManager) return null;

  const inventory = (
    <>
      {inventoryNotice && (
        <p role="status" className="inventory-delete-success">
          {inventoryNotice}
        </p>
      )}
      <div className="inventory-filters">
        <div className="kiosk-form-field">
          <label htmlFor="inventory-search">Tìm kiosk</label>
          <div className="installation-search">
            <Search size={17} aria-hidden="true" />
            <input
              id="inventory-search"
              type="search"
              placeholder="Mã tủ, tên hoặc địa chỉ"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>
        </div>
        <div className="kiosk-form-field">
          <label htmlFor="inventory-slot-filter">Số ô</label>
          <Select
            id="inventory-slot-filter"
            value={slotFilter}
            onChange={(event) => setSlotFilter(event.target.value)}
          >
            <option value="ALL">Tất cả</option>
            {slotCounts.map((count) => (
              <option key={count} value={String(count)}>
                {count} ô
              </option>
            ))}
          </Select>
        </div>
        {fullPage && (
          <div className="kiosk-form-field">
            <label htmlFor="inventory-rental-filter">Tình trạng cho thuê</label>
            <Select
              id="inventory-rental-filter"
              value={rentalFilter}
              onChange={(event) => setRentalFilter(event.target.value)}
            >
              <option value="ALL">Tất cả tình trạng</option>
              {Object.entries(rentalStatusLabels).map(([status, label]) => (
                <option key={status} value={status}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        )}
        <Button onClick={onCreate}>Tạo kiosk mới</Button>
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
              }}
              action="clear"
              label="Xóa bộ lọc"
            />
          )}
        </div>
      ) : (
        <>
          <p className="inventory-result-count" role="status">
            Hiển thị {filteredKiosks.length} / {allKiosks.length} tủ
          </p>
          <WorkspaceTable label={fullPage ? 'Danh sách tủ' : 'Danh sách kiosk cho thuê'}>
            <table
              className="available-kiosk-table inventory-table"
              aria-label={fullPage ? 'Danh sách tủ' : 'Danh sách kiosk cho thuê'}
            >
              <thead>
                <tr>
                  <th scope="col">Thiết bị</th>
                  <th scope="col">Số ô</th>
                  <th scope="col">Giá và tình trạng cho thuê</th>
                  <th scope="col">Trạng thái thiết bị</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredKiosks.map((kiosk) => (
                  <tr key={kiosk.id}>
                    <td data-label="Thiết bị">
                      <strong>{kiosk.name}</strong>
                      <code>{kiosk.code}</code>
                      {kiosk.address && <small>{kiosk.address}</small>}
                    </td>
                    <td data-label="Quy mô">
                      <span className="inventory-slot-count">{kiosk.totalSlots} ô</span>
                      <small>
                        {kiosk.walkInSlots} bán sẵn · {kiosk.preorderSlots} đặt trước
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
                        {kiosk.annualRentalPrice
                          ? `${rentalMoney(kiosk.annualRentalPrice)} / năm`
                          : 'Chưa có giá'}
                      </small>
                      {kiosk.rentalStatus === 'UNRENTED' && (
                        <small>
                          {kiosk.availableForRent ? 'Có thể cho thuê' : 'Chưa khả dụng'}
                        </small>
                      )}
                    </td>
                    <td data-label="Trạng thái thiết bị">
                      <span
                        className="inventory-connection"
                        data-online={kiosk.status === 'ONLINE'}
                      >
                        <span aria-hidden="true" />
                        {fullPage
                          ? (deviceStatusLabels[kiosk.status] ?? kiosk.status)
                          : kiosk.status}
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
                      <Button
                        variant="outline"
                        aria-label={`Sửa tủ ${kiosk.code}`}
                        disabled={!kiosk.canEdit}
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
                        data-autofocus={lastDeleteId === kiosk.id || undefined}
                        disabled={kiosk.status !== 'OFFLINE'}
                        title={
                          kiosk.status !== 'OFFLINE' ? 'Chỉ lưu trữ được tủ OFFLINE.' : undefined
                        }
                        onClick={() => {
                          setLastDeleteId(kiosk.id);
                          setInventoryNotice('');
                          setDeleteTarget(kiosk);
                        }}
                      >
                        Lưu trữ
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </WorkspaceTable>
        </>
      )}
      <p id="inventory-delete-policy" className="sr-only">
        Chỉ lưu trữ tủ OFFLINE và đủ điều kiện. Lịch sử được giữ lại.
      </p>
      {!fullPage && (
        <div className="installation-modal-footer">
          <Button variant="outline" onClick={onClose}>
            Đóng
          </Button>
        </div>
      )}
    </>
  );

  return (
    <>
      {fullPage ? (
        <section
          className="installation-modal installation-inventory-modal inventory-page"
          aria-label="Tra cứu kiosk"
        >
          {inventory}
        </section>
      ) : (
        onClose && (
          <Modal
            open={open && !deleteTarget && !selectedKiosk && !editTarget}
            onClose={onClose}
            title="Kho kiosk cho thuê"
            size="lg"
            className="installation-modal installation-inventory-modal"
          >
            {inventory}
          </Modal>
        )
      )}
      {open && selectedKiosk && (
        <Modal
          open
          title={selectedKiosk.name}
          description={selectedKiosk.code}
          size="lg"
          className="installation-modal inventory-device-dialog"
          onClose={() => setSelectedKiosk(null)}
        >
          <FlowerPresencePanel kioskId={selectedKiosk.id} />
          <Esp32ConfigurationPanel
            actorId={session.id}
            scope="manager"
            resourceId={selectedKiosk.id}
          />
        </Modal>
      )}
      {open && deleteTarget && (
        <DeleteKioskModal
          key={deleteTarget.id}
          kiosk={deleteTarget}
          session={session}
          onCancel={cancelDelete}
          onDeleted={handleDeleted}
          onMissing={removeFromInventory}
        />
      )}
      {open && editTarget && (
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
