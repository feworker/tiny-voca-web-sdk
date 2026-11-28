// SPDX-License-Identifier: Apache-2.0
import {readFile,writeFile,readdir,mkdir,cp} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,relative} from 'node:path';
import {execFileSync} from 'node:child_process';
import {deflateRawSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const dist=join(root,'dist'), out=join(root,'releases');
const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
await mkdir(out,{recursive:true});
const files=[];
async function walk(dir){for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const path=join(dir,entry.name);if(entry.isDirectory())await walk(path);else if(entry.isFile())files.push({name:`tiny-voca-web-sdk/${relative(dist,path).split('\\').join('/')}`,data:await readFile(path)});}}
await walk(dist);
// Portable ZIP writer for these small release assets: DEFLATE, UTF-8 paths,
// fixed 1980-01-01 timestamps. No platform zip executable or runtime dependency.
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc32=bytes=>{let crc=0xffffffff;for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;};
const locals=[],centrals=[];let offset=0;
for(const file of files){
  const name=Buffer.from(file.name), data=deflateRawSync(file.data,{level:9}), crc=crc32(file.data);
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt16LE(8,8);local.writeUInt16LE(33,12);local.writeUInt32LE(crc,14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(file.data.length,22);local.writeUInt16LE(name.length,26);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x800,8);central.writeUInt16LE(8,10);central.writeUInt16LE(33,14);central.writeUInt32LE(crc,16);central.writeUInt32LE(data.length,20);central.writeUInt32LE(file.data.length,24);central.writeUInt16LE(name.length,28);central.writeUInt32LE(offset,42);
  locals.push(local,name,data);centrals.push(central,name);offset+=local.length+name.length+data.length;
}
const central=Buffer.concat(centrals),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
const zipName='tiny-voca-web-sdk.zip';await writeFile(join(out,zipName),Buffer.concat([...locals,central,end]));
const pack=JSON.parse(execFileSync(process.platform==='win32'?'npm.cmd':'npm',['pack','./dist','--pack-destination',out,'--json'],{cwd:root,encoding:'utf8'}))[0];
await cp(join(dist,'tiny-voca-offline.html'),join(out,'tiny-voca-offline.html'));
const names=[zipName,pack.filename,'tiny-voca-offline.html'];
const sums=[];for(const name of names)sums.push(`${createHash('sha256').update(await readFile(join(out,name))).digest('hex')}  ${name}`);
await writeFile(join(out,'SHA256SUMS'),sums.join('\n')+'\n');
console.log(`Release ${pkg.version}: ${names.join(', ')}, SHA256SUMS`);
