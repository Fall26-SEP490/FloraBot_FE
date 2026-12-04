import { GOONG_ATTRIBUTION, OSM_ATTRIBUTION, OSM_TILE_URL } from './kiosk-location.constants';
import type {
  CustomerKioskLocationItem,
  GoongMapTileConfig,
  PublicKioskDto,
} from './kiosk-location.types';

export function normalizePublicKiosk(kiosk: PublicKioskDto): CustomerKioskLocationItem {
  return {
    ...kiosk,
    code: kiosk.code?.trim() ?? '',
    name: kiosk.name?.trim() ?? '',
    address: kiosk.address?.trim() ?? '',
    region: kiosk.region?.trim() ?? '',
    status: kiosk.status?.trim() ?? 'UNKNOWN',
    latitude: parseCoordinate(kiosk.latitude),
    longitude: parseCoordinate(kiosk.longitude),
  };
}

export function getKioskStatusLabel(status: string): string {
  switch (status) {
    case 'ONLINE':
    case 'ACTIVE':
      return 'Đang hoạt động';
    case 'MAINTENANCE':
      return 'Bảo trì';
    case 'OFFLINE':
      return 'Ngoại tuyến';
    case 'DISABLED':
      return 'Vô hiệu hóa';
    default:
      return status;
  }
}

export function isKioskActive(status: string): boolean {
  return status === 'ONLINE' || status === 'ACTIVE';
}

export function parseCoordinate(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return num;
}

export function isValidLatitude(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= -90 && val <= 90;
}

export function isValidLongitude(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= -180 && val <= 180;
}

export function hasPublicKioskLocation<T extends CustomerKioskLocationItem>(
  kiosk: T,
): kiosk is T & { latitude: number; longitude: number } {
  return (
    Boolean(kiosk.name && kiosk.address) &&
    kiosk.status !== 'DISABLED' &&
    isValidLatitude(kiosk.latitude) &&
    isValidLongitude(kiosk.longitude) &&
    (kiosk.latitude !== 0 || kiosk.longitude !== 0)
  );
}

export function buildGoogleMapsDirectionsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lon}`)}`;
}

export function buildGoogleMapsSearchUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lon}`)}`;
}

/**
 * Returns the configured Goong REST API key for Places Autocomplete / Detail,
 * or null when not configured.
 */
export function getGoongApiKey(): string | null {
  const goongApiKey = process.env.NEXT_PUBLIC_GOONG_API_KEY?.trim();
  if (goongApiKey && goongApiKey.length >= 5 && !goongApiKey.startsWith('YOUR_')) {
    return goongApiKey;
  }
  return null;
}

/**
 * Returns the active map tile configuration.
 * Uses Goong Maps if NEXT_PUBLIC_GOONG_MAPTILES_KEY is configured in .env.local;
 * otherwise safely falls back to OpenStreetMap.
 */
export function getMapTileConfig(): GoongMapTileConfig {
  const goongMapTilesKey = process.env.NEXT_PUBLIC_GOONG_MAPTILES_KEY?.trim();

  if (goongMapTilesKey && goongMapTilesKey.length > 5 && !goongMapTilesKey.startsWith('YOUR_')) {
    const style = `https://tiles.goong.io/assets/goong_map_web.json?api_key=${goongMapTilesKey}`;
    return {
      isGoong: true,
      styleUrl: style,
      tileUrl: style,
      attribution: GOONG_ATTRIBUTION,
      maxZoom: 20,
      minZoom: 4,
    };
  }

  // Fallback to OpenStreetMap
  return {
    isGoong: false,
    styleUrl: OSM_TILE_URL,
    tileUrl: OSM_TILE_URL,
    attribution: OSM_ATTRIBUTION,
    maxZoom: 19,
    minZoom: 4,
  };
}

/**
 * Build external navigation directions URL
 * Generates Goong Maps web route if requested, or standard Google Maps
 */
export function buildGoongDirectionsUrl(
  destLat: number,
  destLon: number,
  originLat?: number,
  originLon?: number,
): string {
  if (originLat !== undefined && originLon !== undefined) {
    return `https://maps.goong.io/?origin=${originLat},${originLon}&destination=${destLat},${destLon}`;
  }
  return `https://maps.goong.io/?destination=${destLat},${destLon}`;
}

type LocatableKiosk = Pick<CustomerKioskLocationItem, 'status' | 'latitude' | 'longitude'>;
type Origin = { lat: number; lon: number };

export function kioskDistanceKm(kiosk: LocatableKiosk, origin: Origin): number | null {
  if (
    !isValidLatitude(kiosk.latitude) ||
    !isValidLongitude(kiosk.longitude) ||
    !isValidLatitude(origin.lat) ||
    !isValidLongitude(origin.lon)
  )
    return null;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(kiosk.latitude - origin.lat);
  const dLon = radians(kiosk.longitude - origin.lon);
  const value =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(origin.lat)) * Math.cos(radians(kiosk.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, value))));
}

export function sortPublicKiosks<T extends LocatableKiosk>(
  items: T[],
  origin: Origin | null = null,
): T[] {
  const rank = (status: string) => (isKioskActive(status) ? 0 : status === 'MAINTENANCE' ? 1 : 2);
  return [...items].sort((a, b) => {
    const statusDifference = rank(a.status) - rank(b.status);
    if (statusDifference || !origin) return statusDifference;
    const first = kioskDistanceKm(a, origin) ?? Infinity;
    const second = kioskDistanceKm(b, origin) ?? Infinity;
    return first === second ? 0 : first - second;
  });
}
