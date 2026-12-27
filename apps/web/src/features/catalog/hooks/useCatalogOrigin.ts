import { useQuery } from '@tanstack/react-query';

// Share a recent fix between the catalog and the pickup form, in memory only.
export function useCatalogOrigin(enabled = true) {
  return useQuery({
    queryKey: ['catalog-origin'],
    enabled,
    queryFn: () =>
      new Promise<GeolocationCoordinates | null>((resolve) => {
        if (!window.isSecureContext || !navigator.geolocation) {
          resolve(null);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => resolve(coords),
          () => resolve(null),
          { timeout: 10_000, maximumAge: 30_000 },
        );
      }),
    staleTime: 60_000,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
