'use client';
import KioskFilter from '@/shared/components/KioskFilter';
import { matchesKiosk } from '@/shared/lib/kiosk-filter';
import { matchesTaskSearch } from '../task-management/task-list.utils';
import { liveListOptions } from '@/shared/lib/live-list';

import IconActionButton from '@/shared/components/IconActionButton';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CircleAlert, ClipboardList, RefreshCw } from '@florabot/ui';
import { Modal } from '@/shared/components/Modal';
import SellerPagination from '@/shared/components/SellerPagination';
import { clampPage, paginate, totalPages } from '@/shared/pagination';
import { queryClient, request, type Session } from '@/shared/lib/api';
import { KIOSK_STATUS_LABELS } from './installations.constants';
import type {
  TechnicianInstallationDetail,
  TechnicianInstallationSummary,
} from './installations.types';
import { technicianErrorMessage } from './technician-errors';
import { TechnicianJobList } from './components/TechnicianJobList';
import { TechnicianJobDetailCard } from './components/TechnicianJobDetailCard';
import '../../shared/styles/kiosk-shared.css';
import './styles/installation-ui.css';
import './styles/technician-installations.css';

const PAGE_SIZE = 25;

const queues = [
  { value: '', label: 'Tất cả' },
  { value: 'SCHEDULED', label: 'Cần bắt đầu' },
  { value: 'INSTALLING', label: 'Đang lắp đặt' },
  { value: 'AWAITING_HANDOVER', label: 'Chờ nghiệm thu' },
  { value: 'ACTIVE', label: 'Đã bàn giao' },
  { value: 'RETURNED', label: 'Đã tháo dỡ' },
];

const jobPriority: Record<string, number> = {
  INSTALLING: 0,
  SCHEDULED: 1,
  AWAITING_HANDOVER: 2,
  ACTIVE: 3,
};

interface TechnicianInstallationsProps {
  session: Session;
}

export default function TechnicianInstallations({ session }: TechnicianInstallationsProps) {
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [kioskFilter, setKioskFilter] = useState('');
  const [status, setStatus] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  // Query: Assigned installation jobs (scoped by signed-in technician)
  const jobsQuery = useQuery({
    ...liveListOptions(!selectedJobId),
    queryKey: ['technician-kiosk-installations', session.id],
    queryFn: () => request<TechnicianInstallationSummary[]>('/staff/kiosk-installations'),
  });

  const jobs = jobsQuery.data || [];
  const matchingJobs = jobs
    .filter(
      (job) =>
        (!status || job.status === status) &&
        matchesKiosk(job.kioskCode, kioskFilter) &&
        matchesTaskSearch([job.shopName, job.kioskCode, job.installationAddress, job.id], search),
    )
    .sort((a, b) => (jobPriority[a.status] ?? 4) - (jobPriority[b.status] ?? 4));
  const currentPage = clampPage(page, matchingJobs.length, PAGE_SIZE);
  const hasFilter = Boolean(search.trim() || kioskFilter || status);

  // Query: Specific Job Detail (fetch actual detail)
  const jobDetailQuery = useQuery({
    queryKey: ['technician-installation-detail', session.id, selectedJobId],
    queryFn: () =>
      request<TechnicianInstallationDetail>(`/staff/kiosk-installations/${selectedJobId}`),
    enabled: !!selectedJobId,
    // Reopening the panel must show the current status before the next action.
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  const selectedJob = jobDetailQuery.data ?? null;

  const selectedSummary = selectedJob ?? jobs.find((job) => job.id === selectedJobId);

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: ['technician-kiosk-installations', session.id],
    });
    if (selectedJob?.id) {
      void queryClient.invalidateQueries({
        queryKey: ['technician-installation-detail', session.id, selectedJob.id],
      });
      void queryClient.invalidateQueries({
        queryKey: ['technician-installation-evidence', session.id, selectedJob.id],
      });
    }
  };

  return (
    <section
      id="technician-installations"
      className="technician-installations-view technician-task-panel"
      aria-label="Lắp đặt kiosk"
    >
      <div className="dashboard-page-heading">
        <div>
          <h1>Lắp đặt kiosk</h1>
        </div>
      </div>

      {jobsQuery.isLoading && (
        <p role="status" className="kiosk-status-loading">
          <RefreshCw className="spin" size={16} aria-hidden="true" /> Đang tải danh sách công việc
          được phân công...
        </p>
      )}

      {jobsQuery.isError && (
        <div role="alert" className="kiosk-field-error-banner">
          <CircleAlert size={18} aria-hidden="true" />
          <span>
            {technicianErrorMessage(
              jobsQuery.error,
              'Không thể tải danh sách công việc. Vui lòng thử lại.',
            )}
          </span>
          <IconActionButton
            variant="outline"
            onClick={() => void jobsQuery.refetch()}
            action="reload"
            label="Tải lại công việc"
          />
        </div>
      )}

      {jobs.length === 0 && !jobsQuery.isLoading && !jobsQuery.isError && (
        <div className="kiosk-empty-state">
          <span className="platform-empty-icon">
            <ClipboardList size={30} aria-hidden="true" />
          </span>
          <h3>Chưa có công việc lắp đặt nào</h3>
          <Link className="button button-outline" href="/technician">
            Xem công việc kỹ thuật
          </Link>
        </div>
      )}

      {jobs.length > 0 && (
        <>
          <nav className="technician-status-nav" aria-label="Lọc công việc lắp đặt">
            {queues.map((queue) => (
              <button
                key={queue.value}
                type="button"
                aria-pressed={status === queue.value}
                onClick={() => {
                  setStatus(queue.value);
                  setPage(1);
                }}
              >
                <span>{queue.label}</span>
                <span className="technician-status-count">
                  {jobs.filter((job) => !queue.value || job.status === queue.value).length}
                </span>
              </button>
            ))}
          </nav>
          <div className="technician-sheet">
            <div className="staff-task-toolbar technician-task-toolbar">
              <div className="seller-task-search">
                <label htmlFor="installation-search">Tìm phiếu lắp đặt</label>
                <input
                  id="installation-search"
                  ref={searchRef}
                  type="search"
                  value={search}
                  placeholder="Tên shop, mã tủ, địa chỉ"
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="technician-kiosk-filter">
                <KioskFilter
                  items={jobs
                    .filter((job) => job.kioskCode)
                    .map((job) => ({ id: job.kioskCode!, code: job.kioskCode }))}
                  value={kioskFilter}
                  onChange={(value) => {
                    setKioskFilter(value);
                    setPage(1);
                  }}
                />
              </div>
              <IconActionButton
                variant="outline"
                action="reload"
                label="Làm mới"
                aria-label="Tải lại phiếu lắp đặt"
                disabled={jobsQuery.isFetching}
                onClick={() => void jobsQuery.refetch()}
              />
              {hasFilter && (
                <IconActionButton
                  action="clear"
                  label="Xóa bộ lọc lắp đặt"
                  onClick={() => {
                    setSearch('');
                    setKioskFilter('');
                    setStatus('');
                    setPage(1);
                    searchRef.current?.focus({ preventScroll: true });
                  }}
                />
              )}
            </div>
            <p className="sr-only" role="status">
              {matchingJobs.length} / {jobs.length} phiếu
            </p>
            {matchingJobs.length === 0 ? (
              <div className="operations-empty">
                <ClipboardList size={36} aria-hidden="true" />
                <h3>Không có phiếu khớp bộ lọc</h3>
              </div>
            ) : (
              <TechnicianJobList
                jobs={paginate(matchingJobs, currentPage, PAGE_SIZE)}
                onOpen={setSelectedJobId}
              />
            )}
            {matchingJobs.length > PAGE_SIZE && (
              <SellerPagination
                ariaLabel="Phân trang phiếu lắp đặt"
                page={currentPage}
                totalPages={totalPages(matchingJobs.length, PAGE_SIZE)}
                onPageChange={setPage}
              />
            )}
          </div>
        </>
      )}

      {selectedJobId && (
        <Modal
          open
          placement="right"
          size="lg"
          className="technician-task-detail-modal"
          title={`Lắp đặt kiosk · ${selectedSummary?.shopName ?? ''}`}
          closeDisabled={detailBusy}
          onClose={() => setSelectedJobId(null)}
          headerActions={
            selectedSummary && (
              <span className="kiosk-status-pill" data-status={selectedSummary.status}>
                {KIOSK_STATUS_LABELS[selectedSummary.status] || selectedSummary.status}
              </span>
            )
          }
        >
          <article className="staff-task-card member-empty">
            {jobDetailQuery.isPending && <p role="status">Đang tải chi tiết lắp đặt…</p>}

            {jobDetailQuery.isError && (
              <div role="alert">
                <p>
                  {technicianErrorMessage(
                    jobDetailQuery.error,
                    'Chưa đọc được chi tiết. Hãy tải lại trước khi thao tác.',
                  )}
                </p>
                <IconActionButton
                  variant="outline"
                  onClick={() => void jobDetailQuery.refetch()}
                  action="reload"
                  label="Tải lại chi tiết lắp đặt"
                />
              </div>
            )}

            {selectedJob && !jobDetailQuery.isError && (
              <TechnicianJobDetailCard
                key={`${session.id}-${selectedJob.id}`}
                job={selectedJob}
                session={session}
                onInvalidate={invalidate}
                onBusyChange={setDetailBusy}
              />
            )}
          </article>
        </Modal>
      )}
    </section>
  );
}
