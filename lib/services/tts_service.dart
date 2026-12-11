import 'package:flutter/services.dart';

/// 离线语音朗读服务（通过原生 Android TextToSpeech 通道实现，支持中英文）
class TtsService {
  TtsService._();

  static const MethodChannel _channel =
      MethodChannel('com.stilltime.stilltime/standby_control');

  /// 朗读英文单词/例句或中文提醒，并等待播报结束后返回
  static Future<void> speak(String text, {String lang = 'en-US'}) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    try {
      await _channel.invokeMethod<void>('ttsSpeak', {
        'text': trimmed,
        'lang': lang,
      });
    } catch (_) {}
  }

  static Future<void> stop() async {
    try {
      await _channel.invokeMethod<void>('ttsStop');
    } catch (_) {}
  }
}
