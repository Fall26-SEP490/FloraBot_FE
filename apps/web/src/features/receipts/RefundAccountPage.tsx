import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ArrowLeft, Button } from '@florabot/ui';
import '../portal/styles/portal.css';
import './styles/receipt.css';
import RefundAccount from '../finance/components/refunds/RefundAccount';
import { money } from '../orders/orders.utils';
import { readReceiptContext, rememberReceiptContext } from './receipt-navigation';
import type { ReceiptData } from './receipts.types';

/** One order's refund destination, opened from the customer's order list. */
export default function RefundAccountPage() {
  const [context] = useState(readReceiptContext);
  const orderId = context.orderId.trim();
  const token = context.token.trim().toUpperCase();
  const hasContext = Boolean(orderId && token);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(hasContext);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);

  async function load() {
    controller.current?.abort();
    const active = new AbortController();
    controller.current = active;
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/receipts/lookup', {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, trackingToken: token }),
        signal: AbortSignal.any([active.signal, AbortSignal.timeout(15_000)]),
      });
      if (!response.ok)
        throw new Error(
          response.status === 404
            ? 'Không tìm thấy đơn này. Mở lại từ danh sách đơn hàng.'
            : response.status === 429
              ? 'Bạn thao tác hơi nhanh. Hãy thử lại sau một phút.'
              : 'Chưa tải được khoản hoàn. Bạn thử lại nhé.',
        );
      const result = (await response.json()) as ReceiptData;
      if (active.signal.aborted) return;
      setReceipt(result);
      setRevision((value) => value + 1);
    } catch (cause) {
      if (!active.signal.aborted)
        setError(
          cause instanceof Error && cause.name === 'Error'
            ? cause.message
            : 'Kết nối bị gián đoạn. Kiểm tra mạng rồi thử lại.',
        );
    } finally {
      if (!active.signal.aborted) setPending(false);
    }
  }

  const open = useEffectEvent(() => {
    if (hasContext) void load();
  });
  useEffect(() => {
    rememberReceiptContext(context);
    let mounted = true;
    // Wait for the current effect setup to survive React's development cleanup.
    queueMicrotask(() => {
      if (mounted) open();
    });
    return () => {
      mounted = false;
      controller.current?.abort();
    };
  }, [context]);

  const pendingAmount = Number(receipt?.refunds.pendingAmount ?? 0);
  const paidAmount = Number(receipt?.refunds.paidAmount ?? 0);

  return (
    <main id="main" className="receipt-page refund-page">
      <header className="receipt-heading">
        <a
          href={context.returnTo ?? '/tai-khoan#web-orders'}
          className="complaint-back"
          referrerPolicy="no-referrer"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Quay lại đơn hàng
        </a>
        <h1>Nhận tiền hoàn</h1>
      </header>

      {!hasContext && (
        <section className="refund-order">
          <p>Chọn đơn đang chờ hoàn tiền trong danh sách đơn hàng để nhập tài khoản nhận hoàn.</p>
          <p>
            Mua tại kiosk? <a href="/receipt">Tra cứu bằng mã biên nhận</a>
          </p>
        </section>
      )}
      {pending && !receipt && <p role="status">Đang tải khoản hoàn…</p>}
      {error && (
        <div className="refund-order">
          <p role="alert" className="error">
            {error}
          </p>
          {!receipt && (
            <Button variant="outline" disabled={pending} onClick={() => void load()}>
              Thử lại
            </Button>
          )}
        </div>
      )}

      {receipt && (
        <>
          <section className="refund-order" aria-labelledby="refund-order-code">
            <div>
              <h2 id="refund-order-code">Đơn {receipt.orderCode}</h2>
              <p>{receipt.items.map((item) => item.name).join(', ')}</p>
            </div>
            <Button variant="outline" disabled={pending} onClick={() => void load()}>
              {pending ? 'Đang cập nhật…' : 'Cập nhật trạng thái'}
            </Button>
          </section>
          {pendingAmount > 0 ? (
            <RefundAccount
              key={revision}
              orderId={receipt.orderId}
              trackingToken={token}
              provided={receipt.refundInformationProvided}
              pendingAmount={pendingAmount}
              onSaved={() =>
                setReceipt((current) =>
                  current ? { ...current, refundInformationProvided: true } : null,
                )
              }
            />
          ) : (
            <p role="status" className="refund-order">
              {paidAmount > 0
                ? `Đã hoàn ${money(paidAmount)} cho đơn này.`
                : 'Đơn này không có khoản hoàn nào đang chờ.'}
            </p>
          )}
        </>
      )}
    </main>
  );
}
