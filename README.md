# StillTime · 安卓横屏待机显示

基于 Flutter + Android 原生 Kotlin 开发的类苹果 StandBy 横屏待机时钟应用。支持**无需充电横置自动唤醒**、锁屏上方直接显示、OLED 防烧屏位移与暗光夜间红光护眼。

## 核心功能

- **七款高质感卡片**：流体巨幕文字、双列小组件、精密机械翻页、英语单词卡、漂浮小帆船、AI 助手、字符小鱼缸。
- **端侧离线语音能力**：基于 `sherpa_onnx` 实现离线唤醒词、高精度中文流式语音识别（STT）与中英双专精语音合成（TTS），无网络与全安卓机型行为一致。
- **个性化定制**：每款卡片支持自定义短句（最多 12 字）、专属色板、数字排版风格、显示元素开关及画面缩放。
- **低功耗后台监听**：纯原生 Kotlin 前台服务（不加载 `FlutterEngine`），默认无需充电即可在亮屏或锁屏横置时自动唤醒待机界面，支持全局 OLED 防烧屏位移与暗光夜间红光护眼。

---

## 环境准备

- Flutter SDK（已验证版本：`3.47.3`）
- Android SDK（`compileSdk` / `targetSdk` 由 Flutter 工具链管理）
- 一台开启了“USB 调试”的安卓真机（推荐，便于测试重力传感器与锁屏唤醒）或 Android 模拟器

---

## 运行与调试

### 1. 安装依赖

```powershell
flutter pub get
```

### 2. 检查可用设备

```powershell
flutter devices
```

### 3. 启动调试运行

```powershell
flutter run
```

运行后可在终端使用快捷键：
- `r`：热重载（修改 Flutter UI/表盘后即时生效）
- `R`：热重启
- `q`：退出调试

### 4. 核心功能调试步骤

#### 快速预览表盘 UI
1. 点击主页任意表盘卡片进入编辑抽屉，可修改自定义文字（最多 12 字）、配色与排版后点击**“设为当前待机屏幕”**。
2. 点击主页右上角**“全屏预览 ↗”**，直接拉起独立横屏待机页（双击屏幕或向上滑动退出）。

#### 调试“无需充电 + 横屏/锁屏自动唤醒”
1. 点击主页右上角**“开启自动待机”**（或底部**“自动唤醒条件与权限引导”**）：
   - 确认**“仅在充电时触发”**处于关闭状态。
   - 开启**“悬浮窗 / 上层显示权限”**与**“后台通知权限”**，建议开启**“忽略电池优化”**。
   - **国产手机（小米/OPPO/vivo/华为）**：点击**“国产手机额外设置”**，在系统权限页中打开**“锁屏显示”**与**“后台弹出界面”**。
2. 回到桌面或点亮锁屏界面，将手机横置保持静止 **1.2 秒**，会自动弹出横屏待机界面；竖回保持 **1.8 秒**自动关闭。

#### 查看原生服务日志

```powershell
adb logcat -s AndroidRuntime:E FlutterActivity:E StandByMonitorService:D
```

### 5. 静态检查与单元测试

```powershell
flutter analyze
flutter test
```

---

## 打包发布

> 注：本项目已在 `android/gradle.properties` 中配置 `kotlin.incremental=false`，以避免 Windows 跨盘符路径下的 Kotlin 增量编译问题。

### 1. 打包测试版 APK（Debug）

```powershell
flutter build apk --debug
```
输出路径：`build\app\outputs\flutter-apk\app-debug.apk`

直接安装到已连接的手机：

```powershell
flutter install
```

### 2. 打包正式版 APK（Release）

```powershell
flutter build apk --release
```
输出路径：`build\app\outputs\flutter-apk\app-release.apk`

如需按 CPU 架构分包以减小安装包体积：

```powershell
flutter build apk --release --split-per-abi
```

### 3. 打包 Google Play / 应用商店包（AAB）

```powershell
flutter build appbundle --release
```
输出路径：`build\app\outputs\bundle\release\app-release.aab`

> **正式发布签名提示**：当前 `android/app/build.gradle.kts` 中 `release` 构建类型默认使用 `debug` 签名配置以便快速测试。正式上架前，请生成正式 `.jks` 签名密钥并在 `android/key.properties` 与 `android/app/build.gradle.kts` 中配置正式 `signingConfigs`。

---

## 离线语音模型资源（端侧 STT / TTS）

由于端侧高精度语音模型体积超过 GitHub 单文件 `100 MB` 限制，`assets/asr/`、`assets/tts_zh/`、`assets/tts_en/` 下的 `.onnx` / `.onnx.gz` 大模型文件已加入 `.gitignore`（词表 `tokens.txt`、`lexicon.txt`、`*.fst` 及轻量唤醒词模型 `assets/kws/` 已随仓库自带）。

克隆仓库后，推荐直接使用项目内置的一键脚本自动完成**下载、INT8 量化、压缩与目录引入**：

### 1. 一键安装脚本（推荐）

支持 **macOS / Linux / Windows Git Bash**（需已安装 `curl`、`tar`、`gzip` 及 Python 3，缺少 `onnx`/`onnxruntime` 时脚本会自动安装）：

```bash
# 在项目根目录执行
./scripts/setup_models.sh
```

常用参数与环境变量：
- **国内网络加速下载**：`GH_PROXY=https://gh-proxy.org/ ./scripts/setup_models.sh`
- **复用已手动下载的压缩包**：默认自动复用 `~/Downloads` 下的模型包，也可通过 `DOWNLOAD_DIR=/你的目录 ./scripts/setup_models.sh` 指定目录
- **强制重新下载并量化**：`./scripts/setup_models.sh --force`
- **无 Python 环境时跳过量化**（直接压缩原版 FP32）：`./scripts/setup_models.sh --no-quant`

脚本会自动完成以下处理：
1. 下载中文流式 ASR（已官方 INT8）、中文 TTS 声学模型（Matcha）、中文 TTS 声码器（Vocos）、英文 TTS（vits-ljs）；
2. 对 `model-steps-3.onnx` 和 `vits-ljs.onnx` 执行 **INT8 动态量化**（保持声码器 `vocos-22khz-univ.onnx` 为 FP32 以保障音质，合计减少约 `112 MB` 体积）；
3. 自动 `gzip -9` 压缩并放置到 `assets/asr/`、`assets/tts_zh/`、`assets/tts_en/`，已存在的文件会自动跳过。

脚本执行完成后，直接运行项目即可：

```bash
flutter pub get && flutter run
```

---

### 2. 手动下载与引入（备选）

如果希望手动操作，以下为 GitHub 官方模型下载地址：

1. **流式高精度中文语音识别（STT）**：
   - https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30.tar.bz2
2. **中文专精女声（AI 助手 TTS）**：
   - https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/matcha-icefall-zh-baker.tar.bz2
3. **中文 TTS 声码器（Vocos 22kHz）**：
   - https://github.com/k2-fsa/sherpa-onnx/releases/download/vocoder-models/vocos-22khz-univ.onnx
4. **英文专精美式女声（英语单词卡 TTS）**：
   - https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-ljs.tar.bz2

将上述 4 个文件放到 `~/Downloads` 后，执行 `./scripts/setup_models.sh` 即可自动复用本地文件完成量化与引入；或手动解压、压缩为 `.onnx.gz` 并按如下映射放入项目目录：

| 源模型文件 | 压缩后的目标路径（项目内） |
| :--- | :--- |
| `sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/encoder.int8.onnx` | `assets/asr/encoder.int8.onnx.gz` |
| `sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/decoder.onnx` | `assets/asr/decoder.onnx.gz` |
| `sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/joiner.int8.onnx` | `assets/asr/joiner.int8.onnx.gz` |
| `matcha-icefall-zh-baker/model-steps-3.onnx` | `assets/tts_zh/model-steps-3.onnx.gz` |
| `vocos-22khz-univ.onnx` | `assets/tts_zh/vocos-22khz-univ.onnx.gz` |
| `vits-ljs/vits-ljs.onnx`（推荐 INT8 量化后） | `assets/tts_en/vits-ljs.int8.onnx.gz` |

**Git Bash 一键解压并引入示例**（假设 4 个文件在 `~/Downloads`，在项目根目录执行）：

```bash
mkdir -p /tmp/st_models
tar -xjf ~/Downloads/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30.tar.bz2 -C /tmp/st_models
tar -xjf ~/Downloads/matcha-icefall-zh-baker.tar.bz2 -C /tmp/st_models
tar -xjf ~/Downloads/vits-ljs.tar.bz2 -C /tmp/st_models

gzip -c /tmp/st_models/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/encoder.int8.onnx > assets/asr/encoder.int8.onnx.gz
gzip -c /tmp/st_models/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/decoder.onnx > assets/asr/decoder.onnx.gz
gzip -c /tmp/st_models/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/joiner.int8.onnx > assets/asr/joiner.int8.onnx.gz
gzip -c /tmp/st_models/matcha-icefall-zh-baker/model-steps-3.onnx > assets/tts_zh/model-steps-3.onnx.gz
gzip -c ~/Downloads/vocos-22khz-univ.onnx > assets/tts_zh/vocos-22khz-univ.onnx.gz
gzip -c /tmp/st_models/vits-ljs/vits-ljs.onnx > assets/tts_en/vits-ljs.int8.onnx.gz

rm -rf /tmp/st_models
```

放置完成后，直接执行 `flutter pub get` 与 `flutter run` / `flutter build apk` 即可完成打包。
