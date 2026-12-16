'use client';

import RentalBoard from '@/features/RentalBoard';
import { TablePagination } from '@/shared/components/DataTable';
import { pageRange } from '@/shared/pagination';
import IconActionButton from '@/shared/components/IconActionButton';
import '@/features/portal/styles/operations-registers.css';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { liveListOptions } from '@/shared/lib/live-list';
import Select from '@/shared/components/Select';
import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Boxes, Button, Search } from '@florabot/ui';
import { queryClient, request, type Session } from '@/shared/lib/api';
import { Modal } from '../../../shared/components/Modal';
import { rentalMoney } from '../../kiosk-pricing/kiosk-pricing';
import type {
  EnrollKioskResponse,
  KioskApplicationDetailResponse,
  ManagerKioskRentalInventory,
  ProvisionedKeyInfo,
} from '../installations.types';
import { DeleteKioskModal } from './DeleteKioskModal';
import { EditKioskModal } from './EditKioskModal';
import { EnrollKioskModal } from './EnrollKioskModal';
import { ProvisionedKeyModal } from './ProvisionedKeyModal';
import { FlowerPresencePanel } from '../../kiosk-management/FlowerPresencePanel';
import { Esp32ConfigurationPanel } from '../../kiosk-management/Esp32ConfigurationPanel';
import '../styles/installation-ui.css';
import '../../../shared/styles/kiosk-shared.css';

const pageSize = 10;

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

export default function OperationsKioskInventory({ session }: { session: Session }) {
  const params = useSearchParams();
  const router = useRouter();
  const applicationId = params.get('application');
  const [createOpen, setCreateOpen] = useState(Boolean(applicationId));
  const [created, setCreated] = useState<{ id: string; applicationId: string | null } | null>(null);
  const [provisionedKey, setProvisionedKey] = useState<ProvisionedKeyInfo | null>(null);
  const [selectedKiosk, setSelectedKiosk] = useState<ManagerKioskRentalInventory | null>(null);
  const [editTarget, setEditTarget] = useState<ManagerKioskRentalInventory | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagerKioskRentalInventory | null>(null);
  const [inventoryNotice, setInventoryNotice] = useState('');
  const isManager = session.role === 'OPERATIONS_MANAGER';
  const linkedApplication = useQuery({
    queryKey: ['operations-kiosk-application-detail', session.id, applicationId],
    queryFn: () =>
      request<KioskApplicationDetailResponse>(
        `/operations/kiosk-applications/${encodeURIComponent(applicationId ?? '')}`,
      ),
    enabled: isManager && createOpen && !!applicationId,
  });
  const application = linkedApplication.data?.application;
  const canCreateForApplication =
    application?.status === 'CONFIRMED' && !application.assignedKioskId;

  const closeCreate = () => {
    setCreateOpen(false);
    if (applicationId) router.replace('/operations/kiosks', { scroll: false });
  };

  const handleCreated = (kiosk: EnrollKioskResponse) => {
    closeCreate();
    setCreated({ id: kiosk.id, applicationId });
    setInventoryNotice(`Đã tạo tủ ${kiosk.code} (${kiosk.name}).`);
    if (kiosk.apiKey)
      setProvisionedKey({ kioskId: kiosk.id, code: kiosk.code, apiKey: kiosk.apiKey });
  };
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
  const [page, setPage] = useState(1);
  const kiosksQuery = useQuery({
    ...liveListOptions(!deleteTarget && !selectedKiosk && !editTarget && !createOpen),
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
      <RentalBoard actor={session.id} role={session.role} />
      <section
        className="installation-modal installation-inventory-modal inventory-page"
        aria-label="Tra cứu kiosk"
      >
        {inventoryNotice && (
          <p role="status" className="inventory-delete-success">
            {inventoryNotice}
          </p>
        )}
        {created && (
          <section className="installation-modal" aria-label="Cấu hình tủ vừa tạo">
            <Esp32ConfigurationPanel
              key={created.id}
              actorId={session.id}
              scope="manager"
              resourceId={created.id}
              initiallyOpen
            />
            {created.applicationId && (
              <Link
                href={`/operations/installations?application=${encodeURIComponent(created.applicationId)}`}
              >
                Về hồ sơ lắp đặt
              </Link>
            )}
          </section>
        )}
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
          <Button onClick={() => setCreateOpen(true)}>Tạo kiosk mới</Button>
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
                          disabled={kiosk.status !== 'OFFLINE'}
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
      {createOpen &&
        (!applicationId || canCreateForApplication ? (
          <EnrollKioskModal
            open
            session={session}
            application={applicationId ? (application ?? null) : null}
            onClose={closeCreate}
            onSuccess={handleCreated}
          />
        ) : (
          <Modal open title="Hồ sơ lắp đặt" onClose={closeCreate} size="sm">
            {linkedApplication.isPending ? (
              <p role="status">Đang tải hồ sơ…</p>
            ) : linkedApplication.isError ? (
              <>
                <p role="alert">Không tải được hồ sơ lắp đặt.</p>
                <Button onClick={() => void linkedApplication.refetch()}>Thử lại</Button>
              </>
            ) : (
              <p>Hồ sơ hiện chưa đủ điều kiện đăng ký tủ.</p>
            )}
          </Modal>
        ))}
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
      {provisionedKey && (
        <ProvisionedKeyModal info={provisionedKey} onClose={() => setProvisionedKey(null)} />
      )}
    </>
  );
}
