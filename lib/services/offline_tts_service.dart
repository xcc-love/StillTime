import 'dart:async';
import 'dart:io';
import 'dart:isolate';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:sherpa_onnx/sherpa_onnx.dart' as sherpa;
import '../utils/asset_extractor.dart';

/// 中英双专精端侧离线语音合成服务（基于 sherpa_onnx + 独立后台 Worker Isolate）
/// - 中文（AI助手）：matcha-icefall-zh-baker + vocos-22khz-univ 温润女声
/// - 英文（单词卡）：vits-ljs 纯正美式女声
/// - 模型加载与语音合成全部在后台 Isolate 执行，不阻塞 Flutter UI 动画
/// - 中英文模型互斥驻留，避免双大模型同时占用 Native 堆导致 OOM
class OfflineTtsService {
  OfflineTtsService._();
  static final OfflineTtsService instance = OfflineTtsService._();

  static const MethodChannel _channel =
      MethodChannel('com.stilltime.stilltime/standby_control');

  Isolate? _workerIsolate;
  SendPort? _workerSendPort;
  ReceivePort? _mainReceivePort;
  Future<SendPort>? _startingWorker;
  final Map<int, Completer<Map<String, dynamic>>> _pendingRequests = {};
  int _nextReqId = 0;
  int _playGeneration = 0;

  /// 尝试使用端侧离线模型朗读；返回 true 表示已完成离线播放（或被主动打断），
  /// 返回 false 表示端侧不可用需由调用方回退至系统 TTS
  Future<bool> speak(String text, {String lang = 'en-US'}) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return true;

    final gen = ++_playGeneration;
    await _stopPcmNative();

    try {
      final isZh = lang.toLowerCase().startsWith('zh');
      final modelPaths =
          isZh ? await _prepareZhModelPaths() : await _prepareEnModelPaths();
      if (gen != _playGeneration) return true;

      final sendPort = await _ensureWorker();
      if (gen != _playGeneration) return true;

      final reqId = ++_nextReqId;
      final completer = Completer<Map<String, dynamic>>();
      _pendingRequests[reqId] = completer;

      sendPort.send({
        'cmd': 'synth',
        'id': reqId,
        'isZh': isZh,
        'text': trimmed,
        'speed': isZh ? 1.0 : 0.94,
        'paths': modelPaths,
      });

      final res = await completer.future;
      if (gen != _playGeneration) return true;

      if (res['ok'] != true) {
        debugPrint('[OfflineTtsService] worker synth failed: ${res['error']}');
        return false;
      }

      final transferable = res['pcm'] as TransferableTypedData?;
      final sampleRate = res['sampleRate'] as int? ?? 0;
      if (transferable == null || sampleRate <= 0) return false;

      final pcmBytes = transferable.materialize().asUint8List();
      if (pcmBytes.isEmpty || gen != _playGeneration) return true;

      await _channel.invokeMethod<void>('playPcmAudio', {
        'pcm': pcmBytes,
        'sampleRate': sampleRate,
      });
      return true;
    } catch (e) {
      debugPrint('[OfflineTtsService] speak failed ($lang): $e');
      return false;
    }
  }

  /// 立即打断当前离线语音播报
  Future<void> stop() async {
    _playGeneration++;
    await _stopPcmNative();
  }

  /// 释放底层后台 Isolate 与 C++ 模型内存
  Future<void> dispose() async {
    await stop();
    final port = _workerSendPort;
    _workerSendPort = null;
    _startingWorker = null;

    if (port != null) {
      try {
        port.send({'cmd': 'dispose'});
      } catch (_) {}
    }

    for (final c in _pendingRequests.values) {
      if (!c.isCompleted) {
        c.complete(const {'ok': false, 'error': 'disposed'});
      }
    }
    _pendingRequests.clear();

    _mainReceivePort?.close();
    _mainReceivePort = null;
    _workerIsolate?.kill(priority: Isolate.immediate);
    _workerIsolate = null;
  }

  Future<void> _stopPcmNative() async {
    try {
      await _channel.invokeMethod<void>('stopPcmAudio');
    } catch (_) {}
  }

  Future<SendPort> _ensureWorker() {
    final existing = _workerSendPort;
    if (existing != null) return Future.value(existing);
    final pending = _startingWorker;
    if (pending != null) return pending;

    final future = _spawnWorker();
    _startingWorker = future;
    return future;
  }

  Future<SendPort> _spawnWorker() async {
    final receivePort = ReceivePort();
    _mainReceivePort = receivePort;
    final readyCompleter = Completer<SendPort>();

    receivePort.listen((message) {
      if (message is SendPort) {
        _workerSendPort = message;
        if (!readyCompleter.isCompleted) {
          readyCompleter.complete(message);
        }
        return;
      }
      if (message is Map<String, dynamic>) {
        final id = message['id'] as int?;
        if (id != null) {
          final completer = _pendingRequests.remove(id);
          if (completer != null && !completer.isCompleted) {
            completer.complete(message);
          }
        }
      }
    });

    _workerIsolate = await Isolate.spawn(_ttsWorkerMain, receivePort.sendPort);
    return readyCompleter.future;
  }

  Future<Map<String, String>> _prepareZhModelPaths() async {
    final dir = await getApplicationSupportDirectory();
    AssetExtractor.removeLegacyDirs(dir.path, const ['tts_zh_matcha']);
    final zhDir = Directory('${dir.path}/tts_zh_matcha_q1');
    if (!zhDir.existsSync()) {
      zhDir.createSync(recursive: true);
    }

    final acoustic = await AssetExtractor.extractOnce(
      'assets/tts_zh/model-steps-3.onnx.gz',
      '${zhDir.path}/model-steps-3.onnx',
    );
    final vocoder = await AssetExtractor.extractOnce(
      'assets/tts_zh/vocos-22khz-univ.onnx.gz',
      '${zhDir.path}/vocos-22khz-univ.onnx',
    );
    final lexicon = await AssetExtractor.extractOnce(
      'assets/tts_zh/lexicon.txt',
      '${zhDir.path}/lexicon.txt',
    );
    final tokens = await AssetExtractor.extractOnce(
      'assets/tts_zh/tokens.txt',
      '${zhDir.path}/tokens.txt',
    );
    final dateFst = await AssetExtractor.extractOnce(
      'assets/tts_zh/date.fst',
      '${zhDir.path}/date.fst',
    );
    final phoneFst = await AssetExtractor.extractOnce(
      'assets/tts_zh/phone.fst',
      '${zhDir.path}/phone.fst',
    );
    final numberFst = await AssetExtractor.extractOnce(
      'assets/tts_zh/number.fst',
      '${zhDir.path}/number.fst',
    );

    return {
      'acoustic': acoustic,
      'vocoder': vocoder,
      'lexicon': lexicon,
      'tokens': tokens,
      'ruleFsts': '$dateFst,$phoneFst,$numberFst',
    };
  }

  Future<Map<String, String>> _prepareEnModelPaths() async {
    final dir = await getApplicationSupportDirectory();
    AssetExtractor.removeLegacyDirs(dir.path, const ['tts_en_ljs', 'tts_en_melo']);
    final enDir = Directory('${dir.path}/tts_en_ljs_q1');
    if (!enDir.existsSync()) {
      enDir.createSync(recursive: true);
    }

    final model = await AssetExtractor.extractOnce(
      'assets/tts_en/vits-ljs.int8.onnx.gz',
      '${enDir.path}/vits-ljs.int8.onnx',
    );
    final lexicon = await AssetExtractor.extractOnce(
      'assets/tts_en/lexicon.txt',
      '${enDir.path}/lexicon.txt',
    );
    final tokens = await AssetExtractor.extractOnce(
      'assets/tts_en/tokens.txt',
      '${enDir.path}/tokens.txt',
    );

    return {
      'model': model,
      'lexicon': lexicon,
      'tokens': tokens,
    };
  }
}

/// 后台 Worker Isolate：承载 sherpa_onnx C++ 模型加载与语音合成，中英文模型互斥驻留
void _ttsWorkerMain(SendPort mainPort) {
  final workerPort = ReceivePort();
  mainPort.send(workerPort.sendPort);

  bool bindingsInited = false;
  sherpa.OfflineTts? activeTts;
  bool? activeIsZh;

  Uint8List float32ToPcm16(Float32List samples) {
    final bytes = Uint8List(samples.length * 2);
    final bd = ByteData.sublistView(bytes);
    for (int i = 0; i < samples.length; i++) {
      final clamped = samples[i].clamp(-1.0, 1.0);
      final pcm = (clamped * 32767.0).round().clamp(-32768, 32767);
      bd.setInt16(i * 2, pcm, Endian.little);
    }
    return bytes;
  }

  workerPort.listen((message) {
    if (message is! Map<String, dynamic>) return;
    final cmd = message['cmd'] as String?;

    if (cmd == 'dispose') {
      activeTts?.free();
      activeTts = null;
      activeIsZh = null;
      workerPort.close();
      return;
    }

    if (cmd == 'synth') {
      final id = message['id'] as int;
      final isZh = message['isZh'] as bool;
      final text = message['text'] as String;
      final speed = (message['speed'] as num).toDouble();
      final paths = Map<String, String>.from(message['paths'] as Map);

      try {
        if (!bindingsInited) {
          sherpa.initBindings();
          bindingsInited = true;
        }

        // 中英文模型互斥加载，切换语种时释放上一个模型内存
        if (activeTts != null && activeIsZh != isZh) {
          activeTts!.free();
          activeTts = null;
          activeIsZh = null;
        }

        if (activeTts == null) {
          if (isZh) {
            final config = sherpa.OfflineTtsConfig(
              model: sherpa.OfflineTtsModelConfig(
                matcha: sherpa.OfflineTtsMatchaModelConfig(
                  acousticModel: paths['acoustic']!,
                  vocoder: paths['vocoder']!,
                  lexicon: paths['lexicon']!,
                  tokens: paths['tokens']!,
                ),
                numThreads: 2,
                provider: 'cpu',
              ),
              ruleFsts: paths['ruleFsts']!,
            );
            activeTts = sherpa.OfflineTts(config);
          } else {
            final config = sherpa.OfflineTtsConfig(
              model: sherpa.OfflineTtsModelConfig(
                vits: sherpa.OfflineTtsVitsModelConfig(
                  model: paths['model']!,
                  lexicon: paths['lexicon']!,
                  tokens: paths['tokens']!,
                ),
                numThreads: 2,
                provider: 'cpu',
              ),
            );
            activeTts = sherpa.OfflineTts(config);
          }
          activeIsZh = isZh;
        }

        final audio = activeTts!.generate(text: text, sid: 0, speed: speed);
        if (audio.samples.isEmpty || audio.sampleRate <= 0) {
          mainPort.send({'id': id, 'ok': false, 'error': 'empty audio'});
          return;
        }

        final pcmBytes = float32ToPcm16(audio.samples);
        mainPort.send({
          'id': id,
          'ok': true,
          'sampleRate': audio.sampleRate,
          'pcm': TransferableTypedData.fromList([pcmBytes]),
        });
      } catch (e) {
        mainPort.send({'id': id, 'ok': false, 'error': e.toString()});
      }
    }
  });
}
