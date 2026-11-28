# Browser SDK 与直接朗读原型验证

检查范围：src/main.tsx、src/ui/、src/styles.css、src/sdk.js、src/worker.js、src/playback.js、build.mjs 及实际生成的 tiny-voca-offline.html。
页面：localhost 静态预览的 tiny-voca-offline.html 。这是静态文件预览，模型/编码/播放均在浏览器。

## 独立发布仓库复测

发布源码包含 vendor/ 与 models/，构建不读取 tiny-voca 外部工作目录。npm ci 与 npm run check 成功，14 个未修改的上游文件和模型校验通过。
独立构建的页面在 Chromium localhost 复测：默认 MSE 两句完整朗读 4.55 秒，error console 为空；48 份第三方许可与 Apache 主许可已嵌入 HTML。
release:assets 生成 ZIP、npm TGZ、HTML、SHA256SUMS；ZIP 与模型校验通过。UI 无行为/外观改动，已在独立构建 URL 检查无视觉回归。

## 功能证据

- 当前 Chromium 实测 MSE/WebCodecs Opus：8 段文本在进度 1 / 8 时显示“语音正在直接播放”。
- 真实 audio 状态：paused=false、readyState=4、currentTime=7.051462、buffered=[0,15.94]，error 未设置，使用 MediaSource blob URL。
- 默认两句完整朗读结束：原始 PCM 时长 4.55 秒；取消后重新朗读两句完成，时长 2.55 秒。
- 停止操作同步清理音频、终止 Worker；界面恢复可输入状态，重播成功。
- 最终 MSE 原生暂停：paused=true，currentTime=8.796668；恢复后 paused=false，readyState=4，currentTime=9.138063；UI 暂停/朗读状态同步。
- Web Audio 实际 F2 女声、0.55 倍，两段完整朗读，PCM 时长 9.03 秒；未生成文件。
- 最终浏览器 error console 为空。
- 原型不调用 toWav，不包含下载链接；MSE 中的 blob URL 是 MediaSource 引用。
- Web Audio 的流式路径经过真实模型 + AudioContext 调度替身测试；物理声音播放由浏览器检查补充。
- 6 个 SDK 测试通过：两种声音离线推理、取消恢复、参数/忙碌/释放错误、取消异步模型加载、按句直接播放无 WAV、stop 后重播。
- 测试 fetch 禁用，Worker 使用实际打包后的模型计算。播放替身不替代 MSE 实际浏览器验证。

## genius-design 自检（16 项）

| 项 | 已执行证据 | 状态及范围 |
|---|---|---|
| 1 密度/半径/间距 | 32px 操作按钮、6px token 半径、4px 间距；实际页面编辑器与动作边界有间距，声音卡不拥挤 | 静态/桌面视觉通过；物理触摸目标未实测（CSS coarse=44px） |
| 2 tokens | 组件无字面颜色、任意颜色/半径；CSS 同时定义 light/dark；新增播放 UI 复用 token | 通过 |
| 3 主题/持久化 | 实际浅/深色；切换深色刷新仍为深色；早期 bootstrap 验证 light/dark/system/非法值/存储异常 | 已执行通过；首帧 filmstrip、OS 主题变化未验证 |
| 4 primitives | ui/button、textarea、select、voice-picker 保留 CVA、cn、ref 合约；Select 与官方 registry 对照；新增播放选择复用 Select | 通过；compact variant 沿用项目设计 |
| 5 响应式/滚动 | 1280/1024/768/390 页面截图；实际 grid=880+320/624+320/720/358 px，文档宽等于视口；root overscroll:none；全局透明 scrollbar token；390 无横向溢出 | 已执行桌面/手机布局检查；物理触摸/trackpad、强制色/常驻滚动条未验证 |
| 6 icons/tab identity | lucide 单独导入，Play/Square/Headphones；内嵌主题感知 AudioLines SVG favicon；中文 lang/title | 静态/页面通过；OS tab bar 两种主题未实测 |
| 7 交互状态 | 可用/模型准备/朗读中禁用/停止/错误/空文本；实际停止恢复和下拉菜单状态 | 已执行通过；全部控件 hover/pressed 未逐一截图 |
| 8 i18n | Chrome 文案统一中文，通过 t()；英文为待朗读文本、产品名和 SDK 标识；物理波形方向为刻意设计 | 通过，只有中文 chrome |
| 9 keyboard | Select Escape 返回 trigger；声音卡箭头切换；播放方式键盘选择；按钮可聚焦 | 已执行通过；全页穷尽 Tab 链未自动化 |
| 10 contrast | 原 token 配对：浅色最小 5.57，深色最小 5.42；播放复用同一配对 | 通过，无新增配色 |
| 11 common patterns | Textarea/Select/Button、内联状态与错误、空态、模型准备；主动作朗读/停止 | 通过（后台任务 spinner 为操作状态，不是数据骨架） |
| 12 reduced motion | motion-safe spinner；CSS reduce 关闭所有非必要动画与 transition | 静态通过，浏览器 reduce 模拟未验证 |
| 13 emoji | UI 字符串/图标来源无 emoji | 静态通过 |
| 14 build/types | npm run typecheck && npm run build && npm test 在 browser-sdk 目录执行成功；6 tests passed | 通过 |
| 15 entrypoint | build.mjs 内嵌 main.tsx → React App；该文件即实际预览文件 | 通过，无另一套页面 |
| 16 actual-page visual | 实际页面浅/深色、禁用/播放/停止/选中/下拉检查；选择使用 check + highlight；编辑器/动作区无重复边界 | 已执行视觉通过，未运行 axe；未将静态测量等同于全平台视觉通过 |

## 限制

自动化验证工具不支持 file:// 导航，因此没有双击文件原点验证。
单文件设计自包含；同一文件在 HTTP localhost 已验证，MSE/WebCodecs 在其他浏览器或 file-origin 的兼容性需实测。
物理触摸/trackpad、OS 首帧 filmstrip、print preview、强制色与完整自动化无障碍检查未执行。
不能声称所有自检探针、浏览器与平台均已验证。
