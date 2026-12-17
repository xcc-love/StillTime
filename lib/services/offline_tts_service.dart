import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:sherpa_onnx/sherpa_onnx.dart' as sherpa;
import '../utils/asset_extractor.dart';

/// 中英双专精端侧离线语音合成服务（基于 sherpa_onnx）
/// - 中文（AI助手）：matcha-icefall-zh-baker + vocos-22khz-univ 温润女声
/// - 英文（单词卡）：vits-ljs 纯正美式女声
/// 首次按需懒加载模型，合成后交由原生 AudioTrack 播放，支持随时打断
class OfflineTtsService {
  OfflineTtsService._();
  static final OfflineTtsService instance = OfflineTtsService._();

  static const MethodChannel _channel =
      MethodChannel('com.stilltime.stilltime/standby_control');

  bool _bindingsInited = false;
  sherpa.OfflineTts? _zhTts;
  sherpa.OfflineTts? _enTts;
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
      final tts = isZh ? await _ensureZhTts() : await _ensureEnTts();
      if (tts == null || gen != _playGeneration) {
        return gen != _playGeneration;
      }

      final audio = tts.generate(
        text: trimmed,
        sid: 0,
        speed: isZh ? 1.0 : 0.94,
      );
      if (gen != _playGeneration) return true;
      if (audio.samples.isEmpty || audio.sampleRate <= 0) {
        return false;
      }

      final pcmBytes = _float32ToPcm16(audio.samples);
      if (gen != _playGeneration) return true;

      await _channel.invokeMethod<void>('playPcmAudio', {
        'pcm': pcmBytes,
        'sampleRate': audio.sampleRate,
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

  /// 释放底层 C++ 模型内存
  Future<void> dispose() async {
    await stop();
    _zhTts?.free();
    _zhTts = null;
    _enTts?.free();
    _enTts = null;
  }

  Future<void> _stopPcmNative() async {
    try {
      await _channel.invokeMethod<void>('stopPcmAudio');
    } catch (_) {}
  }

  void _initBindingsOnce() {
    if (!_bindingsInited) {
      sherpa.initBindings();
      _bindingsInited = true;
    }
  }

  Future<sherpa.OfflineTts?> _ensureZhTts() async {
    if (_zhTts != null) return _zhTts;
    _initBindingsOnce();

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

    final config = sherpa.OfflineTtsConfig(
      model: sherpa.OfflineTtsModelConfig(
        matcha: sherpa.OfflineTtsMatchaModelConfig(
          acousticModel: acoustic,
          vocoder: vocoder,
          lexicon: lexicon,
          tokens: tokens,
        ),
        numThreads: 2,
        provider: 'cpu',
      ),
      ruleFsts: '$dateFst,$phoneFst,$numberFst',
    );

    _zhTts = sherpa.OfflineTts(config);
    return _zhTts;
  }

  Future<sherpa.OfflineTts?> _ensureEnTts() async {
    if (_enTts != null) return _enTts;
    _initBindingsOnce();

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

    final config = sherpa.OfflineTtsConfig(
      model: sherpa.OfflineTtsModelConfig(
        vits: sherpa.OfflineTtsVitsModelConfig(
          model: model,
          lexicon: lexicon,
          tokens: tokens,
        ),
        numThreads: 2,
        provider: 'cpu',
      ),
    );

    _enTts = sherpa.OfflineTts(config);
    return _enTts;
  }

  Uint8List _float32ToPcm16(Float32List samples) {
    final bytes = Uint8List(samples.length * 2);
    final bd = ByteData.sublistView(bytes);
    for (int i = 0; i < samples.length; i++) {
      final clamped = samples[i].clamp(-1.0, 1.0);
      final pcm = (clamped * 32767.0).round().clamp(-32768, 32767);
      bd.setInt16(i * 2, pcm, Endian.little);
    }
    return bytes;
  }
}
