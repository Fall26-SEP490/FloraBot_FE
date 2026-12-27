import { describe, it, expect, vi } from 'vitest';
import { fetchPublicKiosks } from '../apps/web/src/features/kiosk-location/kiosk-location.api';
import {
  parseCoordinate,
  sortPublicKiosks,
  hasPublicKioskLocation,
  normalizePublicKiosk,
  kioskDistanceKm,
  isValidLatitude,
  isValidLongitude,
  getKioskStatusLabel,
  isKioskActive,
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
} from '../apps/web/src/features/kiosk-location/kiosk-location.utils';

it('loads coordinates from every kiosk page with a single API prefix', async () => {
  const fetchPage = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ items: [{ id: 'a' }], hasMore: true }))
    .mockResolvedValueOnce(
      Response.json({
        items: [{ id: 'b', latitude: '10.78', longitude: '106.7' }],
        hasMore: false,
      }),
    );
  vi.stubGlobal('fetch', fetchPage);
  try {
    const kiosks = await fetchPublicKiosks();
    expect(fetchPage.mock.calls.map(([url]) => url)).toEqual([
      '/api/kiosks?page=1&pageSize=100',
      '/api/kiosks?page=2&pageSize=100',
    ]);
    expect(kiosks[1]).toMatchObject({ id: 'b', latitude: 10.78, longitude: 106.7 });
  } finally {
    vi.unstubAllGlobals();
  }
});

describe('kioskTypes coordinates and URL helpers', () => {
  it('does NOT coerce blank or whitespace to 0', () => {
    expect(parseCoordinate('')).toBeNull();
    expect(parseCoordinate('   ')).toBeNull();
    expect(parseCoordinate('\t\n')).toBeNull();
    expect(parseCoordinate(null)).toBeNull();
    expect(parseCoordinate(undefined)).toBeNull();
  });

  it('correctly parses valid numeric strings and numbers', () => {
    expect(parseCoordinate('0')).toBe(0);
    expect(parseCoordinate('10.7822')).toBe(10.7822);
    expect(parseCoordinate('-10.7822')).toBe(-10.7822);
    expect(parseCoordinate(10.7822)).toBe(10.7822);
    expect(parseCoordinate(0)).toBe(0);
  });

  it('rejects invalid or non-finite inputs', () => {
    expect(parseCoordinate('abc')).toBeNull();
    expect(parseCoordinate('12.34.56')).toBeNull();
    expect(parseCoordinate(NaN)).toBeNull();
    expect(parseCoordinate(Infinity)).toBeNull();
    expect(parseCoordinate(-Infinity)).toBeNull();
  });

  it('validates latitude bounds [-90, 90]', () => {
    expect(isValidLatitude(0)).toBe(true);
    expect(isValidLatitude(90)).toBe(true);
    expect(isValidLatitude(-90)).toBe(true);
    expect(isValidLatitude(10.7822)).toBe(true);
    expect(isValidLatitude(90.0001)).toBe(false);
    expect(isValidLatitude(-90.0001)).toBe(false);
    expect(isValidLatitude(null)).toBe(false);
  });

  it('validates longitude bounds [-180, 180]', () => {
    expect(isValidLongitude(0)).toBe(true);
    expect(isValidLongitude(180)).toBe(true);
    expect(isValidLongitude(-180)).toBe(true);
    expect(isValidLongitude(106.6955)).toBe(true);
    expect(isValidLongitude(180.0001)).toBe(false);
    expect(isValidLongitude(-180.0001)).toBe(false);
    expect(isValidLongitude(null)).toBe(false);
  });

  it('builds Google Maps directions URL with api=1 and destination coordinates without API key', () => {
    const url = buildGoogleMapsDirectionsUrl(10.7822, 106.6955);
    expect(url).toContain('https://www.google.com/maps/dir/?api=1&destination=');
    expect(url).toContain('10.7822');
    expect(url).toContain('106.6955');
    expect(url).not.toContain('key=');
  });

  it('builds Google Maps search URL with api=1 and query coordinates without API key', () => {
    const url = buildGoogleMapsSearchUrl(10.7822, 106.6955);
    expect(url).toContain('https://www.google.com/maps/search/?api=1&query=');
    expect(url).toContain('10.7822');
    expect(url).toContain('106.6955');
    expect(url).not.toContain('key=');
  });

  it('correctly labels status per contract: only ONLINE/ACTIVE active, MAINTENANCE is Bảo trì', () => {
    expect(getKioskStatusLabel('ONLINE')).toBe('Đang hoạt động');
    expect(getKioskStatusLabel('ACTIVE')).toBe('Đang hoạt động');
    expect(getKioskStatusLabel('MAINTENANCE')).toBe('Bảo trì');
    expect(getKioskStatusLabel('OFFLINE')).toBe('Ngoại tuyến');

    expect(isKioskActive('ONLINE')).toBe(true);
    expect(isKioskActive('ACTIVE')).toBe(true);
    expect(isKioskActive('MAINTENANCE')).toBe(false);
    expect(isKioskActive('OFFLINE')).toBe(false);
  });

  it('differentiates coordinate 0 from missing or blank value', () => {
    const parsedZero = parseCoordinate('0');
    expect(parsedZero).toBe(0);
    expect(isValidLatitude(parsedZero)).toBe(true);
    expect(isValidLongitude(parsedZero)).toBe(true);

    const parsedBlank = parseCoordinate('   ');
    expect(parsedBlank).toBeNull();
    expect(isValidLatitude(parsedBlank)).toBe(false);
    expect(isValidLongitude(parsedBlank)).toBe(false);
  });
});

describe('public kiosk ordering', () => {
  const online = { id: 'online', status: 'ONLINE', latitude: 10, longitude: 106 };
  const offline = { id: 'offline', status: 'OFFLINE', latitude: 10, longitude: 106 };
  const maintenance = { id: 'maintenance', status: 'MAINTENANCE', latitude: 10, longitude: 106 };

  it('shows online kiosks before maintenance and offline without changing API data', () => {
    const rows = [offline, maintenance, online];
    expect(sortPublicKiosks(rows).map((row) => row.id)).toEqual([
      'online',
      'maintenance',
      'offline',
    ]);
    expect(rows[0]).toBe(offline);
  });

  it('shows kiosks across regions while hiding incomplete public locations', () => {
    const hanoi = normalizePublicKiosk({
      ...online,
      name: 'Hà Nội',
      address: 'Hà Nội',
      region: 'HCM',
      latitude: 21.03,
      longitude: 105.85,
    });
    const hcm = { ...hanoi, id: 'hcm', latitude: 10, longitude: 106, status: 'OFFLINE' };
    const rows = [hcm, { ...hanoi, latitude: null }, { ...hanoi, address: '' }, hanoi];
    expect(sortPublicKiosks(rows.filter(hasPublicKioskLocation)).map((kiosk) => kiosk.id)).toEqual([
      'online',
      'hcm',
    ]);
  });

  it('sorts nearest within online kiosks and puts missing coordinates last', () => {
    const missing = { ...online, id: 'missing', latitude: null };
    const far = { ...online, id: 'far', latitude: 12 };
    const near = { ...online, id: 'near', latitude: 10.01 };
    const rows = sortPublicKiosks([missing, far, offline, near], { lat: 10, lon: 106 });
    expect(rows.map((row) => row.id)).toEqual(['near', 'far', 'missing', 'offline']);
    expect(kioskDistanceKm(near, { lat: 10, lon: 106 })).toBeCloseTo(1.112, 2);
    expect(kioskDistanceKm(missing, { lat: 10, lon: 106 })).toBeNull();
  });

  it('handles zero coordinates and rejects invalid positions', () => {
    expect(kioskDistanceKm({ ...online, latitude: 0, longitude: 0 }, { lat: 0, lon: 0 })).toBe(0);
    expect(kioskDistanceKm(online, { lat: 91, lon: 0 })).toBeNull();
    expect(kioskDistanceKm({ ...online, longitude: Infinity }, { lat: 10, lon: 106 })).toBeNull();
  });
});
