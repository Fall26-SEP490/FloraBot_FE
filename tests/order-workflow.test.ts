import { describe, expect, it, vi } from 'vitest';
import {
  canSendPreorderPickupOtp,
  customerOrderHint,
  customerOrderActionLabel,
  matchesOrderFilter,
  needsOrderAction,
  orderClosed,
  orderNextStep,
  orderStage,
  requestPickupElapsed,
  sellerOrderActionLabel,
  statusName,
} from '../apps/web/src/features/orders/orders.utils';

describe('Order guidance follows backend state', () => {
  it('removes unquoted requests past their appointment from the quote queue without changing paid orders', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T15:00:00Z'));
    try {
      const row = {
        state: 'REQUESTED',
        orderStatus: null,
        ready: false,
        pickupAt: '2026-12-03T15:00:00Z',
      };
      expect(requestPickupElapsed(row)).toBe(true);
      expect(statusName(row as Parameters<typeof statusName>[0])).toBe('Đã quá lịch nhận');
      expect(needsOrderAction(row, 'seller')).toBe(false);
      expect(matchesOrderFilter(row, 'requested', 'seller')).toBe(false);
      expect(matchesOrderFilter(row, 'closed', 'seller')).toBe(true);
      expect(sellerOrderActionLabel(row)).toBe('Xem đơn');
      expect(requestPickupElapsed({ ...row, pickupAt: '2026-12-03T15:00:01Z' })).toBe(false);
      expect(requestPickupElapsed({ ...row, pickupAt: 'invalid' })).toBe(false);
      expect(requestPickupElapsed({ ...row, state: 'ORDERED', orderStatus: 'PAID' })).toBe(false);
      expect(requestPickupElapsed({ ...row, state: 'QUOTED' })).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
  it('distinguishes a quote, confirmed money, stock readiness and physical completion', () => {
    const quote = { state: 'QUOTED', orderStatus: null, ready: false };
    const paid = { state: 'ORDERED', orderStatus: 'PAID', ready: false };
    const stocked = { ...paid, ready: true };
    expect([orderStage(quote), orderStage(paid), orderStage(stocked)]).toEqual([1, 2, 3]);
    expect(orderStage({ ...stocked, orderStatus: 'COMPLETED' })).toBe(4);
    expect(needsOrderAction(quote, 'member')).toBe(true);
    expect(needsOrderAction(paid, 'member')).toBe(false);
    expect(needsOrderAction(paid, 'seller')).toBe(true);
    expect(needsOrderAction(stocked, 'seller')).toBe(false);
    expect(orderNextStep(stocked, 'member')).toContain('chưa xác nhận cửa đã mở');
  });
  it('routes failures to operations instead of offering another device command', () => {
    const failed = { state: 'ORDERED', orderStatus: 'DISPENSE_FAILED', ready: false };
    expect(needsOrderAction(failed, 'admin')).toBe(true);
    expect(orderNextStep(failed, 'member')).toContain('Không tự gửi lại');
    expect(matchesOrderFilter(failed, 'ready', 'member')).toBe(false);
  });
  it.each(['CANCELLED', 'EXPIRED', 'REFUNDED', 'COMPLETED'])('treats %s as ended', (status) => {
    const row = { state: 'ORDERED', orderStatus: status, ready: false };
    expect(orderClosed(row)).toBe(true);
    expect(needsOrderAction(row, 'member')).toBe(false);
    expect(matchesOrderFilter(row, 'closed', 'admin')).toBe(true);
  });
  it('enforces Seller pickup OTP eligibility strictly', () => {
    const now = Date.parse('2026-10-31T10:00:00Z');
    const validRow = {
      kind: 'CUSTOM' as const,
      state: 'ORDERED',
      orderStatus: 'PAID',
      ready: true,
      pickupBefore: '2026-10-31T12:00:00Z',
    };
    expect(canSendPreorderPickupOtp(validRow, 'SELLER', now)).toBe(true);
    expect(canSendPreorderPickupOtp(validRow, 'SELLER_STAFF', now)).toBe(false);
    expect(canSendPreorderPickupOtp(validRow, 'CUSTOMER', now)).toBe(false);
    expect(canSendPreorderPickupOtp({ ...validRow, kind: 'STOCK' }, 'SELLER', now)).toBe(false);
    expect(canSendPreorderPickupOtp({ ...validRow, state: 'QUOTED' }, 'SELLER', now)).toBe(false);
    expect(
      canSendPreorderPickupOtp({ ...validRow, orderStatus: 'DISPENSING' }, 'SELLER', now),
    ).toBe(false);
    expect(canSendPreorderPickupOtp({ ...validRow, orderStatus: 'COMPLETED' }, 'SELLER', now)).toBe(
      false,
    );
    expect(canSendPreorderPickupOtp({ ...validRow, ready: false }, 'SELLER', now)).toBe(false);
    expect(
      canSendPreorderPickupOtp(
        { ...validRow, pickupBefore: '2026-10-31T09:59:59Z' },
        'SELLER',
        now,
      ),
    ).toBe(false);
  });
});

describe('Customer language follows the actual order state', () => {
  it.each([
    ['RETRIEVAL_PENDING', 'Shop đang thu hồi hoa'],
    ['STORE_PICKUP_READY', 'Nhận tại cửa hàng'],
    ['STORE_PICKUP_REVIEW', 'Shop đang xử lý việc nhận hoa'],
  ])('uses the shop status %s for paid or dispensing orders', (state, label) => {
    const row = { state, orderStatus: 'PAID', ready: false };
    expect(statusName(row as Parameters<typeof statusName>[0])).toBe(label);
    expect(
      statusName({ ...row, orderStatus: 'DISPENSING' } as Parameters<typeof statusName>[0]),
    ).toBe(label);
    expect(customerOrderHint(row)).toBe(label);
    expect(matchesOrderFilter(row, 'preparing', 'seller')).toBe(false);
    expect(sellerOrderActionLabel(row)).toBe('Xem chi tiết nhận tại shop');
  });

  it.each([
    ['REQUESTED', null, false, 'Shop đang xem yêu cầu', 'Xem tiến độ'],
    ['QUOTED', null, false, 'chỉ thanh toán sau khi đồng ý báo giá', 'Xem báo giá'],
    ['ORDERED', 'AWAITING_PAYMENT', false, 'chờ đơn cập nhật trạng thái', 'Xem thanh toán'],
    ['ORDERED', 'PAID', false, 'bạn chưa cần đến tủ', 'Xem tiến độ'],
    ['ORDERED', 'PAID', true, 'Kiểm tra giờ nhận', 'Xem hướng dẫn nhận'],
    ['CANCELLED', 'DISPENSE_FAILED', false, 'Giữ biên nhận', 'Theo dõi xử lý'],
    ['ORDERED', 'COMPLETED', true, 'Bạn đã nhận hoa', 'Xem lại đơn'],
    ['ORDERED', 'REFUNDED', false, 'Đơn đã được hoàn tiền', 'Xem lại đơn'],
  ])(
    '%s / %s describes the next step without technical jargon',
    (state, orderStatus, ready, text, action) => {
      const phase = {
        state: String(state),
        orderStatus: orderStatus as string | null,
        ready: Boolean(ready),
      };
      expect(customerOrderHint(phase)).toContain(text);
      expect(customerOrderActionLabel(phase)).toBe(action);
      expect(customerOrderHint(phase)).not.toMatch(/backend|lệnh thiết bị/);
    },
  );
});
