'use client';
import { WorkspaceSectionSkeleton } from '@/shared/components/PageSkeleton';

import React, { useEffect, useState } from 'react';
import { skipToken, useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useTranslation } from 'react-i18next';
import { Button } from '@florabot/ui';
import {
  isTransientSessionError,
  ApiError,
  logoutSession,
  sessionQuery,
  type Session,
} from '@/shared/lib/api';
import { accountPath } from '@/features/portal/config/roleRoutes';
import {
  sellerShopProfileQuery,
  shopAccountName,
} from '@/features/profile/seller-shop-profile.api';
import WorkspaceNavigation, { WorkspaceHeader } from '../components/WorkspaceNavigation';
import { findSellerNavHub } from '../components/SellerNavigation';
import { workspaceSections } from '@/features/portal/config/workspaceSections';
import { startPortalUpdates } from '@/shared/lib/realtime';
import '../workspace-styles.css';
import catalogStyles from '../../product-management/styles/seller-catalog.module.css';
import '../../dashboard/styles/dashboard-overview.css';
import '../styles/seller.css';
import '../../account-management/styles/platform-workspace.css';
import '../../account-management/styles/platform-refresh.css';
import '../styles/workspace-role-parity.css';
import '../styles/seller-usability.css';
import '../styles/shop-sidebar.css';
import '../styles/seller-flows.css';
import '../styles/seller-detail-flows.css';

const DashboardOverview = dynamic(() => import('../../dashboard/DashboardOverview'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const WebRequests = dynamic(() => import('../../orders/WebRequests'), {
  loading: () => <WorkspaceSectionSkeleton />,
});
const PreorderRetrievalQueue = dynamic(() => import('../../orders/PreorderRetrievalQueue'));

const SellerChatSection = dynamic(
  () => import('@/features/chat/SellerChatSection').then((mod) => mod.SellerChatSection),
  {
    loading: () => <WorkspaceSectionSkeleton />,
  },
);

const StaffChatSection = dynamic(
  () => import('@/features/chat/StaffChatSection').then((mod) => mod.StaffChatSection),
  {
    loading: () => <WorkspaceSectionSkeleton />,
  },
);

const Products = dynamic(() => import('../../product-management/ProductManagement'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const SellerKiosks = dynamic(() => import('../../kiosk-management/SellerKiosks'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const Subscriptions = dynamic(
  () => import('../../finance/components/subscriptions/Subscriptions'),
  {
    loading: () => <WorkspaceSectionSkeleton />,
  },
);

const SellerStock = dynamic(() => import('../../inventory/SellerStock'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const SellerAccessories = dynamic(() => import('../../inventory/SellerAccessories'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const SellerCommerce = dynamic(
  () => import('../../finance/components/payment-channels/SellerCommerce'),
);
const SellerSeasonal = dynamic(() => import('../../product-management/components/SellerSeasonal'));
const SellerTerminations = dynamic(() =>
  import('../../kiosk-management/KioskTerminations').then((mod) => mod.SellerTerminations),
);
const SellerRefunds = dynamic(() => import('../../finance/components/refunds/SellerRefunds'));
const QualityComplaintQueue = dynamic(() => import('../../complaints/QualityComplaintQueue'));

const StaffTasks = dynamic(() => import('../../task-management/TaskManagement'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const AccountManagement = dynamic(() => import('../../account-management/AccountManagement'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

import { LeaseNotices } from '../../kiosk-management/LeaseNotices';
function SubscriptionBanner({ session, section }: { session: Session; section?: string }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const { data: managedKiosks } = useQuery<unknown[]>({
    queryKey: ['seller-kiosks', session.sellerId],
    queryFn: skipToken,
  });
  const status = session.sellerStatus || 'UNKNOWN';
  const expiry = session.packageExpiresAt
    ? new Date(`${session.packageExpiresAt}T00:00:00+07:00`)
    : null;
  const days = expiry ? (expiry.getTime() - now) / 86400000 : Infinity;
  if (status === 'ACTIVE' && days > 7) return null;
  if (
    ['ACTIVE', 'PAST_DUE'].includes(status) &&
    (section === 'terminations' || (section === 'subscriptions' && !managedKiosks?.length))
  )
    return null;
  const key =
    status === 'ACTIVE'
      ? 'EXPIRING'
      : ['PENDING', 'APPROVED', 'PAST_DUE', 'SUSPENDED', 'CLOSED'].includes(status)
        ? status
        : 'UNKNOWN';
  const onSubscriptionsPage = section === 'subscriptions' || section === 'terminations';
  return (
    <aside
      className={`subscription-banner ${status === 'PAST_DUE' ? 'subscription-overdue' : ''}`}
      aria-label="Trạng thái gói"
      role="status"
    >
      <p>
        {t(`banner.${key}`, {
          date:
            expiry?.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) ||
            'chưa xác định',
        })}
      </p>
      {!onSubscriptionsPage && ['APPROVED', 'PAST_DUE', 'ACTIVE'].includes(status) && (
        <Link href="/seller/subscriptions">Gia hạn ngay</Link>
      )}
    </aside>
  );
}

function PortalUpdates() {
  useEffect(startPortalUpdates, []);
  return null;
}

export default function SellerWorkspace({ section = 'overview' }: { section?: string }) {
  const { t } = useTranslation();
  const params = useSearchParams();
  const requestedView = params.get('view');
  const view = requestedView === 'contracts' ? 'history' : requestedView;
  const rentalView =
    !params.get('renewalId') && (view === 'history' || view === 'refunds') ? view : 'current';
  const activeTab =
    section === 'subscriptions' && rentalView !== 'current'
      ? `subscriptions?view=${rentalView}`
      : section === 'terminations'
        ? 'subscriptions'
        : section;
  const session = useQuery(sessionQuery);
  const shop = useQuery(sellerShopProfileQuery(session.data));
  const logout = useMutation({
    mutationFn: logoutSession,
    onSuccess: async () => {
      window.location.replace('/dang-nhap');
    },
  });
  if (session.isPending)
    return (
      <main id="main">
        <p role="status">{t('loading')}</p>
      </main>
    );
  if (!session.data || (session.isError && !isTransientSessionError(session.error)))
    return (
      <main id="main">
        <h1>Không tải được phiên làm việc</h1>
        <p role="alert">
          {session.error instanceof ApiError
            ? session.error.message
            : 'Kiểm tra kết nối rồi thử lại.'}
        </p>
        <Button onClick={() => void session.refetch()}>{t('retry')}</Button>{' '}
        <Link href="/dang-nhap">Về đăng nhập</Link>
      </main>
    );
  if (session.data.role !== 'SELLER')
    return (
      <main id="main">
        <h1>Bạn không có quyền vào khu vực này</h1>
        <Link href={accountPath(session.data.role)}>Về khu vực của bạn</Link>
      </main>
    );
  const currentSection = workspaceSections['SELLER'].find(([key]) => key === section);
  const activeHub = findSellerNavHub(section);
  return (
    <>
      <WorkspaceHeader
        workspaceRole="SELLER"
        name={shopAccountName(session.data, shop.data)}
        busy={logout.isPending}
        onLogout={() => logout.mutate()}
      />
      <div className="dashboard-shell seller-workspace">
        <WorkspaceNavigation key={section} workspaceRole="SELLER" section={section} />
        <main id="main" className="workspace dashboard-content seller-content">
          <PortalUpdates />
          {section !== 'stock' &&
            section !== 'overview' &&
            section !== 'orders' &&
            section !== 'products' &&
            section !== 'accessories' &&
            section !== 'complaints' &&
            section !== 'kiosks' &&
            section !== 'tasks' &&
            section !== 'staff' &&
            ![
              'commerce',
              'refunds',
              'seasonal',
              'subscriptions',
              'terminations',
              'chats',
              'staff-chats',
            ].includes(section) && (
              <nav className="seller-breadcrumb" aria-label="Vị trí hiện tại">
                <Link href="/seller">Tổng quan cửa hàng</Link>
              </nav>
            )}
          <div className="dashboard-page-heading">
            <div>
              <h1>{section === 'overview' ? 'Tổng quan cửa hàng' : currentSection?.[1]}</h1>
              {section !== 'overview' &&
                section !== 'stock' &&
                section !== 'orders' &&
                section !== 'products' &&
                section !== 'accessories' &&
                section !== 'complaints' &&
                section !== 'kiosks' &&
                section !== 'tasks' &&
                section !== 'staff' &&
                ![
                  'commerce',
                  'refunds',
                  'seasonal',
                  'subscriptions',
                  'terminations',
                  'chats',
                  'staff-chats',
                ].includes(section) &&
                currentSection?.[2] && <p>{currentSection[2]}</p>}
            </div>
          </div>
          {activeHub?.tabs && (
            <nav
              className={`seller-stage-tabs ${['products', 'accessories', 'tasks', 'staff', 'commerce', 'refunds', 'seasonal', 'subscriptions', 'terminations', 'chats', 'staff-chats'].includes(section) ? catalogStyles.tabs : ''}`}
              aria-label={`Phân mục ${activeHub.label}`}
            >
              {activeHub.tabs.map(([tabKey, tabLabel]) => (
                <Link
                  key={tabKey}
                  href={`/seller/${tabKey}`}
                  aria-current={activeTab === tabKey ? 'page' : undefined}
                >
                  {tabLabel}
                </Link>
              ))}
            </nav>
          )}
          <SubscriptionBanner session={session.data} section={section} />
          {['overview', 'terminations', 'subscriptions'].includes(section ?? '') && (
            <LeaseNotices scope={session.data.sellerId ?? session.data.id} />
          )}
          {section === 'overview' && <DashboardOverview session={session.data} />}
          {section === 'complaints' && session.data.sellerId && (
            <QualityComplaintQueue sellerId={session.data.sellerId} />
          )}
          {section === 'orders' && session.data.sellerId && (
            <>
              <PreorderRetrievalQueue sellerId={session.data.sellerId} />
              <WebRequests mode="seller" sellerId={session.data.sellerId} />
            </>
          )}
          {section === 'chats' && <SellerChatSection session={session.data} />}
          {section === 'staff-chats' && (
            <StaffChatSection
              key={`${session.data.id}:${session.data.sellerId}`}
              session={session.data}
            />
          )}
          {section === 'products' && <Products session={session.data} />}
          {section === 'kiosks' && <SellerKiosks session={session.data} />}
          {section === 'subscriptions' && (
            <Subscriptions
              key={params.get('renewalId') ?? rentalView}
              session={session.data}
              view={rentalView}
            />
          )}
          {section === 'stock' && <SellerStock session={session.data} />}
          {section === 'accessories' && <SellerAccessories session={session.data} />}
          {section === 'commerce' && <SellerCommerce session={session.data} />}
          {section === 'seasonal' && <SellerSeasonal session={session.data} />}
          {section === 'terminations' && <SellerTerminations session={session.data} />}
          {section === 'refunds' && <SellerRefunds session={session.data} />}
          {section === 'tasks' && session.data.sellerId && (
            <StaffTasks
              actorRole="SELLER"
              mode="manager"
              actorId={session.data.id}
              sellerId={session.data.sellerId}
              apiBase={`/sellers/${session.data.sellerId}/staff-tasks`}
              directoryEndpoint={`/sellers/${session.data.sellerId}/staff`}
              deliveryScopesEndpoint={`/sellers/${session.data.sellerId}/staff-delivery-scopes`}
              allowedKinds={['DELIVERY']}
              canAssign={false}
              canReassign
            />
          )}
          {section === 'staff' && (
            <AccountManagement
              actorRole="SELLER"
              targetRole="SELLER_STAFF"
              title="Quản lý Nhân viên shop"
              eyebrow="Vận hành shop"
              description="Tạo tài khoản và quản lý trạng thái hoạt động của nhân viên shop."
              createLabel="Thêm nhân viên shop"
              itemName="nhân viên shop"
              apiBase={`/sellers/${session.data.sellerId}/staff`}
              listEndpoint={`/sellers/${session.data.sellerId}/staff/accounts`}
              sellerId={session.data.sellerId}
            />
          )}
          {logout.isError && (
            <p role="alert" className="error">
              Chưa đăng xuất được. Bạn thử lại nhé.
            </p>
          )}
        </main>
      </div>
    </>
  );
}
