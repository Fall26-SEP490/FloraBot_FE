import { expect, it } from 'vitest';
import { recentFirst } from '../apps/web/src/shared/lib/recent-first';
it('orders dates before paging, keeps ties stable and does not modify cached data', () => {
  const rows = Object.freeze([
    { id: 1, date: 'bad' },
    { id: 2, date: '2026-01-01' },
    { id: 3, date: '2026-05-01' },
    { id: 4, date: '2026-05-01' },
  ]);
  expect(recentFirst(rows, (r) => r.date).map((r) => r.id)).toEqual([3, 4, 2, 1]);
  expect(rows[0].id).toBe(1);
});
