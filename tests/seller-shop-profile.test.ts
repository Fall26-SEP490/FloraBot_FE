import { describe, expect, it } from 'vitest';
import { ApiError } from '../apps/web/src/shared/lib/api';
import {
  buildSellerShopProfilePatch,
  sellerShopProfileErrorMessage,
} from '../apps/web/src/features/profile/seller-shop-profile.utils';

const baseShop = {
  shopName: 'Shop Hoa An',
  phone: '0901234567',
  contactEmail: 'shop@florabot.vn',
  address: '12 Lê Lợi',
};

describe('buildSellerShopProfilePatch', () => {
  it('returns unchanged when trimmed values match current shop', () => {
    expect(
      buildSellerShopProfilePatch(baseShop, {
        shopName: '  Shop Hoa An  ',
        phone: '+84901234567',
        contactEmail: 'SHOP@FLORABOT.VN',
        address: ' 12 Lê Lợi ',
      }),
    ).toEqual({ kind: 'unchanged' });
  });

  it('sends only changed fields and normalizes phone and address', () => {
    expect(
      buildSellerShopProfilePatch(baseShop, {
        shopName: '  Hoa Mộc Studio ',
        phone: '+84912345678',
        contactEmail: 'shop@florabot.vn',
        address: ' 23 Lê Lợi ',
      }),
    ).toEqual({
      kind: 'patch',
      payload: {
        shopName: 'Hoa Mộc Studio',
        phone: '0912345678',
        contactEmail: null,
        address: '23 Lê Lợi',
      },
    });
  });

  it('rejects clearing an existing shop contact email', () => {
    const result = buildSellerShopProfilePatch(baseShop, {
      shopName: 'Shop Hoa An',
      phone: '0901234567',
      contactEmail: '   ',
      address: baseShop.address,
    });
    expect(result).toEqual({
      kind: 'error',
      message: 'Hãy nhập email liên hệ đã xác minh hoặc giữ nguyên email cũ.',
    });
  });

  it('allows updating shop name when shop has no contact email yet', () => {
    const result = buildSellerShopProfilePatch(
      { ...baseShop, contactEmail: null },
      {
        shopName: 'Shop Hoa Mới',
        phone: '0901234567',
        contactEmail: '',
        address: baseShop.address,
      },
    );
    expect(result).toEqual({
      kind: 'patch',
      payload: {
        shopName: 'Shop Hoa Mới',
        phone: null,
        contactEmail: null,
        address: null,
      },
    });
  });

  it('rejects invalid phone, invalid email, and control characters in shop name', () => {
    expect(
      buildSellerShopProfilePatch(baseShop, {
        shopName: 'Shop\u0007Bad',
        phone: '0901234567',
        contactEmail: 'shop@florabot.vn',
        address: baseShop.address,
      }).kind,
    ).toBe('error');

    expect(
      buildSellerShopProfilePatch(baseShop, {
        shopName: 'Shop Hoa An',
        phone: '12345',
        contactEmail: 'shop@florabot.vn',
        address: baseShop.address,
      }).kind,
    ).toBe('error');

    expect(
      buildSellerShopProfilePatch(baseShop, {
        shopName: 'Shop Hoa An',
        phone: '0901234567',
        contactEmail: 'not-an-email',
        address: baseShop.address,
      }).kind,
    ).toBe('error');
  });

  it('maps 403 shop profile access errors to clear Vietnamese guidance', () => {
    expect(sellerShopProfileErrorMessage(new ApiError(403, 'Forbidden'), 'fallback')).toContain(
      'hoạt động hoặc quá hạn kỳ thuê',
    );
    expect(
      sellerShopProfileErrorMessage(
        new ApiError(409, 'Hãy xác minh email qua /api/account/contact-email'),
        'fallback',
      ),
    ).toContain('xác minh email');
  });
});
