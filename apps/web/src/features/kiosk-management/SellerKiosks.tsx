'use client';

import RefreshRegion from '@/shared/components/RefreshRegion';
import IconActionButton from '@/shared/components/IconActionButton';
import Select from '@/shared/components/Select';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, MapPin, CircleAlert } from '@florabot/ui';
import { ApiError, request, type Session } from '@/shared/lib/api';
import { TablePagination } from '../../shared/components/DataTable';
import { clampPage, paginate } from '../../shared/pagination';
import type { SellerKioskItem } from './kiosk-management.types';
import { getKioskStatusLabel, isKioskActive } from '../kiosk-location/kiosk-location.utils';
import './styles/kiosk-management.css';
import { FlowerPresencePanel } from './FlowerPresencePanel';

interface SellerKiosksProps {
  session: Session;
}

function getSellerKioskStatusLabel(status: string) {
  if (status === 'ONLINE') return 'Trực tuyến';
  if (status === 'MAINTENANCE') return 'Sự cố';
  return getKioskStatusLabel(status);
}

function KioskCard({ kiosk, isSellerRole }: { kiosk: SellerKioskItem; isSellerRole: boolean }) {
  return (
    <article
      className={`kiosk-card dashboard-card ${!kiosk.locationComplete ? 'kiosk-card-incomplete' : ''}`}
      aria-labelledby={`kiosk-title-${kiosk.id}`}
    >
      <div className="kiosk-card-location">
        <div className="kiosk-card-information">
          <header className="kiosk-card-header">
            <div className="kiosk-card-identity">
              <div className="kiosk-badge-row">
                {!kiosk.locationComplete && (
                  <span className="kiosk-location-badge badge-incomplete">Thiếu vị trí</span>
                )}
              </div>
              <h2 id={`kiosk-title-${kiosk.id}`} className="kiosk-name">
                {kiosk.name}
              </h2>
              <div className="kiosk-meta-row">
                {kiosk.address ? (
                  <p className="kiosk-meta-address">
                    <MapPin size={14} aria-hidden="true" />
                    <span>{kiosk.address}</span>
                  </p>
                ) : (
                  <p className="kiosk-meta-address kiosk-address-empty">
                    <MapPin size={14} aria-hidden="true" />
                    <span>Chưa cập nhật địa chỉ cụ thể</span>
                  </p>
                )}
                {!kiosk.address?.trim() && kiosk.region && (
                  <span className="kiosk-region-badge">Khu vực: {kiosk.region}</span>
                )}
              </div>
            </div>
          </header>
        </div>
      </div>

      {isSellerRole && <FlowerPresencePanel kioskId={kiosk.id} alwaysOpen />}
    </article>
  );
}

export default function SellerKiosks({ session }: SellerKiosksProps) {
  const sellerId = session.sellerId;
  const isSellerRole = session.role === 'SELLER';
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selectedKioskId, setSelectedKioskId] = useState<string | null>(null);
  const PAGE_SIZE = 8;

  const kiosksQuery = useQuery({
    queryKey: ['seller-kiosks', sellerId],
    queryFn: () => request<SellerKioskItem[]>(`/sellers/${sellerId}/kiosks`),
    enabled: !!sellerId,
  });

  if (!sellerId) {
    return (
      <RefreshRegion>
        <section className="seller-kiosks-page" aria-labelledby="kiosks-title">
          <h2 id="kiosks-title" className="sr-only">
            Vị trí kiosk
          </h2>
          <div className="kiosk-empty-state" role="note">
            <p>Tài khoản của bạn chưa liên kết với shop nào để quản lý kiosk.</p>
          </div>
        </section>
      </RefreshRegion>
    );
  }

  const kiosks = kiosksQuery.data || [];
  const incompleteKiosks = kiosks.filter(
    (k) => !k.locationComplete || !k.address || k.latitude === null || k.longitude === null,
  );

  const filteredKiosks = kiosks.filter((k) => {
    if (statusFilter !== 'ALL' && k.status !== statusFilter) {
      return false;
    }
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      (k.name && k.name.toLowerCase().includes(q)) ||
      (k.code && k.code.toLowerCase().includes(q)) ||
      (k.address && k.address.toLowerCase().includes(q)) ||
      (k.region && k.region.toLowerCase().includes(q))
    );
  });

  const safePage = clampPage(page, filteredKiosks.length, PAGE_SIZE);
  const pageItems = paginate(filteredKiosks, safePage, PAGE_SIZE);
  const selectedKiosk = pageItems.find((kiosk) => kiosk.id === selectedKioskId) ?? pageItems[0];

  return (
    <RefreshRegion>
      <section className="seller-kiosks-page" aria-labelledby="kiosks-title">
        <h2 id="kiosks-title" className="sr-only">
          Danh sách kiosk
        </h2>

        {incompleteKiosks.length > 0 && (
          <div className="kiosk-required-banner" role="alert">
            <div className="kiosk-banner-content">
              <CircleAlert size={22} className="kiosk-banner-icon" aria-hidden="true" />
              <div>
                <h3>Kiosk thiếu thông tin vị trí</h3>
                <p>
                  Hiện có <strong>{incompleteKiosks.length}</strong> kiosk chưa hoàn tất thông tin
                  vị trí. Liên hệ Quản lý vận hành để bổ sung địa chỉ hoặc tọa độ.
                </p>
              </div>
            </div>
          </div>
        )}

        {kiosks.length > 0 && (
          <div className="seller-kiosks-toolbar">
            <div className="kiosk-search-field">
              <label htmlFor="seller-kiosk-search">Tìm kiếm kiosk</label>
              <input
                id="seller-kiosk-search"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm theo tên kiosk, mã tủ, địa chỉ hoặc khu vực…"
                className="kiosk-search-input"
              />
            </div>
            <div className="kiosk-filter-group">
              <label htmlFor="seller-kiosk-status-filter">Trạng thái kiosk</label>
              <Select
                id="seller-kiosk-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="kiosk-select-filter"
                aria-label="Lọc theo trạng thái kiosk"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="ONLINE">Trực tuyến</option>
                <option value="OFFLINE">Ngoại tuyến</option>
                <option value="MAINTENANCE">Sự cố</option>
              </Select>
              <IconActionButton
                variant="outline"
                onClick={async () => await kiosksQuery.refetch()}
                disabled={kiosksQuery.isFetching}
                className="kiosk-reload-btn"
                action="reload"
                label="Tải lại danh sách kiosk"
              />
              {(searchQuery || statusFilter !== 'ALL') && kiosks.length > 0 && (
                <IconActionButton
                  variant="outline"
                  className="kiosk-clear-filters"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setPage(1);
                  }}
                  action="clear"
                  label="Xóa bộ lọc kiosk"
                />
              )}
            </div>
          </div>
        )}

        {kiosksQuery.isPending && (
          <div className="kiosk-loading-state" role="status">
            <p>Đang tải danh sách kiosk của shop…</p>
          </div>
        )}

        {kiosksQuery.isError && (
          <div className="kiosk-error-state" role="alert">
            <CircleAlert size={20} aria-hidden="true" />
            <p>
              {kiosksQuery.error instanceof ApiError
                ? kiosksQuery.error.message
                : 'Không thể tải danh sách kiosk. Vui lòng kiểm tra kết nối mạng và thử lại.'}
            </p>
            <Button
              variant="default"
              className="kiosk-reload-btn"
              onClick={() => kiosksQuery.refetch()}
            >
              Thử lại
            </Button>
          </div>
        )}

        {!kiosksQuery.isPending && !kiosksQuery.isError && kiosks.length === 0 && (
          <div className="kiosk-empty-state">
            <MapPin size={36} aria-hidden="true" />
            <h2>Chưa có kiosk nào được phân bổ</h2>
            <p>
              Shop của bạn hiện chưa được phân bổ tủ kiosk nào. Vui lòng kiểm tra hồ sơ thuê kiosk
              hoặc liên hệ quản trị viên hệ thống để được hỗ trợ phân bổ tủ.
            </p>
            <IconActionButton
              variant="outline"
              className="kiosk-reload-btn"
              onClick={async () => await kiosksQuery.refetch()}
              disabled={kiosksQuery.isFetching}
              action="reload"
              label="Tải lại danh sách"
            />
          </div>
        )}

        {!kiosksQuery.isPending &&
          !kiosksQuery.isError &&
          kiosks.length > 0 &&
          pageItems.length === 0 && (
            <div className="kiosk-empty-state" role="status">
              <p>Không tìm thấy kiosk nào khớp với bộ lọc tìm kiếm.</p>
            </div>
          )}

        {pageItems.length > 0 && (
          <div className="kiosk-workbench">
            <nav className="kiosk-selection" aria-label="Chọn kiosk">
              <h3>
                Danh sách kiosk <span>({filteredKiosks.length})</span>
              </h3>
              <div className="kiosk-selection-items">
                {pageItems.map((kiosk) => (
                  <button
                    key={kiosk.id}
                    type="button"
                    className="kiosk-selection-item"
                    aria-pressed={selectedKiosk.id === kiosk.id}
                    onClick={() => setSelectedKioskId(kiosk.id)}
                  >
                    <span className="kiosk-selection-top">
                      <strong>{kiosk.name}</strong>
                      <span
                        className={`kiosk-status-badge ${isKioskActive(kiosk.status) ? 'badge-active' : kiosk.status === 'MAINTENANCE' ? 'badge-maintenance' : 'badge-offline'}`}
                      >
                        {getSellerKioskStatusLabel(kiosk.status)}
                      </span>
                    </span>
                    <span className="kiosk-selection-code">Mã: {kiosk.code}</span>
                    {!kiosk.address?.trim() && kiosk.region && (
                      <span className="kiosk-selection-address">{kiosk.region}</span>
                    )}
                    {!kiosk.locationComplete && (
                      <span className="kiosk-selection-incomplete">Cần bổ sung vị trí</span>
                    )}
                  </button>
                ))}
              </div>
            </nav>
            <div className="kiosks-list">
              <KioskCard key={selectedKiosk.id} kiosk={selectedKiosk} isSellerRole={isSellerRole} />
            </div>
          </div>
        )}

        {filteredKiosks.length > PAGE_SIZE && (
          <TablePagination
            centered
            page={safePage}
            pageSize={PAGE_SIZE}
            totalItems={filteredKiosks.length}
            onPageChange={setPage}
            ariaLabel="Phân trang danh sách kiosk"
          />
        )}
      </section>
    </RefreshRegion>
  );
}
