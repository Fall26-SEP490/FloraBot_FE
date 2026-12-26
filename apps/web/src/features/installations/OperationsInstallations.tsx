'use client';

import { useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Modal } from '@/shared/components/Modal';
import { useQuery } from '@tanstack/react-query';
import RentalBoard from '../RentalBoard';
import { rentalBoardQuery } from '../kiosk-rentals/rental-board.api';
import '../portal/styles/operations-registers.css';
import { Button, CircleAlert, ClipboardList } from '@florabot/ui';
import { queryClient, type Session } from '@/shared/lib/api';
import type { ProvisionedKeyInfo } from './installations.types';
import { useInstallationList } from './hooks/useInstallationList';
import { InstallationList } from './components/InstallationList';
import { InstallationDetails } from './components/InstallationDetails';
import { ProvisionedKeyModal } from './components/ProvisionedKeyModal';
import '../../shared/styles/kiosk-shared.css';
import './styles/installation-ui.css';
import './styles/operations-installations.css';

interface OperationsInstallationsProps {
  session: Session;
}

export default function OperationsInstallations({ session }: OperationsInstallationsProps) {
  const searchParams = useSearchParams();
  const isManager = session.role === 'OPERATIONS_MANAGER';

  const requestsOpen =
    isManager && searchParams.get('view') === 'requests' && !searchParams.get('application');

  const changeView = (showRequests: boolean) => {
    const url = new URL(window.location.href);
    url.searchParams.delete('application');
    if (showRequests) url.searchParams.set('view', 'requests');
    else url.searchParams.delete('view');
    setSelectedAppId(null);
    window.history.pushState(null, '', url);
  };
  const board = useQuery({ ...rentalBoardQuery(session.id), enabled: isManager });
  const waiting = board.data?.requests?.filter((request) => request.state === 'WAITING').length;

  const lastDetailTrigger = useRef<HTMLButtonElement | null>(null);
  const [selectedAppDraft, setSelectedAppId] = useState<string | null>();
  const selectedAppId =
    selectedAppDraft === undefined ? searchParams.get('application') : selectedAppDraft;

  // Once-only Provisioned Key Modal State (Memory only, never persisted)
  const [provisionedKeyInfo, setProvisionedKeyInfo] = useState<ProvisionedKeyInfo | null>(null);

  const { statusFilter, setStatusFilter, page, setPage, applicationsQuery, invalidateQueue } =
    useInstallationList(session, !selectedAppId);

  const handleRefresh = () => {
    void applicationsQuery.refetch();
    if (selectedAppId) {
      void queryClient.invalidateQueries({
        queryKey: ['operations-kiosk-application-detail', session.id, selectedAppId],
      });
    }
  };

  const handleSelectApp = (id: string | null, triggerButton: HTMLButtonElement) => {
    lastDetailTrigger.current = triggerButton;
    setSelectedAppId(id);
  };

  const handleCloseDetail = () => {
    setSelectedAppId(null);
    lastDetailTrigger.current?.focus();
  };

  return (
    <div className="operations-installations-view">
      {!isManager && (
        <div role="status" className="installation-readonly-notice">
          <CircleAlert size={18} aria-hidden="true" />
          <p>Chỉ xem · Manager phụ trách xử lý và bàn giao.</p>
        </div>
      )}

      {isManager && (
        <section
          className="installation-requests-summary"
          aria-labelledby="rental-requests-heading"
        >
          <ClipboardList size={22} aria-hidden="true" />
          <div>
            <h2 id="rental-requests-heading">Yêu cầu thuê mới</h2>
            <p aria-live="polite">
              {board.isError
                ? 'Chưa tải được số yêu cầu.'
                : waiting == null
                  ? 'Đang tải yêu cầu…'
                  : waiting === 0
                    ? 'Không có yêu cầu chờ duyệt.'
                    : waiting + ' yêu cầu đang chờ duyệt.'}
            </p>
          </div>
          {requestsOpen && (
            <Button type="button" variant="outline" onClick={() => changeView(false)}>
              Về danh sách hồ sơ
            </Button>
          )}
        </section>
      )}

      {requestsOpen ? (
        <RentalBoard actor={session.id} role={session.role} view="requests" />
      ) : (
        <InstallationList
          requestAction={
            isManager ? (
              <Button
                type="button"
                variant={waiting ? 'default' : 'outline'}
                onClick={() => changeView(true)}
              >
                Xem yêu cầu thuê
              </Button>
            ) : undefined
          }
          isManager={isManager}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          page={page}
          onPageChange={setPage}
          applicationsPage={applicationsQuery.data}
          isLoading={applicationsQuery.isLoading}
          isError={applicationsQuery.isError}
          isFetching={applicationsQuery.isFetching}
          selectedAppId={selectedAppId}
          onSelectApp={handleSelectApp}
          onRefresh={handleRefresh}
        />
      )}

      {selectedAppId && (
        <Modal
          open
          placement="right"
          onClose={handleCloseDetail}
          title="Hồ sơ thuê kiosk"
          size="lg"
          className="installation-record-dialog"
        >
          <InstallationDetails
            key={session.id + ':' + selectedAppId}
            appId={selectedAppId}
            session={session}
            isManager={isManager}
            inDialog
            onClose={handleCloseDetail}
            onShowProvisionedKey={setProvisionedKeyInfo}
            onInvalidateQueue={invalidateQueue}
          />
        </Modal>
      )}

      {provisionedKeyInfo && (
        <ProvisionedKeyModal
          info={provisionedKeyInfo}
          onClose={() => setProvisionedKeyInfo(null)}
        />
      )}
    </div>
  );
}
