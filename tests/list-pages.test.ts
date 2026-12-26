import { it, expect } from 'vitest';
import { isDirectory, readDirectory } from '../apps/web/src/shared/lib/list-pages';
it('preserves filters across directory pages and leaves explicit paging alone', async () => {
  const path = '/operations/kiosks/rental-inventory?includeArchived=true';
  expect(isDirectory(path)).toBe(true);
  expect(isDirectory(path + '&page=1')).toBe(false);
  expect(isDirectory('/shop/catalog')).toBe(false);
  const urls: string[] = [];
  const result = await readDirectory(path, async (url) => {
    urls.push(url);
    return { items: [urls.length], hasMore: urls.length === 1 };
  });
  expect(result).toEqual([1, 2]);
  expect(urls[1]).toBe(path + '&page=2&pageSize=100');
});
it('accepts legacy arrays', async () =>
  expect(await readDirectory('/me/products', async () => [1])).toEqual([1]));
