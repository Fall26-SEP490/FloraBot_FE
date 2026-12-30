'use client';

import '../styles/operations-detail-polish.css';

import { useState } from 'react';
import { Button } from '@florabot/ui';
import type { Session } from '@/shared/lib/api';
import DataTable from './DirectoryTable';
import { Modal } from '../../../shared/components/Modal';
import type { OperationsSellerSummary as Seller } from '../account-management.types';
import {
  DirectoryTools,
  DirectoryHeading,
  DirectoryIdentity,
  LoadState,
  PageControls,
  Status,
  dateText,
  useDirectory,
} from './management';

const shopStatuses = ['PENDING', 'APPROVED', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CLOSED'];

function SellerDetail({ shop, close }: { shop: Seller; close: () => void }) {
  const fields = [
    ['Điện thoại', shop.phone],
    ['Email liên hệ', shop.contactEmail],
    ['Địa chỉ shop', shop.address],
    ['Phong cách thương hiệu', shop.brandTone],
    ['Ngày tạo', dateText(shop.createdAt)],
    ['Cập nhật lần cuối', dateText(shop.updatedAt)],
  ];
  return (
    <Modal
      open
      title="Chi tiết shop hoa"
      onClose={close}
      size="md"
      className="operations-shop-dialog"
    >
      <div className="platform-management platform-shop-detail">
        <div className="platform-profile-hero">
          <DirectoryIdentity name={shop.shopName} secondary="" kind="shop" />
          <Status value={shop.status} />
        </div>
        <dl className="management-details">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value?.trim() || 'Chưa cập nhật'}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
}

export default function OperationsSellers({ session }: { session: Session }) {
  const [selected, setSelected] = useState<Seller | null>(null);
  const d = useDirectory<Seller>(
    session,
    '/operations/sellers',
    'OPERATIONS_MANAGER',
    !selected,
    25,
  );
  if (session.role !== 'OPERATIONS_MANAGER')
    return <p role="alert">Khu vực này dành cho Quản lý vận hành.</p>;
  return (
    <section
      className="platform-management operations-directory-page operations-shops-page"
      aria-labelledby="operations-sellers-title"
    >
      <DirectoryHeading id="operations-sellers-title" title="Danh sách shop hoa" />
      <DirectoryTools
        directory={d}
        statuses={shopStatuses}
        searchPlaceholder="Tên shop hoặc số điện thoại"
      />
      <LoadState
        pending={d.query.isPending}
        error={d.query.error}
        retry={() => void d.query.refetch()}
      >
        <DataTable
          caption="Shop hoa"
          rows={d.query.data?.items ?? []}
          getRowKey={(row) => row.id}
          emptyMessage="Chưa có shop phù hợp với bộ lọc."
          columns={[
            {
              key: 'shop',
              header: 'Shop',
              render: (row) => (
                <DirectoryIdentity name={row.shopName} secondary={row.phone} kind="shop" />
              ),
            },
            { key: 'status', header: 'Trạng thái', render: (row) => <Status value={row.status} /> },
            {
              key: 'address',
              header: 'Địa chỉ',
              render: (row) => row.address?.trim() || 'Chưa cập nhật',
            },
            {
              key: 'actions',
              header: 'Thao tác',
              render: (row) => (
                <Button variant="outline" onClick={() => setSelected(row)}>
                  Xem<span className="sr-only"> {row.shopName}</span>
                </Button>
              ),
            },
          ]}
        />
        {(d.page > 1 || d.query.data?.hasMore) && (
          <PageControls
            page={d.query.data?.page ?? d.page}
            hasMore={d.query.data?.hasMore ?? false}
            busy={d.query.isFetching}
            onPage={d.setPage}
          />
        )}
      </LoadState>
      {selected && <SellerDetail shop={selected} close={() => setSelected(null)} />}
    </section>
  );
}
