import type { components } from '../../../../../packages/contracts/src/generated/api';
import { ApiError } from '@/shared/lib/api';
import { emailPattern, hasControlChars } from './profile.schemas';

export type SellerShopProfile = components['schemas']['SellerShopProfileResponse'];
export type SellerShopProfileUpdate = components['schemas']['UpdateSellerShopProfileRequest'];

const vnShopPhonePattern = /^0[35789][0-9]{8}$/;

export function normalizeShopPhone(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith('+84') ? `0${trimmed.slice(3)}` : trimmed;
}

export type ShopProfilePatchResult =
  | { kind: 'error'; message: string }
  | { kind: 'unchanged' }
  | { kind: 'patch'; payload: SellerShopProfileUpdate };

export function buildSellerShopProfilePatch(
  current: Pick<SellerShopProfile, 'shopName' | 'phone' | 'contactEmail' | 'address'>,
  draft: { shopName: string; phone: string; contactEmail: string; address: string },
): ShopProfilePatchResult {
  const trimmedName = draft.shopName.trim();
  const normalizedPhone = normalizeShopPhone(draft.phone);
  const currentPhone = normalizeShopPhone(current.phone ?? '');
  const trimmedEmail = draft.contactEmail.trim();
  const currentEmail = (current.contactEmail ?? '').trim();
  const trimmedAddress = draft.address.trim();
  const currentAddress = (current.address ?? '').trim();

  if (trimmedName.length < 2 || trimmedName.length > 120 || hasControlChars(trimmedName)) {
    return {
      kind: 'error',
      message: 'Tên cửa hàng phải từ 2 đến 120 ký tự và không chứa ký tự điều khiển.',
    };
  }

  const nameChanged = trimmedName !== current.shopName.trim();
  const phoneChanged = normalizedPhone !== currentPhone;
  const emailChanged = trimmedEmail.toLowerCase() !== currentEmail.toLowerCase();

  if (phoneChanged && !vnShopPhonePattern.test(normalizedPhone)) {
    return {
      kind: 'error',
      message: 'Số điện thoại cửa hàng phải gồm 10 chữ số Việt Nam (ví dụ: 0901234567).',
    };
  }

  if (emailChanged) {
    if (!trimmedEmail) {
      return {
        kind: 'error',
        message: 'Hãy nhập email liên hệ đã xác minh hoặc giữ nguyên email cũ.',
      };
    }
    if (trimmedEmail.length > 254 || !emailPattern.test(trimmedEmail)) {
      return {
        kind: 'error',
        message: 'Email liên hệ cửa hàng chưa đúng định dạng.',
      };
    }
  }

  if (trimmedAddress.length > 300 || hasControlChars(trimmedAddress)) {
    return {
      kind: 'error',
      message: 'Địa chỉ shop tối đa 300 ký tự và không chứa ký tự điều khiển.',
    };
  }

  const addressChanged = trimmedAddress !== currentAddress;

  if (!nameChanged && !phoneChanged && !emailChanged && !addressChanged) {
    return { kind: 'unchanged' };
  }

  return {
    kind: 'patch',
    payload: {
      shopName: nameChanged ? trimmedName : null,
      phone: phoneChanged ? normalizedPhone : null,
      contactEmail: emailChanged ? trimmedEmail : null,
      address: addressChanged ? trimmedAddress : null,
    },
  };
}

export function sellerShopProfileErrorMessage(cause: unknown, fallback: string): string {
  if (cause instanceof ApiError) {
    if (cause.status === 403) {
      return 'Chỉ có thể xem và cập nhật thông tin cửa hàng khi shop đang hoạt động hoặc quá hạn kỳ thuê.';
    }
    return cause.message;
  }
  return fallback;
}
