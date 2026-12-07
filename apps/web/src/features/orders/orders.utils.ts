const ORDER_STATES: Record<string, string> = {
  AWAITING_PAYMENT: 'Chờ thanh toán',
  PAID: 'Shop đang chuẩn bị',
  DISPENSING: 'Đang nhận hoa tại tủ',
  COMPLETED: 'Đã nhận hoa',
  EXPIRED: 'Hết hạn thanh toán',
  CANCELLED: 'Đã hủy',
  DISPENSE_FAILED: 'Chờ xử lý hoàn tiền',
  REFUNDED: 'Đã hoàn tiền',
  DISPUTED: 'Đang xử lý phản ánh',
};

const REQUEST_STATES: Record<string, string> = {
  REQUESTED: 'Chờ shop báo giá',
  QUOTED: 'Đã có báo giá',
  REJECTED: 'Shop chưa thể nhận đơn',
  CANCELLED: 'Đã hủy',
  ORDERED: 'Đã tạo đơn',
  RETRIEVAL_PENDING: 'Shop đang thu hồi hoa',
  STORE_PICKUP_READY: 'Nhận tại cửa hàng',
  STORE_PICKUP_REVIEW: 'Shop đang xử lý việc nhận hoa',
};
import type { OrderFilter, OrderMode, OrderPhase, WebOrder } from './orders.types';

export const money = (value: number) => value.toLocaleString('vi-VN') + ' đ';

export const when = (value: string) =>
  new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

export function requestPickupElapsed(row: OrderPhase, now = Date.now()): boolean {
  if (row.state !== 'REQUESTED' || row.orderStatus || !row.pickupAt) return false;
  const pickup = Date.parse(row.pickupAt);
  return Number.isFinite(pickup) && pickup <= now;
}

export function isStorePickup(state: string) {
  return ['RETRIEVAL_PENDING', 'STORE_PICKUP_READY', 'STORE_PICKUP_REVIEW'].includes(state);
}

export const statusName = (row: WebOrder) =>
  isStorePickup(row.state)
    ? REQUEST_STATES[row.state]
    : requestPickupElapsed(row)
      ? 'Đã quá lịch nhận'
      : row.orderStatus === 'PAID' && row.ready
        ? 'Hoa đã sẵn sàng tại tủ'
        : row.orderStatus
          ? ORDER_STATES[row.orderStatus] || row.orderStatus
          : REQUEST_STATES[row.state] || row.state;

export function canSendPreorderPickupOtp(
  row: Pick<WebOrder, 'kind' | 'state' | 'orderStatus' | 'ready' | 'pickupBefore'>,
  role: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (role !== 'SELLER') return false;
  if (row.kind !== 'CUSTOM') return false;
  if (row.state !== 'ORDERED') return false;
  if (row.orderStatus !== 'PAID') return false;
  if (!row.ready) return false;
  if (!row.pickupBefore) return false;
  const pickupBeforeTime = new Date(row.pickupBefore).getTime();
  if (Number.isNaN(pickupBeforeTime) || pickupBeforeTime <= nowMs) return false;
  return true;
}

export function orderStage(row: OrderPhase): number {
  if (row.orderStatus === 'COMPLETED') return 4;
  if (isStorePickup(row.state)) return 3;
  if (row.ready || row.orderStatus === 'DISPENSING') return 3;
  if (row.orderStatus === 'PAID') return 2;
  if (row.orderStatus === 'AWAITING_PAYMENT' || row.state === 'QUOTED') return 1;
  return 0;
}

export function orderClosed(row: OrderPhase) {
  return (
    requestPickupElapsed(row) ||
    ['COMPLETED', 'CANCELLED', 'EXPIRED', 'REFUNDED'].includes(row.orderStatus ?? row.state) ||
    row.state === 'REJECTED'
  );
}

export function needsOrderAction(row: OrderPhase, mode: OrderMode) {
  if (orderClosed(row)) return false;
  if (mode === 'member') return row.state === 'QUOTED' || row.orderStatus === 'AWAITING_PAYMENT';
  if (mode === 'seller')
    return (
      (!row.orderStatus && row.state === 'REQUESTED') ||
      (row.orderStatus === 'PAID' && !row.ready && row.state === 'ORDERED')
    );
  return ['DISPUTED', 'DISPENSE_FAILED'].includes(row.orderStatus ?? '');
}

export function matchesOrderFilter(row: OrderPhase, filter: OrderFilter, mode: OrderMode) {
  switch (filter) {
    case 'attention':
      return needsOrderAction(row, mode);
    case 'tracking':
      return !orderClosed(row) && !needsOrderAction(row, mode);
    case 'requested':
      return !orderClosed(row) && !row.orderStatus && row.state === 'REQUESTED';
    case 'quoted':
      return !row.orderStatus && row.state === 'QUOTED';
    case 'payment':
      return row.orderStatus === 'AWAITING_PAYMENT';
    case 'preparing':
      return row.orderStatus === 'PAID' && !row.ready && row.state === 'ORDERED';
    case 'ready':
      return row.ready && row.orderStatus === 'PAID';
    case 'closed':
      return orderClosed(row);
    default:
      return true;
  }
}

export function orderNextStep(row: OrderPhase, mode: OrderMode) {
  if (isStorePickup(row.state)) return REQUEST_STATES[row.state];
  if (requestPickupElapsed(row))
    return 'Đã quá lịch nhận khi chưa có báo giá. Liên hệ shop để thống nhất lịch mới và gửi lại yêu cầu.';
  if (row.orderStatus === 'COMPLETED')
    return 'Đã hoàn tất theo trạng thái backend. Biên nhận lưu thông tin giao dịch và hỗ trợ phản ánh.';
  if (orderClosed(row))
    return 'Yêu cầu đã kết thúc. Khoản hoàn, nếu có, được theo dõi qua biên nhận và quy trình admin.';
  if (row.orderStatus === 'DISPUTED' || row.orderStatus === 'DISPENSE_FAILED')
    return 'Giữ biên nhận để theo dõi phản ánh hoặc khoản hoàn. Không tự gửi lại lệnh thiết bị.';
  if (row.orderStatus === 'DISPENSING')
    return 'Theo dõi trạng thái nhận hoa từ backend. Chỉ cảm biến hoặc quy trình vận hành hợp lệ mới xác nhận đã nhận.';
  if (row.ready)
    return 'Hoa đã được shop ghi nhận tại tủ. Khách đến đúng địa điểm và thời gian trên đơn; trạng thái này chưa xác nhận cửa đã mở.';
  if (row.orderStatus === 'PAID')
    return mode === 'seller'
      ? 'Chuẩn bị đúng mẫu đã chốt, đặt vào ô hợp lệ tại tủ nhận rồi ghi nhận nạp hoa.'
      : 'Thanh toán đã được xác nhận. Chờ shop chuẩn bị và thông báo hoa sẵn sàng.';
  if (row.orderStatus === 'AWAITING_PAYMENT')
    return 'Khách thanh toán trong thời hạn. Trang quay về từ payOS không tự xác nhận đã nhận tiền.';
  if (row.state === 'QUOTED')
    return mode === 'member'
      ? 'Đối chiếu giá, ghi chú và lịch nhận. Đồng ý báo giá trước khi tạo liên kết thanh toán.'
      : 'Chờ khách xác nhận báo giá; chưa chuẩn bị hoặc giao hoa khi chưa xác nhận thanh toán.';
  return mode === 'seller'
    ? 'Kiểm tra yêu cầu, phản hồi giá và lịch nhận hoặc từ chối kèm lý do.'
    : 'Shop đang xem yêu cầu để gửi báo giá và lịch nhận phù hợp.';
}

/** Labels open the existing detail form; they never imply a write or device command. */
export function sellerOrderActionLabel(row: OrderPhase) {
  if (isStorePickup(row.state)) return 'Xem chi tiết nhận tại shop';
  if (orderClosed(row)) return 'Xem đơn';
  if (!row.orderStatus && row.state === 'REQUESTED') return 'Báo giá';
  if (row.orderStatus === 'PAID' && !row.ready && row.state === 'ORDERED')
    return 'Chuẩn bị & nạp hoa';
  if (row.orderStatus === 'PAID' && row.ready) return 'Theo dõi nhận hoa';
  if (!row.orderStatus && row.state === 'QUOTED') return 'Xem báo giá';
  if (row.orderStatus === 'AWAITING_PAYMENT') return 'Theo dõi thanh toán';
  return 'Xem chi tiết';
}

/** Compact guidance for queue rows; the detailed safety/context copy stays inside the order. */
export function sellerOrderHint(row: OrderPhase) {
  if (isStorePickup(row.state)) return REQUEST_STATES[row.state];
  if (requestPickupElapsed(row))
    return 'Lịch nhận đã qua. Nhắn khách để thống nhất lịch mới hoặc hủy yêu cầu này.';
  if (orderClosed(row)) return 'Đơn đã kết thúc. Mở chi tiết để xem lại thông tin.';
  if (['DISPUTED', 'DISPENSE_FAILED'].includes(row.orderStatus ?? ''))
    return 'Mở chi tiết để theo dõi phản ánh hoặc hoàn tiền.';
  if (row.orderStatus === 'PAID' && row.ready)
    return 'Hoa đã ở tủ. Theo dõi khách nhận trong giờ hẹn.';
  if (row.orderStatus === 'PAID')
    return 'Đã thanh toán. Chuẩn bị hoa, rồi ghi nhận nạp tại đúng tủ.';
  if (row.orderStatus === 'AWAITING_PAYMENT')
    return 'Chờ xác nhận thanh toán trước khi chuẩn bị hoa.';
  if (!row.orderStatus && row.state === 'QUOTED')
    return 'Đã gửi báo giá. Chờ khách đồng ý và thanh toán.';
  if (!row.orderStatus && row.state === 'REQUESTED')
    return 'Xem mong muốn của khách và gửi giá kèm lịch nhận.';
  return 'Mở chi tiết để theo dõi tiến độ và bước tiếp theo.';
}

/** Opens details only; accepting a quote/payment remains an explicit action inside. */
export function customerOrderActionLabel(row: OrderPhase) {
  if (isStorePickup(row.state)) return 'Xem chi tiết nhận tại shop';
  if (orderClosed(row)) return 'Xem lại đơn';
  if (row.orderStatus === 'DISPUTED' || row.orderStatus === 'DISPENSE_FAILED')
    return 'Theo dõi xử lý';
  if (row.ready && row.orderStatus === 'PAID') return 'Xem hướng dẫn nhận';
  if (row.orderStatus === 'AWAITING_PAYMENT') return 'Xem thanh toán';
  if (!row.orderStatus && row.state === 'QUOTED') return 'Xem báo giá';
  return 'Xem tiến độ';
}

/** Customer-facing guidance; never implies payment or collection from a redirect alone. */
export function customerOrderHint(row: OrderPhase) {
  if (isStorePickup(row.state)) return REQUEST_STATES[row.state];
  if (requestPickupElapsed(row))
    return 'Lịch nhận đã qua khi chưa có báo giá. Nhắn shop để thống nhất lịch mới và gửi lại yêu cầu.';
  if (row.orderStatus === 'COMPLETED')
    return 'Bạn đã nhận hoa. Mở thông tin giao dịch nếu cần hỗ trợ.';
  if (row.orderStatus === 'REFUNDED')
    return 'Đơn đã được hoàn tiền. Xem lại thông tin giao dịch bên dưới.';
  if (row.orderStatus === 'DISPUTED' || row.orderStatus === 'DISPENSE_FAILED')
    return 'Đơn đang được xử lý. Giữ biên nhận để theo dõi phản ánh hoặc hoàn tiền.';
  if (orderClosed(row))
    return 'Đơn đã kết thúc. Bạn có thể xem lại thông tin hoặc chọn mẫu hoa khác.';
  if (row.orderStatus === 'DISPENSING')
    return 'Đang xử lý nhận hoa tại kiosk. Chờ cập nhật kết quả trên đơn.';
  if (row.orderStatus === 'PAID' && row.ready)
    return 'Kiểm tra giờ nhận và địa chỉ tủ. Khi đến kiosk, dùng mã OTP trong email để nhận hoa.';
  if (row.orderStatus === 'PAID')
    return 'Đã xác nhận thanh toán. Shop đang chuẩn bị; bạn chưa cần đến tủ.';
  if (row.orderStatus === 'AWAITING_PAYMENT')
    return 'Kiểm tra số tiền và hạn thanh toán trong đơn. Sau khi trả tiền, chờ đơn cập nhật trạng thái.';
  if (!row.orderStatus && row.state === 'QUOTED')
    return 'Kiểm tra giá, ghi chú và lịch nhận. Bạn chỉ thanh toán sau khi đồng ý báo giá.';
  if (!row.orderStatus && row.state === 'REQUESTED')
    return 'Shop đang xem yêu cầu. Khi có báo giá, mở đơn để kiểm tra và phản hồi.';
  return 'Mở chi tiết để kiểm tra trạng thái và hướng dẫn mới nhất của đơn.';
}
