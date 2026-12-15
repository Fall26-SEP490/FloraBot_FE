'use client';

import { FlowerDetailSkeleton } from '@/shared/components/PageSkeleton';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { catalogReturnPath, shopCatalogPath, shopCatalogSellerId } from './catalog.navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Button, MapPin, MessageSquare, Star, Store } from '@florabot/ui';
import { request, sessionQuery } from '@/shared/lib/api';
import { flowerTagLabel } from '@/shared/lib/flower-tags';
import { MOCK_CATALOG_ITEMS } from './mocks/mockCatalog';
import type { CatalogItem, CatalogResponse } from './catalog.types';
import {
  canOrderOnWeb,
  formatPrice,
  isPreorder,
  isPreorderSoldOut,
  isWalkIn,
  purchaseLabel,
} from './catalog.utils';
import { FlowerRequestPanel } from './components/FlowerRequestPanel';
import { ChatNoticeDialog } from './components/ChatNoticeDialog';
import { ProductReviews } from './components/ProductReviews';
import { ProductGallery } from './components/ProductGallery';
import { RatingStars } from './components/RatingStars';
import { productReviewsQuery } from './product-reviews.api';
import { useCustomerChat } from './hooks/useCustomerChat';
import './styles/catalog.css';

const rating = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

async function findItem(
  productId: string,
  kioskId: string,
  zone?: string,
): Promise<CatalogItem | null> {
  let walkInFallback: CatalogItem | null = null;
  for (let page = 1; page <= 100000; page++) {
    const response = await request<CatalogResponse>(`/shop/catalog?page=${page}&search=`);
    const matches = response.items.filter(
      (entry) =>
        entry.productId === productId && entry.kioskId === kioskId && !isPreorderSoldOut(entry),
    );
    if (zone !== undefined) {
      const item = matches.find(
        (entry) => entry.zone === zone || (zone === 'PREORDER' && entry.zone == null),
      );
      if (item) return item;
    } else {
      const webItem = matches.find((entry) => entry.zone == null || entry.zone === 'PREORDER');
      if (webItem) return webItem;
      walkInFallback ??= matches[0] ?? null;
    }
    if (!response.hasMore) return walkInFallback;
  }
  throw new Error('Không thể tải thêm sản phẩm. Vui lòng thử lại.');
}

export default function FlowerDetail({
  productId,
  kioskId,
  zone,
}: {
  productId: string;
  kioskId: string;
  zone?: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const backHref = catalogReturnPath(
    params.get('from') ?? (params.get('demo') === '1' ? '/dat-hoa?demo=1' : null),
  );
  const session = useQuery(sessionQuery);
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [resumeOrder, setResumeOrder] = useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('order') === '1',
  );

  const [demo] = useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('demo') === '1',
  );
  const query = useQuery<CatalogItem | null>({
    queryKey: ['web-catalog-detail', productId, kioskId, zone, demo],
    queryFn: async () =>
      demo
        ? (MOCK_CATALOG_ITEMS.filter(
            (item) => item.productId === productId && item.kioskId === kioskId,
          ).map((item) => ({ ...item, isDemoSample: true }))[0] ?? null)
        : findItem(productId, kioskId, zone),
  });
  const item = query.data;
  const shopHref = item && !item.isDemoSample ? shopCatalogPath(item.sellerId) : null;
  const shopName = item?.shopName || 'Cửa hàng hoa';
  const showReviews = Boolean(item && isPreorder(item) && !item.isDemoSample);
  const reviews = useQuery({ ...productReviewsQuery(productId), enabled: showReviews });
  const tags = [
    ...new Set(
      [...(item?.tags ?? []), item?.occasion ?? '']
        .map((tag) => flowerTagLabel(tag.trim()))
        .filter(Boolean),
    ),
  ];
  const resumedItem =
    resumeOrder && item && session.data?.role === 'CUSTOMER' && canOrderOnWeb(item) ? item : null;
  useEffect(() => {
    if (!resumedItem) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('order') !== '1') return;
    url.searchParams.delete('order');
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
  }, [resumedItem]);

  const selectItem = (next: CatalogItem | null) => {
    setResumeOrder(false);
    setSelected(next);
  };
  const {
    handleOpenChat: openChat,
    openingChatId,
    chatNotice,
    setChatNotice,
  } = useCustomerChat(selectItem);
  const shopIdentity = (
    <>
      <Store size={16} aria-hidden="true" />
      <strong>{shopName}</strong>
    </>
  );

  return (
    <main id="main" className="flower-shop-page flower-detail-page">
      <nav className="flower-detail-breadcrumb" aria-label="Đường dẫn trang">
        <Link className="flower-detail-back" href={backHref}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>
            {shopCatalogSellerId(backHref.split('?')[0])
              ? 'Quay lại cửa hàng'
              : 'Quay lại danh mục'}
          </span>
        </Link>
        {item && (
          <>
            <span className="breadcrumb-separator" aria-hidden="true">
              /
            </span>
            <span className="breadcrumb-current" aria-current="page">
              {item.name}
            </span>
          </>
        )}
      </nav>

      {query.isPending && <FlowerDetailSkeleton />}
      {query.isError && (
        <div className="flower-detail-feedback flower-detail-error" role="alert">
          <p>Không thể tải thông tin mẫu hoa.</p>
          <Button onClick={() => void query.refetch()}>Thử lại</Button>
        </div>
      )}
      {!query.isPending && !query.isError && !item && (
        <div className="flower-detail-feedback" role="status">
          <p>Tủ này tạm ngừng nhận đặt trước cho mẫu hoa này.</p>
        </div>
      )}

      {item && (
        <article className="flower-detail">
          <div className="flower-detail-layout">
            <ProductGallery
              key={item.productId + ':' + item.photo}
              photo={item.photo}
              name={item.name}
            />

            <div className="flower-detail-content">
              {(!isPreorder(item) || isPreorderSoldOut(item) || item.preorderFull) && (
                <div className="flower-detail-header-meta">
                  <span className="flower-detail-badge">{purchaseLabel(item)}</span>
                </div>
              )}

              <h1 className="flower-detail-title">{item.name}</h1>

              {showReviews && (
                <a className="flower-detail-rating" href="#flower-reviews-title">
                  {reviews.data?.productAverage != null ? (
                    <>
                      <RatingStars value={reviews.data.productAverage} />
                      <span>· {reviews.data.productCount} đánh giá</span>
                    </>
                  ) : reviews.isPending ? (
                    'Đang tải đánh giá…'
                  ) : reviews.isError ? (
                    'Xem đánh giá'
                  ) : (
                    'Chưa có đánh giá'
                  )}
                </a>
              )}

              <div className="flower-detail-shop">
                {shopHref ? (
                  <Link
                    className="flower-detail-shop-link"
                    href={shopHref}
                    aria-label={`Xem cửa hàng ${shopName}`}
                  >
                    {shopIdentity}
                  </Link>
                ) : (
                  shopIdentity
                )}
                {showReviews && reviews.data?.shopAverage != null && (
                  <span
                    className="flower-detail-shop-rating"
                    role="group"
                    aria-label={`Điểm shop: ${rating.format(reviews.data.shopAverage)} trên 5 sao, ${reviews.data.shopCount} lượt`}
                  >
                    <Star size={14} aria-hidden="true" />
                    <strong>{rating.format(reviews.data.shopAverage)}/5</strong>
                    <span>({reviews.data.shopCount} đánh giá)</span>
                  </span>
                )}
              </div>

              {tags.length > 0 && (
                <ul className="flower-detail-tags" aria-label="Đặc điểm mẫu hoa">
                  {tags.map((tag) => (
                    <li key={tag}>{tag}</li>
                  ))}
                </ul>
              )}

              <div className="flower-detail-pricing">
                <span className="flower-detail-price">{formatPrice(item.price)} đ</span>
                <span className="flower-detail-price-sub">
                  {isWalkIn(item) ? 'Giá niêm yết tại tủ' : isPreorder(item) ? 'Giá mẫu' : ''}
                </span>
              </div>

              {isPreorder(item) && (
                <p className="flower-detail-note">
                  {item.preorderFull
                    ? 'Các tủ của shop đang hết chỗ nhận hoa. Vui lòng quay lại sau.'
                    : isPreorderSoldOut(item)
                      ? 'Mẫu này tạm hết tại shop. Bạn có thể nhắn shop để hỏi khi nào có lại.'
                      : 'Shop sẽ báo giá theo yêu cầu và xác nhận lịch nhận trước khi bạn thanh toán.'}
                </p>
              )}

              <div className="flower-detail-actions">
                {canOrderOnWeb(item) ? (
                  <Button
                    className="flower-detail-cta-btn button-primary"
                    onClick={() => selectItem(item)}
                  >
                    Đặt trước
                  </Button>
                ) : isPreorderSoldOut(item) || item.preorderFull ? (
                  <Link
                    className="button button-primary flower-detail-cta-btn"
                    href={`${shopHref ?? '/dat-hoa'}?preorder=1`}
                    aria-label={shopHref ? 'Xem mẫu còn nhận đặt của shop' : 'Xem mẫu còn nhận đặt'}
                  >
                    Xem mẫu còn nhận đặt
                  </Link>
                ) : isWalkIn(item) ? (
                  <Link
                    className="button button-primary flower-detail-cta-btn"
                    href={`/tim-kiosk?kiosk=${encodeURIComponent(item.kioskId)}`}
                  >
                    Xem tủ để mua trực tiếp
                  </Link>
                ) : null}

                <Button
                  variant="outline"
                  className="flower-detail-chat-btn"
                  onClick={() => openChat(item)}
                  disabled={item.isDemoSample || openingChatId !== null}
                >
                  <MessageSquare size={16} aria-hidden="true" />
                  <span>{openingChatId ? 'Đang mở chat…' : 'Chat với shop'}</span>
                </Button>
              </div>

              {isWalkIn(item) && (
                <section className="flower-detail-location" aria-labelledby="flower-location-title">
                  <h2 id="flower-location-title">Nơi mua hoa</h2>
                  <div className="flower-detail-location-body">
                    <div className="flower-detail-info-row">
                      <div className="flower-detail-info-icon" aria-hidden="true">
                        <MapPin size={16} />
                      </div>
                      <div className="flower-detail-info-content">
                        <strong>{item.kioskName || 'Chưa có thông tin'}</strong>
                        <p>{item.address || 'Chưa có địa chỉ'}</p>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {canOrderOnWeb(item) && (
                <p className="flower-detail-help">
                  <Link href="/huong-dan-dat-hoa">Xem cách đặt và nhận hoa</Link>
                </p>
              )}

              {item.isDemoSample && (
                <p className="flower-detail-demo-note">Đây là mẫu minh họa, không tạo đơn thật.</p>
              )}
            </div>
          </div>
          {item.description?.trim() && (
            <section
              className="flower-detail-description"
              aria-labelledby="flower-description-title"
            >
              <h2 id="flower-description-title">Mô tả sản phẩm</h2>
              <p className="flower-detail-product-copy">{item.description.trim()}</p>
            </section>
          )}
        </article>
      )}

      {item && showReviews && (
        <ProductReviews
          key={item.productId + ':' + (session.data?.id ?? '')}
          productId={item.productId}
          customerId={session.data?.role === 'CUSTOMER' ? session.data.id : undefined}
        />
      )}

      <FlowerRequestPanel
        selected={selected ?? resumedItem}
        onClose={() => selectItem(null)}
        onOpenChat={openChat}
        openingChatId={openingChatId}
      />
      <ChatNoticeDialog
        notice={chatNotice}
        onClose={() => setChatNotice(null)}
        onLogin={(returnUrl) =>
          router.push(`/dang-nhap?returnUrl=${encodeURIComponent(returnUrl)}`)
        }
      />
    </main>
  );
}
