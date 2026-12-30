import { afterEach, expect, it, vi } from 'vitest';
import { checkSlot } from '../apps/web/src/features/inventory/available-slot';
import { request } from '../apps/web/src/shared/lib/api';
afterEach(() => vi.unstubAllGlobals());
const slot = { id: 's', kioskId: 'k', zone: 'PREORDER', sensorReady: true, status: 'RENTED_EMPTY' };
it.each([
  { inventoryTask: { status: 'ASSIGNED' } },
  { status: 'LOCKED' },
  { kioskId: 'other' },
  { sensorReady: false },
  { bouquetId: 'occupied' },
])('blocks unavailable slot %o', async (change) => {
  vi.stubGlobal('fetch', async () =>
    Response.json({ items: [{ ...slot, ...change }], hasMore: false }),
  );
  await expect(checkSlot('k', 's', 'PREORDER')).rejects.toMatchObject({ status: 409 });
});
it.each([true, false])('allows first WALK_IN load with sensorEnabled=%s', async (sensorEnabled) => {
  vi.stubGlobal('fetch', async () =>
    Response.json([{ ...slot, zone: 'WALK_IN', sensorEnabled, sensorReady: false }]),
  );
  await expect(checkSlot('k', 's', 'WALK_IN')).resolves.toBeUndefined();
});
it('requires ready sensors when changing an existing bouquet', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json([
      {
        ...slot,
        zone: 'WALK_IN',
        status: 'STOCKED',
        bouquetId: 'b',
        sensorEnabled: true,
        sensorReady: false,
      },
    ]),
  );
  await expect(checkSlot('k', 's', 'WALK_IN', 'b')).rejects.toMatchObject({ status: 409 });
});
it('follows admin shop pagination headers with the same filter', async () => {
  const fetchPage = vi.fn(async (path: string) => {
    const query = new URL(path, 'https://example.test').searchParams;
    expect(query.get('status')).toBe('ACTIVE');
    return Response.json([query.get('page')], {
      headers: { 'X-Has-More': String(query.get('page') === '1') },
    });
  });
  vi.stubGlobal('fetch', fetchPage);
  expect(await request('/admin/sellers?status=ACTIVE')).toEqual(['1', '2']);
  expect(fetchPage).toHaveBeenCalledTimes(2);
});
