import { ApiError, request } from '@/shared/lib/api';
import type { SellerSlot } from './slot-state';

export async function checkSlot(
  kioskId: string,
  slotId: string,
  zone: 'PREORDER' | 'WALK_IN',
  bouquetId: string | null = null,
) {
  const slots = await request<SellerSlot[]>('/me/kiosks/' + encodeURIComponent(kioskId) + '/slots');
  const slot = slots.find((s) => s.id === slotId && s.kioskId === kioskId);
  if (
    !slot ||
    slot.zone !== zone ||
    slot.inventoryTask ||
    (slot.bouquetId ?? null) !== bouquetId ||
    (!bouquetId && slot.status !== 'RENTED_EMPTY') ||
    ((zone === 'PREORDER' || !!bouquetId) && !slot.sensorReady)
  ) {
    throw new ApiError(409, 'Ô đã có việc hoặc không còn sẵn sàng. Hãy tải lại và chọn ô khác.');
  }
}
