# F3 — original soft adult female voice

## Status

The user approved these **Qwen Base** English auditions. A separately trained F3 candidate is now in `models/tiny-voca-f3.gguf`.
Candidate v2 improves the original six-sentence ASR benchmark to 6/6.
The user accepted its current listening quality with a clarity limitation; see `models/F3.json`. The bundled offline model remains
F2/M2. These audio files are playback references, not an offline synthesis engine themselves,
not a voice embedding, and not recordings of a real person.

- [Friends' conversation](chat.mp3)
- [Reassurance](care.mp3)
- [Coffee order](coffee.mp3)

Character: soft, clear, warm lower-middle register, lightly breathy and restrained.
Generated using `mlx-community/Qwen3-TTS-12Hz-1.7B-Base-4bit` from an original
VoiceDesign Chinese reference. `reference.json` contains the exact reference
transcript and description; it does not contain model weights. All roles in each
clip use the same voice. Original generation recipes and Chinese reference audio
are in the local training checkout's `data/F3/` directory, not this SDK's assets.
Preserve Qwen model licensing/provenance if redistributing generated artifacts.

## Integrating trained F3 weights

1. Select a natural English reference and generate diverse English recordings.
2. Review pronunciation, connected speech, weak forms and speaker consistency.
3. Train and validate a tiny-voca F3 model. ASR correctness alone is not a listening
   quality gate; reject metallic, robotic or stiff outputs.
4. Export the speech weights to the tiny-voca GGUF schema and include the dizione
   dictionary/tables required by `fromGGUF`. A PyTorch `.pt`, ONNX file or WAV is
   not accepted by this SDK's GGUF loader.
5. Load the trained file explicitly. The model metadata must actually include F3:

```js
import { TinyVocaClient } from './tiny-voca.esm.js';
const tts = new TinyVocaClient();
const info = await tts.load(f3ModelFile); // File/Blob/GGUF bytes, supplied by caller
if (!info.voices.includes('F3')) {
  tts.dispose();
  throw new Error('This model does not contain trained F3 weights.');
}
// Invoke inside a user gesture for playback permission.
await tts.speak('Would you like regular milk or oat milk?', {
  voice: 'F3', transport: 'web-audio',
});
```

The release package includes `tiny-voca-f3.gguf` separately; load it explicitly.
It is FP32 to avoid additional quantization loss. The original offline page
continues embedding only the original F2/M2 model.

The SDK accepts arbitrary speaker names and falls back to the first model voice
when M2 is absent. It never invents a voice or routes an unknown name to F2/M2.
The default standalone page still uses the checked upstream model and F2/M2 UI;
this change does not silently add F3 to that page or require cloud inference.

Keep custom weights separate from `models/tiny-voca.gguf` and `UPSTREAM.json` until
their provenance and quality are verified. The upstream verification task must
continue to pass. F3 offline synthesis is available as a separate candidate model; naturalness and
articulation acceptance remain pending.

## Articulation gate and remaining work

`node scripts/check-f3.mjs /tmp/f3-check` generates six same-text F2/F3 WAV pairs
using the actual JavaScript engine, not PyTorch. Recorded ASR results are in
`articulation-check.jsonl`: F2 6/6 zero WER; F3 5/6 zero WER, with a 9.1% WER
on a time-expression sentence in v1. V2 now scores 6/6 zero WER on that same
benchmark; see `articulation-check-v2.jsonl` and `articulation-v2-plan.md`. This supports the user's clarity concern; zero
WER on other sentences does not prove clear consonants or natural pronunciation.

Completed: isolated training pilot, FP32 GGUF export with pinned dictionary,
custom-voice types/defaults, actual SDK synthesis/recovery/model-switch tests,
separate release asset, provenance and original-model hash verification.

Not completed: F2-level articulation/listening acceptance, multi-hour diverse
training data, targeted consonant/number/time evaluation, and manual browser
listening acceptance. The standalone interface intentionally remains unchanged;
applications can load the F3 file via the SDK. Do not publish a quality-approved
F3 release until these gates pass. Future training should review the teacher's
consonants and exact transcripts, expand phonetic coverage, and evaluate held-out
minimal pairs and number/time expressions rather than adjusting global speed.

Export reproducibility (trusted local checkpoint only):

```sh
python scripts/export-f3.py --checkpoint /path/to/F3/inference.pt --output /tmp/f3-payload
node scripts/export-f3.mjs /tmp/f3-payload models/tiny-voca-f3.gguf
npm run check
npm run release:assets
```

Training checkpoint SHA-256 and pilot details are recorded in `models/F3.json`.
The Python exporter requires a development Python environment with torch/numpy;
ordinary SDK builds and runtime do not require Python or PyTorch.

## Qualified listening acceptance

On 2026-11-30 the user accepted candidate v2 with the feedback “相对差点，但还能接受”
(slightly worse, but acceptable). It may be offered as a separate optional F3
model. This is not a claim of F2-equivalent clarity or universal production
validation. The original F2/M2 model and default page remain unchanged. Broader
browser listening checks and larger-data quality work remain outstanding.
