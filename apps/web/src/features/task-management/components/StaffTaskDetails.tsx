import SellerPagination from '@/shared/components/SellerPagination';
import { newestFirst } from '../task-list.utils';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { request } from '@/shared/lib/api';
import { TASK_DETAIL_ACTIONS, TASK_DETAIL_STATES } from '../task-management.constants';
import type { StaffTaskDetailsProps, TaskDetail } from '../task-management.types';
import { formatTaskDate, formatTaskShortDate } from '../task-management.utils';
import TechnicianIoTHealth from './TechnicianIoTHealth';

export type { StaffTaskDetailsProps };

export function staffTaskDetailsQuery(
  taskId: string,
  apiBase: string,
  scopeKey: string,
  actorId: string | undefined,
  version: number,
  page = 1,
) {
  return {
    queryKey: ['staff-detail', taskId, actorId ?? 'none', scopeKey, version, page],
    queryFn: () => request<TaskDetail>(`${apiBase}/${taskId}?page=${page}`),
  };
}

/** Device facts on one grid; readings the kiosk never sent are left out instead of spelled out. */
function ManagerTaskFacts({ detail }: { detail: TaskDetail }) {
  const { incident, slotObservation: slot } = detail;
  const time = (value: string) => (
    <time dateTime={value} title={formatTaskDate(value)}>
      {formatTaskShortDate(value)}
    </time>
  );
  const opened = slot?.latestUnlock?.doorOpenedAt;
  const closed = slot?.latestUnlock?.doorClosedAt;
  return (
    <>
      {incident && (
        <section className="manager-task-incident" aria-label="Nội dung sự cố">
          <p>
            <strong data-incident-status={incident.status}>
              {TASK_DETAIL_STATES[incident.status] || incident.status}
            </strong>
            {time(incident.createdAt)}
          </p>
          <p>{incident.reason}</p>
          {incident.decision && <p>Kết quả: {incident.decision}</p>}
        </section>
      )}
      <dl className="manager-task-facts">
        <div>
          <dt>Tủ</dt>
          <dd>
            {TASK_DETAIL_STATES[detail.kioskStatus] || detail.kioskStatus}
            {detail.lastHeartbeatAt ? time(detail.lastHeartbeatAt) : <span>Chưa có tín hiệu</span>}
          </dd>
        </div>
        {detail.slotCode && (
          <div>
            <dt>Ô {detail.slotCode}</dt>
            <dd>{TASK_DETAIL_STATES[detail.slotStatus || ''] || detail.slotStatus}</dd>
          </div>
        )}
        {slot && (
          <div>
            <dt>Cảm biến hoa</dt>
            <dd>
              {slot.hasFlowers == null ? 'Chưa rõ' : slot.hasFlowers ? 'Có vật trong ô' : 'Ô trống'}
              {detail.slotObservedAt && time(detail.slotObservedAt)}
            </dd>
          </div>
        )}
        {slot && (
          <div>
            <dt>Cửa</dt>
            <dd>
              {closed ? 'Đã đóng' : opened ? 'Đã mở' : 'Chưa có dữ liệu'}
              {closed ? time(closed) : opened ? time(opened) : null}
            </dd>
          </div>
        )}
      </dl>
    </>
  );
}

export default function StaffTaskDetails({
  taskId,
  version,
  admin = false,
  apiBase: explicitApiBase,
  actorId,
  sellerId,
  role,
  initiallyExpanded = false,
}: StaffTaskDetailsProps & { initiallyExpanded?: boolean }) {
  const apiBase = explicitApiBase ?? (admin ? '/admin/staff-tasks' : '/staff/tasks');
  const scopeKey = sellerId ? `seller:${sellerId}` : apiBase;
  const [open, setOpen] = useState(initiallyExpanded);
  const [page, setPage] = useState(1);
  const [expandedPage, setExpandedPage] = useState<number | null>(null);
  const [view, setView] = useState<'history' | 'device'>('history');
  const technician = role === 'TECHNICIAN';
  const details = useQuery({
    ...staffTaskDetailsQuery(taskId, apiBase, scopeKey, actorId, version, page),
    enabled: open,
    refetchInterval: open ? 30_000 : false,
  });
  const tableHistory = role === 'ADMIN';
  const history = newestFirst(details.data?.history ?? []);
  const compact = technician && history.length > 3 && expandedPage !== page;
  const manager = role === 'OPERATIONS_MANAGER';
  const incident = details.data?.incident;
  const incidentSection = incident && (
    <section aria-label="Nội dung sự cố">
      <h3>
        {incident.kind === 'DISPENSE_FAILED' ? 'Nhận hoa không thành công' : 'Sự cố thiết bị'}
      </h3>
      <p className="task-incident-meta">
        <span data-incident-status={incident.status}>
          {TASK_DETAIL_STATES[incident.status] || incident.status}
        </span>{' '}
        · {formatTaskDate(incident.createdAt)}
      </p>
      <p>{incident.reason}</p>
      {incident.decision && <p>Kết quả xử lý: {incident.decision}</p>}
      {role !== 'ADMIN' && role !== 'TECHNICIAN' && role !== 'OPERATIONS_MANAGER' && (
        <p>Gửi báo cáo để chủ shop theo dõi.</p>
      )}
    </section>
  );
  return (
    <details
      className="staff-task-details"
      data-seller-details={role === 'SELLER' ? '' : undefined}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {role === 'SELLER' || role === 'SELLER_STAFF'
          ? 'Thông tin tủ và lịch sử'
          : technician
            ? 'Tiến độ và thiết bị'
            : 'Chi tiết tủ & lịch sử'}
      </summary>
      {open && technician && (
        <nav className="technician-detail-tabs" aria-label="Thông tin công việc">
          <button
            type="button"
            aria-pressed={view === 'history'}
            onClick={() => setView('history')}
          >
            Lịch sử
          </button>
          <button type="button" aria-pressed={view === 'device'} onClick={() => setView('device')}>
            Thiết bị & cảm biến
          </button>
        </nav>
      )}
      {open && technician && view === 'device' && (
        <TechnicianIoTHealth path={`/staff/tasks/${taskId}/iot-health`} actorId={actorId} />
      )}
      {details.isPending ? (
        <p role="status">Đang tải thông tin công việc…</p>
      ) : details.isError ? (
        <>
          <p role="alert">Chưa tải được thông tin công việc. Bạn có thể thử tải lại.</p>
          <Button onClick={() => void details.refetch()}>Thử tải lại chi tiết</Button>
        </>
      ) : (
        <>
          {manager && <ManagerTaskFacts detail={details.data} />}
          {!manager && (!technician || view === 'device') && (
            <>
              <dl className="account-details">
                <div>
                  <dt>Tình trạng tủ</dt>
                  <dd data-task-state={details.data.kioskStatus}>
                    {TASK_DETAIL_STATES[details.data.kioskStatus] || details.data.kioskStatus}
                  </dd>
                </div>
                <div>
                  <dt>Tín hiệu gần nhất</dt>
                  <dd>
                    {details.data.lastHeartbeatAt
                      ? formatTaskDate(details.data.lastHeartbeatAt)
                      : 'Chưa có tín hiệu được ghi nhận'}
                  </dd>
                </div>
                {details.data.slotCode && (
                  <div>
                    <dt>Ô liên quan</dt>
                    <dd>
                      {details.data.slotCode} ·{' '}
                      {TASK_DETAIL_STATES[details.data.slotStatus || ''] || details.data.slotStatus}
                    </dd>
                  </div>
                )}
              </dl>
              {details.data.slotObservation && (
                <section aria-label="Ghi nhận cửa và hoa của ô">
                  <h3>Ghi nhận cửa và hoa · {details.data.slotObservation.slotCode}</h3>
                  <p>
                    Thời điểm bản đo:{' '}
                    {details.data.slotObservedAt
                      ? formatTaskDate(details.data.slotObservedAt)
                      : 'Chưa có thời điểm ghi nhận'}
                  </p>
                  <dl className="account-details">
                    <div>
                      <dt>Cảm biến hoa</dt>
                      <dd>
                        {details.data.slotObservation.hasFlowers == null
                          ? 'Chưa xác định'
                          : details.data.slotObservation.hasFlowers
                            ? 'Phát hiện vật trong ô'
                            : 'Không phát hiện vật trong ô'}
                      </dd>
                    </div>
                    <div>
                      <dt>Cửa đã mở lúc</dt>
                      <dd>
                        {details.data.slotObservation.latestUnlock?.doorOpenedAt
                          ? formatTaskDate(details.data.slotObservation.latestUnlock.doorOpenedAt)
                          : 'Chưa có ghi nhận mở cửa'}
                      </dd>
                    </div>
                    <div>
                      <dt>Cửa đã đóng lúc</dt>
                      <dd>
                        {details.data.slotObservation.latestUnlock?.doorClosedAt
                          ? formatTaskDate(details.data.slotObservation.latestUnlock.doorClosedAt)
                          : 'Chưa có ghi nhận đóng cửa'}
                      </dd>
                    </div>
                  </dl>
                </section>
              )}
              {incidentSection}
            </>
          )}
          {(!technician || view === 'history') && (
            <>
              {!technician && <h3>{manager ? 'Lịch sử' : 'Lịch sử công việc'}</h3>}
              {details.data.history.length === 0 ? (
                <p>Chưa có lịch sử ở trang này.</p>
              ) : manager ? (
                <ol className="manager-task-timeline" aria-label="Lịch sử công việc">
                  {history.map((event) => (
                    <li key={event.id}>
                      <p>
                        <strong>
                          {event.toStatus && event.toStatus !== event.fromStatus
                            ? TASK_DETAIL_STATES[event.toStatus] || event.toStatus
                            : TASK_DETAIL_ACTIONS[event.action] || event.action}
                        </strong>
                        {event.actorName && <span>{event.actorName}</span>}
                      </p>
                      <time dateTime={event.createdAt} title={formatTaskDate(event.createdAt)}>
                        {formatTaskShortDate(event.createdAt)}
                      </time>
                      {event.report && <p className="task-history-report">{event.report}</p>}
                    </li>
                  ))}
                </ol>
              ) : tableHistory ? (
                <WorkspaceTable label="Lịch sử công việc">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Thời gian</th>
                        <th scope="col">Hoạt động</th>
                        <th scope="col">Người thực hiện</th>
                        <th scope="col">Nội dung</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((event) => (
                        <tr key={event.id}>
                          <td>
                            <time dateTime={event.createdAt}>
                              {formatTaskDate(event.createdAt)}
                            </time>
                          </td>
                          <td>
                            <strong>{TASK_DETAIL_ACTIONS[event.action] || event.action}</strong>
                            {event.toStatus && (
                              <span className="table-secondary">
                                {event.fromStatus
                                  ? `${TASK_DETAIL_STATES[event.fromStatus] || event.fromStatus} → `
                                  : ''}
                                {TASK_DETAIL_STATES[event.toStatus] || event.toStatus}
                              </span>
                            )}
                          </td>
                          <td>{event.actorName || '—'}</td>
                          <td>
                            {event.report ? (
                              event.report.length > 160 ? (
                                <details>
                                  <summary>Xem báo cáo</summary>
                                  <p>{event.report}</p>
                                </details>
                              ) : (
                                event.report
                              )
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </WorkspaceTable>
              ) : (
                <>
                  <ol className="staff-task-history">
                    {(compact ? history.slice(0, 3) : history).map((event) => {
                      const transitionText = event.toStatus
                        ? `${
                            event.fromStatus
                              ? `${TASK_DETAIL_STATES[event.fromStatus] || event.fromStatus} → `
                              : ''
                          }${TASK_DETAIL_STATES[event.toStatus] || event.toStatus}`
                        : null;
                      return (
                        <li key={event.id} data-task-state={event.toStatus || undefined}>
                          <div className="task-history-heading">
                            <p className="task-history-title">
                              <strong>
                                {role === 'SELLER_STAFF' && transitionText
                                  ? transitionText
                                  : TASK_DETAIL_ACTIONS[event.action] || event.action}
                              </strong>
                              {role !== 'SELLER_STAFF' && event.actorName ? (
                                <>
                                  {' · '}
                                  <span className="task-history-actor">{event.actorName}</span>
                                </>
                              ) : null}
                            </p>
                            <time dateTime={event.createdAt}>
                              {formatTaskDate(event.createdAt)}
                            </time>
                          </div>
                          {role === 'SELLER_STAFF' ? (
                            event.actorName ? (
                              <p className="task-history-actor">{event.actorName}</p>
                            ) : null
                          ) : (
                            event.toStatus && (
                              <p className="task-history-transition">
                                {event.fromStatus
                                  ? `${TASK_DETAIL_STATES[event.fromStatus] || event.fromStatus} → `
                                  : ''}
                                <strong data-task-state={event.toStatus}>
                                  {TASK_DETAIL_STATES[event.toStatus] || event.toStatus}
                                </strong>
                              </p>
                            )
                          )}
                          {event.report && <p className="task-history-report">{event.report}</p>}
                        </li>
                      );
                    })}
                  </ol>
                  {technician && history.length > 3 && (
                    <Button
                      type="button"
                      variant="outline"
                      aria-expanded={!compact}
                      onClick={() => setExpandedPage(compact ? page : null)}
                    >
                      {compact
                        ? 'Xem thêm ' + (history.length - 3) + ' hoạt động'
                        : 'Thu gọn lịch sử'}
                    </Button>
                  )}
                </>
              )}
              {(page > 1 || details.data.hasMore) && (
                <SellerPagination
                  page={page}
                  hasMore={details.data.hasMore}
                  busy={details.isFetching}
                  onPageChange={setPage}
                  ariaLabel="Phân trang lịch sử công việc"
                />
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
