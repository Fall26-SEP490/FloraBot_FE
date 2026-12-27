import { describe, expect, it } from 'vitest';
import {
  handoverRequirements,
  sellerTerminationStage,
  terminationNextStep,
} from '../apps/web/src/features/kiosk-management/termination-progress';
import { taskStatusLabel } from '../apps/web/src/features/task-management/task-management.constants';

describe('Termination guidance ends after dismantling', () => {
  it('asks Manager to confirm when the technician submits a report', () => {
    const step = terminationNextStep({
      status: 'ACCEPTED',
      removalTaskStatus: 'SUBMITTED',
    });
    expect(step.owner).toBe('Manager');
    expect(step.action).toBe('Xác nhận tháo dỡ');
  });
  it('treats confirmed dismantling as the end of the request', () => {
    const step = terminationNextStep({ status: 'COMPLETED' });
    expect(step.owner).toBe('Hoàn tất');
    expect(step.attention).toBe(false);
    expect(step.action).toBe('Xem hồ sơ');
  });
  it('assigned and running dismantling belong to the technician until a report arrives', () => {
    for (const status of ['ASSIGNED', 'IN_PROGRESS']) {
      const step = terminationNextStep({
        status: 'ACCEPTED',
        removalTaskStatus: status,
      });
      expect(step.owner).toBe('Kỹ thuật viên');
      expect(step.attention).toBe(false);
    }
  });
  it('a cancelled removal task requires assignment again, a withdrawn request does not', () => {
    expect(terminationNextStep({ status: 'ACCEPTED', removalTaskStatus: 'CANCELLED' }).action).toBe(
      'Phân công tháo dỡ',
    );
    expect(terminationNextStep({ status: 'CANCELLED' }).attention).toBe(false);
  });
});

describe('Manager inventory handover', () => {
  const reason = '[Thu hồi hết hạn] Đã liên hệ shop';
  it('keeps seller handover optional', () => {
    expect(handoverRequirements('Shop muốn trả tủ', '', '').ready).toBe(true);
  });
  it('requires an uploaded photo and ten trimmed characters for overdue collection', () => {
    expect(handoverRequirements(reason, '1234567890', '').ready).toBe(false);
    expect(handoverRequirements(reason, ' 123456789 ', 'ticket').ready).toBe(false);
    expect(handoverRequirements(reason, '12345678🌷', 'ticket').ready).toBe(false);
    expect(handoverRequirements(reason, ' 1234567890 ', 'ticket').ready).toBe(true);
  });
});

describe('Seller termination status', () => {
  it.each([
    ['ACCEPTED', null, 'Chờ phân công kỹ thuật viên'],
    ['ACCEPTED', 'CANCELLED', 'Chờ phân công kỹ thuật viên'],
    ['ACCEPTED', 'ASSIGNED', 'Đã phân công kỹ thuật viên'],
    ['ACCEPTED', 'IN_PROGRESS', 'Đang tháo dỡ'],
    ['ACCEPTED', 'SUBMITTED', 'Chờ duyệt báo cáo'],
    ['COMPLETED', 'SUBMITTED', 'Đã tháo dỡ'],
    ['CANCELLED', 'CANCELLED', 'Đã rút yêu cầu'],
  ])('%s / %s', (status, removalTaskStatus, label) => {
    expect(
      sellerTerminationStage({
        status,
        removalTaskStatus,
        lifecycleStatus: 'DISMANTLING_PENDING_ASSIGNMENT',
      }).label,
    ).toBe(label);
  });
});

it('labels completed removal tasks separately from other completed tasks', () => {
  expect(taskStatusLabel({ kind: 'KIOSK_REMOVAL', status: 'COMPLETED' })).toBe('Đã tháo dỡ');
  expect(taskStatusLabel({ kind: 'INCIDENT', status: 'COMPLETED' })).toBe('Đã hoàn thành');
});
