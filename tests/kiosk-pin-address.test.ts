import { afterEach, expect, it, vi } from 'vitest';
import { fetchGoongAddressAtPoint } from '../apps/web/src/features/kiosk-location/kiosk-location.api';
afterEach(() => vi.unstubAllGlobals());
it('resolves the selected pin and forwards cancellation', async () => {
  const signal = new AbortController().signal;
  const fetcher = vi.fn(async () => ({
    ok: true,
    json: async () => ({ status: 'OK', results: [{ formatted_address: 'Hòa Lạc, Hà Nội' }] }),
  }));
  vi.stubGlobal('fetch', fetcher);
  expect(await fetchGoongAddressAtPoint(21.01, 105.52, signal)).toBe('Hòa Lạc, Hà Nội');
  expect(new URL(fetcher.mock.calls[0][0]).searchParams.get('latlng')).toBe('21.01,105.52');
  expect(fetcher.mock.calls[0][1].signal).toBe(signal);
});
it('rejects missing addresses rather than pretending a pin is a street address', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ status: 'ZERO_RESULTS', results: [] }) })),
  );
  await expect(fetchGoongAddressAtPoint(21.01, 105.52)).rejects.toThrow('Chưa tìm được địa chỉ');
});
