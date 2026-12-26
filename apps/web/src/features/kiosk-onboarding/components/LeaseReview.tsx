import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { Modal } from '@/shared/components/Modal';
import { rentalMoney } from '../../kiosk-pricing/kiosk-pricing';
import { rentalBoardQuery, type LeaseAcceptance } from '../../kiosk-rentals/rental-board.api';
import { rentalContract as contract } from '../../kiosk-rentals/lease-v1';
import '../styles/lease-review.css';

export function LeaseBody({
  shopName,
  contact,
  desiredName,
  address,
  selected,
}: {
  shopName: string;
  contact: string;
  desiredName: string;
  address: string;
  selected: {
    name: string;
    slots: number;
    fee: number;
    walkInSlots: number;
    preorderSlots: number;
  };
}) {
  return (
    <div
      className="lease-contract-body"
      role="region"
      aria-label="Nội dung hợp đồng"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keep the scrollable document keyboard accessible.
      tabIndex={0}
    >
      <div>
        <h3>Thông tin thuê</h3>
        <dl>
          <div>
            <dt>Cửa hàng</dt>
            <dd>{shopName.trim() || 'Chưa nhập'}</dd>
          </div>
          <div>
            <dt>Điện thoại</dt>
            <dd>{contact || 'Chưa nhập'}</dd>
          </div>
          <div>
            <dt>Loại tủ</dt>
            <dd>
              {selected.name} ({selected.slots} ô)
            </dd>
          </div>
          <div>
            <dt>Phí thuê 12 tháng</dt>
            <dd>{rentalMoney(selected.fee)}</dd>
          </div>
          {desiredName.trim() && (
            <div>
              <dt>Tên tủ đề xuất</dt>
              <dd>{desiredName.trim()}</dd>
            </div>
          )}
          <div>
            <dt>Địa chỉ lắp đặt</dt>
            <dd>{address.trim() || 'Chưa nhập'}</dd>
          </div>
        </dl>
        <h3>Điều khoản thuê</h3>
        <ol>
          {contract.terms.map((term) => (
            <li key={term}>
              {term
                .replace('{walk}', String(selected.walkInSlots))
                .replace('{preorder}', String(selected.preorderSlots))}
            </li>
          ))}
        </ol>
      </div>
      <div>
        <h3>Quy định hết hạn</h3>
        <p className="lease-expiry-note">{contract.notice}</p>
        <ol className="lease-expiry">
          {contract.expiry.map((item) => (
            <li key={item.label}>
              <strong>{item.label.replace(' · ', ' trước ')}</strong> — {item.text}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function acceptedTime(row: LeaseAcceptance) {
  return new Date(row.acceptedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}
export function LeaseReview({ userId }: { userId: string }) {
  const board = useQuery(rentalBoardQuery(userId));
  const [requestId, select] = useState<string | null>(null);
  const records = board.data?.acceptances ?? [];
  const current = records.find((row) => row.requestId === requestId);
  return (
    <section className="business-panel">
      <h2>Hợp đồng đã xác nhận{board.data ? ` (${records.length})` : ''}</h2>
      {board.isPending && <p role="status">Đang tải hợp đồng…</p>}
      {board.isError && (
        <p role="status">
          Chưa tải được hợp đồng.{' '}
          <button type="button" onClick={() => void board.refetch()}>
            Thử lại
          </button>
        </p>
      )}
      {board.isSuccess && records.length === 0 && <p>Chưa có hợp đồng đã xác nhận.</p>}
      {records.length > 0 && (
        <ul className="lease-record-list">
          {records.map((row) => (
            <li key={row.requestId}>
              <strong>{row.name || row.typeName}</strong>
              <span>{rentalMoney(row.fee)} / 12 tháng</span>
              <span>{acceptedTime(row)}</span>
              {row.version === contract.version ? (
                <Button variant="outline" type="button" onClick={() => select(row.requestId)}>
                  Xem hợp đồng
                </Button>
              ) : (
                <span>Phiên bản chưa được hỗ trợ</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {current && current.version === contract.version && (
        <Modal
          open
          className="lease-contract-dialog"
          title="Hợp đồng thuê kiosk"
          description={'Đã xác nhận lúc ' + acceptedTime(current) + ' · ' + current.version}
          onClose={() => select(null)}
        >
          <div className="lease-contract">
            <LeaseBody
              shopName={current.shop ?? ''}
              contact={current.phone}
              desiredName={current.name ?? ''}
              address={current.address}
              selected={{
                name: current.typeName,
                slots: current.slots,
                fee: current.fee,
                walkInSlots: current.walk,
                preorderSlots: current.slots - current.walk,
              }}
            />
          </div>
        </Modal>
      )}
    </section>
  );
}
