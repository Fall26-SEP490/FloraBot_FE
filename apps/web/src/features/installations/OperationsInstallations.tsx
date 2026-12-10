'use client';

import { useCallback, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Esp32ConfigurationPanel } from '../kiosk-management/Esp32ConfigurationPanel';
import { Modal } from '@/shared/components/Modal';
import { Button, Check, CircleAlert } from '@florabot/ui';
import { queryClient, type Session } from '@/shared/lib/api';
import type {
  EnrollKioskResponse,
  KioskApplicationResponse,
  ProvisionedKeyInfo,
} from './installations.types';
import { useInstallationList } from './hooks/useInstallationList';
import { InstallationList } from './components/InstallationList';
import { InstallationDetails } from './components/InstallationDetails';
import { EnrollKioskModal } from './components/EnrollKioskModal';
import { ProvisionedKeyModal } from './components/ProvisionedKeyModal';
import { AvailableKiosksModal } from './components/AvailableKiosksModal';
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
  const selectedAppId =
    selectedAppDraft === undefined ? searchParams.get('application') : selectedAppDraft;

  // Enroll & Inventory modal state
  const [enrollModalOpen, setEnrollModalOpen] = useState(
    isManager && searchParams.get('create') === '1',
  );
  const [inventoryModalOpen, setInventoryModalOpen] = useState(
    searchParams.get('inventory') === '1',
  );
  const [enrollApplication, setEnrollApplication] = useState<KioskApplicationResponse | null>(null);
  const [enrollSuccess, setEnrollSuccess] = useState<string | null>(null);
  const [enrolledKioskId, setEnrolledKioskId] = useState<string | null>(null);

  // Once-only Provisioned Key Modal State (Memory only, never persisted)
  const [provisionedKeyInfo, setProvisionedKeyInfo] = useState<ProvisionedKeyInfo | null>(null);

  const closeEnroll = useCallback(() => setEnrollModalOpen(false), []);
  const closeKey = useCallback(() => setProvisionedKeyInfo(null), []);

  const { statusFilter, setStatusFilter, page, setPage, applicationsQuery, invalidateQueue } =
    useInstallationList(session, !selectedAppId && !enrollModalOpen && !inventoryModalOpen);

  const handleRefresh = () => {
    void applicationsQuery.refetch();
    if (selectedAppId) {
      void queryClient.invalidateQueries({
        queryKey: ['operations-kiosk-application-detail', session.id, selectedAppId],
      });
    }
  };

  const handleOpenEnroll = (application: KioskApplicationResponse) => {
    setEnrollApplication(application);
    setEnrollSuccess(null);
    setEnrolledKioskId(null);
    setEnrollModalOpen(true);
  };

  const handleEnrollSuccess = (created: EnrollKioskResponse) => {
    setEnrollModalOpen(false);
    setEnrolledKioskId(created.id);
    setEnrollSuccess(
      `Đã ghi nhận thiết bị Kiosk mới: ${created.code} (${created.name}) - Ban đầu: OFFLINE.`,
    );

    if (created.apiKey) {
      setProvisionedKeyInfo({
        kioskId: created.id,
        code: created.code,
        apiKey: created.apiKey,
      });
    }
  };

  const openInventoryCreate = () => {
    setInventoryModalOpen(false);
    setEnrollApplication(null);
    setEnrollSuccess(null);
    setEnrolledKioskId(null);
    setEnrollModalOpen(true);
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
      {isManager && (
        <div className="installation-schedule-header">
          <div>
            <h2>Kho kiosk cho thuê</h2>
            <p>Tạo tủ, định giá năm và chuẩn bị ESP32 trước khi bàn giao.</p>
          </div>
          <div className="kiosk-modal-actions">
            <Button variant="outline" onClick={() => setInventoryModalOpen(true)}>
              Quản lý kho
            </Button>
            <Button onClick={openInventoryCreate}>Tạo kiosk mới</Button>
          </div>
        </div>
      )}
      {!isManager && (
        <div role="status" className="installation-readonly-notice">
          <CircleAlert size={18} aria-hidden="true" />
          <p>Chỉ xem · Manager phụ trách xử lý và bàn giao.</p>
        </div>
      )}

      {enrollSuccess && (
        <div role="status" className="status-notice notice-success">
          <Check size={18} aria-hidden="true" />
          <span>{enrollSuccess}</span>
        </div>
      )}

      {isManager && enrolledKioskId && (
        <Esp32ConfigurationPanel
          key={enrolledKioskId}
          actorId={session.id}
          scope="manager"
          resourceId={enrolledKioskId}
          initiallyOpen
        />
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
        onSelectApp={handleSelectApp}
        onRefresh={handleRefresh}
        onOpenInventory={() => setInventoryModalOpen(true)}
      />

      {selectedAppId &&
        (isManager ? (
          <InstallationDetails
            key={`${session.id}-${selectedAppId}`}
            appId={selectedAppId}
            session={session}
            isManager={isManager}
            onClose={handleCloseDetail}
            onOpenEnroll={handleOpenEnroll}
            onShowProvisionedKey={setProvisionedKeyInfo}
            onInvalidateQueue={invalidateQueue}
          />
        ) : (
          <Modal
            open
            onClose={handleCloseDetail}
            title="Hồ sơ thuê kiosk"
            size="lg"
            className="installation-record-dialog"
          >
            <InstallationDetails
              key={`${session.id}-${selectedAppId}`}
              appId={selectedAppId}
              session={session}
              isManager={false}
              inDialog
              onClose={handleCloseDetail}
              onOpenEnroll={handleOpenEnroll}
              onShowProvisionedKey={setProvisionedKeyInfo}
              onInvalidateQueue={invalidateQueue}
            />
          </Modal>
        ))}

      <EnrollKioskModal
        open={enrollModalOpen}
        onClose={closeEnroll}
        session={session}
        application={enrollApplication}
        onSuccess={handleEnrollSuccess}
      />

      <AvailableKiosksModal
        open={inventoryModalOpen}
        onClose={() => setInventoryModalOpen(false)}
        onCreate={openInventoryCreate}
        session={session}
      />

      {provisionedKeyInfo && <ProvisionedKeyModal info={provisionedKeyInfo} onClose={closeKey} />}
    </div>
  );
}
