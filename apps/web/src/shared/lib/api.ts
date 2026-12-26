import { isDirectory, readDirectory } from './list-pages';
import { QueryClient } from '@tanstack/react-query';
import type { components } from '../../../../../packages/contracts/src/generated/api';

export type Session = components['schemas']['SessionResponse'];

export interface AuthConfig {
  googleClientId: string | null;
  googleEnabled: boolean;
  registrationEmailEnabled: boolean;
}

export interface RegisterPendingResponse {
  challengeId: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  message?: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}
export function isTransientSessionError(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 408 || error.status >= 500;
  return (
    error instanceof TypeError ||
    (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError'))
  );
}
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
});
// Catalog/reference reads do not need another request on every short window switch.
// Explicit edits and realtime invalidation still refresh them immediately.
for (const root of [
  'products',
  'dashboard-products',
  'seller-accessories',
  'preorder-accessories',
  'seller-payment-channel',
  'dashboard-seller-staff',
]) {
  queryClient.setQueryDefaults([root], { staleTime: 120_000 });
}
let refresh: Promise<boolean> | undefined;
let logoutRequest: Promise<void> | undefined;

export async function request<T>(
  path: string,
  body?: unknown,
  retry = true,
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  extraHeaders?: Record<string, string>,
  responseType: 'json' | 'text' = 'json',
  timeoutMs = 15_000,
  signal?: AbortSignal,
  pageInfo?: { hasMore: boolean },
): Promise<T> {
  const resolvedMethod = method ?? (body === undefined ? 'GET' : 'POST');
  if (
    resolvedMethod === 'GET' &&
    responseType === 'json' &&
    path.split('?')[0] === '/admin/sellers'
  ) {
    const params = new URLSearchParams(path.split('?')[1]);
    if (!params.has('page') && !params.has('pageSize')) {
      const rows: unknown[] = [];
      for (let page = 1; page <= 1000; page++) {
        params.set('page', String(page));
        const info = { hasMore: false };
        const batch = await request<unknown[]>(
          '/admin/sellers?' + params,
          undefined,
          retry,
          'GET',
          extraHeaders,
          'json',
          timeoutMs,
          signal,
          info,
        );
        rows.push(...batch);
        if (!info.hasMore) return rows as T;
        if (!batch.length) break;
      }
      throw new Error('Không tải được đầy đủ danh sách shop.');
    }
  }
  if (resolvedMethod === 'GET' && responseType === 'json' && isDirectory(path)) {
    return readDirectory(path, (url) =>
      request<unknown[] | { items: unknown[]; hasMore: boolean }>(
        url,
        undefined,
        retry,
        'GET',
        extraHeaders,
        'json',
        timeoutMs,
        signal,
      ),
    ) as Promise<T>;
  }
  const response = await fetch(`/api${path}`, {
    method: resolvedMethod,
    credentials: 'include',
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
      : AbortSignal.timeout(timeoutMs),
  });
  const anonymousAuthPaths = [
    '/auth/login',
    '/auth/admin/login',
    '/auth/logout',
    '/auth/google',
    '/auth/register',
    '/auth/register/verify',
    '/auth/config',
    '/auth/forgot-password',
    '/auth/reset-password',
  ];
  if (response.status === 401 && retry && !logoutRequest && !anonymousAuthPaths.includes(path)) {
    // A rotating refresh token must be consumed once even when several queries expire together.
    refresh ??= fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      signal: AbortSignal.timeout(15_000),
    })
      .then((result) => {
        if (result.status === 401) return false;
        if (!result.ok)
          throw new ApiError(
            result.status,
            'Chưa làm mới được phiên làm việc. Vui lòng thử lại.',
            'refresh_unavailable',
          );
        return true;
      })
      .finally(() => {
        refresh = undefined;
      });
    if (await refresh)
      return request<T>(
        path,
        body,
        false,
        resolvedMethod,
        extraHeaders,
        responseType,
        timeoutMs,
        signal,
        pageInfo,
      );
  }
  if (pageInfo) pageInfo.hasMore = response.headers.get('X-Has-More')?.toLowerCase() === 'true';
  if (!response.ok) {
    const problem = (await response.json().catch(() => ({}))) as {
      detail?: string;
      code?: string;
      title?: string;
      error?: string;
      message?: string;
      errors?: Record<string, string[] | string>;
    };
    const firstValidationError =
      problem.errors && typeof problem.errors === 'object'
        ? Object.values(problem.errors).flat().filter(Boolean)[0]
        : undefined;
    const default401 =
      path === '/auth/google'
        ? 'Tài khoản Google không hợp lệ hoặc phiên ủy quyền bị từ chối. Vui lòng thử lại.'
        : 'Email hoặc mật khẩu chưa đúng, hoặc phiên đã hết hạn.';
    const default403 =
      path === '/auth/google'
        ? 'Đăng nhập Google chưa được cho phép cho địa chỉ trang hiện tại. Hãy dùng email hoặc liên hệ hỗ trợ.'
        : 'Yêu cầu bị từ chối. Hãy tải lại trang; nếu lỗi còn tiếp diễn, liên hệ hỗ trợ.';
    throw new ApiError(
      response.status,
      (problem.detail === 'missing_seller_channel'
        ? 'Shop chưa cấu hình kênh nhận tiền PayOS. Bạn chưa bị tính tiền; vui lòng liên hệ shop.'
        : problem.detail === 'channel_not_active' || problem.detail === 'seller_channel_unavailable'
          ? 'Kênh nhận tiền của shop chưa sẵn sàng. Bạn chưa bị tính tiền; hãy thử lại sau.'
          : problem.detail === 'legacy_checkout' ||
              problem.detail === 'checkout_not_payable' ||
              problem.detail === 'receiver_account_mismatch'
            ? problem.title
            : problem.detail) ||
        problem.error ||
        firstValidationError ||
        problem.message ||
        problem.title ||
        (response.status === 401
          ? default401
          : response.status === 403
            ? default403
            : response.status === 429
              ? 'Bạn thao tác hơi nhanh. Hãy thử lại sau một phút.'
              : 'Chưa xử lý được yêu cầu. Bạn thử lại nhé.'),
      problem.code || problem.detail,
    );
  }
  return response.status === 204
    ? (undefined as T)
    : ((responseType === 'text' ? response.text() : response.json()) as Promise<T>);
}

export function logoutSession(): Promise<void> {
  logoutRequest ??= (async () => {
    // Do not wait here: some query functions do not consume React Query's abort signal,
    // so awaiting cancellation can leave the logout button stuck in its busy state.
    void queryClient.cancelQueries();

    // Wait for token rotation that started before logout, then revoke the newest token.
    const pendingRefresh = refresh;
    if (pendingRefresh) await pendingRefresh.catch(() => false);

    await request<void>('/auth/logout', {}, false);
    queryClient.clear();
  })().finally(() => {
    logoutRequest = undefined;
  });

  return logoutRequest;
}
export type PersonalBankInfo = Omit<components['schemas']['PersonalBankInfo'], 'accountNumber'>;
export type AccountProfile = Omit<components['schemas']['UserProfileResponse'], 'bank'> & {
  bank: PersonalBankInfo | null;
};
export type UpdateProfilePayload = components['schemas']['UpdateUserProfileRequest'];

export interface BankRevealResponse {
  accountNumber: string;
}

export interface ContactEmailChallenge {
  challengeId: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  message?: string;
}

export interface VerifyContactEmailPayload {
  challengeId: string;
  code: string;
}

export const sessionQuery = {
  queryKey: ['session'],
  queryFn: () => request<Session>('/auth/me'),
  staleTime: 30_000,
  retry: (failureCount: number, error: Error) => failureCount < 2 && isTransientSessionError(error),
  retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 5000),
  retryOnMount: false,
  refetchOnWindowFocus: (query: { state: { error: Error | null } }) =>
    !(query.state.error instanceof ApiError && query.state.error.status === 401),
};
