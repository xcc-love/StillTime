import 'dart:async';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:sherpa_onnx/sherpa_onnx.dart' as sherpa;
import 'native_bridge.dart';

/// 离线中文流式语音识别服务（基于 sherpa_onnx Zipformer-zh-14M）
/// 完全本地推理，不依赖系统 SpeechRecognizer 与网络，全机型行为一致。
class OfflineAsrService {
  OfflineAsrService._();
  static final OfflineAsrService instance = OfflineAsrService._();

  static const EventChannel _pcmChannel =
      EventChannel('com.stilltime.stilltime/audio_pcm_stream');

  sherpa.OnlineRecognizer? _recognizer;
  StreamSubscription<dynamic>? _pcmSub;
  Timer? _timeoutTimer;
  Completer<Map<String, dynamic>>? _activeCompleter;
  bool _bindingsInited = false;
  bool _isListening = false;

  bool get isListening => _isListening;

  /// 执行一次离线中文语音指令识别
  /// 返回值格式与 NativeBridge.startVoiceListen() 保持一致：
  /// - `{'status': 'ok', 'text': '识别到的中文'}`
  /// - `{'status': 'empty'}`
  /// - `{'status': 'permission_denied'}`
  /// - `{'status': 'locked'}`
  /// - `{'status': 'cancelled'}`
  /// - `{'status': 'error', 'message': '...'}`
  Future<Map<String, dynamic>> listen({
    ValueChanged<String>? onPartialText,
    Duration maxDuration = const Duration(seconds: 8),
  }) async {
    if (_isListening) {
      await cancel();
    }

    final micGranted = await NativeBridge.checkMicPermission();
    if (!micGranted) {
      await NativeBridge.requestMicPermission();
      return const {'status': 'permission_denied'};
    }

    try {
      await _ensureRecognizerReady();
    } catch (e) {
      debugPrint('[OfflineAsrService] init failed: $e');
      return {'status': 'error', 'message': e.toString()};
    }

    final recognizer = _recognizer;
    if (recognizer == null) {
      return const {'status': 'error', 'message': 'recognizer not ready'};
    }

    final micOk = await NativeBridge.startWakeAudioStream();
    if (!micOk) {
      return const {'status': 'locked'};
    }

    final stream = recognizer.createStream();
    final completer = Completer<Map<String, dynamic>>();
    _activeCompleter = completer;
    _isListening = true;
    var lastText = '';

    Future<void> finish(Map<String, dynamic> result) async {
      if (!_isListening && completer.isCompleted) return;
      _isListening = false;
      _timeoutTimer?.cancel();
      _timeoutTimer = null;
      await _pcmSub?.cancel();
      _pcmSub = null;
      await NativeBridge.stopWakeAudioStream();
      try {
        stream.free();
      } catch (_) {}
      if (identical(_activeCompleter, completer)) {
        _activeCompleter = null;
      }
      if (!completer.isCompleted) {
        completer.complete(result);
      }
    }

    _timeoutTimer = Timer(maxDuration, () {
      if (lastText.isNotEmpty) {
        finish({'status': 'ok', 'text': lastText});
      } else {
        finish(const {'status': 'empty'});
      }
    });

    _pcmSub = _pcmChannel.receiveBroadcastStream().listen(
      (chunk) {
        if (!_isListening || completer.isCompleted) return;
        if (chunk is! Uint8List || chunk.isEmpty) return;

        final samples = _pcm16ToFloat32(chunk);
        stream.acceptWaveform(samples: samples, sampleRate: 16000);
        while (recognizer.isReady(stream)) {
          recognizer.decode(stream);
        }

        final text = recognizer.getResult(stream).text.trim();
        if (text.isNotEmpty && text != lastText) {
          lastText = text;
          onPartialText?.call(text);
        }

        if (recognizer.isEndpoint(stream) && lastText.isNotEmpty) {
          finish({'status': 'ok', 'text': lastText});
        }
      },
      onError: (Object err) {
        debugPrint('[OfflineAsrService] stream error: $err');
        finish(lastText.isNotEmpty
            ? {'status': 'ok', 'text': lastText}
            : {'status': 'error', 'message': err.toString()});
      },
    );

    return completer.future;
  }

  /// 取消当前正在进行的聆听并释放麦克风
  Future<void> cancel() async {
    _isListening = false;
    _timeoutTimer?.cancel();
    _timeoutTimer = null;
    await _pcmSub?.cancel();
    _pcmSub = null;
    await NativeBridge.stopWakeAudioStream();
    final completer = _activeCompleter;
    _activeCompleter = null;
    if (completer != null && !completer.isCompleted) {
      completer.complete(const {'status': 'cancelled'});
    }
  }

  /// 释放底层 C++ 识别器资源
  Future<void> dispose() async {
    await cancel();
    _recognizer?.free();
    _recognizer = null;
  }

  Future<void> _ensureRecognizerReady() async {
    if (_recognizer != null) return;
    if (!_bindingsInited) {
      sherpa.initBindings();
      _bindingsInited = true;
    }

    final dir = await getApplicationSupportDirectory();
    final asrDir = Directory('${dir.path}/asr');
    if (!asrDir.existsSync()) {
      asrDir.createSync(recursive: true);
    }

    final encoderPath = await _copyAssetOnce(
      'assets/asr/encoder.int8.onnx',
      '${asrDir.path}/encoder.int8.onnx',
    );
    final decoderPath = await _copyAssetOnce(
      'assets/asr/decoder.int8.onnx',
      '${asrDir.path}/decoder.int8.onnx',
    );
    final joinerPath = await _copyAssetOnce(
      'assets/asr/joiner.int8.onnx',
      '${asrDir.path}/joiner.int8.onnx',
    );
    final tokensPath = await _copyAssetOnce(
      'assets/asr/tokens.txt',
      '${asrDir.path}/tokens.txt',
    );

    final config = sherpa.OnlineRecognizerConfig(
      model: sherpa.OnlineModelConfig(
        transducer: sherpa.OnlineTransducerModelConfig(
          encoder: encoderPath,
          decoder: decoderPath,
          joiner: joinerPath,
        ),
        tokens: tokensPath,
        numThreads: 2,
        provider: 'cpu',
      ),
      decodingMethod: 'greedy_search',
      enableEndpoint: true,
      rule1MinTrailingSilence: 2.0,
      rule2MinTrailingSilence: 1.0,
      rule3MinUtteranceLength: 10.0,
    );

    _recognizer = sherpa.OnlineRecognizer(config);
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
    // 远场或轻声安全软增益
    if (peak > 0.008 && peak < 0.22) {
      final gain = (0.35 / peak).clamp(1.0, 2.5);
      for (int i = 0; i < count; i++) {
        out[i] = (out[i] * gain).clamp(-1.0, 1.0);
      }
    }
    return out;
  }
}
