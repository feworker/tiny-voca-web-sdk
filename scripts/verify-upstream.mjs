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

const f3 = JSON.parse(await readFile(new URL('models/F3.json',root),'utf8'));
const custom = await readFile(new URL('models/'+f3.file,root));
if(createHash('sha256').update(custom).digest('hex')!==f3.sha256 || custom.length!==f3.bytes) throw new Error('F3 candidate verification failed');
console.log(`Verified separate F3 candidate (${f3.bytes} bytes); original model unchanged.`);
