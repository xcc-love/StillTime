import 'package:lpinyin/lpinyin.dart';

/// 中文唤醒词音素切分工具（适配 sherpa-onnx wenetspeech-3.3M KWS 模型 tokens.txt）
class WakeWordTokenizer {
  WakeWordTokenizer._();

  static const int minLen = 2;
  static const int maxLen = 4;
  static const String defaultWakeWord = '你好助手';

  static const List<String> _doubleInitials = ['zh', 'ch', 'sh'];
  static const List<String> _singleInitials = [
    'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
    'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z',
    'c', 's', 'y', 'w',
  ];

  /// 校验唤醒词有效字符长度是否严格在 2~4 个字符范围内
  static bool isValidLength(String raw) {
    final len = _extractValidChars(raw).length;
    return len >= minLen && len <= maxLen;
  }

  /// 去除空白与标点，仅保留汉字与英文字母，并截断至最多 4 个字符
  static String sanitize(String raw) {
    final extracted = _extractValidChars(raw);
    if (extracted.length <= maxLen) return extracted;
    return extracted.substring(0, maxLen);
  }

  static String _extractValidChars(String raw) {
    final matches = RegExp(r'[\u4e00-\u9fa5a-zA-Z]').allMatches(raw);
    final buf = StringBuffer();
    for (final m in matches) {
      buf.write(m.group(0));
    }
    return buf.toString();
  }

  /// 从 tokens.txt 文本解析出有效建模单元集合
  static Set<String> parseValidTokens(String tokensTxtContent) {
    final set = <String>{};
    for (final line in tokensTxtContent.split('\n')) {
      final trimmed = line.trim();
      if (trimmed.isEmpty) continue;
      final spaceIdx = trimmed.indexOf(' ');
      if (spaceIdx > 0) {
        set.add(trimmed.substring(0, spaceIdx));
      }
    }
    return set;
  }

  /// 将 2~4 字唤醒词转换为 sherpa-onnx keywords.txt 单行格式，例如：
  /// "小爱同学" -> "x iǎo ài t óng x ué @小爱同学"
  static String? toKeywordLine(String wakeWord, Set<String> validTokens) {
    final clean = sanitize(wakeWord);
    if (clean.length < minLen) return null;

    final rawSyllables = PinyinHelper.getPinyin(
      clean,
      separator: ' ',
      format: PinyinFormat.WITH_TONE_MARK,
    ).split(RegExp(r'\s+')).where((s) => s.isNotEmpty);

    final tokens = <String>[];
    for (final raw in rawSyllables) {
      // 单个英文字母在 tokens.txt 中为大写 A-Z
      if (RegExp(r'^[a-zA-Z]$').hasMatch(raw)) {
        final upper = raw.toUpperCase();
        if (validTokens.contains(upper)) {
          tokens.add(upper);
        }
        continue;
      }

      final pyRaw = raw.trim().toLowerCase().replaceAll('v', 'ü');
      if (pyRaw.isEmpty) continue;

      final split = _splitSyllable(pyRaw, validTokens);
      if (split == null || split.isEmpty) {
        return null;
      }
      tokens.addAll(split);
    }

    if (tokens.isEmpty) return null;
    return '${tokens.join(' ')} @$clean';
  }

  static List<String>? _splitSyllable(String py, Set<String> validTokens) {
    // 1. 零声母音节（如 ài, ān, èr）直接匹配
    if (validTokens.contains(py)) {
      return [py];
    }

    // 2. 双字母声母 zh / ch / sh
    for (final ini in _doubleInitials) {
      if (py.startsWith(ini) && py.length > ini.length) {
        final fin = _resolveFinal(py.substring(ini.length), validTokens);
        if (validTokens.contains(ini) && fin != null) {
          return [ini, fin];
        }
      }
    }

    // 3. 单字母声母
    for (final ini in _singleInitials) {
      if (py.startsWith(ini) && py.length > 1) {
        final fin = _resolveFinal(py.substring(1), validTokens);
        if (validTokens.contains(ini) && fin != null) {
          return [ini, fin];
        }
      }
    }

    // 4. 轻声零声母回退一声
    final fallbackZero = _resolveFinal(py, validTokens);
    if (fallbackZero != null) return [fallbackZero];

    return null;
  }

  static String? _resolveFinal(String fin, Set<String> validTokens) {
    if (validTokens.contains(fin)) return fin;
    // 轻声韵母若不在表内，回退到第一声韵母匹配
    const neutralToFirstTone = {
      'a': 'ā',
      'o': 'ō',
      'e': 'ē',
      'i': 'ī',
      'u': 'ū',
      'ü': 'ǖ',
    };
    for (final entry in neutralToFirstTone.entries) {
      if (fin.contains(entry.key)) {
        final candidate = fin.replaceFirst(entry.key, entry.value);
        if (validTokens.contains(candidate)) return candidate;
      }
    }
    return null;
  }
}
