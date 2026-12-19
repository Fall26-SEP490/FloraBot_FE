'use client';

import { rentalBoardQuery } from '../kiosk-rentals/rental-board.api';
import Link from 'next/link';
import PayosCheckout from '@/shared/components/PayosCheckout';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Boxes, Button, CircleAlert, Clock, MapPin, Phone, RefreshCw } from '@florabot/ui';
import { ApiError, queryClient, request, sessionQuery, type Session } from '@/shared/lib/api';
import { ApplicationStatusPanel } from './components/ApplicationStatusPanel';
import { RentalRefundDialog } from './components/RentalRefundDialog';
import { KioskApplicationForm } from './components/KioskApplicationForm';
import { RentalAddressPicker } from './components/RentalAddressPicker';
import { rentalMoney } from '../kiosk-pricing/kiosk-pricing';
import type { KioskApplicationResponse } from '../installations/installations.types';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { TerminalApplicationPanel } from './components/TerminalApplicationPanel';
import { useKioskApplication } from './hooks/useKioskApplication';
import { useKioskApplicationActions } from './hooks/useKioskApplicationActions';
import { useKioskApplicationForm } from './hooks/useKioskApplicationForm';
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
  const [cancelledId, setCancelledId] = useState<string | null>(null);
  const [selectedKioskId, setSelectedKioskId] = useState('');
  const [acceptedOffer, setAcceptedOffer] = useState<string | null>(null);
  const board = useQuery({
    ...rentalBoardQuery(sessionData?.id ?? ''),
    enabled: !!sessionData && !applicationId && !hasActiveApplication,
  });
  const [walk, setWalk] = useState(0);
  const [address, setAddress] = useState('');
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [desiredName, setDesiredName] = useState('');
  const [rentalPhone, setRentalPhone] = useState('');
  const offers = {
    ...board,
    data: board.data?.types
      ?.filter((t) => t.enabled)
      .map((t) => ({
        ...t,
        totalSlots: t.slots,
        annualRentalPrice: t.fee,
        code: t.id,
        address: t.description ?? '',
        walkInSlots: Math.min(walk, t.slots),
        preorderSlots: t.slots - Math.min(walk, t.slots),
      })),
  };
  const latestRequest = board.data?.requests?.[0];
  const waitingRequest = board.data?.requests?.find((r) => r.state === 'WAITING');
  const rentalRequest = useMutation({
    mutationFn: (body: Record<string, unknown>) => request('/kiosk-rentals', body),
    onSuccess: async () => {
      setAcceptedOffer(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['rental-board', sessionData?.id] }),
        queryClient.invalidateQueries({ queryKey: ['current-kiosk-application', sessionData?.id] }),
      ]);
    },
  });
  const selected = offers.data?.find((offer) => offer.id === selectedKioskId);
  const offerTerms = selected
    ? JSON.stringify([selected.id, selected.fee, selected.slots, selected.walkInSlots])
    : null;
  const form = useKioskApplicationForm(additional);
  const canSubmit = Boolean(
    pin &&
    !offers.isError &&
    !offers.isFetching &&
    selected &&
    selected.available > 0 &&
    offerTerms &&
    acceptedOffer === offerTerms,
  );
  const submitHint = !selected ? 'Chọn một loại tủ để tiếp tục.' : undefined;
  const [refundDialog, setRefundDialog] = useState<'cancel' | null>(null);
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
    if (!canSubmit || !selected || rentalRequest.isPending) return;
    const payload = form.validateAndGetPayload(selected.id);
    if (!payload || !e.currentTarget.reportValidity()) return;
    const phone = (additional ? rentalPhone : payload.phone).trim().replace(/^\+84/, '0');
    rentalRequest.mutate({
      action: 'request',
      id: selected.id,
      name: desiredName.trim(),
      address: address.trim(),
      lat: pin?.latitude,
      lng: pin?.longitude,
      phone,
      walk: selected.walkInSlots,
      ...(!additional
        ? {
            shop: payload.shopName,
            email: payload.contactEmail,
            bank: payload.bankName,
            holder: payload.bankHolder,
            account: payload.bankAccountNumber,
          }
        : {}),
    });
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
  const showRentalTabs = !additional && !applicationId && appData?.status === 'CANCELLED';
  const showCancelled = showRentalTabs && cancelledId === appData.id;

  return (
    <main
      id="main"
      className={
        showRentalTabs ? 'kiosk-onboarding-container lease-tabbed' : 'kiosk-onboarding-container'
      }
    >
      <header
        hidden={showRentalTabs}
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

      {showRentalTabs && (
        <div className="lease-customer-tabs" role="group" aria-label="Hồ sơ thuê kiosk">
          <button type="button" aria-pressed={!showCancelled} onClick={() => setCancelledId(null)}>
            {waitingRequest ? 'Yêu cầu hiện tại' : 'Đăng ký thuê'}
          </button>
          <button
            type="button"
            aria-pressed={showCancelled}
            onClick={() => setCancelledId(appData.id)}
          >
            Hồ sơ đã hủy
          </button>
        </div>
      )}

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
            onEditRefundDestination={
              additional ? () => window.location.assign('/ho-so') : undefined
            }
            reconcileNotice={actions.reconcileNotice}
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
        {isTerminalStatus &&
          appData &&
          (!showRentalTabs || showCancelled) &&
          !(additional && !applicationId && appData.status === 'REFUNDED') && (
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
          <div hidden={showCancelled} className="lease-registration-content">
            {!waitingRequest && latestRequest?.state === 'REJECTED' && (
              <section className="kiosk-packages-section" role="status">
                <h2>Yêu cầu thuê {latestRequest.typeName} chưa được duyệt</h2>
                {latestRequest.reason && <p>Lý do từ quản lý: {latestRequest.reason}</p>}
                <p>Bạn có thể điều chỉnh thông tin và gửi lại yêu cầu bên dưới.</p>
              </section>
            )}
            {!waitingRequest && latestRequest?.state === 'EXPIRED' && (
              <p className="kiosk-packages-section" role="status">
                Đã hết 24 giờ giữ tủ {latestRequest.typeName}. Hãy chọn lại loại tủ nếu bạn vẫn muốn
                thuê.
              </p>
            )}
            {waitingRequest ? (
              <section
                className="kiosk-packages-section lease-pending"
                aria-label="Yêu cầu thuê đang chờ duyệt"
              >
                <div className="lease-pending-heading">
                  <h2>{waitingRequest.name?.trim() || waitingRequest.typeName}</h2>
                  <span>
                    <Clock size={15} aria-hidden="true" /> Chờ duyệt
                  </span>
                </div>
                <dl className="lease-pending-details">
                  <div>
                    <dt>
                      <MapPin size={16} aria-hidden="true" /> Địa chỉ lắp đặt
                    </dt>
                    <dd>{waitingRequest.address}</dd>
                  </div>
                  <div>
                    <dt>
                      <Phone size={16} aria-hidden="true" /> Điện thoại
                    </dt>
                    <dd>{waitingRequest.phone}</dd>
                  </div>
                  <div>
                    <dt>
                      <Boxes size={16} aria-hidden="true" /> Cấu hình tủ
                    </dt>
                    <dd>
                      {waitingRequest.name?.trim() &&
                        waitingRequest.name.trim() !== waitingRequest.typeName && (
                          <strong>{waitingRequest.typeName}</strong>
                        )}
                      {waitingRequest.walk} ô bán tại chỗ
                    </dd>
                  </div>
                </dl>
                {rentalRequest.isError && <p role="alert">{rentalRequest.error.message}</p>}
                <div className="lease-pending-actions">
                  <p>Quản lý sẽ xác nhận tủ và giá thuê trước khi bạn thanh toán.</p>
                  <Button
                    variant="outline"
                    disabled={rentalRequest.isPending}
                    onClick={() => {
                      if (window.confirm('Hủy yêu cầu thuê này?'))
                        rentalRequest.mutate({ action: 'cancel', id: waitingRequest.id });
                    }}
                  >
                    {rentalRequest.isPending ? 'Đang hủy…' : 'Hủy yêu cầu'}
                  </Button>
                </div>
              </section>
            ) : (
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
                        <h2 id="slot-demand-heading">Chọn loại tủ thuê</h2>
                        <p>Giá thuê cả tủ trong 12 tháng. Bạn chọn cách chia ô khi gửi yêu cầu.</p>
                      </div>
                    </div>
                    {offers.isPending && <p role="status">Đang tải kho tủ…</p>}
                    {offers.isError && (
                      <div role="alert">
                        <p>Chưa tải được kho tủ.</p>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => void offers.refetch()}
                        >
                          Thử lại
                        </Button>
                      </div>
                    )}
                    {offers.isSuccess && !(offers.data?.length ?? 0) && (
                      <p role="status">Hiện chưa có tủ mở cho thuê.</p>
                    )}
                    {offers.isSuccess && (offers.data?.length ?? 0) > 0 && (
                      <fieldset className="rental-offer-list">
                        <legend className="sr-only">Tủ đang mở cho thuê</legend>
                        {(offers.data ?? []).map((offer) => (
                          <label
                            className="rental-offer"
                            key={offer.id}
                            htmlFor={`rental-offer-${offer.id}`}
                          >
                            <input
                              id={`rental-offer-${offer.id}`}
                              type="radio"
                              aria-label={`Chọn loại tủ ${offer.name}`}
                              name="rental-kiosk"
                              value={offer.id}
                              checked={offer.id === selectedKioskId}
                              disabled={rentalRequest.isPending || offer.available < 1}
                              onChange={() => {
                                setSelectedKioskId(offer.id);
                                setAcceptedOffer(null);
                                setWalk(0);
                              }}
                            />
                            <span className="sr-only">Chọn loại tủ {offer.name}</span>
                            <span className="rental-offer-details">
                              <strong className="rental-offer-name">{offer.name}</strong>
                              <span className="rental-offer-address">{offer.address}</span>
                              <span className="rental-offer-slots">
                                {offer.totalSlots} ô tủ ·{' '}
                                {offer.available > 0 ? `Còn ${offer.available} tủ` : 'Hết hàng'}
                              </span>
                            </span>
                            <span className="rental-offer-price">
                              <strong>
                                {rentalMoney(offer.annualRentalPrice)} <small>/ năm</small>
                              </strong>
                            </span>
                          </label>
                        ))}
                      </fieldset>
                    )}
                    {selectedKioskId && !selected && offers.isSuccess && (
                      <p role="alert">
                        Loại tủ đã chọn không còn khả dụng. Vui lòng chọn loại khác.
                      </p>
                    )}
                  </section>

                  <aside className="kiosk-registration-guide" aria-label="Hướng dẫn đăng ký">
                    <h2>Sau khi gửi hồ sơ</h2>
                    <ol>
                      <li>
                        <strong>Duyệt yêu cầu & chốt giá</strong>
                      </li>
                      <li>
                        <strong>Thanh toán trong 24 giờ</strong>
                      </li>
                      <li>
                        <strong>Lắp đặt & bàn giao kiosk</strong>
                      </li>
                    </ol>
                  </aside>
                </div>
                <KioskApplicationForm
                  additional={additional}
                  rentalReview={
                    <div className="lease-review-summary">
                      <fieldset className="kiosk-form-group" disabled={rentalRequest.isPending}>
                        <legend>Thông tin lắp đặt</legend>
                        <div className="kiosk-form-field">
                          <label htmlFor="rental-desired-name">Tên tủ mong muốn</label>
                          <input
                            id="rental-desired-name"
                            value={desiredName}
                            onChange={(e) => setDesiredName(e.target.value)}
                            maxLength={100}
                            pattern=".*\S.*"
                            minLength={2}
                          />
                        </div>
                        <RentalAddressPicker
                          address={address}
                          onChange={(v, p) => {
                            setAddress(v);
                            setPin(p ?? null);
                          }}
                        />
                        {additional && (
                          <div className="kiosk-form-field">
                            <label htmlFor="rental-phone">Điện thoại</label>
                            <input
                              id="rental-phone"
                              type="tel"
                              value={rentalPhone}
                              onChange={(e) => setRentalPhone(e.target.value)}
                              pattern="(0|\+84)[35789][0-9]{8}"
                              title="Ví dụ 0901234567 hoặc +84901234567"
                              required
                            />
                          </div>
                        )}
                        {selected && (
                          <div className="kiosk-form-field">
                            <label htmlFor="rental-walk">Phân chia ô</label>
                            <select
                              id="rental-walk"
                              value={selected.walkInSlots}
                              onChange={(e) => {
                                setWalk(Number(e.target.value));
                                setAcceptedOffer(null);
                              }}
                            >
                              {Array.from({ length: selected.totalSlots + 1 }, (_, i) => (
                                <option key={i} value={i}>
                                  {i} bán sẵn · {selected.totalSlots - i} đặt trước
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </fieldset>

                      <dl className="lease-summary-dl">
                        {additional && (
                          <div className="lease-summary-row">
                            <dt>Cửa hàng</dt>
                            <dd>{appData?.shopName || sessionData?.name || 'Cửa hàng của bạn'}</dd>
                          </div>
                        )}
                        <div className="lease-summary-row">
                          <dt>Loại tủ đã chọn</dt>
                          <dd>
                            {selected ? (
                              <strong>{selected.name}</strong>
                            ) : (
                              <span className="lease-summary-muted">Chưa chọn loại tủ</span>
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
                            disabled={offers.isFetching || rentalRequest.isPending}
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
                  submitError={rentalRequest.isError ? rentalRequest.error.message : ''}
                  errorBannerRef={actions.errorBannerRef}
                  isPending={rentalRequest.isPending}
                  disabled={!canSubmit}
                  submitHint={submitHint}
                  onSubmit={handleFormSubmit}
                />
              </div>
            )}
          </div>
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
            const updated = await request<KioskApplicationResponse>(`${base}/cancel`, {
              reason: payload.reason,
            });
            await queryClient.cancelQueries({ queryKey });
            queryClient.setQueryData(queryKey, updated);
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
