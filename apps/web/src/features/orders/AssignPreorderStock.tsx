import { checkSlot } from '../inventory/available-slot';
import Select from '@/shared/components/Select';
import styles from './seller-orders.module.css';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { ApiError, queryClient, request } from '@/shared/lib/api';

export default function AssignPreorderStock({
  sellerId,
  kioskId,
  orderId,
  slotId,
  onAssigned,
  onClose,
}: {
  sellerId: string;
  kioskId: string;
  orderId: string;
  slotId: string;
  onAssigned: (taskId: string) => void;
  onClose: () => void;
}) {
  const [assigneeId, setAssigneeId] = useState('');
  const [instructions, setInstructions] = useState('Nạp bó hoa của đơn này vào ô đã chọn.');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<{
    id: string;
    assigneeId: string;
    instructions: string;
    slotId: string;
  } | null>(null);
  const staff = useQuery({
    queryKey: ['preorder-assignment-staff', sellerId],
    queryFn: () => request<{ id: string; name: string }[]>(`/sellers/${sellerId}/staff`),
  });

  async function assign() {
    if (!assigneeId || instructions.trim().length < 10 || busy) return;
    const payload = pending ?? {
      id: crypto.randomUUID(),
      assigneeId,
      instructions: instructions.trim(),
      slotId,
    };
    setBusy(true);
    setError('');
    try {
      if (!pending) await checkSlot(kioskId, slotId, 'PREORDER');
      setPending(payload);
      const task = await request<{ id: string }>(
        `/sellers/${sellerId}/preorders/${orderId}/assignment`,
        payload,
      );
      setPending(null);
      onAssigned(task.id);
      void queryClient.invalidateQueries({ queryKey: ['staff-tasks'] });
    } catch (cause) {
      if (cause instanceof ApiError && [400, 403, 404, 409].includes(cause.status)) {
        setPending(null);
      }
      setError(cause instanceof Error ? cause.message : 'Chưa xác nhận được kết quả phân công.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.assignmentForm} aria-label="Giao nhân viên nạp hoa">
      <div className={styles.assignmentField}>
        <label htmlFor={`preorder-assignee-${orderId}`}>Nhân viên của shop</label>
        <Select
          id={`preorder-assignee-${orderId}`}
          value={assigneeId}
          onChange={(event) => setAssigneeId(event.target.value)}
          disabled={busy || pending !== null || !staff.data}
        >
          <option value="">Chọn nhân viên</option>
          {staff.data?.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </Select>
      </div>
      <div className={styles.assignmentField}>
        <label htmlFor={`preorder-instructions-${orderId}`}>Hướng dẫn nạp hoa</label>
        <textarea
          id={`preorder-instructions-${orderId}`}
          value={instructions}
          maxLength={2000}
          disabled={busy || pending !== null}
          onChange={(event) => setInstructions(event.target.value)}
        />
      </div>
      {staff.isError && <p role="alert">Chưa tải được nhân viên của shop.</p>}
      {error && <p role="alert">{error}</p>}
      {staff.isSuccess && staff.data.length === 0 && (
        <p role="status">Shop chưa có nhân viên để giao việc.</p>
      )}
      <div className={styles.assignmentActions}>
        <Button
          type="button"
          disabled={busy || !assigneeId || instructions.trim().length < 10}
          onClick={() => void assign()}
        >
          {busy ? 'Đang giao…' : 'Xác nhận giao nhân viên'}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          Đóng
        </Button>
      </div>
    </div>
  );
}
