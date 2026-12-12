<p align="center">
  <img src="src/app/icon.svg" alt="Shift logo" width="128" height="128" />
</p>

<h1 align="center">Shift</h1>

<p align="center">
  <a href="https://manuekle.github.io/shift/"><strong>官网</strong></a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#功能">功能</a> ·
  <a href="README.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/Manuekle/shift/actions/workflows/ci.yml"><img src="https://github.com/Manuekle/shift/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A522-339933" alt="Node.js 22 or newer">
</p>

Shift 用 Next.js、React、TypeScript 和 Web Audio API 构建。它用 [Demucs](https://github.com/facebookresearch/demucs) 把曲目拆成分轨，在浏览器里分析速度、调性、响度和频段，规划曲目之间的过渡，通过 [Ollama](https://ollama.com) 询问本地模型给出第二意见，并在你工作时保存每个工程。没有账号、没有分析统计、没有云服务。

## 目录

- [快速开始](#快速开始)
- [日常命令](#日常命令)
- [功能](#功能)
- [页面](#页面)
- [配置](#配置)
- [在 Mac 上加速 AI](#在-mac-上加速-ai)
- [不使用 Docker 运行](#不使用-docker-运行)
- [Mac 应用](#mac-应用)
- [开发](#开发)
- [项目结构](#项目结构)
- [常见问题](#常见问题)
- [设计](#设计)
- [隐私](#隐私)
- [许可与致谢](#许可与致谢)

## 快速开始

需要 [Docker Desktop](https://www.docker.com/products/docker-desktop/)（或 Docker Engine 与 Compose），Docker 至少 8 GB 内存、约 10 GB 可用磁盘。

```bash
git clone https://github.com/Manuekle/shift.git && cd shift && docker compose up -d --build
```

打开 http://localhost:3000 。

这一条命令会构建应用镜像（Node、ffmpeg、Demucs 及其模型）、启动 Ollama、下载 AI 模型并把它载入内存。首次运行需要 10 到 15 分钟，主要是下载；之后启动只需几秒。应用一启动就能用。模型下载完成后 **AI plan** 按钮会亮起（`docker compose logs -f model` 可以看进度）。

| 服务 | 作用 |
|---|---|
| `app` | http://localhost:3000 上的站点，用 Demucs 做分轨，以及 AI 和备份路由。工程备份到 `./data`。 |
| `ollama` | 本地模型服务器。模型保存在 `ollama` Docker 卷里。 |
| `model` | 把 `OLLAMA_MODEL` 拉取到 Ollama 一次，然后退出。 |

## 日常命令

```bash
docker compose up -d --build
```
启动，或在 `git pull` 之后更新。

```bash
docker compose down
```
停止一切。工程留在 `./data`，模型留在它的卷里。

```bash
docker compose logs -f app
```
跟踪应用的日志。

```bash
docker compose down -v
```
停止并连同下载的模型一起删除（下次启动会重新拉取）。`./data` 永远不会被 Docker 删除。

## 功能

### 碟机与调音台

- 两个碟机：播放、cue、8 个热 cue、按估计 BPM 的节拍同步、节拍跳转、循环（入点、出点、自动、1/4 到 32 拍）、速度 ±25%、缓动盘，以及每个碟机一条波形。
- 调音台：增益微调、三段均衡器、色彩滤波器、通道推子、电平表、主输出和交叉推子，外加一个节拍效果单元（回声、混响、滤波、镶边、相位、位压缩）。
- **手动速度**：为分析不出速度的曲目（松散的现场录音、管弦乐）或速度不对的曲目（半速或倍速）直接输入 BPM。它会变成恒定的节拍网格，于是同步、小节推算和规划器都会像对待稳定曲目那样对待它。范围是 40 到 240 BPM。
- 两个碟机都有键盘快捷键（按 `?` 列出）。
- 主输出录音用 MediaRecorder（WebM/Opus 或 M4A，取决于浏览器支持），保存在 Recordings 下。

### 混音分析

每首曲目导入时在浏览器里分析（`src/lib/analyze.ts`，信号处理在 `src/lib/analyze-dsp.ts`，跑在 Web Worker 里）：

- **速度与节拍网格**：起音强度、自相关求速度、梳状滤波定第一拍的相位。
- **调性**：色度图（每半秒一次 4096 点 FFT，65 Hz 到 2.1 kHz 折叠到 12 个音级），与 Krumhansl-Kessler 大小调模板相关，给出调和 Camelot 代码以及清晰度评分。
- **响度**：按 ITU-R BS.1770-4 的综合 LUFS（K 加权、400 ms 块、-70 LUFS 和 -10 LU 门限）。碟机加载时把增益修到 -11 LUFS。
- **频段**：按秒给出 DJ 调音台各频段的功率：低 20–250 Hz、中 250–2500 Hz、高 2.5–5.5 kHz，单位 dB。
- **分轨**：分轨之后，给出人声、鼓、贝斯、旋律每秒的电平。

### 过渡

过渡编辑器在混音点附近显示两条波形，并画出音量、低频和效果曲线。拖动波形可移动它的点位（会吸附到节拍），然后选择形态：

| 选项 | 可选值 |
|---|---|
| 长度 | 1 到 16 小节 |
| 音量曲线 | Crossfade、Linear、S-curve、Overlap、Early in、Hold out、Fade out/in、Cut，或 **Custom**（点击曲线添加点，拖动移动，双击或 `Delete` 删除） |
| 低频 / 均衡 | None、Bass swap、Gradual |
| 效果 | Low pass out、High pass out、High pass in、Low pass in、Filter swap、Echo out、Dub echo、Reverb wash、Flanger |
| 分轨动作 | Vocal handover、Bass stem swap、Drums first、Acapella over、Full stem blend |

**Mix now** 立即执行这个过渡。曲线定义在 `src/lib/transition.ts`，音频引擎和编辑器共用，所以画出来的就是播出来的。过渡也可以通过真实的碟机图离线渲染（`src/lib/mix-render.ts`），测试就是这样检查实际采样值的。

### 智能 AutoMix

AutoMix 是一个自动 DJ，它按队列一个碟机接一个碟机地播放（`src/lib/automix.ts`）。一首在播时，它分析下一首、把它载入另一个碟机、规划过渡（或使用你为这对曲目保存的方案）、等到出点然后混音。队列可以按任意顺序存放曲目 ID，支持循环；**Smart** 顺序会按曲目之间的契合度（速度、Camelot 轮上的调性、能量走向）排序，也可以保持 **Original** 原顺序。跳过、编辑队列、手动载入和停止都会通过一个 epoch 计数器取消过期任务，所以迟到的结果不会落到更新的局面里。

AutoMix 面板显示队列、到下一次混音的倒计时、过渡曲线、下一对的评分，以及 AI 和分轨服务的状态。设置里可以强制指定风格、长度、速度匹配（Off、Gentle、Standard）、能量走向（Auto、Maintain、Build、Relax），以及任意音量、均衡、效果和分轨动作，或者全部留给 Auto。开关可以打开队列的 AI 规划和自动分轨。

整套时间线把整个队列放在一条时间轴上，每首曲目在前一首的出点进入。

#### 过渡规划器

对两首已载入的曲目，`src/lib/transition-planner.ts` 用六种策略生成候选，每种策略有自己的长度和若干出点（外放主体按响度启发式结束处、其前 8 小节、最后一个放得下的小节、你自己的点）和入点（让进入曲目的主体在混合结束时到达，或从它的第一拍开始）：

- **Smooth Blend**：16 小节节拍对齐，等功率；只用于已知调性相合且速度变化小于 4% 的情况。
- **Beatmatch**：8 或 4 小节节拍对齐，低频在中点交换；速度变化最多 8%。
- **Energy Boost**：新曲在高通打开的同时提前满电平进入；只在听感电平上升（计入加载增益修正后）或调性在 Camelot 轮上构成提升动作时使用。
- **EQ Transition**：低频交换加滤波器交换来遮住中频，用于调性冲突。
- **Quick Cut**：在小节线上 1 或 2 小节；速度变化超过 8% 时，进入曲目保持自己的速度，旧曲用回声退出。
- **Smart Fallback**：不依赖节拍网格的交叉淡化，在什么都播不了时使用（没有速度、曲目太短）、最佳评分低于 45 时，或分析置信度低于 30% 时。

每个候选按 0 到 100 打分，是速度、和声、能量走向、结构、低频、人声、节拍网格、贴合度和连续性的加权平均（权重可配置），另有一个对背后分析的置信度（节拍强度、调性清晰度、响度序列、频段、分析版本）。没有数据的指标会从评分里去掉而不是瞎猜，并在说明里写明。结构只指响度启发式：规划器不检测主歌、副歌或强拍。

选中的方案就是一个普通的过渡方案，所以编辑器、它的可拖动点位和 **Mix now** 照常可用；你编辑过的方案会用同样的指标重新评分。理由列在编辑器下方。

### AI 过渡

过渡标题里的 **AI plan** 把两首曲目的分析（每小节的响度、频段和分轨、调性、速度、LUFS）和自动方案交给一个通过 Ollama 运行的本地模型（`src/app/api/mix/route.ts`）。Ollama 会把答案约束到一个 JSON Schema：按乐句对齐的出点小节和入点小节、长度、曲线、均衡、效果和分轨动作，每个决定附一句理由。这个方案会像你编辑过的方案一样保存，并标记为 AI。没有任何数据离开你的机器。

### 分轨

点击曲库 Stems 列的 **Split**，或碟机 Stems 打击垫模式里的 **Split stems**。`src/app/api/stems/route.ts` 在运行应用的机器上跑 Demucs（`htdemucs`），在 Apple M2 的 CPU 上大约需要曲目时长的一半，然后把四条分轨（人声、鼓、贝斯、旋律）合成一个 8 声道 FLAC，浏览器把它和曲目存在一起。

碟机通过每条分轨一个增益来播放这个文件（`src/lib/audio-engine.ts`），所以在变速、定位和循环时分轨始终采样级锁定。Stems 打击垫可以静音单条分轨，或跳到 **Vox**（仅人声）、**Inst**（无人声）、**Beat**（鼓和贝斯）或 **All**。[Stems 页面](#页面)把每条分轨画在自己的轨道上，像 DAW 的播放列表，有两种模式（`src/components/stems`，模型在 `src/lib/stem-mix.ts`）：

- **Edit**：单首曲目。每条分轨有静音、独奏、电平、高/低通滤波和声像。**Loop** 一段（拖动标尺，或从播放头起 1 到 16 小节），并在一段里 **mute** 某条分轨（Mute 工具：在它的轨道上拖动，点一下静音标记可删除），可吸附到拍或小节，边缘用硬切或淡变。用 Ctrl 加滚轮或 + 和 − 缩放。
- **Mix**：两首曲目在一条时间轴上。B 同步到 A 的速度并放在 A 结束前 16 小节；拖动它的片段或按小节步进。两首曲目有相同的轨道、通道和静音，所以一首的任何分轨都可以和另一首的任何分轨一起播放，**Swap at playhead** 会把贝斯、鼓、人声、旋律或全部从 A 换到 B，就像过渡的分轨交换。在分轨上方，A 和 B 各有一条音量轨，就像过渡编辑器，B 自己的时间在它们下面：两首都覆盖的那一段上的淡化是 **Smooth**、**Linear** 或 **Cut**，**Volume** 工具可以手绘（点击添加点，拖动移动，双击删除）。**Preview blend** 会循环播放混合段及其前 4 小节。**Auto blend** 按碟机自己的规划器排出整个混合（B 在哪进入、它的速度、淡化、规划器移动的每条分轨的曲线），**AI blend** 用同样的方式通过 Ollama 询问本地模型（`src/lib/stem-plan.ts`）；方案说明显示在按钮下方。方案的效果（回声、滤波扫频）只在碟机上播放。**Volume** 工具也可以给任意单条分轨画曲线。

该页面的 **Import link** 会像碟机页面那样下载一首曲目，并默认在到达后立即分轨。这个页面把你的编辑保存在浏览器里。

### 录音棚

[Studio 页面](#页面)是一个四轨工作区，用来在曲库上录人声（`src/components/studio/`，`src/lib/studio.ts`）：

- 四条轨道每条可以放一首曲目、一条分轨或一段麦克风录音。给一条轨道布防后可以在其他轨道之上录音，每条轨道有静音、独奏、电平，以及 ±300 ms 的微调。
- 延迟滑块用来把人声和歌手当时听到的音箱声音对齐。
- **Autotune** 离线把一段录音修正到一个调和音阶（半音、大调、小调、小调五声），有修正速度和修正量（`src/lib/autotune.ts`）。它用 YIN 跟踪音高，用音高同步叠加相加来修正，所以长度和共振峰都保持不变。原始录音会保留，可以重新修正。
- **Export WAV** 渲染出混音。

### 歌词与卡拉 OK

点击曲库 Lyrics 列的 **Transcribe**，用运行应用的机器上的 [whisper.cpp](https://github.com/ggml-org/whisper.cpp) 写出歌词，每个词都有起止时间（`src/app/api/lyrics/route.ts`）。这些词会和曲目存在一起；显示时再分行（`src/lib/lyrics.ts`）。曲目有分轨时只转写它的**人声**分轨：没有鼓把词听错，时间也更准。

[Karaoke 页面](#页面)播放曲目，歌词随演唱逐词点亮：正在唱的那一行很大，唱过的词变暗，正在唱的词有标记。点一行可跳转。曲目有分轨时，**Vocals** 可以关掉歌手只留伴奏。**Earlier** 和 **Later** 可以在 Whisper 稍有偏差时把整首歌词前后挪 0.1 秒，**Download LRC** 保存为增强型 LRC 文件（每行一个标签，每个词一个标签），卡拉 OK 播放器和音乐播放器都认。

默认自动检测语言；短音频或噪声大的音频检测出错时，先在 Karaoke 页面选好语言再转写。Whisper 不知道真实歌词，它写的是它听到的，所以唱得含糊的地方要自己核对。Whisper 在静音上编出来的句子（"Thank you."、"Subtítulos por la comunidad de Amara.org"）如果孤立出现会被丢弃。

### 采样器与鼓机

在主页面上、碟机下方，采样器和 16 步鼓机接入同一个主输出，所以录音也会录进去。可以用屏幕钢琴、电脑键盘或 MIDI 键盘播放内置音色或拖进来的采样，用效果链塑形，还可以播放标准 MIDI 文件（`src/components/studio.tsx`、`src/lib/sampler.ts`、`src/lib/midi.ts`）。

### 节奏游戏

[Rhythm 页面](#页面)把曲库里的任意曲目，或你拖进来的文件，变成一个仅凭音频生成的落块节奏游戏谱面（`src/lib/rhythm-game/`）。起音包络说明哪里有事件，节拍网格说明玩家会感觉到哪里。低频的声音落到左边轨道，明亮的声音落到右边轨道。

| 难度 | 轨道数 | 按键 |
|---|---|---|
| Easy | 4 | D F J K |
| Normal | 4 | D F J K |
| Hard | 6 | S D F J K L |
| Expert | 7 | S D F J K L ; |

滚动速度和计时偏移可调，并会被记住。

### 工程与保存

每个工程是一套曲目加上整个会话：每个碟机装的是什么、播到哪、速度、均衡、增益、色彩、效果、分轨静音、调音台、播放队列、保存的过渡方案、自动混音和每首曲目的热 cue。在标题栏选择、创建、重命名或删除工程；切换时会先保存你离开的那个。你添加的曲目进入当前打开的工程。

保存是自动的，标题栏会显示上次保存的时间。每次改动都会在一秒内写入浏览器的 IndexedDB（`src/hooks/use-projects.ts`），`src/app/api/backup/route.ts` 每隔几秒以及标签页关闭时再把工程及其曲目（音频、分轨、封面、分析）和录音镜像到 `./data`。打开时取两份里较新的一份，浏览器丢失的内容会从磁盘恢复，所以清空浏览器、换浏览器或崩溃最多只损失最后几秒。反过来如果 `data` 文件夹丢了，任何还留着工程的浏览器会把它补回来。

要把一套曲目搬到另一台电脑，把 `data` 文件夹复制到那台机器的 `compose.yaml` 旁边再启动。

### 从链接导入

曲库里的 **From link** 下载一首曲目的音频并像拖入文件那样导入，可以选择截取开始和结束（`MM:SS`、`HH:MM:SS` 或纯秒数）。`src/app/api/import-url/route.ts` 在运行应用的机器上运行 [yt-dlp](https://github.com/yt-dlp) 和 ffmpeg。音频按发布时的格式保存（优先 AAC 的 M4A，否则 Opus 或 MP3），不重新编码，文件上限 150 MB。

Docker 镜像包含 ffmpeg 但**不包含** yt-dlp，所以这个功能需要在运行应用的机器上安装 yt-dlp（不使用 Docker 时），或者把它加进镜像。`YTDLP_BIN` 和 `FFMPEG_BIN` 可以覆盖路径。只用它来导入你有权复制的音频：公有领域、知识共享或你自己的作品。

## 页面

| 路由 | 是什么 |
|---|---|
| `/` | DJ 工作站：曲库、两个碟机、调音台、过渡编辑器、AutoMix、整套时间线、采样器和鼓机。 |
| `/stems` | 每首曲目的每条分轨各占一条轨道：每条分轨的静音、独奏、电平、滤波和声像，循环，定时静音，双曲目分轨混合，以及链接导入。 |
| `/lyrics` | 卡拉 OK：带逐词时间的歌词，曲目有分轨时可切换为伴奏模式，导出 LRC。 |
| `/studio` | 四轨录音棚：在曲库的分轨上录人声，自动音高修正，导出混音。 |
| `/play` | 节奏游戏。 |
| `/diagnostics` | 音频自检（自动化、音高、时钟和漂移检查），在每个你关心的浏览器里各跑一次再对比。 |

## 配置

把 `.env.example` 复制为 `.env`，取消注释你想改的项，然后重新 `docker compose up -d`。

| 变量 | 默认值 | 作用 |
|---|---|---|
| `PORT` | `3000` | 应用监听的端口。应用没有账号，所以只监听 localhost。 |
| `DATA_PATH` | `./data` | 工程备份的文件夹（在 Docker 里挂载为 `/data`）。 |
| `OLLAMA_MODEL` | Docker 里是 `qwen2.5:3b`，否则是 `qwen2.5:7b` | AI 过渡用的模型。`qwen2.5:7b` 规划得更好，需要约 6 GB Docker 内存。 |
| `OLLAMA_URL` | Docker 里是 `http://ollama:11434`，否则是 `http://127.0.0.1:11434` | 应用去哪里找 Ollama。 |

不使用 Docker 时，路由还会读这些（都可省略）：

| 变量 | 默认值 | 用在哪 |
|---|---|---|
| `DATA_DIR` | `./data` | 磁盘备份。 |
| `DEMUCS_BIN` | `.demucs/bin/demucs` | 分轨。 |
| `DEMUCS_MODEL` | `htdemucs` | 分轨。 |
| `DEMUCS_DEVICE` | 未设置（Demucs 自己选） | `cpu`、`mps` 或 `cuda`。 |
| `FFMPEG_BIN` | `ffmpeg` | 分轨、歌词和链接导入。 |
| `WHISPER_BIN` | `whisper-cli` | 歌词。 |
| `WHISPER_MODEL` | `.whisper/` 里最准确的那个 | 歌词：Whisper 模型的路径。 |
| `WHISPER_DTW` | 取自模型文件名 | 歌词：whisper.cpp 的 `-dtw` 预设，用于文件名没写明的模型（`large.v3`、`small` 等）。 |
| `WHISPER_VAD_BIN` | `WHISPER_BIN` 旁边的 `whisper-vad-speech-segments` | 歌词：语音活动检测。 |
| `WHISPER_VAD_MODEL` | `.whisper/ggml-silero-v5.1.2.bin` | 歌词：Silero 模型。 |
| `YTDLP_BIN` | `yt-dlp` | 链接导入。 |

### 在 Mac 上加速 AI

Docker 里的 Ollama 在 Mac 上只能跑 CPU，所以为一对新曲目做一次规划要一到两分半钟（期间按钮显示 Planning）。把 [Ollama](https://ollama.com) 装在 Mac 本机上就会用 GPU，快好几倍：运行 `ollama pull qwen2.5:7b`，然后在 `.env` 里设 `OLLAMA_URL=http://host.docker.internal:11434` 和 `OLLAMA_MODEL=qwen2.5:7b`。

## 不使用 Docker 运行

供开发用。需要 Node.js 22、ffmpeg、[uv](https://docs.astral.sh/uv/)（给 Demucs 用）和 [Ollama](https://ollama.com)。

```bash
npm install
```

```bash
npm run setup:stems
```
把 [Manuekle/demucs](https://github.com/Manuekle/demucs) 的 Demucs 装进 `.demucs/`（Python 3.11 和 PyTorch 2.0，约 1 GB）并下载 htdemucs 模型。

```bash
ollama pull qwen2.5:7b
```

```bash
npm run dev
```

打开 http://localhost:3000 。分轨、歌词和 AI 都是可选的：没有 Demucs 时 Split 按钮保持禁用，没有 Whisper（`npm run setup:whisper`）时 Transcribe 按钮保持禁用，没有 Ollama 时 AI plan 按钮保持禁用。

## Mac 应用

Shift 也可以作为桌面应用运行在 Apple Silicon 的 Mac 上（macOS 13 或更新）。它是同一个应用：Electron 开一个窗口，连到它自己启动的 Next.js 服务器，所以 Mac 上不需要 Node.js。

从 [Releases](https://github.com/Manuekle/shift/releases/latest/download/Shift-mac-arm64.dmg) 下载，或自行构建：

```bash
npm run desktop:build
```
构建出 `dist-desktop/Shift-<version>-arm64.dmg`。打开它并把 Shift 拖到应用程序。

应用把备份、模型和 Demucs 放在 `~/Library/Application Support/Shift`（Go > Show Data Folder）。这些工具来自 Homebrew，按需安装：

```bash
brew install ffmpeg yt-dlp whisper.cpp ollama
```

```bash
npm run setup:stems -- --desktop
```

```bash
npm run setup:whisper -- --desktop
```
这两条命令把 Demucs 和 Whisper 模型放进应用的文件夹而不是仓库。构建前放进 `desktop/bin` 的可执行文件（ffmpeg、yt-dlp、whisper-cli）会打进应用，并优先于 Homebrew 的版本。

签名：没有 Developer ID 时构建是 ad-hoc 签名，所以另一台 Mac 第一次打开要用右键 > 打开。钥匙串里有 Developer ID 时，设 `CSC_NAME` 为它的名字（公证还需要 `APPLE_ID`、`APPLE_APP_SPECIFIC_PASSWORD` 和 `APPLE_TEAM_ID`）。

要在应用的窗口里开发，`npm run desktop:dev` 会在窗口里跑 `next dev`。如果该文件夹里已经有开发服务器在跑，改为把窗口指向它：`SHIFT_DEV_URL=http://localhost:3000 npm run desktop:dev`。

## 开发

```bash
npm run dev
```
启动开发服务器。

```bash
npm run build
```
生产构建，随后 `npm start` 启动生产服务器。

```bash
npm run typecheck
```
`tsc --noEmit`。

```bash
npm run lint
```
ESLint。

```bash
npm test
```
Vitest：分析、规划器、AutoMix、过渡、录音棚、自动音高修正、节奏游戏和离线音频渲染。

CI（`.github/workflows/ci.yml`）对 `main` 的每次推送和每个 PR 在 Node 22 上跑 typecheck、lint 和 build。

## 项目结构

| 路径 | 内容 |
|---|---|
| `src/app` | 页面（`/`、`/stems`、`/lyrics`、`/studio`、`/play`、`/diagnostics`）、应用图标和 API 路由。 |
| `src/app/api/stems` | Demucs 分轨任务。 |
| `src/app/api/mix` | AI 规划器，跑在 Ollama 上。 |
| `src/app/api/backup` | 工程、曲目和录音的磁盘备份。 |
| `src/app/api/import-url` | 用 yt-dlp 和 ffmpeg 从链接导入音频。 |
| `src/app/api/lyrics` | 用 whisper.cpp 做逐词时间的歌词。 |
| `src/hooks/use-dj.ts` | 所有音频和会话状态：碟机、调音台、过渡、分轨、AI 方案、AutoMix 宿主。 |
| `src/hooks/use-projects.ts` | 工程、自动保存和磁盘备份同步。 |
| `src/hooks/use-lang.tsx` | 界面语言：英文默认，中文可选，选择保存在浏览器里。 |
| `src/lib/i18n.ts` | 语言类型和翻译函数。 |
| `src/lib/zh-cn.ts` | 中文字典：英文原文到中文译文。 |
| `src/lib/audio-engine.ts`, `deck-graph.ts` | Web Audio 图：每个碟机的分轨、增益、均衡、滤波、效果、交叉推子、录音。 |
| `src/lib/analyze.ts`, `analyze-dsp.ts` | 速度、节拍网格、调性、LUFS、频段和分轨电平。 |
| `src/lib/transition.ts`, `transition-options.ts` | 过渡曲线、结构启发式、基于规则的方案和选项名。 |
| `src/lib/transition-planner.ts` | 智能 AutoMix 的规划器：候选、评分、置信度、策略选择。 |
| `src/lib/automix.ts`, `queue.ts`, `planner.ts` | 自动 DJ 状态机、播放队列和队列级规划（Smart 排序、跳过）。 |
| `src/lib/lyrics.ts` | Whisper 输出转成带时间的词和行，播放头所在的那一行，导出 LRC。 |
| `src/lib/storage.ts`, `legacy-keys.ts` | IndexedDB 封装和旧键迁移。 |
| `src/lib/bridge.ts`, `analysis.worker.ts` | 音频工作线程：分轨解码、分析、渲染、预览和导出。 |
| `src/components/sodium` | Sodium 设计系统组件（深色主题）。 |
| `src/components/automix` | AutoMix 面板、队列、曲线、倒计时和设置。 |
| `src/components/stems`, `lyrics`, `studio`, `game` | 各个房间的视图。 |
| `desktop` | Electron 外壳和打包配置。 |
| `scripts/setup-demucs.sh` | 不使用 Docker 时的 Demucs 安装。 |
| `scripts/setup-whisper.sh` | 歌词用的 whisper.cpp 和 Whisper 模型安装。 |
| `docs/superpowers/specs` | 较大功能的设计笔记。 |

## 常见问题

- **AI plan 按钮一直不亮。** Ollama 连不上或模型没拉取。用 Docker 时，`docker compose logs model` 能看到下载；不用 Docker 时，运行 `ollama serve` 和 `ollama pull qwen2.5:7b`。把鼠标停在按钮上会说明原因。
- **AI 方案超时。** 模型对 Docker 分到的内存或 CPU 来说太大。用 `OLLAMA_MODEL=qwen2.5:3b`、给 Docker 更多内存，或按[在 Mac 上加速 AI](#在-mac-上加速-ai)改用宿主机上的 Ollama。
- **Split 按钮一直不亮。** Demucs 没装：运行 `npm run setup:stems`，或用自带它的 Docker。
- **Transcribe 按钮一直不亮。** 缺 whisper.cpp 或它的模型：运行 `npm run setup:whisper`。Docker 镜像不带 whisper.cpp（和 yt-dlp 一样），所以歌词需要不用 Docker 运行应用。
- **歌词出来是错的语言，或者是一堆胡话。** 转写前在 Karaoke 页面选好语言而不是让它检测，先把曲目分轨（人声分轨更干净），或者换更准确的模型。
- **词点亮得略早或略晚。** 用 Karaoke 页面的 Earlier 和 Later。
- **From link 提示 `yt-dlp is not installed`。** 在运行应用的机器上安装 yt-dlp（见[从链接导入](#从链接导入)）；Docker 镜像不带它。
- **3000 端口被占用。** 在 `.env` 里设 `PORT=3001`（或运行 `PORT=3001 docker compose up -d`）。
- **分轨在 Safari 或 Firefox 里只播普通立体声。** 多声道分轨播放只在 Chromium 系浏览器（Chrome、Edge、Arc、Brave）验证过。在每个浏览器里打开 `/diagnostics` 对比。
- **录音棚里录的人声偏早或偏晚。** 调整延迟滑块，或微调那一条轨道。

## 设计

https://manuekle.github.io/shift/ 的落地页是单个 HTML 文件 `docs/index.html`，由 GitHub Pages 从 `main` 的 `/docs` 提供。它复用了应用的 Sodium 深色主题和色板，没有额外依赖。

社交卡片（`docs/og.jpg`，应用的 `src/app/opengraph-image.jpg` 和 `twitter-image.jpg` 也是它）由 `scripts/og/og.html` 绘制。改完之后运行 `scripts/og/render.sh`（需要 Chrome）重新生成。

界面使用 [Sodium](https://design.how/systems/sodium) 设计系统（深色主题），从 design.how 注册表安装到 `src/components/sodium`。构建或修改界面时遵循 `.claude/skills/sodium/SKILL.md` 里的规则。

Logo（`src/app/icon.svg`）是深色底上四个镜像的橙色渐变椭圆。标题栏里的同一个图形由 `src/components/app-mark.tsx` 绘制。

## 隐私

没有账号、没有分析统计、没有云服务。音频、分析结果和录音都留在浏览器里，以及运行应用的机器上的 `data` 文件夹里。分轨和歌词转写在那台机器上运行，临时文件在结果返回后删除；AI 过渡跑在本地 Ollama 模型上。应用只监听 localhost。唯一的对外请求是你主动发起的那一个：**From link** 会访问你粘贴的网站。

## 许可与致谢

MIT，见 [LICENSE](LICENSE)。那种像硬件控制器的外观是独立的 HTML/CSS 重新创作，不是任何硬件厂商的固件或代码。

基于 [Next.js](https://nextjs.org)、[React](https://react.dev)、[GSAP](https://gsap.com)、[Demucs](https://github.com/facebookresearch/demucs)、[whisper.cpp](https://github.com/ggml-org/whisper.cpp)、[Ollama](https://ollama.com)、[Base UI](https://base-ui.com)、[Tailwind CSS](https://tailwindcss.com) 和 [ffmpeg](https://ffmpeg.org) 构建。完整清单见 `THIRD-PARTY-NOTICES.md`。
