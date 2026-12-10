import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { ApiError, queryClient, request, type Session } from '@/shared/lib/api';
import type {
  CreateKioskApplicationRequest,
  KioskApplicationResponse,
  KioskRentalOffer,
  PaymentLinkResponse,
} from '../../installations/installations.types';
import { KIOSK_STATUS_LABELS } from '../../installations/installations.constants';
import { validatePayosCheckoutUrl } from '../../installations/installations.utils';
import { rentalOfferTerms } from '../onboarding.utils';
import { rememberPaymentReturn } from '../../orders/payment-return';

export function useKioskApplicationActions(sessionData: Session | undefined) {
  const router = useRouter();

  const [submitError, setSubmitError] = useState('');
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');

  // Validated checkout opens the embedded payment dialog.
  const [validatedCheckoutUrl, setValidatedCheckoutUrl] = useState<string | null>(null);
  const [latestPaymentData, setLatestPaymentData] = useState<PaymentLinkResponse | null>(null);
  const [issuedApplicationIds, setIssuedApplicationIds] = useState<string[]>([]);
  const [checkoutApplicationId, setCheckoutApplicationId] = useState<string | null>(null);
  const [paymentLinkError, setPaymentLinkError] = useState('');
  const [reconcileNotice, setReconcileNotice] = useState('');
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [refreshingSession, setRefreshingSession] = useState(false);

  const errorBannerRef = useRef<HTMLDivElement>(null);
  const applicationKey = ['current-kiosk-application', sessionData?.id];

  // Submit application mutation
  const applyMutation = useMutation({
    mutationFn: async ({
      data,
      acceptedTerms,
    }: {
      data: CreateKioskApplicationRequest;
      acceptedTerms: string;
    }) => {
      const offers = await request<KioskRentalOffer[]>('/kiosk-rental-inventory');
      const kiosk = offers.find((offer) => offer.id === data.kioskId);
      queryClient.setQueryData(['kiosk-rental-offers', sessionData?.id], offers);
      if (!kiosk || rentalOfferTerms(kiosk) !== acceptedTerms) {
        throw new ApiError(
          409,
          kiosk ? 'Thông tin tủ hoặc giá thuê đã thay đổi.' : 'Tủ đã chọn không còn khả dụng.',
        );
      }
      return sessionData?.role === 'SELLER'
        ? request<KioskApplicationResponse>('/me/kiosk-applications', { kioskId: data.kioskId })
        : request<KioskApplicationResponse>('/member/kiosk-applications', data);
    },
    onSuccess: (created) => {
      setSubmitError('');
      queryClient.setQueryData(['current-kiosk-application', sessionData?.id], created);
      void queryClient.invalidateQueries({
        queryKey: ['current-kiosk-application', sessionData?.id],
      });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.status === 409 || err.status === 404) {
          setSubmitError(`${err.message} Hãy kiểm tra lại tủ trong kho và hồ sơ hiện tại.`);
          void queryClient.invalidateQueries({ queryKey: ['kiosk-rental-offers'] });
          void queryClient.invalidateQueries({
            queryKey: ['current-kiosk-application', sessionData?.id],
          });
        } else if (
          err.message === 'Seller is not active' ||
          err.message === 'Seller is not eligible to request a kiosk'
        ) {
          setSubmitError(
            'Tài khoản cửa hàng chưa kích hoạt hoặc không đủ điều kiện thuê thêm kiosk. Vui lòng kiểm tra lại trạng thái shop tại mục Gói & Thuê kiosk.',
          );
        } else if (
          err.message === 'Contact, location or bank profile is incomplete' ||
          err.message === 'Shop, kiosk location or bank profile is incomplete'
        ) {
          setSubmitError(
            'Hồ sơ cửa hàng chưa có đủ thông tin ngân hàng hoặc thông tin liên hệ. Vui lòng vào Cài đặt Shop để cập nhật tài khoản nhận tiền.',
          );
        } else {
          setSubmitError(err.message);
        }
      } else {
        setSubmitError(
          'Không thể gửi hồ sơ lúc này. Dữ liệu đã nhập được giữ nguyên, vui lòng thử lại.',
        );
      }
      errorBannerRef.current?.focus();
    },
  });

  // Get payment link mutation (fail-closed security validation)
  const paymentLinkMutation = useMutation({
    mutationFn: (applicationId: string) =>
      request<PaymentLinkResponse>(
        `/member/kiosk-applications/${applicationId}/payment-link`,
        undefined,
        true,
        'POST',
      ),
    onSuccess: (data, applicationId) => {
      setPaymentLinkError('');
      setLatestPaymentData(data);
      const validation = validatePayosCheckoutUrl(data.checkoutUrl);
      if (validation.valid && validation.url) {
        setIssuedApplicationIds((current) =>
          current.includes(applicationId) ? current : [...current, applicationId],
        );
        rememberPaymentReturn(sessionData?.id, data.orderCode, {
          kind: 'rental',
          resourceId: applicationId,
        });
        setValidatedCheckoutUrl(validation.url);
      } else {
        setValidatedCheckoutUrl(null);
        setLatestPaymentData(null);
        setPaymentLinkError(
          validation.error || 'Địa chỉ thanh toán payOS không thuộc máy chủ được cấp phép.',
        );
      }
    },
    onError: (err) => {
      setValidatedCheckoutUrl(null);
      if (err instanceof ApiError) {
        if (err.status === 503) {
          setPaymentLinkError(
            'Cổng thanh toán payOS đang bảo trì hoặc chưa được cấu hình (mã 503). Vui lòng thử lại sau hoặc liên hệ hỗ trợ.',
          );
        } else if (err.status === 502) {
          setPaymentLinkError(
            'Không kết nối được với cổng thanh toán payOS (mã 502). Vui lòng thử lại sau ít phút.',
          );
        } else {
          setPaymentLinkError(err.message);
        }
      } else {
        setPaymentLinkError('Lỗi kết nối khi tạo liên kết thanh toán. Vui lòng thử lại.');
      }
    },
  });
  function openCheckout(applicationId: string) {
    if (paymentLinkMutation.isPending) return;
    setCheckoutApplicationId(applicationId);
    setValidatedCheckoutUrl(null);
    setLatestPaymentData(null);
    setPaymentLinkError('');
    paymentLinkMutation.mutate(applicationId);
  }

  // Reconcile payment mutation (dynamic status message)
  const reconcileMutation = useMutation({
    mutationFn: (applicationId: string) =>
      request<KioskApplicationResponse>(
        `/member/kiosk-applications/${applicationId}/reconcile`,
        undefined,
        true,
        'POST',
      ),
    onSuccess: (updated) => {
      const status = updated.status;
      if (status === 'PAID_REVIEW') {
        setReconcileNotice(
          'Đã xác nhận thanh toán thành công qua cổng thanh toán! Hồ sơ đã chuyển sang Chờ xem xét.',
        );
      } else if (status === 'REFUND_PENDING') {
        setReconcileNotice(
          'Giao dịch thanh toán đến muộn sau khi hồ sơ đã hủy. Khoản phí đã được chuyển sang quy trình hoàn tiền.',
        );
      } else {
        setReconcileNotice(
          `Trạng thái hồ sơ sau đối soát: ${KIOSK_STATUS_LABELS[status] || status}.`,
        );
      }
      queryClient.setQueryData(applicationKey, updated);
      void queryClient.invalidateQueries({
        queryKey: ['current-kiosk-application', sessionData?.id],
      });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setReconcileNotice(
            'Giao dịch chưa hoàn tất trên cổng thanh toán hoặc đã được xử lý trước đó.',
          );
        } else {
          setReconcileNotice(err.message);
        }
      } else {
        setReconcileNotice('Chưa đối soát được giao dịch máy chủ. Vui lòng thử lại.');
      }
    },
  });

  // Cancel application mutation
  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      request<KioskApplicationResponse>(`/member/kiosk-applications/${id}/cancel`, { reason }),
    onSuccess: (updated) => {
      setCancelDialogOpen(false);
      setCancelReason('');
      setCancelError('');
      queryClient.setQueryData(applicationKey, updated);
      void queryClient.invalidateQueries({
        queryKey: ['current-kiosk-application', sessionData?.id],
      });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setCancelError(err.message);
      } else {
        setCancelError('Chưa hủy được hồ sơ. Vui lòng thử lại.');
      }
    },
  });

  // Handover refresh session: POST /auth/refresh then GET /auth/me, require SELLER + sellerId
  const handleActiveSessionRefresh = async () => {
    setRefreshingSession(true);
    setRefreshError(null);
    try {
      const refreshRes = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        signal: AbortSignal.timeout(15000),
      });
      if (!refreshRes.ok) {
        throw new Error('Không thể làm mới phiên làm việc.');
      }
      const me = await request<Session>('/auth/me');
      if (me.role === 'SELLER' && me.sellerId) {
        queryClient.clear();
        queryClient.setQueryData(['session'], me);
        router.push('/seller/products');
      } else {
        setRefreshError(
          'Hệ thống chưa ghi nhận quyền Chủ shop trên máy chủ. Bạn vui lòng đăng nhập lại để cập nhật phiên làm việc.',
        );
      }
    } catch {
      setRefreshError(
        'Không thể làm mới phiên đăng nhập tự động. Vui lòng đăng nhập lại để truy cập không gian Chủ shop.',
      );
    } finally {
      setRefreshingSession(false);
    }
  };

  return {
    submitError,
    setSubmitError,
    errorBannerRef,
    cancelDialogOpen,
    setCancelDialogOpen,
    cancelReason,
    setCancelReason,
    cancelError,
    setCancelError,
    validatedCheckoutUrl,
    latestPaymentData,
    issuedApplicationIds,
    checkoutApplicationId,
    openCheckout,
    closeCheckout: () => setCheckoutApplicationId(null),
    paymentLinkError,
    reconcileNotice,
    refreshError,
    refreshingSession,
    applyMutation,
    paymentLinkMutation,
    reconcileMutation,
    cancelMutation,
    handleActiveSessionRefresh,
  };
}
