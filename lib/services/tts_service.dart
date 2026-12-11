import 'package:flutter/services.dart';

/// 离线英语朗读服务（通过原生 Android TextToSpeech 通道实现）
class TtsService {
  TtsService._();

  static const MethodChannel _channel =
      MethodChannel('com.stilltime.stilltime/standby_control');

  /// 朗读英文单词或例句，并等待播报结束后返回
  static Future<void> speak(String text) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    try {
      await _channel.invokeMethod<void>('ttsSpeak', {'text': trimmed});
    } catch (_) {}
  }

  static Future<void> stop() async {
    try {
      await _channel.invokeMethod<void>('ttsStop');
    } catch (_) {}
  }
}
