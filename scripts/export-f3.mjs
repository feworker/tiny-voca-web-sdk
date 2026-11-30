// SPDX-License-Identifier: Apache-2.0
// Assemble unquantized F3 weights with the SDK's pinned, licensed phonemizer.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { readGGUF } from '../vendor/tiny-voca/tiny-voca.js';
const [input, output] = process.argv.slice(2);
if (!output) throw new Error('Usage: node scripts/export-f3.mjs PAYLOAD_DIRECTORY OUTPUT.gguf');
const base = await readFile(new URL('../models/tiny-voca.gguf',import.meta.url));
const pinned = JSON.parse(await readFile(new URL('../UPSTREAM.json',import.meta.url),'utf8'));
if(createHash('sha256').update(base).digest('hex')!==pinned.model.sha256) throw new Error('Base dictionary model hash mismatch');
const original = readGGUF(base.buffer.slice(base.byteOffset,base.byteOffset+base.byteLength));
const manifest=JSON.parse(await readFile(resolve(input,'manifest.json'),'utf8'));
if(JSON.stringify(manifest.config.speakers)!=='["F3"]')throw new Error('Expected F3-only payload');
const weights=await readFile(resolve(input,'weights.bin'));
const settings=JSON.parse(new TextDecoder().decode(original.files['config.json']));
if(JSON.stringify(manifest.frontend.symbols)!==JSON.stringify(Object.keys(settings.vocab).sort((a,b)=>settings.vocab[a]-settings.vocab[b])))throw new Error('Phoneme inventory mismatch');
settings.model=manifest.config;settings.step=manifest.step;
const files={...original.files,'config.json':Buffer.from(JSON.stringify(settings))};
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
const u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;};
const str=s=>{const b=Buffer.from(s);return Buffer.concat([u64(b.length),b]);};
const align=n=>Math.ceil(n/32)*32;
const names=Object.keys(files);const offsets=[0];for(const n of names)offsets.push(offsets.at(-1)+files[n].length);
const meta=[
 Buffer.concat([str('general.architecture'),u32(8),str('tiny_voca')]),
 Buffer.concat([str('general.name'),u32(8),str('F3 original soft female — candidate')]),
 Buffer.concat([str('audiocpp.embedded_files.names'),u32(9),u32(8),u64(names.length),...names.map(str)]),
 Buffer.concat([str('audiocpp.embedded_files.offsets'),u32(9),u32(10),u64(offsets.length),...offsets.map(u64)]),
 Buffer.concat([str('audiocpp.embedded_files.data'),u32(9),u32(0),u64(offsets.at(-1)),...names.map(n=>files[n])]),
];
let offset=0;const infos=[],blobs=[];
for(const t of manifest.tensors){
 if(!original.tensors[t.name])throw new Error('Unexpected tensor '+t.name);
 const expected=original.tensors[t.name].shape;
 if(t.name!=='model/voices.weight'&&t.name!=='model/frame_voices.weight'&&JSON.stringify(t.shape)!==JSON.stringify(expected))throw new Error('Shape mismatch '+t.name);
 const b=weights.subarray(t.offset,t.offset+t.bytes);
 if(b.length!==t.bytes||t.shape.reduce((a,b)=>a*b,1)*4!==t.bytes)throw new Error('Invalid payload '+t.name);
 infos.push(Buffer.concat([str(t.name),u32(t.shape.length),...[...t.shape].reverse().map(u64),u32(0),u64(offset)]));
 blobs.push(b,Buffer.alloc(align(b.length)-b.length));offset+=align(b.length);
}
for(const [name,t] of Object.entries(original.tensors)) {
 if(manifest.tensors.some(x=>x.name===name))continue;
 if(name.startsWith('model/'))throw new Error('Missing runtime tensor '+name);
 const b=Buffer.from(t.data.buffer,t.data.byteOffset,t.data.byteLength);
 infos.push(Buffer.concat([str(name),u32(t.shape.length),...[...t.shape].reverse().map(u64),u32(0),u64(offset)]));
 blobs.push(b,Buffer.alloc(align(b.length)-b.length));offset+=align(b.length);
}
const header=Buffer.concat([u32(0x46554747),u32(3),u64(infos.length),u64(meta.length),...meta,...infos]);
await writeFile(output,Buffer.concat([header,Buffer.alloc(align(header.length)-header.length),...blobs]));
console.log('Exported separate FP32 F3 GGUF:',output);
