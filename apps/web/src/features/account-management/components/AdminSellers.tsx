import { Modal } from '@/shared/components/Modal';
import { SellerReport } from '../../dashboard/components/AdminSellerReports';
import IconActionButton from '@/shared/components/IconActionButton';
import { liveListOptions } from '@/shared/lib/live-list';
import WorkspaceTable from '@/features/portal/components/WorkspaceTable';
import { AdminFilterBar } from '@/features/portal/components/AdminUi';
import Select from '@/shared/components/Select';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { components } from '../../../../../../packages/contracts/src/generated/api';
import { request } from '@/shared/lib/api';
import { TablePagination } from '../../../shared/components/DataTable';
import { clampPage, paginate } from '../../../shared/pagination';

type Seller = components['schemas']['AdminSellerResponse'];
const PAGE_SIZE = 10;

const leaseExpiry = (value: string | null) =>
  value
    ? new Date(`${value}T00:00:00+07:00`).toLocaleDateString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
      })
    : '—';

export default function AdminSellers({ actorId }: { actorId: string }) {
  const [panel, setPanel] = useState<Seller | null>(null);
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const sellers = useQuery({
    ...liveListOptions(),
    queryKey: ['admin-sellers', status],
    queryFn: () => request<Seller[]>(`/admin/sellers${status ? `?status=${status}` : ''}`),
  });
  const visible = sellers.data?.filter((row) =>
    `${row.shopName} ${row.phone}`
      .toLocaleLowerCase('vi')
      .includes(search.trim().toLocaleLowerCase('vi')),
  );
  const safePage = clampPage(page, visible?.length ?? 0, PAGE_SIZE);
  const pageItems = paginate(visible ?? [], safePage, PAGE_SIZE);
  return (
    <section className="admin-sellers" aria-labelledby="admin-sellers-title">
      <h2 id="admin-sellers-title" className="sr-only">
        Hồ sơ các shop hoa
      </h2>
      <AdminFilterBar
        actions={
          <>
            {(search || status) && (
              <IconActionButton
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setStatus('');
                  setPage(1);
                }}
                action="clear"
                label="Xóa bộ lọc"
              />
            )}
          </>
        }
      >
        <div>
          <label htmlFor="shop-search">Tìm kiếm</label>
          <input
            id="shop-search"
            type="search"
            placeholder="Tên shop hoặc số điện thoại…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <label htmlFor="shop-status">Trạng thái</label>
          <Select
            id="shop-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            {['PENDING', 'APPROVED', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CLOSED'].map((value) => (
              <option key={value} value={value}>
                {t(`status.${value}`)}
              </option>
            ))}
          </Select>
        </div>
      </AdminFilterBar>
      {sellers.isPending && <p role="status">Đang tải hồ sơ shop…</p>}
      {sellers.isError && (
        <div className="admin-sellers-error">
          <p role="alert" className="error">
            {sellers.error.message}
          </p>
          <IconActionButton
            onClick={() => void sellers.refetch()}
            action="reload"
            label="Tải lại hồ sơ"
          />
        </div>
      )}
      {visible?.length === 0 && <p>Không có hồ sơ phù hợp với bộ lọc hiện tại.</p>}
      {pageItems.length > 0 && (
        <WorkspaceTable label="Danh sách shop hoa">
          <table>
            <thead>
              <tr>
                <th scope="col">Shop</th>
                <th scope="col">Liên hệ</th>
                <th scope="col">Hạn thuê gần nhất</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((seller) => (
                <tr key={seller.id}>
                  <td data-label="Shop">
                    <strong>{seller.shopName}</strong>
                  </td>
                  <td data-label="Liên hệ">
                    {seller.phone || '—'}
                    <span className="table-secondary">{seller.address || '—'}</span>
                  </td>
                  <td data-label="Hạn thuê gần nhất">{leaseExpiry(seller.packageExpiresAt)}</td>
                  <td data-label="Trạng thái">
                    <span className="table-badge" data-state={seller.status}>
                      {t(`status.${seller.status}`)}
                    </span>
                  </td>
                  <td>
                    <div className="shop-actions">
                      <button type="button" onClick={() => setPanel(seller)}>
                        Xem chi tiết
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </WorkspaceTable>
      )}
      {(visible?.length ?? 0) > 0 && (
        <TablePagination
          page={safePage}
          pageSize={PAGE_SIZE}
          totalItems={visible?.length ?? 0}
          onPageChange={setPage}
          ariaLabel="Phân trang hồ sơ shop hoa"
        />
      )}
      {panel && (
        <Modal
          open
          size="lg"
          className="shop-inspector"
          title={panel.shopName}
          description={panel.phone || undefined}
          onClose={() => setPanel(null)}
        >
          <div className="admin-seller-reports">
            <SellerReport actorId={actorId} seller={panel} initialTab="orders" detailsOnly />
          </div>
        </Modal>
      )}{' '}
    </section>
  );
}
