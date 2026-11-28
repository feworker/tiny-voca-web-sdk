// Copyright 2026 feworker and contributors. SPDX-License-Identifier: Apache-2.0
// Browser SDK adaptation; upstream model and phonemizer authorship is preserved in NOTICE.
// PCM is kept in memory. MSE receives WebM/Opus fragments, never a WAV/file Blob.
const MIME = 'audio/webm; codecs="opus"';
const concat = (...parts) => {
  const bytes = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0; for (const part of parts) { bytes.set(part, at); at += part.length; } return bytes;
};
const uint = value => {
  let n = Math.max(0, Math.round(value)), bytes = [];
  do { bytes.unshift(n % 256); n = Math.floor(n / 256); } while (n);
  return Uint8Array.from(bytes);
};
const size = length => {
  for (let width = 1; width <= 8; width++) if (length < 2 ** (7 * width) - 1) {
    const bytes = new Uint8Array(width); let n = length;
    for (let i = width - 1; i >= 0; i--) { bytes[i] = n % 256; n = Math.floor(n / 256); }
    bytes[0] |= 1 << (8 - width); return bytes;
  }
  throw new Error('WebM fragment too large.');
};
const tag = (id, data) => concat(uint(id), size(data.length), data);
const number = (id, n) => tag(id, uint(n));
const string = (id, s) => tag(id, new TextEncoder().encode(s));
const float = (id, n) => { const data = new Uint8Array(8); new DataView(data.buffer).setFloat64(0, n); return tag(id, data); };
export function opusHeader(description) {
  const opus = description ? new Uint8Array(description) : Uint8Array.from([79,112,117,115,72,101,97,100,1,1,56,1,192,93,0,0,0,0,0]);
  const preSkip = opus.length >= 12 ? new DataView(opus.buffer, opus.byteOffset, opus.byteLength).getUint16(10, true) : 312;
  return concat(
    tag(0x1a45dfa3, concat(number(0x4286,1), number(0x42f7,1), number(0x42f2,4), number(0x42f3,8), string(0x4282,'webm'), number(0x4287,4), number(0x4285,2))),
    uint(0x18538067), Uint8Array.from([1,255,255,255,255,255,255,255]),
    tag(0x1549a966, concat(number(0x2ad7b1,1000000), string(0x4d80,'TinyVoca'), string(0x5741,'TinyVoca'))),
    tag(0x1654ae6b, tag(0xae, concat(number(0xd7,1), number(0x73c5,1), number(0x83,2), string(0x86,'A_OPUS'), tag(0x63a2,opus), number(0x56aa,preSkip / 48000 * 1e9), number(0x56bb,80000000), tag(0xe1, concat(float(0xb5,48000),number(0x9f,1))))))
  );
}
export function opusFragment(packet, timestamp) {
  return tag(0x1f43b675, concat(number(0xe7, Math.max(0, timestamp / 1000)), tag(0xa3, concat(Uint8Array.from([129,0,0,128]),packet))));
}
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); promise.catch(() => {}); return { promise, resolve, reject }; };
class Playback {
  constructor(notify) { this.notify = notify; this.controller = new AbortController(); this.stopped = false; }
  race(promise) {
    if (this.stopped) return Promise.reject(this.error);
    return new Promise((resolve,reject) => {
      const abort=() => reject(this.error);
      this.controller.signal.addEventListener('abort',abort,{once:true});
      Promise.resolve(promise).then(value => { this.controller.signal.removeEventListener('abort',abort); resolve(value); }, error => { this.controller.signal.removeEventListener('abort',abort); reject(error); });
    });
  }
  event(target, name) {
    return new Promise((resolve,reject) => {
      const remove=() => { target.removeEventListener(name,done); this.controller.signal.removeEventListener('abort',abort); };
      const done=() => { remove(); resolve(); }, abort=() => { remove(); reject(this.error); };
      if (this.stopped) { reject(this.error); return; }
      target.addEventListener(name,done,{once:true}); this.controller.signal.addEventListener('abort',abort,{once:true});
    });
  }
  check() { if (this.stopped) throw this.error; }
  report(state, values = {}) { try { this.notify?.({ state, transport: this.transport, ...values }); } catch {} }
  stop(error = Object.assign(new Error('Speech cancelled.'), {code:'CANCELLED'})) {
    if (this.stopped) return;
    this.stopped = true; this.error = error; this.controller.abort(error); this.report('stopped'); this.cleanup();
  }
}
export function supportsMSE() {
  return !!(globalThis.MediaSource?.isTypeSupported(MIME) && globalThis.AudioEncoder && globalThis.AudioData);
}
export class MSEPlayback extends Playback {
  constructor(audio, notify) {
    super(notify); this.transport = 'mse'; this.audio = audio || new Audio(); this.media = new MediaSource(); this.queue = Promise.resolve(); this.samples = 0; this.frames = 0; this.tail = new Float32Array(0);
    this.open = deferred(); this.ended = deferred(); this.playing = false;
    this.onOpen = () => { try { this.buffer = this.media.addSourceBuffer(MIME); this.open.resolve(); } catch (e) { this.stop(e); } };
    this.onError = () => this.stop(Object.assign(new Error('MSE audio playback failed.'), {code:'PLAYBACK_ERROR'}));
    this.onEnded = () => { this.report('ended'); this.ended.resolve(); };
    this.onPlaying = () => { this.playing = true; this.report('playing'); };
    this.onWaiting = () => this.report('buffering');
    this.onPause = () => { if (!this.stopped && !this.audio.ended) this.report('paused'); };
    this.media.addEventListener('sourceopen', this.onOpen, {once:true});
    this.audio.addEventListener('error', this.onError); this.audio.addEventListener('ended', this.onEnded); this.audio.addEventListener('playing', this.onPlaying); this.audio.addEventListener('waiting', this.onWaiting); this.audio.addEventListener('pause',this.onPause);
    this.url = URL.createObjectURL(this.media); this.audio.src = this.url;
    // Called synchronously from speak(), before any await, to preserve user activation.
    this.audio.play().catch(e => this.stop(Object.assign(e, {code:'AUTOPLAY_BLOCKED'})));
    this.report('buffering');
  }
  async start() {
    const config = {codec:'opus', sampleRate:24000, numberOfChannels:1, bitrate:64000};
    const support = await this.race(AudioEncoder.isConfigSupported(config));
    if (!support.supported) throw Object.assign(new Error('Opus encoding is unavailable.'), {code:'MSE_UNAVAILABLE'});
    await this.race(this.open.promise); this.check();
    this.encoder = new AudioEncoder({output: (chunk, metadata) => {
      try {
        const packet = new Uint8Array(chunk.byteLength); chunk.copyTo(packet);
        const parts = [];
        if (!this.header) { this.header = true; parts.push(opusHeader(metadata?.decoderConfig?.description)); }
        // Opus's first packet may have a negative timestamp due to codec lookahead.
        this.offset ??= Math.max(0, -chunk.timestamp);
        parts.push(opusFragment(packet, chunk.timestamp + this.offset));
        this.queue = this.queue.then(() => this.append(concat(...parts)));
        this.queue.catch(error => this.stop(error));
      } catch (error) { this.stop(error); }
    }, error: error => this.stop(error)});
    this.encoder.configure(config);
  }
  async update(action) {
    this.check();
    const update = new Promise((resolve, reject) => {
      const done = () => { remove(); resolve(); }, fail = () => { remove(); reject(new Error('MSE append failed.')); };
      const remove = () => { this.buffer.removeEventListener('updateend',done); this.buffer.removeEventListener('error',fail); };
      this.buffer.addEventListener('updateend',done,{once:true}); this.buffer.addEventListener('error',fail,{once:true});
      try { action(); } catch (error) { remove(); reject(error); }
    });
    await this.race(update);
  }
  async append(bytes) {
    this.check();
    if (this.audio.currentTime > 30 && this.buffer.buffered.length && this.buffer.buffered.start(0) < this.audio.currentTime - 30) await this.update(() => this.buffer.remove(0, this.audio.currentTime - 30));
    await this.update(() => this.buffer.appendBuffer(bytes));
  }
  async backpressure() {
    while (this.buffer.buffered.length && this.buffer.buffered.end(this.buffer.buffered.length-1) - this.audio.currentTime > 15) {
      await this.event(this.audio,'timeupdate'); this.check();
    }
  }
  encode(pcm) {
    const frame = new AudioData({format:'f32-planar', sampleRate:24000, numberOfFrames:480, numberOfChannels:1, timestamp:Math.round(this.frames * 1e6 / 24000), data:pcm});
    try { this.encoder.encode(frame); this.frames += 480; } finally { frame.close(); }
  }
  async write(audio, sampleRate) {
    this.check(); if (sampleRate !== 24000) throw new Error('MSE expects 24 kHz PCM.');
    this.samples += audio.length;
    const pcm = new Float32Array(this.tail.length + audio.length); pcm.set(this.tail); pcm.set(audio,this.tail.length);
    let at=0;
    for (; at+480<=pcm.length; at+=480) {
      this.encode(pcm.subarray(at,at+480));
      if (this.encoder.encodeQueueSize > 50) { await this.event(this.encoder,'dequeue'); await this.race(this.queue); await this.backpressure(); }
    }
    this.tail = pcm.slice(at);
    // Keep incomplete samples for the next sentence; flushing after each sentence
    // would add codec padding at every boundary.
    await this.race(this.queue); await this.backpressure();
  }
  async finish() {
    this.check();
    if (this.tail.length) { const frame = new Float32Array(480); frame.set(this.tail); this.encode(frame); }
    await this.race(this.encoder.flush()); await this.race(this.queue); this.check();
    this.media.endOfStream();
    await this.race(this.ended.promise);
  }
  cleanup() {
    if (this.encoder?.state !== 'closed') this.encoder?.close();
    this.audio.pause(); this.audio.removeEventListener('error',this.onError); this.audio.removeEventListener('ended',this.onEnded); this.audio.removeEventListener('playing',this.onPlaying); this.audio.removeEventListener('waiting',this.onWaiting); this.audio.removeEventListener('pause',this.onPause); this.media.removeEventListener('sourceopen',this.onOpen);
    if (this.audio.src === this.url) { this.audio.removeAttribute('src'); this.audio.load(); }
    URL.revokeObjectURL(this.url);
  }
}
export class PCMPlayback extends Playback {
  constructor(context, notify) { super(notify); this.transport='web-audio'; this.context=context; this.sources=new Set(); this.end=context.currentTime; this.samples=0; }
  async start() { await this.race(this.context.resume()); this.report('buffering'); }
  async write(audio, sampleRate) {
    this.check();
    while (this.end - this.context.currentTime > 15) await this.race(Promise.race([...this.sources].map(s => s.done.promise)));
    this.check();
    const buffer = this.context.createBuffer(1,audio.length,sampleRate); buffer.copyToChannel(audio,0);
    const source = this.context.createBufferSource(); source.buffer=buffer; source.connect(this.context.destination); source.done=deferred();
    source.onended=() => { this.sources.delete(source); source.disconnect(); source.done.resolve(); };
    this.sources.add(source); this.end=Math.max(this.end,this.context.currentTime+0.02); source.start(this.end); this.end+=buffer.duration; this.samples+=audio.length;
    this.report('playing');
  }
  async finish() { await this.race(Promise.all([...this.sources].map(s => s.done.promise))); this.report('ended'); }
  cleanup() { for (const source of this.sources) { try { source.stop(); source.disconnect(); } catch {} } this.sources.clear(); }
}
