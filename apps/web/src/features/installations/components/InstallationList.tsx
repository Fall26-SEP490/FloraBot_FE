import { recentFirst } from '@/shared/lib/recent-first';
import styles from './installation-list.module.css';
import IconActionButton from '@/shared/components/IconActionButton';
import Select from '@/shared/components/Select';
import { rentalAllocation } from '../../kiosk-pricing/ApplicationRentalSummary';
import { Button, CircleAlert, ClipboardList, Eye, RefreshCw } from '@florabot/ui';
import type { KioskApplicationPage, KioskApplicationResponse } from '../installations.types';
import { managerApplicationAction } from '../operations-presentation';
import WorkspaceTable from '../../portal/components/WorkspaceTable';
import { KIOSK_STATUS_LABELS } from '../installations.constants';
import { shopPackageName } from '../../account-management/shop-package';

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
      <td data-label="Gói thuê">
        <span className="table-truncate" title={shopPackageName(item.packageName)}>
          {shopPackageName(item.packageName)}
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
  requestAction?: React.ReactNode;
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
  onSelectApp: (appId: string | null, triggerButton: HTMLButtonElement) => void;
  onRefresh: () => void;
}

export function InstallationList({
  requestAction,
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
  onSelectApp,
  onRefresh,
}: InstallationListProps) {
  return (
    <section
      className={`operations-queue-section ${styles.panel}`}
      aria-label={isManager ? 'Hồ sơ thuê và lắp đặt' : undefined}
      aria-labelledby={isManager ? undefined : 'queue-heading'}
    >
      <div className={styles.toolbar}>
        <div className={styles.heading}>
          <h2 id="queue-heading">Danh sách hồ sơ</h2>
          {requestAction && <div className={styles.requestAction}>{requestAction}</div>}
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
              <option value="AWAITING_PAYMENT">Chờ thanh toán</option>
              <option value="PAID_REVIEW">Đã thanh toán - Chờ duyệt</option>
              <option value="UNDER_REVIEW">Đang xem xét</option>
              <option value="CONFIRMED">Đã xác nhận - Chờ xếp lịch</option>
              <option value="SCHEDULED">Đã xếp lịch</option>
              <option value="INSTALLING">Đang lắp đặt</option>
              <option value="AWAITING_HANDOVER">Chờ nghiệm thu</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="REFUND_PENDING">Đang hoàn tiền</option>
              <option value="CANCELLED">Đã hủy</option>
              <option value="REJECTED">Đã từ chối</option>
              <option value="REFUNDED">Đã hoàn tiền</option>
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
                  <th scope="col">Gói thuê</th>
                  <th scope="col">Ngày tạo</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {applicationsPage.items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-empty-cell">
                      <div className="operations-empty">
                        <ClipboardList size={32} aria-hidden="true" />
                        <h3>Chưa có hồ sơ phù hợp</h3>
                      </div>
                    </td>
                  </tr>
                ) : (
                  recentFirst(applicationsPage.items, (item) => item.createdAt).map((item) => (
                    <InstallationListItem
                      key={item.id}
                      item={item}
                      isManager={isManager}
                      isSelected={selectedAppId === item.id}
                      onSelect={(event) => {
                        onSelectApp(
                          selectedAppId === item.id ? null : item.id,
                          event.currentTarget,
                        );
                      }}
                    />
                  ))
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
