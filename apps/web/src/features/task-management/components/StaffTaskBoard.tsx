import IconActionButton from '@/shared/components/IconActionButton';
import { useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Search } from '@florabot/ui';
import RefreshRegion from '@/shared/components/RefreshRegion';
import SellerPagination from '@/shared/components/SellerPagination';
import '../styles/staff-workspace.css';
import { queryClient, request } from '@/shared/lib/api';
import type { TaskPage } from '../task-management.types';
import { matchesTaskSearch, readAllTaskPages } from '../task-list.utils';
import { TaskItem } from './TaskItem';

const lanes = [
  { status: 'IN_PROGRESS', title: 'Đang thực hiện' },
  { status: 'ASSIGNED', title: 'Chờ bắt đầu' },
  { status: 'SUBMITTED', title: 'Chờ chủ shop duyệt' },
  { status: 'COMPLETED', title: 'Đã hoàn thành' },
  { status: 'CANCELLED', title: 'Đã hủy' },
] as const;

type Status = (typeof lanes)[number]['status'];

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
  const [pages, setPages] = useState<Partial<Record<Status, number>>>({});
  const [reload, setReload] = useState(0);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<Status | ''>('');
  const [kioskFilter, setKioskFilter] = useState('');
  const filtering = Boolean(search.trim()) || Boolean(kioskFilter);
  const scopeKey = sellerId ? `seller:${sellerId}` : apiBase;
  const visibleLanes = historyOnly ? lanes.slice(3) : lanes.slice(0, 3);
  const queries = useQueries({
    queries: visibleLanes.map(({ status }) => {
      const page = filtering ? 1 : (pages[status] ?? 1);
      return {
        queryKey: [
          'staff-tasks',
          'SELLER_STAFF',
          actorId ?? 'none',
          scopeKey,
          page,
          status,
          filtering,
        ],
        queryFn: async () => {
          const read = async (page: number) => {
            const result = await request<TaskPage>(`${apiBase}?page=${page}&status=${status}`);
            if (!Array.isArray(result?.items)) throw new Error('Invalid task page');
            return result;
          };
          return filtering ? readAllTaskPages(read) : read(page);
        },
      };
    }),
  });
  const kioskDirectory = useQuery({
    queryKey: ['staff-tasks', 'kiosk-directory', actorId, scopeKey],
    queryFn: () => readAllTaskPages((page) => request<TaskPage>(`${apiBase}?page=${page}`)),
  });
  const kiosks = new Map<string, string>();
  for (const task of [
    ...(kioskDirectory.data?.items ?? []),
    ...queries.flatMap(({ data }) => data?.items ?? []),
  ]) {
    if (task.kioskId && task.kioskName) kiosks.set(task.kioskId, task.kioskName);
  }
  const latestVersions = new Map<string, number>();
  queries.forEach(({ data }) =>
    data?.items.forEach(({ id, version }) =>
      latestVersions.set(id, Math.max(version, latestVersions.get(id) ?? version)),
    ),
  );
  const groups = visibleLanes.map((lane, index) => {
    const query = queries[index];
    return {
      ...lane,
      query,
      page: filtering ? 1 : (pages[lane.status] ?? 1),
      tasks:
        query.data?.items.filter(
          (task) =>
            task.status === lane.status &&
            (!kioskFilter || task.kioskId === kioskFilter) &&
            task.version === latestVersions.get(task.id) &&
            matchesTaskSearch([task.kioskName, task.address, task.instructions], search),
        ) ?? [],
    };
  });
  const activeGroups = statusFilter
    ? groups.filter((group) => group.status === statusFilter)
    : groups;
  const loading = queries.some((query) => query.isPending);
  const fetching = queries.some((query) => query.isFetching);
  const failed = queries.some((query) => query.isError);
  const hasContent = ({ tasks, page, query }: (typeof groups)[number]) =>
    tasks.length > 0 || page > 1 || query.data?.hasMore === true;

  function renderGroup(group: (typeof groups)[number]) {
    if (!hasContent(group)) return null;
    const { status, title, query, page, tasks } = group;
    const renderTask = (task: (typeof tasks)[number]) => (
      <TaskItem
        key={`${task.id}-${task.version}-${reload}`}
        task={task}
        mode="worker"
        actorRole="SELLER_STAFF"
        actorId={actorId}
        sellerId={sellerId}
        apiBase={apiBase}
        canReassign={false}
        readOnly={readOnly}
        staffOpen={openTaskId === task.id}
        onToggleStaff={() => setOpenTaskId((current) => (current === task.id ? null : task.id))}
      />
    );
    return (
      <section key={status} className="staff-task-group" aria-labelledby={`staff-group-${status}`}>
        <h3 id={`staff-group-${status}`}>{title}</h3>
        {tasks.map(renderTask)}
        {!tasks.length && <p>Trang này không có công việc phù hợp.</p>}
        {(page > 1 || query.data?.hasMore) && (
          <SellerPagination
            ariaLabel={`Phân trang: ${title}`}
            page={page}
            hasMore={query.data?.hasMore}
            busy={query.isFetching}
            onPageChange={(next) => setPages((current) => ({ ...current, [status]: next }))}
          />
        )}
      </section>
    );
  }

  return (
    <section id="staff-tasks" className="staff-task-board" aria-labelledby="staff-tasks-title">
      <RefreshRegion>
        <h2 id="staff-tasks-title" className="sr-only">
          Danh sách công việc
        </h2>
        <div className="staff-task-toolbar">
          <div className="staff-work-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Tìm công việc trong danh sách"
              placeholder="Tìm kiosk, địa chỉ hoặc ghi chú…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPages({});
              }}
            />
          </div>
          <IconActionButton
            variant="outline"
            disabled={fetching}
            onClick={async () => {
              const results = await Promise.all(queries.map((query) => query.refetch()));
              if (results.every((result) => !result.isError)) setReload((value) => value + 1);
              await Promise.all(
                [
                  'staff-inventory-maintenance',
                  'staff-stock',
                  'staff-preorders',
                  'staff-quality',
                ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
              );
            }}
            action="reload"
            label="Tải lại công việc"
          />
        </div>
        <div className="staff-board-filters">
          <label className="staff-kiosk-filter">
            Kiosk
            <select
              value={kioskFilter}
              onChange={(event) => {
                setKioskFilter(event.target.value);
                setPages({});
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
            </select>
          </label>
          {kioskDirectory.isError && (
            <button type="button" onClick={() => void kioskDirectory.refetch()}>
              Tải lại danh sách kiosk
            </button>
          )}
          <div role="group" aria-label="Lọc theo tiến độ">
            <button type="button" aria-pressed={!statusFilter} onClick={() => setStatusFilter('')}>
              Mọi trạng thái
            </button>
            {visibleLanes.map(({ status, title }) => (
              <button
                key={status}
                type="button"
                aria-pressed={statusFilter === status}
                onClick={() => setStatusFilter(status)}
              >
                {title}
              </button>
            ))}
          </div>
        </div>
        {loading && <p role="status">Đang tải công việc…</p>}
        {failed && (
          <p role="alert">Chưa tải được một số công việc. Bấm “Tải lại công việc” để thử lại.</p>
        )}
        {!loading && !failed && !activeGroups.some(hasContent) && (
          <p className="staff-board-empty">
            {filtering || statusFilter
              ? 'Không tìm thấy công việc phù hợp.'
              : historyOnly
                ? 'Chưa có lịch sử công việc.'
                : 'Chưa có công việc cần xử lý hoặc chờ duyệt.'}
          </p>
        )}
        {activeGroups.map(renderGroup)}
      </RefreshRegion>
    </section>
  );
}
