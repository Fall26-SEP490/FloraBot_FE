'use client';

import { useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Modal } from '@/shared/components/Modal';
import { useQuery } from '@tanstack/react-query';
import RentalBoard from '../RentalBoard';
import { rentalBoardQuery } from '../kiosk-rentals/rental-board.api';
import '../portal/styles/operations-registers.css';
import { Button, CircleAlert } from '@florabot/ui';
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

  const [requestsOpen, setRequestsOpen] = useState(
    () => searchParams.get('view') === 'requests' && !searchParams.get('application'),
  );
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

      {isManager && requestsOpen && (
        <Modal
          open
          title="Yêu cầu thuê kiosk"
          size="lg"
          className="inventory-management-dialog"
          onClose={() => setRequestsOpen(false)}
        >
          <RentalBoard actor={session.id} role={session.role} view="requests" />
        </Modal>
      )}
      <InstallationList
        requestAction={
          isManager && (
            <Button aria-haspopup="dialog" onClick={() => setRequestsOpen(true)}>
              Yêu cầu thuê{waiting != null ? ` (${waiting})` : ''}
            </Button>
          )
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

      {selectedAppId && (
        <Modal
          open
          placement={isManager ? 'right' : 'center'}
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
