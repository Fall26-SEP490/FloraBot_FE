'use client';
import RentalBoard from '@/features/RentalBoard';
import { WorkspaceSectionSkeleton } from '@/shared/components/PageSkeleton';

import React, { useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Button } from '@florabot/ui';
import { isTransientSessionError, ApiError, logoutSession, sessionQuery } from '@/shared/lib/api';
import { accountPath } from '@/features/portal/config/roleRoutes';
import WorkspaceNavigation, { WorkspaceHeader } from '../components/WorkspaceNavigation';
import { workspaceSections } from '@/features/portal/config/workspaceSections';
import { startPortalUpdates } from '@/shared/lib/realtime';
import '../workspace-styles.css';
import '../../dashboard/styles/dashboard-overview.css';
import '../../account-management/styles/platform-workspace.css';
import '../../account-management/styles/platform-refresh.css';
import '../styles/admin-workspace.css';
import '../styles/admin-surfaces.css';
import '../styles/admin-usability-refresh.css';
import '../styles/admin-console.css';
import '../styles/admin-details.css';

const DashboardOverview = dynamic(() => import('../../dashboard/DashboardOverview'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const WebRequests = dynamic(() => import('../../orders/WebRequests'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const AccountManagement = dynamic(() => import('../../account-management/AccountManagement'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const AdminAccounts = dynamic(() => import('../../account-management/components/AdminAccounts'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const AdminApprovalCenter = dynamic(
  () => import('../../dashboard/components/AdminApprovalCenter'),
  {
    loading: () => <WorkspaceSectionSkeleton />,
  },
);

const OperationsInstallations = dynamic(
  () => import('../../installations/OperationsInstallations'),
  {
    loading: () => <WorkspaceSectionSkeleton />,
  },
);

const AdminSellers = dynamic(() => import('../../account-management/components/AdminSellers'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const StaffTasks = dynamic(() => import('../../task-management/TaskManagement'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const AdminSlots = dynamic(() => import('../../kiosk-management/AdminSlots'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const AdminIncidents = dynamic(() => import('../../incidents/AdminIncidents'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const AdminComplaints = dynamic(() => import('../../complaints/AdminComplaints'), {
  loading: () => <WorkspaceSectionSkeleton />,
});

const AdminReconciliation = dynamic(
  () => import('../../finance/components/reconciliation/AdminReconciliation'),
  {
    loading: () => <WorkspaceSectionSkeleton />,
  },
);

const AdminReports = dynamic(() => import('../../dashboard/components/AdminReports'), {
  loading: () => <WorkspaceSectionSkeleton />,
});
const AdminPaymentChannels = dynamic(
  () => import('../../finance/components/payment-channels/AdminPaymentChannels'),
);

function PortalUpdates() {
  useEffect(startPortalUpdates, []);
  return null;
}

export default function AdminWorkspace({ section = 'overview' }: { section?: string }) {
  const { t } = useTranslation();
  const [stockTab, setStockTab] = React.useState<'list' | 'stock' | 'unassigned' | 'transfer'>(
    'list',
  );
  const session = useQuery(sessionQuery);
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
  if (session.data.role !== 'ADMIN')
    return (
      <main id="main">
        <h1>Bạn không có quyền vào khu vực này</h1>
        <Link href={accountPath(session.data.role)}>Về khu vực của bạn</Link>
      </main>
    );
  return (
    <>
      <WorkspaceHeader
        workspaceRole="ADMIN"
        name={session.data.name}
        busy={logout.isPending}
        onLogout={() => logout.mutate()}
      />
      <div className="dashboard-shell">
        <WorkspaceNavigation key={section} workspaceRole="ADMIN" section={section} />
        <main id="main" className="workspace dashboard-content admin-content">
          <PortalUpdates />

          <div className="dashboard-page-heading">
            <div>
              <h1>
                {section === 'overview'
                  ? 'Tổng quan quản trị'
                  : workspaceSections['ADMIN'].find(([key]) => key === section)?.[1]}
              </h1>
            </div>
            {section === 'overview' && (
              <Link className="button button-primary" href="/admin/approvals">
                Mở trung tâm duyệt
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            )}
          </div>
          {section === 'overview' && <DashboardOverview session={session.data} />}
          {section === 'approvals' && <AdminApprovalCenter actorId={session.data.id} />}
          {section === 'orders' && <WebRequests mode="admin" />}
          {section === 'managers' && (
            <AccountManagement
              actorRole="ADMIN"
              targetRole="OPERATIONS_MANAGER"
              title="Đội ngũ quản lý vận hành"
              eyebrow="Quản trị hệ thống"
              description="Tạo tài khoản và quản lý trạng thái hoạt động của Quản lý vận hành."
              createLabel="Thêm Quản lý vận hành"
              itemName="Quản lý vận hành"
              apiBase="/admin/managers"
            />
          )}
          {section === 'areas' && (
            <RentalBoard view="areas" actor={session.data.id} role={session.data.role} />
          )}
          {section === 'rental-types' && (
            <div className="admin-rental-stock">
              <RentalBoard view="types" actor={session.data.id} role={session.data.role} />
            </div>
          )}
          {section === 'accounts' && <AdminAccounts key={session.data.id} session={session.data} />}
          {section === 'installations' && (
            <>
              <RentalBoard view="routing" actor={session.data.id} role={session.data.role} />
              <OperationsInstallations session={session.data} />
            </>
          )}
          {section === 'shops' && <AdminSellers actorId={session.data.id} />}
          {section === 'tasks' && (
            <StaffTasks
              actorRole="ADMIN"
              mode="oversight"
              actorId={session.data.id}
              apiBase="/admin/staff-tasks"
              readOnly
              canAssign={false}
              canReassign={false}
            />
          )}
          {section === 'slots' && (
            <>
              <div className="region-tabs" role="group" aria-label="Kho kiosk">
                {(
                  [
                    ['list', 'Danh sách tủ'],
                    ['stock', 'Nhập kho'],
                    ['unassigned', 'Tủ chưa phân vùng'],
                    ['transfer', 'Điều chuyển kho'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={stockTab === key}
                    onClick={() => setStockTab(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {stockTab === 'list' ? (
                <AdminSlots actorId={session.data.id} />
              ) : (
                <div className="admin-rental-stock">
                  <RentalBoard
                    key={stockTab}
                    view={stockTab}
                    actor={session.data.id}
                    role={session.data.role}
                  />
                </div>
              )}
            </>
          )}
          {section === 'incidents' && <AdminIncidents />}
          {section === 'complaints' && <AdminComplaints />}
          {section === 'payment-channels' && <AdminPaymentChannels />}
          {['refunds', 'kiosk-refunds'].includes(section) && (
            <p>Khoản hoàn được xử lý tại khu vực Quản lý vận hành.</p>
          )}
          {section === 'reconciliation' && <AdminReconciliation />}
          {section === 'reports' && <AdminReports session={session.data} />}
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
