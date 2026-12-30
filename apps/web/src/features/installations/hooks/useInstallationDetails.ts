import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { queryClient, request, type Session } from '@/shared/lib/api';
import { liveListOptions } from '@/shared/lib/live-list';
import type { AccountDirectoryItem } from '../../account-management/account-management.types';
import type {
  EligibleKioskResponse,
  IncidentPhoto,
  KioskApplicationDetailResponse,
  KioskApplicationPage,
  KioskApplicationResponse,
} from '../installations.types';

interface UseInstallationDetailsOptions {
  appId: string;
  session: Session;
  isManager: boolean;
  onInvalidateQueue: () => void;
}

export function useInstallationDetails({
  appId,
  session,
  isManager,
  onInvalidateQueue,
}: UseInstallationDetailsOptions) {
  const selectedAppQuery = useQuery({
    ...liveListOptions(),
    refetchOnMount: 'always',
    queryKey: ['operations-kiosk-application-detail', session.id, appId],
    queryFn: () =>
      request<KioskApplicationDetailResponse>(`/operations/kiosk-applications/${appId}`),
  });

  const detailData = selectedAppQuery.data;
  const appDetail: KioskApplicationResponse | null = detailData?.application ?? null;
  const detailStatus = appDetail?.status;
  useEffect(() => {
    if (!detailStatus) return;
    // Refetch the server's list so status filters and pagination stay consistent.
    void queryClient.invalidateQueries({
      queryKey: ['operations-kiosk-applications', session.id],
      predicate: (query) =>
        (query.state.data as KioskApplicationPage | undefined)?.items?.some(
          (item) => item.id === appId && item.status !== detailStatus,
        ) ?? false,
    });
  }, [appId, detailStatus, session.id]);
  const evidencePhotos: IncidentPhoto[] = detailData?.evidencePhotos ?? [];
  const needsSchedule = appDetail?.status === 'CONFIRMED' || appDetail?.status === 'SCHEDULED';

  const canAssignInstallation =
    appDetail?.status === 'CONFIRMED' && !appDetail.assignedTechnicianId;

  const techniciansQuery = useQuery({
    queryKey: ['account-directory', 'TECHNICIAN', session.id, '/operations/technicians', appId],
    queryFn: () =>
      request<AccountDirectoryItem[]>(`/operations/technicians?applicationId=${appId}`),
    enabled: isManager && canAssignInstallation,
  });

  const activeTechnicians = (techniciansQuery.data || []).filter((t) => t.status === 'ACTIVE');

  const eligibleKiosksQuery = useQuery({
    queryKey: ['eligible-kiosks', session.id, appDetail?.id],
    queryFn: () =>
      request<EligibleKioskResponse[]>(
        `/operations/eligible-kiosks?applicationId=${appDetail?.id}`,
      ),
    enabled: isManager && canAssignInstallation && !!appDetail?.id && !appDetail.assignedKioskId,
  });

  const eligibleKiosks = eligibleKiosksQuery.data || [];

  const invalidateSelf = (updatedApplication?: KioskApplicationResponse) => {
    const detailKey = ['operations-kiosk-application-detail', session.id, appId];
    if (updatedApplication?.id === appId) {
      queryClient.setQueryData<KioskApplicationDetailResponse>(detailKey, (previous) =>
        previous ? { ...previous, application: updatedApplication } : previous,
      );
    }
    onInvalidateQueue();
    void queryClient.invalidateQueries({ queryKey: detailKey });
    void queryClient.invalidateQueries({
      queryKey: ['eligible-kiosks', session.id, appDetail?.id],
    });
  };

  return {
    selectedAppQuery,
    appDetail,
    evidencePhotos,
    needsSchedule,
    canAssignInstallation,
    techniciansQuery,
    activeTechnicians,
    eligibleKiosksQuery,
    eligibleKiosks,
    invalidateSelf,
  };
}
