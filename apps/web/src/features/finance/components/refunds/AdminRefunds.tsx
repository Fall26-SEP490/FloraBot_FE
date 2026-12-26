import '../../styles/operations-refunds.css';
import Link from 'next/link';
import IconActionButton from '@/shared/components/IconActionButton';
import Select from '@/shared/components/Select';
import { AdminFilterBar } from '@/features/portal/components/AdminUi';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, ChevronDown } from '@florabot/ui';
import type { ApproveRefundRequest, ConfirmRefundRequest } from '../../finance.types';
import { ApiError, queryClient, request } from '@/shared/lib/api';
import EvidenceUpload from '../../../../shared/components/EvidenceUpload';
import { REFUND_STATUS_NAMES } from '../../finance.constants';
import type {
  AdminRefundDetail,
  AdminRefundPage,
  AdminRefundResponse,
  RefundBankResponse,
} from '../../finance.types';
import { formatFinanceDate, formatMoney } from '../../finance.utils';
import { formatTaskShortDate } from '../../../task-management/task-management.utils';
import ManualOrderRefund from './ManualOrderRefund';
import FinancialProofs from '../FinancialProofs';

type Item = AdminRefundResponse & { payerRole?: string };
type Detail = Omit<AdminRefundDetail, 'refund'> & {
  refund: Item;
  canReviewSellerTransfer?: boolean;
};
type Bank = RefundBankResponse;
type Queue = AdminRefundPage;
type SellerSubmission = {
  id: string;
  shopName: string;
  submitterName: string;
  amount: number | string;
  currency: string;
  receiverBankName: string;
  receiverBankHolder: string;
  providerReference: string;
  transferredAt: string;
  evidenceAttachmentId: string | null;
  status: string;
  attemptCount?: number;
  reviewReason?: string | null;
};

const schema = z.object({
  proof: z
    .string()
    .startsWith('evidence:v1:', 'Vui lòng tải ảnh chứng từ trước khi xác nhận.')
    .max(10000),
  transferred: z
    .boolean()
    .refine((value) => value, 'Chỉ xác nhận sau khi đã chuyển tiền và đối chiếu chứng từ.'),
});

function RefundDetails({ id, onNotice }: { id: string; onNotice: (message: string) => void }) {
  const query = useQuery({
    queryKey: ['operations-refund', id],
    queryFn: () => request<Detail>(`/operations/refunds/${id}`),
  });
  const sellerSubmission = useQuery({
    queryKey: ['operations-refund-seller-submission', id],
    queryFn: async () => {
      try {
        const submission = await request<SellerSubmission>(
          `/operations/refunds/${id}/seller-submission`,
        );
        if (
          !submission?.id ||
          !['PENDING_REVIEW', 'REJECTED', 'CONFIRMED'].includes(submission.status)
        ) {
          throw new Error('Không đọc được chứng từ shop gửi.');
        }
        return submission;
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 404) return null;
        throw cause;
      }
    },
  });
  const [bank, setBank] = useState<Bank | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [action, setAction] = useState<'approve' | 'pay' | null>(null);
  const [review, setReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  async function rejectSellerProof(event: React.FormEvent) {
    event.preventDefault();
    if (
      saving ||
      uncertain ||
      rejectReason.trim().length < 5 ||
      !query.data?.canReviewSellerTransfer ||
      sellerSubmission.data?.status !== 'PENDING_REVIEW' ||
      query.isError ||
      sellerSubmission.isError
    )
      return;
    setSaving(true);
    setError('');
    try {
      await request(
        `/operations/refunds/${id}/seller-submission/reject`,
        { reason: rejectReason.trim() },
        true,
        'POST',
      );
      setRejectReason('');
      setRejectOpen(false);
      onNotice('Đã từ chối chứng từ hoàn tiền của shop để shop bổ sung lại.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['operations-refund-seller-submission', id] }),
        queryClient.invalidateQueries({ queryKey: ['operations-refund', id] }),
        queryClient.invalidateQueries({ queryKey: ['operations-refunds'] }),
      ]);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Chưa từ chối được chứng từ hoàn tiền.');
    } finally {
      if (mounted.current) setSaving(false);
    }
  }
  const epoch = useRef(0);
  const mounted = useRef(true);
  const sending = useRef(false);
  const revealBusy = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const restoreFocus = useRef(false);
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { proof: '', transferred: false },
  });
  useLayoutEffect(() => {
    if (review) heading.current?.focus();
    else if (action === 'pay') form.setFocus('proof');
    else if (restoreFocus.current) {
      opener.current?.focus();
      restoreFocus.current = false;
    }
  }, [review, action, form]);
  useEffect(() => {
    mounted.current = true;
    epoch.current++;
    const hide = () => {
      if (document.hidden) {
        epoch.current++;
        setBank(null);
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      mounted.current = false;
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
  useEffect(() => {
    if (!bank) return;
    const timer = setTimeout(() => setBank(null), 60_000);
    return () => clearTimeout(timer);
  }, [bank]);
  useEffect(() => {
    if (!query.data?.canAccessBank) epoch.current++;
  }, [query.data?.canAccessBank]);
  if (bank && query.data && !query.data.canAccessBank) setBank(null);
  async function reveal() {
    if (revealBusy.current || uncertain || query.data?.refund.payerRole !== 'ADMIN') return;
    revealBusy.current = true;
    setRevealing(true);
    setError('');
    const generation = ++epoch.current;
    try {
      const value = await request<Bank>(`/operations/refunds/${id}/bank-details`, {});
      if (mounted.current && generation === epoch.current && !document.hidden) setBank(value);
    } catch (cause) {
      if (mounted.current && generation === epoch.current)
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'Chưa tải được tài khoản. Tải lại hồ sơ để kiểm tra.',
        );
    } finally {
      revealBusy.current = false;
      if (mounted.current) setRevealing(false);
    }
  }
  async function confirm() {
    if (
      sending.current ||
      uncertain ||
      !review ||
      !action ||
      (action === 'pay' && !sellerSubmission.isSuccess) ||
      query.isError ||
      !query.data?.refund.orderId ||
      query.data.refund.id !== id ||
      query.data.refund.status !== 'PENDING'
    )
      return;
    if (
      action === 'approve'
        ? !query.data.canApprove
        : query.data.refund.payerRole === 'SELLER' || sellerSubmission.data
          ? query.data.canReviewSellerTransfer !== true ||
            sellerSubmission.data?.status !== 'PENDING_REVIEW'
          : query.data.refund.payerRole !== 'ADMIN' || !query.data.canAccessBank || !bank
    )
      return;
    sending.current = true;
    setSaving(true);
    setError('');
    try {
      if (action === 'approve')
        await request('/operations/flows/approve_refund', {
          p_refund: id,
        } satisfies ApproveRefundRequest);
      else
        await request('/operations/flows/confirm_refund', {
          p_refund: id,
          p_proof_url: sellerSubmission.data ? '' : form.getValues('proof'),
        } satisfies ConfirmRefundRequest);
      onNotice(
        action === 'approve'
          ? query.data.refund.payerRole === 'SELLER'
            ? 'Đã duyệt khoản hoàn. Shop chuyển khoản cho khách và gửi chứng từ; quản lý sẽ đối chiếu.'
            : query.data.refund.payerRole === 'ADMIN'
              ? 'Đã duyệt khoản hoàn giao dịch cũ. Một quản lý khác thực hiện chi và ghi nhận chứng từ.'
              : 'Đã duyệt khoản hoàn. Với đơn thanh toán trực tiếp cho shop, chờ shop chuyển khoản và gửi chứng từ để quản lý đối chiếu.'
          : sellerSubmission.data
            ? 'Đã xác nhận khoản hoàn do shop chuyển khoản.'
            : 'Đã ghi nhận chi hoàn và cập nhật sổ cái.',
      );
      setAction(null);
      form.reset();
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.status >= 500) {
        setUncertain(true);
        setAction(null);
        form.reset();
        setError(
          'Chưa xác nhận được kết quả. Không chuyển tiền lần nữa. Tải lại hồ sơ và đối chiếu chứng từ trước khi tiếp tục.',
        );
      } else setError(cause.message);
    } finally {
      epoch.current++;
      setBank(null);
      setReview(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['operations-refunds'] }),
        queryClient.invalidateQueries({ queryKey: ['operations-refund', id] }),
        queryClient.invalidateQueries({ queryKey: ['admin-complaints'] }),
      ]);
      sending.current = false;
      if (mounted.current) setSaving(false);
    }
  }
  const start = (kind: 'approve' | 'pay', button: HTMLButtonElement) => {
    opener.current = button;
    setAction(kind);
    setReview(kind === 'approve' || Boolean(sellerSubmission.data));
    form.reset();
    setError('');
  };
  if (query.isPending) return <p role="status">Đang tải khoản hoàn…</p>;
  const data = query.data;
  const sellerFunded = data?.refund.payerRole === 'SELLER' || Boolean(sellerSubmission.data);
  const adminFunded = data?.refund.payerRole === 'ADMIN' && !sellerSubmission.data;
  const canReviewSeller = data?.canReviewSellerTransfer === true && sellerSubmission.isSuccess;
  return (
    <div className="withdrawal-detail">
      {query.isError || !data || !data.refund.orderId || data.refund.id !== id ? (
        <p role="alert" className="error">
          Chưa tải được khoản hoàn. Chọn tải lại hồ sơ để tiếp tục.
        </p>
      ) : (
        <>
          <dl className="refund-facts">
            <div>
              <dt>Lý do</dt>
              <dd>
                {data.refund.reason?.replace(/^AUTO_REFUND:\s*/, 'Hoàn tiền tự động · ') || '—'}
              </dd>
            </div>
            {data.refund.status === 'PENDING' &&
              data.bankStatus === 'NEEDS_UPDATE' &&
              !sellerSubmission.data && (
                <div data-attention>
                  <dt>Tài khoản nhận</dt>
                  <dd>Chưa có. Khách cần bổ sung hoặc cập nhật trên biên nhận.</dd>
                </div>
              )}
            <div>
              <dt>Mã khoản hoàn</dt>
              <dd className="refund-id">{id}</dd>
            </div>
          </dl>
          {sellerSubmission.data && (
            <div className="business-note">
              <strong>Chứng từ chuyển khoản của shop {sellerSubmission.data.shopName}</strong>
              <p>
                Người gửi: {sellerSubmission.data.submitterName} ·{' '}
                {formatMoney(sellerSubmission.data.amount)} · {sellerSubmission.data.status}
              </p>
              <p>
                Ngân hàng nhận: {sellerSubmission.data.receiverBankName} ·{' '}
                {sellerSubmission.data.receiverBankHolder}
              </p>
              <p>
                Mã giao dịch: {sellerSubmission.data.providerReference} ·{' '}
                {formatFinanceDate(sellerSubmission.data.transferredAt)}
              </p>
              {sellerSubmission.data.evidenceAttachmentId && (
                <a
                  href={`/api/operations/refunds/evidence/${sellerSubmission.data.evidenceAttachmentId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {/* The authenticated endpoint streams the verified original image. */}
                  <img
                    src={`/api/operations/refunds/evidence/${sellerSubmission.data.evidenceAttachmentId}`}
                    alt="Ảnh chứng từ chuyển khoản do shop gửi"
                    style={{
                      display: 'block',
                      maxWidth: '100%',
                      maxHeight: '24rem',
                      objectFit: 'contain',
                    }}
                  />
                  Mở ảnh chứng từ gốc
                </a>
              )}
            </div>
          )}
          {sellerSubmission.isError && (
            <p role="alert">Chưa tải được chứng từ shop. Tải lại hồ sơ trước khi xác nhận.</p>
          )}
          {data.refund.status === 'PENDING' && (
            <>
              {sellerFunded && !(action === 'approve' && review) && (
                <div className="status-notice notice-info">
                  <strong>Shop chuyển khoản hoàn tiền cho khách</strong>
                  <p>
                    {data.canApprove
                      ? 'Quản lý vận hành duyệt yêu cầu, shop chuyển khoản và gửi chứng từ, sau đó quản lý đối chiếu để hoàn tất.'
                      : sellerSubmission.data?.status === 'PENDING_REVIEW'
                        ? 'Shop đã gửi chứng từ. Quản lý cần đối chiếu giao dịch để hoàn tất.'
                        : sellerSubmission.data?.status === 'REJECTED'
                          ? 'Chứng từ đã bị từ chối. Shop cần kiểm tra lý do và gửi bổ sung tại mục Hoàn tiền trực tiếp.'
                          : 'Đã duyệt yêu cầu. Chờ shop mở Hoàn tiền trực tiếp, chuyển khoản cho khách và gửi chứng từ.'}
                  </p>
                </div>
              )}
              {!sellerFunded && !adminFunded && !(action === 'approve' && review) && (
                <p className="status-notice notice-info">
                  {data.canApprove ? 'Kiểm tra đơn và lý do trước khi duyệt. ' : 'Đã duyệt. '}
                  Với đơn thanh toán trực tiếp cho shop, shop chuyển khoản và gửi chứng từ để quản
                  lý đối chiếu.
                  {!data.canApprove &&
                    ' Chưa có thông tin xác nhận bên chi. Không tự chuyển khoản.'}
                </p>
              )}
              {adminFunded &&
                !data.canApprove &&
                !data.canAccessBank &&
                data.bankStatus === 'READY' && (
                  <p>
                    Khoản hoàn đã được duyệt. Cần quản lý khác người duyệt thực hiện bước tiếp theo.
                  </p>
                )}
              {adminFunded && (
                <p>
                  Giao dịch cũ do nền tảng nhận tiền. Một quản lý khác người duyệt chuyển khoản và
                  ghi nhận chứng từ.
                </p>
              )}
              {!uncertain && (
                <>
                  {data.canApprove && !action && (
                    <Button onClick={(event) => start('approve', event.currentTarget)}>
                      Duyệt khoản hoàn
                    </Button>
                  )}
                  {adminFunded && data.canAccessBank && sellerSubmission.isSuccess && (
                    <div>
                      {bank ? (
                        <>
                          <dl className="bank-summary">
                            <div>
                              <dt>Ngân hàng nhận hoàn</dt>
                              <dd>{bank.bankName}</dd>
                            </div>
                            <div>
                              <dt>Người nhận hoàn</dt>
                              <dd>{bank.holder}</dd>
                            </div>
                            <div>
                              <dt>Tài khoản nhận hoàn</dt>
                              <dd>{bank.account}</dd>
                            </div>
                          </dl>
                          <Button
                            variant="outline"
                            onClick={() => {
                              epoch.current++;
                              setBank(null);
                            }}
                          >
                            Ẩn tài khoản nhận hoàn
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="outline"
                          disabled={revealing || saving}
                          onClick={() => void reveal()}
                        >
                          {revealing ? 'Đang tải tài khoản…' : 'Xem tài khoản nhận hoàn'}
                        </Button>
                      )}
                      <p className="quiet">
                        Lần xem được ghi nhật ký; thông tin tự ẩn sau một phút, khi rời tab hoặc
                        đóng hồ sơ. Đây là tài khoản khách khai hiện tại, cần đối chiếu trước khi
                        chuyển.
                      </p>
                      {!action && (
                        <Button
                          disabled={!bank || saving}
                          onClick={(event) => start('pay', event.currentTarget)}
                        >
                          Ghi nhận đã chi hoàn
                        </Button>
                      )}
                    </div>
                  )}
                  {sellerFunded &&
                    canReviewSeller &&
                    sellerSubmission.data?.status === 'PENDING_REVIEW' &&
                    !action && (
                      <div className="stock-actions">
                        <Button onClick={(event) => start('pay', event.currentTarget)}>
                          Đối chiếu và xác nhận shop đã hoàn
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={saving}
                          onClick={() => setRejectOpen((prev) => !prev)}
                        >
                          Từ chối chứng từ shop gửi
                        </Button>
                      </div>
                    )}
                  {rejectOpen &&
                    canReviewSeller &&
                    sellerSubmission.data?.status === 'PENDING_REVIEW' &&
                    !action && (
                      <form onSubmit={(e) => void rejectSellerProof(e)} noValidate>
                        <label htmlFor={`reject-seller-proof-${id}`}>
                          Lý do từ chối chứng từ của shop (5–1.000 ký tự)
                        </label>
                        <textarea
                          id={`reject-seller-proof-${id}`}
                          minLength={5}
                          maxLength={1000}
                          rows={2}
                          value={rejectReason}
                          disabled={saving}
                          onChange={(e) => setRejectReason(e.target.value)}
                        />
                        <div className="stock-actions">
                          <Button type="submit" disabled={saving || rejectReason.trim().length < 5}>
                            {saving ? 'Đang gửi…' : 'Xác nhận từ chối chứng từ'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={saving}
                            onClick={() => setRejectOpen(false)}
                          >
                            Hủy
                          </Button>
                        </div>
                      </form>
                    )}
                  {action && (
                    <form noValidate onSubmit={form.handleSubmit(() => setReview(true))}>
                      {action === 'pay' && !sellerSubmission.data && (
                        <div hidden={review}>
                          <Controller
                            name="proof"
                            control={form.control}
                            render={({ field, fieldState }) => (
                              <EvidenceUpload
                                id={`refund-proof-${id}`}
                                endpoint={`/api/operations/refunds/${id}/evidence/upload`}
                                inputRef={field.ref}
                                onReference={field.onChange}
                                error={fieldState.error?.message}
                                disabled={saving || review}
                              />
                            )}
                          />
                          <label className="payout-checkbox">
                            <input
                              type="checkbox"
                              {...form.register('transferred')}
                              disabled={saving}
                              aria-invalid={!!form.formState.errors.transferred}
                              aria-describedby={`refund-check-error-${id}`}
                            />
                            {sellerSubmission.data
                              ? 'Tôi đã đối chiếu giao dịch shop chuyển khoản và ảnh chứng từ.'
                              : 'Tôi đã chuyển đúng khoản hoàn và đối chiếu chứng từ.'}
                          </label>
                          <p className="error" id={`refund-check-error-${id}`}>
                            {form.formState.errors.transferred?.message}
                          </p>
                        </div>
                      )}
                      {review && (
                        <>
                          <h4 ref={heading} tabIndex={-1}>
                            {action === 'approve'
                              ? `Duyệt khoản hoàn ${formatMoney(data.refund.amount)}?`
                              : sellerSubmission.data
                                ? `Xác nhận shop đã hoàn ${formatMoney(data.refund.amount)}?`
                                : `Ghi nhận đã chi hoàn ${formatMoney(data.refund.amount)}?`}
                          </h4>
                          <p>
                            {action === 'approve'
                              ? sellerFunded
                                ? 'Sau khi duyệt, shop chuyển khoản cho khách và gửi chứng từ. Quản lý đối chiếu để hoàn tất.'
                                : adminFunded
                                  ? 'Sau khi duyệt, một quản lý khác chuyển khoản và ghi nhận chứng từ cho giao dịch cũ.'
                                  : 'Duyệt yêu cầu để shop tiếp tục hoàn tiền trực tiếp. Chứng từ shop gửi sẽ được quản lý đối chiếu.'
                              : sellerSubmission.data
                                ? 'Chỉ xác nhận sau khi đã đối chiếu giao dịch và chứng từ shop gửi. Thao tác này không chi tiền từ FloraBot.'
                                : 'Chỉ xác nhận khi giao dịch ngân hàng đã hoàn tất. Thao tác này cập nhật sổ cái và trạng thái khoản hoàn.'}
                          </p>
                          {action === 'pay' && !sellerSubmission.data && (
                            <p className="incident-text">
                              Ảnh chứng từ đã lưu và gắn với khoản hoàn này.
                            </p>
                          )}
                        </>
                      )}
                      <div className="stock-actions">
                        {review ? (
                          <Button
                            type="button"
                            disabled={
                              saving || (action === 'pay' && !bank && !sellerSubmission.data)
                            }
                            onClick={() => void confirm()}
                          >
                            {saving ? 'Đang ghi nhận…' : 'Xác nhận khoản hoàn'}
                          </Button>
                        ) : (
                          <Button
                            type="submit"
                            disabled={
                              saving || (action === 'pay' && !bank && !sellerSubmission.data)
                            }
                          >
                            Kiểm tra chứng từ hoàn
                          </Button>
                        )}
                        {review && action === 'pay' && !sellerSubmission.data && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={saving}
                            onClick={() => setReview(false)}
                          >
                            Sửa chứng từ hoàn
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          disabled={saving}
                          onClick={() => {
                            restoreFocus.current = true;
                            setAction(null);
                            setReview(false);
                            form.reset();
                          }}
                        >
                          Hủy xử lý khoản hoàn
                        </Button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </>
          )}
          {data.refund.paidAt && <FinancialProofs purpose="confirm_refund" resourceId={id} />}
          {data.refund.paidAt && (
            <p>Đã ghi nhận chi lúc {formatFinanceDate(data.refund.paidAt)}.</p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <IconActionButton
        variant="outline"
        disabled={saving || query.isFetching}
        onClick={async () => {
          epoch.current++;
          setBank(null);
          const [result, submission] = await Promise.all([
            query.refetch(),
            sellerSubmission.refetch(),
          ]);
          if (result.isSuccess && submission.isSuccess) {
            setUncertain(false);
            setError('');
            setAction(null);
            setReview(false);
            form.reset();
          }
        }}
        action="reload"
        label="Tải lại khoản hoàn"
      />
    </div>
  );
}

function RefundItem({ item, onNotice }: { item: Item; onNotice: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <details onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          <span className="refund-summary-main">
            <strong>{item.orderCode || item.orderId || item.id}</strong>
            {item.createdAt && (
              <time dateTime={item.createdAt} title={formatFinanceDate(item.createdAt)}>
                {formatTaskShortDate(item.createdAt)}
              </time>
            )}
          </span>
          <span className="refund-summary-amount">{formatMoney(item.amount)}</span>
          <span
            className="refund-summary-status"
            data-state={item.status === 'PENDING' && item.requiresApproval ? 'REVIEW' : item.status}
          >
            {item.status === 'PENDING' && item.requiresApproval
              ? 'Chờ bạn duyệt'
              : item.status === 'PENDING' && item.payerRole === 'SELLER'
                ? 'Chờ shop hoàn tiền'
                : REFUND_STATUS_NAMES[item.status] || item.status}
          </span>
          <span className="refund-summary-toggle">
            <span className="sr-only">{open ? 'Ẩn chi tiết' : 'Xem chi tiết'}</span>
            <ChevronDown size={17} aria-hidden="true" />
          </span>
        </summary>
        {open && <RefundDetails id={item.id} onNotice={onNotice} />}
      </details>
    </li>
  );
}

export default function AdminRefunds() {
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const noticeRef = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);
  const queue = useQuery({
    queryKey: ['operations-refunds', status, page],
    queryFn: () => request<Queue>(`/operations/refunds?status=${status}&page=${page}`),
  });
  // The shared payment feed also contains non-order refunds. Keep server pagination.
  const orders = queue.data?.items.filter((item) => !!item.orderId) ?? [];
  const hasOtherPayments = (queue.data?.items.length ?? 0) > orders.length;
  return (
    <section className="admin-refunds" aria-labelledby="refunds-title">
      <h2 id="refunds-title" className="sr-only">
        Hoàn tiền cho khách
      </h2>
      <AdminFilterBar
        actions={
          <IconActionButton
            variant="outline"
            disabled={queue.isFetching}
            onClick={() => {
              setPage(1);
              void queryClient.invalidateQueries({ queryKey: ['operations-refunds'] });
            }}
            action="reload"
            label="Cập nhật khoản hoàn"
          />
        }
      >
        <div>
          <label htmlFor="refund-status">Trạng thái khoản hoàn</label>
          <Select
            id="refund-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            {Object.entries(REFUND_STATUS_NAMES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </AdminFilterBar>
      <ManualOrderRefund />
      <p role="status" className="refund-notice" tabIndex={-1} ref={noticeRef}>
        {notice}
      </p>
      {queue.isPending ? (
        <p role="status">Đang tải hàng chờ hoàn tiền…</p>
      ) : queue.isError ? (
        <p role="alert" className="error">
          Chưa tải được hàng chờ. Bấm nút làm mới để thử lại.
        </p>
      ) : (
        <>
          {hasOtherPayments && (
            <p className="refund-crosslink">
              <Link href="/operations/kiosk-refunds">Xem hoàn phí thuê kiosk</Link>
            </p>
          )}
          {orders.length === 0 && (
            <p className="refund-empty">
              Không có khoản hoàn đơn hàng ở trang này.
              {queue.data.hasMore && ' Xem trang sau để tiếp tục.'}
            </p>
          )}
          <ul className="admin-shop-list">
            {orders.map((item) => (
              <RefundItem key={item.id} item={item} onNotice={setNotice} />
            ))}
          </ul>
          {(page > 1 || queue.data.hasMore) && (
            <nav className="stock-actions" aria-label="Phân trang khoản hoàn">
              <Button
                variant="outline"
                disabled={page === 1 || queue.isFetching}
                onClick={() => setPage((value) => value - 1)}
              >
                Trang hoàn trước
              </Button>
              <span>Trang {page}</span>
              <Button
                variant="outline"
                disabled={!queue.data.hasMore || queue.isFetching}
                onClick={() => setPage((value) => value + 1)}
              >
                Trang hoàn sau
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
