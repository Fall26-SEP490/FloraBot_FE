import {
  ApiError,
  request,
  type Session,
  type AuthConfig,
  type RegisterPendingResponse,
} from '@/shared/lib/api';

export function fetchAuthConfig(): Promise<AuthConfig> {
  return request<AuthConfig>('/auth/config');
}

/**
 * One sign-in form for every role. The backend keeps separate member and operations
 * endpoints and never reveals which one an email belongs to, so only a rejected
 * member sign-in (401) is retried against operations. Other errors are not retried.
 */
export async function loginWithEmail(payload: {
  email: string;
  password: string;
}): Promise<Session> {
  try {
    return await request<Session>('/auth/login', payload);
  } catch (cause) {
    if (!(cause instanceof ApiError) || cause.status !== 401) throw cause;
    return request<Session>('/auth/admin/login', payload);
  }
}

export function loginWithGoogle(payload: { idToken: string }): Promise<Session> {
  return request<Session>('/auth/google', payload);
}

export function registerWithEmail(payload: {
  fullName: string;
  email: string;
  password: string;
}): Promise<RegisterPendingResponse> {
  return request<RegisterPendingResponse>('/auth/register', payload);
}

export function verifyRegistrationOtp(payload: {
  challengeId: string;
  code: string;
}): Promise<Session> {
  return request<Session>('/auth/register/verify', payload);
}

export function requestPasswordReset(payload: { email: string }): Promise<void> {
  return request<void>('/auth/forgot-password', payload);
}

export function confirmPasswordReset(payload: {
  token: string;
  newPassword: string;
}): Promise<void> {
  return request<void>('/auth/reset-password', payload);
}

export function linkGoogleAccount(payload: { idToken: string }): Promise<{ message: string }> {
  return request<{ message: string }>('/member/google/link', payload);
}
