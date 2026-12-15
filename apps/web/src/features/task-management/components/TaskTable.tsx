import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { ArrowRight, Button } from '@florabot/ui';
import type { ActiveTaskRole, Task } from '../task-management.types';
import { TASK_STATUS_LABELS } from '../task-management.constants';
import { formatTaskDate } from '../task-management.utils';
import reviewStyles from './manager-review.module.css';

export default function TaskTable({
  tasks,
  role,
  reviewing,
  onOpen,
}: {
  tasks: Task[];
  role: ActiveTaskRole;
  reviewing: boolean;
  onOpen: (taskId: string) => void;
}) {
  const managerTable = role === 'OPERATIONS_MANAGER';
  const managerReview = managerTable && reviewing;
  const technicianTable = role === 'TECHNICIAN';
  const clickableRow = role === 'SELLER' || managerTable || technicianTable;
  return (
    <div className={managerTable ? reviewStyles.sheet : undefined}>
      <WorkspaceTable
        label={
          managerReview
            ? 'Báo cáo chờ nghiệm thu'
            : managerTable
              ? 'Công việc đã phân công'
              : technicianTable
                ? 'Danh sách công việc kỹ thuật'
                : role === 'SELLER'
                  ? 'Danh sách công việc'
                  : 'Giám sát công việc'
        }
      >
        <table
          className={`admin-monitor-table ${managerTable ? reviewStyles.table : ''} ${technicianTable ? 'technician-task-table' : ''}`.trim()}
        >
          <thead>
            <tr>
              <th scope="col">Công việc / Kiosk</th>
              <th scope="col">{technicianTable ? 'Địa điểm & yêu cầu' : 'Người phụ trách'}</th>
              <th scope="col">Trạng thái</th>
              <th scope="col">{technicianTable ? 'Thời gian / Báo cáo' : 'Báo cáo gần nhất'}</th>
              <th scope="col">
                {role === 'SELLER' || technicianTable ? (
                  <span className="sr-only">Chi tiết</span>
                ) : managerReview ? (
                  'Thao tác'
                ) : (
                  'Chi tiết'
                )}
              </th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => {
              const latestTimestamp = task.createdAt || task.updatedAt;
              return (
                <tr
                  key={task.id}
                  className={
                    managerTable
                      ? reviewStyles.row
                      : role === 'SELLER'
                        ? 'seller-task-row'
                        : technicianTable
                          ? 'technician-task-row'
                          : undefined
                  }
                  tabIndex={clickableRow ? 0 : undefined}
                  onClick={
                    clickableRow
                      ? (event) => {
                          if (
                            (event.target as HTMLElement).closest(
                              'button, a, input, select, textarea',
                            )
                          )
                            return;
                          onOpen(task.id);
                        }
                      : undefined
                  }
                  onKeyDown={
                    clickableRow
                      ? (event) => {
                          if (event.target !== event.currentTarget) return;
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onOpen(task.id);
                          }
                        }
                      : undefined
                  }
                >
                  <td>
                    <strong>
                      {task.workType === 'FLOWER_QUALITY'
                        ? 'Xử lý chất lượng hoa'
                        : task.kind === 'INCIDENT'
                          ? 'Kiểm tra sự cố'
                          : task.kind === 'KIOSK_REMOVAL'
                            ? 'Tháo dỡ kiosk'
                            : 'Giao hoa'}
                    </strong>
                    <span className="table-secondary">{task.kioskName}</span>
                  </td>
                  {technicianTable ? (
                    <td>
                      <span className="technician-table-address" title={task.address || ''}>
                        {task.address || '—'}
                      </span>
                      {task.instructions && (
                        <span className="table-secondary table-truncate" title={task.instructions}>
                          {task.instructions}
                        </span>
                      )}
                    </td>
                  ) : (
                    <td data-label="Người phụ trách">{task.assigneeName || '—'}</td>
                  )}
                  <td data-label="Trạng thái">
                    <span className="table-badge" data-state={task.status}>
                      {TASK_STATUS_LABELS[task.status] || task.status}
                    </span>
                  </td>
                  {technicianTable ? (
                    <td>
                      {latestTimestamp ? (
                        <time
                          className="technician-table-time"
                          dateTime={latestTimestamp}
                          title={formatTaskDate(latestTimestamp)}
                        >
                          {formatTaskDate(latestTimestamp)}
                        </time>
                      ) : (
                        <span className="technician-table-time">—</span>
                      )}
                      <span className="table-secondary table-truncate" title={task.report || ''}>
                        {task.report || 'Chưa có báo cáo'}
                      </span>
                    </td>
                  ) : (
                    <td data-label="Báo cáo gần nhất">
                      <span className="table-truncate" title={task.report || ''}>
                        {task.report || '—'}
                      </span>
                    </td>
                  )}
                  <td>
                    <Button
                      type="button"
                      variant="outline"
                      className={
                        role === 'SELLER' || technicianTable ? 'seller-task-open' : undefined
                      }
                      aria-label={`${
                        managerReview
                          ? 'Nghiệm thu'
                          : technicianTable
                            ? task.status === 'ASSIGNED'
                              ? 'Bắt đầu xử lý'
                              : task.status === 'IN_PROGRESS'
                                ? 'Tiếp tục xử lý'
                                : 'Xem chi tiết'
                            : 'Xem'
                      } công việc ${task.id}`}
                      onClick={() => onOpen(task.id)}
                    >
                      {role === 'SELLER' || technicianTable ? (
                        <>
                          <ArrowRight size={18} aria-hidden="true" />
                          <span className="sr-only">Xem</span>
                        </>
                      ) : managerReview ? (
                        'Nghiệm thu'
                      ) : (
                        'Xem'
                      )}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </WorkspaceTable>
    </div>
  );
}
