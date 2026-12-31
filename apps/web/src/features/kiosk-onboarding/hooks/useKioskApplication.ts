import { useQuery } from '@tanstack/react-query';
import { ApiError, request, type Session } from '@/shared/lib/api';
import type { KioskApplicationResponse } from '../../installations/installations.types';

export function useKioskApplication(sessionData: Session | undefined, { poll = true } = {}) {
  // Current application query scoped by authenticated identity
  const applicationQuery = useQuery({
    queryKey: ['current-kiosk-application', sessionData?.id],
    queryFn: async () => {
      try {
        const result = await request<KioskApplicationResponse[] | KioskApplicationResponse | null>(
          '/member/kiosk-applications/current',
        );
        return Array.isArray(result) ? result : result ? [result] : [];
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return [];
        }
        throw err;
      }
    },
    enabled: !!sessionData,
    refetchInterval: poll
      ? (query) => (query.state.data?.[0]?.status === 'AWAITING_PAYMENT' ? 5000 : 30000)
      : false,
  });

  const appData = applicationQuery.data?.[0];

  const isTerminalStatus = Boolean(
    appData &&
    (appData.status === 'CANCELLED' ||
      appData.status === 'REJECTED' ||
      String(appData.status) === 'RETURNED' ||
      appData.status === 'REFUNDED'),
  );

  const hasActiveApplication = Boolean(
    appData &&
    !isTerminalStatus &&
    !(sessionData?.role === 'SELLER' && appData.status === 'ACTIVE'),
  );

  return {
    applicationQuery,
    appData,
    isTerminalStatus,
    hasActiveApplication,
  };
}
