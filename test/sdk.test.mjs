// Copyright 2026 feworker and contributors. SPDX-License-Identifier: Apache-2.0
// Browser SDK adaptation; upstream model and phonemizer authorship is preserved in NOTICE.
import test from "node:test";
import assert from "node:assert/strict";
import { Worker as Thread } from "node:worker_threads";
import { resolveObjectURL } from "node:buffer";
import { readFile } from "node:fs/promises";

// Runs the actual bundled worker math on an isolated thread, without network.
class BrowserWorker {
  constructor(url) {
    this.thread = resolveObjectURL(url).text().then((source) => {
      if (this.stopped) return;
      const thread = this.native = new Thread(`const {parentPort}=require('node:worker_threads');globalThis.self=globalThis;globalThis.fetch=()=>{throw new Error('No network');};self.postMessage=(message,transfer)=>parentPort.postMessage(message,transfer);${source};parentPort.on('message',data=>self.onmessage({data}));`, { eval: true });
      thread.on("message", data => this.onmessage?.({ data }));
      thread.on("error", error => this.onerror?.({ message: error.message }));
      return thread;
    });
  }
  postMessage(data) { this.thread.then(thread => thread?.postMessage(data)); }
  terminate() { this.stopped = true; this.native?.terminate(); }
}
globalThis.Worker = BrowserWorker;
const sdk = new Function((await readFile(new URL("../dist/tiny-voca.js", import.meta.url), "utf8")) + ";return TinyVocaWeb;")();
const bytes = await readFile(new URL("../models/tiny-voca.gguf", import.meta.url));

test("SDK loads embedded model and generates both voices with no network", async () => {
  const client = new sdk.TinyVocaClient();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error("No network"); };
  try {
    const info = await client.load(bytes);
    assert.deepEqual(info.voices, ["F2", "M2"]);
    const progress = [];
    const male = await client.synthesize("Hello! This is tiny voca.", { voice: "M2", onProgress: event => progress.push(event) });
    const female = await client.synthesize("Hello!", { voice: "F2", speed: 0.8 });
    assert.equal(male.sampleRate, 24000);
    assert.ok(male.audio.length > 0 && female.audio.length > 0);
    assert.ok([...male.audio].every(Number.isFinite));
    assert.ok(Math.max(...male.audio) <= 0.991);
    assert.equal(progress.at(-1).completed, male.sentenceCount);
    const wav = Buffer.from(await female.toWav().arrayBuffer());
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.readUInt32LE(24), 24000);
    assert.equal(client.state, "ready");
  } finally { client.dispose(); globalThis.fetch = originalFetch; }
});

test("cancellation rejects pending job, then next synthesis reloads successfully", async () => {
  const client = new sdk.TinyVocaClient();
  try {
    await client.load(bytes);
    const controller = new AbortController();
    const pending = client.synthesize("This is a longer sentence for checking cancellation.", { signal: controller.signal });
    const rejected = assert.rejects(pending, { code: "CANCELLED" });
    controller.abort();
    await rejected;
    const result = await client.synthesize("Hello!", { voice: "F2" });
    assert.ok(result.duration > 0);
    assert.equal(client.state, "ready");
  } finally { client.dispose(); }
});

test("invalid input and disposal produce explicit errors", async () => {
  const client = new sdk.TinyVocaClient();
  await assert.rejects(client.synthesize("Hello"), { code: "NOT_READY" });
  await assert.rejects(client.load(new Uint8Array(24)), { code: "INVALID_MODEL" });
  await client.load(bytes);
  await assert.rejects(client.synthesize("你好"), { code: "NO_ENGLISH" });
  await assert.rejects(client.synthesize("Hello", { speed: NaN }), { code: "INVALID_OPTIONS" });
  const work = client.synthesize("Hello!");
  await assert.rejects(client.synthesize("Hello!"), { code: "BUSY" });
  await work;
  client.dispose();
  await assert.rejects(client.synthesize("Hello!"), { code: "DISPOSED" });
});

test("cancelling asynchronous model loading cannot revive a cancelled load", async () => {
  const client = new sdk.TinyVocaClient();
  const blob = new Blob([bytes]);
  const loading = client.load(blob);
  const rejection = assert.rejects(loading, { code: "CANCELLED" });
  client.cancel();
  await rejection;
  assert.equal(client.state, "idle");
  await client.load(bytes);
  assert.equal(client.state, "ready");
  client.dispose();
});

class AudioContextShim {
  constructor() { this.currentTime=0; this.destination={}; this.buffers=[]; }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
  createBuffer(channels,length,rate) { const buffer={duration:length/rate,copyToChannel: pcm => { buffer.pcm=pcm.slice(); }}; this.buffers.push(buffer); return buffer; }
  createBufferSource() {
    const source={connect(){},disconnect(){},start:() => { source.timer=setTimeout(()=>{this.currentTime+=source.buffer.duration;source.onended?.();},40); },stop:()=>{clearTimeout(source.timer);source.onended?.();}};
    return source;
  }
}
globalThis.AudioContext=AudioContextShim;

test('speak streams real PCM sentence by sentence and finishes after playback without WAV', async () => {
  const client=new sdk.TinyVocaClient(), events=[], chunks=[];
  let finished=false;
  const originalURL=URL.createObjectURL;
  URL.createObjectURL=blob=>{ assert.notEqual(blob.type,'audio/wav'); return originalURL(blob); };
  try {
    await client.load(bytes);
    const pending=client.speak('Hello! This is direct playback.',{transport:'web-audio',onChunk:chunk=>{
      assert.equal(finished,false); chunks.push(chunk);
      assert.ok(chunk.audio instanceof Float32Array && chunk.audio.length>0);
      assert.equal(chunk.sampleRate,24000);
    },onPlayback:event=>events.push(event.state)}).then(result=>{finished=true;return result;});
    await assert.rejects(client.speak('Hello!',{transport:'web-audio'}),{code:'BUSY'});
    const result=await pending;
    assert.equal(chunks.length,2);
    assert.equal(result.transport,'web-audio'); assert.equal(result.sentenceCount,2);
    assert.equal(result.audio,undefined); assert.equal(result.toWav,undefined);
    assert.equal(result.duration,chunks.reduce((n,chunk)=>n+chunk.audio.length,0)/24000);
    assert.ok(events.includes('playing')); assert.equal(events.at(-1),'ended');
    assert.equal(client.state,'ready');
  } finally {client.dispose();URL.createObjectURL=originalURL;}
});

test('stop aborts streaming and playback; replay recovers the worker', async () => {
  const client=new sdk.TinyVocaClient();
  try {
    await client.load(bytes);
    const job=client.speak('Hello! Now we stop this speech.',{transport:'web-audio',onChunk:()=>client.stop()});
    await assert.rejects(job,{code:'CANCELLED'});
    assert.equal(client.state,'ready');
    const next=await client.speak('Hello!',{transport:'web-audio'}); assert.ok(next.duration>0);
    const controller=new AbortController(); controller.abort();
    await assert.rejects(client.speak('Hello!',{signal:controller.signal}),{code:'CANCELLED'});
    await assert.rejects(client.speak('Hello!',{transport:'mse'}),{code:'MSE_UNAVAILABLE'});
    client.dispose(); await assert.rejects(client.speak('Hello!'),{code:'DISPOSED'});
  } finally {client.dispose();}
});

test("custom speaker metadata is accepted, defaulted and validated without network", async () => {
  // Metadata-only fixture: rename both voices to exercise the SDK contract.
  // These are still upstream weights, NOT trained F3 audio or a distributable model.
  const fixture = Buffer.from(bytes);
  for (const [oldName, newName] of [['"F2"', '"X1"'], ['"M2"', '"F3"']]) {
    let offset = fixture.indexOf(Buffer.from(oldName));
    assert.ok(offset >= 0, `missing ${oldName} in fixture`);
    while (offset >= 0) {
      fixture.write(newName, offset, 'utf8');
      offset = fixture.indexOf(Buffer.from(oldName), offset + oldName.length);
    }
  }
  const client = new sdk.TinyVocaClient();
  try {
    const info = await client.load(fixture);
    assert.deepEqual(info.voices, ['X1', 'F3']);
    const explicit = await client.synthesize('Hello!', { voice: 'F3' });
    assert.ok(explicit.audio.length > 0);
    const fallback = await client.synthesize('Hello!');
    const first = await client.synthesize('Hello!', { voice: 'X1' });
    assert.deepEqual(fallback.audio, first.audio);
    await assert.rejects(client.synthesize('Hello!', { voice: 'M2' }), {
      code: 'INVALID_VOICE', message: 'Unknown voice "M2". Available voices: X1, F3.',
    });
    client.cancel();
    const recovered = await client.synthesize('Hello!', { voice: 'F3' });
    assert.ok(recovered.audio.length > 0);
  } finally { client.dispose(); }
});

test('separate trained F3 model synthesizes and reloads without replacing original model', async () => {
  const f3 = await readFile(new URL('../models/tiny-voca-f3.gguf',import.meta.url));
  const client = new sdk.TinyVocaClient();
  try {
    assert.deepEqual((await client.load(f3)).voices,['F3']);
    const first = await client.synthesize('Would you like regular milk or oat milk?');
    assert.ok(first.audio.length>0 && first.audio.every(Number.isFinite));
    client.cancel();
    const recovered = await client.synthesize('Hello.',{voice:'F3'});
    assert.ok(recovered.audio.length>0);
    assert.deepEqual((await client.load(bytes)).voices,['F2','M2']);
    await assert.rejects(client.synthesize('Hello.',{voice:'F3'}),{code:'INVALID_VOICE'});
    assert.ok((await client.synthesize('Hello.',{voice:'F2'})).audio.length>0);
  } finally { client.dispose(); }
});
