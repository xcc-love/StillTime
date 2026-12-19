#!/usr/bin/env bash
# StillTime 端侧语音模型一键下载、INT8 量化与引入脚本
# 兼容 macOS / Linux / Windows Git Bash
#
# 用法：
#   ./scripts/setup_models.sh              # 默认：自动下载、INT8 量化并放入 assets/（已存在则跳过）
#   ./scripts/setup_models.sh --force      # 强制重新下载、量化并覆盖已有模型
#   ./scripts/setup_models.sh --no-quant   # 跳过 INT8 量化，直接压缩原版 FP32 模型
#   GH_PROXY=https://gh-proxy.org/ ./scripts/setup_models.sh   # 通过 GitHub 代理加速下载
#   DOWNLOAD_DIR=~/Downloads ./scripts/setup_models.sh         # 指定已下载压缩包的缓存目录

set -euo pipefail

# ---------------- 参数解析 ----------------
FORCE=0
NO_QUANT=0
for arg in "$@"; do
  case "$arg" in
    --force|-f) FORCE=1 ;;
    --no-quant) NO_QUANT=1 ;;
    --help|-h)
      sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "未知参数: $arg（使用 --help 查看用法）" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

DOWNLOAD_DIR="${DOWNLOAD_DIR:-$HOME/Downloads}"
GH_PROXY="${GH_PROXY:-}"
# 若设置了 GH_PROXY 且末尾没有 /，自动补齐
if [[ -n "$GH_PROXY" && "${GH_PROXY}" != */ ]]; then
  GH_PROXY="${GH_PROXY}/"
fi

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/stilltime_models.XXXXXX")"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

# ---------------- 模型下载地址 ----------------
ASR_ARCHIVE="sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30.tar.bz2"
ASR_DIR_NAME="sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30"
ASR_URL="${GH_PROXY}https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${ASR_ARCHIVE}"

TTS_ZH_ARCHIVE="matcha-icefall-zh-baker.tar.bz2"
TTS_ZH_DIR_NAME="matcha-icefall-zh-baker"
TTS_ZH_URL="${GH_PROXY}https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${TTS_ZH_ARCHIVE}"

VOCODER_FILE="vocos-22khz-univ.onnx"
VOCODER_URL="${GH_PROXY}https://github.com/k2-fsa/sherpa-onnx/releases/download/vocoder-models/${VOCODER_FILE}"

TTS_EN_ARCHIVE="vits-ljs.tar.bz2"
TTS_EN_DIR_NAME="vits-ljs"
TTS_EN_URL="${GH_PROXY}https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${TTS_EN_ARCHIVE}"

# ---------------- 工具函数 ----------------
log() {
  printf '\033[1;34m[setup_models]\033[0m %s\n' "$*" >&2
}

warn() {
  printf '\033[1;33m[setup_models]\033[0m %s\n' "$*" >&2
}

need_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "错误：未找到必需命令 '$1'，请先安装后再运行。" >&2
    exit 1
  fi
}

need_cmd curl
need_cmd tar
need_cmd gzip

mkdir -p "$DOWNLOAD_DIR" assets/asr assets/tts_zh assets/tts_en

file_ready() {
  [[ "$FORCE" -eq 0 && -s "$1" ]]
}

download_if_needed() {
  local url="$1"
  local filename="$2"
  local dest="$DOWNLOAD_DIR/$filename"

  if [[ -s "$dest" && "$FORCE" -eq 0 ]]; then
    log "复用本地已下载文件: $dest"
    echo "$dest"
    return 0
  fi

  log "正在下载: $filename"
  log "来源: $url"
  curl -fSL -C - --retry 3 --retry-delay 2 "$url" -o "$dest.part" >&2
  mv "$dest.part" "$dest"
  echo "$dest"
}

PYTHON_BIN=""
QUANT_READY=0

ensure_quant_env() {
  if [[ "$NO_QUANT" -eq 1 || "$QUANT_READY" -eq 1 ]]; then
    return 0
  fi

  if command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
  elif command -v python >/dev/null 2>&1; then
    PYTHON_BIN="python"
  else
    echo "错误：未找到 python3/python，无法执行 INT8 量化。请安装 Python 3，或添加 --no-quant 参数跳过量化。" >&2
    exit 1
  fi

  if ! "$PYTHON_BIN" -c "import onnx, onnxruntime" >/dev/null 2>&1; then
    log "检测到缺少 Python 量化依赖，正在临时虚拟环境中安装（脚本结束后自动清除，不污染系统环境）..."
    local venv_dir="$TMP_DIR/quant_venv"
    "$PYTHON_BIN" -m venv "$venv_dir"
    if [[ -x "$venv_dir/bin/python" ]]; then
      PYTHON_BIN="$venv_dir/bin/python"
    elif [[ -x "$venv_dir/Scripts/python.exe" ]]; then
      PYTHON_BIN="$venv_dir/Scripts/python.exe"
    else
      echo "错误：临时虚拟环境创建失败。" >&2
      exit 1
    fi
    if ! "$PYTHON_BIN" -m pip install -q -i https://mirrors.aliyun.com/pypi/simple/ onnx onnxruntime; then
      warn "阿里云 PyPI 镜像安装失败，尝试回退官方源..."
      "$PYTHON_BIN" -m pip install -q onnx onnxruntime
    fi
  fi

  QUANT_READY=1
}

quantize_onnx() {
  local src="$1"
  local dst="$2"

  if [[ "$NO_QUANT" -eq 1 ]]; then
    cp "$src" "$dst"
    return 0
  fi

  ensure_quant_env
  log "正在对 $(basename "$src") 执行 INT8 动态量化并校验..."
  "$PYTHON_BIN" - "$src" "$dst" <<'PY'
import os
import sys
import onnx
import onnxruntime as ort
from onnxruntime.quantization import QuantType, quantize_dynamic

src_path, dst_path = sys.argv[1], sys.argv[2]
orig = onnx.load(src_path)
orig_meta = {p.key: p.value for p in orig.metadata_props}

quantize_dynamic(
    model_input=src_path,
    model_output=dst_path,
    weight_type=QuantType.QUInt8,
)

# 确保 sherpa-onnx 依赖的模型 metadata 完整保留
qmodel = onnx.load(dst_path)
q_meta = {p.key: p.value for p in qmodel.metadata_props}
missing = [k for k in orig_meta if k not in q_meta]
if missing:
    for k in missing:
        prop = qmodel.metadata_props.add()
        prop.key = k
        prop.value = orig_meta[k]
    onnx.save(qmodel, dst_path)

# 校验量化后模型可被 ONNX Runtime 正常加载
ort.InferenceSession(dst_path, providers=["CPUExecutionProvider"])
src_mb = os.path.getsize(src_path) / (1024 * 1024)
dst_mb = os.path.getsize(dst_path) / (1024 * 1024)
print(f"  量化完成: {src_mb:.2f} MB -> {dst_mb:.2f} MB（已校验可正常加载）")
PY
}

# ---------------- 1. 中文流式语音识别（ASR，官方已 INT8） ----------------
if file_ready "assets/asr/encoder.int8.onnx.gz" \
  && file_ready "assets/asr/decoder.onnx.gz" \
  && file_ready "assets/asr/joiner.int8.onnx.gz"; then
  log "跳过中文 ASR 模型（已存在）"
else
  asr_pkg="$(download_if_needed "$ASR_URL" "$ASR_ARCHIVE")"
  log "正在解压并压缩中文 ASR 模型..."
  tar -xjf "$asr_pkg" -C "$TMP_DIR"
  gzip -9 -c "$TMP_DIR/$ASR_DIR_NAME/encoder.int8.onnx" > assets/asr/encoder.int8.onnx.gz
  gzip -9 -c "$TMP_DIR/$ASR_DIR_NAME/decoder.onnx" > assets/asr/decoder.onnx.gz
  gzip -9 -c "$TMP_DIR/$ASR_DIR_NAME/joiner.int8.onnx" > assets/asr/joiner.int8.onnx.gz
fi

# ---------------- 2. 中文 TTS 声学模型（Matcha，INT8 量化） ----------------
if file_ready "assets/tts_zh/model-steps-3.onnx.gz"; then
  log "跳过中文 TTS 声学模型（已存在）"
else
  zh_pkg="$(download_if_needed "$TTS_ZH_URL" "$TTS_ZH_ARCHIVE")"
  log "正在解压中文 TTS 声学模型..."
  tar -xjf "$zh_pkg" -C "$TMP_DIR"
  quantize_onnx \
    "$TMP_DIR/$TTS_ZH_DIR_NAME/model-steps-3.onnx" \
    "$TMP_DIR/model-steps-3.quant.onnx"
  gzip -9 -c "$TMP_DIR/model-steps-3.quant.onnx" > assets/tts_zh/model-steps-3.onnx.gz
fi

# ---------------- 3. 中文 TTS 声码器（Vocos，保持 FP32 保底音质） ----------------
if file_ready "assets/tts_zh/vocos-22khz-univ.onnx.gz"; then
  log "跳过中文 TTS 声码器（已存在）"
else
  vocoder_src="$(download_if_needed "$VOCODER_URL" "$VOCODER_FILE")"
  log "正在压缩中文 TTS 声码器..."
  gzip -9 -c "$vocoder_src" > assets/tts_zh/vocos-22khz-univ.onnx.gz
fi

# ---------------- 4. 英文 TTS（vits-ljs，INT8 量化） ----------------
if file_ready "assets/tts_en/vits-ljs.int8.onnx.gz"; then
  log "跳过英文 TTS 模型（已存在）"
else
  en_pkg="$(download_if_needed "$TTS_EN_URL" "$TTS_EN_ARCHIVE")"
  log "正在解压英文 TTS 模型..."
  tar -xjf "$en_pkg" -C "$TMP_DIR"
  quantize_onnx \
    "$TMP_DIR/$TTS_EN_DIR_NAME/vits-ljs.onnx" \
    "$TMP_DIR/vits-ljs.int8.onnx"
  gzip -9 -c "$TMP_DIR/vits-ljs.int8.onnx" > assets/tts_en/vits-ljs.int8.onnx.gz
fi

# ---------------- 结果汇总 ----------------
log "全部端侧语音模型已就绪："
ls -lh \
  assets/asr/encoder.int8.onnx.gz \
  assets/asr/decoder.onnx.gz \
  assets/asr/joiner.int8.onnx.gz \
  assets/tts_zh/model-steps-3.onnx.gz \
  assets/tts_zh/vocos-22khz-univ.onnx.gz \
  assets/tts_en/vits-ljs.int8.onnx.gz

log "下一步执行: flutter pub get && flutter run"
