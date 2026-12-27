'use client';

import { recentFirst } from '@/shared/lib/recent-first';
import { DirectRefund } from './DirectRefund';
import SlotSwitcher from '../inventory/SlotSwitcher';

import KioskFilter from '@/shared/components/KioskFilter';
import { matchesKiosk } from '@/shared/lib/kiosk-filter';
import { matchesTaskSearch, readAllTaskPages } from '../task-management/task-list.utils';
import SellerPagination from '@/shared/components/SellerPagination';
import RefreshRegion from '@/shared/components/RefreshRegion';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { Modal } from '@/shared/components/Modal';
import IconActionButton from '@/shared/components/IconActionButton';
import Select from '@/shared/components/Select';
import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import PayosCheckout from '@/shared/components/PayosCheckout';
import { validatePayosCheckoutUrl } from '@/shared/lib/payos-checkout';
import { useSearchParams } from 'next/navigation';
import { skipToken, useQuery } from '@tanstack/react-query';
import {
  Banknote,
  Button,
  ClipboardList,
  ChevronDown,
  Search,
  ArrowLeft,
  ArrowRight,
  Flower2,
  CircleAlert,
  X,
} from '@florabot/ui';
import { ApiError, queryClient, request, sessionQuery } from '@/shared/lib/api';
import type { components } from '../../../../../packages/contracts/src/generated/api';
import {
  canSendPreorderPickupOtp,
  isStorePickup,
  matchesOrderFilter,
  requestPickupElapsed,
  orderClosed,
  orderNextStep,
  orderStage,
  sellerOrderActionLabel,
  statusName,
  money,
  when,
} from './orders.utils';
import type { OrderFilter, Page, SendPreorderPickupOtpResponse, WebOrder } from './orders.types';
import styles from './seller-orders.module.css';
import customerStyles from './customer-orders.module.css';
import './admin-preorders.css';
import { fetchMemberHistory } from '../customer-account/customer-account.api';
import { CustomerPurchaseCard } from '../customer-account/CustomerPurchaseCard';
import type { CustomerHistoryItem } from '../customer-account/customer-account.types';
import { CustomerQuoteDetails, CustomerPaymentReturn } from './CustomerQuoteDetails';
import CustomerOrderSummary from './CustomerOrderSummary';
import { PreorderAccessories, PreorderPackingList } from './PreorderAccessories';
import accessoryStyles from './preorder-accessories.module.css';
import CustomerOrderChat from './CustomerOrderChat';
import {
  ORDER_FILTERS,
  orderReturnHref,
  readOrderScroll,
  rememberOrderView,
} from './order-navigation';
import ReceiptContextLink from '../receipts/components/ReceiptContextLink';
import { pickupWindow } from './pickup-window';
import { sellerQuotePickupBounds, sellerQuotePickupError } from './quote-pickup';
import PreorderLoadingButton from './PreorderLoadingButton';
import { usePreorderLoadingAccess } from './usePreorderLoadingAccess';
import AssignPreorderStock from './AssignPreorderStock';
import { readSellerQueue, sellerQueueKey, SELLER_RESULT_SIZE } from './seller-queue';
import { rememberPreorderPayment } from './payment-return';
import ProductThumbnail from '../product-management/components/ProductThumbnail';
import { CustomSelect } from '@/shared/components/CustomSelect';
import SellerOrderDrawer from './SellerOrderDrawer';
import SellerOrderChat from './SellerOrderChat';
import VietnamDateInput from '@/shared/components/VietnamDateInput';
import {
  displayVietnamDate,
  vietnamDateTime,
  vietnamDateTimeToUtc,
} from '@/shared/lib/vietnam-date';
import { fetchProducts } from '../product-management/product.api';

const sellerFilters: { value: OrderFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'attention', label: 'Cần xử lý' },
  { value: 'requested', label: 'Chờ báo giá' },
  { value: 'quoted', label: 'Chờ xác nhận' },
  { value: 'payment', label: 'Chờ thanh toán' },
  { value: 'preparing', label: 'Đang chuẩn bị' },
  { value: 'ready', label: 'Sẵn sàng' },
  { value: 'closed', label: 'Đã kết thúc' },
];
const memberFilters: { value: OrderFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'attention', label: 'Cần bạn xử lý' },
  { value: 'tracking', label: 'Đang theo dõi' },
  { value: 'ready', label: 'Sẵn sàng tại tủ' },
  { value: 'closed', label: 'Đã kết thúc' },
];

const memberReceiptStatuses = new Set([
  'PAID',
  'DISPENSING',
  'COMPLETED',
  'DISPENSE_FAILED',
  'DISPUTED',
  'REFUNDED',
]);
const pickupDate = (value: string) =>
  new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const pickupClock = (value: string) =>
  new Date(value).toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  });
const pickupDayKey = (value: string) =>
  new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const searchable = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLocaleLowerCase('vi-VN');

function kioskStatusLabel(status?: string): string {
  switch ((status ?? '').toUpperCase()) {
    case 'OFFLINE':
      return 'Ngoại tuyến';
    case 'MAINTENANCE':
      return 'Đang bảo trì';
    case 'DISABLED':
      return 'Ngưng hoạt động';
    case 'ONLINE':
      return 'Trực tuyến';
    default:
      return '';
  }
}

function OrderActions({
  row,
  base,
  mode,
  role,
  userId,
  page,
  filter,
  kioskStatus,
  onReload,
}: {
  row: WebOrder;
  base: string;
  mode: 'member' | 'seller' | 'admin';
  role?: string;
  userId?: string;
  page: number;
  filter: OrderFilter;
  kioskStatus?: string;
  onReload: () => Promise<WebOrder>;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const canQuote =
    mode === 'seller' &&
    row.state === 'REQUESTED' &&
    !row.orderStatus &&
    !requestPickupElapsed(row, now);
  const canCancel =
    !isStorePickup(row.state) &&
    (mode === 'seller'
      ? row.state === 'REQUESTED' && !row.orderStatus
      : mode === 'member' &&
        (!row.orderStatus
          ? row.state === 'REQUESTED' || row.state === 'QUOTED'
          : row.orderStatus === 'AWAITING_PAYMENT'));
  const [selectedAction, setAction] = useState<'quote' | 'fulfill' | 'cancel' | 'accept' | null>(
    null,
  );
  const action =
    (selectedAction === 'quote' && !canQuote) || (selectedAction === 'cancel' && !canCancel)
      ? null
      : selectedAction;
  const actionHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (mode === 'member' && action) actionHeading.current?.focus();
  }, [action, mode]);
  const [busy, setBusy] = useState(false);
  const uncertaintyKey = `florabot-web-order-uncertain:${base}:${row.id}`;
  const [uncertain, setUncertain] = useState(() => {
    try {
      return typeof window !== 'undefined' && sessionStorage.getItem(uncertaintyKey) === '1';
    } catch {
      return false;
    }
  });
  const [paymentLink, setPaymentLink] = useState<
    components['schemas']['PaymentLinkResponse'] | null
  >(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [hadPaymentLink, setHadPaymentLink] = useState(false);
  const [loadingPayment, setLoadingPayment] = useState(false);
  const paymentResult = useRef<HTMLDivElement>(null);
  const [checking, setChecking] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState('');
  const [chatError, setChatError] = useState('');
  const assignmentKey = ['preorder-assignment', row.sellerId, row.id];
  const { data: taskId } = useQuery<string | null>({
    queryKey: assignmentKey,
    queryFn: skipToken,
    gcTime: 60 * 60 * 1000,
  });
  const assignment = useQuery({
    queryKey: ['staff-tasks', 'preorder-status', row.sellerId, taskId],
    queryFn: () => request<{ status?: string }>(`/sellers/${row.sellerId}/staff-tasks/${taskId}`),
    enabled: mode === 'seller' && !!taskId && !row.ready && row.orderStatus === 'PAID',
    retry: false,
    refetchInterval: 30000,
  });
  const assigned = !!taskId && assignment.data?.status !== 'CANCELLED';
  const [notice, setNotice] = useState('');
  const [priceDraft, setPriceDraft] = useState<string | null>(null);
  const [quoteQuantities, setQuoteQuantities] = useState<Record<string, number>>({});
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string | undefined>>({});
  const requestedAccessories = row.requestedAccessories ?? [];
  const [unavailableQuote, setUnavailableQuote] = useState<WebOrder['quoteVersion'] | null>(null);
  const accessoryStockBlocked =
    unavailableQuote !== null && unavailableQuote === (row.quoteVersion ?? 0);
  const [note, setNote] = useState('');
  const [reject, setReject] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const editingQuote = mode === 'seller' && action === 'quote' && !reject;
  const accessoriesChanged = requestedAccessories.some(
    (item) => (quoteQuantities[item.accessoryId] ?? 0) !== Number(item.quantity),
  );
  const products = useQuery({
    queryKey: ['products', row.sellerId],
    queryFn: fetchProducts,
    enabled: editingQuote && row.quotedFlowerPrice == null && row.quotedPrice == null,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const accessoryCatalog = useQuery({
    queryKey: ['seller-accessories', row.sellerId, 'ALL'],
    queryFn: () =>
      request<components['schemas']['SellerAccessoryResponse'][]>(
        `/sellers/${row.sellerId}/accessories?scope=ALL`,
      ),
    enabled: editingQuote && requestedAccessories.length > 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const sample = Array.isArray(products.data)
    ? products.data.find((item) => item.id === row.productId)?.price
    : undefined;
  const price = priceDraft ?? (sample != null && Number(sample) > 0 ? String(sample) : '');
  const accessoryCatalogVerified =
    accessoryCatalog.isSuccess && Array.isArray(accessoryCatalog.data);
  const catalogItems = Array.isArray(accessoryCatalog.data) ? accessoryCatalog.data : [];
  const accessoryLines = requestedAccessories.map((item) => {
    const quantity = quoteQuantities[item.accessoryId] ?? 0;
    // Older requests can still reference accessories attached to their original pickup kiosk.
    const current = catalogItems.find(
      (entry) =>
        entry.id === item.accessoryId && (entry.kioskId === null || entry.kioskId === row.kioskId),
    );
    const unitPrice = current?.status === 'ACTIVE' ? Number(current.price) : NaN;
    const stock = current?.status === 'ACTIVE' ? Number(current.stockQuantity) : 0;
    const available = accessoryCatalogVerified
      ? Number.isSafeInteger(stock) && stock > 0
        ? stock
        : 0
      : null;
    const maxQuantity = available ?? Number(item.quantity);
    const draft = quantityDrafts[item.accessoryId];
    const invalidQuantity =
      draft !== undefined &&
      (!Number.isSafeInteger(Number(draft)) || Number(draft) < 1 || Number(draft) > maxQuantity);
    return {
      ...item,
      accepted: quantity,
      available,
      maxQuantity,
      invalidQuantity,
      lineTotal:
        quantity === 0
          ? 0
          : Number.isSafeInteger(unitPrice) && unitPrice > 0
            ? unitPrice * quantity
            : null,
      stockIssue: available !== null && quantity > available,
    };
  });
  const accessoryStockIssue = accessoryLines.some((item) => item.stockIssue);
  const accessoryVerificationNeeded = accessoryLines.some(
    (item) => item.accepted > 0 && (!accessoryCatalogVerified || item.lineTotal === null),
  );
  const invalidAccessoryQuantity = accessoryLines.some((item) => item.invalidQuantity);
  const quoteBlocked =
    editingQuote &&
    (accessoryStockIssue || accessoryVerificationNeeded || invalidAccessoryQuantity);
  const accessoryTotal =
    accessoryStockIssue || accessoryVerificationNeeded || invalidAccessoryQuantity
      ? null
      : accessoryLines.reduce((sum, item) => sum + (item.lineTotal ?? 0), 0);
  const projectedTotal =
    price.trim() && Number(price) > 0 && accessoryTotal !== null
      ? Number(price) + accessoryTotal
      : null;
  const editableAccessories = accessoryLines.filter((item) => item.maxQuantity > 0);
  const [pickup, setPickup] = useState(() => vietnamDateTime(row.pickupAt));
  const quotePickupError = editingQuote ? sellerQuotePickupError(pickup, now) : null;
  const quotePickupBounds = sellerQuotePickupBounds(now);
  const [slot, setSlot] = useState('');
  const {
    setAccess: setLoadingAccess,
    expired: loadingAccessExpired,
    loadingAccessId,
    getCurrentAccessId,
  } = usePreorderLoadingAccess();
  const [fulfillStep, setFulfillStep] = useState<1 | 2>(1);
  const [fulfillMode, setFulfillMode] = useState<'SELF' | 'STAFF'>('SELF');
  const [confirm, setConfirm] = useState(false);
  function changeQuoteQuantity(accessoryId: string, quantity: number) {
    setQuantityDrafts((current) => ({ ...current, [accessoryId]: undefined }));
    setQuoteQuantities((current) => ({ ...current, [accessoryId]: quantity }));
    setConfirm(false);
    setError('');
  }
  const [reviewedQuote, setReviewedQuote] = useState<{
    price: number | null;
    pickupAt: string;
    note: string | null;
    quoteVersion?: number | string;
  } | null>(null);
  const reviewedQuoteChanged = Boolean(
    reviewedQuote &&
    (reviewedQuote.price !== row.quotedPrice ||
      reviewedQuote.pickupAt !== row.pickupAt ||
      reviewedQuote.note !== row.quoteNote ||
      reviewedQuote.quoteVersion !== row.quoteVersion),
  );
  const [otpSending, setOtpSending] = useState(false);
  const otpSendingRef = useRef(false);
  const [otpHasSent, setOtpHasSent] = useState(false);
  const [otpCooldownUntil, setOtpCooldownUntil] = useState<number | null>(null);
  const otpRemainingSeconds =
    otpCooldownUntil && otpCooldownUntil > now ? Math.ceil((otpCooldownUntil - now) / 1000) : 0;

  async function sendPickupOtp() {
    if (otpSendingRef.current || busy || uncertain || otpRemainingSeconds > 0) return;
    otpSendingRef.current = true;
    setOtpSending(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/me/preorders/${encodeURIComponent(row.id)}/pickup-otp`, {
        method: 'POST',
        credentials: 'include',
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await response.json().catch(() => ({}))) as Partial<
        SendPreorderPickupOtpResponse & {
          detail?: string;
          title?: string;
          message?: string;
        }
      >;

      if (!response.ok) {
        const serverDetail = data.detail || data.title || data.message;
        if (response.status === 401) {
          setError(
            serverDetail ||
              'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng kiểm tra phiên đăng nhập và đăng nhập lại.',
          );
        } else if (response.status === 403) {
          setError(
            serverDetail ||
              'Chỉ Chủ shop (Seller) sở hữu đơn mới được gửi mã nhận hoa. Vui lòng kiểm tra quyền truy cập và phiên đăng nhập.',
          );
        } else if (response.status === 404) {
          setError(serverDetail || 'Không tìm thấy đơn đặt trước thuộc shop của bạn.');
        } else if (response.status === 409) {
          setError(
            serverDetail ||
              'Trạng thái đơn đặt trước đã thay đổi. Đang tải lại trạng thái mới nhất từ máy chủ.',
          );
          await queryClient.invalidateQueries({ queryKey: ['web-orders'] });
        } else if (response.status === 429) {
          if (typeof data.resendAfterSeconds === 'number' && data.resendAfterSeconds > 0) {
            setOtpCooldownUntil(Date.now() + data.resendAfterSeconds * 1000);
          }
          setError(
            serverDetail || 'Bạn đã gửi mã quá giới hạn cho phép. Vui lòng chờ trước khi gửi lại.',
          );
        } else if (response.status === 503 || response.status >= 500) {
          setError(
            serverDetail ||
              'Chưa xác nhận gửi mã thành công do dịch vụ tạm thời gián đoạn. Hệ thống không tự gửi lại; vui lòng kiểm tra trước khi bấm gửi lại.',
          );
        } else {
          setError(serverDetail || `Gửi mã thất bại (${response.status}).`);
        }
        return;
      }

      const masked = data.recipientMasked || 'email đăng nhập của khách';
      const cooldownSec =
        typeof data.resendAfterSeconds === 'number' && data.resendAfterSeconds > 0
          ? data.resendAfterSeconds
          : 60;
      setOtpHasSent(true);
      setOtpCooldownUntil(Date.now() + cooldownSec * 1000);
      setNotice(`Đã gửi mã nhận hoa tới ${masked}. Khách vui lòng kiểm tra hộp thư và thư rác.`);
    } catch {
      setError(
        'Chưa xác nhận gửi mã thành công do lỗi kết nối mạng. Hệ thống không tự gửi lại; vui lòng kiểm tra trước khi thử lại.',
      );
    } finally {
      otpSendingRef.current = false;
      setOtpSending(false);
    }
  }
  const quoteExpired = Boolean(row.quoteExpiresAt && new Date(row.quoteExpiresAt).getTime() <= now);
  const paymentExpired = Boolean(row.payBefore && new Date(row.payBefore).getTime() <= now);
  const showingPayment = mode === 'member' && paymentOpen && row.orderStatus === 'AWAITING_PAYMENT';
  const paymentWasOpen = useRef(false);
  useEffect(() => {
    if (paymentWasOpen.current && !showingPayment && paymentOpen)
      paymentResult.current?.focus({ preventScroll: true });
    paymentWasOpen.current = showingPayment;
  }, [showingPayment, paymentOpen]);
  const hasQuotedPrice = row.quotedPrice != null && Number.isFinite(row.quotedPrice);
  const slots = useQuery({
    queryKey: ['seller-kiosk-slots', row.sellerId, row.kioskId],
    queryFn: () =>
      request<(components['schemas']['SellerSlotResponse'] & { zone?: string | null })[]>(
        `/me/kiosks/${row.kioskId}/slots`,
      ),
    enabled: action === 'fulfill' && Boolean(row.kioskId),
  });
  const emptyPreorderSlots =
    slots.data?.filter(
      (item) =>
        item.kioskId === row.kioskId &&
        item.zone === 'PREORDER' &&
        item.status === 'RENTED_EMPTY' &&
        !item.bouquetId &&
        !item.inventoryTask,
    ) ?? [];
  const fulfillSlots = emptyPreorderSlots.filter((item) => item.sensorReady);
  async function send(kind: string, body: unknown) {
    if (mode === 'admin') return;
    if (sending.current || uncertain) return;
    if (kind === 'quote' && !reject && requestPickupElapsed(row)) {
      setError('Lịch nhận đã qua. Hãy thống nhất lịch mới với khách và gửi lại yêu cầu.');
      return;
    }
    if (mode === 'seller' && kind === 'quote' && !reject) {
      const pickupError = sellerQuotePickupError(pickup, Date.now());
      if (pickupError) {
        setError(pickupError);
        setConfirm(false);
        return;
      }
    }
    if (
      mode === 'member' &&
      kind === 'accept' &&
      (!hasQuotedPrice ||
        accessoryStockBlocked ||
        reviewedQuoteChanged ||
        (row.quoteExpiresAt && new Date(row.quoteExpiresAt).getTime() <= Date.now()))
    ) {
      setError(
        'Báo giá đã hết hạn hoặc chưa có số tiền hợp lệ. Làm mới đơn và liên hệ shop để kiểm tra.',
      );
      return;
    }
    if (
      mode === 'member' &&
      kind === 'payment-link' &&
      row.payBefore &&
      new Date(row.payBefore).getTime() <= Date.now()
    ) {
      setError('Đã hết hạn thanh toán. Làm mới để kiểm tra trạng thái của đơn.');
      return;
    }
    sending.current = true;
    setBusy(true);
    if (kind === 'payment-link') {
      setPaymentOpen(true);
      setLoadingPayment(true);
      setPaymentLink(null);
    }
    setError('');
    setNotice('');
    try {
      const result = await request<components['schemas']['PaymentLinkResponse']>(
        `${base}/${row.id}/${kind}`,
        body,
      );
      if (kind === 'payment-link') {
        const validation = validatePayosCheckoutUrl(result.checkoutUrl || '');
        const amount = Number(result.amount);
        const orderCode = Number(result.orderCode);
        if (
          !validation.valid ||
          !validation.url ||
          !Number.isSafeInteger(amount) ||
          amount <= 0 ||
          !Number.isSafeInteger(orderCode) ||
          orderCode <= 0
        )
          throw new Error('Liên kết thanh toán không hợp lệ.');
        rememberPreorderPayment(row.id, page, orderCode, userId);
        setPaymentLink({ ...result, checkoutUrl: validation.url });
        setHadPaymentLink(true);
      } else {
        setAction(null);
        setConfirm(false);
        setNotice(
          kind === 'fulfill'
            ? 'Đã nạp hoa. Khi đơn sẵn sàng, bấm Gửi mã nhận hoa để gửi OTP cho khách.'
            : kind === 'quote'
              ? reject
                ? 'Đã từ chối yêu cầu.'
                : 'Đã gửi báo giá.'
              : 'Đã cập nhật yêu cầu.',
        );
      }
    } catch (cause) {
      if (
        kind === 'quote' &&
        !reject &&
        requestedAccessories.length > 0 &&
        cause instanceof ApiError &&
        [400, 409, 422].includes(cause.status)
      ) {
        setConfirm(false);
        void queryClient.invalidateQueries({ queryKey: ['seller-accessories', row.sellerId] });
      }
      if (
        !(cause instanceof ApiError) ||
        ((cause.status >= 500 || cause.status === 408) &&
          !(
            kind === 'payment-link' &&
            ['missing_seller_channel', 'seller_channel_unavailable'].includes(cause.code ?? '')
          ))
      ) {
        setUncertain(true);
        try {
          sessionStorage.setItem(uncertaintyKey, '1');
        } catch {
          /* Keep the in-memory lock. */
        }
      }
      if (kind === 'accept' && cause instanceof ApiError && cause.status === 409) {
        setAction(null);
        setConfirm(false);
        setReviewedQuote(null);
        if (cause.code === 'PREORDER_ACCESSORY_OUT_OF_STOCK') {
          setUnavailableQuote(row.quoteVersion ?? 0);
        } else {
          setError(
            `Không thể xác nhận báo giá: ${cause.message} Hãy kiểm tra lại báo giá từ shop.`,
          );
        }
      } else {
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'Không kết nối được tới máy chủ. Bấm kiểm tra lại trạng thái đơn trước khi gửi lại.',
        );
      }
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['web-orders'] });
      if (kind === 'accept' || kind === 'cancel') {
        void queryClient.invalidateQueries({ queryKey: ['preorder-accessories', row.sellerId] });
        void queryClient.invalidateQueries({ queryKey: ['seller-accessories', row.sellerId] });
      }
      if (mode === 'seller' && kind === 'fulfill') {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['products'] }),
          queryClient.invalidateQueries({
            queryKey: ['seller-kiosk-slots', row.sellerId, row.kioskId],
          }),
        ]);
      }
      sending.current = false;
      setBusy(false);
      if (kind === 'payment-link') setLoadingPayment(false);
    }
  }
  function openCancellation() {
    setAction('cancel');
    setConfirm(false);
    setNote('');
  }

  const sellerWaitingForQuote = mode === 'seller' && row.state === 'QUOTED' && !row.orderStatus;
  const sellerWaitingForPayment = mode === 'seller' && row.orderStatus === 'AWAITING_PAYMENT';
  const sellerTotalLabel = ['PAID', 'DISPENSING', 'COMPLETED'].includes(row.orderStatus ?? '')
    ? 'Tổng thanh toán'
    : 'Tổng báo giá';
  const pickupTiming = pickupWindow(row.pickupAt, row.pickupBefore, now);
  const showPickupChat =
    mode === 'member' &&
    role === 'CUSTOMER' &&
    !uncertain &&
    !action &&
    row.orderStatus === 'PAID' &&
    row.ready &&
    (pickupTiming === 'expired' || pickupTiming === 'unknown');
  const quoteStage = sellerWaitingForQuote
    ? quoteExpired
      ? 'Báo giá hết hạn'
      : 'Chờ khách xác nhận'
    : sellerWaitingForPayment
      ? 'Chờ thanh toán'
      : mode === 'member' && row.state === 'QUOTED' && !row.orderId
        ? 'Xác nhận báo giá'
        : mode === 'member' && row.orderStatus === 'AWAITING_PAYMENT'
          ? 'Chờ thanh toán'
          : 'Báo giá & thanh toán';
  const progress = (
    <ol className="order-progress" aria-label="Tiến độ đơn đặt hoa">
      {['Yêu cầu', quoteStage, 'Chuẩn bị', 'Sẵn sàng nhận', 'Hoàn tất'].map((label, index) => (
        <li
          key={label}
          data-complete={
            index < orderStage(row) ||
            ((mode === 'seller' || mode === 'member') && row.orderStatus === 'COMPLETED')
          }
          aria-current={index === orderStage(row) ? 'step' : undefined}
        >
          <span aria-hidden="true">
            {mode === 'seller' && (index < orderStage(row) || row.orderStatus === 'COMPLETED')
              ? '✓'
              : index + 1}
          </span>
          <div>
            {label}
            {(mode === 'seller' || mode === 'member') && (
              <span className="sr-only">
                {index < orderStage(row) || row.orderStatus === 'COMPLETED'
                  ? ' — đã hoàn thành'
                  : index === orderStage(row)
                    ? ' — hiện tại'
                    : ' — chưa đến'}
              </span>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
  const normalizedKioskStatus = (kioskStatus ?? '').toUpperCase();
  const kioskNotOnline =
    mode === 'seller' && Boolean(normalizedKioskStatus) && normalizedKioskStatus !== 'ONLINE';
  const kioskOfflineBanner =
    kioskNotOnline && !orderClosed(row) ? (
      <div className={styles.kioskOfflineNotice} role="status">
        <strong>Tủ nhận hoa {kioskStatusLabel(normalizedKioskStatus).toLowerCase()}</strong>
        <p>
          {normalizedKioskStatus === 'OFFLINE'
            ? action === 'fulfill'
              ? 'Kiosk đang ngoại tuyến nên chưa thể mở cửa tủ lúc này. Vui lòng kiểm tra kết nối tủ trước khi nạp hoa.'
              : 'Kiosk hiện ngoại tuyến. Bạn vẫn có thể báo giá, nhưng tủ cần trực tuyến trở lại trước khi nạp hoa.'
            : 'Kiosk đang bảo trì hoặc ngưng hoạt động — không thể nạp hoa vào tủ lúc này.'}
        </p>
      </div>
    ) : null;
  const interaction = (
    <>
      {kioskOfflineBanner}
      {mode !== 'seller' && requestPickupElapsed(row, now) && (
        <p role="status">
          Đã quá lịch nhận khi chưa có báo giá. Nhắn khách để thống nhất lịch mới hoặc hủy yêu cầu
          này.
        </p>
      )}
      {accessoryStockBlocked && row.state === 'QUOTED' && !row.orderId && (
        <p role="alert" className="error">
          Phụ kiện trong báo giá không còn đủ. Hãy nhắn shop cập nhật báo giá trước khi xác nhận
          lại.
        </p>
      )}
      {showingPayment && (
        <PayosCheckout
          checkoutUrl={paymentLink?.checkoutUrl}
          qrCode={paymentLink?.qrCode}
          amount={paymentLink?.amount ?? row.quotedPrice}
          recipientName={paymentLink?.recipientName}
          recipientAccountMasked={paymentLink?.recipientAccountMasked}
          title="Thanh toán đơn hoa"
          description={row.shopName || 'Đơn đặt hoa'}
          onClose={() => setPaymentOpen(false)}
          onRefresh={async () => {
            const fresh = await onReload();
            if (uncertain) {
              setUncertain(false);
              try {
                sessionStorage.removeItem(uncertaintyKey);
              } catch {
                /* In-memory state still applies. */
              }
            }
            return fresh.orderStatus !== 'AWAITING_PAYMENT';
          }}
          onRetryQr={() => void send('payment-link', {})}
          isLoadingQr={loadingPayment}
          qrError={error}
          expired={paymentExpired}
          retryDisabled={uncertain}
          allowStatusCheck={hadPaymentLink || uncertain}
        />
      )}
      {mode === 'admin' && (
        <>
          {row.address && (
            <p>
              <strong>Địa chỉ tủ:</strong> {row.address}
            </p>
          )}
          {row.instructions && (
            <p>
              <strong>Yêu cầu của khách:</strong> {row.instructions}
            </p>
          )}
          {row.quoteNote && (
            <p>
              <strong>Ghi chú:</strong> {row.quoteNote}
            </p>
          )}
          <dl className="bank-summary">
            <div>
              <dt>Nhận từ</dt>
              <dd>{when(row.pickupAt)}</dd>
            </div>
            <div>
              <dt>Hạn nhận</dt>
              <dd>{when(row.pickupBefore)}</dd>
            </div>
            {row.quotedPrice != null && (
              <div>
                <dt>{row.kind === 'CUSTOM' ? 'Giá shop xác nhận' : 'Giá đơn hàng'}</dt>
                <dd>{money(row.quotedPrice)}</dd>
              </div>
            )}
          </dl>
        </>
      )}
      {mode === 'seller' && (row.instructions || row.quoteNote) && (
        <dl className={styles.detailNotes}>
          {row.instructions && (
            <div>
              <dt>Yêu cầu của khách</dt>
              <dd>{row.instructions}</dd>
            </div>
          )}
          {row.quoteNote && (
            <div>
              <dt>Ghi chú của shop</dt>
              <dd>{row.quoteNote}</dd>
            </div>
          )}
        </dl>
      )}
      {mode !== 'member' &&
        action !== 'quote' &&
        action !== 'fulfill' &&
        (mode === 'seller' &&
        row.quotedPrice != null &&
        !requestedAccessories.length &&
        !row.quotedAccessories?.length ? (
          <section className={styles.quoteTotal} aria-label="Chi tiết báo giá">
            <span>{sellerTotalLabel}</span>
            <strong>{money(row.quotedPrice)}</strong>
          </section>
        ) : (
          <PreorderAccessories
            row={row}
            showTotal={mode === 'seller'}
            tableView={mode === 'seller'}
            totalLabel={mode === 'seller' ? sellerTotalLabel : undefined}
          />
        ))}
      {!action && mode !== 'admin' && (
        <div
          className={
            mode === 'member'
              ? `stock-actions ${customerStyles.memberActionRow}`
              : mode === 'seller'
                ? `stock-actions ${styles.sellerActionRow}`
                : 'stock-actions'
          }
        >
          {mode === 'member' && row.state === 'QUOTED' && !row.orderId && (
            <Button
              disabled={
                busy || uncertain || !hasQuotedPrice || quoteExpired || accessoryStockBlocked
              }
              onClick={() => {
                setReviewedQuote({
                  price: row.quotedPrice,
                  pickupAt: row.pickupAt,
                  note: row.quoteNote,
                  quoteVersion: row.quoteVersion,
                });
                setAction('accept');
                setConfirm(false);
              }}
            >
              Xác nhận báo giá
            </Button>
          )}
          {mode === 'member' && row.orderStatus === 'AWAITING_PAYMENT' && (
            <Button
              aria-busy={busy}
              disabled={busy || uncertain || paymentExpired}
              onClick={() => void send('payment-link', {})}
            >
              {busy ? 'Đang mở thanh toán…' : 'Thanh toán ngay'}
            </Button>
          )}
          {mode === 'seller' && row.kind === 'CUSTOM' && (
            <SellerOrderChat sellerId={row.sellerId} requestId={row.id} onError={setChatError} />
          )}
          {mode === 'member' && role === 'CUSTOMER' && !uncertain && !showPickupChat && (
            <CustomerOrderChat
              row={row}
              page={page}
              filter={filter}
              className={customerStyles.orderChatInline}
            />
          )}
          {mode === 'member' &&
            row.orderId &&
            row.trackingToken &&
            memberReceiptStatuses.has(row.orderStatus ?? '') && (
              <Button asChild variant="outline">
                <ReceiptContextLink
                  to="/receipt"
                  orderId={row.orderId}
                  trackingToken={row.trackingToken}
                  returnTo={orderReturnHref(row.id, page, filter)}
                >
                  <ClipboardList size={16} aria-hidden="true" />
                  Xem biên nhận
                </ReceiptContextLink>
              </Button>
            )}
          {mode === 'member' &&
            row.orderStatus === 'DISPENSE_FAILED' &&
            row.orderId &&
            row.trackingToken && (
              <Button asChild>
                <ReceiptContextLink
                  to="/hoan-tien"
                  orderId={row.orderId}
                  trackingToken={row.trackingToken}
                  returnTo={orderReturnHref(row.id, page, filter)}
                >
                  <Banknote size={16} aria-hidden="true" />
                  Tài khoản nhận hoàn
                </ReceiptContextLink>
              </Button>
            )}
          {mode === 'member' &&
            ['COMPLETED', 'DISPUTED'].includes(row.orderStatus ?? '') &&
            row.orderId &&
            row.trackingToken && (
              <Button asChild variant="outline" className={customerStyles.complaintButton}>
                <ReceiptContextLink
                  to="/phan-anh"
                  orderId={row.orderId}
                  trackingToken={row.trackingToken}
                  returnTo={orderReturnHref(row.id, page, filter)}
                >
                  <CircleAlert size={16} aria-hidden="true" />
                  {row.orderStatus === 'DISPUTED' ? 'Theo dõi phản ánh' : 'Phản ánh về hoa'}
                </ReceiptContextLink>
              </Button>
            )}
          {canQuote && (
            <Button
              disabled={busy || uncertain}
              onClick={() => {
                const savedPrice = row.quotedFlowerPrice ?? row.quotedPrice;
                setPriceDraft(savedPrice == null ? null : String(savedPrice));
                setNote(row.quoteNote ?? '');
                setReject(false);
                setPickup(vietnamDateTime(row.pickupAt));
                setQuoteQuantities(
                  Object.fromEntries(
                    requestedAccessories.map(({ accessoryId, quantity }) => [
                      accessoryId,
                      Number(quantity),
                    ]),
                  ),
                );
                setQuantityDrafts({});
                setAction('quote');
                setConfirm(false);
              }}
            >
              Báo giá
            </Button>
          )}
          {mode === 'seller' &&
            row.kind === 'CUSTOM' &&
            row.orderStatus === 'PAID' &&
            !row.ready &&
            (assigned ? (
              <span>Đã giao nhân viên nạp hoa</span>
            ) : (
              <Button
                disabled={busy || uncertain}
                onClick={() => {
                  setAction('fulfill');
                  setConfirm(false);
                  setFulfillStep(1);
                  setFulfillMode('SELF');
                  setLoadingAccess(null);
                  setError('');
                }}
              >
                Nạp hoa cho đơn này
              </Button>
            ))}
          {mode === 'seller' && canSendPreorderPickupOtp(row, role, now) && (
            <Button
              type="button"
              disabled={busy || uncertain || otpSending || otpRemainingSeconds > 0}
              onClick={() => void sendPickupOtp()}
            >
              {otpSending
                ? 'Đang gửi mã…'
                : otpRemainingSeconds > 0
                  ? `Gửi lại mã (${otpRemainingSeconds}s)`
                  : otpHasSent
                    ? 'Gửi lại mã'
                    : 'Gửi mã nhận hoa'}
            </Button>
          )}
          {mode === 'seller' &&
            role === 'SELLER' &&
            row.orderStatus === 'COMPLETED' &&
            row.orderId &&
            row.sellerId && (
              <DirectRefund
                key={row.orderId}
                sellerId={row.sellerId}
                orderId={row.orderId}
                code={row.orderCode || row.orderId}
              />
            )}
          {canCancel && (
            <Button
              variant="outline"
              className={
                mode === 'member'
                  ? customerStyles.cancelButton
                  : mode === 'seller'
                    ? styles.sellerCancel
                    : undefined
              }
              disabled={busy || uncertain}
              onClick={openCancellation}
            >
              Hủy yêu cầu
            </Button>
          )}
        </div>
      )}
      {chatError && (
        <p role="alert" className={styles.chatFeedback}>
          {chatError}
        </p>
      )}
      {mode !== 'member' && row.payBefore && row.orderStatus === 'AWAITING_PAYMENT' && (
        <p>
          Thanh toán trước {when(row.payBefore)}. Hết hạn, yêu cầu thanh toán không còn hiệu lực.
        </p>
      )}
      {action && (
        <form
          data-action={action}
          className={`order-action-card ${action === 'fulfill' ? 'fulfill-wizard' : ''} ${mode === 'seller' && action === 'quote' ? styles.quoteForm : ''}`}
          onSubmit={(event) => {
            event.preventDefault();
            if (action === 'fulfill' && fulfillMode === 'STAFF') return;
            if (
              action === 'fulfill' &&
              (fulfillStep !== 2 || !fulfillSlots.some((item) => item.id === slot))
            ) {
              setError('Chọn ô đặt trước có cảm biến sẵn sàng trước khi xác nhận.');
              setFulfillStep(1);
              return;
            }
            if (action === 'quote' && !reject) {
              const pickupError = sellerQuotePickupError(pickup, now);
              if (pickupError) {
                setError(pickupError);
                setConfirm(false);
                return;
              }
            }
            if (quoteBlocked) {
              setError('Kiểm tra hoặc điều chỉnh phụ kiện trước khi gửi báo giá.');
              return;
            }
            if (mode === 'member' && action === 'cancel' && note.trim().length < 5) {
              setError('Nhập lý do hủy từ 5 ký tự.');
              return;
            }
            if (action === 'quote' && (reject ? rejectReason : note).trim().length < 5) {
              setError(
                reject ? 'Nhập lý do từ chối từ 5 ký tự.' : 'Nhập ghi chú báo giá từ 5 ký tự.',
              );
              return;
            }
            if (action !== 'quote' && action !== 'fulfill' && !confirm) {
              setError('Đọc lại thông tin và đánh dấu xác nhận trước khi gửi.');
              return;
            }
            if (action === 'accept') void send('accept', reviewedQuote);
            if (action === 'quote')
              void send('quote', {
                price: reject ? 0 : Number(price),
                pickupAt: reject ? row.pickupAt : vietnamDateTimeToUtc(pickup),
                note: (reject ? rejectReason : note).trim(),
                reject,
                ...(!reject &&
                  requestedAccessories.length > 0 && {
                    accessories: accessoryLines.flatMap(({ accessoryId, accepted }) =>
                      accepted > 0 ? [{ accessoryId, quantity: accepted }] : [],
                    ),
                  }),
              });
            if (action === 'fulfill') {
              const loadingAccessId = getCurrentAccessId();
              if (!loadingAccessId) {
                setError('Yêu cầu mã mở ô còn hiệu lực trước khi xác nhận nạp hoa.');
                return;
              }
              void send('fulfill', { slotId: slot, loadingAccessId });
            }
            if (action === 'cancel') void send('cancel', { reason: note });
          }}
        >
          <fieldset className="order-action-fields" disabled={busy || uncertain}>
            {action === 'fulfill' && fulfillStep === 1 && (
              <div className={styles.fulfillMode} role="group" aria-label="Người nạp hoa">
                {(['SELF', 'STAFF'] as const).map((value) => (
                  <Button
                    key={value}
                    type="button"
                    variant="outline"
                    aria-pressed={fulfillMode === value}
                    onClick={() => setFulfillMode(value)}
                  >
                    {value === 'SELF' ? 'Tự nạp hoa' : 'Giao nhân viên'}
                  </Button>
                ))}
              </div>
            )}
            {action === 'fulfill' && fulfillMode === 'SELF' && (
              <ol className="fulfill-steps" aria-label="Các bước nạp hoa">
                <li
                  aria-current={fulfillStep === 1 ? 'step' : undefined}
                  data-complete={fulfillStep > 1}
                >
                  <span>1</span>
                  <div>
                    <strong>Chọn ô nhận hoa</strong>
                    <small>Chọn ô đặt trước trống</small>
                  </div>
                </li>
                <li aria-current={fulfillStep === 2 ? 'step' : undefined}>
                  <span>2</span>
                  <div>
                    <strong>Kiểm tra và xác nhận</strong>
                    <small>Hoàn tất nạp hoa</small>
                  </div>
                </li>
              </ol>
            )}
            <h3 ref={mode === 'member' ? actionHeading : undefined} tabIndex={-1}>
              {action === 'accept'
                ? 'Xác nhận báo giá'
                : action === 'quote'
                  ? reject
                    ? 'Từ chối nhận đơn'
                    : 'Báo giá cho khách'
                  : action === 'fulfill'
                    ? fulfillMode === 'STAFF'
                      ? 'Giao nhân viên nạp hoa'
                      : fulfillStep === 1
                        ? 'Chọn ô nhận hoa'
                        : 'Kiểm tra trước khi xác nhận'
                    : mode === 'member'
                      ? 'Xác nhận hủy yêu cầu'
                      : 'Kiểm tra trước khi hủy'}
            </h3>
            {action === 'quote' && (
              <p className={styles.quotedBouquet}>{row.productName?.trim() || 'Bó hoa'}</p>
            )}
            {action === 'accept' && reviewedQuoteChanged && (
              <p role="alert" className={customerStyles.quoteChangedNotice}>
                Shop đã cập nhật báo giá trong lúc bạn xem. Chọn “Quay lại”, rồi mở “Xác nhận báo
                giá” để kiểm tra báo giá mới.
              </p>
            )}
            {editingQuote && (
              <>
                <div className={`${accessoryStyles.quoteFields} ${styles.quoteInputs}`}>
                  <div>
                    <label htmlFor={`quote-price-${row.id}`}>Giá bó hoa (đồng)</label>
                    <input
                      id={`quote-price-${row.id}`}
                      type="number"
                      min="1000"
                      max="100000000"
                      step="1"
                      required
                      value={price}
                      onChange={(event) => setPriceDraft(event.target.value)}
                    />
                    {priceDraft === null &&
                      ((products.isPending && products.isFetching) || !price) && (
                        <small>
                          {products.isPending && products.isFetching
                            ? 'Đang lấy giá mẫu…'
                            : 'Chưa có giá mẫu. Nhập giá bó hoa.'}
                        </small>
                      )}
                  </div>
                  <div>
                    <label htmlFor={`quote-pickup-${row.id}`}>Giờ bắt đầu nhận</label>
                    <VietnamDateInput
                      id={`quote-pickup-${row.id}`}
                      kind="datetime-local"
                      label="Giờ bắt đầu nhận"
                      required
                      value={pickup}
                      min={quotePickupBounds.min}
                      max={quotePickupBounds.max}
                      invalid={Boolean(quotePickupError)}
                      describedBy={`quote-pickup-help-${row.id}`}
                      onValueChange={(value) => {
                        setPickup(value);
                        setConfirm(false);
                        setError('');
                      }}
                    />
                    <small
                      id={`quote-pickup-help-${row.id}`}
                      className={quotePickupError ? 'error' : 'quiet'}
                      role={quotePickupError ? 'status' : undefined}
                    >
                      {quotePickupError || 'Nhận sau ít nhất 1 giờ, tối đa 30 ngày.'}
                    </small>
                  </div>
                </div>
                {requestedAccessories.length > 0 && (
                  <section className={accessoryStyles.section} aria-label="Xác nhận phụ kiện">
                    <strong>Phụ kiện khách yêu cầu</strong>
                    <ul className={accessoryStyles.quoteLines}>
                      {accessoryLines.map(
                        ({
                          accessoryId,
                          name,
                          quantity,
                          accepted,
                          available,
                          lineTotal,
                          stockIssue,
                        }) => (
                          <li key={accessoryId}>
                            <div>
                              <span>
                                {name}
                                {accepted > 0 && ` × ${accepted}`}
                              </span>
                              {stockIssue ? (
                                <>
                                  <small className="error">
                                    Khách chọn {quantity} ·{' '}
                                    {available === 0 ? 'Đã hết hàng' : `Kho còn ${available}`}
                                  </small>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    disabled={busy}
                                    aria-label={
                                      available === 0
                                        ? `Bỏ ${name} khỏi báo giá`
                                        : `Dùng ${available} ${name} còn lại`
                                    }
                                    onClick={() => changeQuoteQuantity(accessoryId, available ?? 0)}
                                  >
                                    {available === 0
                                      ? 'Bỏ khỏi báo giá'
                                      : `Dùng ${available} còn lại`}
                                  </Button>
                                </>
                              ) : accepted === 0 ? (
                                <small>Đã bỏ khỏi báo giá · Khách chọn {quantity}</small>
                              ) : accepted !== Number(quantity) ? (
                                <small>
                                  Khách chọn {quantity} · Báo giá {accepted}
                                </small>
                              ) : null}
                            </div>
                            {accepted > 0 && !stockIssue && (
                              <strong>
                                {lineTotal === null ? 'Chưa có giá' : money(lineTotal)}
                              </strong>
                            )}
                          </li>
                        ),
                      )}
                    </ul>
                    {accessoryStockIssue && (
                      <p role="status">Cập nhật các món thiếu hàng trước khi gửi báo giá.</p>
                    )}
                    {invalidAccessoryQuantity && (
                      <p role="status" className="error">
                        Nhập số nguyên từ 1 đến số lượng còn trong kho.
                      </p>
                    )}
                    {accessoryCatalogVerified === false && accessoryCatalog.isError && (
                      <div>
                        <p role="status">Chưa kiểm tra được tồn phụ kiện.</p>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => accessoryCatalog.refetch()}
                          disabled={accessoryCatalog.isFetching || busy}
                        >
                          Kiểm tra lại tồn
                        </Button>
                      </div>
                    )}
                    {editableAccessories.length > 0 && (
                      <details className={accessoryStyles.quoteAdjust}>
                        <summary>Điều chỉnh phụ kiện</summary>
                        {editableAccessories.map(
                          ({
                            accessoryId,
                            name,
                            quantity,
                            maxQuantity,
                            invalidQuantity,
                            accepted,
                          }) => (
                            <div key={accessoryId} className={accessoryStyles.quoteOption}>
                              {accepted > 0 ? (
                                <label htmlFor={`quote-accessory-${row.id}-${accessoryId}`}>
                                  {name} · yêu cầu {quantity}
                                </label>
                              ) : (
                                <span>
                                  {name} · yêu cầu {quantity}
                                </span>
                              )}
                              {accepted > 0 && (
                                <input
                                  id={`quote-accessory-${row.id}-${accessoryId}`}
                                  aria-label={`Số lượng xác nhận ${name}`}
                                  type="number"
                                  min={1}
                                  step={1}
                                  max={maxQuantity}
                                  aria-invalid={invalidQuantity || undefined}
                                  required
                                  value={quantityDrafts[accessoryId] ?? accepted}
                                  onChange={(event) => {
                                    const draft = event.target.value;
                                    const value = Number(draft);
                                    if (
                                      Number.isSafeInteger(value) &&
                                      value > 0 &&
                                      value <= maxQuantity
                                    ) {
                                      changeQuoteQuantity(accessoryId, value);
                                    } else {
                                      setQuantityDrafts((current) => ({
                                        ...current,
                                        [accessoryId]: draft,
                                      }));
                                    }
                                  }}
                                />
                              )}
                              <Button
                                type="button"
                                variant="outline"
                                disabled={busy}
                                aria-label={
                                  accepted > 0
                                    ? `Bỏ ${name} khỏi báo giá`
                                    : `Thêm lại ${name} vào báo giá`
                                }
                                onClick={() =>
                                  changeQuoteQuantity(
                                    accessoryId,
                                    accepted > 0 ? 0 : Math.min(Number(quantity), maxQuantity),
                                  )
                                }
                              >
                                {accepted > 0 ? 'Bỏ món' : 'Thêm lại'}
                              </Button>
                            </div>
                          ),
                        )}
                      </details>
                    )}
                  </section>
                )}
                {accessoriesChanged && (
                  <div className={styles.accessoryChangeNotice}>
                    <p role="status">
                      Phụ kiện đã thay đổi so với yêu cầu. Hãy trao đổi với khách trước khi gửi báo
                      giá.
                    </p>
                    <SellerOrderChat
                      sellerId={row.sellerId}
                      requestId={row.id}
                      onError={setChatError}
                      preserveDraft
                    />
                    {chatError && (
                      <p role="alert" className={styles.chatFeedback}>
                        {chatError}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
            {(action === 'quote' || action === 'cancel') && (
              <div className={styles.quoteNote}>
                <label htmlFor={`order-note-${row.id}`}>
                  {action === 'cancel'
                    ? 'Lý do hủy'
                    : reject
                      ? 'Lý do từ chối'
                      : 'Ghi chú cho khách'}
                </label>
                <textarea
                  id={`order-note-${row.id}`}
                  minLength={5}
                  maxLength={1000}
                  required
                  placeholder={
                    action === 'cancel'
                      ? 'Nhập lý do hủy đơn (tối thiểu 5 ký tự)…'
                      : reject
                        ? 'Nhập lý do shop chưa thể nhận đơn…'
                        : 'Ghi chú thêm về hoa hoặc lịch nhận…'
                  }
                  value={action === 'quote' && reject ? rejectReason : note}
                  onChange={(event) => {
                    if (action === 'quote' && reject) setRejectReason(event.target.value);
                    else setNote(event.target.value);
                  }}
                />
              </div>
            )}
            {editingQuote && (
              <div className={`${accessoryStyles.quoteTotal} ${styles.quoteTotal}`}>
                <span>Tổng dự kiến</span>
                <strong aria-live="polite">
                  {projectedTotal === null ? 'Chưa đủ thông tin' : money(projectedTotal)}
                </strong>
                <small>
                  {invalidAccessoryQuantity
                    ? 'Kiểm tra lại số lượng phụ kiện.'
                    : accessoryTotal === null
                      ? accessoryStockIssue
                        ? 'Có phụ kiện không đủ tồn.'
                        : accessoryCatalog.isFetching
                          ? 'Đang lấy giá phụ kiện…'
                          : 'Chưa xác minh được giá một số phụ kiện.'
                      : requestedAccessories.length > 0
                        ? `Tiền phụ kiện: ${money(accessoryTotal)}. Tồn và tổng chính thức được kiểm tra khi gửi.`
                        : 'Giá chính thức được xác nhận khi gửi báo giá.'}
                </small>
              </div>
            )}
            {action === 'fulfill' && fulfillStep === 1 && (
              <>
                <p>
                  {fulfillMode === 'STAFF'
                    ? 'Chọn ô nhận hoa, nhân viên và hướng dẫn. Nhân viên sẽ đến đúng tủ để nạp đơn này.'
                    : 'Chọn ô tại kiosk của đơn để mở cửa và đặt hoa vào. Sau khi nạp thành công, chọn “Gửi mã nhận hoa” để gửi OTP tới email khách.'}
                </p>
                <label htmlFor={`order-slot-${row.id}`}>Ô trống tại tủ nhận</label>
                <Select
                  id={`order-slot-${row.id}`}
                  required
                  value={slot}
                  disabled={slots.isPending || slots.isError}
                  aria-describedby={`order-slot-help-${row.id}`}
                  onChange={(event) => {
                    setSlot(event.target.value);
                    setLoadingAccess(null);
                  }}
                >
                  <option value="">Chọn ô đặt trước trống</option>
                  {emptyPreorderSlots.map((item) => (
                    <option key={item.id} value={item.id} disabled={!item.sensorReady}>
                      {item.slotCode}
                      {!item.sensorReady && ' · Cảm biến chưa sẵn sàng'}
                    </option>
                  ))}
                </Select>
                {fulfillMode === 'STAFF' &&
                  fulfillSlots.some((item) => item.id === slot) &&
                  row.sellerId &&
                  !loadingAccessId && (
                    <AssignPreorderStock
                      key={`assignment:${slot}`}
                      kioskId={row.kioskId}
                      sellerId={row.sellerId}
                      orderId={row.id}
                      slotId={slot}
                      onClose={() => setAction(null)}
                      onAssigned={(id) => {
                        queryClient.setQueryData(assignmentKey, id);
                        void queryClient.invalidateQueries({
                          queryKey: ['seller-kiosk-slots', row.sellerId, row.kioskId],
                        });
                        setAction(null);
                        setNotice('Đã giao nhân viên nạp đúng đơn và ô đã chọn.');
                      }}
                    />
                  )}
                <div id={`order-slot-help-${row.id}`}>
                  {slots.isPending ? (
                    <p role="status">Đang tải các ô tại tủ nhận…</p>
                  ) : slots.isError ? (
                    <p role="alert">Chưa tải được các ô tại tủ nhận.</p>
                  ) : emptyPreorderSlots.length === 0 ? (
                    <>
                      <p className="quiet">
                        Tủ nhận của đơn hiện chưa có ô đặt trước trống. Hãy thu hồi hoa hoặc chờ
                        khách lấy hoa nếu cần.
                      </p>
                      {role === 'SELLER' && row.kioskId && (
                        <details>
                          <summary>Chuyển ô trống sang đặt trước</summary>
                          <SlotSwitcher kioskId={row.kioskId} />
                        </details>
                      )}
                    </>
                  ) : fulfillSlots.length < emptyPreorderSlots.length ? (
                    <p className="quiet">
                      Ô có cảm biến chưa sẵn sàng cần Admin xác minh cảm biến cửa, cảm biến hoa và
                      bật giám sát trong mục Phân bổ kiosk.
                    </p>
                  ) : null}
                  {(slots.isError || (!slots.isPending && fulfillSlots.length === 0)) && (
                    <IconActionButton
                      type="button"
                      variant="outline"
                      disabled={slots.isFetching}
                      onClick={() => slots.refetch()}
                      action="reload"
                      label="Tải lại danh sách ô"
                    />
                  )}
                </div>
              </>
            )}
            {action === 'fulfill' && fulfillStep === 2 && (
              <div className="fulfill-review">
                <p>
                  Chỉ xác nhận sau khi đã đặt đúng bó hoa
                  {row.quotedAccessories?.length ? ' và phụ kiện' : ''} vào ô. Thao tác này giữ ô
                  cho khách, chưa mở cửa nhận hoa.
                </p>
                <dl>
                  <div>
                    <dt>Tủ nhận</dt>
                    <dd>{row.kioskName || row.kioskId}</dd>
                  </div>
                  <div>
                    <dt>Ô đặt trước</dt>
                    <dd>
                      {fulfillSlots.find((item) => item.id === slot)?.slotCode ||
                        'Không còn phù hợp'}
                    </dd>
                  </div>
                </dl>
                <PreorderPackingList items={row.quotedAccessories} />
                <p>
                  Đặt đủ hoa và phụ kiện, đóng cửa ô rồi xác nhận. Sau đó bấm Gửi mã nhận hoa để gửi
                  OTP cho khách.
                </p>
                <PreorderLoadingButton
                  key={slot}
                  kioskId={row.kioskId}
                  path={`/me/preorders/${row.id}/loading-access`}
                  slotId={slot}
                  onAccess={setLoadingAccess}
                  expired={loadingAccessExpired}
                  disabled={!fulfillSlots.some((item) => item.id === slot)}
                />
              </div>
            )}
            {action === 'cancel' && row.orderStatus === 'PAID' && (
              <div className="order-action-warning" role="alert">
                Hủy đơn đã thanh toán sẽ tạo yêu cầu hoàn tiền để Admin xử lý.
              </div>
            )}
            {action !== 'quote' && action !== 'fulfill' && (
              <label className="payout-checkbox">
                <input
                  type="checkbox"
                  checked={confirm}
                  onChange={(event) => setConfirm(event.target.checked)}
                  disabled={busy || uncertain}
                />
                <span>
                  {action === 'accept' && mode === 'member'
                    ? 'Tôi đồng ý với giá, ghi chú và lịch nhận của shop.'
                    : action === 'cancel' && mode === 'member'
                      ? 'Tôi hiểu yêu cầu đặt trước này sẽ bị hủy.'
                      : 'Tôi đã đối chiếu và xác nhận thông tin trên.'}
                </span>
              </label>
            )}
          </fieldset>
          <div className="stock-actions">
            {(action === 'accept' || action === 'cancel') && mode === 'member' && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setAction(null);
                  setError('');
                }}
              >
                Quay lại
              </Button>
            )}
            {action === 'fulfill' && fulfillMode === 'STAFF' ? null : action === 'fulfill' &&
              fulfillStep === 1 ? (
              <Button
                type="button"
                disabled={
                  busy ||
                  uncertain ||
                  !fulfillSlots.some((item) => item.id === slot) ||
                  slots.isFetching
                }
                onClick={() => {
                  setError('');
                  setConfirm(false);
                  setFulfillStep(2);
                }}
              >
                Tiếp tục kiểm tra
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={
                  busy ||
                  uncertain ||
                  quoteBlocked ||
                  Boolean(quotePickupError) ||
                  (action === 'fulfill' &&
                    (!loadingAccessId || !fulfillSlots.some((item) => item.id === slot))) ||
                  (mode === 'member' &&
                    action === 'accept' &&
                    (!confirm || quoteExpired || !hasQuotedPrice || reviewedQuoteChanged)) ||
                  (mode === 'member' && action === 'cancel' && (!confirm || note.trim().length < 5))
                }
                className={
                  action === 'cancel' || (action === 'quote' && reject)
                    ? 'management-danger-button'
                    : undefined
                }
              >
                {busy
                  ? 'Đang gửi…'
                  : action === 'cancel'
                    ? 'Xác nhận hủy đơn'
                    : action === 'quote' && reject
                      ? 'Xác nhận từ chối'
                      : action === 'fulfill'
                        ? 'Xác nhận nạp hoa'
                        : action === 'accept' && mode === 'member'
                          ? 'Đồng ý báo giá'
                          : action === 'quote'
                            ? 'Gửi báo giá'
                            : 'Xác nhận gửi'}
              </Button>
            )}
            {editingQuote && (
              <Button
                type="button"
                variant="outline"
                className={styles.sellerCancel}
                disabled={busy || uncertain}
                onClick={() => {
                  setReject(true);
                  setRejectReason('');
                  setError('');
                }}
              >
                Từ chối nhận đơn
              </Button>
            )}
            {!((action === 'accept' || action === 'cancel') && mode === 'member') &&
              !(
                action === 'fulfill' &&
                fulfillMode === 'STAFF' &&
                row.sellerId &&
                !loadingAccessId &&
                fulfillSlots.some((item) => item.id === slot)
              ) && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    if (action === 'fulfill' && fulfillStep === 2) {
                      setFulfillStep(1);
                      setConfirm(false);
                    } else if (action === 'quote' && reject) {
                      setReject(false);
                    } else {
                      setAction(null);
                    }
                    setError('');
                  }}
                >
                  {action === 'quote' && reject
                    ? 'Quay lại báo giá'
                    : action === 'fulfill' && fulfillStep === 2
                      ? 'Quay lại'
                      : 'Đóng'}
                </Button>
              )}
          </div>
        </form>
      )}
      {uncertain && (
        <div className="order-uncertain" role="alert">
          <p className={styles.uncertainTitle}>Chưa nhận được phản hồi từ máy chủ</p>
          <p>
            {kioskNotOnline
              ? `Kiosk hiện ${kioskStatusLabel(normalizedKioskStatus).toLowerCase()} và chưa rõ lần gửi vừa rồi đã được lưu hay chưa. Nút gửi tạm khóa để tránh gửi trùng.`
              : 'Chưa rõ lần gửi vừa rồi đã được lưu hay chưa. Nút gửi tạm khóa để tránh gửi trùng.'}
          </p>
          {error && <p className={styles.uncertainDetail}>{error}</p>}
          <Button
            variant="outline"
            disabled={checking || busy}
            onClick={async () => {
              setChecking(true);
              setError('');
              try {
                await onReload();
                try {
                  sessionStorage.removeItem(uncertaintyKey);
                } catch {
                  /* This tab can continue after review. */
                }
                setUncertain(false);
                setAction(null);
                setError('');
                setNotice(
                  'Đã cập nhật trạng thái mới nhất của đơn. Kiểm tra lại thông tin trước khi thao tác tiếp.',
                );
              } catch (cause) {
                setError(
                  cause instanceof ApiError
                    ? `Không kiểm tra được trạng thái đơn: ${cause.message}`
                    : kioskNotOnline
                      ? 'Chưa kết nối lại được với máy chủ (kiosk hiện ngoại tuyến). Vui lòng thử lại sau.'
                      : 'Chưa kết nối được tới máy chủ để kiểm tra đơn. Kiểm tra mạng rồi thử lại.',
                );
              } finally {
                setChecking(false);
              }
            }}
          >
            {checking ? 'Đang kiểm tra…' : 'Kiểm tra kết quả từ máy chủ'}
          </Button>
        </div>
      )}
      {!uncertain && (
        <p role="alert" className="error">
          {showingPayment ? '' : error}
        </p>
      )}
      <p
        role="status"
        className={sellerWaitingForQuote && notice === 'Đã gửi báo giá.' ? 'sr-only' : undefined}
      >
        {notice}
      </p>
    </>
  );
  return (
    <div
      data-pickup-elapsed={requestPickupElapsed(row, now) || undefined}
      className={
        mode === 'member'
          ? `web-order-actions ${customerStyles.orderDetails}`
          : mode === 'seller'
            ? `web-order-actions ${styles.sellerDetail}`
            : 'web-order-actions'
      }
    >
      {mode === 'seller' &&
        (!orderClosed(row) || (mode === 'seller' && row.orderStatus === 'COMPLETED')) &&
        !['DISPUTED', 'DISPENSE_FAILED'].includes(row.orderStatus ?? '') &&
        progress}
      {action !== 'quote' &&
        mode !== 'member' &&
        (mode === 'admin' ||
          orderClosed(row) ||
          sellerWaitingForQuote ||
          sellerWaitingForPayment) &&
        ((sellerWaitingForQuote && !quoteExpired) || sellerWaitingForPayment ? (
          <p className={styles.quoteHint} role="note">
            Chỉ chuẩn bị hoa sau khi khách thanh toán.
          </p>
        ) : (
          <div
            className={
              mode === 'seller' && orderClosed(row) ? 'order-closed-note' : 'order-next-step'
            }
            role="note"
          >
            {!(mode === 'seller' && orderClosed(row)) && (
              <strong>{sellerWaitingForQuote ? 'Báo giá đã hết hạn' : 'Tình trạng xử lý'}</strong>
            )}
            <p>
              {mode === 'admin'
                ? statusName(row)
                : mode === 'seller' && row.orderStatus === 'COMPLETED'
                  ? 'Khách đã nhận hoa. Đơn đã hoàn tất.'
                  : sellerWaitingForQuote
                    ? 'Chỉnh sửa và gửi báo giá mới nếu shop vẫn nhận được yêu cầu.'
                    : requestPickupElapsed(row, now)
                      ? 'Lịch nhận đã qua khi chưa có báo giá. Nhắn khách để thống nhất lịch mới hoặc hủy yêu cầu.'
                      : orderNextStep(row, mode)}
            </p>
          </div>
        ))}
      {mode === 'member' && (
        <div ref={paymentResult} tabIndex={-1} className={customerStyles.detailFocus}>
          <CustomerQuoteDetails
            row={row}
            now={now}
            pickupAction={
              showPickupChat ? (
                <CustomerOrderChat row={row} page={page} filter={filter} />
              ) : undefined
            }
          >
            {interaction}
          </CustomerQuoteDetails>
        </div>
      )}
      {mode !== 'member' && interaction}
    </div>
  );
}

export default function WebRequests({
  mode,
  sellerId,
}: {
  mode: 'member' | 'seller' | 'admin';
  sellerId?: string;
}) {
  const session = useQuery(sessionQuery);
  const [selectedAdminOrderId, setSelectedAdminOrderId] = useState<string | null>(null);
  const params = useSearchParams();
  const initialPage = Number(params.get('page'));
  const initialFilter = params.get('filter');
  const [page, setPage] = useState(
    Number.isSafeInteger(initialPage) && initialPage > 0 ? initialPage : 1,
  );
  const [filter, setFilter] = useState<OrderFilter>(
    ORDER_FILTERS.find((value) => value === initialFilter) ?? 'all',
  );
  const [resultPage, setResultPage] = useState<number | null>(null);
  const [queueLimit, setQueueLimit] = useState(50);
  const [search, setSearch] = useState('');
  const [kioskFilter, setKioskFilter] = useState('');
  const [pickupDay, setPickupDay] = useState('');
  const base =
    mode === 'member'
      ? '/member/preorders'
      : mode === 'admin'
        ? '/admin/preorders'
        : `/sellers/${sellerId}/preorders`;
  const query = useQuery({
    meta: {
      portalManagedRefresh: mode === 'admin',
      portalRefreshPaused: mode === 'admin' && Boolean(selectedAdminOrderId),
    },
    refetchOnWindowFocus: mode !== 'admin' || !selectedAdminOrderId,
    refetchOnReconnect: mode !== 'admin' || !selectedAdminOrderId,
    queryKey:
      mode === 'seller'
        ? sellerQueueKey(base, queueLimit)
        : ['web-orders', base, mode === 'admin' ? 'all' : page],
    queryFn: ({ signal }) =>
      mode === 'seller'
        ? readSellerQueue((next) => request<Page>(`${base}?page=${next}`), queueLimit, signal)
        : mode === 'admin'
          ? readAllTaskPages((number) => request<Page>(`${base}?page=${number}`)).then(
              (result) => ({ ...result, page: 1 }),
            )
          : request<Page>(`${base}?page=${page}`),
    refetchInterval: (q) =>
      mode === 'admin'
        ? selectedAdminOrderId
          ? false
          : 30_000
        : mode !== 'seller' &&
            q.state.data?.items?.some((item) => item.orderStatus === 'AWAITING_PAYMENT')
          ? 5_000
          : 30_000,
    placeholderData: (previous, previousQuery) =>
      mode === 'seller' && previousQuery?.queryKey[1] === base ? previous : undefined,
    enabled: mode !== 'seller' || Boolean(sellerId),
  });
  const sellerKiosks = useQuery({
    queryKey: ['seller-kiosks', sellerId],
    queryFn: () => request<{ id: string; status?: string | null }[]>(`/sellers/${sellerId}/kiosks`),
    enabled: mode === 'seller' && Boolean(sellerId),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const kioskStatusById = new Map(
    (Array.isArray(sellerKiosks.data) ? sellerKiosks.data : []).map((kiosk) => [
      kiosk.id,
      (kiosk.status ?? '').toUpperCase(),
    ]),
  );
  const history = useQuery({
    queryKey: ['member-history', session.data?.id, page],
    queryFn: () => fetchMemberHistory(page),
    enabled: mode === 'member' && Boolean(session.data?.id),
  });
  const historyItems = (history.data?.items ?? []).filter(
    (order) =>
      !query.data?.items.some(
        (row) => row.orderId === order.id || (row.orderCode && row.orderCode === order.orderCode),
      ),
  );
  const purchaseRows: (WebOrder & { purchase: CustomerHistoryItem })[] = historyItems.map(
    (order) => ({
      id: `purchase-${order.id}`,
      createdAt: order.createdAt,
      kind: 'STOCK',
      state: order.status,
      orderStatus: order.status,
      orderId: order.id,
      orderCode: order.orderCode,
      productName: order.items.join(', '),
      shopName: order.shopName,
      pickupAt: order.createdAt,
      pickupBefore: '',
      quotedPrice: Number(order.totalAmount),
      productId: '',
      kioskId: '',
      sellerId: '',
      instructions: '',
      quoteNote: null,
      quoteExpiresAt: null,
      checkoutId: null,
      trackingToken: null,
      ready: false,
      payBefore: null,
      purchase: order,
    }),
  );
  const items = query.data?.items ?? [];
  const returnedRequest = mode === 'member' || mode === 'seller' ? params.get('requestId') : null;
  const [openMemberOrder, setOpenMemberOrder] = useState(returnedRequest);
  const [sellerDetail, setSellerDetail] = useState<string | null>(
    mode === 'seller' ? returnedRequest : null,
  );
  const [readyNotice, setReadyNotice] = useState('');
  const previousReady = useRef<Map<string, boolean>>(new Map());
  const scrolledRequest = useRef<string | null>(null);
  function changePage(next: number) {
    if (mode === 'member') {
      scrolledRequest.current = null;
      setOpenMemberOrder(null);
      rememberOrderView(null, next, filter);
    }
    setPage(next);
  }
  useEffect(() => {
    if (mode !== 'member' || !query.data) return;
    for (const row of query.data.items) {
      const ready = row.orderStatus === 'PAID' && row.ready;
      if (ready && previousReady.current.get(row.id) === false) {
        setReadyNotice(
          `Đơn ${row.orderCode || row.id}: hoa đã sẵn sàng tại ${row.kioskName || 'tủ nhận'}. Nhận từ ${when(row.pickupAt)} đến ${when(row.pickupBefore)}.`,
        );
      }
      previousReady.current.set(row.id, ready);
    }
  }, [query.data, mode]);
  useEffect(() => {
    if (returnedRequest && query.data && scrolledRequest.current !== returnedRequest) {
      const target = document.getElementById(`preorder-${returnedRequest}`);
      if (target) {
        const historyGroup = target.closest<HTMLDetailsElement>('details[data-order-history]');
        if (historyGroup) historyGroup.open = true;
        if (mode === 'member' && target instanceof HTMLDetailsElement) target.open = true;
        const savedScroll = mode === 'member' ? readOrderScroll(returnedRequest, page) : null;
        if (savedScroll != null) window.scrollTo({ top: savedScroll, behavior: 'instant' });
        else target.scrollIntoView({ block: 'center' });
        if (mode === 'seller' && !sellerDetail)
          target.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true });
        scrolledRequest.current = returnedRequest;
      }
    }
  }, [returnedRequest, query.data, history.data, mode, page, sellerDetail]);
  const Container = mode === 'seller' ? 'div' : 'section';
  const Panel = mode === 'seller' ? 'div' : Fragment;
  const loadedItems: (WebOrder & { purchase?: CustomerHistoryItem })[] =
    mode === 'member' ? [...items, ...purchaseRows] : items;
  const searchNeedle = searchable(search.trim());
  const matchesSearch = (row: WebOrder) =>
    mode === 'admin'
      ? matchesTaskSearch(
          [row.orderCode, row.id, row.productName, row.shopName, row.kioskName, row.address],
          search,
        )
      : !searchNeedle ||
        searchable(
          [row.orderCode, row.id, row.productName, row.shopName, row.kioskName, row.address]
            .filter(Boolean)
            .join(' '),
        ).includes(searchNeedle);
  const filtered = loadedItems.filter(
    (row) =>
      (mode !== 'admin' || matchesKiosk(row.kioskId, kioskFilter)) &&
      matchesOrderFilter(row, filter, mode) &&
      matchesSearch(row) &&
      (mode !== 'seller' || !pickupDay || pickupDayKey(row.pickupAt) === pickupDay),
  );
  const targetIndex = returnedRequest
    ? filtered.findIndex((row) => row.id === returnedRequest)
    : -1;
  const totalResultPages = Math.max(1, Math.ceil(filtered.length / SELLER_RESULT_SIZE));
  const displayPage =
    mode === 'seller'
      ? Math.min(
          resultPage ?? (targetIndex >= 0 ? Math.floor(targetIndex / SELLER_RESULT_SIZE) + 1 : 1),
          totalResultPages,
        )
      : mode === 'admin'
        ? Math.min(page, totalResultPages)
        : page;
  const orderedItems = recentFirst(filtered, (row) => row.createdAt);
  const displayItems =
    mode === 'member'
      ? orderedItems
      : orderedItems.slice(
          (displayPage - 1) * SELLER_RESULT_SIZE,
          displayPage * SELLER_RESULT_SIZE,
        );
  const interventionCount =
    mode === 'admin'
      ? items.filter((row) => matchesOrderFilter(row, 'attention', 'admin')).length
      : 0;
  const memberFilterCounts =
    mode === 'member'
      ? memberFilters.map(({ value, label }) => ({
          value,
          label,
          count: loadedItems.filter((row) => matchesOrderFilter(row, value, 'member')).length,
        }))
      : [];
  const filterName = sellerFilters.find((item) => item.value === filter)?.label ?? 'Tất cả';
  const sellerStatusOptions = sellerFilters
    .map(({ value, label }) => {
      const count = items.filter((row) => matchesOrderFilter(row, value, 'seller')).length;
      return {
        value,
        count,
        label,
      };
    })
    .filter(({ count }) => !query.isSuccess || count > 0);
  function rememberMemberAction(
    event: { target: EventTarget | null; currentTarget: HTMLDetailsElement },
    requestId: string,
  ) {
    if (!(event.target instanceof Element)) return;
    const trigger = event.target.closest('a,button,summary');
    if (!trigger) return;
    const closing =
      trigger.tagName === 'SUMMARY' &&
      trigger.parentElement === event.currentTarget &&
      event.currentTarget.open;
    scrolledRequest.current = closing ? null : requestId;
    rememberOrderView(closing ? null : requestId, page, filter);
  }
  const selectedAdminOrder =
    mode === 'admin' ? displayItems.find((row) => row.id === selectedAdminOrderId) : undefined;
  const renderOrder = (row: (typeof displayItems)[number]) =>
    row.purchase ? (
      <CustomerPurchaseCard
        key={row.id}
        order={row.purchase}
        disclosureGroup="customer-orders"
        supportHref={`/lien-he?${new URLSearchParams({
          orderCode: row.purchase.orderCode,
          from: orderReturnHref(row.id, page, filter),
        })}`}
        id={`preorder-${row.id}`}
        open={row.id === openMemberOrder || undefined}
        onClickCapture={(event) => rememberMemberAction(event, row.id)}
        onToggle={(event) => {
          const isOpen = event.currentTarget.open;
          setOpenMemberOrder((current) => (isOpen ? row.id : current === row.id ? null : current));
        }}
      />
    ) : (
      <li
        key={row.id}
        data-order-tone={
          mode === 'member'
            ? row.ready && row.orderStatus === 'PAID'
              ? 'ready'
              : (row.state === 'QUOTED' && !row.orderId) || row.orderStatus === 'AWAITING_PAYMENT'
                ? 'action'
                : ['DISPUTED', 'DISPENSE_FAILED'].includes(row.orderStatus ?? '')
                  ? 'alert'
                  : orderClosed(row)
                    ? 'closed'
                    : 'active'
            : undefined
        }
      >
        <details
          id={`preorder-${row.id}`}
          name={mode === 'member' ? 'customer-orders' : undefined}
          open={
            mode === 'member'
              ? row.id === openMemberOrder
              : mode === 'seller'
                ? false
                : row.id === returnedRequest || undefined
          }
          onClickCapture={
            mode === 'member' ? (event) => rememberMemberAction(event, row.id) : undefined
          }
          onToggle={
            mode === 'member'
              ? (event) => {
                  const isOpen = event.currentTarget.open;
                  setOpenMemberOrder((current) =>
                    isOpen ? row.id : current === row.id ? null : current,
                  );
                }
              : undefined
          }
        >
          <summary
            onClick={
              mode === 'seller'
                ? (event) => {
                    event.preventDefault();
                    setSellerDetail(row.id);
                  }
                : undefined
            }
            className={
              mode === 'seller'
                ? styles.orderSummary
                : mode === 'member'
                  ? customerStyles.summary
                  : 'admin-preorder-row'
            }
          >
            {mode === 'seller' ? (
              <>
                <span className={styles.sheetCode}>
                  <strong>{row.orderCode || `#${row.id.slice(0, 8)}`}</strong>
                  <small>{row.kind === 'CUSTOM' ? 'Hoa theo yêu cầu' : 'Hoa có sẵn'}</small>
                </span>
                <span className={styles.sheetProduct}>
                  <ProductThumbnail
                    sellerId={sellerId ?? row.sellerId}
                    productId={row.productId}
                    productName={row.productName || 'mẫu hoa'}
                    className={styles.sheetThumbnail}
                  />
                  <strong>{row.productName || 'Hoa theo yêu cầu'}</strong>
                </span>
                <span className={styles.sheetKiosk} title={row.address || undefined}>
                  {row.kioskName || row.kioskId}
                </span>
                <span className={styles.sheetSchedule}>
                  <span>{pickupDate(row.pickupAt)}</span>
                  <small>{pickupClock(row.pickupAt)}</small>
                </span>
                <span className={styles.sheetPrice}>
                  {row.quotedPrice == null ? 'Chưa báo giá' : money(row.quotedPrice)}
                </span>
                <span className={styles.sheetStatus}>
                  <span
                    className={styles.status}
                    data-status={
                      row.ready && row.orderStatus === 'PAID'
                        ? 'READY'
                        : row.orderStatus || row.state
                    }
                  >
                    {statusName(row)}
                  </span>
                </span>
                <span className={styles.sheetAction}>
                  <span className={styles.showDetails}>{sellerOrderActionLabel(row)}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </span>
              </>
            ) : mode === 'member' ? (
              <CustomerOrderSummary row={row} />
            ) : (
              <>
                <span className="admin-preorder-cell">
                  <strong>{row.orderCode || `Yêu cầu ${row.id.slice(0, 8)}`}</strong>
                  <small>
                    {row.productName || (row.kind === 'CUSTOM' ? 'Hoa theo yêu cầu' : 'Hoa có sẵn')}
                  </small>
                </span>
                <span className="admin-preorder-cell">
                  <strong>{row.shopName || 'Chưa rõ shop'}</strong>
                  <small>{row.kioskName || 'Chưa rõ tủ nhận'}</small>
                </span>
                <span className="admin-preorder-cell admin-preorder-schedule">
                  <span>{when(row.pickupAt)}</span>
                  <small>{row.quotedPrice == null ? 'Chưa báo giá' : money(row.quotedPrice)}</small>
                </span>
                <span className="admin-preorder-state">
                  <span
                    className="order-status-pill"
                    data-status={
                      row.ready && row.orderStatus === 'PAID'
                        ? 'READY'
                        : row.orderStatus || row.state
                    }
                  >
                    {statusName(row)}
                  </span>
                  <ChevronDown size={17} aria-hidden="true" />
                </span>
              </>
            )}
          </summary>
          {mode !== 'seller' && (
            <OrderActions
              row={row}
              base={base}
              mode={mode}
              role={session.data?.role}
              userId={session.data?.id}
              page={page}
              filter={filter}
              onReload={async () => {
                const fresh = await query.refetch();
                if (fresh.isError) throw fresh.error ?? new Error('Order could not be reloaded.');
                const updated = fresh.data?.items.find((item) => item.id === row.id);
                if (!updated) throw new Error('Order could not be reloaded.');
                return updated;
              }}
            />
          )}
        </details>
        {mode === 'seller' && sellerDetail === row.id && (
          <SellerOrderDrawer
            title={row.orderCode || `Yêu cầu ${row.id.slice(0, 8)}`}
            onClose={() => setSellerDetail(null)}
            size="lg"
            headerActions={
              query.data?.hasMore ? (
                <Button
                  variant="outline"
                  disabled={query.isFetching}
                  onClick={() => setQueueLimit((value) => value + 50)}
                >
                  Tải thêm đơn của shop
                </Button>
              ) : undefined
            }
          >
            <div className={styles.drawerSummary}>
              <div className={styles.drawerProduct}>
                <ProductThumbnail
                  sellerId={sellerId ?? row.sellerId}
                  productId={row.productId}
                  productName={row.productName || 'mẫu hoa'}
                  className={styles.sheetThumbnail}
                />
                <strong>{row.productName || 'Hoa theo yêu cầu'}</strong>
                <span
                  className={styles.status}
                  data-status={
                    requestPickupElapsed(row)
                      ? 'PICKUP_ELAPSED'
                      : row.ready && row.orderStatus === 'PAID'
                        ? 'READY'
                        : row.orderStatus || row.state
                  }
                >
                  {statusName(row)}
                </span>
              </div>
              <dl>
                <div>
                  <dt>Kiosk</dt>
                  <dd>
                    {row.kioskName || row.kioskId}
                    {kioskStatusById.get(row.kioskId) &&
                      kioskStatusById.get(row.kioskId) !== 'ONLINE' && (
                        <span className={styles.kioskOfflineTag}>
                          {kioskStatusLabel(kioskStatusById.get(row.kioskId))}
                        </span>
                      )}
                  </dd>
                </div>
                <div>
                  <dt>Lịch nhận</dt>
                  <dd>{when(row.pickupAt)}</dd>
                </div>
                {row.orderId && (
                  <div>
                    <dt>Hạn nhận</dt>
                    <dd>{when(row.pickupBefore)}</dd>
                  </div>
                )}
                <div>
                  <dt>Giá</dt>
                  <dd>{row.quotedPrice == null ? 'Chưa báo giá' : money(row.quotedPrice)}</dd>
                </div>
              </dl>
              {row.address && (
                <p>
                  <strong>Địa chỉ kiosk nhận hoa:</strong> {row.address}
                </p>
              )}
            </div>
            <OrderActions
              row={row}
              base={base}
              mode={mode}
              role={session.data?.role}
              userId={session.data?.id}
              page={page}
              filter={filter}
              kioskStatus={kioskStatusById.get(row.kioskId)}
              onReload={async () => {
                const fresh = await query.refetch();
                if (fresh.isError) throw fresh.error ?? new Error('Order could not be reloaded.');
                const updated = fresh.data?.items.find((item) => item.id === row.id);
                if (!updated) throw new Error('Order could not be reloaded.');
                return updated;
              }}
            />
          </SellerOrderDrawer>
        )}
      </li>
    );
  return (
    <Container
      id="web-orders"
      className={`web-orders ${mode === 'seller' ? styles.sellerOrders : mode === 'admin' ? 'admin-preorders' : ''}`}
      aria-labelledby="web-orders-title"
    >
      {mode === 'member' ? (
        <h1 id="web-orders-title" className="sr-only">
          Đơn hàng
        </h1>
      ) : (
        <h2 id="web-orders-title" className={mode === 'seller' ? 'sr-only' : undefined}>
          {mode === 'admin' ? 'Danh sách đơn từ website' : 'Đơn đặt trước từ website'}
        </h2>
      )}
      {mode === 'member' && params.get('paymentReturn') === '1' && (
        <CustomerPaymentReturn
          row={items.find((row) => row.id === returnedRequest)}
          loading={query.isPending}
          failed={query.isError}
        />
      )}
      {mode === 'member' && (
        <p role="status" aria-live="polite" className="sr-only">
          {readyNotice}
        </p>
      )}
      {mode === 'member' && (
        <RefreshRegion>
          <div className={customerStyles.memberControls}>
            <div className={customerStyles.memberSearchRow}>
              <div className={customerStyles.memberSearch}>
                <Search size={16} className={customerStyles.memberSearchIcon} aria-hidden="true" />
                <label>
                  <span className="sr-only">Tìm đơn hàng trong trang</span>
                  <input
                    type="search"
                    placeholder="Mã đơn, shop, bó hoa"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>
                {search && (
                  <button
                    type="button"
                    className={customerStyles.memberSearchClear}
                    aria-label="Xóa từ khóa tìm kiếm"
                    onClick={() => setSearch('')}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
              <IconActionButton
                action="reload"
                label="Tải lại đơn hàng"
                disabled={query.isFetching || history.isFetching}
                onClick={async () => {
                  await Promise.all([query.refetch(), history.refetch()]);
                }}
              />
            </div>
            <div
              className={customerStyles.memberFilterTabs}
              role="group"
              aria-label="Lọc đơn hàng theo trạng thái"
            >
              {memberFilterCounts.map(({ value, label }) => {
                const active = filter === value;
                return (
                  <button
                    key={value}
                    type="button"
                    className={customerStyles.memberFilterTab}
                    aria-pressed={active}
                    onClick={() => {
                      setFilter(value);
                      if (value !== 'all') setOpenMemberOrder(null);
                    }}
                  >
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </RefreshRegion>
      )}
      {mode === 'admin' && (
        <>
          <div className="admin-preorder-toolbar" role="group" aria-label="Bộ lọc đơn đặt trước">
            <label className="admin-preorder-search">
              <span>Tìm đơn</span>
              <span className="admin-preorder-search-input">
                <Search size={17} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Mã đơn, tên shop hoặc tủ…"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                />
              </span>
            </label>
            <label>
              <span>Trạng thái</span>
              <Select
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value as OrderFilter);
                  setPage(1);
                }}
              >
                {sellerFilters.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {value === 'attention' ? 'Cần theo dõi' : label}
                  </option>
                ))}
              </Select>
            </label>
            <KioskFilter
              items={items.map((row) => ({ id: row.kioskId, name: row.kioskName }))}
              value={kioskFilter}
              onChange={(value) => {
                setKioskFilter(value);
                setPage(1);
              }}
            />
            <IconActionButton
              type="button"
              variant="outline"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
              action="reload"
              label="Làm mới"
            />
          </div>
          {query.isSuccess && (
            <div className="admin-preorder-results">
              <p role="status">
                Trang {displayPage} · {filtered.length}/{items.length} yêu cầu
              </p>
              {interventionCount > 0 && (
                <button
                  type="button"
                  className="admin-preorder-flag"
                  aria-pressed={filter === 'attention'}
                  onClick={() => {
                    setFilter(filter === 'attention' ? 'all' : 'attention');
                    setPage(1);
                  }}
                >
                  Cần theo dõi <strong>{interventionCount}</strong>
                </button>
              )}
            </div>
          )}
        </>
      )}
      <RefreshRegion>
        <Panel {...(mode === 'seller' ? { className: styles.sheetPanel } : {})}>
          {mode === 'seller' && (
            <>
              <div className={styles.filters}>
                <div className={styles.searchBar}>
                  <label className={styles.searchField}>
                    <span>Tìm đơn của shop</span>
                    <input
                      type="search"
                      value={search}
                      placeholder="Mã đơn, tên hoa hoặc kiosk…"
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setResultPage(1);
                      }}
                    />
                  </label>
                  <div className={styles.statusField}>
                    <label htmlFor="seller-order-status">Trạng thái đơn</label>
                    <CustomSelect
                      id="seller-order-status"
                      value={filter}
                      displayValue={
                        sellerStatusOptions.find((option) => option.value === filter)?.label ??
                        filterName
                      }
                      onValueChange={(value) => {
                        setFilter(value as OrderFilter);
                        setResultPage(1);
                      }}
                      options={sellerStatusOptions}
                    />
                  </div>
                  <label className={styles.dateField} htmlFor="seller-pickup-filter">
                    <span>Lọc theo ngày nhận</span>
                    <VietnamDateInput
                      id="seller-pickup-filter"
                      label="Lọc theo ngày nhận"
                      value={pickupDay}
                      onValueChange={(value) => {
                        setPickupDay(value);
                        setResultPage(1);
                      }}
                    />
                  </label>
                  <div className={styles.filterActions}>
                    {(search || pickupDay || filter !== 'all') && (
                      <IconActionButton
                        variant="outline"
                        onClick={() => {
                          setSearch('');
                          setPickupDay('');
                          setFilter('all');
                          setResultPage(1);
                        }}
                        action="clear"
                        label="Xóa bộ lọc"
                      />
                    )}

                    <IconActionButton
                      action="reload"
                      label="Tải lại đơn đặt trước"
                      disabled={query.isFetching}
                      onClick={() => query.refetch()}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
          {mode === 'member' && query.isError && !query.data && !history.isError && (
            <p role="alert">
              Chưa tải được đơn đặt trước; giao dịch mua hoa vẫn hiển thị bên dưới.
            </p>
          )}
          {mode === 'member' && query.isError && (
            <IconActionButton
              variant="outline"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
              action="reload"
              label="Tải lại đơn đặt trước"
            />
          )}
          {mode === 'member' && history.isError && (
            <div role="alert" className={customerStyles.historyNotice}>
              Chưa tải được giao dịch mua hoa. Bạn vẫn có thể xử lý đơn đặt trước.
              <IconActionButton
                variant="outline"
                onClick={() => history.refetch()}
                action="reload"
                label="Tải lại giao dịch"
              />
            </div>
          )}
          {query.isPending && (mode !== 'member' || history.isPending) ? (
            <p role="status">Đang tải yêu cầu…</p>
          ) : query.isError && !query.data && (mode !== 'member' || history.isError) ? (
            <div role="alert">
              <p>Chưa tải được yêu cầu.</p>
              {mode === 'seller' && (
                <Button
                  variant="outline"
                  disabled={query.isFetching}
                  onClick={() => query.refetch()}
                >
                  Thử lại
                </Button>
              )}
            </div>
          ) : (
            <>
              {mode !== 'seller' && !filtered.length && (
                <div
                  className={
                    mode === 'member'
                      ? `operations-empty ${customerStyles.memberEmpty}`
                      : 'operations-empty'
                  }
                  role="status"
                >
                  {mode === 'member' ? (
                    <Flower2 size={32} aria-hidden="true" />
                  ) : (
                    <ClipboardList size={32} aria-hidden="true" />
                  )}
                  <h3>
                    {mode === 'member'
                      ? history.isPending
                        ? 'Đang tải giao dịch…'
                        : loadedItems.length ||
                            query.data?.hasMore ||
                            history.data?.hasMore ||
                            page > 1
                          ? loadedItems.length
                            ? 'Không tìm thấy đơn phù hợp'
                            : 'Chưa có đơn ở trang này'
                          : 'Chưa có đơn hàng'
                      : items.length
                        ? 'Không tìm thấy yêu cầu phù hợp'
                        : 'Chưa có đơn đặt trước'}
                  </h3>
                  <p>
                    {items.length
                      ? mode === 'admin'
                        ? 'Thử đổi trạng thái hoặc từ khóa. Bộ lọc áp dụng cho trang đang xem.'
                        : 'Không có yêu cầu phù hợp bộ lọc trong trang này.'
                      : mode === 'member' &&
                          (filter !== 'all' || Boolean(searchNeedle)) &&
                          loadedItems.length > 0
                        ? 'Không có đơn phù hợp bộ lọc trong trang này. Thử xóa lọc hoặc kiểm tra trang khác.'
                        : mode === 'member' && page === 1
                          ? 'Chọn một mẫu hoa bạn thích và gửi mong muốn cho shop. Đơn của bạn sẽ xuất hiện tại đây.'
                          : 'Chưa có yêu cầu ở trang này.'}
                  </p>
                  {mode === 'member' &&
                    (filter !== 'all' || Boolean(searchNeedle)) &&
                    loadedItems.length > 0 && (
                      <IconActionButton
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setFilter('all');
                          setSearch('');
                        }}
                        action="clear"
                        label="Xóa bộ lọc"
                      />
                    )}
                  {mode === 'member' &&
                    !history.isPending &&
                    !history.isError &&
                    !query.isError &&
                    loadedItems.length === 0 &&
                    !query.data?.hasMore &&
                    !history.data?.hasMore &&
                    page === 1 && (
                      <Link href="/dat-hoa" className="button button-outline">
                        Khám phá hoa <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    )}
                </div>
              )}
              {mode === 'member' ? (
                <div className={customerStyles.orderGroups}>
                  <ul className="member-orders customer-order-list">
                    {displayItems.map(renderOrder)}
                  </ul>
                </div>
              ) : mode === 'seller' ? (
                <div className={styles.orderSheet}>
                  <div className={styles.sheetColumns} aria-hidden="true">
                    <span>Mã đơn</span>
                    <span>Mẫu hoa</span>
                    <span>Kiosk</span>
                    <span>Lịch nhận</span>
                    <span>Giá</span>
                    <span>Trạng thái</span>
                    <span>Thao tác</span>
                  </div>
                  {filtered.length ? (
                    <ul className={styles.orderList}>{displayItems.map(renderOrder)}</ul>
                  ) : (
                    <div className={styles.emptyState} role="status">
                      <h3>
                        {pickupDay
                          ? `Không có đơn nhận ngày ${displayVietnamDate(pickupDay)}`
                          : searchNeedle || filter !== 'all'
                            ? 'Không tìm thấy đơn phù hợp'
                            : 'Chưa có đơn đặt trước'}
                      </h3>
                      <p>
                        {searchNeedle || pickupDay || filter !== 'all'
                          ? 'Thử đổi hoặc xóa bộ lọc để xem các đơn khác.'
                          : 'Đơn đặt trước của khách sẽ hiển thị tại đây.'}
                      </p>
                    </div>
                  )}
                </div>
              ) : mode === 'admin' ? (
                <>
                  <WorkspaceTable label="Giám sát đơn đặt trước">
                    <table className="admin-monitor-table">
                      <thead>
                        <tr>
                          <th scope="col">Đơn / Mẫu hoa</th>
                          <th scope="col">Shop / Kiosk</th>
                          <th scope="col">Lịch nhận / Giá</th>
                          <th scope="col">Trạng thái</th>
                          <th scope="col">Chi tiết</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayItems.map((row) => (
                          <tr className="admin-monitor-order-row" key={row.id}>
                            <td data-label="Đơn / Mẫu hoa">
                              <strong>{row.orderCode || `Yêu cầu ${row.id.slice(0, 8)}`}</strong>
                              <span className="table-secondary">
                                {row.productName ||
                                  (row.kind === 'CUSTOM' ? 'Hoa theo yêu cầu' : 'Hoa có sẵn')}
                              </span>
                            </td>
                            <td data-label="Shop / Kiosk">
                              <strong>{row.shopName || '—'}</strong>
                              <span className="table-secondary">{row.kioskName || '—'}</span>
                            </td>
                            <td data-label="Lịch nhận / Giá">
                              <time dateTime={row.pickupAt}>{when(row.pickupAt)}</time>
                              <span className="table-secondary">
                                {row.quotedPrice == null ? 'Chưa báo giá' : money(row.quotedPrice)}
                              </span>
                            </td>
                            <td data-label="Trạng thái">
                              <span
                                className="table-badge"
                                data-state={
                                  row.ready && row.orderStatus === 'PAID'
                                    ? 'READY'
                                    : row.orderStatus || row.state
                                }
                              >
                                {statusName(row)}
                              </span>
                            </td>
                            <td>
                              <Button
                                type="button"
                                variant="outline"
                                aria-label={`Xem đơn ${row.orderCode || row.id}`}
                                onClick={() => setSelectedAdminOrderId(row.id)}
                              >
                                Xem
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </WorkspaceTable>
                  <Modal
                    open={!!selectedAdminOrder}
                    onClose={() => setSelectedAdminOrderId(null)}
                    title={`Đơn ${selectedAdminOrder?.orderCode || selectedAdminOrder?.id.slice(0, 8) || ''}`}
                    size="lg"
                    className="admin-monitor-dialog"
                  >
                    {selectedAdminOrder && (
                      <OrderActions
                        key={selectedAdminOrder.id}
                        row={selectedAdminOrder}
                        base={base}
                        mode="admin"
                        role={session.data?.role}
                        userId={session.data?.id}
                        page={page}
                        filter={filter}
                        onReload={async () => {
                          const fresh = await query.refetch();
                          const updated = fresh.data?.items.find(
                            (item) => item.id === selectedAdminOrder.id,
                          );
                          if (fresh.isError || !updated)
                            throw new Error('Order could not be reloaded.');
                          return updated;
                        }}
                      />
                    )}
                  </Modal>
                </>
              ) : (
                <ul className="admin-preorder-list">{displayItems.map(renderOrder)}</ul>
              )}
              {mode === 'seller' && query.data?.hasMore && (
                <div className={styles.loadMore}>
                  <p>Chưa tải hết đơn của shop. Tải thêm để tiếp tục tìm và thống kê.</p>
                  <Button
                    variant="outline"
                    disabled={query.isFetching}
                    onClick={() => setQueueLimit((value) => value + 50)}
                  >
                    Tải thêm đơn của shop
                  </Button>
                </div>
              )}
              {(mode === 'seller' || mode === 'admin'
                ? totalResultPages > 1
                : page > 1 ||
                  query.data?.hasMore ||
                  (mode === 'member' && history.data?.hasMore)) &&
                (mode === 'seller' ? (
                  <SellerPagination
                    ariaLabel="Phân trang đơn đặt trước"
                    page={displayPage}
                    totalPages={totalResultPages}
                    busy={query.isFetching}
                    onPageChange={setResultPage}
                  />
                ) : mode === 'member' ? (
                  <SellerPagination
                    ariaLabel="Phân trang đơn đặt trước"
                    page={displayPage}
                    hasMore={Boolean(query.data?.hasMore || history.data?.hasMore)}
                    busy={query.isFetching || history.isFetching}
                    onPageChange={changePage}
                  />
                ) : (
                  <nav className="order-pagination" aria-label="Phân trang đơn đặt trước">
                    <Button
                      variant="outline"
                      disabled={displayPage === 1 || query.isFetching}
                      onClick={() => changePage(displayPage - 1)}
                    >
                      <ArrowLeft size={15} aria-hidden="true" />
                      <span>Trang trước</span>
                    </Button>
                    <span className="order-page-indicator">Trang {displayPage}</span>
                    <Button
                      variant="outline"
                      disabled={displayPage >= totalResultPages || query.isFetching}
                      onClick={() => changePage(displayPage + 1)}
                    >
                      <span>Trang sau</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Button>
                  </nav>
                ))}
            </>
          )}
        </Panel>
      </RefreshRegion>
    </Container>
  );
}
