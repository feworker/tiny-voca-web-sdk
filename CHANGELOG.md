# Changelog

## Unreleased

- F3 candidate v2: targeted articulation data and 700-step follow-up; original six-sentence JS ASR benchmark improves from 5/6 to 6/6. User accepted v2 listening quality with clarity below F2; broader production validation remains pending.

- Custom-model speaker names in TypeScript and model-aware default voice selection.
- Unknown-voice errors list available speakers; cancellation recovery tested with custom metadata.
- F3 Qwen reference auditions and integration guide; separate FP32 F3 candidate GGUF with provenance; articulation acceptance pending.

## 0.1.0 — 2026-11-28

First public release, with thanks to n4ze3m/tiny-voca and n4ze3m/dizione.

- Independent browser SDK and self-contained offline interface.
- `speak()` directly plays text through MSE/WebCodecs Opus or Web Audio.
- Sentence streaming, playback backpressure, cancellation, pause/resume for MSE, and replay recovery.
- Explicit model inputs, F2/M2 voices, speed and pitch controls, typed API, and no implicit network fallback.
- Vendored source provenance, bundled pinned GGUF, license notices, reproducible builds, and six integration tests.

Known limits: English only; sentence-level first-audio latency; MSE/WebCodecs support varies by browser and origin. File-origin and all-browser compatibility are not claimed.
