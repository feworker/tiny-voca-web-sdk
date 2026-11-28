// Copyright 2026 feworker and contributors. SPDX-License-Identifier: Apache-2.0
// Browser SDK adaptation; upstream model and phonemizer authorship is preserved in NOTICE.
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AudioLines, Check, CircleAlert, CircleCheck, Code2, Play, Globe, HardDrive, Headphones, Loader2, Monitor, Moon, ShieldCheck, Square, Sun } from "lucide-react";
import { TinyVocaClient, type SDKState, type SpeechResult, type PlaybackEvent } from "./sdk.js";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { VoicePicker } from "./ui/voice-picker";
import { cn } from "./ui/utils";

const copy = {
  accent: "美式英语", playing: "正在朗读", paused: "朗读已暂停，点击播放器继续", buffering: "正在准备下一段声音", mse: "MSE · Opus", webAudio: "Web Audio · PCM", mseError: "当前浏览器不支持 MSE / Opus，请选择 Web Audio 播放。", autoplayError: "浏览器阻止了播放，请再次点击朗读。", playbackMode: "播放方式", activeAudio: "语音正在直接播放", transportHelp: "MSE 使用浏览器内 Opus 编码，Web Audio 直接播放 PCM。", appearance: "外观", audio: "即时朗读", audioEmpty: "准备好听一听了吗", audioHelp: "输入英文并点击朗读，语音会直接播放。", audioReady: "本次朗读已结束", brand: "浏览器语音", cancel: "停止朗读", cancelled: "朗读已停止，可以修改文本后重新播放。", chars: "{count} 个字符", clear: "清空", code: "接入代码", codeHelp: "把 SDK 和模型放入自己的应用，全部推理在浏览器内完成。", copy: "复制代码", copied: "已复制", copyError: "请直接选择并复制代码。", dark: "深色", download: "下载 WAV", elapsed: "合成耗时", englishOnly: "当前模型只支持英文，请输入可朗读的英文内容。", error: "朗读失败，请重试或缩短文本。", female: "女声", generate: "朗读文本", generation: "文本朗读", generating: "正在准备第 {completed} / {total} 段", heading: "让文字拥有声音", intro: "输入英文，选择声音，边合成边播放。", light: "浅色", local: "浏览器内运行", localHelp: "文本与语音始终留在当前设备。", loading: "正在准备声音", loaded: "声音已就绪", loadError: "模型加载失败，请检查浏览器兼容性后重试。", male: "男声", model: "内嵌模型", offline: "无需联网", options: "声音设置", pitch: "音高", pitchHelp: "降低或提高声音的音高", progress: "合成进度", reset: "恢复默认", retry: "重新加载", seconds: "{value} 秒", sentences: "段落数", speed: "语速", speedHelp: "调整发音时长，保留自然音高", system: "跟随系统", text: "朗读文本", textHelp: "支持英文句子和段落，标点会影响停顿。", placeholder: "输入需要朗读的英文…", hint: "可用短句开始，再逐步增加文本长度。", title: "浏览器语音 · Tiny-voca", travel: "旅行沟通", daily: "日常对话", work: "工作沟通", preset: "选择内容", voice: "声音", voices: "两种声音", worker: "后台计算", workerHelp: "朗读期间，仍可正常使用页面。", sdk: "SDK 接入", sdkTitle: "把语音能力带进你的应用", sdkIntro: "加载模型后调用 speak()，语音直接从浏览器播放。", spec: "接口约定", modelInput: "加载模型", modelInputHelp: "支持 ArrayBuffer、Uint8Array、Blob 和显式 URL。离线使用时传入本地字节。", result: "直接播放", resultHelp: "speak() 按句段输出并播放，Promise 在朗读结束后返回时长与播放方式。", cancellation: "取消任务", cancellationHelp: "支持 AbortSignal 或 cancel()，同时停止声音与后台计算；下次朗读自动恢复。", lifecycle: "释放资源", lifecycleHelp: "调用 dispose() 释放 Worker、模型和播放资源。", compatibility: "浏览器要求", compatibilityHelp: "MSE 播放需要 WebCodecs Opus 与 WebM 支持；也可选择 Web Audio 直接播放。", version: "版本 0.1", footer: "Tiny-voca · 英语语音合成", privacy: "设备内处理", wav: "分段播放", file: "实时语音播放", semitones: "{value} 半音", loadedSize: "{value} MB", speedValue: "{value} 倍", duration: "音频时长", unavailable: "声音未就绪"
} as const;
type Key = keyof typeof copy;
const t = (key: Key, values: Record<string, string | number> = {}) => String(copy[key]).replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ""));
const nf = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const presets = { daily: "The weather is nice today, and I feel very relaxed. What are your plans for the weekend?", travel: "Could you tell me where the nearest station is? I would like a return ticket, please.", work: "Thank you for your message. I will review the document and send you my feedback tomorrow." };
const integration = `import { TinyVocaClient } from './tiny-voca.esm.js';

const tts = new TinyVocaClient();
await tts.load(modelBytes); // Uint8Array / Blob
const controller = new AbortController();

// 在用户点击事件中调用，启用浏览器音频播放。
button.onclick = async () => {
  await tts.speak('Hello, world!', {
    audio, // 页面上的 <audio> 元素
    transport: 'mse',
    voice: 'M2',
    speed: 0.9,
    signal: controller.signal,
    onProgress: ({ completed, total }) => {},
  });
};
// tts.cancel();   tts.dispose();`;
function modelBytes() {
  const encoded = document.getElementById("tiny-voca-model")!.textContent!.trim();
  const binary = atob(encoded), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function savedTheme() { try { const mode = localStorage.getItem("tiny-voca-web.theme"); return ["light", "dark", "system"].includes(mode || "") ? mode! : "system"; } catch { return "system"; } }
function Waveform({ result }: { result: { audio: Float32Array } }) {
  const segments: string[] = [], stride = Math.max(1, Math.floor(result.audio.length / 175));
  for (let i = 0; i < 175; i++) {
    let peak = 0;
    for (let j = i * stride; j < Math.min(result.audio.length, (i + 1) * stride); j++) peak = Math.max(peak, Math.abs(result.audio[j]));
    const h = Math.max(1, peak * 32);
    segments.push(`M${i * 4},${40 - h}V${40 + h}`);
  }
  return <svg className="h-20 w-full text-primary" viewBox="0 0 700 80" preserveAspectRatio="none" aria-hidden><path d={segments.join(" ")} stroke="currentColor" strokeWidth="2" /></svg>;
}
function App() {
  const [tab, setTab] = useState("generation"), [theme, setTheme] = useState(savedTheme);
  const [status, setStatus] = useState<SDKState>("idle"), [text, setText] = useState(presets.daily), [preset, setPreset] = useState("daily");
  const [voice, setVoice] = useState<"F2" | "M2">("M2"), [speed, setSpeed] = useState(1), [pitch, setPitch] = useState(0);
  const [progress, setProgress] = useState({ completed: 0, total: 0 }), [result, setResult] = useState<SpeechResult | null>(null);
  const [active, setActive] = useState(false), [transport, setTransport] = useState<"mse" | "web-audio">("mse"), [playback, setPlayback] = useState<PlaybackEvent | null>(null), [chunk, setChunk] = useState<{audio: Float32Array} | null>(null);
  const [message, setMessage] = useState(""), [size, setSize] = useState(0), [copied, setCopied] = useState(false);
  const client = useRef<TinyVocaClient | null>(null), audio = useRef<HTMLAudioElement | null>(null);
  const busy = active || status === "loading" || status === "synthesizing" || status === "speaking";
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => document.documentElement.classList.toggle("dark", theme === "dark" || theme === "system" && media.matches);
    apply(); media.addEventListener("change", apply);
    try { localStorage.setItem("tiny-voca-web.theme", theme); } catch {}
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  const load = async () => { setMessage(""); try { const info = await client.current!.load(modelBytes()); setSize(info.modelBytes); } catch { setMessage(t("loadError")); } };
  useEffect(() => { document.title = t("title"); client.current = new TinyVocaClient({ onStateChange: setStatus }); void load(); return () => client.current?.dispose(); }, []);
  const generate = async () => {
    setMessage(""); setProgress({ completed: 0, total: 0 }); setResult(null); setChunk(null); setPlayback(null); setActive(true);
    try {
      const summary = await client.current!.speak(text, { audio: audio.current!, transport, voice, speed, pitchShift: pitch * Math.log(2) / 12, onProgress: setProgress, onPlayback: setPlayback, onChunk: value => setChunk({audio:value.audio}) });
      setResult(summary);
    } catch (error) {
      const code = (error as {code?: string}).code;
      setMessage(t(code === "CANCELLED" ? "cancelled" : code === "NO_ENGLISH" ? "englishOnly" : code === "MSE_UNAVAILABLE" ? "mseError" : code === "AUTOPLAY_BLOCKED" ? "autoplayError" : "error"));
    } finally { setActive(false); }
  };
  const copyCode = async () => { try { await navigator.clipboard.writeText(integration); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setMessage(t("copyError")); } };
  const stateText = active && playback?.state === "paused" ? t("paused") : active && playback?.state === "playing" ? t("playing") : active && playback?.state === "buffering" ? t("buffering") : status === "ready" ? t("loaded") : status === "synthesizing" ? progress.total ? t("generating", progress) : t("progress") : status === "error" ? t("unavailable") : t("loading");
  return <div className="min-h-screen">
    <header className="print-hidden border-b bg-chrome"><div className="flex min-h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground"><AudioLines className="h-5 w-5" aria-hidden /></span><div><span className="block text-sm font-semibold">Tiny-voca</span><span className="block text-xs text-muted-foreground">{t("brand")}</span></div></div>
      <div className="flex items-center gap-3"><span className="hidden items-center gap-1.5 text-xs text-success sm:flex"><ShieldCheck className="h-4 w-4" aria-hidden />{t("privacy")}</span><div className="w-32"><Select value={theme} onValueChange={setTheme}><SelectTrigger aria-label={t("appearance")}><span className="flex items-center gap-2">{theme === "dark" ? <Moon className="h-3.5 w-3.5" aria-hidden /> : theme === "light" ? <Sun className="h-3.5 w-3.5" aria-hidden /> : <Monitor className="h-3.5 w-3.5" aria-hidden />}<SelectValue /></span></SelectTrigger><SelectContent>{(["light", "dark", "system"] as const).map(mode => <SelectItem key={mode} value={mode}>{t(mode)}</SelectItem>)}</SelectContent></Select></div></div>
    </div></header>
    <main className="px-4 pb-8 pt-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-xs font-medium text-primary">Tiny-voca Web SDK</p><h1 className="text-2xl font-semibold tracking-tight">{t(tab === "generation" ? "heading" : "sdkTitle")}</h1><p className="mt-2 text-sm text-muted-foreground">{t(tab === "generation" ? "intro" : "sdkIntro")}</p></div><div role="tablist" aria-label={t("brand")} className="print-hidden flex gap-1 rounded-md border bg-card p-1">{(["generation", "sdk"] as const).map(name => <Button key={name} id={`tab-${name}`} role="tab" disabled={active} aria-selected={tab === name} aria-controls={`panel-${name}`} tabIndex={tab === name ? 0 : -1} variant="ghost" size="sm" className={tab === name ? "bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary" : ""} onClick={() => setTab(name)} onKeyDown={event => { if (["ArrowLeft", "ArrowRight"].includes(event.key)) { event.preventDefault(); const next = name === "generation" ? "sdk" : "generation"; setTab(next); requestAnimationFrame(() => document.getElementById(`tab-${next}`)?.focus()); } }}>{name === "generation" ? <AudioLines className="h-4 w-4" aria-hidden /> : <Code2 className="h-4 w-4" aria-hidden />}{t(name)}{tab === name && <Check className="h-3.5 w-3.5" aria-hidden />}</Button>)}</div></div>
      <div className="mb-6 grid gap-3 sm:grid-cols-3">{[{ icon: Globe, label: t("local"), value: t("offline") }, { icon: HardDrive, label: t("model"), value: size ? t("loadedSize", { value: nf.format(size / 1e6) }) : t("loading") }, { icon: Headphones, label: t("voices"), value: t("accent") }].map(item => <div key={item.label} className="flex items-center gap-3 rounded-md border bg-card px-4 py-3"><item.icon className="h-4 w-4 shrink-0 text-primary" aria-hidden /><span className="flex-1 text-xs text-muted-foreground">{item.label}</span><span className="text-xs font-medium">{item.value}</span></div>)}</div>
      {tab === "generation" ? <div id="panel-generation" role="tabpanel" aria-labelledby="tab-generation" className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4"><section className="rounded-md border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"><div><label htmlFor="speech-text" className="text-sm font-semibold">{t("text")}</label><p className="mt-1 text-xs text-muted-foreground">{t("textHelp")}</p></div><div className="print-hidden w-32"><Select value={preset} disabled={busy} onValueChange={value => { setPreset(value); setText(presets[value as keyof typeof presets]); setMessage(""); }}><SelectTrigger aria-label={t("preset")}><SelectValue /></SelectTrigger><SelectContent>{(["daily", "travel", "work"] as const).map(value => <SelectItem key={value} value={value}>{t(value)}</SelectItem>)}</SelectContent></Select></div></div>
          <div className="p-4"><Textarea id="speech-text" aria-describedby="text-hint" className="min-h-56 resize-y leading-7 print:hidden" value={text} disabled={busy} onChange={event => setText(event.target.value)} placeholder={t("placeholder")} /><p className="hidden whitespace-pre-wrap text-sm leading-7 print:block">{text}</p><div className="mt-3 flex items-center justify-between gap-3"><p id="text-hint" className="text-xs text-muted-foreground">{t("hint")}</p><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{t("chars", { count: nf.format(text.length) })}</span></div></div>
          {message && <p role="status" className="mx-4 mb-4 rounded-md border bg-muted px-3 py-2 text-sm">{message}</p>}
          <div className="print-hidden flex flex-wrap items-center justify-between gap-3 border-t bg-chrome px-4 py-3"><span role="status" className={cn("flex items-center gap-2 text-xs", status === "ready" ? "text-success" : "text-muted-foreground")}>{status === "ready" ? <CircleCheck className="h-4 w-4" aria-hidden /> : status === "error" ? <CircleAlert className="h-4 w-4" aria-hidden /> : <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}{stateText}</span><div className="flex gap-2"><Button variant="ghost" size="sm" disabled={busy || !text} onClick={() => setText("")}>{t("clear")}</Button>{active || status === "synthesizing" || status === "speaking" ? <Button variant="outline" onClick={() => client.current?.cancel()}><Square className="h-4 w-4" aria-hidden />{t("cancel")}</Button> : status === "error" ? <Button onClick={() => void load()}>{t("retry")}</Button> : <Button disabled={busy || status !== "ready" || !text.trim()} onClick={() => void generate()}><Play className="h-4 w-4" aria-hidden />{busy ? t("loading") : t("generate")}</Button>}</div></div>
        </section>
        <section className="rounded-md border bg-card"><div className="flex items-center justify-between border-b px-4 py-3"><h2 className="text-sm font-semibold">{t("audio")}</h2><span className="text-xs text-muted-foreground">{t(transport === "mse" ? "mse" : "webAudio")}</span></div>
          <div className="p-4"><div className="flex min-h-20 flex-col items-center justify-center gap-2 text-center" role="status"><Headphones className="h-6 w-6 text-primary" aria-hidden /><p className="text-sm font-medium">{t(active ? playback?.state === "paused" ? "paused" : playback?.state === "playing" ? "activeAudio" : "buffering" : result ? "audioReady" : "audioEmpty")}</p>{!active && !result && <p className="text-xs text-muted-foreground">{t("audioHelp")}</p>}</div>
          {chunk && <div className="mt-3 rounded-md border bg-background px-3"><Waveform result={chunk} /></div>}
          <audio ref={audio} className={cn("print-hidden mt-3 h-10 w-full", !active || transport !== "mse" ? "hidden" : "")} controls aria-label={t("file")} />
          {(active || result) && <dl className="mt-4 grid grid-cols-3 gap-3 border-t pt-3">{[{key:"duration" as const,value:result ? t("seconds",{value:nf.format(result.duration)}) : t("playing")},{key:"progress" as const,value:`${progress.completed} / ${progress.total}`},{key:"sentences" as const,value:nf.format(result?.sentenceCount || progress.total)}].map(item=><div key={item.key}><dt className="text-xs text-muted-foreground">{t(item.key)}</dt><dd className="mt-1 text-sm font-medium tabular-nums">{item.value}</dd></div>)}</dl>}
          </div></section></div>
        <aside className="min-w-0 space-y-4"><section className="rounded-md border bg-card"><div className="flex items-center justify-between border-b px-4 py-3"><h2 className="text-sm font-semibold">{t("options")}</h2><Button variant="ghost" size="sm" disabled={busy} onClick={() => { setSpeed(1); setPitch(0); setVoice("M2"); }}>{t("reset")}</Button></div><div className="space-y-5 p-4"><div className="print-hidden"><label className="mb-2 block text-xs font-medium">{t("playbackMode")}</label><Select value={transport} onValueChange={value => setTransport(value as "mse" | "web-audio")} disabled={busy}><SelectTrigger aria-label={t("playbackMode")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="mse">{t("mse")}</SelectItem><SelectItem value="web-audio">{t("webAudio")}</SelectItem></SelectContent></Select><p className="mt-2 text-xs leading-6 text-muted-foreground">{t("transportHelp")}</p></div><div><p className="mb-2 text-xs font-medium">{t("voice")}</p><VoicePicker value={voice} onChange={setVoice} label={t("voice")} male={t("male")} female={t("female")} accent={t("accent")} disabled={busy} /></div><div><div className="flex items-center justify-between"><label htmlFor="speed" className="text-xs font-medium">{t("speed")}</label><output htmlFor="speed" className="text-xs font-medium tabular-nums text-primary">{t("speedValue", { value: nf.format(speed) })}</output></div><input id="speed" className="mt-2 w-full" type="range" min="0.5" max="1.5" step="0.05" value={speed} disabled={busy} aria-valuetext={t("speedValue", { value: nf.format(speed) })} onChange={event => setSpeed(Number(event.target.value))} /><p className="text-xs text-muted-foreground">{t("speedHelp")}</p></div><div><div className="flex items-center justify-between"><label htmlFor="pitch" className="text-xs font-medium">{t("pitch")}</label><output htmlFor="pitch" className="text-xs font-medium tabular-nums text-primary">{t("semitones", { value: pitch > 0 ? `+${pitch}` : pitch })}</output></div><input id="pitch" className="mt-2 w-full" type="range" min="-4" max="4" step="1" value={pitch} disabled={busy} aria-valuetext={t("semitones", { value: pitch })} onChange={event => setPitch(Number(event.target.value))} /><p className="text-xs text-muted-foreground">{t("pitchHelp")}</p></div></div></section><section className="rounded-md border bg-chrome p-4">{[{ icon: ShieldCheck, title: t("local"), description: t("localHelp") }, { icon: Monitor, title: t("worker"), description: t("workerHelp") }].map(item => <div key={item.title} className="mb-3 last:mb-0"><div className="mb-1 flex items-center gap-2 text-xs font-medium"><item.icon className="h-4 w-4 text-primary" aria-hidden />{item.title}</div><p className="text-xs leading-6 text-muted-foreground">{item.description}</p></div>)}</section></aside>
      </div> : <div id="panel-sdk" role="tabpanel" aria-labelledby="tab-sdk" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]"><section className="min-w-0 rounded-md border bg-card"><div className="flex items-center justify-between gap-3 border-b px-4 py-3"><h2 className="text-sm font-semibold">{t("code")}</h2><Button variant="outline" size="sm" onClick={() => void copyCode()}><Code2 className="h-4 w-4" aria-hidden />{t(copied ? "copied" : "copy")}</Button></div><p className="px-4 pt-4 text-sm text-muted-foreground">{t("codeHelp")}</p><pre className="m-4 overflow-auto rounded-md border bg-background p-4 text-xs leading-7" tabIndex={0}><code>{integration}</code></pre>{message && <p role="status" className="px-4 pb-4 text-sm">{message}</p>}</section><section className="rounded-md border bg-card"><h2 className="border-b px-4 py-3 text-sm font-semibold">{t("spec")}</h2><dl className="divide-y">{(["modelInput", "result", "cancellation", "lifecycle", "compatibility"] as const).map(key => <div key={key} className="p-4"><dt className="mb-1 text-xs font-semibold">{t(key)}</dt><dd className="text-xs leading-6 text-muted-foreground">{t(`${key}Help` as Key)}</dd></div>)}</dl></section></div>}
      <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"><span>{t("footer")}</span><span>{t("version")}</span></footer>
    </main>
  </div>;
}
createRoot(document.getElementById("root")!).render(<App />);
