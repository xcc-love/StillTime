import 'package:flutter_tts/flutter_tts.dart';

/// 离线英语朗读服务（基于系统 TTS，支持等待播报完成）
class TtsService {
  TtsService._();

  static final FlutterTts _tts = FlutterTts();
  static bool _initialized = false;

  static Future<void> _ensureInit() async {
    if (_initialized) return;
    try {
      await _tts.setLanguage('en-US');
      await _tts.setSpeechRate(0.45);
      await _tts.setPitch(1.0);
      await _tts.awaitSpeakCompletion(true);
      _initialized = true;
    } catch (_) {}
  }

  /// 朗读英文单词或例句，并等待朗读结束后返回
  static Future<void> speak(String text) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    try {
      await _ensureInit();
      await _tts.stop();
      await _tts.speak(trimmed);
    } catch (_) {}
  }

  static Future<void> stop() async {
    try {
      await _tts.stop();
    } catch (_) {}
  }
}
