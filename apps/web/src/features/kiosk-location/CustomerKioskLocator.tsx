'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  MapPin,
  RefreshCw,
  CircleAlert,
  Navigation,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Search,
  X,
  Store,
  Crosshair,
  RotateCcw,
} from '@florabot/ui';
import CustomerKioskMap from './components/CustomerKioskMap';
import { fetchPublicKiosks } from './kiosk-location.api';
import {
  getKioskStatusLabel,
  hasPublicKioskLocation,
  isKioskActive,
  buildGoogleMapsDirectionsUrl,
  sortPublicKiosks,
  kioskDistanceKm,
} from './kiosk-location.utils';
import './styles/kiosk-location.css';

export default function CustomerKioskLocator() {
  const [keyword, setKeyword] = useState('');
  const [selectedKioskId, setSelectedKioskId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('kiosk');
  });
  const [userOrigin, setUserOrigin] = useState<{ lat: number; lon: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<'IDLE' | 'LOCATING' | 'ERROR'>('IDLE');
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'list' | 'map'>('list');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    if (selectedKioskId) {
      const el = document.getElementById(`kiosk-item-${selectedKioskId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, [selectedKioskId]);

  const handleGeolocate = () => {
    if (geoStatus === 'LOCATING') return;
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setGeoStatus('ERROR');
      setGeoMessage('Trình duyệt của bạn không hỗ trợ định vị.');
      return;
    }

    setGeoStatus('LOCATING');
    setGeoMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserOrigin({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        });
        setSelectedKioskId(null);
        setGeoStatus('IDLE');
        setGeoMessage(null);
      },
      (error) => {
        setGeoStatus('ERROR');
        if (error.code === error.PERMISSION_DENIED) {
          setGeoMessage('Quyền truy cập vị trí đã bị từ chối.');
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setGeoMessage('Không thể xác định vị trí hiện tại của bạn.');
        } else {
          setGeoMessage('Quá thời gian lấy vị trí. Vui lòng thử lại.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  };

  const handleClearOrigin = () => {
    setUserOrigin(null);
    setGeoStatus('IDLE');
    setGeoMessage(null);
  };

  // Public kiosk directory. The deployed endpoint accepts no query parameters.
  const kiosksQuery = useQuery({
    queryKey: ['public-kiosks'],
    queryFn: fetchPublicKiosks,
    staleTime: 60_000,
  });

  const items = useMemo(() => kiosksQuery.data || [], [kiosksQuery.data]);

  const displayedItems = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    const matches = items
      .filter(hasPublicKioskLocation)
      .filter((kiosk) =>
        [kiosk.name, kiosk.code, kiosk.address].some((value) =>
          value.toLowerCase().includes(query),
        ),
      );
    return sortPublicKiosks(matches, userOrigin);
  }, [items, keyword, userOrigin]);

  return (
    <main id="main" className="customer-kiosk-page">
      <header className="customer-kiosk-header">
        <div className="customer-kiosk-header-content">
          <h1>Tìm kiosk nhận hoa FloraBot</h1>
          <p className="customer-kiosk-lead">
            Tìm theo tên, địa chỉ hoặc chọn tủ trên bản đồ để xem vị trí.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="customer-find-nearest"
          disabled={geoStatus === 'LOCATING'}
          onClick={handleGeolocate}
        >
          {geoStatus === 'LOCATING' ? (
            <RefreshCw size={17} className="spin" aria-hidden="true" />
          ) : (
            <Crosshair size={17} aria-hidden="true" />
          )}
          {geoStatus === 'LOCATING' ? 'Đang định vị…' : 'Tìm kiosk gần tôi'}
        </Button>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="customer-kiosk-mobile-tabs" role="tablist" aria-label="Chế độ xem">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'list'}
          className={`customer-tab-btn ${mobileTab === 'list' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('list')}
        >
          <Store size={16} aria-hidden="true" />
          <span>Danh sách</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'map'}
          className={`customer-tab-btn ${mobileTab === 'map' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('map')}
        >
          <MapPin size={16} aria-hidden="true" />
          <span>Bản đồ</span>
        </button>
      </div>

      {/* Left Sidebar (Search + List) & Right Full-Height Map Split View */}
      <div
        className={`customer-kiosk-split-view ${isSidebarCollapsed ? 'is-sidebar-collapsed' : ''}`}
      >
        {/* Top-Left Panel: Search */}
        <aside
          id="customer-kiosk-filter-panel"
          className={`customer-kiosk-filter-panel ${mobileTab === 'map' ? 'is-mobile-hidden' : ''}`}
          aria-label="Bộ lọc tìm kiếm"
        >
          <div className="customer-filter-card">
            {/* Search input */}
            <div className="customer-search-row">
              <label htmlFor="kiosk-search-input" className="customer-filter-label sr-only">
                Tìm kiếm theo từ khóa
              </label>
              <div className="customer-search-input-wrap">
                <Search size={17} aria-hidden="true" className="customer-search-icon" />
                <input
                  id="kiosk-search-input"
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Tìm tên, địa chỉ hoặc mã tủ..."
                  className="customer-quick-search-input"
                  aria-label="Tìm nhanh kiosk"
                />
                {keyword && (
                  <button
                    type="button"
                    className="customer-search-clear-btn"
                    onClick={() => setKeyword('')}
                    aria-label="Xóa từ khóa tìm kiếm"
                    title="Xóa từ khóa"
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {geoMessage && (
              <div className="customer-geo-notice" role="alert">
                <span className="customer-geo-message">{geoMessage}</span>
                <button
                  type="button"
                  className="customer-geo-notice-close"
                  onClick={() => setGeoMessage(null)}
                  aria-label="Đóng thông báo vị trí"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Active GPS status bar */}
            {userOrigin && (
              <div
                className="customer-geo-active-bar"
                role="region"
                aria-label="Trạng thái định vị"
              >
                <span className="customer-geo-active-label">
                  <Navigation size={13} aria-hidden="true" />
                  <span>Đang dùng vị trí của bạn</span>
                </span>
                <button
                  type="button"
                  className="customer-btn-clear"
                  onClick={handleClearOrigin}
                  title="Xóa định vị"
                  aria-label="Xóa định vị"
                >
                  <X size={13} aria-hidden="true" />
                  <span>Bỏ</span>
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Bottom-Left Panel: Scrollable Kiosk List */}
        <section
          id="customer-kiosk-results-panel"
          className={`customer-kiosk-sidebar-pane ${mobileTab === 'map' ? 'is-mobile-hidden' : ''}`}
          aria-label="Danh sách và chi tiết kiosk"
        >
          <div className="customer-kiosk-unified-card">
            <div className="customer-results-heading-row">
              <h2 id="results-title">
                Điểm nhận hoa{' '}
                <span className="customer-results-count">{displayedItems.length}</span>
              </h2>
              <Button
                variant="outline"
                onClick={() => void kiosksQuery.refetch()}
                disabled={kiosksQuery.isFetching}
                className="customer-reload-btn"
                title="Tải lại danh sách"
                aria-label="Tải lại danh sách kiosk"
              >
                <RefreshCw
                  size={14}
                  aria-hidden="true"
                  className={kiosksQuery.isFetching ? 'spin' : ''}
                />
                <span className="sr-only">Tải lại</span>
              </Button>
            </div>

            <div className="customer-unified-results-body">
              {kiosksQuery.isPending && (
                <div className="customer-loading-state" role="status">
                  <p>Đang tìm kiếm danh sách kiosk…</p>
                </div>
              )}

              {kiosksQuery.isError && (
                <div className="customer-error-state" role="alert">
                  <CircleAlert size={22} aria-hidden="true" />
                  <div>
                    <p>
                      {kiosksQuery.error instanceof Error
                        ? kiosksQuery.error.message
                        : 'Không thể kết nối với máy chủ để lấy thông tin kiosk. Vui lòng thử lại.'}
                    </p>
                    <Button variant="default" onClick={() => void kiosksQuery.refetch()}>
                      Thử lại
                    </Button>
                  </div>
                </div>
              )}

              {!kiosksQuery.isPending && !kiosksQuery.isError && items.length === 0 && (
                <div className="customer-empty-state">
                  <div className="customer-empty-icon-wrap" aria-hidden="true">
                    <MapPin size={28} strokeWidth={1.8} />
                  </div>
                  <h3>Không tìm thấy kiosk nào</h3>
                  <p>Chưa có điểm nhận hoa để hiển thị.</p>
                </div>
              )}

              {!kiosksQuery.isPending &&
                !kiosksQuery.isError &&
                items.length > 0 &&
                displayedItems.length === 0 && (
                  <div className="customer-empty-state">
                    <div className="customer-empty-icon-wrap" aria-hidden="true">
                      <MapPin size={28} strokeWidth={1.8} />
                    </div>
                    <h3>Không có kiosk phù hợp</h3>
                    <p>
                      {keyword.trim()
                        ? `Không tìm thấy điểm đặt nào phù hợp với "${keyword.trim()}".`
                        : 'Chưa có kiosk đủ địa chỉ và vị trí để chỉ đường.'}
                    </p>
                    {keyword.trim() && (
                      <Button
                        variant="outline"
                        className="customer-empty-reset-btn"
                        onClick={() => setKeyword('')}
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        <span>Xóa từ khóa</span>
                      </Button>
                    )}
                  </div>
                )}

              {/* Kiosk Cards List */}
              <div className="customer-kiosk-list-wrap">
                {displayedItems.length > 0 && (
                  <ul className="customer-kiosk-list" aria-label="Danh sách các kiosk FloraBot">
                    {displayedItems.map((kiosk) => {
                      const distance = userOrigin ? kioskDistanceKm(kiosk, userOrigin) : null;
                      const isOnline = isKioskActive(kiosk.status);
                      const isMaintenance = kiosk.status === 'MAINTENANCE';
                      const statusLabel = getKioskStatusLabel(kiosk.status);
                      const directionsUrl = buildGoogleMapsDirectionsUrl(
                        kiosk.latitude,
                        kiosk.longitude,
                      );

                      return (
                        <li
                          key={kiosk.id}
                          id={`kiosk-item-${kiosk.id}`}
                          className={`customer-kiosk-item ${selectedKioskId === kiosk.id ? 'is-selected' : ''}`}
                        >
                          <div className="customer-item-card-inner">
                            <div className="customer-item-main">
                              <div className="customer-item-header">
                                <div className="customer-item-title-row">
                                  <h3 className="customer-kiosk-name">
                                    <button
                                      type="button"
                                      className="customer-btn-focus"
                                      aria-pressed={selectedKioskId === kiosk.id}
                                      aria-label={`Xem ${kiosk.name} trên bản đồ`}
                                      onClick={() => {
                                        setSelectedKioskId(kiosk.id);
                                        setMobileTab('map');
                                      }}
                                    >
                                      {kiosk.name}
                                      <ArrowUpRight size={14} aria-hidden="true" />
                                    </button>
                                  </h3>
                                  {distance !== null && (
                                    <span className="customer-kiosk-distance">
                                      {distance.toLocaleString('vi-VN', {
                                        maximumFractionDigits: 1,
                                      })}{' '}
                                      km
                                    </span>
                                  )}
                                  <span
                                    className={`customer-status-badge ${
                                      isOnline
                                        ? 'status-active'
                                        : isMaintenance
                                          ? 'status-maintenance'
                                          : 'status-offline'
                                    }`}
                                    title={statusLabel}
                                    aria-label={statusLabel}
                                  >
                                    <span className="customer-status-dot" aria-hidden="true" />
                                    <span className="customer-status-text">{statusLabel}</span>
                                  </span>
                                </div>
                              </div>

                              <div className="customer-item-body">
                                <p className="customer-item-address">
                                  <MapPin
                                    size={14}
                                    aria-hidden="true"
                                    className="customer-icon-pin"
                                  />
                                  <span>{kiosk.address}</span>
                                </p>

                                <div className="customer-item-actions">
                                  <Link
                                    href="/dat-hoa"
                                    className={`customer-btn-shop ${!isOnline ? 'is-secondary-cta' : ''}`}
                                  >
                                    <Store size={14} aria-hidden="true" />
                                    <span>Xem mẫu hoa</span>
                                  </Link>

                                  <div className="customer-item-action-subrow">
                                    <a
                                      href={directionsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="customer-btn-directions"
                                      title="Mở chỉ đường trên Google Maps"
                                      aria-label={`Chỉ đường đến ${kiosk.name} trên Google Maps (mở tab mới)`}
                                    >
                                      <Navigation size={13} aria-hidden="true" />
                                      <span>Chỉ đường</span>
                                      <ArrowUpRight size={11} aria-hidden="true" />
                                    </a>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Right Full-Height Map Surface */}
        <section
          className={`customer-kiosk-map-section ${mobileTab === 'list' ? 'is-mobile-hidden' : ''}`}
          aria-labelledby="map-section-title"
        >
          {/* Floating Collapse/Expand Sidebar Toggle Button on Map Divider (Betahaus style) */}
          <button
            type="button"
            className="customer-sidebar-collapse-btn"
            onClick={() => {
              setIsSidebarCollapsed((prev) => !prev);
              window.setTimeout(() => window.dispatchEvent(new Event('resize')), 240);
            }}
            aria-controls="customer-kiosk-filter-panel customer-kiosk-results-panel"
            aria-expanded={!isSidebarCollapsed}
            aria-label={isSidebarCollapsed ? 'Mở rộng danh sách kiosk' : 'Thu gọn danh sách kiosk'}
            title={isSidebarCollapsed ? 'Mở danh sách' : 'Thu gọn danh sách'}
          >
            {isSidebarCollapsed ? (
              <ArrowRight size={14} aria-hidden="true" />
            ) : (
              <ArrowLeft size={14} aria-hidden="true" />
            )}
          </button>

          {/* Floating GPS Location Button directly on Map */}
          <div className="customer-map-gps-control">
            <button
              type="button"
              className={`customer-btn-geolocate ${userOrigin ? 'is-active' : ''} ${geoStatus === 'LOCATING' ? 'is-locating' : ''}`}
              onClick={userOrigin ? handleClearOrigin : handleGeolocate}
              disabled={geoStatus === 'LOCATING'}
              title={
                userOrigin
                  ? 'Đang tìm gần bạn. Bấm để tắt định vị'
                  : 'Định vị vị trí hiện tại của bạn trên bản đồ'
              }
              aria-label={
                userOrigin
                  ? 'Tắt định vị vị trí hiện tại'
                  : 'Tìm các kiosk gần vị trí hiện tại của bạn'
              }
            >
              {geoStatus === 'LOCATING' ? (
                <RefreshCw size={17} className="spin" aria-hidden="true" />
              ) : (
                <Crosshair size={17} aria-hidden="true" />
              )}
              <span className="sr-only">
                {geoStatus === 'LOCATING'
                  ? 'Đang định vị…'
                  : userOrigin
                    ? 'Gần tôi (Bật)'
                    : 'Gần tôi (GPS)'}
              </span>
            </button>
          </div>

          <h2 id="map-section-title" className="sr-only">
            Bản đồ điểm đặt kiosk
          </h2>
          <CustomerKioskMap
            kiosks={displayedItems}
            userOrigin={userOrigin}
            selectedKioskId={selectedKioskId}
            onSelectKiosk={(id) => {
              setSelectedKioskId(id);
              setMobileTab('list');
            }}
          />
        </section>
      </div>
    </main>
  );
}
