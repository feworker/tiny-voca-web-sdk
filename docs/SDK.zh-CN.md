# Tiny-voca Web SDK

离线浏览器英语 TTS：输入文本，直接播放语音。SDK 无运行时 npm 依赖、云服务、API Key 或服务器推理。
模型、发音词典与推理都在设备内，Worker 分段计算，播放与推理并行。

## 独立文件

- `tiny-voca-offline.html`：约 11 MB，内嵌模型、SDK、Worker、UI；输入文本点击“朗读文本”即可播放，支持停止、语速、音高、两种声音。无生成文件或下载流程。
- `tiny-voca.esm.js`：ES 模块 SDK，Worker 已内嵌。
- `tiny-voca.js`：经典脚本，导出 `TinyVocaWeb`。
- `tiny-voca.d.ts`：TypeScript 接口。
- `tiny-voca.gguf`：7,988,384 字节模型与发音数据。
- `VERIFICATION.md`、`LICENSE`、`NOTICE`、`licenses/`：验证记录、来源与许可。

发布目录可独立使用，不需要 tiny-voca 源仓库、Node 或框架。Node/React/Tailwind 等仅用于开发构建。
模型当前仅支持英文；F2 女声、M2 男声；模型输出 24 kHz 单声道 PCM。

## 直接播放文本

```js
import { TinyVocaClient } from './tiny-voca.esm.js';

const tts = new TinyVocaClient();
await tts.load(modelBytes); // Uint8Array / ArrayBuffer / File / Blob

const audio = document.querySelector('audio');
const controller = new AbortController();

// 必须在用户点击事件内调用，以获得浏览器播放许可。
button.onclick = async () => {
  const summary = await tts.speak('Hello! This works offline.', {
    audio,
    transport: 'mse',
    voice: 'F2',
    speed: 0.8,
    signal: controller.signal,
    onPlayback: ({ state, transport }) => console.log(state, transport),
    onProgress: ({ completed, total }) => console.log(completed, total),
  });
  console.log(summary.duration, summary.sentenceCount);
};
stopButton.onclick = () => tts.cancel();
// controller.abort() 或 tts.stop() 也会停止朗读。
// 应用关闭时 tts.dispose()。
```

不需要 `toWav()`、音频文件、下载或先合成整段再播放。
MSE 路径使用 `URL.createObjectURL(MediaSource)` 连接 audio；这是媒体流对象的引用，不是 WAV 或完整音频文件。
`speak()` 在播放结束时返回元信息，不返回完整 PCM 数组。

## 播放链路

**MSE**：文本 → Worker 句段推理 → PCM → 浏览器 WebCodecs Opus 编码 → 内存 WebM 分片 → MSE SourceBuffer → audio。

MSE 不能普遍直接接收原始 PCM。本 SDK 使用浏览器原生 Opus 编码器，内置轻量 WebM 分片封装，不下载编码库、WASM 或编解码服务。
音频首次输出以一个句段为单位，不是模型内部每一帧的实时推理。长文本会按句段依次播放；首句计算前会有等待，慢设备可能出现缓冲停顿。
Worker 与播放器使用确认消息施加背压；前方缓冲超过约 15 秒时暂停继续投递，MSE 删除超过 30 秒前的已播放缓冲。
单个句段、浏览器编解码器与 MSE 自身仍需要内存，不能把模型文件大小当作运行内存。

**Web Audio**：选择 `transport: 'web-audio'`，PCM 直接通过 AudioBufferSourceNode 播放，没有编码或文件过程。
其停止由 SDK 控制，不使用 audio 元素的原生暂停控件。

**自动选择**：默认 `transport: 'auto'`。存在 MSE WebM/Opus、AudioEncoder、AudioData 时选择 MSE，否则使用 Web Audio。
运行中发生编码/解码失败会报错，不会自动重播导致重复声音；调用方可改用 Web Audio。
原型默认选择 MSE，可在声音设置中显式切换。

## 兼容性与离线

基础环境：ES2022、Web Worker、Blob Worker、DecompressionStream；Web Audio 播放需要 AudioContext。
MSE 路径还需 `MediaSource.isTypeSupported('audio/webm; codecs="opus"')`、WebCodecs AudioEncoder/AudioData，以及 Opus 编码支持。
WebCodecs 通常要求安全上下文，建议 HTTPS 或 localhost。不能假定所有 Safari/Firefox、file-origin 或企业浏览器都支持这条链路。
已在当前 Chromium 浏览器 HTTP localhost 下验证 MSE 自动播放、真实解码、分段播放、停止与重播。

单文件 HTML 内嵌所有资源，CSP 禁止网络连接。设计可直接本地打开；自动浏览器审批拒绝 file:// 导航，因此双击文件模式未实测。
浏览器允许本地 Blob Worker/WebCodecs 时可运行；若 MSE 不可用可选择 Web Audio。实际浏览器策略以运行结果为准。
HTTP 静态预览服务只传递这个文件，完全不参与模型推理、语音编码或播放。断开外网可继续使用。

宿主 CSP 需 `worker-src blob:` 和 `media-src blob:`。
SDK 仅在调用方显式向 `load()` 传 URL 时联网；传本地字节可配合 `connect-src 'none'`。
不上传文本，不提供隐式远程下载、Service Worker 或缓存策略。

## API

| 方法 | 行为 |
|---|---|
| `load(source)` | 加载字节、Blob/File 或显式 URL；返回声音、采样率、模型大小 |
| `speak(text, options)` | 按句段推理并直接播放；直到播放结束才 resolve |
| `cancel()` / `stop()` | 停止流式朗读及推理；保留模型字节，下一次恢复 Worker |
| `dispose()` | 终止任务，释放 Worker、模型、播放器和 AudioContext |
| `synthesize(text, options)` | 保留的低层接口，返回完整 PCM，适用于需要自行处理音频的应用 |
| `resumeAudio()` / `play(clip)` | 保留的 Web Audio 整段播放接口 |
| `encodeWav()` / `clip.toWav()` | 可选兼容导出工具；直接朗读与原型均不调用 |

参数：`voice: 'M2' | 'F2'`、`speed: 0.25–4`、`pitchShift`（log F0，约 0.058 为一半音）、`pitchRange: 0–3`、`signal`、`onProgress`。
朗读额外参数：`audio`（可选 audio 元素）、`transport: 'auto' | 'mse' | 'web-audio'`、`onPlayback`、`onChunk`。
`onChunk` 是当前句段的 PCM/采样率/从 0 起的 index/total，可用于波形显示；SDK 不会汇总这些数组。
回调避免重计算，应用自己保存所有 chunk 会增加内存。
返回 `duration`（原始 PCM 时长）、`sampleRate`、`sentenceCount`、`elapsedMs`（推理与流式排队耗时，含背压等待）、`transport`。
Opus 最后一个编码帧可能填充不到 20 ms 的静音，播放时长与原始 PCM 可能略有差异。

同一实例只允许一个推理/朗读任务。状态：idle → loading → ready → synthesizing → speaking → ready，最终 disposed。
播放期间暂停 audio 会让 speak 的 Promise 保持 pending，恢复播放后继续；cancel 可终止。
错误代码包括 BUSY、CANCELLED、DISPOSED、NOT_READY、INVALID_MODEL、MODEL_FETCH、EMPTY_TEXT、INVALID_VOICE、INVALID_OPTIONS、NO_ENGLISH、WORKER_ERROR、INFERENCE_ERROR、AUDIO_UNAVAILABLE、MSE_UNAVAILABLE、PLAYBACK_ERROR、AUTOPLAY_BLOCKED。
单句模型帧数有上限，超长句或很慢语速可能触发 INFERENCE_ERROR，应缩短句子。

## 开发构建

本仓库内含固定版本的 vendor/ 推理代码和 models/ 模型，源码与发布目录均独立。

```bash
npm install
npm run typecheck
npm run build
npm test
```

上游：https://github.com/n4ze3m/tiny-voca ，发音工具：https://github.com/n4ze3m/dizione 。
保留 Apache-2.0 和词典许可。未重新训练模型；新增浏览器 SDK、流式 Worker、MSE/Web Audio 播放及独立 UI。
