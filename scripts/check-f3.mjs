// SPDX-License-Identifier: Apache-2.0
import{readFile,mkdir,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
import{readGGUF,TinyVoca}from'../vendor/tiny-voca/tiny-voca.js';
import{fromGGUF}from'../vendor/tiny-voca/dizione/engine.js';
import{utterancesOf,limited,wav}from'../vendor/tiny-voca/text.js';
const output=process.argv[2]||'/tmp/f3-sdk-comparison';await mkdir(output,{recursive:true});
const texts=[
 'Could you please put your bag under the seat in front of you?',
 'The appointment is on Thursday morning at a quarter past nine.',
 'She sells seashells by the seashore.',
 'Would you like regular milk or oat milk?',
 'Please check the figures before you send the updated report.',
 'Do you have the number for the front desk handy?',
];
const rows=[];
for(const [voice,path]of[['F2','models/tiny-voca.gguf'],['F3','models/tiny-voca-f3.gguf']]){
 const b=await readFile(new URL('../'+path,import.meta.url));const f=readGGUF(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));const m=new TinyVoca(f),p=await fromGGUF(f);
 if(!m.voices.includes(voice))throw new Error('Missing '+voice);
 for(let i=0;i<texts.length;i++){
  const chunks=utterancesOf(texts[i],p,m.config.max_tokens-12).map(({ids,stress},seed)=>m.synthesize(ids,stress,{voice,seed}).audio);
  const audio=new Float32Array(chunks.reduce((n,x)=>n+x.length,0));let at=0;for(const c of chunks){audio.set(c,at);at+=c.length;}
  if(!audio.length||!audio.every(Number.isFinite))throw new Error('Invalid output');
  const file=`${output}/${voice}-${i+1}.wav`;await writeFile(file,new Uint8Array(wav(limited(audio),m.config.sample_rate)));
  rows.push({id:`${voice}-${i+1}`,voice_id:voice,text:texts[i],audio:file,split:'test',model_sha256:createHash('sha256').update(b).digest('hex')});
 }
}
await writeFile(`${output}/manifest.jsonl`,rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
console.log('Generated same-text F2/F3 comparisons using actual browser JS inference.');
