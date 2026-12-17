# StillTime · 安卓横屏待机显示

基于 Flutter + Android 原生 Kotlin 开发的类苹果 StandBy 横屏待机时钟应用。支持**无需充电横置自动唤醒**、锁屏上方直接显示、OLED 防烧屏位移与暗光夜间红光护眼。

## 核心功能

- **三款高质感表盘**：双列小组件、流体巨幕文字、精密机械翻页。
- **个性化定制**：每款表盘支持限长自定义文字（最多 12 字）、色调选择、数字排版风格、显示元素开关及画面缩放。
- **低功耗后台监听**：纯原生 Kotlin 前台服务（不加载 `FlutterEngine`），默认无需充电即可在亮屏或锁屏横置时自动唤醒待机界面。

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

由于端侧高精度语音模型体积超过 GitHub 单文件 `100 MB` 限制，大模型 `.onnx` / `.onnx.gz` 文件已加入 `.gitignore`。克隆仓库后请下载以下开源模型并按目录放置（若项目启用了 `.gz` 压缩资产，请用 gzip 压缩为 `.onnx.gz`）：

- **`assets/asr/`**（流式中文语音识别）：`sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30` 中的 `encoder.int8.onnx`、`decoder.onnx`、`joiner.int8.onnx`
- **`assets/tts_zh/`**（中文默认女声）：`matcha-icefall-zh-baker` 中的 `model-steps-3.onnx` 与声码器 `vocos-22khz-univ.onnx`
- **`assets/tts_en/`**（英文单词卡美式女声）：`vits-ljs` 中的 `vits-ljs.int8.onnx`（或 `vits-ljs.onnx`）
