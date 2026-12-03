import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Button, Search } from '@florabot/ui';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import IconActionButton from '@/shared/components/IconActionButton';
import RefreshRegion from '@/shared/components/RefreshRegion';
import SellerPagination from '@/shared/components/SellerPagination';
import Select from '@/shared/components/Select';
import { queryClient, request } from '@/shared/lib/api';
import type { Task, TaskPage } from '../task-management.types';
import { TASK_STATUS_LABELS } from '../task-management.constants';
import { matchesTaskSearch, newestFirst, readAllTaskPages } from '../task-list.utils';
import { TaskItem } from './TaskItem';
import '../styles/staff-workspace.css';
import styles from './staff-task-sheet.module.css';

const activeStatuses = ['IN_PROGRESS', 'ASSIGNED', 'SUBMITTED'];
const historyStatuses = ['COMPLETED', 'CANCELLED'];
const pageSize = 15;
const skeletonRows = [
  { title: '64%', kiosk: '42%', date: '72%', note: '86%' },
  { title: '56%', kiosk: '48%', date: '66%', note: '72%' },
  { title: '70%', kiosk: '38%', date: '76%', note: '60%' },
  { title: '58%', kiosk: '46%', date: '68%', note: '78%' },
  { title: '62%', kiosk: '40%', date: '70%', note: '66%' },
];

export default function StaffTaskBoard({
  apiBase,
  actorId,
  sellerId,
  readOnly,
  historyOnly = false,
}: {
  apiBase: string;
  actorId?: string;
  sellerId?: string | null;
  readOnly: boolean;
  historyOnly?: boolean;
}) {
  const [page, setPage] = useState(1);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [kioskFilter, setKioskFilter] = useState('');
  const statuses = historyOnly ? historyStatuses : activeStatuses;
  const scopeKey = sellerId ? `seller:${sellerId}` : apiBase;
  const queries = useQueries({
    queries: statuses.map((status) => ({
      queryKey: ['staff-tasks', 'SELLER_STAFF', actorId ?? 'none', scopeKey, 'sheet', status],
      queryFn: () =>
        readAllTaskPages(async (number) => {
          const result = await request<TaskPage>(`${apiBase}?page=${number}&status=${status}`);
          if (!Array.isArray(result?.items)) throw new Error('Invalid task page');
          return result;
        }),
    })),
  });
  const latest = new Map<string, Task>();
  for (const query of queries)
    for (const task of query.data?.items ?? []) {
      if (!latest.has(task.id) || task.version > latest.get(task.id)!.version)
        latest.set(task.id, task);
    }
  const tasks = newestFirst([...latest.values()], historyOnly).filter((task) =>
    statuses.includes(task.status),
  );
  const kiosks = new Map(
    tasks.filter((task) => task.kioskId).map((task) => [task.kioskId, task.kioskName]),
  );
  const filtered = tasks.filter(
    (task) =>
      (!statusFilter || task.status === statusFilter) &&
      (!kioskFilter || task.kioskId === kioskFilter) &&
      matchesTaskSearch(
        [
          task.kioskName,
          task.address,
          task.instructions,
          task.report,
          task.id,
          TASK_STATUS_LABELS[task.status],
        ],
        search,
      ),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const loading = queries.some((query) => query.isPending);
  const fetching = queries.some((query) => query.isFetching);
  const failed = queries.some((query) => query.isError);
  const hasFilters = Boolean(search.trim() || statusFilter || kioskFilter);
  const selectedTask = tasks.find((task) => task.id === openTaskId);
  async function refresh() {
    await Promise.all(queries.map((query) => query.refetch()));
    await Promise.all(
      [
        'staff-inventory-maintenance',
        'staff-stock',
        'staff-preorders',
        'staff-quality',
        'staff-detail',
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    );
  }
  return (
    <section
      id="staff-tasks"
      className={`staff-task-board ${styles.sheet}`}
      aria-labelledby="staff-tasks-title"
    >
      <RefreshRegion>
        <h2 id="staff-tasks-title" className="sr-only">
          Danh sách công việc
        </h2>
        <div className={styles.toolbar}>
          <div className={styles.search}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Tìm công việc trong danh sách"
              placeholder="Tìm kiosk, công việc hoặc ghi chú…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <label className={styles.filter}>
            <span className="sr-only">Kiosk</span>
            <Select
              aria-label="Kiosk"
              value={kioskFilter}
              onChange={(event) => {
                setKioskFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả kiosk</option>
              {[...kiosks]
                .sort((a, b) => a[1].localeCompare(b[1], 'vi', { numeric: true }))
                .map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
            </Select>
          </label>
          <IconActionButton
            action="reload"
            label="Tải lại công việc"
            variant="outline"
            disabled={fetching}
            onClick={() => void refresh()}
          />
        </div>
        <div className={styles.tabs} role="group" aria-label="Lọc theo tiến độ">
          {['', ...statuses].map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => {
                setStatusFilter(status);
                setPage(1);
              }}
            >
              {status ? TASK_STATUS_LABELS[status] : 'Tất cả'}
            </button>
          ))}
        </div>
        {loading ? (
          <div className={styles.loadingState} aria-busy="true">
            <span className="sr-only" role="status">
              Đang tải công việc…
            </span>
            <div className={styles.summary} aria-hidden="true">
              <span className={`${styles.skeletonBar} ${styles.skeletonSummary}`} />
            </div>
            <div className="workspace-table" aria-hidden="true">
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Công việc / Kiosk</th>
                    <th scope="col">{historyOnly ? 'Cập nhật gần nhất' : 'Ngày được giao'}</th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col">{historyOnly ? 'Báo cáo gần nhất' : 'Hướng dẫn từ shop'}</th>
                    <th scope="col" />
                  </tr>
                </thead>
                <tbody>
                  {skeletonRows.map((row, index) => (
                    <tr key={index} className={styles.skeletonRow}>
                      <td>
                        <span className={styles.skeletonBar} style={{ width: row.title }} />
                        <span
                          className={`${styles.skeletonBar} ${styles.skeletonSub}`}
                          style={{ width: row.kiosk }}
                        />
                      </td>
                      <td>
                        <span className={styles.skeletonBar} style={{ width: row.date }} />
                      </td>
                      <td>
                        <span className={`${styles.skeletonBar} ${styles.skeletonBadge}`} />
                      </td>
                      <td>
                        <span className={styles.skeletonBar} style={{ width: row.note }} />
                      </td>
                      <td>
                        <span className={`${styles.skeletonBar} ${styles.skeletonAction}`} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : failed ? (
          <div className={styles.feedback} role="alert">
            <p>Chưa tải đủ danh sách công việc. Vui lòng thử lại.</p>
            <Button variant="outline" disabled={fetching} onClick={() => void refresh()}>
              Thử lại
            </Button>
          </div>
        ) : (
          <>
            <div className={styles.summary}>
              <span>
                {filtered.length} công việc · {historyOnly ? 'Cập nhật' : 'Được giao'} mới nhất
                trước
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('');
                    setKioskFilter('');
                    setPage(1);
                  }}
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>
            <WorkspaceTable label={historyOnly ? 'Lịch sử công việc tại tủ' : 'Công việc tại tủ'}>
              <table className={styles.table}>
                <caption className="sr-only">
                  {historyOnly ? 'Lịch sử công việc' : 'Công việc tại tủ'}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Công việc / Kiosk</th>
                    <th scope="col">{historyOnly ? 'Cập nhật gần nhất' : 'Ngày được giao'}</th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col">{historyOnly ? 'Báo cáo gần nhất' : 'Hướng dẫn từ shop'}</th>
                    <th scope="col">
                      <span className="sr-only">Chi tiết</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length ? (
                    rows.map((task) => {
                      const date = historyOnly ? task.updatedAt || task.createdAt : task.createdAt;
                      return (
                        <tr key={task.id}>
                          <td>
                            <button
                              type="button"
                              className={styles.taskLink}
                              onClick={() => setOpenTaskId(task.id)}
                            >
                              {task.workType === 'FLOWER_QUALITY'
                                ? 'Xử lý chất lượng hoa'
                                : 'Thao tác hoa tại tủ'}
                            </button>
                            <span className="table-secondary">{task.kioskName}</span>
                          </td>
                          <td>
                            <time dateTime={date}>
                              {date
                                ? new Date(date).toLocaleString('vi-VN', {
                                    timeZone: 'Asia/Ho_Chi_Minh',
                                    dateStyle: 'short',
                                    timeStyle: 'short',
                                  })
                                : '—'}
                            </time>
                          </td>
                          <td>
                            <span className="table-badge" data-state={task.status}>
                              {TASK_STATUS_LABELS[task.status] || task.status}
                            </span>
                          </td>
                          <td>
                            <span
                              className="table-truncate"
                              title={(historyOnly ? task.report : task.instructions) || ''}
                            >
                              {(historyOnly ? task.report : task.instructions) || '—'}
                            </span>
                          </td>
                          <td>
                            <Button
                              variant="outline"
                              className="staff-task-open"
                              onClick={() => setOpenTaskId(task.id)}
                              aria-label={`Xem công việc tại ${task.kioskName}`}
                            >
                              Xem
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className={styles.empty}>
                        {hasFilters
                          ? 'Không tìm thấy công việc phù hợp.'
                          : historyOnly
                            ? 'Chưa có lịch sử công việc.'
                            : 'Chưa có công việc cần xử lý hoặc chờ duyệt.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </WorkspaceTable>
            {filtered.length > 0 && (
              <SellerPagination
                page={currentPage}
                totalPages={totalPages}
                busy={fetching}
                onPageChange={setPage}
                ariaLabel="Phân trang công việc"
              />
            )}
          </>
        )}
        {selectedTask && (
          <TaskItem
            key={`${selectedTask.id}-${selectedTask.version}`}
            task={selectedTask}
            mode="worker"
            actorRole="SELLER_STAFF"
            actorId={actorId}
            sellerId={sellerId}
            apiBase={apiBase}
            canReassign={false}
            readOnly={readOnly}
            staffOpen
            panelOnly
            onToggleStaff={() => setOpenTaskId(null)}
          />
        )}
      </RefreshRegion>
    </section>
  );
}
