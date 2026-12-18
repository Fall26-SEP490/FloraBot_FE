'use client';
import { recentFirst } from '@/shared/lib/recent-first';
import { liveListOptions } from '@/shared/lib/live-list';

import IconActionButton from '@/shared/components/IconActionButton';
import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Button,
  CircleAlert,
  Check,
  RefreshCw,
  Banknote,
  Plus,
  Eye,
  EyeOff,
  FileText,
} from '@florabot/ui';
import { ApiError, queryClient, request, type Session } from '@/shared/lib/api';
import type {
  AdminKioskRefundSummary,
  KioskRefundBankResponse,
  ConfirmKioskRefundRequest,
  EvidenceUploadResponse,
} from '../../finance.types';
import '../../../../shared/styles/kiosk-shared.css';
import '../../styles/admin-kiosk-refunds.css';

interface AdminKioskRefundsProps {
  session: Session;
}

function RefundDetailCard({
  refund: selectedRefund,
  onInvalidate,
  onCompleted,
  onClose,
}: {
  refund: AdminKioskRefundSummary;
  onInvalidate: () => void;
  onCompleted: (message: string) => void;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const [transferRef, setTransferRef] = useState('');
  const [evidenceReference, setEvidenceReference] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofStatus, setProofStatus] = useState('');
  const [revealedBank, setRevealedBank] = useState<KioskRefundBankResponse | null>(null);
  const [revealingBank, setRevealingBank] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const transferRefInputId = useId();
  const bankRequest = useRef(0);
  const [uncertain, setUncertain] = useState(false);
  useEffect(() => {
    function conceal() {
      bankRequest.current++;
      setRevealedBank(null);
      setCopiedAccount(false);
      setRevealingBank(false);
    }
    function onVisibility() {
      if (document.hidden) conceal();
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', conceal);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', conceal);
    };
  }, []);

  const approveMutation = useMutation({
    mutationFn: (id: string) => request(`/operations/kiosk-applications/${id}/refund/approve`, {}),
    onSuccess: () => {
      setActionSuccess(
        'Đã phê duyệt hoàn tiền (Bước 1). Bạn có thể chuyển khoản và xác nhận chi trả (Bước 2).',
      );
      setActionError(null);
      onInvalidate();
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : 'Chưa duyệt được yêu cầu hoàn tiền.');
    },
  });

  const handleRevealBank = async () => {
    if (
      revealingBank ||
      uncertain ||
      !selectedRefund.refundApprovedBy ||
      !selectedRefund.hasRefundDestination
    )
      return;
    const current = ++bankRequest.current;
    setRevealingBank(true);
    setActionError(null);
    try {
      const res = await request<KioskRefundBankResponse>(
        `/operations/kiosk-applications/${selectedRefund.id}/refund/bank-details`,
        {},
      );
      if (current === bankRequest.current && !document.hidden) setRevealedBank(res);
    } catch (err) {
      if (current === bankRequest.current)
        setActionError(
          err instanceof ApiError ? err.message : 'Chưa lấy được thông tin tài khoản.',
        );
    } finally {
      if (current === bankRequest.current) setRevealingBank(false);
    }
  };

  const handleCopyAccount = async (accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      setCopiedAccount(false);
    }
  };

  const handleUploadProof = async () => {
    if (!proofFile || uploadingProof || uncertain) return;

    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(proofFile.type) ||
      proofFile.size === 0 ||
      proofFile.size > 5 * 1024 * 1024
    ) {
      setProofStatus('Vui lòng chọn ảnh PNG, JPEG hoặc WebP dưới 5 MB.');
      return;
    }

    setUploadingProof(true);
    setProofStatus('Đang tải ảnh chứng từ chuyển tiền...');
    setActionError(null);

    try {
      const res = await fetch(
        `/api/operations/kiosk-applications/${selectedRefund.id}/refund/evidence/upload`,
        {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': proofFile.type },
          body: proofFile,
          signal: AbortSignal.timeout(30000),
        },
      );

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          detail?: string;
          message?: string;
        };
        throw new Error(
          errJson.detail || errJson.message || 'Lỗi khi tải ảnh chứng từ lên máy chủ.',
        );
      }

      const uploadData = (await res.json()) as EvidenceUploadResponse;
      if (
        !uploadData.reference ||
        typeof uploadData.reference !== 'string' ||
        !uploadData.reference.startsWith('evidence:v1:')
      ) {
        throw new Error('Máy chủ không trả về mã chứng từ hợp lệ (yêu cầu prefix evidence:v1:).');
      }

      setEvidenceReference(uploadData.reference);
      setProofStatus(`Đã tải ảnh chứng từ thành công: ${proofFile.name}`);
      setProofFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setProofStatus(err instanceof Error ? err.message : 'Chưa tải được chứng từ.');
    } finally {
      setUploadingProof(false);
    }
  };

  const confirmMutation = useMutation({
    mutationFn: ({
      id,
      reference,
      evidenceReference,
    }: { id: string } & ConfirmKioskRefundRequest) =>
      request(`/operations/kiosk-applications/${id}/refund/confirm`, {
        reference,
        evidenceReference,
      }),
    onSuccess: () => {
      setActionError(null);
      setTransferRef('');
      setEvidenceReference('');
      setRevealedBank(null);
      onCompleted('Đã ghi nhận chuyển khoản hoàn tiền thành công. Hồ sơ đã rời hàng chờ chi trả.');
      onInvalidate();
    },
    onError: (err) => {
      if (!(err instanceof ApiError) || err.status >= 500 || err.status === 409) {
        setUncertain(true);
        setRevealedBank(null);
        bankRequest.current++;
        setActionError(
          'Chưa xác nhận được kết quả chi. Kiểm tra lại hồ sơ và giao dịch ngân hàng trước khi tiếp tục. Không chuyển khoản lần nữa.',
        );
      } else {
        setActionError(err.message);
      }
    },
  });

  const isApproved = !!selectedRefund.refundApprovedBy;
  const missingDestination = !selectedRefund.hasRefundDestination;
  const busy = approveMutation.isPending || confirmMutation.isPending || uploadingProof;
  const formattedAmount = `${Number(selectedRefund.amount).toLocaleString('vi-VN')} đ`;

  return (
    <section className="akr-workspace" aria-labelledby="refund-action-heading">
      {/* Workspace Header */}
      <div className="akr-ws-header">
        <div className="akr-ws-title-col">
          <div className="akr-ws-title-row">
            <h2 id="refund-action-heading" tabIndex={-1} ref={heading}>
              Xử lý hoàn tiền: {selectedRefund.shopName}
            </h2>
            <span
              className="kiosk-status-pill"
              data-status={
                selectedRefund.status === 'REFUNDED'
                  ? 'REFUNDED'
                  : isApproved
                    ? 'APPROVED'
                    : missingDestination
                      ? 'MISSING_DESTINATION'
                      : 'REFUND_PENDING'
              }
            >
              {selectedRefund.status === 'REFUNDED'
                ? 'Đã hoàn tiền'
                : isApproved
                  ? 'Đã duyệt · Chờ chi'
                  : missingDestination
                    ? 'Chờ bổ sung thông tin'
                    : 'Chờ duyệt'}
            </span>
          </div>
          <p className="akr-ws-subtitle">Lý do hủy: {selectedRefund.refundReason || '—'}</p>
        </div>

        <div className="akr-ws-header-right">
          <div className="akr-amount-chip">
            <span className="akr-amount-chip-label">Số tiền hoàn</span>
            <strong className="akr-amount-chip-value">{formattedAmount}</strong>
          </div>
          <button type="button" className="akr-close-link" disabled={busy} onClick={onClose}>
            Thu gọn
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div role="status" className="status-notice notice-success akr-banner">
          <Check size={16} aria-hidden="true" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <div role="alert" className="kiosk-field-error-banner akr-banner">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{actionError}</span>
          {uncertain && (
            <Button
              variant="outline"
              onClick={() => {
                onClose();
                onInvalidate();
              }}
            >
              Kiểm tra lại danh sách
            </Button>
          )}
        </div>
      )}

      {/* Step 1: Compact Full-Width Approval Strip (No Dead Whitespace) */}
      <div className={`akr-step1-bar ${isApproved ? 'is-approved' : ''}`}>
        <div className="akr-step1-main">
          <span className={`akr-step-badge ${isApproved ? 'is-done' : ''}`} aria-hidden="true">
            {isApproved ? <Check size={14} strokeWidth={2.5} /> : '1'}
          </span>
          <div className="akr-step1-copy">
            <h3>Bước 1: Phê duyệt hoàn tiền</h3>
            {isApproved ? (
              <p>
                Đã phê duyệt bởi Quản lý vận hành{' '}
                <code>{selectedRefund.refundApprovedBy?.slice(0, 8)}</code>
              </p>
            ) : missingDestination ? (
              <p>
                Chờ bổ sung thông tin nhận hoàn. Nếu đã là Seller, hãy cập nhật tài khoản ngân hàng
                và số điện thoại trong Hồ sơ cá nhân.
              </p>
            ) : (
              <p>Kiểm tra lý do hủy và xác nhận tính hợp lệ của yêu cầu hoàn tiền.</p>
            )}
          </div>
        </div>

        {!isApproved && !missingDestination && selectedRefund.status === 'REFUND_PENDING' && (
          <Button
            className="akr-step1-btn"
            onClick={() => approveMutation.mutate(selectedRefund.id)}
            disabled={approveMutation.isPending}
          >
            <Check size={16} aria-hidden="true" />
            {approveMutation.isPending ? 'Đang duyệt...' : 'Phê duyệt hoàn tiền (Bước 1)'}
          </Button>
        )}
      </div>

      {/* Step 2: Balanced 2-Column Payout Workspace */}
      <div className="akr-step2-grid">
        {/* Left Card: Bank Account Transfer Details */}
        <div className="akr-card akr-bank-card">
          <div className="akr-card-head">
            <h3>Thông tin chuyển khoản</h3>
            {isApproved &&
              !missingDestination &&
              !uncertain &&
              selectedRefund.status === 'REFUND_PENDING' && (
                <>
                  {revealedBank ? (
                    <Button
                      variant="outline"
                      className="akr-compact-btn"
                      onClick={() => setRevealedBank(null)}
                    >
                      <EyeOff size={15} aria-hidden="true" />
                      Ẩn số tài khoản
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      className="akr-compact-btn"
                      onClick={handleRevealBank}
                      disabled={revealingBank}
                    >
                      <Eye size={15} aria-hidden="true" />
                      {revealingBank
                        ? 'Đang truy xuất...'
                        : 'Xem số tài khoản đầy đủ để chuyển tiền'}
                    </Button>
                  )}
                </>
              )}
          </div>

          {missingDestination ? (
            <p className="akr-empty-note">
              {selectedRefund.bankAccountSuffix && (
                <strong>
                  {selectedRefund.bankName} · ••••{selectedRefund.bankAccountSuffix}{' '}
                </strong>
              )}
              {selectedRefund.destinationIssue ||
                'Chủ shop cần kiểm tra thông tin ngân hàng cá nhân.'}
            </p>
          ) : (
            <dl className="akr-receipt-dl" role={revealedBank ? 'status' : undefined}>
              <div className="akr-dl-row">
                <dt>Số tiền cần chuyển</dt>
                <dd className="akr-dl-amount">{formattedAmount}</dd>
              </div>
              <div className="akr-dl-row">
                <dt>Ngân hàng</dt>
                <dd>{revealedBank ? revealedBank.bankName : selectedRefund.bankName || '—'}</dd>
              </div>
              <div className="akr-dl-row">
                <dt>Số tài khoản</dt>
                <dd className="akr-account-cell">
                  {revealedBank ? (
                    <>
                      <code className="akr-account-revealed">{revealedBank.accountNumber}</code>
                      <button
                        type="button"
                        className="akr-copy-pill"
                        onClick={() => handleCopyAccount(revealedBank.accountNumber)}
                      >
                        {copiedAccount ? (
                          <>
                            <Check size={12} aria-hidden="true" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          'Sao chép'
                        )}
                      </button>
                    </>
                  ) : (
                    <span className="akr-account-masked">
                      {selectedRefund.bankAccountSuffix
                        ? '••••' + selectedRefund.bankAccountSuffix
                        : 'Đã ẩn'}
                    </span>
                  )}
                </dd>
              </div>
              <div className="akr-dl-row">
                <dt>Chủ tài khoản</dt>
                <dd>{revealedBank ? revealedBank.holder : selectedRefund.bankHolder || '—'}</dd>
              </div>
              {revealedBank?.contactPhone && (
                <div className="akr-dl-row">
                  <dt>Số điện thoại liên hệ</dt>
                  <dd className="akr-tabular">{revealedBank.contactPhone}</dd>
                </div>
              )}
            </dl>
          )}
        </div>

        {/* Right Card: Step 2 Upload Evidence & Confirm Payout */}
        <div className="akr-card akr-confirm-card">
          <div className="akr-card-head">
            <div className="akr-step2-title">
              <span
                className={`akr-step-badge ${selectedRefund.status === 'REFUNDED' ? 'is-done' : ''}`}
                aria-hidden="true"
              >
                {selectedRefund.status === 'REFUNDED' ? <Check size={14} strokeWidth={2.5} /> : '2'}
              </span>
              <h3>Bước 2: Chuyển khoản thực tế & Xác nhận</h3>
            </div>
          </div>

          {selectedRefund.status === 'REFUNDED' ? (
            <div className="status-notice notice-success">
              <Check size={16} aria-hidden="true" />
              <span>Khoản tiền đã được chi trả hoàn tất.</span>
            </div>
          ) : uncertain ? (
            <p role="status">Tạm dừng xác nhận để kiểm tra kết quả chi.</p>
          ) : missingDestination ? (
            <p>{selectedRefund.destinationIssue || 'Chưa đủ thông tin nhận hoàn.'}</p>
          ) : !isApproved ? (
            <p className="akr-empty-note">
              Cần hoàn thành Bước 1 (Phê duyệt) trước khi có thể tải chứng từ và xác nhận chi trả.
            </p>
          ) : (
            <div className="akr-confirm-form">
              {/* Styled Proof Upload */}
              <div className="akr-field">
                <label className="akr-label" htmlFor="proof-file-input">
                  Ảnh chứng từ chuyển khoản ngân hàng (bắt buộc)
                </label>
                <div className="akr-upload-row">
                  <input
                    id="proof-file-input"
                    ref={fileInputRef}
                    className="sr-only"
                    type="file"
                    disabled={busy}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setEvidenceReference('');
                      setProofFile(file);
                      setProofStatus('');
                    }}
                  />
                  <label htmlFor="proof-file-input" className="akr-file-drop">
                    <FileText size={16} className="akr-file-icon" aria-hidden="true" />
                    <span className="akr-file-name">
                      {proofFile
                        ? proofFile.name
                        : 'Chọn ảnh chứng từ (PNG, JPG, WebP · tối đa 5 MB)'}
                    </span>
                    <span className="akr-file-browse">Chọn tệp</span>
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    className="akr-upload-btn"
                    onClick={handleUploadProof}
                    disabled={!proofFile || busy}
                  >
                    <Plus size={15} aria-hidden="true" />
                    {uploadingProof ? 'Đang tải...' : 'Tải chứng từ'}
                  </Button>
                </div>
                {proofStatus && (
                  <small className="akr-hint" role="status">
                    {proofStatus}
                  </small>
                )}
                {evidenceReference && (
                  <small className="akr-hint akr-hint--success">
                    Đã có mã chứng từ. Chọn ảnh khác để thay thế.
                  </small>
                )}
              </div>

              {/* Transfer Reference Input */}
              <div className="akr-field">
                <label className="akr-label" htmlFor={transferRefInputId}>
                  Mã giao dịch ngân hàng / Mã chuẩn chi *
                </label>
                <input
                  id={transferRefInputId}
                  className="akr-input"
                  type="text"
                  minLength={3}
                  disabled={busy}
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                  placeholder="Ví dụ: VCB-FT-991288319"
                  required
                />
              </div>

              <div className="akr-submit-wrap">
                <Button
                  className="akr-submit-btn"
                  onClick={() => {
                    if (busy || uncertain || selectedRefund.status !== 'REFUND_PENDING') return;
                    if (transferRef.trim().length < 3) {
                      setActionError('Mã giao dịch ngân hàng cần ít nhất 3 ký tự.');
                      return;
                    }
                    if (!evidenceReference.trim()) {
                      setActionError(
                        'Vui lòng tải lên ảnh chứng từ chuyển tiền trước khi xác nhận.',
                      );
                      return;
                    }
                    confirmMutation.mutate({
                      id: selectedRefund.id,
                      reference: transferRef.trim(),
                      evidenceReference: evidenceReference.trim(),
                    });
                  }}
                  disabled={
                    busy ||
                    uncertain ||
                    selectedRefund.status !== 'REFUND_PENDING' ||
                    !evidenceReference ||
                    transferRef.trim().length < 3
                  }
                >
                  <Banknote size={17} aria-hidden="true" />
                  {confirmMutation.isPending ? 'Đang ghi nhận...' : 'Xác nhận đã chuyển khoản'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function AdminKioskRefunds({ session }: AdminKioskRefundsProps) {
  const [selectedRefundId, setSelectedRefundId] = useState<string | null>(null);
  const [completion, setCompletion] = useState<{ actor: string; message: string } | null>(null);

  const refundsQuery = useQuery({
    ...liveListOptions(!selectedRefundId),
    queryKey: ['operations-kiosk-refunds', session.id],
    queryFn: () => request<AdminKioskRefundSummary[]>('/operations/kiosk-applications/refunds'),
  });

  const refunds = recentFirst(refundsQuery.data ?? [], (item) => item.createdAt);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const visibleRefunds = refunds.filter((row) => {
    const stage = !row.hasRefundDestination ? 'missing' : row.refundApprovedBy ? 'pay' : 'approve';
    return (
      (filter === 'all' || filter === stage) &&
      row.shopName.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi'))
    );
  });
  const selectedRefund = refunds.find((r) => r.id === selectedRefundId) || null;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['operations-kiosk-refunds', session.id] });
  };

  return (
    <div className="admin-kiosk-refunds-view">
      <h2 className="sr-only">Hồ sơ chờ hoàn phí thuê</h2>

      {completion?.actor === session.id && (
        <div role="status" className="status-notice notice-success akr-banner">
          <Check size={16} aria-hidden="true" />
          <span>{completion.message}</span>
        </div>
      )}

      {/* Compact Meta Toolbar */}
      <div className="akr-toolbar">
        <div className="akr-toolbar-count">
          <span>Yêu cầu đang chờ</span>
          <strong className="akr-count-pill">
            {refundsQuery.isSuccess ? refunds.length : '—'}
          </strong>
        </div>
        <div className="akr-toolbar-right">
          <span className="akr-security-note" role="status">
            <CircleAlert size={14} aria-hidden="true" />
            Sau khi duyệt, quản lý có thể xem số tài khoản để chuyển tiền.
          </span>
          <IconActionButton
            variant="outline"
            className="refresh-btn"
            onClick={() => void refundsQuery.refetch()}
            disabled={refundsQuery.isFetching}
            action="reload"
            label="Làm mới"
          />
        </div>
      </div>

      {refundsQuery.isLoading && (
        <p role="status" className="kiosk-status-loading">
          <RefreshCw className="spin" size={16} aria-hidden="true" /> Đang tải danh sách hoàn
          tiền...
        </p>
      )}

      {refundsQuery.isError && (
        <div role="alert" className="kiosk-field-error-banner">
          <CircleAlert size={18} aria-hidden="true" />
          <span>Không thể tải danh sách hoàn tiền. Vui lòng thử lại.</span>
        </div>
      )}

      {refunds.length === 0 && !refundsQuery.isLoading && !refundsQuery.isError && (
        <div className="kiosk-empty-state">
          <Check size={32} aria-hidden="true" />
          <h3>Không có yêu cầu hoàn tiền nào đang chờ</h3>
        </div>
      )}

      {refunds.length > 0 && (
        <div className="akr-filters">
          <label>
            Tìm theo shop
            <input
              className="akr-input"
              type="search"
              placeholder="Tên shop"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedRefundId(null);
              }}
            />
          </label>
          <div className="akr-stage">
            <label htmlFor="rental-refund-stage">Tiến độ</label>
            <select
              id="rental-refund-stage"
              className="akr-input"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setSelectedRefundId(null);
              }}
            >
              <option value="all">Tất cả</option>
              <option value="approve">Chờ duyệt</option>
              <option value="pay">Chờ chi</option>
              <option value="missing">Chờ bổ sung thông tin</option>
            </select>
          </div>
          <Button
            variant="outline"
            disabled={!search && filter === 'all'}
            onClick={() => {
              setSearch('');
              setFilter('all');
            }}
          >
            Xóa bộ lọc
          </Button>
        </div>
      )}
      {refunds.length > 0 && visibleRefunds.length === 0 && (
        <p role="status">Không có hồ sơ khớp với bộ lọc.</p>
      )}
      {visibleRefunds.length > 0 && (
        <div className="akr-table-card">
          <div className="table-responsive">
            <table className="kiosk-data-table akr-table" aria-label="Danh sách hoàn tiền kiosk">
              <thead>
                <tr>
                  <th scope="col">Shop & Ngày tạo</th>
                  <th scope="col" className="akr-col-right">
                    Số tiền hoàn
                  </th>
                  <th scope="col">Tài khoản nhận</th>
                  <th scope="col">Lý do hoàn</th>
                  <th scope="col">Tiến độ phê duyệt</th>
                  <th scope="col" className="akr-col-right">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRefunds.map((item) => {
                  const isApproved = !!item.refundApprovedBy && item.hasRefundDestination;
                  const isSelected = selectedRefundId === item.id;

                  return (
                    <tr key={item.id} className={isSelected ? 'is-selected-row' : ''}>
                      <td data-label="Shop & ngày tạo">
                        <strong className="akr-shop-name">{item.shopName}</strong>
                        <div className="table-sub-text akr-tabular">
                          {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                        </div>
                      </td>
                      <td data-label="Số tiền hoàn" className="akr-col-right">
                        <strong className="refund-amount-text akr-tabular">
                          {Number(item.amount).toLocaleString('vi-VN')} đ
                        </strong>
                      </td>
                      <td data-label="Tài khoản nhận">
                        {item.bankAccountSuffix ? (
                          <>
                            <div className="akr-bank-name">{item.bankName}</div>
                            <div className="table-sub-text akr-tabular">
                              ••••{item.bankAccountSuffix}
                              {item.bankHolder ? ' (' + item.bankHolder + ')' : ''}
                            </div>
                          </>
                        ) : (
                          <span className="akr-missing-pill">
                            {item.hasRefundDestination ? 'Đã cung cấp' : 'Chưa cung cấp'}
                          </span>
                        )}
                      </td>
                      <td data-label="Lý do hoàn">
                        <span className="refund-reason-cell" title={item.refundReason ?? undefined}>
                          {item.refundReason || '—'}
                        </span>
                      </td>
                      <td data-label="Tiến độ phê duyệt">
                        {item.status === 'REFUNDED' ? (
                          <span className="kiosk-status-pill" data-status="REFUNDED">
                            Đã chi trả
                          </span>
                        ) : isApproved ? (
                          <span className="kiosk-status-pill" data-status="APPROVED">
                            Đã duyệt (Chờ chi)
                          </span>
                        ) : !item.hasRefundDestination ? (
                          <span className="kiosk-status-pill" data-status="MISSING_DESTINATION">
                            Chờ bổ sung thông tin
                          </span>
                        ) : (
                          <span className="kiosk-status-pill" data-status="REFUND_PENDING">
                            Chờ duyệt (Bước 1)
                          </span>
                        )}
                      </td>
                      <td data-label="Thao tác" className="akr-col-right">
                        <Button
                          variant={isSelected ? 'default' : 'outline'}
                          className="akr-row-btn"
                          onClick={() => {
                            setSelectedRefundId(isSelected ? null : item.id);
                          }}
                        >
                          {isSelected ? 'Đóng' : 'Xử lý'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedRefund && (
        <RefundDetailCard
          key={`${session.id}-${selectedRefund.id}`}
          refund={selectedRefund}
          onInvalidate={invalidate}
          onClose={() => setSelectedRefundId(null)}
          onCompleted={(message) => {
            setCompletion({ actor: session.id, message });
            setSelectedRefundId(null);
          }}
        />
      )}
    </div>
  );
}
