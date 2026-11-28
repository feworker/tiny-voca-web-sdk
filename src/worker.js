// Copyright 2026 feworker and contributors. SPDX-License-Identifier: Apache-2.0
// Browser SDK adaptation; upstream model and phonemizer authorship is preserved in NOTICE.
import { readGGUF, TinyVoca } from "../vendor/tiny-voca/tiny-voca.js";
import { fromGGUF } from "../vendor/tiny-voca/dizione/engine.js";
import { utterancesOf, limited } from "../vendor/tiny-voca/text.js";

let engine;
let continuation;
self.onmessage = async ({ data }) => {
  const { id, type } = data;
  if (type === "continue") { if (continuation?.id === id && continuation.index === data.index) { continuation.resolve(); continuation=null; } return; }
  try {
    if (type === "load") {
      const file = readGGUF(data.buffer);
      engine = { voca: new TinyVoca(file), phonemizer: await fromGGUF(file) };
      self.postMessage({ id, type: "ready", voices: engine.voca.voices, sampleRate: engine.voca.config.sample_rate });
      return;
    }
    if (type !== "synthesize" || !engine) throw new Error("Model is not ready.");
    const { voca, phonemizer } = engine;
    const started = performance.now();
    const utterances = utterancesOf(data.text, phonemizer, voca.config.max_tokens - 12);
    if (!utterances.length) throw Object.assign(new Error("The text contains no pronounceable English."), { code: "NO_ENGLISH" });
    const chunks = [];
    let sampleCount = 0;
    for (const [index, { ids, stress }] of utterances.entries()) {
      const { audio } = voca.synthesize(ids, stress, { ...data.options, seed: index });
      sampleCount += audio.length;
      if (data.stream) {
        const pcm = limited(audio);
        await new Promise(resolve => {
          continuation = { id, index, resolve };
          self.postMessage({ id, type: "chunk", audio: pcm, sampleRate: voca.config.sample_rate, index, total: utterances.length }, [pcm.buffer]);
        });
      } else chunks.push(audio);
      self.postMessage({ id, type: "progress", completed: index + 1, total: utterances.length });
      await new Promise((done) => setTimeout(done, 0));
    }
    if (data.stream) {
      self.postMessage({ id, type: "result", sampleRate: voca.config.sample_rate, duration: sampleCount / voca.config.sample_rate, sentenceCount: utterances.length, elapsedMs: performance.now() - started });
      return;
    }
    const whole = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    chunks.reduce((at, chunk) => (whole.set(chunk, at), at + chunk.length), 0);
    const audio = limited(whole);
    self.postMessage({ id, type: "result", audio, sampleRate: voca.config.sample_rate,
      duration: audio.length / voca.config.sample_rate, sentenceCount: chunks.length, elapsedMs: performance.now() - started }, [audio.buffer]);
  } catch (error) { self.postMessage({ id, type: "error", message: error.message, code: error.code || "INFERENCE_ERROR" }); }
};
