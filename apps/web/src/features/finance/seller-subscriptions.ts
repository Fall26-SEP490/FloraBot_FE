import { request, type Session } from '@/shared/lib/api';
import type { components } from '../../../../../packages/contracts/src/generated/api';

type Overview = components['schemas']['SubscriptionOverviewResponse'];

export function sellerSubscriptionsQuery(sellerId: Session['sellerId']) {
  return {
    queryKey: ['seller-subscriptions-overview', sellerId],
    queryFn: async () => {
      const subscriptions: Overview['subscriptions'] = [];
      for (let page = 1; page <= 1000; page++) {
        const result = await request<Overview>(`/sellers/${sellerId}/subscriptions?page=${page}`);
        subscriptions.push(...result.subscriptions);
        if (!result.hasMore) return { ...result, subscriptions };
      }
      throw new Error('Chưa tải hết lịch sử kỳ thuê.');
    },
    enabled: Boolean(sellerId),
  };
}

// The API orders records by creation time, including renewals for future periods.
export function latestRentalFirst<T extends { id: string }>(
  kiosks: readonly T[],
  history: Overview['subscriptions'] = [],
) {
  const rank = new Map<string, number>();
  history.forEach(({ kioskId }, index) => {
    if (kioskId && !rank.has(kioskId)) rank.set(kioskId, index);
  });
  return [...kiosks].sort(
    (a, b) => (rank.get(a.id) ?? history.length) - (rank.get(b.id) ?? history.length),
  );
}
