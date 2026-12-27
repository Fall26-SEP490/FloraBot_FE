export const TASK_STATUS_LABELS: Record<string, string> = {
  ASSIGNED: 'Chờ bắt đầu',
  IN_PROGRESS: 'Đang thực hiện',
  SUBMITTED: 'Chờ duyệt báo cáo',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
};

export function taskStatusLabel(task: { status: string; kind?: string | null }) {
  if (task.kind === 'KIOSK_REMOVAL' && task.status === 'COMPLETED') return 'Đã tháo dỡ';
  return TASK_STATUS_LABELS[task.status] ?? task.status;
}

export const TASK_DETAIL_STATES: Record<string, string> = {
  ONLINE: 'Đang kết nối',
  OFFLINE: 'Mất kết nối',
  MAINTENANCE: 'Đang bảo trì',
  DISABLED: 'Ngừng hoạt động',
  OPEN: 'Chưa giải quyết',
  RESOLVED_FIXED: 'Đã giải quyết',
  ASSIGNED: 'Chờ bắt đầu',
  IN_PROGRESS: 'Đang thực hiện',
  SUBMITTED: 'Chờ duyệt báo cáo',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
  FREE: 'Chưa phân bổ',
  RENTED_EMPTY: 'Đang trống',
  STOCKED: 'Có hoa',
  RESERVED: 'Đang giữ hoa',
  HELD: 'Đang giữ hoa',
  LOCKED: 'Tạm khóa để bảo trì',
  PENDING_REMOVAL: 'Chờ lấy hoa ra',
  DISPENSING: 'Đang nhận hoa',
  FAULT: 'Có sự cố',
  PENDING_RELEASE: 'Chờ thu hồi',
};

export const TASK_DETAIL_ACTIONS: Record<string, string> = {
  STAFF_TASK_ASSIGNED: 'Phân công công việc',
  KIOSK_REMOVAL_TASK_ASSIGNED: 'Phân công tháo dỡ kiosk',
  STAFF_TASK_UPDATED: 'Cập nhật công việc',
  STAFF_TASK_INSTRUCTIONS_EDITED: 'Cập nhật hướng dẫn công việc',
  STAFF_TASK_STOCKED: 'Ghi nhận nạp hoa',
  STAFF_TASK_REASSIGNED: 'Bàn giao người phụ trách',
  STAFF_TASK_EVIDENCE_ADDED: 'Thêm ảnh minh chứng',
  STAFF_INCIDENT_SUBMITTED: 'Gửi báo cáo sự cố chờ duyệt',
  STAFF_INCIDENT_RESOLVED: 'Ghi nhận sửa sự cố và gửi báo cáo',
};

export const TASK_WORKER_NEXT_STEPS: Record<string, string> = {
  ASSIGNED: 'Bắt đầu xử lý để cập nhật tiến độ.',
  IN_PROGRESS: 'Lưu ảnh và gửi báo cáo.',
  SUBMITTED: 'Đã gửi, chờ duyệt.',
  COMPLETED: 'Đã hoàn thành.',
  CANCELLED: 'Đã hủy.',
};

export const ACTIVE_TASK_STATUSES: readonly string[] = ['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED'];
