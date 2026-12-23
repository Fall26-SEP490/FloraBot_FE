'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@florabot/ui';
import { ConfirmDialog } from '@/shared/components/Modal';
import { ApiError, queryClient, request } from '@/shared/lib/api';
import { CustomSelect } from '@/shared/components/CustomSelect';
import { maintenancePath } from '../inventory/SlotMaintenance';
import { when } from './orders.utils';

type Retrieval = {
  requestId: string;
  orderId: string;
  orderCode: string;
  productName: string;
  kioskName: string;
  slotCode: string;
  customerName: string;
  state:
    | 'PENDING_ASSIGNMENT'
    | 'ASSIGNED'
    | 'SELF_ASSIGNED'
    | 'REMOVED_FROM_KIOSK'
    | 'STORE_READY'
    | 'NEEDS_REVIEW';
  taskId?: string | null;
  assigneeId?: string | null;
  assigneeName?: string | null;
  createdAt: string;
  kioskId: string;
  slotId: string;
  bouquetId: string;
  selfSessionId?: string | null;
  shopAddress?: string | null;
  storePickupBefore?: string | null;
  reviewReason?: string | null;
};

export default function PreorderRetrievalQueue({ sellerId }: { sellerId: string }) {
  const [drafts, setDrafts] = useState<Record<string, { staffId: string; instructions: string }>>(
    {},
  );
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['preorder-retrievals', sellerId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['web-orders'] });
  };
  const retrievals = useQuery({
    queryKey: ['preorder-retrievals', sellerId],
    queryFn: () => request<Retrieval[]>(`/sellers/${sellerId}/preorder-retrievals`),
    refetchInterval: 8_000,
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
    onSuccess: refresh,
  });
  if (retrievals.isPending) return <p role="status">Đang kiểm tra đơn cần thu hồi…</p>;
  if (retrievals.isError)
    return <p role="alert">Chưa tải được hàng chờ thu hồi. Tải lại trang để thử lại.</p>;
  if (!retrievals.data?.length) return null;
  return (
    <section className="seller-retrieval-queue" aria-labelledby="preorder-retrieval-title">
      <header>
        <div>
          <h2 id="preorder-retrieval-title">Thu hồi và giao hoa tại cửa hàng</h2>
          <p>
            Theo dõi bó hoa quá hạn nhận tại kiosk, xác nhận hoa về shop và ghi nhận khi giao cho
            khách.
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
              {item.state === 'ASSIGNED' && (
                <p role="status">Đã giao cho {item.assigneeName || 'nhân viên shop'}.</p>
              )}
              {item.state === 'PENDING_ASSIGNMENT' && (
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
              {(item.state === 'PENDING_ASSIGNMENT' || item.state === 'SELF_ASSIGNED') && (
                <SelfRetrieval item={item} onChange={refresh} />
              )}
              {['REMOVED_FROM_KIOSK', 'STORE_READY', 'NEEDS_REVIEW'].includes(item.state) && (
                <StorePickupActions item={item} sellerId={sellerId} onChange={refresh} />
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function SelfRetrieval({ item, onChange }: { item: Retrieval; onChange: () => void }) {
  const session = useQuery({
    queryKey: ['slot-maintenance', item.kioskId, item.slotId, item.selfSessionId],
    queryFn: () =>
      request<{ stage: string; availableActions: string[] }>(
        maintenancePath(item.kioskId, item.slotId, item.selfSessionId!),
      ),
    enabled: Boolean(item.selfSessionId),
    refetchInterval: 4_000,
  });
  const open = useMutation({
    mutationFn: (operation: 'START' | 'CHECK' | 'OPEN_FOR_CHECK') =>
      operation === 'CHECK'
        ? request(
            `${maintenancePath(item.kioskId, item.slotId, item.selfSessionId!)}/check`,
            {},
            true,
            'POST',
          )
        : request('/me/maintenance-open', {
            operation,
            kioskId: item.kioskId,
            slotId: item.slotId,
            sessionId: operation === 'START' ? crypto.randomUUID() : item.selfSessionId,
            expectedBouquetId: item.bouquetId,
            action: 'REMOVE',
            reason: 'Seller tự thu hồi hoa đặt trước đã quá hạn.',
          }),
    onSuccess: () => {
      onChange();
      if (item.selfSessionId) void session.refetch();
    },
  });
  const finished = session.data?.stage === 'Completed' || session.data?.stage === 'Recovered';
  const actions = session.data?.availableActions ?? [];
  return (
    <div>
      {(!item.selfSessionId || finished) && (
        <Button variant="outline" disabled={open.isPending} onClick={() => open.mutate('START')}>
          Tự thu hồi tại kiosk
        </Button>
      )}
      {item.selfSessionId && !finished && (
        <p role="status">
          {session.data?.stage === 'NeedsInspection'
            ? 'Ô cần được kiểm tra lại.'
            : 'Lấy hoa tại đúng ô rồi đóng cửa để hệ thống xác nhận.'}
        </p>
      )}
      {actions.includes('open-for-check') && (
        <Button
          variant="outline"
          disabled={open.isPending}
          onClick={() => open.mutate('OPEN_FOR_CHECK')}
        >
          Mở ô để kiểm tra
        </Button>
      )}
      {actions.includes('check') && (
        <Button variant="outline" disabled={open.isPending} onClick={() => open.mutate('CHECK')}>
          Kiểm tra cửa và cảm biến
        </Button>
      )}
      {open.error && <p role="alert">{open.error.message}</p>}
    </div>
  );
}

function StorePickupActions({
  item,
  sellerId,
  onChange,
}: {
  item: Retrieval;
  sellerId: string;
  onChange: () => void;
}) {
  const [address, setAddress] = useState(item.shopAddress ?? '');
  const [hours, setHours] = useState('');
  const [code, setCode] = useState('');
  const [reason, setReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [confirmRefund, setConfirmRefund] = useState(false);
  const update = useMutation({
    mutationFn: (action: 'READY' | 'COLLECT' | 'ISSUE' | 'REFUND') =>
      request(`/sellers/${sellerId}/preorder-retrievals/${item.requestId}/store-pickup`, {
        action,
        address,
        hours,
        code,
        reason,
      }),
    onSuccess: () => {
      setCode('');
      setReporting(false);
      onChange();
    },
  });
  if (item.state === 'NEEDS_REVIEW') {
    return (
      <div className="seller-retrieval-form">
        <p role="status">Cần xử lý · {item.reviewReason}</p>
        <Button
          variant="outline"
          disabled={update.isPending}
          onClick={() => setConfirmRefund(true)}
        >
          Yêu cầu hoàn tiền
        </Button>
        {update.error && <p role="alert">{update.error.message}</p>}
        <ConfirmDialog
          open={confirmRefund}
          title="Tạo yêu cầu hoàn tiền?"
          description="Tạo yêu cầu hoàn tiền cho đơn này? Đơn sẽ kết thúc luồng nhận tại shop."
          confirmLabel="Yêu cầu hoàn tiền"
          variant="danger"
          pending={update.isPending}
          onCancel={() => setConfirmRefund(false)}
          onConfirm={() => update.mutate('REFUND', { onSettled: () => setConfirmRefund(false) })}
        />
      </div>
    );
  }
  return (
    <div className="seller-retrieval-form">
      <p role="status">
        {item.state === 'REMOVED_FROM_KIOSK'
          ? 'Đã lấy khỏi tủ · Chờ shop kiểm tra hoa'
          : `Sẵn sàng nhận tại cửa hàng${item.storePickupBefore ? ` đến ${when(item.storePickupBefore)}` : ''}`}
      </p>
      {reporting ? (
        <>
          <label>
            Lý do
            <textarea
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <Button
            disabled={update.isPending || reason.trim().length < 5}
            onClick={() => update.mutate('ISSUE')}
          >
            Ghi nhận hoa không đạt
          </Button>
          <Button variant="outline" onClick={() => setReporting(false)}>
            Quay lại
          </Button>
        </>
      ) : (
        <>
          {item.state === 'REMOVED_FROM_KIOSK' ? (
            <>
              <label>
                Địa chỉ cửa hàng
                <input
                  value={address}
                  maxLength={500}
                  onChange={(event) => setAddress(event.target.value)}
                />
              </label>
              <label>
                Giờ nhận tại cửa hàng
                <input
                  value={hours}
                  maxLength={200}
                  onChange={(event) => setHours(event.target.value)}
                />
              </label>
              <Button
                disabled={update.isPending || address.trim().length < 5 || hours.trim().length < 2}
                onClick={() => update.mutate('READY')}
              >
                Xác nhận hoa đã về shop
              </Button>
            </>
          ) : (
            <>
              <label>
                Mã nhận khách cung cấp
                <input
                  autoComplete="off"
                  value={code}
                  maxLength={12}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                />
              </label>
              <Button
                disabled={update.isPending || !/^[A-F0-9]{12}$/.test(code.trim())}
                onClick={() => update.mutate('COLLECT')}
              >
                Xác nhận đã giao hoa
              </Button>
            </>
          )}
          <Button variant="outline" disabled={update.isPending} onClick={() => setReporting(true)}>
            Báo hoa không đạt
          </Button>
        </>
      )}
      {update.error && <p role="alert">{update.error.message}</p>}
    </div>
  );
}
