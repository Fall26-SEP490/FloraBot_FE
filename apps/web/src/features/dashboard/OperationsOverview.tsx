'use client';
import { liveListOptions } from '@/shared/lib/live-list';

import Link from 'next/link';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  CircleAlert,
  ClipboardCheck,
  Wallet,
  Banknote,
  ArrowRight,
  RefreshCw,
  Button,
  Store,
  Clock,
  CheckCircle2,
  Users,
  Boxes,
} from '@florabot/ui';
import type { components } from '../../../../../packages/contracts/src/generated/api';
import { request, type Session } from '@/shared/lib/api';
import type { AccountDirectoryItem } from '../account-management/account-management.types';
import type {
  EligibleKioskResponse,
  KioskApplicationPage,
} from '../installations/installations.types';
import { KIOSK_STATUS_LABELS } from '../installations/installations.constants';
import { shopPackageName } from '../account-management/shop-package';
import { managerApplicationAction } from '../installations/operations-presentation';
import { rentalBoardQuery } from '../kiosk-rentals/rental-board.api';
import type { AdminRefundPage, AdminKioskRefundSummary } from '../finance/finance.types';
import { readOperationsCount } from './operations-queue';
import { ACTIVE_TASK_STATUSES } from '@/features/task-management/task-management.constants';

const stages = [
  { status: 'PAID_REVIEW', label: 'Chờ xác nhận', hint: 'Liên hệ chủ shop' },
  { status: 'CONFIRMED', label: 'Chờ xếp lịch', hint: 'Chọn tủ và kỹ thuật viên' },
  { status: 'AWAITING_HANDOVER', label: 'Chờ bàn giao', hint: 'Kiểm tra báo cáo lắp đặt' },
];
export default function OperationsOverview({ session }: { session: Session }) {
  const enabled = session.role === 'OPERATIONS_MANAGER';
  const rentalRequests = useQuery({
    ...rentalBoardQuery(session.id),
    enabled,
    select: (value) => {
      if (!Array.isArray(value.requests)) throw new Error('Chưa đọc được yêu cầu thuê chờ duyệt.');
      return { count: value.requests.filter((r) => r.state === 'WAITING').length, hasMore: false };
    },
  });
  const applications = useQuery({
    ...liveListOptions(),
    queryKey: ['operations-kiosk-applications', session.id, 'overview'],
    queryFn: () => request<KioskApplicationPage>('/operations/kiosk-applications?page=1&limit=5'),
    enabled,
  });
  const counts = useQueries({
    queries: stages.map(({ status }) => ({
      ...liveListOptions(),
      queryKey: ['operations-kiosk-applications', session.id, 'workbench', status],
      enabled,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        readOperationsCount(
          (page) =>
            request<KioskApplicationPage>(
              `/operations/kiosk-applications?page=${page}&limit=50&status=${status}`,
            ),
          signal,
        ),
    })),
  });
  const reports = useQuery({
    ...liveListOptions(),
    queryKey: ['staff-tasks', 'OPERATIONS_MANAGER', session.id, 'overview-submitted'],
    enabled,
    queryFn: ({ signal }) =>
      readOperationsCount(
        (page) =>
          request<components['schemas']['StaffTaskPage']>(
            `/operations/staff-tasks?page=${page}&status=SUBMITTED`,
          ),
        signal,
      ),
  });
  const technicians = useQuery({
    ...liveListOptions(),
    queryKey: ['account-directory', 'TECHNICIAN', 'platform', '/operations/technicians'],
    queryFn: () => request<AccountDirectoryItem[]>('/operations/technicians'),
    enabled,
  });
  const kiosks = useQuery({
    ...liveListOptions(),
    queryKey: ['eligible-kiosks', session.id, 'overview'],
    queryFn: () => request<EligibleKioskResponse[]>('/operations/eligible-kiosks'),
    enabled,
  });
  const incidents = useQuery({
    ...liveListOptions(),
    queryKey: ['assignment-incidents', session.id, '/operations/incidents', 'overview'],
    enabled,
    queryFn: ({ signal }) =>
      readOperationsCount(
        (page) =>
          request<components['schemas']['AdminIncidentPage']>(
            `/operations/incidents?status=OPEN&page=${page}`,
          ),
        signal,
        undefined,
        (item) => !item.task || !ACTIVE_TASK_STATUSES.includes(item.task.status),
      ),
  });
  const orderRefunds = useQuery({
    ...liveListOptions(),
    queryKey: ['operations-refunds', 'overview', session.id],
    enabled,
    queryFn: ({ signal }) =>
      readOperationsCount(
        (page) => request<AdminRefundPage>(`/operations/refunds?status=PENDING&page=${page}`),
        signal,
        10,
        (refund) => !!refund.orderId,
      ),
  });
  const rentalRefunds = useQuery({
    ...liveListOptions(),
    queryKey: ['operations-kiosk-refunds', session.id],
    enabled,
    queryFn: () => request<AdminKioskRefundSummary[]>('/operations/kiosk-applications/refunds'),
    select: (rows) => {
      if (!Array.isArray(rows)) throw new Error('Chưa đọc được danh sách hoàn phí thuê.');
      return { count: rows.filter((r) => r.status === 'REFUND_PENDING').length, hasMore: false };
    },
  });
  const queueQueries = [rentalRequests, ...counts, incidents, reports, orderRefunds, rentalRefunds];
  const queries = [...queueQueries, applications, technicians, kiosks];
  const rentalJobs = [
    {
      status: 'WAITING',
      label: 'Yêu cầu thuê chờ duyệt',
      hint: 'Chọn tủ và xác nhận vị trí',
      href: '/operations/installations?status=WAITING',
      query: rentalRequests,
    },
    ...stages.map((stage, index) => ({
      ...stage,
      href: `/operations/installations?status=${stage.status}`,
      query: counts[index],
    })),
  ];
  const jobs = [
    {
      icon: CircleAlert,
      status: 'OPEN',
      label: 'Sự cố chờ phân công',
      href: '/operations/tasks',
      query: incidents,
    },
    {
      icon: ClipboardCheck,
      status: 'SUBMITTED',
      label: 'Báo cáo chờ duyệt',
      hint: 'Kết quả xử lý sự cố',
      href: '/operations/tasks?status=SUBMITTED',
      query: reports,
    },
    {
      icon: Wallet,
      status: 'ORDER_REFUNDS',
      label: 'Hoàn tiền đơn hàng',
      href: '/operations/refunds',
      query: orderRefunds,
    },
    {
      icon: Banknote,
      status: 'RENTAL_REFUNDS',
      label: 'Hoàn phí thuê kiosk',
      href: '/operations/kiosk-refunds',
      query: rentalRefunds,
    },
  ];
  if (!enabled)
    return (
      <p role="status">
        Chế độ giám sát:{' '}
        <Link href="/operations/installations">Xem hồ sơ thuê và lắp đặt kiosk</Link>.
      </p>
    );

  const queueClear = queueQueries.every(
    (query) => query.isSuccess && query.data.count === 0 && !query.data.hasMore,
  );
  const dateLabel = (value: string | null | undefined) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? null
      : date.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  };
  return (
    <div className="operations-overview manager-overview">
      {queries.some((query) => query.isError) && (
        <p role="alert" className="operations-inline-error">
          Một số dữ liệu chưa tải được. Bấm Làm mới hoặc mở mục tương ứng để thử lại.
        </p>
      )}
      <div className="manager-overview-layout">
        <nav className="manager-queues" aria-label="Chọn việc cần xử lý">
          <section className="manager-workbench" aria-labelledby="manager-work-title">
            <div className="manager-section-heading">
              <h2 id="manager-work-title">Việc cần xử lý</h2>
              {queries.some((query) => query.isError) && (
                <Button
                  variant="outline"
                  aria-label="Làm mới"
                  disabled={queries.some((query) => query.isFetching)}
                  onClick={() => queries.forEach((query) => void query.refetch())}
                >
                  <RefreshCw size={16} aria-hidden="true" />
                  <span className="sr-only">Làm mới</span>
                </Button>
              )}
            </div>
            {queueClear && (
              <p className="manager-queue-clear" role="status">
                <CheckCircle2 size={17} aria-hidden="true" />
                Không có việc đang chờ
              </p>
            )}
            <div className="manager-work-links">
              {jobs.map(({ icon: Icon, status, label, href, query }) => (
                <Link
                  key={status}
                  href={href}
                  data-kind={status}
                  data-has-work={query.isSuccess && query.data.count > 0}
                >
                  <span className="queue-symbol">
                    <Icon size={22} aria-hidden="true" />
                  </span>
                  <span>{label}</span>
                  <strong>
                    {query.isError
                      ? '—'
                      : query.isPending
                        ? '…'
                        : `${query.data.hasMore ? '≥ ' : ''}${query.data.count}`}
                  </strong>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              ))}
            </div>
            {queueQueries.some(
              (query) => query.isPending || query.isError || query.data?.hasMore,
            ) && (
              <p className="manager-count-note" role="status">
                {queueQueries.some((query) => query.isPending)
                  ? 'Đang kiểm tra công việc…'
                  : queueQueries.some((query) => query.isError)
                    ? 'Có nhóm chưa tải được. Mở nhóm hoặc làm mới để thử lại.'
                    : 'Còn thêm hồ sơ ở các trang sau.'}
              </p>
            )}
          </section>
          <section className="manager-resources" aria-labelledby="manager-rent-title">
            <h2 id="manager-rent-title">Thuê và lắp đặt</h2>
            {rentalJobs.map(({ status, label, href, query }) => (
              <Link key={status} href={href}>
                <span>{label}</span>
                <strong className="rental-count" data-active={!!query.data?.count}>
                  {query.isError
                    ? '—'
                    : query.isPending
                      ? '…'
                      : (query.data.hasMore ? '≥ ' : '') + query.data.count}
                </strong>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ))}
          </section>
        </nav>
        <section className="manager-recent" aria-labelledby="operations-recent-title">
          <div className="manager-section-heading">
            <h2 id="operations-recent-title">Hồ sơ mới nhất</h2>
            <Link href="/operations/installations">
              Tất cả hồ sơ <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          {applications.isPending && <p role="status">Đang tải hồ sơ…</p>}
          {applications.isError && <p role="alert">Chưa tải được hồ sơ. Hãy thử làm mới.</p>}
          {applications.isSuccess && applications.data.items.length === 0 && (
            <div className="operations-empty">
              <Store size={26} aria-hidden="true" />
              <h3>Chưa có hồ sơ thuê kiosk</h3>
            </div>
          )}
          {applications.isSuccess && (
            <ul className="manager-recent-list">
              {applications.data.items.slice(0, 5).map((item) => {
                const scheduled = ['SCHEDULED', 'INSTALLING'].includes(item.status)
                  ? dateLabel(item.scheduledDate)
                  : null;
                return (
                  <li key={item.id}>
                    <Link
                      href={`/operations/installations?application=${encodeURIComponent(item.id)}`}
                    >
                      <span className="manager-record-identity">
                        <span className="manager-record-icon" aria-hidden="true">
                          <Store size={20} />
                        </span>
                        <span>
                          <strong>{item.shopName}</strong>
                          <small>
                            {shopPackageName(item.packageName)} · Tiếp nhận{' '}
                            {dateLabel(item.createdAt) ?? 'chưa rõ ngày'}
                          </small>
                        </span>
                      </span>
                      <span className="kiosk-status-pill" data-status={item.status}>
                        {KIOSK_STATUS_LABELS[item.status] ?? item.status}
                      </span>
                      {scheduled && (
                        <span className="manager-record-schedule">
                          <Clock size={16} aria-hidden="true" />
                          <span>
                            <strong>
                              Lịch lắp đặt: {scheduled}
                              {item.timeWindow ? ` · ${item.timeWindow}` : ''}
                            </strong>
                            {item.assignedTechnicianName && (
                              <small>
                                {item.assignedTechnicianName}
                                {item.assignedKioskCode ? ` · ${item.assignedKioskCode}` : ''}
                              </small>
                            )}
                          </span>
                        </span>
                      )}
                      <span className="manager-row-action">
                        {managerApplicationAction(item.status)}{' '}
                        <ArrowRight size={16} aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <aside className="manager-overview-side" aria-label="Hàng đợi và nguồn lực">
          <section className="manager-resources" aria-labelledby="manager-resources-title">
            <h2 id="manager-resources-title">Nguồn lực</h2>
            <Link href="/operations/technicians">
              <Users size={17} aria-hidden="true" />
              <span>Kỹ thuật viên hoạt động</span>
              <strong>
                {technicians.isError
                  ? '—'
                  : technicians.isPending
                    ? '…'
                    : technicians.data.filter((item) => item.status === 'ACTIVE').length}
              </strong>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
            {technicians.isError && <p role="status">Chưa tải được kỹ thuật viên.</p>}
            <Link href="/operations/kiosks">
              <Boxes size={17} aria-hidden="true" />
              <span>Tủ có thể phân bổ</span>
              <strong>{kiosks.isError ? '—' : kiosks.isPending ? '…' : kiosks.data.length}</strong>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
            {kiosks.isError && <p role="status">Chưa tải được kho tủ.</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}
