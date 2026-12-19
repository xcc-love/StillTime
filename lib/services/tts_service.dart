import 'package:flutter/services.dart';
import 'offline_tts_service.dart';

/// 离线语音朗读服务（优先使用中英双专精端侧神经网络 TTS，异常时自动回退原生系统 TTS）
class TtsService {
  TtsService._();

  static const MethodChannel _channel =
      MethodChannel('com.stilltime.stilltime/standby_control');

  /// 后台预合成并缓存指定文本的离线语音，点击朗读时可零延迟播放
  static Future<void> prefetch(String text, {String lang = 'en-US'}) {
    return OfflineTtsService.instance.prefetch(text, lang: lang);
  }

  /// 朗读英文单词/例句或中文提醒，并等待播报结束后返回
  static Future<void> speak(String text, {String lang = 'en-US'}) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;

    final handled = await OfflineTtsService.instance.speak(trimmed, lang: lang);
    if (handled) return;

    try {
      await _channel.invokeMethod<void>('ttsSpeak', {
        'text': trimmed,
        'lang': lang,
      });
    } catch (_) {}
  }

  static Future<void> stop() async {
    await OfflineTtsService.instance.stop();
    try {
      await _channel.invokeMethod<void>('ttsStop');
    } catch (_) {}
  }
}
