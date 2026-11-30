# F3 articulation follow-up

The first candidate remains unchanged while a follow-up is tested. 54 project-authored
sentences target consonants, contrasting numbers, times, polite requests and connected
speech. Split: 40 training / 6 validation / 8 test. Scripts are in
`articulation-v2-scripts.jsonl`. The original six SDK comparison sentences are not
added to training, preserving that benchmark.

Teacher generation uses the same approved English F3 reference, Qwen3-TTS Base
MLX 4-bit, 24 kHz. ASR screening excludes mismatched recordings before annotation.
New clips are combined with the original passing dataset, not substituted for it.
The follow-up initializes from the F3-only first candidate, with a lower learning
rate and short critic warmup/GAN phase. Original F2/M2 and candidate v1 remain
available unchanged. V2 is only promoted if held-out and original SDK benchmark
results improve without new obvious artifacts; listening approval remains pending.

ASR errors on weak forms may be ambiguous (for example “a” vs “the”); do not infer
that any score change establishes consonant clarity or a native English accent.

## Result

53/54 new teacher clips passed screening; one was excluded. Combined sets contain
145 train / 15 validation / 14 test clips. Follow-up completed 700 steps. Limited
PyTorch evaluation: test and novel WER 0%; validation mean WER 2.56%; test duration
ratio 0.954. Actual JS SDK benchmark: F2 and F3 both 6/6 zero WER, improving F3
from 5/6. Results are in `articulation-check-v2.jsonl`. This is not proof of native
articulation, timbre similarity or absence of metallic sound. Listening acceptance
and production status remain false. The original F2/M2 file is unchanged. The
first candidate remains recoverable at commit `be90db6`; the new F3 candidate
hash and checkpoint ancestry are recorded in `models/F3.json`.
