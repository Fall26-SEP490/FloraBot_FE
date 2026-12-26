import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { queryClient, request } from '@/shared/lib/api';
import type { SellerSlot } from './slot-state';

const actions: Record<string, string> = {
  LOAD: 'Nạp hoa',
  REMOVE: 'Thu hồi hoa',
  REPLACE: 'Thay hoa',
};

const statuses: Record<string, string> = {
  ASSIGNED: 'Đã giao',
  IN_PROGRESS: 'Đang thực hiện',
  SUBMITTED: 'Chờ duyệt',
};

export default function ActiveInventoryTask({
  task,
  sellerId,
  kioskId,
}: {
  task: NonNullable<SellerSlot['inventoryTask']>;
  sellerId: string;
  kioskId: string;
}) {
  const [showReason, setShowReason] = useState(false);
  const [reason, setReason] = useState('');
  const cancel = useMutation({
    mutationFn: () =>
      request(`/sellers/${sellerId}/staff-tasks/${task.id}/transition`, {
        status: 'CANCELLED',
        version: task.version,
        report: reason.trim(),
      }),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['seller-kiosk-slots', sellerId, kioskId] }),
        queryClient.invalidateQueries({ queryKey: ['staff-tasks'] }),
      ]),
  });

  return (
    <section className="stock-maintenance-start" aria-label="Công việc đã giao">
      <p role="status">
        <strong>{actions[task.action] ?? 'Công việc tại ô'}</strong> ·{' '}
        {statuses[task.status] ?? task.status}
      </p>
      <p className="stock-operation-note">
        Ô đã được giao cho nhân viên. Có thể thao tác lại khi công việc hoàn thành hoặc được hủy.
      </p>
      {(!showReason || !task.canCancel) && (
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={!task.canCancel || cancel.isPending}
            onClick={() => setShowReason(true)}
          >
            Hủy công việc
          </Button>
        </div>
      )}
      {!task.canCancel && (
        <p className="stock-operation-note">Chờ phiên thao tác tại ô kết thúc trước khi hủy.</p>
      )}
      {showReason && task.canCancel && (
        <form
          className="stock-maintenance-start"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim().length >= 10 && !cancel.isPending) cancel.mutate();
          }}
        >
          <label htmlFor="stock-cancellation-reason">Lý do hủy (ít nhất 10 ký tự)</label>
          <textarea
            id="stock-cancellation-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={2000}
            rows={3}
            disabled={cancel.isPending}
          />
          <div className="stock-actions">
            <Button
              type="button"
              variant="outline"
              disabled={cancel.isPending}
              onClick={() => setShowReason(false)}
            >
              Quay lại
            </Button>
            <Button type="submit" disabled={reason.trim().length < 10 || cancel.isPending}>
              {cancel.isPending ? 'Đang hủy…' : 'Xác nhận hủy công việc'}
            </Button>
          </div>
        </form>
      )}
      {cancel.error && <p role="alert">{cancel.error.message}</p>}
    </section>
  );
}
