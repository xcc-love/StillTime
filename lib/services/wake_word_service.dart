import 'dart:async';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:sherpa_onnx/sherpa_onnx.dart' as sherpa;
import '../services/native_bridge.dart';
import '../utils/wake_word_tokenizer.dart';

/// 离线唤醒词监听服务（仅在 AI 助手全屏待机前台且解锁时运行，退出即释放）
class WakeWordService {
  WakeWordService._();
  static final WakeWordService instance = WakeWordService._();

  static const EventChannel _pcmChannel =
      EventChannel('com.stilltime.stilltime/audio_pcm_stream');

  sherpa.KeywordSpotter? _spotter;
  sherpa.OnlineStream? _stream;
  Set<String>? _validTokens;
  StreamSubscription<dynamic>? _pcmSub;

  String _loadedWakeWord = '';
  VoidCallback? _onDetected;
  bool _bindingsInited = false;
  bool _isRunning = false;
  bool _isPaused = false;

  bool get isRunning => _isRunning && !_isPaused;

  /// 启动离线唤醒词监听
  Future<bool> start({
    required String wakeWord,
    required VoidCallback onDetected,
  }) async {
    final cleanWord = WakeWordTokenizer.isValidLength(wakeWord)
        ? WakeWordTokenizer.sanitize(wakeWord)
        : WakeWordTokenizer.defaultWakeWord;

    try {
      await _ensureSpotterReady(cleanWord);
      if (_spotter == null || _stream == null) return false;

      _onDetected = onDetected;
      await _attachPcmStream();

      // 向原生请求开启 16kHz PCM 麦克风采集（若未解锁或无权限会返回 false）
      final micOk = await NativeBridge.startWakeAudioStream();
      if (!micOk) {
        await _pcmSub?.cancel();
        _pcmSub = null;
        return false;
      }

      _isPaused = false;
      _isRunning = true;
      return true;
    } catch (e) {
      debugPrint('[WakeWordService] start failed: $e');
      await stop();
      return false;
    }
  }

  /// 订阅原生 16kHz PCM 音频流（每次 start/resume 均需重新绑定，避免被 ASR 覆盖后收不到数据）
  Future<void> _attachPcmStream() async {
    await _pcmSub?.cancel();
    _pcmSub = _pcmChannel.receiveBroadcastStream().listen((chunk) {
      if (!_isRunning || _isPaused || _spotter == null || _stream == null) {
        return;
      }
      if (chunk is Uint8List && chunk.isNotEmpty) {
        final samples = _pcm16ToFloat32(chunk);
        _stream!.acceptWaveform(samples: samples, sampleRate: 16000);
        while (_spotter!.isReady(_stream!)) {
          _spotter!.decode(_stream!);
        }
        final res = _spotter!.getResult(_stream!);
        if (res.keyword.trim().isNotEmpty) {
          _spotter!.reset(_stream!);
          _onDetected?.call();
        }
      }
    });
  }

  /// 临时暂停唤醒检测（例如正在进行指令识别或 TTS 播报时，避免麦克风冲突与自唤醒）
  Future<void> pause() async {
    if (!_isRunning || _isPaused) return;
    _isPaused = true;
    await _pcmSub?.cancel();
    _pcmSub = null;
    await NativeBridge.stopWakeAudioStream();
  }

  /// 恢复唤醒检测（重新绑定 EventChannel 订阅后再开启原生音频采集）
  Future<bool> resume() async {
    if (!_isRunning || !_isPaused) return false;
    if (_spotter != null && _stream != null) {
      _spotter!.reset(_stream!);
    }
    await _attachPcmStream();
    final ok = await NativeBridge.startWakeAudioStream();
    if (ok) {
      _isPaused = false;
    } else {
      await _pcmSub?.cancel();
      _pcmSub = null;
    }
    return ok;
  }

  /// 彻底停止并释放底层 C++ 模型与麦克风资源，杜绝内存泄漏与后台耗电
  Future<void> stop() async {
    _isRunning = false;
    _isPaused = false;
    _onDetected = null;
    await _pcmSub?.cancel();
    _pcmSub = null;
    await NativeBridge.stopWakeAudioStream();

    _stream?.free();
    _stream = null;
    _spotter?.free();
    _spotter = null;
    _loadedWakeWord = '';
  }

  Future<void> _ensureSpotterReady(String cleanWord) async {
    if (!_bindingsInited) {
      sherpa.initBindings();
      _bindingsInited = true;
    }

    final dir = await getApplicationSupportDirectory();
    final kwsDir = Directory('${dir.path}/kws');
    if (!kwsDir.existsSync()) {
      kwsDir.createSync(recursive: true);
    }

    final encoderPath = await _copyAssetOnce('assets/kws/encoder.int8.onnx', '${kwsDir.path}/encoder.int8.onnx');
    final decoderPath = await _copyAssetOnce('assets/kws/decoder.onnx', '${kwsDir.path}/decoder.onnx');
    final joinerPath = await _copyAssetOnce('assets/kws/joiner.int8.onnx', '${kwsDir.path}/joiner.int8.onnx');
    final tokensPath = await _copyAssetOnce('assets/kws/tokens.txt', '${kwsDir.path}/tokens.txt');

    _validTokens ??= WakeWordTokenizer.parseValidTokens(
      await File(tokensPath).readAsString(),
    );

    final kwLine = WakeWordTokenizer.toKeywordLine(cleanWord, _validTokens!) ??
        WakeWordTokenizer.toKeywordLine(
          WakeWordTokenizer.defaultWakeWord,
          _validTokens!,
        )!;

    final keywordsFile = File('${kwsDir.path}/keywords.txt');
    await keywordsFile.writeAsString('$kwLine\n');

    if (_spotter != null && _loadedWakeWord == cleanWord && _stream != null) {
      _spotter!.reset(_stream!);
      return;
    }

    _stream?.free();
    _stream = null;
    _spotter?.free();
    _spotter = null;

    final config = sherpa.KeywordSpotterConfig(
      model: sherpa.OnlineModelConfig(
        transducer: sherpa.OnlineTransducerModelConfig(
          encoder: encoderPath,
          decoder: decoderPath,
          joiner: joinerPath,
        ),
        tokens: tokensPath,
        numThreads: 1,
        provider: 'cpu',
      ),
      keywordsFile: keywordsFile.path,
      keywordsScore: 2.0,
      keywordsThreshold: 0.11,
    );

    _spotter = sherpa.KeywordSpotter(config);
    _stream = _spotter!.createStream();
    _loadedWakeWord = cleanWord;
  }

  Future<String> _copyAssetOnce(String assetKey, String targetPath) async {
    final file = File(targetPath);
    if (!file.existsSync() || file.lengthSync() == 0) {
      final data = await rootBundle.load(assetKey);
      await file.writeAsBytes(
        data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes),
        flush: true,
      );
    }
    return targetPath;
  }

  Float32List _pcm16ToFloat32(Uint8List bytes) {
    final bd = ByteData.sublistView(bytes);
    final count = bytes.length ~/ 2;
    final out = Float32List(count);
    double peak = 0.0;
    for (int i = 0; i < count; i++) {
      final v = bd.getInt16(i * 2, Endian.little) / 32768.0;
      out[i] = v;
      final absV = v < 0 ? -v : v;
      if (absV > peak) peak = absV;
    }
    // 对远场或轻声语音进行安全软增益（仅在存在有效人声波动时放大，避免放大纯底噪）
    if (peak > 0.008 && peak < 0.22) {
      final gain = (0.35 / peak).clamp(1.0, 2.5);
      for (int i = 0; i < count; i++) {
        out[i] = (out[i] * gain).clamp(-1.0, 1.0);
      }
    }
    return out;
  }
}
