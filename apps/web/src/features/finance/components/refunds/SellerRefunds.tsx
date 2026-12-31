'use client';

import SellerPagination from '@/shared/components/SellerPagination';
import IconActionButton from '@/shared/components/IconActionButton';
import RefreshRegion from '@/shared/components/RefreshRegion';
import { Modal } from '@/shared/components/Modal';
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Copy, EyeOff, CreditCard, ClipboardCheck } from '@florabot/ui';
import type { components } from '../../../../../../../packages/contracts/src/generated/api';
import EvidenceUpload from '@/shared/components/EvidenceUpload';
import VietnamDateInput from '@/shared/components/VietnamDateInput';
import { vietnamDateTimeToUtc } from '@/shared/lib/vietnam-date';
import { queryClient, request, type Session } from '@/shared/lib/api';
import '../../styles/commerce-subscriptions.css';
import '../../styles/seller-finance.css';

type Page = components['schemas']['SellerRefundPageResponse'];
type BaseDetail = components['schemas']['SellerRefundDetailResponse'];
type Detail = Omit<BaseDetail, 'submission'> & {
  submission?:
    | (NonNullable<BaseDetail['submission']> & {
        attemptCount?: number;
        reviewReason?: string | null;
      })
    | null;
};
type Bank = components['schemas']['RefundBankResponse'];
const money = (value: number | string | null | undefined) =>
  `${(Number(value) || 0).toLocaleString('vi-VN')} đ`;

const refundStatusLabels: Record<string, string> = {
  PENDING: 'Chờ xử lý',
  SUCCEEDED: 'Đã hoàn tiền',
  FAILED: 'Hoàn tiền thất bại',
  EXPIRED: 'Đã hết hạn',
  APPROVED: 'Đã duyệt hoàn',
  TRANSFERRED: 'Đã chuyển tiền',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
};

function refundStatusLabel(item: {
  status: string;
  isApproved: boolean;
  submissionStatus?: string | null;
  submission?: { status: string } | null;
}) {
  if (item.status === 'PENDING') {
    if ((item.submission?.status ?? item.submissionStatus) === 'PENDING_REVIEW') {
      return 'Chờ đối chiếu';
    }
    return item.isApproved ? 'Chờ chuyển tiền' : 'Chờ duyệt';
  }
  return refundStatusLabels[item.status] || item.status;
}

const refundStatusStyles: Record<string, { bg: string; color: string; border: string }> = {
  PENDING: { bg: '#fffbeb', color: '#92400e', border: '#fde68a' },
  SUCCEEDED: { bg: '#edf5ea', color: '#1b5e20', border: '#c8dec4' },
  FAILED: { bg: '#fef2f2', color: '#991b1b', border: '#fecaca' },
  EXPIRED: { bg: '#f3f4f6', color: '#374151', border: '#d1d5db' },
  APPROVED: { bg: '#edf5ea', color: '#1b5e20', border: '#c8dec4' },
  TRANSFERRED: { bg: '#eff6ff', color: '#1e40af', border: '#bfdbfe' },
  COMPLETED: { bg: '#edf5ea', color: '#1b5e20', border: '#c8dec4' },
  REJECTED: { bg: '#fef2f2', color: '#991b1b', border: '#fecaca' },
  CANCELLED: { bg: '#f3f4f6', color: '#374151', border: '#d1d5db' },
};

function CopyValue({ value, label }: { value: string; label: string }) {
  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(''), 2200);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  return (
    <button
      className="refund-copy"
      type="button"
      aria-label={`Sao chép ${label}`}
      title={`Sao chép ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setFeedback('Đã chép');
        } catch {
          setFeedback('Hãy chép thủ công');
        }
      }}
    >
      <Copy size={15} aria-hidden="true" />
      <span role="status">{feedback}</span>
    </button>
  );
}

function RefundCard({
  id,
  sellerId,
  onClose,
}: {
  id: string;
  sellerId: string;
  onClose: () => void;
}) {
  const base = `/sellers/${sellerId}/refunds/${id}`;
  const [bank, setBank] = useState<Bank | null>(null);
  const [bankHidden, setBankHidden] = useState(false);
  const [reason, setReason] = useState('');
  const [providerReference, setProviderReference] = useState('');
  const [transferredAt, setTransferredAt] = useState('');
  const [evidenceTicket, setEvidenceTicket] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const detail = useQuery({
    queryKey: ['seller-refund-detail', id],
    queryFn: () => request<Detail>(base),
  });
  const reveal = useMutation({
    mutationFn: () =>
      request<Bank>(`${base}/bank-details`, { reason: reason.trim() }, true, 'POST'),
    onSuccess: (details) => {
      if (
        bank &&
        (bank.account !== details.account ||
          bank.bankName !== details.bankName ||
          bank.holder !== details.holder)
      )
        setConfirmed(false);
      setBankHidden(false);
      setBank(details);
    },
  });
  const submit = useMutation({
    mutationFn: () => {
      if (!bank || !detail.data)
        throw new Error('Cần mở lại tài khoản nhận hoàn tiền trước khi xác nhận.');
      return request(
        `${base}/submit-transfer`,
        {
          amount: Number(detail.data.amount),
          currency: 'VND',
          bankName: bank.bankName,
          bankHolder: bank.holder,
          accountNumber: bank.account,
          providerReference: providerReference.trim(),
          transferredAt: vietnamDateTimeToUtc(transferredAt),
          evidenceTicket,
        },
        true,
        'POST',
      );
    },
    onSuccess: async () => {
      setBank(null);
      setBankHidden(false);
      setProviderReference('');
      setTransferredAt('');
      setEvidenceTicket('');
      setConfirmed(false);
      await queryClient.invalidateQueries({ queryKey: ['seller-refund-detail', id] });
      await queryClient.invalidateQueries({ queryKey: ['seller-refunds', sellerId] });
    },
  });
  if (detail.isPending) return <p role="status">Đang tải khoản hoàn…</p>;
  if (!detail.data)
    return <p role="alert">{detail.error?.message || 'Không tìm thấy khoản hoàn.'}</p>;
  const item = detail.data;
  const canPrepare = !item.submission || item.submission.status === 'REJECTED';
  const showDraft = item.canSubmitTransfer && !!bank && canPrepare;
  const visibleBank = item.canAccessBank && canPrepare && !bankHidden ? bank : null;
  const hiddenDraft = showDraft && item.canAccessBank && bankHidden;
  const revealButton = (
    <Button
      variant="outline"
      disabled={reason.trim().length < 5 || reveal.isPending || submit.isPending}
      onClick={() => reveal.mutate()}
    >
      {reveal.isPending
        ? 'Đang tải…'
        : bankHidden
          ? 'Hiện lại tài khoản nhận tiền'
          : 'Xem tài khoản nhận tiền'}
    </Button>
  );
  return (
    <div className="business-refund-detail">
      <div className="refund-body">
        {detail.isError && (
          <div role="alert">
            Chưa tải được trạng thái mới. Bản nháp vẫn được giữ.
            <IconActionButton
              variant="outline"
              onClick={() => detail.refetch()}
              disabled={detail.isFetching}
              action="reload"
              label="Tải lại khoản hoàn"
            />
          </div>
        )}
        <section className="refund-summary">
          <div className="refund-detail-heading">
            <h3>Đơn {item.orderCode}</h3>
            <span
              className="refund-status-pill"
              data-status={item.status}
              style={
                refundStatusStyles[item.status]
                  ? {
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '2px 10px',
                      borderRadius: '20px',
                      fontSize: '12px',
                      fontWeight: 600,
                      background: refundStatusStyles[item.status].bg,
                      color: refundStatusStyles[item.status].color,
                      border: `1px solid ${refundStatusStyles[item.status].border}`,
                    }
                  : undefined
              }
            >
              {refundStatusLabel(item)}
            </span>
          </div>
          <div className="refund-detail-amount">
            <span>Số tiền hoàn</span>
            <strong>{money(item.amount)}</strong>
          </div>
          {item.reason && (
            <div className="refund-detail-reason">
              <span>Lý do hoàn tiền</span>
              <p>{item.reason.replace(/^AUTO_REFUND:\s*/i, 'Hoàn tự động: ')}</p>
            </div>
          )}
        </section>
        {item.status === 'PENDING' &&
          (!item.isApproved ||
            !item.canAccessBank ||
            item.submission?.status === 'PENDING_REVIEW') && (
            <p className="business-note">
              {!item.isApproved
                ? 'Chờ quản lý vận hành duyệt yêu cầu trước khi chuyển khoản cho khách.'
                : item.submission?.status === 'PENDING_REVIEW'
                  ? 'Đã gửi chứng từ. Chờ quản lý vận hành đối chiếu để hoàn tất khoản hoàn.'
                  : 'Khách cần bổ sung tài khoản nhận hoàn trên biên nhận. Sau đó tải lại hồ sơ để tiếp tục.'}
            </p>
          )}
        {item.submission && (
          <section className="refund-proof" aria-label="Chứng từ chuyển khoản">
            <div className="refund-detail-heading">
              <h3>
                <ClipboardCheck size={17} aria-hidden="true" />
                Chứng từ chuyển khoản
              </h3>
              <span role="status" data-state={item.submission.status}>
                {(
                  {
                    PENDING_REVIEW: 'Chờ đối chiếu',
                    REJECTED: 'Bị từ chối',
                    CONFIRMED: 'Đã ghi nhận',
                  } as Record<string, string>
                )[item.submission.status] || item.submission.status}
              </span>
            </div>
            <dl>
              <div>
                <dt>Mã giao dịch</dt>
                <dd>{item.submission.providerReference}</dd>
              </div>
              {item.submission.attemptCount != null && (
                <div>
                  <dt>Lần gửi</dt>
                  <dd>{item.submission.attemptCount}</dd>
                </div>
              )}
            </dl>
            {item.submission.reviewReason && (
              <p role="alert">
                Lý do quản lý vận hành từ chối chứng từ: {item.submission.reviewReason}
              </p>
            )}
          </section>
        )}
        {item.canAccessBank && canPrepare && !hiddenDraft && (
          <section className="business-form refund-bank">
            <div className="refund-detail-heading">
              <h3>
                <CreditCard size={17} aria-hidden="true" />
                Tài khoản nhận tiền
              </h3>
              {visibleBank && (
                <button type="button" className="refund-hide" onClick={() => setBankHidden(true)}>
                  <EyeOff size={15} aria-hidden="true" />
                  Ẩn
                </button>
              )}
            </div>
            {visibleBank ? (
              <>
                <dl>
                  <div>
                    <dt>Ngân hàng</dt>
                    <dd>{visibleBank.bankName}</dd>
                  </div>
                  <div>
                    <dt>Số tài khoản</dt>
                    <dd>
                      <span>{visibleBank.account}</span>
                      <CopyValue value={visibleBank.account} label="số tài khoản" />
                    </dd>
                  </div>
                  <div>
                    <dt>Chủ tài khoản</dt>
                    <dd>{visibleBank.holder}</dd>
                  </div>
                  <div>
                    <dt>Số tiền hoàn</dt>
                    <dd>
                      <span>{money(item.amount)}</span>
                      <CopyValue value={String(item.amount)} label="số tiền" />
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <>
                <label htmlFor={`bank-reason-${id}`}>
                  Lý do xem tài khoản nhận hoàn{' '}
                  <span className="finance-required" aria-hidden="true">
                    *
                  </span>
                </label>
                <div className="refund-reveal">
                  <input
                    id={`bank-reason-${id}`}
                    disabled={reveal.isPending}
                    required
                    minLength={5}
                    maxLength={500}
                    value={reason}
                    placeholder="Nhập lý do (ít nhất 5 ký tự)"
                    onChange={(event) => setReason(event.target.value)}
                  />
                  {revealButton}
                </div>
              </>
            )}
            {reveal.isError && <p role="alert">{reveal.error.message}</p>}
          </section>
        )}
        {showDraft && (
          <section className="business-form refund-transfer">
            <h3>
              <ClipboardCheck size={17} aria-hidden="true" />
              Thông tin chuyển khoản
            </h3>
            {item.submission?.status === 'REJECTED' && (
              <p className="business-note">Kiểm tra và gửi lại chứng từ mới (tối đa 3 lần).</p>
            )}
            <div className="refund-fields">
              <div>
                <label htmlFor={`refund-reference-${id}`}>
                  Mã giao dịch ngân hàng{' '}
                  <span className="finance-required" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  id={`refund-reference-${id}`}
                  minLength={3}
                  maxLength={100}
                  value={providerReference}
                  onChange={(event) => {
                    setProviderReference(event.target.value);
                    setConfirmed(false);
                  }}
                />
              </div>
              <div>
                <label htmlFor={`refund-time-${id}`}>
                  Thời điểm chuyển khoản{' '}
                  <span className="finance-required" aria-hidden="true">
                    *
                  </span>
                </label>
                <VietnamDateInput
                  id={`refund-time-${id}`}
                  kind="datetime-local"
                  label="Thời điểm chuyển khoản"
                  required
                  value={transferredAt}
                  onValueChange={(value) => {
                    setTransferredAt(value);
                    setConfirmed(false);
                  }}
                />
              </div>
            </div>
            <EvidenceUpload
              autoUpload
              showPreview
              removable
              disabled={submit.isPending}
              helpText="PNG, JPG hoặc WebP, tối đa 5 MB. Che thông tin cá nhân không cần thiết."
              uploadSuccessText="Đã lưu ảnh. Gửi xác nhận trong 30 phút."
              id={`refund-proof-${id}`}
              endpoint={`/api/sellers/${sellerId}/refunds/${id}/evidence/upload`}
              onReference={(ticket) => {
                setEvidenceTicket(ticket);
                setConfirmed(false);
              }}
            />
            {hiddenDraft && (
              <div className="refund-recheck">
                <p role="status">
                  Tài khoản đang ẩn. Nếu đã đối chiếu, bạn có thể gửi xác nhận ngay.
                </p>
                {revealButton}
                {reveal.isError && <p role="alert">{reveal.error.message}</p>}
              </div>
            )}
            <label>
              <input
                type="checkbox"
                disabled={!item.canAccessBank || reveal.isPending || submit.isPending}
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />{' '}
              Tôi đã chuyển đúng {money(item.amount)} và đối chiếu tài khoản người nhận.
            </label>
          </section>
        )}
        {submit.isSuccess && !item.submission && item.status === 'PENDING' && (
          <p role="status">Đã gửi chứng từ chuyển khoản.</p>
        )}
        {submit.isError && <p role="alert">{submit.error.message}</p>}
      </div>
      <div className="refund-footer">
        <Button type="button" variant="outline" onClick={onClose} disabled={submit.isPending}>
          Đóng
        </Button>
        {showDraft && (
          <Button
            disabled={
              submit.isPending ||
              detail.isError ||
              !item.canAccessBank ||
              reveal.isPending ||
              !confirmed ||
              !evidenceTicket ||
              providerReference.trim().length < 3 ||
              !transferredAt
            }
            onClick={() => submit.mutate()}
          >
            {submit.isPending ? 'Đang gửi…' : 'Gửi xác nhận chuyển khoản'}
          </Button>
        )}
      </div>
    </div>
  );
}

export default function SellerRefunds({ session }: { session: Session }) {
  const sellerId = session.sellerId;
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const refunds = useQuery({
    queryKey: ['seller-refunds', sellerId, page],
    enabled: Boolean(sellerId),
    queryFn: () => request<Page>(`/sellers/${sellerId}/refunds?page=${page}&pageSize=10`),
  });
  if (!sellerId) return <p role="alert">Tài khoản chưa liên kết với shop.</p>;
  return (
    <RefreshRegion className="seller-finance">
      <section className="business-panel seller-refunds">
        <div className="business-heading">
          <div>
            <h2>Danh sách khoản hoàn</h2>
          </div>
          <IconActionButton
            variant="outline"
            onClick={() => refunds.refetch()}
            disabled={refunds.isFetching}
            action="reload"
            label="Làm mới"
          />
        </div>
        {refunds.isError && <p role="alert">{refunds.error.message}</p>}
        {refunds.isPending ? (
          <p role="status">Đang tải khoản hoàn…</p>
        ) : refunds.data?.items.length ? (
          <div className="business-table-scroll">
            <table className="business-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Số tiền hoàn</th>
                  <th>Trạng thái</th>
                  <th>
                    <span className="sr-only">Chi tiết</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {refunds.data.items.map((item) => (
                  <tr
                    key={item.id}
                    className="finance-clickable-row"
                    tabIndex={0}
                    onClick={() => setSelectedId(item.id)}
                    onKeyDown={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        (event.key === 'Enter' || event.key === ' ')
                      ) {
                        event.preventDefault();
                        setSelectedId(item.id);
                      }
                    }}
                  >
                    <td>
                      <strong>{item.orderCode}</strong>
                    </td>
                    <td className="finance-money">{money(item.amount)}</td>
                    <td>
                      <span className="finance-status" data-finance-state={item.status}>
                        {refundStatusLabel(item)}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="finance-open"
                        aria-label={`Xem khoản hoàn ${item.orderCode}`}
                      >
                        →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !refunds.isError ? (
          <p>Chưa có khoản hoàn trực tiếp.</p>
        ) : null}
        {refunds.data && (page > 1 || refunds.data.hasMore) && (
          <SellerPagination
            page={page}
            hasMore={refunds.data.hasMore}
            busy={refunds.isFetching}
            onPageChange={setPage}
          />
        )}
      </section>
      {selectedId && (
        <Modal
          open
          size="lg"
          title="Chi tiết khoản hoàn"
          className="seller-finance-panel seller-refund-modal"
          onClose={() => setSelectedId(null)}
        >
          <RefreshRegion>
            <RefundCard id={selectedId} sellerId={sellerId} onClose={() => setSelectedId(null)} />
          </RefreshRegion>
        </Modal>
      )}
    </RefreshRegion>
  );
}
