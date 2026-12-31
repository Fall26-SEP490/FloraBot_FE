// Legacy pickers filter locally. Views that request a specific page keep the full envelope.
const directories = new RegExp(
  '^/(?:' +
    [
      'kiosks',
      'me/(?:products|technical-repairs|kiosks(?:/[^/]+/(?:slots|layout-requests))?)',
      'sellers/[^/]+/(?:kiosks|staff(?:/accounts)?|staff-delivery-scopes|accessories|preorder-retrievals|kiosks/[^/]+/location-requests)',
      'operations/(?:kiosks/rental-inventory|eligible-kiosks|technicians|staff|sellers/[^/]+/(?:accounts|kiosks)|kiosk-applications/refunds|kiosk-location-requests)',
      'admin/sellers/[^/]+/report-kiosks',
      'admin/(?:payment-channels|kiosks|slots|managers|staff|staff-delivery-scopes)',
      '(?:member/)?kiosks/[^/]+/catalog/accessories',
      'member/sellers/[^/]+/catalog/accessories',
      'staff/(?:kiosk-health|kiosk-installations(?:/[^/]+/evidence)?)',
      'kiosk-locations|kiosk-leases|kiosk-rental-inventory|member/kiosk-applications/current',
    ].join('|') +
    ')$',
);

export function isDirectory(path: string) {
  const [route, query] = path.split('?');
  const params = new URLSearchParams(query);
  return directories.test(route) && !['page', 'pageSize', 'limit'].some((key) => params.has(key));
}
export async function readDirectory<T>(
  path: string,
  fetchPage: (url: string) => Promise<T[] | { items: T[]; hasMore: boolean }>,
): Promise<T[]> {
  const result: T[] = [];
  for (let page = 1; page <= 1000; page++) {
    const response = await fetchPage(
      path + (path.includes('?') ? '&' : '?') + 'page=' + page + '&pageSize=100',
    );
    if (Array.isArray(response)) return result.concat(response);
    result.push(...response.items);
    if (!response.hasMore) return result;
  }
  throw new Error('Chưa tải hết danh sách. Vui lòng thử lại.');
}
