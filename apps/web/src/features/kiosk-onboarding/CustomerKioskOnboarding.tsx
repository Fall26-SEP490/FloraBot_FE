'use client';

import RentalBoard from '@/features/RentalBoard';
import Link from 'next/link';
import PayosCheckout from '@/shared/components/PayosCheckout';
import { useQuery } from '@tanstack/react-query';
import { Button, CircleAlert, RefreshCw } from '@florabot/ui';
import { ApiError, queryClient, request, sessionQuery, type Session } from '@/shared/lib/api';
import { ApplicationStatusPanel } from './components/ApplicationStatusPanel';
import { RentalRefundDialog } from './components/RentalRefundDialog';
import { KioskApplicationForm } from './components/KioskApplicationForm';
import { rentalMoney } from '../kiosk-pricing/kiosk-pricing';
import type {
  KioskApplicationResponse,
  KioskRentalOffer,
} from '../installations/installations.types';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { TerminalApplicationPanel } from './components/TerminalApplicationPanel';
import { useKioskApplication } from './hooks/useKioskApplication';
import { useKioskApplicationActions } from './hooks/useKioskApplicationActions';
import { useKioskApplicationForm } from './hooks/useKioskApplicationForm';
import { rentalOfferTerms } from './onboarding.utils';
import './styles/onboarding.css';

function CustomerKioskContent({
  sessionData,
  isPending,
}: {
  sessionData: Session | undefined;
  isPending: boolean;
}) {
  const search = useSearchParams();
  const requestedApplicationId = search.get('applicationId');
  const applicationId =
    requestedApplicationId &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestedApplicationId)
      ? requestedApplicationId
      : null;
  const {
    applicationQuery,
    appData: currentApplication,
    isTerminalStatus,
    hasActiveApplication,
  } = useKioskApplication(sessionData);
  const appData =
    !applicationId || currentApplication?.id === applicationId ? currentApplication : null;

  const additional = sessionData?.role === 'SELLER';
  const [selectedKioskId, setSelectedKioskId] = useState('');
  const [acceptedOffer, setAcceptedOffer] = useState<string | null>(null);
  const offers = useQuery({
    queryKey: ['kiosk-rental-offers', sessionData?.id],
    queryFn: () => request<KioskRentalOffer[]>('/kiosk-rental-inventory'),
    enabled:
      (sessionData?.role === 'CUSTOMER' || additional) && !applicationId && !hasActiveApplication,
  });
  const selected = offers.data?.find((offer) => offer.id === selectedKioskId);
  const offerTerms = selected ? rentalOfferTerms(selected) : null;
  const form = useKioskApplicationForm(additional);
  const canSubmit = Boolean(
    !offers.isError && !offers.isFetching && offerTerms && acceptedOffer === offerTerms,
  );
  const submitHint = !selected ? 'Chọn một kiosk trong kho để tiếp tục.' : undefined;
  const [refundDialog, setRefundDialog] = useState<'cancel' | 'destination' | null>(null);
  const [savedRefundApplicationId, setSavedRefundApplicationId] = useState<string>();
  const actions = useKioskApplicationActions(sessionData);
  const applicationPanel = useRef<HTMLDivElement>(null);
  const showingPayment =
    appData?.status === 'AWAITING_PAYMENT' && actions.checkoutApplicationId === appData.id;
  const paymentWasOpen = useRef(false);
  const loadedApplication = appData?.id;
  const createdApplication = actions.applyMutation.data?.id;
  useEffect(() => {
    if (
      loadedApplication &&
      (loadedApplication === applicationId || loadedApplication === createdApplication)
    )
      applicationPanel.current?.focus();
  }, [applicationId, createdApplication, loadedApplication]);
  useEffect(() => {
    if (paymentWasOpen.current && !showingPayment)
      applicationPanel.current?.focus({ preventScroll: true });
    paymentWasOpen.current = showingPayment;
  }, [showingPayment]);

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSubmit || !selected || actions.applyMutation.isPending) return;
    const payload = form.validateAndGetPayload(selected.id);
    if (!payload) {
      const formElement = e.currentTarget;
      requestAnimationFrame(() => {
        formElement
          .querySelector<HTMLElement>('[aria-invalid="true"], .lease-map-toggle[aria-describedby]')
          ?.focus();
      });
      return;
    }
    actions.applyMutation.mutate({ data: payload, acceptedTerms: rentalOfferTerms(selected) });
  };

  // Rendering Loading & Error for page
  if (isPending || (sessionData && applicationQuery.isLoading)) {
    return (
      <main id="main" className="kiosk-onboarding-container">
        <p role="status" className="kiosk-status-loading">
          <RefreshCw className="spin" size={18} aria-hidden="true" />
          Đang tải thông tin thuê kiosk...
        </p>
      </main>
    );
  }

  if (!sessionData) {
    return (
      <main id="main" className="kiosk-onboarding-container">
        <header className="kiosk-onboarding-header">
          <nav className="kiosk-breadcrumb" aria-label="Đường dẫn">
            <Link href="/tai-khoan">Tài khoản của tôi</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Thuê Kiosk</span>
          </nav>
          <h1>Đăng ký thuê Kiosk hoa thông minh</h1>
        </header>
        <div role="alert" className="kiosk-field-error-banner">
          <CircleAlert size={20} aria-hidden="true" />
          <div>
            <h3>Bạn chưa đăng nhập</h3>
            <p>Vui lòng đăng nhập với tài khoản khách hàng để đăng ký thuê kiosk hoa.</p>
            <div style={{ marginTop: '0.75rem' }}>
              <Link href="/dang-nhap?returnUrl=%2Fthue-kiosk" className="button button-primary">
                Đăng nhập
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (sessionData.role !== 'CUSTOMER' && sessionData.role !== 'SELLER') {
    return (
      <main id="main" className="kiosk-onboarding-container">
        <header className="kiosk-onboarding-header">
          <nav className="kiosk-breadcrumb" aria-label="Đường dẫn">
            <Link href="/tai-khoan">Tài khoản của tôi</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Thuê Kiosk</span>
          </nav>
          <h1>Đăng ký thuê Kiosk hoa thông minh</h1>
        </header>
        <div role="alert" className="kiosk-field-error-banner">
          <CircleAlert size={20} aria-hidden="true" />
          <div>
            <h3>Không có quyền truy cập</h3>
            <p>
              Trang đăng ký thuê kiosk chỉ dành cho tài khoản Khách hàng (hoặc Chủ shop đã kích
              hoạt).
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (applicationQuery.isError && !applicationQuery.data) {
    const error = applicationQuery.error;
    const is403 = error instanceof ApiError && error.status === 403;
    const is401 = error instanceof ApiError && error.status === 401;

    return (
      <main id="main" className="kiosk-onboarding-container">
        <header className="kiosk-onboarding-header">
          <nav className="kiosk-breadcrumb" aria-label="Đường dẫn">
            <Link href="/tai-khoan">Tài khoản của tôi</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Thuê Kiosk</span>
          </nav>
          <h1>Đăng ký thuê Kiosk hoa thông minh</h1>
        </header>
        <div role="alert" className="kiosk-field-error-banner">
          <CircleAlert size={20} aria-hidden="true" />
          <div>
            <h3>
              {is403
                ? 'Không có quyền truy cập hồ sơ'
                : is401
                  ? 'Phiên làm việc đã hết hạn'
                  : 'Lỗi tải thông tin hồ sơ từ máy chủ'}
            </h3>
            <p>
              {is403
                ? 'Tài khoản của bạn không được phép xem hồ sơ thuê kiosk này.'
                : is401
                  ? 'Vui lòng đăng nhập lại để tiếp tục.'
                  : error instanceof ApiError
                    ? error.message ||
                      `Không thể tải thông tin hồ sơ thuê kiosk lúc này (mã ${error.status}). Vui lòng thử lại.`
                    : 'Không thể tải thông tin hồ sơ thuê kiosk lúc này. Vui lòng thử lại.'}
            </p>
            <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem' }}>
              {is401 ? (
                <Link href="/dang-nhap?returnUrl=%2Fthue-kiosk" className="button button-primary">
                  Đăng nhập lại
                </Link>
              ) : !is403 ? (
                <Button variant="outline" onClick={() => void applicationQuery.refetch()}>
                  <RefreshCw size={16} aria-hidden="true" />
                  Thử lại
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </main>
    );
  }

  const isViewingApplication = Boolean(hasActiveApplication || applicationId);

  return (
    <main id="main" className="kiosk-onboarding-container">
      <header
        className={
          isViewingApplication
            ? 'kiosk-onboarding-header kiosk-onboarding-header--compact'
            : 'kiosk-onboarding-header kiosk-onboarding-header--minimal'
        }
      >
        {isViewingApplication ? (
          <>
            <nav className="kiosk-breadcrumb" aria-label="Đường dẫn">
              <Link href="/tai-khoan">Tài khoản của tôi</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">Thuê Kiosk</span>
            </nav>
            <h1 className="sr-only">Hồ sơ thuê kiosk</h1>
          </>
        ) : (
          <div className="kiosk-lease-heading">
            <h1>{additional ? 'Thuê thêm kiosk' : 'Đăng ký thuê kiosk'}</h1>
          </div>
        )}
      </header>

      {/* Active Application Status Panel */}
      <div id="rental-application" ref={applicationPanel} tabIndex={-1}>
        {applicationId && !appData && (
          <p role="alert">
            Giao dịch này không khớp với hồ sơ thuê hiện tại.{' '}
            <Link href="/thue-kiosk">Xem hồ sơ hiện tại</Link>
          </p>
        )}
        {(hasActiveApplication || (applicationId && !isTerminalStatus)) && appData && (
          <ApplicationStatusPanel
            appData={appData}
            onOpenCancelDialog={() => setRefundDialog('cancel')}
            onEditRefundDestination={additional ? () => setRefundDialog('destination') : undefined}
            reconcileNotice={
              appData.id === savedRefundApplicationId && appData.status === 'REFUND_PENDING'
                ? 'Đã lưu thông tin tài khoản nhận hoàn phí.'
                : actions.reconcileNotice
            }
            paymentLinkError={showingPayment ? '' : actions.paymentLinkError}
            isGeneratingLink={actions.paymentLinkMutation.isPending}
            isReconciling={actions.reconcileMutation.isPending}
            onGenerateLink={() => actions.openCheckout(appData.id)}
            onReconcile={() => actions.reconcileMutation.mutate(appData.id)}
            refreshingSession={actions.refreshingSession}
            refreshError={actions.refreshError}
            onRefreshSession={actions.handleActiveSessionRefresh}
          />
        )}

        {appData && showingPayment && (
          <PayosCheckout
            checkoutUrl={actions.validatedCheckoutUrl}
            qrCode={actions.latestPaymentData?.qrCode}
            amount={actions.latestPaymentData?.amount ?? appData.annualFee}
            recipientName={actions.latestPaymentData?.recipientName}
            recipientAccountMasked={actions.latestPaymentData?.recipientAccountMasked}
            title="Thanh toán phí thuê kiosk"
            description={appData.shopName}
            onClose={actions.closeCheckout}
            onRefresh={async () => {
              try {
                const updated = await actions.reconcileMutation.mutateAsync(appData.id);
                return updated.status !== 'AWAITING_PAYMENT';
              } catch (cause) {
                if (!(cause instanceof ApiError) || cause.status !== 409) throw cause;
                const updated = await applicationQuery.refetch({ throwOnError: true });
                return Boolean(updated.data && updated.data.status !== 'AWAITING_PAYMENT');
              }
            }}
            onRetryQr={() => actions.paymentLinkMutation.mutate(appData.id)}
            isLoadingQr={actions.paymentLinkMutation.isPending}
            qrError={actions.paymentLinkError}
            allowStatusCheck={actions.issuedApplicationIds.includes(appData.id)}
          />
        )}

        {/* Terminal State Panels: CANCELLED, REJECTED, REFUNDED */}
        {isTerminalStatus && appData && (
          <TerminalApplicationPanel
            appData={appData}
            reconcileNotice={actions.reconcileNotice}
            isReconciling={actions.reconcileMutation.isPending}
            onReconcile={() => actions.reconcileMutation.mutate(appData.id)}
          />
        )}
      </div>

      {/* Demand and registration for first rental or seller additional rental */}
      {!applicationId &&
        !hasActiveApplication &&
        (sessionData.role === 'CUSTOMER' || additional) && (
          <RentalBoard actor={sessionData.id} role={sessionData.role}>
            <div
              className={
                additional
                  ? 'kiosk-registration-layout kiosk-registration-layout--additional'
                  : 'kiosk-registration-layout'
              }
            >
              <div className="kiosk-lease-sidebar">
                <section className="kiosk-packages-section" aria-labelledby="slot-demand-heading">
                  <div className="lease-section-heading">
                    <div>
                      <h2 id="slot-demand-heading">Chọn kiosk cho thuê</h2>
                      <p>Giá và loại ô được cấu hình riêng cho từng tủ.</p>
                    </div>
                  </div>
                  {offers.isPending && <p role="status">Đang tải kho tủ…</p>}
                  {offers.isError && (
                    <div role="alert">
                      <p>Chưa tải được kho tủ.</p>
                      <Button type="button" variant="outline" onClick={() => void offers.refetch()}>
                        Thử lại
                      </Button>
                    </div>
                  )}
                  {offers.isSuccess && !offers.data.length && (
                    <p role="status">Hiện chưa có tủ mở cho thuê.</p>
                  )}
                  {offers.isSuccess && offers.data.length > 0 && (
                    <fieldset className="rental-offer-list">
                      <legend className="sr-only">Tủ đang mở cho thuê</legend>
                      {offers.data.map((offer) => (
                        <label
                          className="rental-offer"
                          key={offer.id}
                          htmlFor={`rental-offer-${offer.id}`}
                        >
                          <input
                            id={`rental-offer-${offer.id}`}
                            type="radio"
                            name="rental-kiosk"
                            value={offer.id}
                            checked={offer.id === selectedKioskId}
                            disabled={actions.applyMutation.isPending}
                            onChange={() => {
                              setSelectedKioskId(offer.id);
                              setAcceptedOffer(null);
                            }}
                          />
                          <span className="sr-only">Chọn kiosk {offer.code}</span>
                          <span className="rental-offer-details">
                            <strong className="rental-offer-name">{offer.name}</strong>
                            <span className="rental-offer-address">{offer.address}</span>
                            <span className="rental-offer-slots">
                              {offer.totalSlots} ô tủ ({offer.walkInSlots} bán sẵn,{' '}
                              {offer.preorderSlots} đặt trước)
                            </span>
                          </span>
                          <span className="rental-offer-price">
                            <strong>{rentalMoney(offer.annualRentalPrice)}</strong>
                            <small>/ năm</small>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  )}
                  {selectedKioskId && !selected && offers.isSuccess && (
                    <p role="alert">Tủ đã chọn không còn khả dụng. Vui lòng chọn tủ khác.</p>
                  )}
                </section>

                <aside className="kiosk-registration-guide" aria-label="Hướng dẫn đăng ký">
                  <h2>Sau khi gửi hồ sơ</h2>
                  <ol>
                    <li>
                      <strong>Thanh toán phí thuê</strong>
                    </li>
                    <li>
                      <strong>Xác nhận & lắp đặt</strong>
                    </li>
                    <li>
                      <strong>Bàn giao kiosk</strong>
                    </li>
                  </ol>
                </aside>
              </div>
              <KioskApplicationForm
                additional={additional}
                rentalReview={
                  <div className="lease-review-summary">
                    <dl className="lease-summary-dl">
                      {additional && (
                        <div className="lease-summary-row">
                          <dt>Cửa hàng</dt>
                          <dd>{appData?.shopName || sessionData?.name || 'Cửa hàng của bạn'}</dd>
                        </div>
                      )}
                      <div className="lease-summary-row">
                        <dt>Kiosk đã chọn</dt>
                        <dd>
                          {selected ? (
                            <strong>{selected.name}</strong>
                          ) : (
                            <span className="lease-summary-muted">Chưa chọn kiosk</span>
                          )}
                        </dd>
                      </div>
                      {selected && (
                        <div className="lease-summary-row">
                          <dt>Quy mô tủ</dt>
                          <dd className="lease-summary-stack kiosk-summary-tabular">
                            <strong>{selected.totalSlots} ô tủ</strong>
                            <span className="lease-summary-sub">
                              {selected.walkInSlots} bán sẵn, {selected.preorderSlots} đặt trước
                            </span>
                          </dd>
                        </div>
                      )}
                    </dl>

                    <div className="lease-summary-total">
                      <span>Phí thuê 12 tháng</span>
                      <strong className="kiosk-summary-tabular">
                        {selected ? rentalMoney(selected.annualRentalPrice) : '—'}
                      </strong>
                    </div>

                    {selected && (
                      <label className="rental-consent">
                        <input
                          type="checkbox"
                          checked={acceptedOffer === offerTerms}
                          disabled={offers.isFetching || actions.applyMutation.isPending}
                          onChange={(e) => setAcceptedOffer(e.target.checked ? offerTerms : null)}
                        />
                        <span>Tôi đã kiểm tra tủ và phí thuê.</span>
                      </label>
                    )}
                    {acceptedOffer && offerTerms && acceptedOffer !== offerTerms && (
                      <p role="alert" className="lease-review-alert">
                        Thông tin tủ đã đổi. Vui lòng kiểm tra và xác nhận lại.
                      </p>
                    )}
                  </div>
                }
                shopInfo={{
                  shopName: additional
                    ? appData?.shopName || sessionData?.name || ''
                    : form.shopName,
                  onShopNameChange: (val) => {
                    form.setShopName(val);
                    form.clearFieldError('shopName');
                  },
                  shopNameError: form.formErrors.shopName,
                  phone: form.phone,
                  onPhoneChange: (val) => {
                    form.setPhone(val);
                    form.clearFieldError('phone');
                  },
                  phoneError: form.formErrors.phone,
                  contactEmail: form.contactEmail,
                  onContactEmailChange: (val) => {
                    form.setContactEmail(val);
                    form.clearFieldError('contactEmail');
                  },
                  contactEmailError: form.formErrors.contactEmail,
                }}
                payout={{
                  bankName: form.bankName,
                  onBankNameChange: (val) => {
                    form.setBankName(val);
                    form.clearFieldError('bankName');
                  },
                  bankNameError: form.formErrors.bankName,
                  bankHolder: form.bankHolder,
                  onBankHolderChange: (val) => {
                    form.setBankHolder(val);
                    form.clearFieldError('bankHolder');
                  },
                  bankHolderError: form.formErrors.bankHolder,
                  bankAccountNumber: form.bankAccountNumber,
                  onBankAccountNumberChange: (val) => {
                    form.setBankAccountNumber(val);
                    form.clearFieldError('bankAccountNumber');
                  },
                  bankAccountNumberError: form.formErrors.bankAccountNumber,
                }}
                submitError={actions.submitError}
                errorBannerRef={actions.errorBannerRef}
                isPending={actions.applyMutation.isPending}
                disabled={!canSubmit}
                submitHint={submitHint}
                onSubmit={handleFormSubmit}
              />
            </div>
          </RentalBoard>
        )}

      {refundDialog && appData && (
        <RentalRefundDialog
          key={appData.id}
          mode={refundDialog}
          application={appData}
          additional={additional}
          onClose={() => setRefundDialog(null)}
          onSubmit={async (payload) => {
            const base = `/member/kiosk-applications/${appData.id}`;
            const queryKey = ['current-kiosk-application', sessionData?.id];
            if (refundDialog === 'cancel') {
              const updated = await request<KioskApplicationResponse>(`${base}/cancel`, payload);
              await queryClient.cancelQueries({ queryKey });
              queryClient.setQueryData(queryKey, updated);
            } else {
              await request<void>(`${base}/refund/bank-details`, payload);
              setSavedRefundApplicationId(appData.id);
            }
            setRefundDialog(null);
            void queryClient.invalidateQueries({ queryKey });
          }}
        />
      )}
    </main>
  );
}

export default function CustomerKioskOnboarding() {
  const session = useQuery(sessionQuery);
  return (
    <CustomerKioskContent
      key={session.data?.id || 'guest'}
      sessionData={session.data}
      isPending={session.isPending}
    />
  );
}
