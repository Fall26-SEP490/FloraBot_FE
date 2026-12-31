import { useState } from 'react';
import SellerPagination from '@/shared/components/SellerPagination';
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
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(records.length / pageSize));
  const currentPage = Math.min(page, pages);
  const current = records.find((row) => row.requestId === requestId);
  return (
    <section className="business-panel subscription-history lease-accepted">
      <div className="subscription-section-head">
        <h2>Hợp đồng đã xác nhận{board.data ? ` (${records.length})` : ''}</h2>
      </div>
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
        <div className="business-table-scroll">
          <table className="business-table rental-history-table">
            <thead>
              <tr>
                <th>Tên kiosk</th>
                <th>Phí thuê 12 tháng</th>
                <th>Ngày xác nhận</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {records.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((row) => (
                <tr key={row.requestId}>
                  <td data-label="Tên kiosk">
                    <strong>{row.name || row.typeName}</strong>
                  </td>
                  <td data-label="Phí thuê 12 tháng">{rentalMoney(row.fee)}</td>
                  <td data-label="Ngày xác nhận">{acceptedTime(row)}</td>
                  <td data-label="Thao tác">
                    {row.version === contract.version ? (
                      <Button variant="outline" type="button" onClick={() => select(row.requestId)}>
                        Xem hợp đồng
                      </Button>
                    ) : (
                      <span>Phiên bản chưa được hỗ trợ</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <SellerPagination
          ariaLabel="Phân trang hợp đồng"
          page={currentPage}
          totalPages={pages}
          onPageChange={setPage}
        />
      )}
      {current && current.version === contract.version && (
        <Modal
          open
          size="lg"
          className="lease-contract-dialog lease-accepted-dialog"
          title="Hợp đồng thuê kiosk"
          description={'Đã xác nhận lúc ' + acceptedTime(current)}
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
            <div className="lease-contract-actions">
              <Button type="button" variant="outline" onClick={() => select(null)}>
                Đóng
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
