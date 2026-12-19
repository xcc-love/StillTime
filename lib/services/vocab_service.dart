import 'dart:convert';
import 'dart:isolate';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/vocab_word.dart';

/// 本地词库加载与学习状态（已认识 / 标星生词 / 自定义生词）管理
class VocabService {
  VocabService._();

  static const String _keyKnownWords = 'stilltime_known_words_v1';
  static const String _keyStarredWords = 'stilltime_starred_words_v1';
  static const String _keyCustomWords = 'stilltime_custom_words_v1';

  static List<VocabWord>? _cachedBuiltIn;

  /// 加载内置开源高频词库 + 用户自定义生词
  static Future<List<VocabWord>> loadAllWords() async {
    if (_cachedBuiltIn == null) {
      try {
        final raw =
            await rootBundle.loadString('assets/vocab/high_freq_words.json');
        _cachedBuiltIn = await Isolate.run(() {
          final list = jsonDecode(raw) as List<dynamic>;
          return list
              .map((e) => VocabWord.fromJson(e as Map<String, dynamic>))
              .toList();
        });
      } catch (_) {
        _cachedBuiltIn = const [];
      }
    }
    final custom = await loadCustomWords();
    return [...custom, ..._cachedBuiltIn!];
  }

  /// 加载用户手动添加的生词
  static Future<List<VocabWord>> loadCustomWords() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_keyCustomWords);
    if (raw == null || raw.isEmpty) return const [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .map((e) => VocabWord.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return const [];
    }
  }

  /// 手动添加生词并自动标星加入生词本
  static Future<void> addCustomWord(VocabWord word) async {
    final prefs = await SharedPreferences.getInstance();
    final current = await loadCustomWords();
    final filtered = current
        .where((w) => w.word.toLowerCase() != word.word.toLowerCase())
        .toList();
    final updated = [word, ...filtered];
    await prefs.setString(
      _keyCustomWords,
      jsonEncode(updated
          .map((w) => {
                'word': w.word,
                'phonetic': w.phonetic,
                'meaning': w.meaning,
                'example': w.example,
                'exampleZh': w.exampleZh,
                'book': w.book,
              })
          .toList()),
    );

    final starred = await loadStarredWords();
    starred.add(word.word);
    await prefs.setStringList(_keyStarredWords, starred.toList());
  }

  /// 获取已认识单词集合
  static Future<Set<String>> loadKnownWords() async {
    final prefs = await SharedPreferences.getInstance();
    return (prefs.getStringList(_keyKnownWords) ?? const []).toSet();
  }

  /// 获取标星生词集合
  static Future<Set<String>> loadStarredWords() async {
    final prefs = await SharedPreferences.getInstance();
    return (prefs.getStringList(_keyStarredWords) ?? const []).toSet();
  }

  /// 切换单词“已认识”状态
  static Future<Set<String>> toggleKnown(String word) async {
    final prefs = await SharedPreferences.getInstance();
    final set = (prefs.getStringList(_keyKnownWords) ?? const []).toSet();
    if (set.contains(word)) {
      set.remove(word);
    } else {
      set.add(word);
    }
    await prefs.setStringList(_keyKnownWords, set.toList());
    return set;
  }

  /// 切换单词“标星生词”状态
  static Future<Set<String>> toggleStarred(String word) async {
    final prefs = await SharedPreferences.getInstance();
    final set = (prefs.getStringList(_keyStarredWords) ?? const []).toSet();
    if (set.contains(word)) {
      set.remove(word);
    } else {
      set.add(word);
    }
    await prefs.setStringList(_keyStarredWords, set.toList());
    return set;
  }

  /// 根据词书、数量限制和已认识状态筛选出本轮展示列表
  static Future<List<VocabWord>> getDeck({
    required VocabBook book,
    required int maxCount,
    bool hideKnown = true,
  }) async {
    final all = await loadAllWords();
    final known = await loadKnownWords();
    final starred = await loadStarredWords();

    Iterable<VocabWord> filtered;
    if (book == VocabBook.starred) {
      filtered = all.where((w) => starred.contains(w.word));
    } else if (book == VocabBook.all) {
      final seen = <String>{};
      filtered = all.where((w) => seen.add(w.word.toLowerCase()));
    } else {
      filtered = all.where((w) => w.book == book.name);
    }

    if (hideKnown && book != VocabBook.starred) {
      final unlearned = filtered.where((w) => !known.contains(w.word)).toList();
      if (unlearned.isNotEmpty) {
        filtered = unlearned;
      }
    }

    final result = filtered.toList();
    if (result.length > maxCount) {
      return result.sublist(0, maxCount);
    }
    return result;
  }
}
