'use client';

import { RefundProfilePreview } from './components/RefundProfilePreview';
import { LeaseBody } from './components/LeaseReview';
import { rentalContract as contract } from '../kiosk-rentals/lease-v1';
import '../rental-board.css';
import { rentalBoardQuery } from '../kiosk-rentals/rental-board.api';
import Link from 'next/link';
import PayosCheckout from '@/shared/components/PayosCheckout';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Boxes, Button, CircleAlert, Clock, Info, MapPin, Phone, RefreshCw } from '@florabot/ui';
import { ApiError, queryClient, request, sessionQuery, type Session } from '@/shared/lib/api';
import { ApplicationStatusPanel } from './components/ApplicationStatusPanel';
import { ConfirmDialog, Modal } from '@/shared/components/Modal';
import { RentalRefundDialog } from './components/RentalRefundDialog';
import { KioskApplicationForm } from './components/KioskApplicationForm';
import { isRentalAddressInArea, RentalAddressPicker } from './components/RentalAddressPicker';
import { rentalMoney } from '../kiosk-pricing/kiosk-pricing';
import type { KioskApplicationResponse } from '../installations/installations.types';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { TerminalApplicationPanel } from './components/TerminalApplicationPanel';
import { useKioskApplication } from './hooks/useKioskApplication';
import { useKioskApplicationActions } from './hooks/useKioskApplicationActions';
import { useKioskApplicationForm } from './hooks/useKioskApplicationForm';
import { hidePreviousRental } from './previous-application';
import './styles/onboarding.css';

function SlotHelp({ id, walkIn, preorder }: { id: string; walkIn: number; preorder: number }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <span
      ref={root}
      className="rental-slot-help"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label="Giải thích cách chia ô"
        aria-describedby={open ? id : undefined}
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
      >
        <Info size={16} aria-hidden="true" />
      </button>
      {open && (
        <span id={id} role="tooltip">
          <span>
            <strong>{walkIn} ô bán tại chỗ</strong> — Shop nạp hoa sẵn để khách mua và nhận ngay tại
            kiosk.
          </span>
          <span>
            <strong>{preorder} ô đặt trước</strong> — Shop nạp hoa theo đơn để khách đến nhận đúng
            lịch.
          </span>
          <span>
            Sau khi nhận tủ, shop có thể đổi mục đích sử dụng của ô trống khi đủ điều kiện.
          </span>
        </span>
      )}
    </span>
  );
}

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

  const [address, setAddress] = useState('');
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [confirmCancelWaiting, setConfirmCancelWaiting] = useState(false);
  const [desiredName, setDesiredName] = useState('');
  const [rentalPhone, setRentalPhone] = useState('');
  const [areaId, setAreaId] = useState('');
  const areas = board.data?.areas ?? [];
  const area = areas.find((a) => a.id === areaId);
  const regional = board.data?.regional;
  const addressPicker = (
    <RentalAddressPicker
      key={area?.id}
      address={address}
      areaName={regional ? area?.name : undefined}
      onChange={(value, point) => {
        setAddress(value);
        setPin(point ?? null);
      }}
    />
  );
  const offers = {
    ...board,
    data: board.data?.types
      ?.filter((t) => t.enabled && (!regional || !!area))
      .map((t) => ({
        ...t,
        available: regional ? (area?.stock[t.id] ?? 0) : t.available,
        totalSlots: t.slots,
        annualRentalPrice: t.fee,
        code: t.id,
        address: t.description ?? '',
        walkInSlots: Math.floor(t.slots / 2),
        preorderSlots: Math.ceil(t.slots / 2),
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
  const selected = offers.data?.find(
    (offer) => offer.id === selectedKioskId && offer.available > 0,
  );
  const form = useKioskApplicationForm(additional);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const shopName = additional ? appData?.shopName || sessionData?.name || '' : form.shopName;
  const contact = (additional ? rentalPhone : form.phone).trim();
  const offerTerms = selected
    ? JSON.stringify([
        sessionData?.id,
        contract,
        area?.id,
        selected.id,
        selected.name,
        selected.fee,
        selected.slots,
        selected.walkInSlots,
        shopName.trim(),
        contact,
        desiredName.trim(),
        address.trim(),
        pin?.latitude,
        pin?.longitude,
      ])
    : null;
  const agreed = !!offerTerms && acceptedOffer === offerTerms;
  const addressReady = Boolean(
    pin && (!regional || (area && isRentalAddressInArea(address, area.name))),
  );
  const reviewDisabled =
    offers.isError || offers.isFetching || rentalRequest.isPending || !selected?.available;
  const canSubmit = Boolean(
    addressReady &&
    !offers.isError &&
    !offers.isFetching &&
    selected &&
    selected.available > 0 &&
    agreed,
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
      areaId: area?.id,
      contractAccepted: agreed,
      contractVersion: contract.version,
      typeName: selected.name,
      fee: selected.fee,
      slots: selected.slots,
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
              !appData.bankAccountSuffix ? () => window.location.assign('/ho-so') : undefined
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
                const application = updated.data?.find((row) => row.id === appData.id);
                return Boolean(application && application.status !== 'AWAITING_PAYMENT');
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
          !(additional && !applicationId && hidePreviousRental(appData)) && (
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
                <RefundProfilePreview
                  variant="card"
                  title="Tài khoản nhận hoàn phí"
                  className="lease-pending-refund"
                />
                {rentalRequest.isError && <p role="alert">{rentalRequest.error.message}</p>}
                <div className="lease-pending-actions">
                  <p>Quản lý sẽ xác nhận tủ và giá thuê trước khi bạn thanh toán.</p>
                  <Button
                    variant="outline"
                    disabled={rentalRequest.isPending}
                    onClick={() => setConfirmCancelWaiting(true)}
                  >
                    {rentalRequest.isPending ? 'Đang hủy…' : 'Hủy yêu cầu'}
                  </Button>
                </div>
                <ConfirmDialog
                  open={confirmCancelWaiting}
                  title="Hủy yêu cầu thuê kiosk?"
                  description="Yêu cầu đang chờ duyệt sẽ bị hủy. Bạn có thể gửi lại yêu cầu mới bất cứ lúc nào."
                  confirmLabel="Hủy yêu cầu"
                  variant="danger"
                  pending={rentalRequest.isPending}
                  onCancel={() => setConfirmCancelWaiting(false)}
                  onConfirm={() =>
                    rentalRequest.mutate(
                      { action: 'cancel', id: waitingRequest.id },
                      { onSettled: () => setConfirmCancelWaiting(false) },
                    )
                  }
                />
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
                        <p>
                          {regional && !area
                            ? 'Chọn khu vực kho để xem loại tủ và số lượng còn lại.'
                            : 'Giá thuê cả tủ trong 12 tháng. Hệ thống tự chia ô khi đăng ký.'}
                        </p>
                      </div>
                    </div>
                    {regional && (
                      <div className="kiosk-form-field">
                        <label htmlFor="rental-area">Khu vực kho tủ</label>
                        <select
                          id="rental-area"
                          disabled={rentalRequest.isPending || !areas.length}
                          required
                          value={area?.id ?? ''}
                          onChange={(e) => {
                            setAreaId(e.target.value);
                            setSelectedKioskId('');
                            setAcceptedOffer(null);
                            setAddress('');
                            setPin(null);
                          }}
                        >
                          <option value="">Chọn khu vực kho tủ</option>
                          {areas.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                        {!areas.length && <small>Chưa có khu vực nhận hồ sơ.</small>}
                        {area && offers.isSuccess && (
                          <small role="status">
                            {offers.data?.some((offer) => offer.available > 0)
                              ? `${area.name} còn ${offers.data.reduce((count, offer) => count + offer.available, 0)} tủ. Quản lý sẽ chọn tủ cụ thể khi duyệt hồ sơ.`
                              : 'Khu vực này đã hết tủ. Vui lòng chọn khu vực kho khác.'}
                          </small>
                        )}
                      </div>
                    )}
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
                    {offers.isSuccess && !regional && !(offers.data?.length ?? 0) && (
                      <p role="status">Hiện chưa có tủ mở cho thuê.</p>
                    )}
                    {offers.isSuccess && (offers.data?.length ?? 0) > 0 && (
                      <fieldset className="rental-offer-list">
                        <legend className="sr-only">Tủ đang mở cho thuê</legend>
                        {(offers.data ?? []).map((offer) => {
                          const soldOut = offer.available < 1;
                          const inputId = `rental-offer-${offer.id}`;
                          return (
                            <div
                              className={soldOut ? 'rental-offer is-sold-out' : 'rental-offer'}
                              key={offer.id}
                            >
                              <input
                                id={inputId}
                                type="radio"
                                aria-label={`Chọn loại tủ ${offer.name}`}
                                aria-describedby={`${inputId}-slots ${inputId}-stock`}
                                name="rental-kiosk"
                                value={offer.id}
                                checked={offer.id === selected?.id}
                                disabled={rentalRequest.isPending || soldOut}
                                onChange={() => {
                                  setSelectedKioskId(offer.id);
                                  setAcceptedOffer(null);
                                }}
                              />
                              <span className="rental-offer-details">
                                <label className="rental-offer-name" htmlFor={inputId}>
                                  {offer.name}
                                </label>
                                <span className="rental-offer-slots">
                                  <span id={`${inputId}-slots`}>Sức chứa {offer.totalSlots} ô</span>
                                  <SlotHelp
                                    id={`${inputId}-help`}
                                    walkIn={offer.walkInSlots}
                                    preorder={offer.preorderSlots}
                                  />
                                </span>
                                {offer.address && (
                                  <span className="rental-offer-address">{offer.address}</span>
                                )}
                              </span>
                              <span className="rental-offer-price">
                                <strong>
                                  {rentalMoney(offer.annualRentalPrice)} <small>/ năm</small>
                                </strong>
                                <span id={`${inputId}-stock`} className="rental-offer-stock">
                                  {soldOut ? 'Hết tủ' : `Còn ${offer.available} tủ`}
                                </span>
                              </span>
                            </div>
                          );
                        })}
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
                            placeholder="Ví dụ: Kiosk Nguyễn Huệ"
                            value={desiredName}
                            onChange={(e) => setDesiredName(e.target.value)}
                            maxLength={100}
                            pattern=".*\S.*"
                            minLength={2}
                          />
                        </div>
                        {selected ? (
                          addressPicker
                        ) : (
                          <div className="kiosk-form-field">
                            <label htmlFor="rental-address-locked">Địa chỉ muốn lắp</label>
                            <input
                              id="rental-address-locked"
                              disabled
                              placeholder="Chọn loại tủ để tìm địa chỉ"
                            />
                          </div>
                        )}
                        {additional && (
                          <div className="kiosk-form-field">
                            <label htmlFor="rental-phone">Điện thoại liên hệ</label>
                            <input
                              id="rental-phone"
                              placeholder="0901234567"
                              type="tel"
                              value={rentalPhone}
                              onChange={(e) => setRentalPhone(e.target.value)}
                              pattern="(0|\+84)[35789][0-9]{8}"
                              title="Ví dụ 0901234567 hoặc +84901234567"
                              required
                            />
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
                                Mặc định {selected.walkInSlots} ô bán tại chỗ ·{' '}
                                {selected.preorderSlots} ô đặt trước. Sau khi nhận tủ, chủ shop có
                                thể tự đổi loại ô trống.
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
                        <div className="rental-consent">
                          <label>
                            <input
                              type="checkbox"
                              checked={agreed}
                              disabled={reviewDisabled}
                              required
                              onChange={() =>
                                agreed ? setAcceptedOffer(null) : setReviewing(offerTerms)
                              }
                            />
                            <span>Tôi đã đọc và đồng ý với hợp đồng thuê kiosk.</span>
                          </label>
                          <button
                            type="button"
                            className="lease-contract-link"
                            aria-haspopup="dialog"
                            disabled={reviewDisabled}
                            onClick={() => setReviewing(offerTerms)}
                          >
                            Xem hợp đồng
                          </button>
                        </div>
                      )}
                      {acceptedOffer && offerTerms && acceptedOffer !== offerTerms && (
                        <p role="alert" className="lease-review-alert">
                          Thông tin thuê đã thay đổi. Vui lòng xác nhận lại hợp đồng.
                        </p>
                      )}
                    </div>
                  }
                  shopInfo={{
                    shopName,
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
      {reviewing && selected && (
        <Modal
          open
          className="lease-contract-dialog"
          title="Hợp đồng thuê kiosk"
          onClose={() => setReviewing(null)}
        >
          <div className="lease-contract">
            <LeaseBody
              shopName={shopName}
              contact={contact}
              desiredName={desiredName}
              address={address}
              selected={selected}
            />
            {reviewing !== offerTerms && (
              <p role="alert">
                Thông tin thuê đã thay đổi. Hãy đóng và mở lại hợp đồng để kiểm tra.
              </p>
            )}
            <div className="lease-contract-actions">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAcceptedOffer(null);
                  setReviewing(null);
                }}
              >
                Không đồng ý
              </Button>
              <Button
                type="button"
                disabled={reviewDisabled || reviewing !== offerTerms}
                onClick={() => {
                  setAcceptedOffer(reviewing);
                  setReviewing(null);
                }}
              >
                Đồng ý và xác nhận
              </Button>
            </div>
          </div>
        </Modal>
      )}{' '}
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
            queryClient.setQueryData<KioskApplicationResponse[]>(queryKey, (rows = []) => [
              updated,
              ...rows.filter((row) => row.id !== updated.id),
            ]);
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
