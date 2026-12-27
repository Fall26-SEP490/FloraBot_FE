import { ArrowRight, Button } from '@florabot/ui';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { KIOSK_STATUS_LABELS } from '../installations.constants';
import type { TechnicianInstallationSummary } from '../installations.types';
import { formatDateVN } from '../installations.utils';

interface TechnicianJobListProps {
  jobs: TechnicianInstallationSummary[];
  onOpen: (id: string) => void;
}

export function TechnicianJobList({ jobs, onOpen }: TechnicianJobListProps) {
  return (
    <WorkspaceTable label="Danh sách phiếu lắp đặt">
      <table className="admin-monitor-table technician-task-table">
        <thead>
          <tr>
            <th scope="col">Shop / Kiosk</th>
            <th scope="col">Địa chỉ lắp đặt</th>
            <th scope="col">Trạng thái</th>
            <th scope="col">Lịch hẹn</th>
            <th scope="col">
              <span className="sr-only">Chi tiết</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr
              key={job.id}
              className="technician-task-row"
              tabIndex={0}
              onClick={(event) => {
                if ((event.target as HTMLElement).closest('button, a')) return;
                onOpen(job.id);
              }}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onOpen(job.id);
                }
              }}
            >
              <td>
                <strong>{job.shopName}</strong>
                <span className="table-secondary">{job.kioskCode || '—'}</span>
              </td>
              <td>
                <span className="technician-table-address" title={job.installationAddress}>
                  {job.installationAddress}
                </span>
                {job.reworkReason && job.status === 'INSTALLING' && (
                  <span
                    className="table-secondary table-truncate installation-rework"
                    title={job.reworkReason}
                  >
                    Cần làm lại: {job.reworkReason}
                  </span>
                )}
              </td>
              <td>
                <span className="table-badge" data-state={job.status}>
                  {KIOSK_STATUS_LABELS[job.status] || job.status}
                </span>
              </td>
              <td>
                <span className="technician-table-time">{formatDateVN(job.scheduledDate)}</span>
                <span className="table-secondary">{job.timeWindow}</span>
              </td>
              <td>
                <Button
                  type="button"
                  variant="outline"
                  className="seller-task-open"
                  aria-label={`Mở phiếu ${job.shopName}, ${job.kioskCode || job.id}`}
                  onClick={() => onOpen(job.id)}
                >
                  <ArrowRight size={18} aria-hidden="true" />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </WorkspaceTable>
  );
}
