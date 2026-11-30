// Copyright 2026 feworker and contributors. SPDX-License-Identifier: Apache-2.0
// Browser SDK adaptation; upstream model and phonemizer authorship is preserved in NOTICE.
import { MSEPlayback, PCMPlayback, supportsMSE } from "./playback.js";
/* __WORKER_SOURCE__ is bundled at build time; no runtime script imports. */
const WORKER_SOURCE = __WORKER_SOURCE__;

export class TinyVocaError extends Error {
  constructor(message, code) { super(message); this.name = "TinyVocaError"; this.code = code; }
}

export class TinyVocaClient {
  constructor({ onStateChange } = {}) {
    this.state = "idle";
    this.onStateChange = onStateChange;
    this.pending = new Map();
    this.serial = 0;
    this.generation = 0;
    this.voices = [];
    this.sampleRate = 24000;
  }
  _state(value) { this.state = value; try { this.onStateChange?.(value); } catch {} }
  _assert() { if (this.state === "disposed") throw new TinyVocaError("SDK has been disposed.", "DISPOSED"); }
  _spawn() {
    this.workerUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
    this.worker = new Worker(this.workerUrl);
    this.worker.onmessage = async ({ data }) => {
      const request = this.pending.get(data.id);
      if (!request) return;
      if (data.type === "chunk") {
        try { await request.onChunk?.(data); if (this.pending.has(data.id)) this.worker?.postMessage({ type: "continue", id: data.id, index: data.index }); }
        catch (error) { this._terminate(error); }
        return;
      }
      if (data.type === "progress") { try { request.onProgress?.({ completed: data.completed, total: data.total }); } catch {} return; }
      this.pending.delete(data.id);
      if (data.type === "error") request.reject(new TinyVocaError(data.message, data.code));
      else request.resolve(data);
    };
    this.worker.onerror = (event) => {
      const error = new TinyVocaError(event.message || "Worker failed to start. Allow blob: workers in your CSP.", "WORKER_ERROR");
      this._terminate(error); this._state("error");
    };
  }
  _request(type, payload, onProgress, onChunk) {
    const id = ++this.serial;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress, onChunk });
      try { this.worker.postMessage({ id, type, ...payload }); }
      catch (error) { this.pending.delete(id); reject(error); }
    });
  }
  _terminate(reason) {
    this.worker?.terminate(); this.worker = null;
    if (this.workerUrl) URL.revokeObjectURL(this.workerUrl);
    this.workerUrl = null;
    for (const request of this.pending.values()) request.reject(reason);
    this.pending.clear();
  }
  async load(source) {
    this._assert();
    if (["loading", "synthesizing", "speaking"].includes(this.state) || this.playback) throw new TinyVocaError("SDK is busy.", "BUSY");
    this._state("loading");
    const generation = ++this.generation;
    try {
      let bytes;
      if (source instanceof Blob) bytes = await source.arrayBuffer();
      else if (source instanceof ArrayBuffer) bytes = source.slice(0);
      else if (ArrayBuffer.isView(source)) bytes = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
      else if (typeof source === "string" || source instanceof URL) {
        const response = await fetch(source);
        if (!response.ok) throw new TinyVocaError(`Model request failed: HTTP ${response.status}`, "MODEL_FETCH");
        bytes = await response.arrayBuffer();
      } else throw new TinyVocaError("Pass a model ArrayBuffer, Uint8Array, Blob or explicit URL.", "INVALID_MODEL");
      this._assert();
      if (generation !== this.generation) throw new TinyVocaError("Loading cancelled.", "CANCELLED");
      const view = new DataView(bytes);
      if (bytes.byteLength < 24 || view.getUint32(0, true) !== 0x46554747) throw new TinyVocaError("Invalid GGUF model.", "INVALID_MODEL");
      this._terminate(new TinyVocaError("Model replaced.", "CANCELLED"));
      this.modelBytes = bytes;
      this._spawn();
      const info = await this._request("load", { buffer: bytes });
      this.voices = info.voices; this.sampleRate = info.sampleRate;
      this._state("ready");
      return { voices: [...this.voices], sampleRate: this.sampleRate, modelBytes: bytes.byteLength };
    } catch (error) { if (this.state !== "disposed" && error.code !== "CANCELLED") this._state("error"); throw error; }
  }
  async _synthesize(text, { voice, speed = 1, pitchShift = 0, pitchRange = 1, onProgress, signal, onChunk, stream = false } = {}) {
    this._assert();
    if (this.state === "synthesizing" || this.state === "loading" || this.state === "speaking") throw new TinyVocaError("SDK is busy.", "BUSY");
    if (!this.modelBytes || this.state !== "ready") throw new TinyVocaError("Load the model first.", "NOT_READY");
    if (typeof text !== "string" || !text.trim()) throw new TinyVocaError("Enter English text.", "EMPTY_TEXT");
    voice ??= this.voices.includes("M2") ? "M2" : this.voices[0];
    if (!this.voices.includes(voice)) throw new TinyVocaError(`Unknown voice ${JSON.stringify(voice)}. Available voices: ${this.voices.join(", ")}.`, "INVALID_VOICE");
    if (!Number.isFinite(speed) || speed < 0.25 || speed > 4 || !Number.isFinite(pitchShift) || !Number.isFinite(pitchRange) || pitchRange < 0 || pitchRange > 3) {
      throw new TinyVocaError("Invalid speed or pitch options.", "INVALID_OPTIONS");
    }
    if (signal?.aborted) throw new TinyVocaError("Synthesis cancelled.", "CANCELLED");
    const cancel = () => this.cancel();
    signal?.addEventListener("abort", cancel, { once: true });
    this._state("synthesizing");
    try {
      if (!this.worker) {
        this._spawn();
        await this._request("load", { buffer: this.modelBytes });
      }
      const result = await this._request("synthesize", { text, stream, options: { voice, speed, pitchShift, pitchRange } }, onProgress, onChunk);
      this._state(this.playback ? "speaking" : "ready");
      if (stream) return Object.freeze({ sampleRate: result.sampleRate, duration: result.duration, elapsedMs: result.elapsedMs, sentenceCount: result.sentenceCount });
      return Object.freeze({ audio: result.audio, sampleRate: result.sampleRate, duration: result.duration,
        elapsedMs: result.elapsedMs, sentenceCount: result.sentenceCount,
        toWav: () => encodeWav(result.audio, result.sampleRate) });
    } catch (error) { if (this.state !== "disposed" && error.code !== "CANCELLED") this._state("ready"); throw error; }
    finally { signal?.removeEventListener("abort", cancel); }
  }
  synthesize(text, options = {}) {
    if (this.playback) return Promise.reject(new TinyVocaError("SDK is busy.", "BUSY"));
    return this._synthesize(text, options);
  }
  async speak(text, { audio, transport = "auto", onPlayback, onChunk, ...options } = {}) {
    this._assert();
    if (this.state !== "ready" || this.playback) throw new TinyVocaError("Load the model and finish the current job first.", this.playback || ["loading","synthesizing","speaking"].includes(this.state) ? "BUSY" : "NOT_READY");
    if (typeof text !== "string" || !text.trim()) throw new TinyVocaError("Enter English text.", "EMPTY_TEXT");
    if (options.signal?.aborted) throw new TinyVocaError("Speech cancelled.", "CANCELLED");
    if (!["auto", "mse", "web-audio"].includes(transport)) throw new TinyVocaError("Invalid playback transport.", "INVALID_OPTIONS");
    const mse = transport === "mse" || transport === "auto" && supportsMSE();
    if (mse && !supportsMSE()) throw new TinyVocaError("MSE with WebCodecs Opus is unavailable. Use web-audio.", "MSE_UNAVAILABLE");
    if (!mse) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) throw new TinyVocaError("Web Audio is unavailable.", "AUDIO_UNAVAILABLE");
      this.context ||= new Context();
    }
    const player = this.playback = mse ? new MSEPlayback(audio, onPlayback) : new PCMPlayback(this.context, onPlayback);
    const cancel = () => this.cancel();
    options.signal?.addEventListener("abort",cancel,{once:true});
    const generation = this.generation;
    // Both playback transports unlock audio within the caller's click handler.
    const starting = player.start();
    starting.catch(error => { if (this.playback === player) { this._terminate(error); player.stop(error); } });
    try {
      const result = await this._synthesize(text, { ...options, stream:true, onChunk: async chunk => {
        await starting; await player.write(chunk.audio,chunk.sampleRate);
        onChunk?.({ audio:chunk.audio, sampleRate:chunk.sampleRate, index:chunk.index, total:chunk.total });
      } });
      await starting; await player.finish();
      return Object.freeze({ ...result, transport:player.transport });
    } catch (error) { player.stop(error); throw error; }
    finally {
      options.signal?.removeEventListener("abort",cancel);
      player.cleanup();
      if (this.playback === player) { this.playback=null; if (this.state !== "disposed" && generation === this.generation) this._state("ready"); }
    }
  }
  cancel() {
    if (this.state === "disposed") return;
    this.generation++;
    this._terminate(new TinyVocaError("Synthesis cancelled.", "CANCELLED"));
    this._stopAudio();
    this._state(this.modelBytes ? "ready" : "idle");
  }
  async resumeAudio() {
    this._assert();
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new TinyVocaError("Web Audio is unavailable.", "AUDIO_UNAVAILABLE");
    this.context ||= new Context();
    await this.context.resume();
  }
  async play(result) {
    await this.resumeAudio();
    this.stop();
    const sound = this.context.createBuffer(1, result.audio.length, result.sampleRate);
    sound.copyToChannel(result.audio, 0);
    this.source = this.context.createBufferSource();
    this.source.buffer = sound; this.source.connect(this.context.destination); this.source.start();
  }
  stop() { if (this.playback) this.cancel(); else this._stopAudio(); }
  _stopAudio(reason) {
    this.playback?.stop(reason);
    try { this.source?.stop(); } catch {} this.source = null;
  }
  dispose() {
    this.generation++;
    this._terminate(new TinyVocaError("SDK has been disposed.", "DISPOSED"));
    this._stopAudio(new TinyVocaError("SDK has been disposed.", "DISPOSED")); this.context?.close().catch(() => {}); this.context = null;
    this.modelBytes = null; this._state("disposed");
  }
}

export function encodeWav(audio, sampleRate = 24000) {
  const view = new DataView(new ArrayBuffer(44 + 2 * audio.length));
  const label = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  label(0, "RIFF"); view.setUint32(4, 36 + 2 * audio.length, true); label(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); label(36, "data"); view.setUint32(40, audio.length * 2, true);
  audio.forEach((sample, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true));
  return new Blob([view.buffer], { type: "audio/wav" });
}
