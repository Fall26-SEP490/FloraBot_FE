'use client';

import { useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Modal } from '@/shared/components/Modal';
import RentalBoard from '../RentalBoard';
import '../portal/styles/operations-registers.css';
import { CircleAlert } from '@florabot/ui';
import { queryClient, type Session } from '@/shared/lib/api';
import type { ProvisionedKeyInfo, RentalRequestListItem } from './installations.types';
import { KIOSK_STATUS_LABELS } from './installations.constants';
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

  const lastDetailTrigger = useRef<HTMLButtonElement | null>(null);
  const [selectedAppDraft, setSelectedAppId] = useState<string | null>();
  const [selectedRequest, setSelectedRequest] = useState<RentalRequestListItem | null>(null);
  const selectedAppId =
    selectedAppDraft === undefined ? searchParams.get('application') : selectedAppDraft;

  // Once-only Provisioned Key Modal State (Memory only, never persisted)
  const [provisionedKeyInfo, setProvisionedKeyInfo] = useState<ProvisionedKeyInfo | null>(null);

  const { statusFilter, setStatusFilter, page, setPage, applicationsQuery, invalidateQueue } =
    useInstallationList(session);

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

      <InstallationList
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
        selectedRequestId={selectedRequest?.id}
        onSelectApp={handleSelectApp}
        onSelectRequest={(item, trigger) => {
          lastDetailTrigger.current = trigger;
          setSelectedRequest(item);
        }}
        onRefresh={handleRefresh}
      />

      {selectedRequest && (
        <Modal
          open
          placement="right"
          title="Yêu cầu thuê kiosk"
          size="lg"
          className="installation-record-dialog"
          onClose={() => {
            setSelectedRequest(null);
            lastDetailTrigger.current?.focus();
          }}
        >
          {selectedRequest.status === 'WAITING' ? (
            <RentalBoard
              key={selectedRequest.id}
              actor={session.id}
              role={session.role}
              view="request"
              requestId={selectedRequest.id}
            />
          ) : (
            <dl className="installation-request-summary">
              <div>
                <dt>Shop</dt>
                <dd>{selectedRequest.shopName || 'Chưa có tên shop'}</dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>{KIOSK_STATUS_LABELS[selectedRequest.status]}</dd>
              </div>
              <div>
                <dt>Loại tủ</dt>
                <dd>{selectedRequest.typeName}</dd>
              </div>
              <div>
                <dt>Liên hệ</dt>
                <dd>{selectedRequest.phone}</dd>
              </div>
              <div>
                <dt>Địa chỉ đăng ký</dt>
                <dd>{selectedRequest.address}</dd>
              </div>
              {selectedRequest.reason && (
                <div className="installation-request-reason">
                  <dt>
                    {selectedRequest.status === 'REJECTED'
                      ? 'Lý do từ chối'
                      : selectedRequest.status === 'CANCELLED'
                        ? 'Lý do hủy'
                        : 'Lý do'}
                  </dt>
                  <dd>{selectedRequest.reason}</dd>
                </div>
              )}
            </dl>
          )}
        </Modal>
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
