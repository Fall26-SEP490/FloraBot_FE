import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function verifyProductionPreview(response) {
  assert(response?.ok(), 'Production preview unavailable');
  const html = await response.text();
  const paths = [...new Set(html.match(/\/_next\/static\/[a-zA-Z0-9._%()/-]+\.(?:css|js)/g))];
  assert(paths.length > 0, 'The preview must reference production assets');
  const origin = new URL(response.url()).origin;
  await Promise.all(
    paths.map(async (path) => {
      const localPath = decodeURIComponent(path.slice('/_next/'.length));
      assert(
        /^[a-zA-Z0-9._()/-]+$/.test(localPath) && !localPath.split('/').includes('..'),
        'Unexpected preview asset path',
      );
      const [built, served] = await Promise.all([
        readFile(join('apps/web/.next', localPath)),
        response.request().frame().page().request.get(new URL(path, origin).href),
      ]);
      assert(served.ok(), `Production asset unavailable: ${path}`);
      try {
        assert(built.equals(await served.body()), `Preview asset differs from this build: ${path}`);
      } finally {
        await served.dispose();
      }
    }),
  );
  return createHash('sha256').update(html).digest('hex');
}
