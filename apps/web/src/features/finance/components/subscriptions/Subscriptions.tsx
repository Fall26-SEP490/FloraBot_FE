'use client';
import {
  latestRentalFirst,
  sellerSubscriptionsQuery,
} from '@/features/finance/seller-subscriptions';
import { useKioskApplication } from '../../../kiosk-onboarding/hooks/useKioskApplication';
import { ApplicationSummaryDetails } from '../../../kiosk-onboarding/components/ApplicationSummaryDetails';
import IconActionButton from '@/shared/components/IconActionButton';
import RefreshRegion from '@/shared/components/RefreshRegion';
import { Modal, ConfirmDialog } from '@/shared/components/Modal';
import { createPortal } from 'react-dom';
import '../../styles/seller-rental.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, CheckCircle2, MapPin } from '@florabot/ui';
import { ApiError, request, queryClient, type Session } from '@/shared/lib/api';
import PayosCheckout from '@/shared/components/PayosCheckout';
import { validatePayosCheckoutUrl } from '@/shared/lib/payos-checkout';
import type { components } from '../../../../../../../packages/contracts/src/generated/api';

import type { SellerKioskItem } from '../../../kiosk-management/kiosk-management.types';

import { LeaseReview } from '../../../kiosk-onboarding/components/LeaseReview';
import { rentalBoardQuery, type Unit } from '../../../kiosk-rentals/rental-board.api';
import { rentalMoney } from '../../../kiosk-pricing/kiosk-pricing';
import { rememberPaymentReturn } from '../../../orders/payment-return';
import { SellerTerminationCard } from '../../../kiosk-management/KioskTerminations';
import '../../styles/commerce-subscriptions.css';

type SubscriptionResponse = components['schemas']['SubscriptionResponse'];

type KioskRenewalResponse = components['schemas']['KioskRenewalResponse'];
type RenewalPaymentLinkResponse = components['schemas']['PaymentLinkResponse'];

const kioskStatusLabel: Record<string, string> = {
  ONLINE: 'Đang hoạt động',
  OFFLINE: 'Ngoại tuyến',
  MAINTENANCE: 'Đang bảo trì',
};

const subscriptionStatusLabel: Record<string, string> = {
  ACTIVE: 'Đang hiệu lực',
  PENDING_PAYMENT: 'Chờ thanh toán',
  EXPIRED: 'Hết hạn',
  PAST_DUE: 'Quá hạn',
  CANCELLED: 'Đã hủy',
  TERMINATED: 'Đã hủy',
};

function KioskRenewalCard({
  kiosk,
  unit,
  sellerId,
  userId,
  subscriptions = [],
  subscriptionsReady,
  returnedRenewalId,
  onRefresh,
}: {
  kiosk: SellerKioskItem;
  unit?: Unit;
  sellerId: string;
  userId: string;
  subscriptions?: SubscriptionResponse[];
  subscriptionsReady: boolean;
  returnedRenewalId: string | null;
  onRefresh: () => Promise<SubscriptionResponse[]>;
}) {
  const nextFee = unit?.nextFee;
  const slotCount = kiosk.slotCount ?? unit?.slots;
  const [payment, setPayment] = useState<{
    subscriptionId: string;
    data: RenewalPaymentLinkResponse;
  } | null>(null);
  const [paymentOutcome, setPaymentOutcome] = useState<'confirmed' | 'cancelled' | null>(null);
  const [openPaymentId, setOpenPaymentId] = useState<string | null>(null);
  const [issuedRenewalIds, setIssuedRenewalIds] = useState<string[]>([]);
  const renewal = subscriptions.find(
    (s) => s.kioskId === kiosk.id && s.status === 'PENDING_PAYMENT',
  );
  const [error, setError] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelNotice, setCancelNotice] = useState('');
  const cancelRenewal = useMutation({
    mutationFn: (id: string) =>
      request(`/sellers/${sellerId}/subscriptions/${id}/cancel`, undefined, false, 'POST'),
    onSuccess: async () => {
      setCancelOpen(false);
      setOpenPaymentId(null);
      setPayment(null);
      setCancelNotice('Đã hủy kỳ gia hạn. Kỳ thuê hiện tại giữ nguyên.');
      await onRefresh();
    },
    onError: async (cause: unknown) => {
      setCancelOpen(false);
      setError(
        cause instanceof Error
          ? cause.message
          : 'Chưa xác nhận được việc hủy. Tải lại kỳ thuê để kiểm tra.',
      );
      await onRefresh().catch(() => undefined);
    },
  });

  const currentSub = subscriptions.find(
    (s) => s.kioskId === kiosk.id && (s.status === 'ACTIVE' || s.status === 'PAST_DUE'),
  );
  const activeReturn = subscriptions.find(
    (s) => s.kioskId === kiosk.id && s.id === returnedRenewalId,
  );
  const card = useRef<HTMLElement>(null);
  const showingPayment = Boolean(renewal && openPaymentId === renewal.id);
  const paymentWasOpen = useRef(false);
  const returned = Boolean(activeReturn);
  const [detailOpen, setDetailOpen] = useState(false);
  const [returnDismissed, setReturnDismissed] = useState(false);
  useEffect(() => {
    if (returned) card.current?.focus();
  }, [returned]);
  useEffect(() => {
    if (paymentWasOpen.current && !showingPayment) card.current?.focus({ preventScroll: true });
    paymentWasOpen.current = showingPayment;
  }, [showingPayment]);

  const createRenewal = useMutation({
    mutationFn: () =>
      request<KioskRenewalResponse>(`/me/kiosks/${kiosk.id}/renewals`, undefined, true, 'POST'),
    onSuccess: async () => {
      setError('');
      await onRefresh();
    },
    onError: async (err: unknown) => {
      await onRefresh();
      setError(
        err instanceof ApiError ? err.message : 'Chưa tạo được yêu cầu gia hạn cho kiosk này.',
      );
    },
  });

  const createPaymentLink = useMutation({
    mutationFn: (subscriptionId: string) =>
      request<RenewalPaymentLinkResponse>(
        `/sellers/${sellerId}/subscriptions/${subscriptionId}/payment-link`,
        undefined,
        true,
        'POST',
      ),
    onSuccess: (data, subscriptionId) => {
      const validation = validatePayosCheckoutUrl(data.checkoutUrl || '');
      if (!validation.valid || !validation.url) {
        setError(
          validation.error || 'Chưa nhận được liên kết thanh toán hợp lệ. Vui lòng thử lại.',
        );
        return;
      }
      setError('');
      setPaymentOutcome(null);
      setIssuedRenewalIds((current) =>
        current.includes(subscriptionId) ? current : [...current, subscriptionId],
      );
      rememberPaymentReturn(userId, data.orderCode, {
        kind: 'renewal',
        resourceId: subscriptionId,
        kioskId: kiosk.id,
      });
      setPayment({ subscriptionId, data: { ...data, checkoutUrl: validation.url } });
    },
    onError: (err: unknown) => {
      setError(
        err instanceof ApiError ? err.message : 'Chưa tạo được liên kết thanh toán gia hạn.',
      );
    },
  });

  const renderSubscription = (returnStatus?: ReactNode, returnAction?: ReactNode) => (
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
      <td data-label="Số ô">{slotCount ?? '—'}</td>
      <td data-label="Ngày hết hạn">
        {currentSub
          ? `${new Date(currentSub.periodTo).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`
          : '—'}
      </td>
      <td data-label="Phí kỳ thuê">{currentSub ? rentalMoney(currentSub.price) : '—'}</td>
      <td data-label="Trạng thái">
        <div className="subscription-row-status">
          <span
            className="subscription-status"
            data-status={renewal ? 'PENDING_PAYMENT' : currentSub?.status}
          >
            {renewal
              ? 'Chờ thanh toán'
              : currentSub
                ? subscriptionStatusLabel[currentSub.status] || currentSub.status
                : 'Chưa có kỳ thuê'}
          </span>
          {returnStatus}
        </div>
      </td>
      <td data-label="Thao tác" onClick={(event) => event.stopPropagation()}>
        <div className="subscription-row-actions">
          <button
            type="button"
            className="button button-outline"
            onClick={() => setDetailOpen(true)}
          >
            {renewal ? 'Thanh toán' : 'Gia hạn'}
          </button>
          {returnAction}
        </div>
      </td>
    </tr>
  );

  return (
    <>
      {currentSub ? (
        <SellerTerminationCard
          kiosk={kiosk}
          sellerId={sellerId}
          renderSubscription={renderSubscription}
        />
      ) : (
        renderSubscription()
      )}
      {(detailOpen || (returned && !returnDismissed)) &&
        createPortal(
          <Modal
            open
            title={`Kỳ thuê: ${kiosk.name || kiosk.code}`}
            size="lg"
            className="rental-detail-modal"
            closeDisabled={cancelRenewal.isPending}
            onClose={() => {
              setDetailOpen(false);
              setReturnDismissed(true);
            }}
          >
            <article
              id={`renewal-${kiosk.id}`}
              ref={card}
              tabIndex={-1}
              className="subscription-kiosk-card"
              aria-label={kiosk.name || kiosk.code}
            >
              <div className="subscription-kiosk-main">
                <h3>{kiosk.name || kiosk.code}</h3>
                <div className="subscription-kiosk-badges">
                  <span className="subscription-kiosk-code">Mã: {kiosk.code}</span>
                  <span className="subscription-kiosk-status" data-status={kiosk.status}>
                    {kioskStatusLabel[kiosk.status] || kiosk.status}
                  </span>
                  {slotCount != null && (
                    <span className="subscription-kiosk-slots">{slotCount} ô tủ</span>
                  )}
                </div>
                {activeReturn && (
                  <p role="status">
                    {activeReturn.status === 'ACTIVE' && (
                      <CheckCircle2 className="payos-confirmed-icon" size={16} aria-hidden="true" />
                    )}
                    {activeReturn.status === 'ACTIVE'
                      ? 'Đã thanh toán. Kỳ gia hạn của kiosk đã được cập nhật.'
                      : activeReturn.status === 'PENDING_PAYMENT'
                        ? 'Đang chờ xác nhận thanh toán gia hạn. Nếu đã chuyển khoản, đừng thanh toán lại.'
                        : 'Kỳ thuê này đã kết thúc hoặc không còn chờ thanh toán.'}
                  </p>
                )}
                {kiosk.address && (
                  <p className="subscription-kiosk-address">
                    <MapPin size={14} aria-hidden="true" />
                    <span>{kiosk.address}</span>
                  </p>
                )}
                {currentSub && (
                  <p
                    className="subscription-kiosk-contract-info"
                    style={{
                      marginTop: '0.35rem',
                      fontSize: '0.84rem',
                      color: currentSub.status === 'PAST_DUE' ? '#a81c1c' : '#2d5a3f',
                    }}
                  >
                    {currentSub.status === 'PAST_DUE'
                      ? 'Kỳ thuê đã hết hạn: '
                      : 'Hạn kỳ hiện tại: '}
                    <strong>
                      {new Date(currentSub.periodFrom).toLocaleDateString('vi-VN', {
                        timeZone: 'Asia/Ho_Chi_Minh',
                      })}{' '}
                      –{' '}
                      {new Date(currentSub.periodTo).toLocaleDateString('vi-VN', {
                        timeZone: 'Asia/Ho_Chi_Minh',
                      })}
                    </strong>{' '}
                    ({rentalMoney(currentSub.price)})
                  </p>
                )}
              </div>

              <div className="subscription-kiosk-action">
                {!subscriptionsReady && (
                  <IconActionButton
                    action="reload"
                    label="Tải lại kỳ thuê trong chi tiết"
                    onClick={onRefresh}
                  />
                )}
                {!renewal && nextFee && (
                  <p>
                    Kỳ tiếp theo · {rentalMoney(nextFee)} / 12 tháng. Kiểm tra lại giá trước khi
                    thanh toán.
                  </p>
                )}
                {!renewal ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!subscriptionsReady || createRenewal.isPending}
                    onClick={() => createRenewal.mutate()}
                  >
                    {createRenewal.isPending ? 'Đang tạo kỳ gia hạn…' : 'Gia hạn thêm 12 tháng'}
                  </Button>
                ) : (
                  <div className="subscription-renewal-box">
                    <strong>Đang chờ thanh toán gia hạn</strong>
                    <div className="subscription-renewal-meta">
                      <span>
                        Kỳ mới:{' '}
                        <strong>
                          {new Date(renewal.periodFrom).toLocaleDateString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                          })}{' '}
                          –{' '}
                          {new Date(renewal.periodTo).toLocaleDateString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                          })}
                        </strong>
                      </span>
                      <strong className="subscription-renewal-amount">
                        {rentalMoney(renewal.price)}
                      </strong>
                    </div>
                    <div className="subscription-renewal-buttons">
                      <Button
                        type="button"
                        variant="outline"
                        className="rental-cancel-renewal"
                        disabled={
                          cancelRenewal.isPending ||
                          createPaymentLink.isPending ||
                          !subscriptionsReady
                        }
                        onClick={() => setCancelOpen(true)}
                      >
                        Hủy gia hạn
                      </Button>
                      <Button
                        type="button"
                        disabled={createPaymentLink.isPending || cancelRenewal.isPending}
                        onClick={() => {
                          setOpenPaymentId(renewal.id);
                          setPayment(null);
                          setError('');
                          createPaymentLink.mutate(renewal.id);
                        }}
                      >
                        {createPaymentLink.isPending ? 'Đang tải mã QR…' : 'Tiếp tục thanh toán'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {cancelNotice && <p role="status">{cancelNotice}</p>}
              {renewal && showingPayment && (
                <PayosCheckout
                  checkoutUrl={payment?.data.checkoutUrl}
                  qrCode={payment?.data.qrCode}
                  amount={payment?.data.amount ?? renewal.price}
                  title="Thanh toán gia hạn kiosk"
                  description={kiosk.name || kiosk.code}
                  recipientName={payment?.data.recipientName}
                  recipientAccountMasked={payment?.data.recipientAccountMasked}
                  onRetryQr={() => createPaymentLink.mutate(renewal.id)}
                  isLoadingQr={createPaymentLink.isPending}
                  qrError={error}
                  allowStatusCheck={issuedRenewalIds.includes(renewal.id)}
                  onClose={() => setOpenPaymentId(null)}
                  onRefresh={async () => {
                    const rows = await onRefresh();
                    const updated = rows.find((s) => s.id === renewal.id);
                    if (!updated) throw new Error('Renewal not found');
                    if (updated.status === 'ACTIVE') setPaymentOutcome('confirmed');
                    if (updated.status === 'CANCELLED') setPaymentOutcome('cancelled');
                    return updated.status !== 'PENDING_PAYMENT';
                  }}
                />
              )}
              {paymentOutcome &&
                (paymentOutcome === 'cancelled' || activeReturn?.id !== openPaymentId) && (
                  <p role="status">
                    {paymentOutcome === 'confirmed' ? (
                      <>
                        <CheckCircle2
                          className="payos-confirmed-icon"
                          size={16}
                          aria-hidden="true"
                        />
                        Đã thanh toán. Kỳ gia hạn của kiosk đã được cập nhật.
                      </>
                    ) : (
                      'Kỳ gia hạn đã bị hủy. Kiểm tra lịch sử nếu bạn đã chuyển khoản.'
                    )}
                  </p>
                )}
              {error && !showingPayment && (
                <p role="alert" className="error subscription-kiosk-error">
                  {error}
                </p>
              )}
            </article>
          </Modal>,
          document.body,
        )}
      {cancelOpen &&
        renewal &&
        createPortal(
          <ConfirmDialog
            open
            title="Hủy kỳ gia hạn?"
            description="Chỉ hủy kỳ gia hạn chưa thanh toán. Kỳ thuê hiện tại giữ nguyên. Nếu đã chuyển tiền, hãy kiểm tra thanh toán trước."
            confirmLabel="Hủy gia hạn"
            pending={cancelRenewal.isPending}
            onCancel={() => setCancelOpen(false)}
            onConfirm={() => cancelRenewal.mutate(renewal.id)}
          />,
          document.body,
        )}
    </>
  );
}

function RefundHistory({ session }: { session: Session }) {
  const { applicationQuery } = useKioskApplication(session);
  const board = useQuery(rentalBoardQuery(session.id));
  const refunds = (applicationQuery.data ?? []).filter((app) => app.status === 'REFUNDED');
  const refundIds = new Set(refunds.map((app) => app.id));
  const previous = (board.data?.requests ?? []).filter(
    (r) => r.status === 'REFUNDED' && !refundIds.has(r.applicationId ?? r.id),
  );
  const empty = refunds.length === 0 && previous.length === 0;
  return (
    <section className="business-panel rental-refunds">
      <div className="subscription-section-head">
        <h2>Hồ sơ đã hoàn tiền</h2>
      </div>
      {empty && (board.isPending || applicationQuery.isPending) && (
        <p role="status">Đang tải hồ sơ…</p>
      )}
      {empty && board.isSuccess && applicationQuery.isSuccess && <p>Chưa có hồ sơ đã hoàn tiền.</p>}
      {refunds.map((current) => (
        <article className="refund-entry" key={current.id}>
          <div className="refund-heading">
            <div>
              <strong>{current.shopName}</strong>
              <small>
                Hồ sơ {current.id.slice(0, 8)} · Đăng ký{' '}
                {new Date(current.createdAt).toLocaleDateString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                })}
              </small>
            </div>
            <div className="refund-value">
              <strong>{rentalMoney(Number(current.annualFee))}</strong>
              <small>
                Đã hoàn{current.bankName ? ' về ' + current.bankName : ''}
                {current.bankAccountSuffix ? ' •••• ' + current.bankAccountSuffix : ''}
              </small>
            </div>
          </div>
          <ApplicationSummaryDetails
            appData={current}
            summaryLabel="Chi tiết hồ sơ"
            showRefundNote={false}
          />
        </article>
      ))}
      {previous.map((r) => (
        <article className="refund-entry" key={r.id}>
          <div className="refund-heading">
            <div>
              <strong>{r.name || r.typeName}</strong>
              <small>
                Hồ sơ {(r.applicationId || r.id).slice(0, 8)} · {r.address}
              </small>
            </div>
            <strong className="refund-value">Đã hoàn tiền</strong>
          </div>
        </article>
      ))}
      {(board.isError || applicationQuery.isError) && (
        <p role="status">
          Chưa tải đủ hồ sơ hoàn tiền.{' '}
          <button
            type="button"
            onClick={() => {
              void board.refetch();
              void applicationQuery.refetch();
            }}
          >
            Thử lại
          </button>
        </p>
      )}
    </section>
  );
}

export default function Subscriptions({
  session,
  view = 'current',
}: {
  session: Session;
  view?: 'current' | 'history' | 'contracts' | 'refunds';
}) {
  const returnedRenewalId = useSearchParams().get('renewalId');
  const showLeasePeriods = Boolean(session.sellerId) && (view === 'current' || view === 'history');
  const kiosks = useQuery({
    queryKey: ['seller-kiosks', session.sellerId],
    queryFn: async () => {
      try {
        return await request<SellerKioskItem[]>('/me/kiosks');
      } catch {
        return await request<SellerKioskItem[]>(`/sellers/${session.sellerId}/kiosks`);
      }
    },
    enabled: showLeasePeriods,
  });

  const subscriptionsQuery = useQuery({
    ...sellerSubscriptionsQuery(session.sellerId),
    enabled: showLeasePeriods,
    refetchInterval: (q) =>
      q.state.data?.subscriptions.some(
        (s) => s.id === returnedRenewalId && s.status === 'PENDING_PAYMENT',
      )
        ? 5_000
        : false,
  });

  // The API returns newest creations first. A renewal can start in a later year.
  const subscriptions = subscriptionsQuery.data?.subscriptions ?? [];
  const history = subscriptions.filter((subscription) =>
    ['EXPIRED', 'TERMINATED'].includes(subscription.status),
  );
  const orderedKiosks = latestRentalFirst(kiosks.data ?? [], subscriptions);
  const board = useQuery({
    ...rentalBoardQuery(session.id),
    enabled: view === 'current' && orderedKiosks.length > 0,
  });
  const unitsById = new Map(board.data?.units.map((unit) => [unit.id, unit]));

  // Keep period order for selecting the applicable term inside each kiosk.
  const subList = [...subscriptions].sort((a, b) => b.periodFrom.localeCompare(a.periodFrom));
  const nearestExpiry = subList
    .filter((s) => s.status === 'ACTIVE')
    .map((s) => s.periodTo)
    .sort()[0];
  const expiryText = nearestExpiry
    ? new Date(nearestExpiry).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
    : 'Theo từng tủ';

  return (
    <RefreshRegion className="seller-rental">
      {view === 'current' && (
        <section id="subscriptions" className="subscriptions business-panel" tabIndex={-1}>
          <div className="subscription-hero">
            <div>
              <h2>Kỳ thuê kiosk</h2>
            </div>
            <div className="subscription-cta-group">
              <Link href="/thue-kiosk" className="button button-primary">
                Thuê thêm kiosk mới
              </Link>
              <IconActionButton
                action="reload"
                label="Làm mới danh sách kiosk"
                disabled={kiosks.isFetching || subscriptionsQuery.isFetching}
                onClick={() =>
                  Promise.all([
                    kiosks.refetch(),
                    subscriptionsQuery.refetch(),
                    queryClient.invalidateQueries({ queryKey: ['lease-checks', session.sellerId] }),
                    queryClient.invalidateQueries({
                      queryKey: ['seller-termination', session.sellerId],
                    }),
                    queryClient.invalidateQueries({
                      queryKey: ['current-kiosk-application', session.id],
                    }),
                    queryClient.invalidateQueries({ queryKey: ['rental-board', session.id] }),
                  ])
                }
              />
            </div>
          </div>

          {orderedKiosks.length > 0 && (
            <div className="business-facts">
              <div>
                <span>Hạn kỳ thuê gần nhất</span>
                <strong>{expiryText}</strong>
              </div>
              <div>
                <span>Số kiosk đang vận hành</span>
                <strong>{kiosks.data ? `${kiosks.data.length} tủ` : '—'}</strong>
              </div>
              <div>
                <span>Chu kỳ gia hạn</span>
                <strong>12 tháng / kỳ</strong>
              </div>
            </div>
          )}

          {session.sellerId && (
            <div className="subscription-kiosk-section">
              {orderedKiosks.length > 0 && (
                <div className="subscription-section-head">
                  <h3>Các kiosk đang thuê</h3>
                </div>
              )}

              {kiosks.isPending && <p role="status">Đang tải danh sách kiosk của shop…</p>}
              {kiosks.isError && (
                <div role="alert" className="subscription-alert-box">
                  <p>Chưa tải được danh sách kiosk của shop.</p>
                  <Button variant="outline" onClick={() => void kiosks.refetch()}>
                    Thử lại
                  </Button>
                </div>
              )}
              {kiosks.isSuccess && kiosks.data.length === 0 && (
                <div className="rental-empty">
                  <MapPin size={24} aria-hidden="true" />
                  <h3>Chưa có kiosk đang thuê</h3>
                  <p>Khi kiosk được bàn giao, bạn có thể xem kỳ thuê và gia hạn tại đây.</p>
                </div>
              )}
              {subscriptionsQuery.isError && (
                <div role="alert">
                  <p>Chưa tải được kỳ thuê hiện tại. Tải lại để tiếp tục gia hạn.</p>
                  <IconActionButton
                    onClick={() => subscriptionsQuery.refetch()}
                    action="reload"
                    label="Tải lại kỳ thuê"
                  />
                </div>
              )}
              {subscriptionsQuery.isPending && (
                <p role="status">Đang kiểm tra kỳ thuê và yêu cầu gia hạn…</p>
              )}
              {kiosks.data && kiosks.data.length > 0 && (
                <div className="business-table-scroll">
                  <table className="business-table rental-data-table">
                    <thead>
                      <tr>
                        <th>Kiosk</th>
                        <th>Số ô</th>
                        <th>Ngày hết hạn</th>
                        <th>Phí kỳ thuê</th>
                        <th>Trạng thái</th>
                        <th className="subscription-actions-heading">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orderedKiosks.map((kiosk) => (
                        <KioskRenewalCard
                          key={kiosk.id}
                          kiosk={kiosk}
                          unit={unitsById.get(kiosk.id)}
                          sellerId={session.sellerId!}
                          userId={session.id}
                          subscriptions={subList}
                          subscriptionsReady={subscriptionsQuery.isSuccess}
                          returnedRenewalId={returnedRenewalId}
                          onRefresh={async () =>
                            (await subscriptionsQuery.refetch({ throwOnError: true })).data
                              ?.subscriptions ?? []
                          }
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}
      {view === 'refunds' && session.sellerId && session.role === 'SELLER' && (
        <RefundHistory session={session} />
      )}
      {view === 'contracts' && session.sellerId && session.role === 'SELLER' && (
        <LeaseReview userId={session.id} />
      )}
      {view === 'history' && session.sellerId && (
        <section className="business-panel subscription-history">
          <div className="subscription-section-head">
            <h2>Lịch sử kỳ thuê</h2>
            <IconActionButton
              action="reload"
              label="Làm mới lịch sử thuê"
              disabled={subscriptionsQuery.isFetching}
              onClick={() => Promise.all([kiosks.refetch(), subscriptionsQuery.refetch()])}
            />
          </div>
          <div className="business-table-scroll">
            <table className="business-table rental-history-table">
              <thead>
                <tr>
                  <th>Kiosk</th>
                  <th>Kỳ thuê 12 tháng</th>
                  <th>Phí thuê</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {!history.length && (
                  <tr>
                    <td colSpan={4}>
                      <span role="status">
                        {subscriptionsQuery.isPending
                          ? 'Đang tải lịch sử…'
                          : subscriptionsQuery.isError
                            ? 'Chưa tải được lịch sử. Hãy thử làm mới.'
                            : 'Chưa có kỳ thuê trong lịch sử.'}
                      </span>
                    </td>
                  </tr>
                )}
                {history.map((sub) => {
                  const matchedKiosk = (kiosks.data ?? []).find((k) => k.id === sub.kioskId);
                  return (
                    <tr key={sub.id}>
                      <td data-label="Kiosk">
                        <strong>
                          {sub.kioskName?.trim() ||
                            matchedKiosk?.name?.trim() ||
                            sub.kioskCode ||
                            matchedKiosk?.code ||
                            'Chưa có tên tủ'}
                        </strong>
                        {(sub.kioskName?.trim() || matchedKiosk?.name?.trim()) &&
                          (sub.kioskCode || matchedKiosk?.code) && (
                            <div>
                              <small>{sub.kioskCode || matchedKiosk?.code}</small>
                            </div>
                          )}
                      </td>
                      <td data-label="Kỳ thuê">
                        {new Date(sub.periodFrom).toLocaleDateString('vi-VN', {
                          timeZone: 'Asia/Ho_Chi_Minh',
                        })}{' '}
                        –{' '}
                        {new Date(sub.periodTo).toLocaleDateString('vi-VN', {
                          timeZone: 'Asia/Ho_Chi_Minh',
                        })}
                      </td>
                      <td data-label="Phí thuê">{rentalMoney(sub.price)}</td>
                      <td data-label="Trạng thái">
                        <span className="subscription-status" data-status={sub.status}>
                          {subscriptionStatusLabel[sub.status] || sub.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </RefreshRegion>
  );
}
