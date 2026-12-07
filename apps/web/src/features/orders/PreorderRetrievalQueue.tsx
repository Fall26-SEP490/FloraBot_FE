'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@florabot/ui';
import { ApiError, queryClient, request } from '@/shared/lib/api';
import { CustomSelect } from '@/shared/components/CustomSelect';

type Retrieval = {
  requestId: string;
  orderId: string;
  orderCode: string;
  productName: string;
  kioskName: string;
  slotCode: string;
  customerName: string;
  state: 'PENDING_ASSIGNMENT' | 'ASSIGNED';
  taskId?: string | null;
  assigneeId?: string | null;
  assigneeName?: string | null;
  createdAt: string;
};

export default function PreorderRetrievalQueue({ sellerId }: { sellerId: string }) {
  const [drafts, setDrafts] = useState<Record<string, { staffId: string; instructions: string }>>(
    {},
  );
  const retrievals = useQuery({
    queryKey: ['preorder-retrievals', sellerId],
    queryFn: () => request<Retrieval[]>(`/sellers/${sellerId}/preorder-retrievals`),
  });
  const staff = useQuery({
    queryKey: ['preorder-retrieval-staff', sellerId],
    queryFn: () => request<{ id: string; name: string }[]>(`/sellers/${sellerId}/staff`),
    enabled: Boolean(retrievals.data?.some((item) => item.state === 'PENDING_ASSIGNMENT')),
  });
  const assign = useMutation({
    mutationFn: ({
      item,
      staffId,
      instructions,
    }: {
      item: Retrieval;
      staffId: string;
      instructions: string;
    }) =>
      request(`/sellers/${sellerId}/preorder-retrievals/${item.requestId}/assignment`, {
        id: crypto.randomUUID(),
        assigneeId: staffId,
        instructions,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['preorder-retrievals', sellerId] });
      void queryClient.invalidateQueries({ queryKey: ['staff-tasks'] });
    },
  });
  if (retrievals.isPending) return <p role="status">Đang kiểm tra đơn cần thu hồi…</p>;
  if (retrievals.isError)
    return <p role="alert">Chưa tải được hàng chờ thu hồi. Tải lại trang để thử lại.</p>;
  if (!retrievals.data?.length) return null;
  return (
    <section className="seller-retrieval-queue" aria-labelledby="preorder-retrieval-title">
      <header>
        <div>
          <h2 id="preorder-retrieval-title">Thu hồi hoa quá hạn</h2>
          <p>
            Khách đã quá 24 giờ chưa nhận. Giao nhân viên shop lấy hoa về cửa hàng; không hoàn tiền
            tự động.
          </p>
        </div>
      </header>
      <div className="seller-retrieval-list">
        {retrievals.data.map((item) => {
          const draft = drafts[item.requestId] ?? {
            staffId: '',
            instructions: 'Thu hồi bó hoa quá hạn, đưa về shop và đóng cửa tủ.',
          };
          const setDraft = (value: Partial<typeof draft>) =>
            setDrafts((old) => ({ ...old, [item.requestId]: { ...draft, ...value } }));
          return (
            <article key={item.requestId} className="seller-retrieval-item">
              <div>
                <strong>{item.productName}</strong>
                <span>
                  Đơn {item.orderCode} · {item.kioskName} · Ô {item.slotCode}
                </span>
                <span>Khách: {item.customerName}</span>
              </div>
              {item.state === 'ASSIGNED' ? (
                <p role="status">Đã giao cho {item.assigneeName || 'nhân viên shop'}.</p>
              ) : (
                <div className="seller-retrieval-form">
                  <CustomSelect
                    id={`retrieval-staff-${item.requestId}`}
                    value={draft.staffId}
                    onValueChange={(staffId) => setDraft({ staffId })}
                    options={[
                      { value: '', label: 'Chọn nhân viên shop' },
                      ...(staff.data ?? []).map((member) => ({
                        value: member.id,
                        label: member.name,
                      })),
                    ]}
                  />
                  <textarea
                    value={draft.instructions}
                    maxLength={500}
                    onChange={(event) => setDraft({ instructions: event.target.value })}
                    aria-label={`Hướng dẫn thu hồi đơn ${item.orderCode}`}
                  />
                  <Button
                    disabled={
                      assign.isPending || !draft.staffId || draft.instructions.trim().length < 10
                    }
                    onClick={() =>
                      assign.mutate({
                        item,
                        staffId: draft.staffId,
                        instructions: draft.instructions.trim(),
                      })
                    }
                  >
                    {assign.isPending ? 'Đang giao…' : 'Giao việc thu hồi'}
                  </Button>
                  {assign.error instanceof ApiError && <p role="alert">{assign.error.message}</p>}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
