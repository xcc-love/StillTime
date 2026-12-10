/// 词书分类枚举
enum VocabBook {
  all,
  cet4,
  cet6,
  kaoyan,
  ielts,
  starred,
}

extension VocabBookLabel on VocabBook {
  String get label {
    switch (this) {
      case VocabBook.all:
        return '全部高频';
      case VocabBook.cet4:
        return '四级 CET-4';
      case VocabBook.cet6:
        return '六级 CET-6';
      case VocabBook.kaoyan:
        return '考研高频';
      case VocabBook.ielts:
        return '雅思 IELTS';
      case VocabBook.starred:
        return '生词本';
    }
  }
}

/// 单个英语单词词条模型
class VocabWord {
  final String word;
  final String phonetic;
  final String meaning;
  final String example;
  final String exampleZh;
  final String book;

  const VocabWord({
    required this.word,
    required this.phonetic,
    required this.meaning,
    required this.example,
    required this.exampleZh,
    required this.book,
  });

  factory VocabWord.fromJson(Map<String, dynamic> json) {
    return VocabWord(
      word: json['word'] as String? ?? '',
      phonetic: json['phonetic'] as String? ?? '',
      meaning: json['meaning'] as String? ?? '',
      example: json['example'] as String? ?? '',
      exampleZh: json['exampleZh'] as String? ?? '',
      book: json['book'] as String? ?? 'cet4',
    );
  }
}
