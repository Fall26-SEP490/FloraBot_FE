import { useQuery } from '@tanstack/react-query';
import { queryClient, request, type Session } from '@/shared/lib/api';
import type { AccountDirectoryItem } from '../../account-management/account-management.types';
import type {
  EligibleKioskResponse,
  IncidentPhoto,
  KioskApplicationDetailResponse,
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
    queryKey: ['operations-kiosk-application-detail', session.id, appId],
    queryFn: () =>
      request<KioskApplicationDetailResponse>(`/operations/kiosk-applications/${appId}`),
  });

  const detailData = selectedAppQuery.data;
  const appDetail: KioskApplicationResponse | null = detailData?.application ?? null;
  const evidencePhotos: IncidentPhoto[] = detailData?.evidencePhotos ?? [];
  const needsSchedule = appDetail?.status === 'CONFIRMED' || appDetail?.status === 'SCHEDULED';

  const canAssignInstallation =
    appDetail?.status === 'CONFIRMED' && !appDetail.assignedTechnicianId;

  const techniciansQuery = useQuery({
    queryKey: ['account-directory', 'TECHNICIAN', 'platform', '/operations/technicians'],
    queryFn: () => request<AccountDirectoryItem[]>('/operations/technicians'),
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
