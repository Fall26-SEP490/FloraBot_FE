export const adminQueues = [
  {
    key: 'complaints',
    title: 'Phản ánh của khách',
    endpoint: '/admin/complaints?status=OPEN&page=1',
    description: 'Xem bằng chứng và xử lý phản ánh.',
    action: 'Xử lý phản ánh',
    group: 'review',
  },
  {
    key: 'shops',
    title: 'Hồ sơ shop chờ duyệt',
    endpoint: '/admin/sellers?status=PENDING',
    description: 'Kiểm tra thông tin và gói đăng ký của shop.',
    action: 'Xem hồ sơ shop',
    group: 'review',
  },
  {
    key: 'incidents',
    title: 'Sự cố kiosk đang mở',
    endpoint: '/admin/incidents?status=OPEN&page=1',
    description: 'Xem phân công và tiến độ sửa chữa.',
    action: 'Xem sự cố kiosk',
    group: 'monitor',
  },
  {
    key: 'installations',
    title: 'Hồ sơ thuê kiosk mới',
    endpoint: '/operations/kiosk-applications?status=PAID_REVIEW&page=1&limit=10',
    description: 'Theo dõi lịch lắp đặt và bàn giao tủ.',
    action: 'Theo dõi hồ sơ thuê',
    group: 'monitor',
  },
] as const;

export type AdminQueue = (typeof adminQueues)[number];
export type QueueSnapshot = { count: number; hasMore: boolean };

export function readQueue(value: unknown): QueueSnapshot {
  if (Array.isArray(value)) return { count: value.length, hasMore: false };
  if (value && typeof value === 'object' && 'items' in value && Array.isArray(value.items)) {
    return { count: value.items.length, hasMore: 'hasMore' in value && value.hasMore === true };
  }
  throw new Error('Không đọc được danh sách yêu cầu.');
}

export function queueCountLabel(snapshot: QueueSnapshot) {
  return `${snapshot.count}${snapshot.hasMore ? '+' : ''}`;
}
