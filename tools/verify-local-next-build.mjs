/* global fetch */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { join } from 'node:path';

export async function verifyLocalNextBuild(origin) {
  const buildDirectory = 'apps/web/.next';
  const buildId = (await readFile(join(buildDirectory, 'BUILD_ID'), 'utf8')).trim();
  const manifest = `static/${buildId}/_buildManifest.js`;
  const response = await fetch(new URL('/_next/' + manifest, origin));
  assert(response.ok, 'Preview is missing the current build manifest');
  assert.deepEqual(
    Buffer.from(await response.arrayBuffer()),
    await readFile(join(buildDirectory, manifest)),
    'Preview must serve the current build',
  );
  return buildId;
}
