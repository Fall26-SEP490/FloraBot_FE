import { recentFirst } from '@/shared/lib/recent-first';
import styles from './installation-list.module.css';
import IconActionButton from '@/shared/components/IconActionButton';
import Select from '@/shared/components/Select';
import { rentalAllocation } from '../../kiosk-pricing/ApplicationRentalSummary';
import { Button, CircleAlert, ClipboardList, Eye, RefreshCw } from '@florabot/ui';
import type {
  KioskApplicationPage,
  KioskApplicationResponse,
  RentalRequestListItem,
} from '../installations.types';
import { managerApplicationAction } from '../operations-presentation';
import WorkspaceTable from '../../portal/components/WorkspaceTable';
import { KIOSK_STATUS_LABELS, WAITING_RENTAL_REQUEST_LABEL } from '../installations.constants';
import { rentalMoney } from '../../kiosk-pricing/kiosk-pricing';

interface InstallationListItemProps {
  item: KioskApplicationResponse;
  isSelected: boolean;
  isManager: boolean;
  onSelect: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

function InstallationListItem({
  item,
  isSelected,
  onSelect,
  isManager,
}: InstallationListItemProps) {
  return (
    <tr className={isSelected ? 'is-selected-row' : ''}>
      <td data-label="Shop & liên hệ">
        <strong>{item.shopName}</strong>
        <span className="table-secondary">{item.phone}</span>
      </td>
      <td data-label="Kiosk / Kỹ thuật viên">
        <strong>{item.assignedKioskCode || '—'}</strong>
        {item.assignedTechnicianName && (
          <span className="table-secondary">{item.assignedTechnicianName}</span>
        )}
      </td>
      <td data-label="Thông tin thuê">
        <span className="table-truncate">
          {item.annualFee == null ? 'Chưa có giá thuê' : rentalMoney(item.annualFee) + ' / năm'}
        </span>
        <span className="table-secondary">
          {isManager && item.pricingMode !== 'KIOSK_FIXED' && item.pricingMode !== 'SLOT_PRICING'
            ? item.totalSlots + ' ô'
            : rentalAllocation(item)}
        </span>
      </td>
      <td data-label="Ngày tiếp nhận">
        <time dateTime={item.createdAt}>
          {new Date(item.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
        </time>
      </td>
      <td data-label="Trạng thái">
        <span className="table-badge" data-state={item.status}>
          {KIOSK_STATUS_LABELS[item.status] || item.status}
        </span>
      </td>
      <td data-label="Thao tác">
        <Button
          variant={isSelected ? 'default' : 'outline'}
          onClick={onSelect}
          aria-expanded={isSelected}
          aria-controls={isSelected ? 'installation-detail' : undefined}
        >
          <Eye size={16} aria-hidden="true" />
          <span>
            {isSelected ? 'Đang xem' : isManager ? managerApplicationAction(item.status) : 'Xem'}
          </span>
        </Button>
      </td>
    </tr>
  );
}

interface InstallationListProps {
  isManager: boolean;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  page: number;
  onPageChange: (updater: (prev: number) => number) => void;
  applicationsPage?: KioskApplicationPage;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  selectedAppId?: string | null;
  selectedRequestId?: string;
  onSelectApp: (appId: string | null, triggerButton: HTMLButtonElement) => void;
  onSelectRequest: (item: RentalRequestListItem, triggerButton: HTMLButtonElement) => void;
  onRefresh: () => void;
}

export function InstallationList({
  isManager,
  statusFilter,
  onStatusFilterChange,
  page,
  onPageChange,
  applicationsPage,
  isLoading,
  isError,
  isFetching,
  selectedAppId,
  selectedRequestId,
  onSelectApp,
  onSelectRequest,
  onRefresh,
}: InstallationListProps) {
  const rentalRequests = isManager ? (applicationsPage?.rentalRequests ?? []) : [];
  const rows = recentFirst(
    [
      ...(applicationsPage?.items ?? []).map((item) => ({ kind: 'application' as const, item })),
      ...rentalRequests.map((item) => ({ kind: 'request' as const, item })),
    ],
    (row) => row.item.createdAt,
  );
  const orderedRows = [
    ...rows.filter((row) => row.kind === 'request' && row.item.status === 'WAITING'),
    ...rows.filter((row) => row.kind !== 'request' || row.item.status !== 'WAITING'),
  ];
  return (
    <section
      className={`operations-queue-section ${styles.panel}`}
      aria-label={isManager ? 'Hồ sơ thuê và lắp đặt' : undefined}
      aria-labelledby={isManager ? undefined : 'queue-heading'}
    >
      <div className={styles.toolbar}>
        <div className={styles.heading}>
          <h2 id="queue-heading">Danh sách hồ sơ</h2>
          {!isManager && applicationsPage && !isError && (
            <p role="status">
              {applicationsPage.items.length} hồ sơ · Trang {page}
            </p>
          )}
        </div>
        <div className={styles.filters}>
          <div className={styles.status}>
            <label htmlFor="status-filter-select" className={isManager ? 'sr-only' : undefined}>
              Trạng thái
            </label>
            <Select
              id="status-filter-select"
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
            >
              <option value="ALL">Tất cả trạng thái</option>
              {isManager && <option value="WAITING">{WAITING_RENTAL_REQUEST_LABEL}</option>}
              {Object.entries(KIOSK_STATUS_LABELS).map(([status, label]) => (
                <option key={status} value={status}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          {isError && (
            <IconActionButton
              variant="outline"
              onClick={onRefresh}
              disabled={isFetching}
              action="reload"
              label="Làm mới"
            />
          )}
        </div>
      </div>

      {isLoading && (
        <p role="status" className="kiosk-status-loading">
          <RefreshCw className="spin" size={16} aria-hidden="true" />
          Đang tải danh sách hồ sơ kiosk...
        </p>
      )}

      {isError && (
        <div role="alert" className="kiosk-field-error-banner">
          <CircleAlert size={18} aria-hidden="true" />
          <span>Không thể tải danh sách hồ sơ. Vui lòng thử lại.</span>
        </div>
      )}

      {applicationsPage && !isError && (
        <div className={styles.results}>
          <WorkspaceTable label="Danh sách hồ sơ thuê kiosk">
            <table className={styles.table} aria-label="Danh sách hồ sơ thuê kiosk">
              <thead>
                <tr>
                  <th scope="col">Shop</th>
                  <th scope="col">Kiosk / Kỹ thuật viên</th>
                  <th scope="col">Thông tin thuê</th>
                  <th scope="col">Ngày tạo</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {orderedRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-empty-cell">
                      <div className="operations-empty">
                        <ClipboardList size={32} aria-hidden="true" />
                        <h3>Chưa có hồ sơ phù hợp</h3>
                      </div>
                    </td>
                  </tr>
                ) : (
                  orderedRows.map((row) =>
                    row.kind === 'request' ? (
                      <RentalRequestRow
                        key={row.item.id}
                        item={row.item}
                        isSelected={selectedRequestId === row.item.id}
                        onSelect={(event) => onSelectRequest(row.item, event.currentTarget)}
                      />
                    ) : (
                      <InstallationListItem
                        key={row.item.id}
                        item={row.item}
                        isManager={isManager}
                        isSelected={selectedAppId === row.item.id}
                        onSelect={(event) => {
                          onSelectApp(
                            selectedAppId === row.item.id ? null : row.item.id,
                            event.currentTarget,
                          );
                        }}
                      />
                    ),
                  )
                )}
              </tbody>
            </table>
          </WorkspaceTable>
          {(!isManager || page > 1 || applicationsPage.hasMore) && (
            <div className={styles.pagination} aria-label="Phân trang hồ sơ" aria-busy={isFetching}>
              <Button
                variant="outline"
                disabled={page <= 1 || isFetching}
                onClick={() => onPageChange((p) => p - 1)}
              >
                Trang trước
              </Button>
              <span aria-live="polite">Trang {page}</span>
              <Button
                variant="outline"
                disabled={!applicationsPage.hasMore || isFetching}
                onClick={() => onPageChange((p) => p + 1)}
              >
                Trang sau
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function RentalRequestRow({
  item,
  isSelected,
  onSelect,
}: Omit<InstallationListItemProps, 'item' | 'isManager'> & { item: RentalRequestListItem }) {
  const waiting = item.status === 'WAITING';
  return (
    <tr className={isSelected ? 'is-selected-row' : waiting ? styles.waitingRow : undefined}>
      <td data-label="Shop & liên hệ">
        <strong>{item.shopName || 'Chưa có tên shop'}</strong>
        <span className="table-secondary">{item.phone}</span>
      </td>
      <td data-label="Kiosk / Kỹ thuật viên">
        <span className="table-secondary">Chưa cấp tủ</span>
      </td>
      <td data-label="Thông tin thuê">{item.typeName}</td>
      <td data-label="Ngày tiếp nhận">
        <time dateTime={item.createdAt}>
          {new Date(item.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
        </time>
      </td>
      <td data-label="Trạng thái">
        <span className="table-badge" data-state={item.status}>
          {waiting ? WAITING_RENTAL_REQUEST_LABEL : KIOSK_STATUS_LABELS[item.status] || item.status}
        </span>
      </td>
      <td data-label="Thao tác">
        <Button variant={waiting ? 'default' : 'outline'} onClick={onSelect} aria-haspopup="dialog">
          <Eye size={16} aria-hidden="true" />
          <span>{waiting ? 'Xem yêu cầu' : 'Chi tiết'}</span>
        </Button>
      </td>
    </tr>
  );
}
