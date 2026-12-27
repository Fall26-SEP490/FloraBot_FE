import { vietnamDateTime } from '@/shared/lib/vietnam-date';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_EVIDENCE_SIZE_BYTES,
  TECHNICIAN_PROGRESS_STEPS,
  TIME_WINDOW_REGEX,
} from './installations.constants';

export { validatePayosCheckoutUrl } from '@/shared/lib/payos-checkout';

export function parseAndValidateCoordinate(
  input: string,
  kind: 'lat' | 'lon',
): { valid: boolean; value: number | null; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      value: null,
      error: 'Tọa độ không được để trống (ô trống không đồng nghĩa với 0).',
    };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { valid: false, value: null, error: 'Tọa độ phải là một số hợp lệ.' };
  }
  if (kind === 'lat') {
    if (num < -90 || num > 90) {
      return { valid: false, value: null, error: 'Vĩ độ phải nằm trong khoảng từ -90 đến 90.' };
    }
  } else {
    if (num < -180 || num > 180) {
      return { valid: false, value: null, error: 'Kinh độ phải nằm trong khoảng từ -180 đến 180.' };
    }
  }
  return { valid: true, value: num };
}

export function validateTimeWindow(timeWindow: string): { valid: boolean; error?: string } {
  const trimmed = timeWindow.trim();
  if (!TIME_WINDOW_REGEX.test(trimmed)) {
    return { valid: false, error: 'Chọn giờ bắt đầu hợp lệ theo định dạng HH:mm.' };
  }
  if (trimmed.length > 5 && trimmed.slice(0, 5) >= trimmed.slice(8, 13)) {
    return { valid: false, error: 'Giờ kết thúc phải sau giờ bắt đầu.' };
  }
  return { valid: true };
}

export function earliestInstallationStart(now = new Date()): string {
  const nextMinute = Math.ceil(now.getTime() / 60_000) * 60_000;
  return vietnamDateTime(new Date(nextMinute));
}

export function validateInstallationSchedule(date: string, timeWindow: string) {
  const window = validateTimeWindow(timeWindow);
  if (!window.valid) return window;

  if (date + 'T' + timeWindow.trim().slice(0, 5) < earliestInstallationStart()) {
    return { valid: false, error: 'Chọn giờ bắt đầu lắp đặt từ thời điểm hiện tại trở đi.' };
  }

  return { valid: true };
}

export interface EnrollKioskFormData {
  code: string;
  name: string;
  hardwareId: string;
  slotCount: number;
}

export function validateEnrollKioskForm(data: EnrollKioskFormData): {
  valid: boolean;
  error?: string;
} {
  const code = data.code.trim();
  const name = data.name.trim();
  const hardwareId = data.hardwareId.trim();

  if (!code || !name || !hardwareId) {
    return { valid: false, error: 'Vui lòng điền đầy đủ mã tủ, tên tủ và Hardware ID.' };
  }
  if (code.length < 2 || name.length < 2 || name.length > 120 || hardwareId.length < 2) {
    return {
      valid: false,
      error: 'Mã tủ và Hardware ID cần ít nhất 2 ký tự; tên tủ từ 2 đến 120 ký tự.',
    };
  }
  if (!Number.isInteger(data.slotCount) || data.slotCount < 1 || data.slotCount > 50) {
    return {
      valid: false,
      error: 'Tổng số ô phải là số nguyên từ 1 đến 50.',
    };
  }
  return { valid: true };
}

export function validateConfirmNote(note: string): { valid: boolean; error?: string } {
  if (note.trim().length < 5) {
    return { valid: false, error: 'Ghi chú xác nhận liên hệ cần ít nhất 5 ký tự.' };
  }
  return { valid: true };
}

export function validateRejectReason(reason: string): { valid: boolean; error?: string } {
  if (reason.trim().length < 5) {
    return { valid: false, error: 'Lý do từ chối cần ít nhất 5 ký tự.' };
  }
  return { valid: true };
}

export function validateReworkReason(reason: string): { valid: boolean; error?: string } {
  if (reason.trim().length < 5) {
    return { valid: false, error: 'Lý do yêu cầu sửa lại cần ít nhất 5 ký tự.' };
  }
  return { valid: true };
}

export function validatePlatformFailureReason(reason: string): { valid: boolean; error?: string } {
  if (reason.trim().length < 5) {
    return { valid: false, error: 'Lý do sự cố bất khả kháng cần ít nhất 5 ký tự.' };
  }
  return { valid: true };
}

export function validateReportText(text: string): { valid: boolean; error?: string } {
  if (text.trim().length < 10) {
    return { valid: false, error: 'Báo cáo cần ít nhất 10 ký tự.' };
  }
  return { valid: true };
}

export function validateEvidenceFile(file: File | null): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'Vui lòng chọn file ảnh.' };
  }
  const isAllowedType = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type);
  if (!isAllowedType || file.size === 0 || file.size > MAX_EVIDENCE_SIZE_BYTES) {
    return {
      valid: false,
      error: 'Vui lòng chọn file ảnh PNG, JPEG hoặc WebP với dung lượng dưới 5 MB.',
    };
  }
  return { valid: true };
}

export function getOperationsActiveStep(status?: string, needsSchedule?: boolean): number {
  if (status === 'PAID_REVIEW') return 0;
  if (needsSchedule) return 1;
  if (status === 'INSTALLING' || status === 'AWAITING_HANDOVER') return 2;
  if (status === 'ACTIVE' || status === 'RETURNED') return 3;
  return -1;
}

export function getTechnicianStepIndex(status: string): number {
  if (status === 'RETURNED') return TECHNICIAN_PROGRESS_STEPS.length - 1;
  return Math.max(0, ['SCHEDULED', 'INSTALLING', 'AWAITING_HANDOVER', 'ACTIVE'].indexOf(status));
}

export function formatDateVN(dateStr?: string | null): string {
  if (!dateStr) return 'Chưa có ngày';
  try {
    return new Date(`${dateStr.slice(0, 10)}T00:00:00`).toLocaleDateString('vi-VN');
  } catch {
    return dateStr;
  }
}
