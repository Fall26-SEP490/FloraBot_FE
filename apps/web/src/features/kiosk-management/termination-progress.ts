export function sellerTerminationStage(input: {
  status: string;
  removalTaskStatus?: string | null;
  lifecycleStatus?: string;
}) {
  const { status, removalTaskStatus: task, lifecycleStatus: lifecycle } = input;
  if (status === 'REQUESTED') return { code: status, label: 'Chờ duyệt chấm dứt' };
  if (status === 'COMPLETED') return { code: status, label: 'Đã tháo dỡ' };
  if (status === 'REJECTED') return { code: status, label: 'Đã từ chối' };
  if (status === 'CANCELLED') return { code: status, label: 'Đã rút yêu cầu' };
  if (status !== 'ACCEPTED') return { code: status, label: 'Chưa rõ trạng thái' };

  if (task === 'ASSIGNED') return { code: status, label: 'Đã phân công kỹ thuật viên' };
  if (task === 'CANCELLED') return { code: status, label: 'Chờ phân công kỹ thuật viên' };
  if (task === 'SUBMITTED' || lifecycle === 'AWAITING_MANAGER_CONFIRMATION')
    return { code: 'SUBMITTED', label: 'Chờ duyệt báo cáo' };
  if (task === 'COMPLETED' || lifecycle === 'TERMINATION_COMPLETED')
    return { code: 'COMPLETED', label: 'Đã tháo dỡ' };
  if (task === 'IN_PROGRESS') return { code: 'IN_PROGRESS', label: 'Đang tháo dỡ' };
  if (lifecycle === 'DISMANTLING') return { code: status, label: 'Đang xử lý tháo dỡ' };
  if (lifecycle === 'DISMANTLING_PENDING_ASSIGNMENT' || (!task && !lifecycle))
    return { code: status, label: 'Chờ phân công kỹ thuật viên' };
  return { code: status, label: 'Đã chấp thuận' };
}

export function managerTerminationStatus(item: {
  status: string;
  removalTaskStatus?: string | null;
  lifecycleStatus?: string | null;
}) {
  return item.status === 'ACCEPTED' &&
    (item.removalTaskStatus === 'SUBMITTED' ||
      (!item.removalTaskStatus && item.lifecycleStatus === 'AWAITING_MANAGER_CONFIRMATION'))
    ? 'AWAITING_MANAGER_CONFIRMATION'
    : item.status;
}

export function terminationNextStep(input: { status: string; removalTaskStatus?: string | null }) {
  if (input.status === 'REQUESTED')
    return {
      owner: 'Manager',
      text: 'Xem xét yêu cầu chấm dứt thuê.',
      action: 'Xem xét yêu cầu',
      attention: true,
    };
  if (input.status === 'ACCEPTED') {
    if (!input.removalTaskStatus || input.removalTaskStatus === 'CANCELLED')
      return {
        owner: 'Manager',
        text: 'Giao kỹ thuật viên tháo dỡ kiosk.',
        action: 'Phân công tháo dỡ',
        attention: true,
      };
    if (input.removalTaskStatus === 'SUBMITTED')
      return {
        owner: 'Manager',
        text: 'Kiểm tra báo cáo và xác nhận tháo dỡ.',
        action: 'Xác nhận tháo dỡ',
        attention: true,
      };
    if (input.removalTaskStatus === 'ASSIGNED')
      return {
        owner: 'Kỹ thuật viên',
        text: 'Chờ kỹ thuật viên bắt đầu tháo dỡ.',
        action: 'Theo dõi công việc',
        attention: false,
      };
    if (input.removalTaskStatus === 'IN_PROGRESS')
      return {
        owner: 'Kỹ thuật viên',
        text: 'Đang tháo dỡ; chờ báo cáo kết quả.',
        action: 'Theo dõi công việc',
        attention: false,
      };
    return {
      owner: 'Manager',
      text: 'Kiểm tra trạng thái công việc và hồ sơ tháo dỡ.',
      action: 'Kiểm tra hồ sơ',
      attention: true,
    };
  }
  if (input.status === 'COMPLETED')
    return {
      owner: 'Hoàn tất',
      text: 'Đã hoàn tất tháo dỡ.',
      action: 'Xem hồ sơ',
      attention: false,
    };
  return {
    owner: 'Đã kết thúc yêu cầu',
    text: input.status === 'REJECTED' ? 'Yêu cầu đã bị từ chối.' : 'Shop đã rút yêu cầu.',
    action: 'Xem hồ sơ',
    attention: false,
  };
}

// flow.manage_collection adds this prefix. KioskTerminationResponse has no collection flag.
export function handoverRequirements(
  reason: string | null | undefined,
  notes: string,
  evidence: string,
) {
  const inventoryRequired = Boolean(reason?.startsWith('[Thu hồi hết hạn] '));
  const remaining = inventoryRequired ? Math.max(0, 10 - Array.from(notes.trim()).length) : 0;
  const missingPhoto = inventoryRequired && !evidence.trim();
  return { inventoryRequired, remaining, missingPhoto, ready: !remaining && !missingPhoto };
}
