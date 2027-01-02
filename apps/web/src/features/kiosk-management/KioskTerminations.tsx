'use client';
import {
  latestRentalFirst,
  sellerSubscriptionsQuery,
} from '@/features/finance/seller-subscriptions';
import { recentFirst } from '@/shared/lib/recent-first';
import KioskFilter from '@/shared/components/KioskFilter';
import { matchesKiosk } from '@/shared/lib/kiosk-filter';
import { matchesTaskSearch, readAllTaskPages } from '../task-management/task-list.utils';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { Modal } from '@/shared/components/Modal';
import '@/features/portal/styles/operations-registers.css';
import { liveListOptions } from '@/shared/lib/live-list';

import IconActionButton from '@/shared/components/IconActionButton';
import RefreshRegion from '@/shared/components/RefreshRegion';
import { createPortal } from 'react-dom';
import '../finance/styles/seller-rental.css';
import Select from '@/shared/components/Select';
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, MapPin } from '@florabot/ui';
import type { components } from '../../../../../packages/contracts/src/generated/api';
import EvidenceUpload from '@/shared/components/EvidenceUpload';
import { useLeases, ReturnWarning, blockers, LeaseNotices } from './LeaseNotices';
import { ApiError, queryClient, request, type Session } from '@/shared/lib/api';
import StaffEvidence from '../task-management/components/StaffEvidence';
import StaffTaskDetails from '../task-management/components/StaffTaskDetails';
import type { StaffDirectoryMember } from '../task-management/task-management.types';
import type { KioskLocationChangeResponse, SellerKioskItem } from './kiosk-management.types';
import '../finance/styles/commerce-subscriptions.css';
import {
  managerTerminationStatus,
  handoverRequirements,
  sellerTerminationStage,
  terminationNextStep,
} from './termination-progress';
import { requiresOutcomeCheck } from '@/shared/lib/mutation-outcome';
import './styles/operations-usability.css';

type Termination = components['schemas']['KioskTerminationResponse'] & {
  removalTaskStatus?: string | null;
  lifecycleStatus?: string;
};
type Page = Omit<components['schemas']['KioskTerminationPage'], 'items'> & {
  items: Termination[];
};
const statusLabel: Record<string, string> = {
  REQUESTED: 'Chờ xem xét',
  ACCEPTED: 'Đã chấp thuận, chờ tháo dỡ',
  AWAITING_MANAGER_CONFIRMATION: 'Chờ duyệt báo cáo',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã rút yêu cầu',
  COMPLETED: 'Đã tháo dỡ',
};
const lifecycleLabel: Record<string, string> = {
  TERMINATION_REQUESTED: 'Chờ quản lý xem xét',
  DISMANTLING_PENDING_ASSIGNMENT: 'Chờ phân công kỹ thuật viên tháo dỡ',
  DISMANTLING: 'Đang thực hiện tháo dỡ',
  AWAITING_MANAGER_CONFIRMATION: 'Kỹ thuật viên đã gửi báo cáo tháo dỡ, chờ quản lý duyệt',
  TERMINATION_COMPLETED: 'Đã tháo dỡ',
  NORMAL: 'Đang vận hành bình thường',
};
const removalTaskLabel: Record<string, string> = {
  ASSIGNED: 'Chờ kỹ thuật viên bắt đầu',
  IN_PROGRESS: 'Đang tháo dỡ tại điểm đặt',
  SUBMITTED: 'Kỹ thuật viên đã gửi báo cáo tháo dỡ',
  COMPLETED: 'Đã tháo dỡ',
  CANCELLED: 'Công việc tháo dỡ đã hủy',
};
const textError = (error: unknown) =>
  error instanceof Error ? error.message : 'Không xử lý được yêu cầu.';

export function terminationQuery(sellerId: string, kioskId: string) {
  return {
    queryKey: ['seller-termination', sellerId, kioskId],
    queryFn: async () => {
      try {
        return await request<Termination>(
          `/sellers/${sellerId}/kiosks/${kioskId}/termination-requests/current`,
        );
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  };
}

export function SellerTerminationCard({
  kiosk,
  sellerId,
  renderSubscription,
}: {
  kiosk: SellerKioskItem;
  sellerId: string;
  renderSubscription?: (status: ReactNode, action: ReactNode) => ReactNode;
}) {
  const [detailOpen, setDetailOpen] = useState(false);

  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [notice, setNotice] = useState('');
  const checks = useLeases(sellerId, detailOpen);
  const lease = checks.data?.find((x) => x.id === kiosk.id);
  // LeaseNotices loads the shared board. Only skip a detail lookup for a known idle kiosk.
  const needsCurrent =
    !renderSubscription ||
    detailOpen ||
    (!checks.isLoading && (checks.isError || lease?.terminating !== false));
  const key = ['seller-termination', sellerId, kiosk.id];
  const current = useQuery({
    enabled: needsCurrent,
    staleTime: 0,
    refetchInterval: renderSubscription ? 30_000 : false,
    ...terminationQuery(sellerId, kiosk.id),
  });
  const refreshReturn = async (item: Termination) => {
    queryClient.setQueryData(key, item);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['lease-checks', sellerId] }),
      queryClient.invalidateQueries({ queryKey: key }),
    ]);
  };
  const create = useMutation({
    mutationFn: () =>
      request<Termination>(
        `/sellers/${sellerId}/kiosks/${kiosk.id}/termination-requests`,
        { reason: reason.trim() },
        true,
        'POST',
      ),
    onSuccess: async (item) => {
      setReason('');

      setNotice('Đã gửi yêu cầu chấm dứt.');
      await refreshReturn(item);
    },
  });
  const withdraw = useMutation({
    mutationFn: (item: Termination) =>
      request<Termination>(
        `/sellers/${sellerId}/kiosks/${kiosk.id}/termination-requests/${item.id}/withdraw`,
        { version: item.version, reason: withdrawReason.trim() },
        true,
        'POST',
      ),
    onSuccess: async (item) => {
      setWithdrawReason('');
      setIsWithdrawOpen(false);
      setNotice('Đã rút yêu cầu chấm dứt thuê kiosk.');
      await refreshReturn(item);
    },
  });

  const stage = current.data ? sellerTerminationStage(current.data) : null;
  const isPendingReview = current.data?.status === 'REQUESTED';
  const active = needsCurrent && (isPendingReview || current.data?.status === 'ACCEPTED');
  const checking =
    checks.isLoading || (needsCurrent && (current.isPending || (current.isFetching && !active)));
  const failed = needsCurrent && current.isError;
  const canRequest =
    current.isSuccess && (!current.data || ['CANCELLED', 'REJECTED'].includes(current.data.status));
  const stageBadge = stage && (
    <span className="seller-termination-badge" data-status={stage.code}>
      {stage.label}
    </span>
  );

  return (
    <>
      {renderSubscription ? (
        renderSubscription(
          failed ? (
            <span className="seller-termination-badge">Chưa tải được trạng thái trả tủ</span>
          ) : active ? (
            stageBadge
          ) : null,
          <button
            type="button"
            className="button button-outline"
            disabled={checking}
            onClick={() => (failed ? void current.refetch() : setDetailOpen(true))}
          >
            {checking
              ? 'Đang kiểm tra…'
              : failed
                ? 'Thử lại'
                : active
                  ? 'Xem yêu cầu trả tủ'
                  : 'Trả tủ'}
          </button>,
        )
      ) : (
        <tr
          className="rental-data-row"
          tabIndex={0}
          onClick={() => setDetailOpen(true)}
          onKeyDown={(event) => {
            if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) {
              event.preventDefault();
              setDetailOpen(true);
            }
          }}
        >
          <td data-label="Kiosk">
            <strong>{kiosk.name || kiosk.code}</strong>
            <small>Mã: {kiosk.code}</small>
          </td>
          <td data-label="Địa chỉ">{kiosk.address || '—'}</td>
          <td data-label="Trạng thái">
            <span className="seller-termination-badge" data-status={stage?.code}>
              {current.isPending
                ? 'Đang tải…'
                : current.isError
                  ? 'Chưa tải được'
                  : (stage?.label ?? 'Đang thuê')}
            </span>
          </td>
          <td data-label="Thao tác">
            <button
              type="button"
              className="button button-outline"
              onClick={() => setDetailOpen(true)}
            >
              Xem
            </button>
          </td>
        </tr>
      )}
      {detailOpen &&
        createPortal(
          <Modal
            open
            title={`Trả tủ: ${kiosk.name || kiosk.code}`}
            size="lg"
            className="rental-detail-modal"
            closeDisabled={create.isPending || withdraw.isPending}
            onClose={() => setDetailOpen(false)}
          >
            <article className="seller-termination-card" aria-label={kiosk.name || kiosk.code}>
              <div className="seller-termination-main">
                <div className="seller-termination-info">
                  <h3 className="seller-termination-kiosk-name">{kiosk.name || kiosk.code}</h3>
                  <div className="seller-termination-badges">
                    <span className="subscription-kiosk-code">Mã: {kiosk.code}</span>
                    {stageBadge ??
                      (current.isSuccess && (
                        <span className="seller-termination-badge is-active">
                          Đang thuê vận hành
                        </span>
                      ))}
                  </div>
                  {kiosk.address && (
                    <p className="seller-termination-kiosk-address">
                      <MapPin size={15} aria-hidden="true" />
                      <span>{kiosk.address}</span>
                    </p>
                  )}
                </div>
              </div>

              {current.isPending ? (
                <p role="status">Đang tải hồ sơ…</p>
              ) : current.isError ? (
                <p role="alert">{textError(current.error)}</p>
              ) : current.data ? (
                <div className="seller-termination-content">
                  <div className="seller-termination-info-box">
                    <div className="seller-termination-info-row">
                      <span className="seller-termination-info-label">Lý do chấm dứt:</span>
                      <span className="seller-termination-info-val">{current.data.reason}</span>
                    </div>
                    {current.data.reviewReason && (
                      <div className="seller-termination-info-row">
                        <span className="seller-termination-info-label">
                          Phản hồi từ ban quản lý:
                        </span>
                        <span className="seller-termination-info-val">
                          {current.data.reviewReason}
                        </span>
                      </div>
                    )}
                    {!['CANCELLED', 'REJECTED'].includes(current.data.status) &&
                      (current.data.lifecycleStatus || current.data.removalTaskStatus) && (
                        <div className="seller-termination-info-row">
                          <span className="seller-termination-info-label">Tiến độ xử lý:</span>
                          <span className="seller-termination-info-val">
                            {lifecycleLabel[current.data.lifecycleStatus || ''] ||
                              removalTaskLabel[current.data.removalTaskStatus || ''] ||
                              statusLabel[current.data.status] ||
                              current.data.status}
                          </span>
                        </div>
                      )}
                  </div>

                  {isPendingReview && isWithdrawOpen && (
                    <form
                      className="seller-termination-form-panel"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (current.data && withdrawReason.trim().length >= 10) {
                          withdraw.mutate(current.data);
                        }
                      }}
                    >
                      <div className="seller-termination-form-header">
                        <label htmlFor={`termination-withdraw-${kiosk.id}`}>
                          Lý do rút yêu cầu{' '}
                          <span className="rental-required" aria-hidden="true">
                            *
                          </span>
                        </label>
                      </div>
                      <textarea
                        id={`termination-withdraw-${kiosk.id}`}
                        minLength={10}
                        maxLength={2000}
                        required
                        rows={3}
                        placeholder="Nhập lý do rút yêu cầu…"
                        value={withdrawReason}
                        onChange={(event) => setWithdrawReason(event.target.value)}
                      />
                      <div className="seller-termination-form-actions">
                        <Button
                          type="submit"
                          disabled={withdraw.isPending || withdrawReason.trim().length < 10}
                        >
                          {withdraw.isPending ? 'Đang xử lý…' : 'Xác nhận rút yêu cầu'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setIsWithdrawOpen(false);
                            setWithdrawReason('');
                          }}
                        >
                          Hủy bỏ
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              ) : null}

              {canRequest &&
                (checks.isPending ? (
                  <p>Đang kiểm tra tủ…</p>
                ) : checks.isError || !lease || blockers(lease).length > 0 ? (
                  <ReturnWarning
                    row={checks.isError ? undefined : lease}
                    busy={checks.isFetching || current.isFetching}
                    onClose={() => setDetailOpen(false)}
                    onRetry={() => void Promise.all([checks.refetch(), current.refetch()])}
                  />
                ) : (
                  <form
                    className="seller-termination-form-panel"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (reason.trim().length >= 10) {
                        create.mutate();
                      }
                    }}
                  >
                    <p className="lease-return-note">
                      Shop tiếp tục quản lý kiosk đến khi hoàn tất bàn giao. Hãy xử lý hết đơn hàng
                      và thu hồi hoa, phụ kiện trước khi trả tủ.
                    </p>
                    <label htmlFor={`termination-reason-${kiosk.id}`}>
                      Lý do chấm dứt thuê{' '}
                      <span className="rental-required" aria-hidden="true">
                        *
                      </span>
                    </label>
                    <textarea
                      id={`termination-reason-${kiosk.id}`}
                      minLength={10}
                      maxLength={2000}
                      required
                      rows={3}
                      placeholder="Nhập lý do trả tủ (ít nhất 10 ký tự)"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                    <div className="seller-termination-form-actions">
                      <Button
                        type="submit"
                        className="lease-return-submit"
                        disabled={create.isPending || reason.trim().length < 10}
                      >
                        {create.isPending ? 'Đang gửi…' : 'Gửi yêu cầu'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setDetailOpen(false);
                          setReason('');
                        }}
                      >
                        Hủy bỏ
                      </Button>
                    </div>
                  </form>
                ))}
              {notice && !isWithdrawOpen && (
                <p role="status" className="seller-termination-notice">
                  {notice}
                </p>
              )}
              {(create.isError || withdraw.isError) && (
                <p role="alert" className="error seller-termination-error">
                  {textError(create.error || withdraw.error)}
                </p>
              )}
              {isPendingReview && !isWithdrawOpen && (
                <div className="seller-termination-action seller-termination-footer">
                  <Button
                    type="button"
                    variant="outline"
                    className="seller-termination-withdraw-trigger-btn"
                    onClick={() => {
                      setNotice('');
                      setIsWithdrawOpen(true);
                    }}
                  >
                    Rút yêu cầu chấm dứt
                  </Button>
                </div>
              )}
            </article>
          </Modal>,
          document.body,
        )}
    </>
  );
}

export function SellerTerminations({ session }: { session: Session }) {
  const sellerId = session.sellerId;
  const rentals = useQuery(sellerSubscriptionsQuery(sellerId));
  const kiosks = useQuery({
    queryKey: ['seller-termination-kiosks', sellerId],
    enabled: Boolean(sellerId),
    queryFn: () => request<SellerKioskItem[]>('/me/kiosks'),
  });
  if (!sellerId) return <p role="alert">Tài khoản chưa liên kết với shop.</p>;
  return (
    <RefreshRegion className="seller-rental">
      <section className="business-panel seller-terminations-panel">
        <div className="seller-terminations-head">
          <div>
            <h2>Kiosk đang thuê</h2>
            {!!kiosks.data?.length && <p>Shop quản lý kiosk đến khi hoàn tất bàn giao.</p>}
          </div>
          <IconActionButton
            action="reload"
            label="Tải lại yêu cầu chấm dứt"
            disabled={kiosks.isFetching || rentals.isFetching}
            onClick={() =>
              Promise.all([
                kiosks.refetch(),
                rentals.refetch(),
                queryClient.refetchQueries({ queryKey: ['seller-termination', sellerId] }),
              ])
            }
          />
        </div>
        {kiosks.isPending ? (
          <p role="status">Đang tải kiosk…</p>
        ) : kiosks.isError ? (
          <p role="alert">{textError(kiosks.error)}</p>
        ) : kiosks.data?.length ? (
          <div className="business-table-scroll">
            <table className="business-table rental-data-table">
              <thead>
                <tr>
                  <th>Kiosk</th>
                  <th>Địa chỉ</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {latestRentalFirst(kiosks.data, rentals.data?.subscriptions).map((item) => (
                  <SellerTerminationCard key={item.id} kiosk={item} sellerId={sellerId} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rental-empty">
            <MapPin size={24} aria-hidden="true" />
            <h3>Không có kiosk để chấm dứt thuê</h3>
            <p>Shop hiện không quản lý kiosk nào.</p>
          </div>
        )}
      </section>
    </RefreshRegion>
  );
}

function ManagerTerminationCard({
  item,
  technicians,
  onReviewed,
  expanded,
  onToggle,
  inDialog = false,
}: {
  inDialog?: boolean;
  expanded: boolean;
  onToggle: () => void;
  item: Termination;
  technicians: StaffDirectoryMember[];
  onReviewed: () => void;
}) {
  const [reason, setReason] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [notes, setNotes] = useState('');
  const [evidenceReference, setEvidenceReference] = useState('');
  const handover = handoverRequirements(item.reason, notes, evidenceReference);
  const [notice, setNotice] = useState('');
  const [needsOutcomeCheck, setNeedsOutcomeCheck] = useState(false);
  const [checkingOutcome, setCheckingOutcome] = useState(false);
  const [outcomeCheckError, setOutcomeCheckError] = useState('');
  const markUncertainOutcome = (error: unknown) => {
    if (requiresOutcomeCheck(error)) {
      setNeedsOutcomeCheck(true);
      setNotice('');
    }
  };
  const managerRole = 'OPERATIONS_MANAGER' as const;
  const needsAssignment =
    item.status === 'ACCEPTED' &&
    (!item.correlatedTaskId || !item.removalTaskStatus || item.removalTaskStatus === 'CANCELLED');
  const canComplete = item.status === 'ACCEPTED' && item.removalTaskStatus === 'SUBMITTED';
  const review = useMutation({
    mutationFn: (action: 'ACCEPT' | 'REJECT') =>
      request<Termination>(
        `/operations/kiosk-termination-requests/${item.id}/review`,
        { action, reason: reason.trim() },
        true,
        'POST',
      ),
    onError: markUncertainOutcome,
    onSuccess: async () => {
      setNotice('Đã cập nhật kết quả xem xét.');
      onReviewed();
      await queryClient.invalidateQueries({ queryKey: ['operations-terminations'] });
    },
  });
  const assign = useMutation({
    mutationFn: () =>
      request<{ id: string }>(
        `/operations/kiosk-termination-requests/${item.id}/assign`,
        { assigneeId },
        true,
        'POST',
      ),
    onError: markUncertainOutcome,
    onSuccess: async () => {
      setNotice('Đã phân công kỹ thuật viên tháo dỡ kiosk.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['operations-terminations'] }),
        queryClient.invalidateQueries({ queryKey: ['staff-tasks'] }),
      ]);
    },
  });
  const complete = useMutation({
    mutationFn: () =>
      request<Termination>(
        `/operations/kiosk-termination-requests/${item.id}/complete`,
        {
          notes: handover.inventoryRequired ? notes.trim() : null,
          evidenceReference: handover.inventoryRequired ? evidenceReference : null,
        },
        true,
        'POST',
      ),
    onError: markUncertainOutcome,
    onSuccess: async () => {
      setNotice('Đã xác nhận tháo dỡ.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['operations-terminations'] }),
        queryClient.invalidateQueries({ queryKey: ['staff-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['operations-kiosk-applications'] }),
        queryClient.invalidateQueries({ queryKey: ['operations-kiosk-application-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['available-kiosks-inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['eligible-kiosks'] }),
      ]);
    },
  });
  async function checkLatestOutcome() {
    if (checkingOutcome) return;
    setCheckingOutcome(true);
    setOutcomeCheckError('');
    try {
      await queryClient.refetchQueries(
        { queryKey: ['operations-terminations'], type: 'active' },
        { throwOnError: true },
      );
      await queryClient.invalidateQueries({ queryKey: ['staff-tasks'] });
      review.reset();
      assign.reset();
      complete.reset();
      setNeedsOutcomeCheck(false);
      setNotice(
        'Đã tải trạng thái mới nhất. Kiểm tra tiến trình và điều kiện còn thiếu trước khi thao tác tiếp.',
      );
    } catch (error) {
      setOutcomeCheckError(textError(error));
    } finally {
      setCheckingOutcome(false);
    }
  }
  const step1State =
    item.status === 'REQUESTED'
      ? 'active'
      : item.status === 'ACCEPTED' || item.status === 'COMPLETED'
        ? 'done'
        : 'idle';
  const step2State =
    item.status === 'COMPLETED' || item.removalTaskStatus === 'SUBMITTED'
      ? 'done'
      : item.status === 'ACCEPTED'
        ? 'active'
        : 'idle';
  const step3State = item.status === 'COMPLETED' ? 'done' : canComplete ? 'active' : 'idle';
  const nextStep = terminationNextStep({
    status: item.status,
    removalTaskStatus: item.correlatedTaskId ? item.removalTaskStatus : null,
  });

  return (
    <article className="business-card termination-card">
      {!inDialog && (
        <>
          <div className="termination-card-head">
            <div>
              <div className="termination-card-title">
                {item.kioskCode && <span className="termination-code-pill">{item.kioskCode}</span>}
                <h3>
                  {item.kioskName || item.kioskCode} · {item.shopName}
                </h3>
              </div>
              <p className="termination-meta-time">
                Yêu cầu lúc{' '}
                {new Date(item.requestedAt).toLocaleString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                })}
              </p>
            </div>
            <span className="termination-status-pill" data-status={managerTerminationStatus(item)}>
              {statusLabel[managerTerminationStatus(item)] || item.status}
            </span>
          </div>

          <div className="termination-next-action">
            <div>
              <span className="termination-owner">{nextStep.owner}</span>
              <p>{nextStep.text}</p>
            </div>
            <Button
              type="button"
              variant={nextStep.attention && !expanded ? 'default' : 'outline'}
              aria-expanded={expanded}
              aria-controls={`termination-body-${item.id}`}
              aria-label={`${expanded ? 'Thu gọn' : 'Mở'} hồ sơ ${item.kioskCode || item.kioskName}`}
              onClick={onToggle}
            >
              {expanded ? 'Thu gọn' : nextStep.action}
            </Button>
          </div>
        </>
      )}
      <div id={`termination-body-${item.id}`} hidden={!expanded}>
        {item.status !== 'REJECTED' && item.status !== 'CANCELLED' && (
          <ol className="termination-stepper" aria-label="Tiến trình chấm dứt thuê">
            <li className="termination-step" data-state={step1State}>
              <strong>1 · Duyệt yêu cầu</strong>
              <span>{item.status === 'REQUESTED' ? 'Chờ xem xét' : 'Đã chấp thuận'}</span>
            </li>
            <li className="termination-step" data-state={step2State}>
              <strong>2 · Tháo dỡ</strong>
              <span>
                {item.status === 'COMPLETED'
                  ? 'Đã hoàn tất'
                  : needsAssignment
                    ? 'Chờ phân công kỹ thuật viên'
                    : item.removalTaskStatus
                      ? removalTaskLabel[item.removalTaskStatus] || item.removalTaskStatus
                      : 'Chờ thực hiện'}
              </span>
            </li>
            <li className="termination-step" data-state={step3State}>
              <strong>3 · Xác nhận tháo dỡ</strong>
              <span>
                {item.status === 'COMPLETED'
                  ? 'Đã tháo dỡ'
                  : canComplete
                    ? 'Chờ quản lý kiểm tra'
                    : 'Chờ báo cáo tháo dỡ'}
              </span>
            </li>
          </ol>
        )}

        <div className="termination-info-box">
          {inDialog && (
            <p>
              <strong>Kiosk:</strong> {item.kioskName || item.kioskCode}
            </p>
          )}
          {inDialog && (
            <p>
              <strong>Ngày yêu cầu:</strong>{' '}
              {new Date(item.requestedAt).toLocaleDateString('vi-VN', {
                timeZone: 'Asia/Ho_Chi_Minh',
              })}
            </p>
          )}
          <p>
            <strong>{handover.inventoryRequired ? 'Lý do thu hồi:' : 'Lý do của shop:'}</strong>{' '}
            {item.reason || 'Chưa có thông tin'}
          </p>
          {item.reviewReason && (
            <p>
              <strong>Kết quả xem xét:</strong> {item.reviewReason}
            </p>
          )}
          {(!inDialog || item.status !== 'REQUESTED') &&
            (item.lifecycleStatus || item.removalTaskStatus) && (
              <p>
                <strong>Trạng thái chi tiết:</strong>{' '}
                {lifecycleLabel[item.lifecycleStatus || ''] ||
                  statusLabel[managerTerminationStatus(item)] ||
                  item.status}
              </p>
            )}
        </div>

        {item.status === 'REQUESTED' && (
          <form
            className="business-form termination-action-panel"
            onSubmit={(event) => event.preventDefault()}
          >
            <h3>Xem xét yêu cầu chấm dứt</h3>
            <label htmlFor={`term-review-${item.id}`}>Lý do xem xét (10–2.000 ký tự)</label>
            <textarea
              id={`term-review-${item.id}`}
              minLength={10}
              maxLength={2000}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <div className="business-inline">
              <Button
                disabled={review.isPending || needsOutcomeCheck || reason.trim().length < 10}
                onClick={() => review.mutate('ACCEPT')}
              >
                Chấp thuận
              </Button>
              <Button
                variant="outline"
                disabled={review.isPending || needsOutcomeCheck || reason.trim().length < 10}
                onClick={() => review.mutate('REJECT')}
              >
                Từ chối
              </Button>
            </div>
          </form>
        )}
        {needsAssignment && (
          <form
            className="business-form termination-action-panel"
            onSubmit={(event) => {
              event.preventDefault();
              if (!needsOutcomeCheck && !assign.isPending && assigneeId) {
                assign.mutate();
              }
            }}
          >
            <h3>Phân công kỹ thuật viên tháo dỡ</h3>

            <label htmlFor={`term-assignee-${item.id}`}>Kỹ thuật viên phụ trách</label>
            <Select
              id={`term-assignee-${item.id}`}
              required
              value={assigneeId}
              onChange={(event) => setAssigneeId(event.target.value)}
              disabled={assign.isPending || needsOutcomeCheck}
            >
              <option value="">Chọn kỹ thuật viên</option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.name}
                </option>
              ))}
            </Select>
            <div>
              <Button type="submit" disabled={assign.isPending || needsOutcomeCheck || !assigneeId}>
                {assign.isPending ? 'Đang phân công…' : 'Phân công tháo dỡ'}
              </Button>
            </div>
          </form>
        )}
        {item.status === 'ACCEPTED' && !needsAssignment && !canComplete && (
          <div className="termination-waiting-box" role="status">
            <strong>Đang chờ kỹ thuật viên tháo dỡ & gửi báo cáo</strong>
          </div>
        )}
        {item.correlatedTaskId && (
          <div className="termination-task-box">
            <StaffEvidence
              key={`${item.correlatedTaskId}:${item.version}:${item.removalTaskStatus}`}
              taskId={item.correlatedTaskId}
              version={Number(item.version) || 1}
              apiBase="/operations/staff-tasks"
              role={managerRole}
              mode="manager"
              admin
              active={false}
            />
            <StaffTaskDetails
              key={`${item.correlatedTaskId}:${item.removalTaskStatus}`}
              taskId={item.correlatedTaskId}
              version={Number(item.version) || 1}
              apiBase="/operations/staff-tasks"
              role={managerRole}
              admin
            />
          </div>
        )}
        {canComplete && (
          <div className="business-form termination-action-panel">
            {handover.inventoryRequired && (
              <>
                <h3>Xác nhận hoàn tất tháo dỡ</h3>
                <p>
                  Thu hồi quá hạn. Đối chiếu báo cáo kỹ thuật với hàng thực tế tại tủ. Ghi rõ số
                  lượng hoa, phụ kiện đã thu hồi và đính kèm ảnh kiểm kê.
                </p>
                <label htmlFor={`term-notes-${item.id}`}>
                  Ghi chú kiểm kê (bắt buộc, tối thiểu 10 ký tự)
                </label>
                <textarea
                  id={`term-notes-${item.id}`}
                  value={notes}
                  required
                  aria-describedby={`term-check-${item.id}`}
                  disabled={complete.isPending || needsOutcomeCheck}
                  onChange={(event) => setNotes(event.target.value)}
                />
                <details className="termination-optional-evidence" open>
                  <summary>Ảnh kiểm kê của quản lý (bắt buộc)</summary>
                  <div style={{ marginTop: '0.6rem' }}>
                    <EvidenceUpload
                      id={`term-evidence-${item.id}`}
                      endpoint={`/api/operations/kiosk-termination-requests/${item.id}/evidence/upload`}
                      disabled={complete.isPending || needsOutcomeCheck}
                      onReference={setEvidenceReference}
                      autoUpload
                      showPreview
                    />
                  </div>
                </details>
                <p id={`term-check-${item.id}`} role="status">
                  {handover.remaining > 0 && `Ghi chú còn thiếu ${handover.remaining} ký tự. `}
                  {handover.missingPhoto && 'Cần tải lên thành công ảnh kiểm kê.'}
                  {handover.ready && 'Đã đủ ghi chú và ảnh kiểm kê.'}
                </p>
              </>
            )}
            <div>
              <Button
                disabled={complete.isPending || needsOutcomeCheck || !handover.ready}
                onClick={() => complete.mutate()}
              >
                {complete.isPending
                  ? 'Đang xác nhận…'
                  : handover.inventoryRequired
                    ? 'Xác nhận đã tháo dỡ'
                    : 'Xác nhận tháo dỡ'}
              </Button>
            </div>
          </div>
        )}
        {item.status === 'COMPLETED' && item.completionNotes && (
          <div className="business-form termination-action-panel">
            <p>Ghi chú tháo dỡ: {item.completionNotes}</p>
          </div>
        )}
        {needsOutcomeCheck && (
          <div className="termination-outcome-check" role="alert">
            <strong>Cần kiểm tra lại trạng thái trước khi gửi tiếp</strong>
            <p>
              Phản hồi trước chưa xác nhận được kết quả hoặc hồ sơ đã thay đổi. Không bấm gửi lại để
              tránh xử lý trùng.
            </p>
            <Button
              variant="outline"
              disabled={checkingOutcome}
              onClick={() => void checkLatestOutcome()}
            >
              {checkingOutcome ? 'Đang kiểm tra…' : 'Kiểm tra kết quả mới nhất'}
            </Button>
            {outcomeCheckError && <p>{outcomeCheckError}</p>}
          </div>
        )}
        {notice && <p role="status">{notice}</p>}
        {(review.isError || assign.isError || complete.isError) && (
          <p role="alert">{textError(review.error || assign.error || complete.error)}</p>
        )}
      </div>
    </article>
  );
}

function ManagerLocationRequestCard({ item }: { item: KioskLocationChangeResponse }) {
  const [note, setNote] = useState('');
  const [notice, setNotice] = useState('');
  const review = useMutation({
    mutationFn: (decision: 'APPROVED' | 'REJECTED') =>
      request<KioskLocationChangeResponse>(
        `/operations/kiosk-location-requests/${item.id}/review`,
        { decision, note: note.trim() || null },
        true,
        'POST',
      ),
    onSuccess: async () => {
      setNotice('Đã cập nhật kết quả duyệt đổi vị trí kiosk.');
      await queryClient.invalidateQueries({ queryKey: ['operations-location-requests'] });
    },
  });
  return (
    <article className="business-card">
      <h3>
        Kiosk {item.kioskId} · {item.status}
      </h3>
      <p>
        Địa chỉ mới: <strong>{item.address}</strong> ({item.latitude}, {item.longitude})
      </p>
      <p>Lý do: {item.reason}</p>
      {item.status === 'REQUESTED' && (
        <div className="business-form">
          <label htmlFor={`loc-review-note-${item.id}`}>
            Ghi chú xem xét (lý do từ chối ít nhất 5 ký tự)
          </label>
          <input
            id={`loc-review-note-${item.id}`}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="business-inline">
            <Button disabled={review.isPending} onClick={() => review.mutate('APPROVED')}>
              Duyệt vị trí mới
            </Button>
            <Button
              variant="outline"
              disabled={review.isPending || note.trim().length < 5}
              onClick={() => review.mutate('REJECTED')}
            >
              Từ chối
            </Button>
          </div>
        </div>
      )}
      {item.reviewNote && <p>Ghi chú duyệt: {item.reviewNote}</p>}
      {notice && <p role="status">{notice}</p>}
      {review.isError && <p role="alert">{textError(review.error)}</p>}
    </article>
  );
}

export function OperationsTerminations({ managerId }: { managerId?: string } = {}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [kioskFilter, setKioskFilter] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [locationOpen, setLocationOpen] = useState(false);
  const records = useQuery({
    ...liveListOptions(!expandedId),
    queryKey: ['operations-terminations', 'all', managerId],
    queryFn: () =>
      readAllTaskPages((number) =>
        request<Page>(`/operations/kiosk-termination-requests?page=${number}&limit=20`),
      ),
  });
  const matchingRecords = recentFirst(records.data?.items ?? [], (item) => item.requestedAt).filter(
    (item) =>
      (!status || managerTerminationStatus(item) === status) &&
      matchesKiosk(item.kioskId, kioskFilter) &&
      matchesTaskSearch([item.kioskCode, item.kioskName, item.shopName, item.id], search),
  );
  const currentPage = Math.min(page, Math.max(1, Math.ceil(matchingRecords.length / 20)));
  const visibleRecords = matchingRecords.slice((currentPage - 1) * 20, currentPage * 20);
  const hasAssignableTermination = Boolean(
    records.data?.items.some(
      (item) =>
        item.status === 'ACCEPTED' &&
        (!item.correlatedTaskId ||
          !item.removalTaskStatus ||
          item.removalTaskStatus === 'CANCELLED'),
    ),
  );
  const technicians = useQuery({
    queryKey: ['operations-termination-technicians', managerId],
    queryFn: () => request<StaffDirectoryMember[]>('/operations/staff'),
    enabled: hasAssignableTermination,
  });
  const locationRequests = useQuery({
    queryKey: ['operations-location-requests'],
    queryFn: () =>
      request<KioskLocationChangeResponse[]>(
        '/operations/kiosk-location-requests?status=REQUESTED',
      ),
    enabled: locationOpen,
  });
  return (
    <>
      <LeaseNotices manager scope="operations" />
      <section className="business-panel">
        <div className="business-heading">
          <div>
            <h2 className="sr-only">Hồ sơ chấm dứt thuê kiosk</h2>
          </div>
          {records.isError && (
            <IconActionButton
              variant="outline"
              onClick={() => void records.refetch()}
              action="reload"
              label="Làm mới"
            />
          )}
        </div>
        <div className="termination-list-tools">
          <div>
            <label htmlFor="termination-search">Tìm hồ sơ</label>
            <input
              id="termination-search"
              type="search"
              value={search}
              placeholder="Mã tủ, tên kiosk hoặc shop…"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <KioskFilter
            items={(records.data?.items ?? []).map((item) => ({
              id: item.kioskId,
              name: item.kioskName,
              code: item.kioskCode,
            }))}
            value={kioskFilter}
            onChange={(value) => {
              setKioskFilter(value);
              setPage(1);
            }}
          />
          <div>
            <label htmlFor="termination-filter">Trạng thái </label>
            <Select
              id="termination-filter"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
                setExpandedId(null);
                setSearch('');
              }}
            >
              <option value="">Tất cả</option>
              <option value="REQUESTED">Chờ xem xét</option>
              <option value="ACCEPTED">Chờ tháo dỡ</option>
              <option value="AWAITING_MANAGER_CONFIRMATION">
                {statusLabel.AWAITING_MANAGER_CONFIRMATION}
              </option>
              <option value="REJECTED">Đã từ chối</option>
              <option value="CANCELLED">Đã rút yêu cầu</option>
              <option value="COMPLETED">Đã tháo dỡ</option>
            </Select>
          </div>
        </div>
        {records.isPending ? (
          <p role="status">Đang tải hồ sơ…</p>
        ) : records.isError ? (
          <p role="alert">{textError(records.error)}</p>
        ) : visibleRecords.length ? (
          <WorkspaceTable label="Hồ sơ chấm dứt thuê kiosk">
            <table className="operations-termination-table">
              <thead>
                <tr>
                  <th scope="col">Kiosk / Shop</th>
                  <th scope="col">Ngày yêu cầu</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Tháo dỡ</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Kiosk / Shop">
                      <strong>{item.kioskName || item.kioskCode}</strong>
                      <span className="table-secondary">
                        {item.kioskCode} · {item.shopName}
                      </span>
                    </td>
                    <td data-label="Ngày yêu cầu">
                      <time dateTime={item.requestedAt}>
                        {new Date(item.requestedAt).toLocaleDateString('vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          timeZone: 'Asia/Ho_Chi_Minh',
                        })}
                      </time>
                    </td>
                    <td data-label="Trạng thái">
                      <span className="table-badge" data-state={managerTerminationStatus(item)}>
                        {statusLabel[managerTerminationStatus(item)] || item.status}
                      </span>
                    </td>
                    <td data-label="Tháo dỡ">
                      {item.removalTaskStatus
                        ? removalTaskLabel[item.removalTaskStatus] || item.removalTaskStatus
                        : '—'}
                    </td>
                    <td data-label="Thao tác">
                      <Button
                        variant="outline"
                        aria-label={`Mở hồ sơ ${item.kioskCode || item.kioskName}`}
                        onClick={() => setExpandedId(item.id)}
                      >
                        Xem
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </WorkspaceTable>
        ) : (
          <p>Không có hồ sơ phù hợp.</p>
        )}
        <Modal
          open={!!expandedId}
          onClose={() => setExpandedId(null)}
          title={
            records.data?.items.find((item) => item.id === expandedId)?.kioskCode ||
            'Hồ sơ chấm dứt thuê'
          }
          size="lg"
          description={
            records.data?.items.find((item) => item.id === expandedId)?.shopName ?? undefined
          }
          placement="right"
          className="termination-record-dialog"
          headerActions={records.data?.items
            .filter((item) => item.id === expandedId)
            .map((item) => (
              <span
                key={item.id}
                className="termination-status-pill"
                data-status={managerTerminationStatus(item)}
              >
                {statusLabel[managerTerminationStatus(item)] || item.status}
              </span>
            ))}
        >
          {records.data?.items
            .filter((item) => item.id === expandedId)
            .map((item) => (
              <ManagerTerminationCard
                key={item.id}
                item={item}
                expanded
                inDialog
                onToggle={() => setExpandedId(null)}
                technicians={technicians.data ?? []}
                onReviewed={() => {
                  setStatus('');
                  setPage(1);
                }}
              />
            ))}
        </Modal>
        {matchingRecords.length > 20 && (
          <div
            className="business-pagination termination-pagination"
            aria-label="Phân trang hồ sơ chấm dứt"
          >
            <Button
              variant="outline"
              disabled={currentPage <= 1 || records.isFetching}
              onClick={() => setPage(currentPage - 1)}
            >
              Trước
            </Button>
            <span>Trang {currentPage}</span>
            <Button
              variant="outline"
              disabled={currentPage * 20 >= matchingRecords.length || records.isFetching}
              onClick={() => setPage(currentPage + 1)}
            >
              Sau
            </Button>
          </div>
        )}
      </section>
      <div role="group" className="manager-kiosk-changes" aria-label="Yêu cầu thay đổi kiosk">
        <details
          className="business-card"
          open={locationOpen}
          onToggle={(e) => setLocationOpen(e.currentTarget.open)}
        >
          <summary>
            <strong>Đổi vị trí kiosk</strong>
          </summary>
          {locationOpen && (
            <div style={{ marginTop: '0.75rem' }}>
              {locationRequests.isPending ? (
                <p role="status">Đang tải yêu cầu đổi vị trí…</p>
              ) : locationRequests.isError ? (
                <p role="alert">{textError(locationRequests.error)}</p>
              ) : locationRequests.data?.length ? (
                <div className="business-card-list">
                  {locationRequests.data.map((item) => (
                    <ManagerLocationRequestCard key={item.id} item={item} />
                  ))}
                </div>
              ) : (
                <p>Không có yêu cầu đổi vị trí kiosk đang chờ duyệt.</p>
              )}
            </div>
          )}
        </details>
      </div>
    </>
  );
}
