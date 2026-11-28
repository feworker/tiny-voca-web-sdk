// SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('UPSTREAM.json',root),'utf8'));
for (const file of [...manifest.files,manifest.model]) {
  const bytes=await readFile(new URL(file.localPath,root));
  const hash=createHash('sha256').update(bytes).digest('hex');
  if (hash !== file.sha256 || file.bytes !== undefined && file.bytes !== bytes.length) throw new Error(`Upstream verification failed: ${file.localPath}`);
}
console.log(`Verified ${manifest.files.length} vendored files and pinned model (${manifest.model.bytes} bytes).`);
