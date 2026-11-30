// Copyright 2026 feworker and contributors. SPDX-License-Identifier: Apache-2.0
// Browser SDK adaptation; upstream model and phonemizer authorship is preserved in NOTICE.
export type SDKState = "idle" | "loading" | "ready" | "synthesizing" | "speaking" | "error" | "disposed";
export interface SynthesisResult {
  audio: Float32Array; sampleRate: number; duration: number; elapsedMs: number; sentenceCount: number; toWav(): Blob;
}
export interface SynthesisOptions {
  /* Speaker name from load().voices; custom models may include F3. */
  voice?: string; speed?: number; pitchShift?: number; pitchRange?: number;
  signal?: AbortSignal; onProgress?: (value: { completed: number; total: number }) => void;
}
export interface PlaybackEvent { state: "buffering" | "playing" | "paused" | "ended" | "stopped"; transport: "mse" | "web-audio"; }
export interface SpeechResult { sampleRate: number; duration: number; elapsedMs: number; sentenceCount: number; transport: "mse" | "web-audio"; }
export interface SpeakOptions extends SynthesisOptions {
  audio?: HTMLAudioElement; transport?: "auto" | "mse" | "web-audio";
  onPlayback?: (event: PlaybackEvent) => void;
  onChunk?: (chunk: { audio: Float32Array; sampleRate: number; index: number; total: number }) => void;
}
export class TinyVocaError extends Error { constructor(message: string, code: string); code: string; }
export class TinyVocaClient {
  constructor(options?: { onStateChange?: (state: SDKState) => void });
  state: SDKState; voices: string[]; sampleRate: number;
  load(model: ArrayBuffer | ArrayBufferView | Blob | string | URL): Promise<{ voices: string[]; sampleRate: number; modelBytes: number }>;
  speak(text: string, options?: SpeakOptions): Promise<SpeechResult>;
  synthesize(text: string, options?: SynthesisOptions): Promise<SynthesisResult>;
  cancel(): void; resumeAudio(): Promise<void>; play(result: SynthesisResult): Promise<void>; stop(): void; dispose(): void;
}
export function encodeWav(audio: Float32Array, sampleRate?: number): Blob;
