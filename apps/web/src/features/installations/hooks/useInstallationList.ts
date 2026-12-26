import { liveListOptions } from '@/shared/lib/live-list';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { validApplicationStatus } from '../operations-presentation';
import { useQuery } from '@tanstack/react-query';
import { queryClient, request, type Session } from '@/shared/lib/api';
import type { KioskApplicationPage } from '../installations.types';

export function useInstallationList(session: Session, autoRefresh = true) {
  const params = useSearchParams();
  const includeRentalRequests = session.role === 'OPERATIONS_MANAGER';
  const [statusFilter, setStatusFilter] = useState(() => {
    const status = params.get('status');
    if (
      includeRentalRequests &&
      (status === 'WAITING' || (!status && params.get('view') === 'requests'))
    )
      return 'WAITING';
    return validApplicationStatus(status);
  });
  const [page, setPage] = useState(1);

  const queryParams = new URLSearchParams({ page: String(page), limit: '10' });
  if (statusFilter !== 'ALL') queryParams.set('status', statusFilter);
  if (includeRentalRequests) queryParams.set('includeRentalRequests', 'true');

  const applicationsQuery = useQuery({
    ...liveListOptions(autoRefresh),
    queryKey: ['operations-kiosk-applications', session.id, statusFilter, page],
    queryFn: () => request<KioskApplicationPage>(`/operations/kiosk-applications?${queryParams}`),
  });

  const invalidateQueue = () => {
    void queryClient.invalidateQueries({
      ...liveListOptions(autoRefresh),
      queryKey: ['operations-kiosk-applications', session.id],
    });
  };

  const handleStatusFilterChange = (status: string) => {
    setStatusFilter(status);
    setPage(1);
  };

  return {
    statusFilter,
    setStatusFilter: handleStatusFilterChange,
    page,
    setPage,
    applicationsQuery,
    invalidateQueue,
  };
}
