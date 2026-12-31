import { useQuery } from '@tanstack/react-query';
import IconActionButton from '@/shared/components/IconActionButton';
import Select from '@/shared/components/Select';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { useState } from 'react';
import { Button, Search, SlidersHorizontal } from '@florabot/ui';
import type { components } from '../../../../../packages/contracts/src/generated/api';
import { request } from '@/shared/lib/api';
import { liveListOptions } from '@/shared/lib/live-list';
import { Modal } from '../../shared/components/Modal';
import { AdminKioskSlotDetails } from './AdminKioskSlotDetails';
import { Esp32ConfigurationPanel } from './Esp32ConfigurationPanel';
import './styles/admin-kiosk-allocation.css';

type Kiosk = components['schemas']['AdminKioskResponse'];
const kioskStatuses: Record<string, string> = {
  ONLINE: 'Trực tuyến',
  OFFLINE: 'Mất kết nối',
  MAINTENANCE: 'Bảo trì',
  DISABLED: 'Ngừng hoạt động',
};

export default function AdminSlots({ actorId }: { actorId: string }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [ownership, setOwnership] = useState('ALL');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openKioskId, setOpenKioskId] = useState<string | null>(null);
  const kiosks = useQuery({
    queryKey: ['admin-kiosks'],
    ...liveListOptions(!openKioskId),
    queryFn: () => request<Kiosk[]>('/admin/kiosks'),
  });
  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const visible = kiosks.data?.filter(
    (kiosk) =>
      (!status || kiosk.status === status) &&
      (ownership === 'ALL' || (ownership === 'ASSIGNED' ? !!kiosk.sellerId : !kiosk.sellerId)) &&
      `${kiosk.code} ${kiosk.name} ${kiosk.sellerName ?? ''}`
        .toLocaleLowerCase('vi')
        .includes(normalizedSearch),
  );
  const hasFilters = !!search || !!status || ownership !== 'ALL';
  const refresh = () => {
    void kiosks.refetch();
  };

  return (
    <section className="admin-slots" aria-label="Kho kiosk">
      <div className="allocation-toolbar">
        {kiosks.isError && (
          <IconActionButton
            type="button"
            variant="outline"
            onClick={refresh}
            disabled={kiosks.isFetching}
            action="reload"
            label="Làm mới danh sách kiosk"
          />
        )}
      </div>

      {kiosks.isError && (
        <p className="error" role="alert">
          Chưa tải được kiosk. Chọn “Làm mới danh sách kiosk” để thử lại.
        </p>
      )}

      <section id="kiosk-shop-view" className="allocation-view" aria-labelledby="admin-slots-title">
        <div className="allocation-heading-row">
          <h2 id="admin-slots-title" className="sr-only">
            Danh sách kiosk
          </h2>
          <div className="allocation-search">
            <label htmlFor="kiosk-search">Tìm kiosk hoặc shop</label>
            <div>
              <Search size={17} aria-hidden="true" />
              <input
                id="kiosk-search"
                type="search"
                placeholder="Nhập mã, tên kiosk hoặc shop"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            aria-label="Bộ lọc"
            aria-expanded={filtersOpen}
            aria-controls="allocation-filter-fields"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            Bộ lọc
            {hasFilters && <span aria-hidden="true">· Đang lọc</span>}
          </Button>
        </div>
        {filtersOpen && (
          <div
            id="allocation-filter-fields"
            className="allocation-filters"
            role="group"
            aria-label="Bộ lọc kiosk"
          >
            <div>
              <label htmlFor="kiosk-ownership">Lọc phân bổ</label>
              <Select
                id="kiosk-ownership"
                value={ownership}
                onChange={(event) => setOwnership(event.target.value)}
              >
                <option value="UNASSIGNED">Chưa gán shop</option>
                <option value="ASSIGNED">Đã gán shop</option>
                <option value="ALL">Tất cả kiosk</option>
              </Select>
            </div>
            <div>
              <label htmlFor="kiosk-status">Lọc trạng thái kiosk</label>
              <Select
                id="kiosk-status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="">Tất cả trạng thái</option>
                {Object.entries(kioskStatuses).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        )}

        <div className="allocation-results">
          <p role="status">
            {kiosks.isPending
              ? 'Đang tải danh sách kiosk…'
              : visible && `${visible.length} / ${kiosks.data?.length} kiosk`}
          </p>
          {hasFilters && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSearch('');
                setStatus('');
                setOwnership('ALL');
              }}
            >
              Đặt lại bộ lọc
            </Button>
          )}
        </div>
        {visible?.length === 0 && (
          <div className="allocation-empty">
            <p>Không có kiosk phù hợp với bộ lọc hiện tại.</p>
            {ownership !== 'ALL' && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setStatus('');
                  setOwnership('ALL');
                }}
              >
                Xem tất cả kiosk
              </Button>
            )}
          </div>
        )}
        {!!visible?.length && (
          <WorkspaceTable label="Danh sách tủ">
            <table className="allocation-table allocation-shop-table">
              <thead>
                <tr>
                  <th scope="col">Kiosk</th>
                  <th scope="col">Số ô</th>
                  <th scope="col">Shop</th>
                  <th scope="col">Kết nối</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((kiosk) => (
                  <tr key={kiosk.id}>
                    <td>
                      <strong>{kiosk.name}</strong>
                      <span className="table-secondary">{kiosk.code}</span>
                    </td>
                    <td>{kiosk.slotCount}</td>
                    <td>
                      {kiosk.sellerName || (
                        <span className="allocation-unassigned">
                          {kiosk.sellerId ? 'Đã gán shop' : 'Chưa gán shop'}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="table-badge" data-state={kiosk.status}>
                        {kioskStatuses[kiosk.status] || kiosk.status}
                      </span>
                    </td>
                    <td>
                      <Button
                        type="button"
                        variant="outline"
                        aria-label={`Xem thiết bị ${kiosk.code}`}
                        onClick={() => setOpenKioskId(kiosk.id)}
                      >
                        Thiết bị
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </WorkspaceTable>
        )}
      </section>
      <Modal
        open={!!openKioskId}
        onClose={() => setOpenKioskId(null)}
        title={kiosks.data?.find((item) => item.id === openKioskId)?.name || 'Kho kiosk'}
        size="lg"
        placement="right"
        className="allocation-detail-dialog"
      >
        {(() => {
          const kiosk = kiosks.data?.find((item) => item.id === openKioskId);
          if (!kiosk) return null;
          return (
            <div className="allocation-kiosk-body" key={kiosk.id}>
              <p className="allocation-current-kiosk">
                <strong>{kiosk.code}</strong>
                <span>
                  {kiosk.slotCount} ô · {kiosk.sellerName || 'Chưa gán shop'}
                </span>
              </p>
              <section className="allocation-kiosk-tools" aria-label="Ô tủ và thiết bị">
                <h3>Ô tủ và thiết bị</h3>
                <AdminKioskSlotDetails kioskId={kiosk.id} kioskCode={kiosk.code} />
                <Esp32ConfigurationPanel actorId={actorId} scope="admin" resourceId={kiosk.id} />
              </section>
            </div>
          );
        })()}
      </Modal>
    </section>
  );
}
