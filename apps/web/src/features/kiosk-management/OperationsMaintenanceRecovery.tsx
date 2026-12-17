import './styles/operations-usability.css';
import KioskFilter from '@/shared/components/KioskFilter';
import { matchesKiosk } from '@/shared/lib/kiosk-filter';
import { matchesTaskSearch, readAllTaskPages } from '../task-management/task-list.utils';
import '@/features/account-management/styles/operations-detail-polish.css';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import '@/features/portal/styles/operations-registers.css';
import { liveListOptions } from '@/shared/lib/live-list';
import IconActionButton from '@/shared/components/IconActionButton';
import Select from '@/shared/components/Select';
import { useCallback, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import type { components } from '../../../../../packages/contracts/src/generated/api';
import { Modal } from '@/shared/components/Modal';
import { ApiError, queryClient, request } from '@/shared/lib/api';
import '../finance/styles/commerce-subscriptions.css';
import './styles/maintenance-recovery.css';

type RecoveryCandidate = components['schemas']['MaintenanceRecoveryCandidate'];

type RecoveryPage = components['schemas']['MaintenanceRecoveryPage'];
type RecoveryRow = components['schemas']['MaintenanceRecoveryRow'];
type RecoveryRequest = components['schemas']['RecoverMaintenanceRequest'];
type RecoveryResult = components['schemas']['MaintenanceRecoveryResult'];

const actions: Record<string, string> = {
  LOAD: 'Nạp hoa',
  REMOVE: 'Thu hồi hoa',
  REPLACE: 'Thay hoa',
};
const slotStatuses: Record<string, string> = {
  FAULT: 'Còn sự cố. Vào Sự cố & công việc để kiểm tra phân công sửa ô',
  STOCKED: 'Có hoa',
  PENDING_REMOVAL: 'Chờ thu hồi hoa',
  RENTED_EMPTY: 'Ô trống',
};
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function RecoveryForm({
  row,
  managerId,
  onClose,
  onRecovered,
}: {
  row: RecoveryRow;
  managerId: string;
  onClose: () => void;
  onRecovered: (result: RecoveryResult) => void;
}) {
  const [contents, setContents] = useState('');
  const [doorClosed, setDoorClosed] = useState(false);
  const [reason, setReason] = useState('');
  const candidate = useQuery({
    queryKey: [
      'operations-maintenance-recovery-detail',
      managerId,
      row.kioskId,
      row.slotId,
      row.sessionId,
    ],
    queryFn: () =>
      request<RecoveryCandidate>(
        `/operations/kiosks/${row.kioskId}/slots/${row.slotId}/maintenance-recovery`,
      ),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const matchesSession =
    candidate.isSuccess &&
    candidate.data.sessionId === row.sessionId &&
    candidate.data.bouquetId === row.bouquetId;

  const recovery = useMutation({
    mutationFn: (input: RecoveryRequest) =>
      request<RecoveryResult>(
        `/operations/kiosks/${row.kioskId}/slots/${row.slotId}/maintenance-recovery/${row.sessionId}`,
        input,
      ),
    onSuccess: onRecovered,
  });
  const uncertain =
    recovery.isError &&
    (!(recovery.error instanceof ApiError) ||
      recovery.error.status >= 500 ||
      recovery.error.status === 404 ||
      recovery.error.status === 409);
  const ready =
    matchesSession &&
    !candidate.isFetching &&
    doorClosed &&
    !!contents &&
    reason.trim().length >= 5 &&
    !recovery.isPending &&
    !uncertain;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    recovery.mutate({
      confirmedDoorClosed: doorClosed,
      observedContents: contents,
      expectedBouquetId: row.bouquetId ?? null,
      reason: reason.trim(),
    });
  }

  return (
    <Modal
      open
      title={`Kiểm tra ô ${row.slotCode}`}
      size="md"
      placement="right"
      className="maintenance-recovery-dialog"
      description={`${row.kioskName} · ${row.kioskCode}`}
      onClose={onClose}
      closeDisabled={recovery.isPending}
    >
      <form className="maintenance-recovery-form" onSubmit={submit}>
        {candidate.isPending ? (
          <p role="status">Đang kiểm tra phiên bảo trì hiện tại…</p>
        ) : candidate.isError ? (
          <div role="alert">
            <p>Chưa xác minh được phiên bảo trì: {candidate.error.message}</p>
            <IconActionButton
              type="button"
              variant="outline"
              onClick={() => void candidate.refetch()}
              action="reload"
              label="Tải lại thông tin phiên"
            />
          </div>
        ) : !matchesSession ? (
          <p role="alert">
            Phiên hoặc bó hoa đã thay đổi. Quay lại và làm mới danh sách trước khi tiếp tục.
          </p>
        ) : (
          <>
            <dl className="account-details">
              <div>
                <dt>Thao tác</dt>
                <dd>{actions[candidate.data.action] ?? candidate.data.action}</dd>
              </div>
              <div>
                <dt>Tình trạng phiên</dt>
                <dd>
                  {candidate.data.stage === 'NeedsInspection'
                    ? 'Cần kiểm tra tại tủ'
                    : candidate.data.stage}
                </dd>
              </div>
            </dl>
            <details className="recovery-identifiers">
              <summary>Phiên và lệnh mở cửa</summary>
              <dl>
                <div>
                  <dt>Mã phiên</dt>
                  <dd>{candidate.data.sessionId}</dd>
                </div>
                <div>
                  <dt>Mã lệnh mở cửa</dt>
                  <dd>{candidate.data.commandId ?? 'Chưa có mã lệnh được ghi nhận'}</dd>
                </div>
              </dl>
            </details>
            <p>Lệnh mở chưa xác nhận cửa đã mở. Kiểm tra cửa và hoa tại tủ trước khi lưu.</p>
          </>
        )}
        {matchesSession && !candidate.isError && (
          <fieldset
            disabled={!matchesSession || candidate.isFetching || recovery.isPending || uncertain}
          >
            <legend>Kết quả kiểm tra tại tủ</legend>
            <label className="maintenance-recovery-confirm">
              <input
                type="checkbox"
                checked={doorClosed}
                disabled={recovery.isPending}
                onChange={(event) => setDoorClosed(event.target.checked)}
                required
              />
              Đã kiểm tra tại tủ và xác nhận cửa ô đang đóng.
            </label>
            <label>
              Tình trạng thực tế trong ô
              <Select
                value={contents}
                onChange={(event) => setContents(event.target.value)}
                required
                disabled={recovery.isPending}
              >
                <option value="">Chọn tình trạng hoa</option>
                {row.bouquetId && (
                  <option value="ORIGINAL_BOUQUET">Bó hoa cũ vẫn còn trong ô</option>
                )}
                <option value="EMPTY">Ô đã trống</option>
              </Select>
            </label>
            <label>
              Ghi chú kiểm tra
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                required
                minLength={5}
                maxLength={500}
                disabled={recovery.isPending}
              />
            </label>
          </fieldset>
        )}
        {recovery.isError && (
          <div role="alert">
            <p className="error">
              {recovery.error instanceof ApiError
                ? `HTTP ${recovery.error.status}: ${recovery.error.message}`
                : 'Không nhận được phản hồi xác nhận từ máy chủ. Kiểm tra kết nối.'}
            </p>
            {uncertain && (
              <p>Đóng cửa sổ và làm mới danh sách để kiểm tra phiên trước khi thao tác tiếp.</p>
            )}
          </div>
        )}
        <div className="maintenance-recovery-actions">
          <Button type="button" variant="outline" onClick={onClose} disabled={recovery.isPending}>
            Quay lại
          </Button>
          {matchesSession && !candidate.isError && (
            <Button type="submit" disabled={!ready}>
              {recovery.isPending ? 'Đang cập nhật…' : 'Xác nhận kết thúc phiên'}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}

export default function OperationsMaintenanceRecovery({ managerId }: { managerId: string }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [kioskFilter, setKioskFilter] = useState('');
  const [selected, setSelected] = useState<RecoveryRow>();
  const [notice, setNotice] = useState('');
  const close = useCallback(() => setSelected(undefined), []);
  const queryKey = ['operations-maintenance-recoveries', managerId] as const;
  const recoveries = useQuery({
    ...liveListOptions(!selected),
    queryKey: [...queryKey, 'all'],
    queryFn: () =>
      readAllTaskPages(async (number) => {
        const result = await request<RecoveryPage>(
          `/operations/maintenance-recoveries?page=${number}`,
        );
        return { ...result, items: result.items.map((row) => ({ ...row, id: row.sessionId })) };
      }),
  });

  const matchingRows = (recoveries.data?.items ?? []).filter(
    (row) =>
      matchesKiosk(row.kioskId, kioskFilter) &&
      matchesTaskSearch([row.kioskName, row.kioskCode, row.slotCode, actions[row.action]], search),
  );
  const currentPage = Math.min(page, Math.max(1, Math.ceil(matchingRows.length / 25)));
  const visibleRows = matchingRows.slice((currentPage - 1) * 25, currentPage * 25);
  return (
    <section
      className="business-panel maintenance-recovery-panel"
      aria-labelledby="maintenance-recovery-title"
    >
      <div className="business-heading">
        <h2 id="maintenance-recovery-title" className="sr-only">
          Phiên cần xác minh
        </h2>
        {recoveries.isError && (
          <IconActionButton
            variant="outline"
            disabled={recoveries.isFetching}
            onClick={() => void recoveries.refetch()}
            action="reload"
            label="Làm mới"
          />
        )}
      </div>

      <div className="termination-list-tools">
        <div>
          <label htmlFor="recovery-search">Tìm phiên thao tác</label>
          <input
            id="recovery-search"
            type="search"
            value={search}
            placeholder="Kiosk, ô tủ, thao tác"
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <KioskFilter
          items={(recoveries.data?.items ?? []).map((row) => ({
            id: row.kioskId,
            name: row.kioskName,
            code: row.kioskCode,
          }))}
          value={kioskFilter}
          onChange={(value) => {
            setKioskFilter(value);
            setPage(1);
          }}
        />
      </div>
      {notice && <p role="status">{notice}</p>}
      {recoveries.isPending ? (
        <p role="status">Đang tải phiên bảo trì hết hạn…</p>
      ) : recoveries.isError ? (
        <p role="alert" className="error">
          {recoveries.error.message}
        </p>
      ) : visibleRows.length === 0 ? (
        <p>Không có phiên phù hợp.</p>
      ) : (
        <WorkspaceTable label="Phiên thao tác cần khôi phục">
          <table className="operations-recovery-table">
            <thead>
              <tr>
                <th scope="col">Kiosk</th>
                <th scope="col">Ô tủ</th>
                <th scope="col">Thao tác</th>
                <th scope="col">Hết hạn</th>
                <th scope="col">Xử lý</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.sessionId}>
                  <td data-label="Kiosk">
                    <strong>{row.kioskName}</strong>
                    <span className="table-secondary">{row.kioskCode}</span>
                  </td>
                  <td data-label="Ô tủ">{row.slotCode}</td>
                  <td data-label="Thao tác">{actions[row.action] ?? row.action}</td>
                  <td data-label="Hết hạn">
                    <time dateTime={row.expiresAt}>
                      {dateFormat.format(new Date(row.expiresAt))}
                    </time>
                  </td>
                  <td data-label="Xử lý">
                    <Button
                      variant="outline"
                      aria-label={`Kiểm tra ô ${row.slotCode} tại ${row.kioskCode}`}
                      onClick={() => {
                        setNotice('');
                        setSelected(row);
                      }}
                    >
                      Kiểm tra
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </WorkspaceTable>
      )}
      {(currentPage > 1 || matchingRows.length > 25) && (
        <nav className="business-pagination" aria-label="Trang phiên bảo trì">
          <Button
            variant="outline"
            disabled={currentPage <= 1 || recoveries.isFetching}
            onClick={() => setPage(currentPage - 1)}
          >
            Trước
          </Button>
          <span>Trang {currentPage}</span>
          <Button
            variant="outline"
            disabled={currentPage * 25 >= matchingRows.length || recoveries.isFetching}
            onClick={() => setPage(currentPage + 1)}
          >
            Sau
          </Button>
        </nav>
      )}
      {selected && (
        <RecoveryForm
          key={selected.sessionId}
          row={selected}
          managerId={managerId}
          onClose={close}
          onRecovered={(result) => {
            setNotice(
              `Đã kết thúc phiên ô ${selected.slotCode}. Trạng thái mới: ${slotStatuses[result.slotStatus] ?? result.slotStatus}.`,
            );
            close();
            void queryClient.invalidateQueries({ queryKey });
            void queryClient.invalidateQueries({ queryKey: ['staff-tasks'] });
            void queryClient.invalidateQueries({ queryKey: ['staff-detail'] });
            void queryClient.invalidateQueries({ queryKey: ['assignment-incidents'] });
            void queryClient.invalidateQueries({ queryKey: ['flower-presence', selected.kioskId] });
            void queryClient.invalidateQueries({
              queryKey: ['operations-maintenance-recovery-detail', managerId],
            });
          }}
        />
      )}
    </section>
  );
}
