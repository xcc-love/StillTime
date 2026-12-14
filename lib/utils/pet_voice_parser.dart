import 'package:lpinyin/lpinyin.dart';

/// AI助手语音指令解析出的模式类型
enum PetVoiceModeType {
  focus,
  countdown,
  cancel,
  coin,
  dice,
  randomNumber,
  moodIdle,
  moodListening,
  moodThinking,
  moodSpeaking,
  moodDizzy,
  moodSleepy,
  unknown,
}

/// 语音指令解析结果
class PetVoiceIntent {
  final PetVoiceModeType type;
  final Duration duration;
  final String rawText;

  const PetVoiceIntent({
    required this.type,
    this.duration = Duration.zero,
    required this.rawText,
  });
}

/// 本地中文语音意图与时长解析器（零网络依赖，支持多候选、同音/近音拼音容错与数字解析）
class PetVoiceParser {
  PetVoiceParser._();

  /// 从多条语音识别候选中选取首个命中有效意图的指令
  static PetVoiceIntent parseCandidates(
    List<String> candidates, {
    String fallback = '',
  }) {
    final cleanList =
        candidates.map((e) => e.trim()).where((e) => e.isNotEmpty).toList();
    if (cleanList.isEmpty) {
      return parse(fallback);
    }
    for (final c in cleanList) {
      final intent = parse(c);
      if (intent.type != PetVoiceModeType.unknown) {
        return intent;
      }
    }
    return PetVoiceIntent(
      type: PetVoiceModeType.unknown,
      rawText: cleanList.first,
    );
  }

  static PetVoiceIntent parse(String raw) {
    final text = raw.trim();
    if (text.isEmpty) {
      return PetVoiceIntent(type: PetVoiceModeType.unknown, rawText: text);
    }

    final fuzzyPy = _toFuzzyPinyin(text);

    // 0. 优先识别取消/停止类指令（含同音容错，防止“取消倒计时”误判为开启倒计时）
    if (_matchesAny(
      text,
      fuzzyPy,
      const ['取消', '停止', '关闭', '结束', '退出', '别专注', '不专注', '别倒计时', '不倒计时'],
      const [
        'quxiao',
        'tinzi',
        'guanbi',
        'jiesu',
        'tuicu',
        'biezuanzu',
        'buzuanzu',
        'biedaojisi',
        'budaojisi',
      ],
    )) {
      return PetVoiceIntent(type: PetVoiceModeType.cancel, rawText: text);
    }

    // 1. 倒计时模式：包含“倒计时 / 到计时 / 道计时”
    if (_matchesAny(text, fuzzyPy, const ['倒计时'], const ['daojisi'])) {
      final dur = _extractDuration(text) ?? const Duration(minutes: 10);
      return PetVoiceIntent(
        type: PetVoiceModeType.countdown,
        duration: dur,
        rawText: text,
      );
    }

    // 2. 专注模式：包含“专注 / 专住 / 专著”
    if (_matchesAny(text, fuzzyPy, const ['专注'], const ['zuanzu'])) {
      final dur = _extractDuration(text) ?? const Duration(minutes: 25);
      return PetVoiceIntent(
        type: PetVoiceModeType.focus,
        duration: dur,
        rawText: text,
      );
    }

    // 3. 随机决策小游戏：抛硬币 / 筛子(骰子) / 随机数
    if (_matchesAny(text, fuzzyPy, const ['硬币'], const ['yinbi'])) {
      return PetVoiceIntent(type: PetVoiceModeType.coin, rawText: text);
    }
    if (_matchesAny(
      text,
      fuzzyPy,
      const ['筛子', '骰子', '色子'],
      const ['saizi', 'touzi'],
    )) {
      return PetVoiceIntent(type: PetVoiceModeType.dice, rawText: text);
    }
    if (_matchesAny(
      text,
      fuzzyPy,
      const ['随机数', '随机'],
      const ['suijisu', 'suiji'],
    )) {
      return PetVoiceIntent(type: PetVoiceModeType.randomNumber, rawText: text);
    }

    // 4. 表情切换指令（支持同音/近音容错）
    if (_matchesAny(
      text,
      fuzzyPy,
      const ['聆听', '倾听', '听我说'],
      const ['nintin', 'qintin', 'tinwosuo'],
    )) {
      return PetVoiceIntent(type: PetVoiceModeType.moodListening, rawText: text);
    }
    if (_matchesAny(
      text,
      fuzzyPy,
      const ['思考', '想一想', '想想'],
      const ['sikao', 'xianyixian', 'xianxian'],
    )) {
      return PetVoiceIntent(type: PetVoiceModeType.moodThinking, rawText: text);
    }
    if (_matchesAny(
      text,
      fuzzyPy,
      const ['说话', '讲话', '开口'],
      const ['suohua', 'jianhua', 'kaikou'],
    )) {
      return PetVoiceIntent(type: PetVoiceModeType.moodSpeaking, rawText: text);
    }
    if (_matchesAny(
      text,
      fuzzyPy,
      const ['眩晕', '晕眩', '头晕', '晕了', '装晕'],
      const ['xuanyun', 'yunxuan', 'touyun', 'yunne', 'zuanyun'],
    )) {
      return PetVoiceIntent(type: PetVoiceModeType.moodDizzy, rawText: text);
    }
    if (_matchesAny(
      text,
      fuzzyPy,
      const ['困倦', '困了', '睡觉', '打瞌睡', '想睡'],
      const ['kunjuan', 'kunne', 'suijiao', 'dakesui', 'xiansui'],
    )) {
      return PetVoiceIntent(type: PetVoiceModeType.moodSleepy, rawText: text);
    }
    if (_matchesAny(
      text,
      fuzzyPy,
      const ['待机', '正常', '恢复表情'],
      const ['daiji', 'zencan', 'huifubiaoqin'],
    )) {
      return PetVoiceIntent(type: PetVoiceModeType.moodIdle, rawText: text);
    }

    return PetVoiceIntent(type: PetVoiceModeType.unknown, rawText: text);
  }

  static bool _matchesAny(
    String text,
    String fuzzyPy,
    List<String> keywords,
    List<String> fuzzyPyKeywords,
  ) {
    if (keywords.any(text.contains)) return true;
    return fuzzyPyKeywords.any(fuzzyPy.contains);
  }

  /// 将文本转为归一化近音拼音串（处理平翘舌 z/zh, c/ch, s/sh 与前后鼻音 an/ang, en/eng, in/ing）
  static String _toFuzzyPinyin(String text) {
    final rawPy = PinyinHelper.getPinyin(
      text,
      separator: ' ',
      format: PinyinFormat.WITHOUT_TONE,
    ).toLowerCase();
    final buf = StringBuffer();
    for (final syl in rawPy.split(RegExp(r'\s+'))) {
      if (syl.isEmpty) continue;
      var s = syl;
      if (s.startsWith('zh')) {
        s = 'z${s.substring(2)}';
      } else if (s.startsWith('ch')) {
        s = 'c${s.substring(2)}';
      } else if (s.startsWith('sh')) {
        s = 's${s.substring(2)}';
      } else if (s.startsWith('l')) {
        s = 'n${s.substring(1)}';
      }
      if (s.endsWith('ang')) {
        s = s.substring(0, s.length - 1);
      } else if (s.endsWith('eng')) {
        s = s.substring(0, s.length - 1);
      } else if (s.endsWith('ing')) {
        s = s.substring(0, s.length - 1);
      }
      buf.write(s);
    }
    return buf.toString();
  }

  /// 从文本中提取时长（支持 “25分钟”、“10秒”、“半小时”、“二十五分钟”及常见同音单位如“分种/秒中”）
  static Duration? _extractDuration(String text) {
    final normalized = text
        .replaceAll('分种', '分钟')
        .replaceAll('秒中', '秒钟')
        .replaceAll('小事', '小时');
    if (normalized.contains('半小时') || normalized.contains('半个小时')) {
      return const Duration(minutes: 30);
    }
    if (normalized.contains('一刻钟')) {
      return const Duration(minutes: 15);
    }

    // 匹配阿拉伯数字 + 单位
    final numMatch =
        RegExp(r'(\d+)\s*(小时|个小时|分钟|分|秒钟|秒)').firstMatch(normalized);
    if (numMatch != null) {
      final val = int.tryParse(numMatch.group(1)!) ?? 0;
      final unit = numMatch.group(2)!;
      if (val > 0) {
        return _toDuration(val, unit);
      }
    }

    // 匹配中文数字 + 单位
    final cnMatch = RegExp(r'([零一二两三四五六七八九十百]+)\s*(小时|个小时|分钟|分|秒钟|秒)')
        .firstMatch(normalized);
    if (cnMatch != null) {
      final val = _chineseToInt(cnMatch.group(1)!);
      final unit = cnMatch.group(2)!;
      if (val > 0) {
        return _toDuration(val, unit);
      }
    }

    return null;
  }

  static Duration _toDuration(int value, String unit) {
    if (unit.contains('小时')) return Duration(hours: value);
    if (unit.contains('秒')) return Duration(seconds: value);
    return Duration(minutes: value);
  }

  static int _chineseToInt(String cn) {
    const digits = {
      '零': 0,
      '一': 1,
      '二': 2,
      '两': 2,
      '三': 3,
      '四': 4,
      '五': 5,
      '六': 6,
      '七': 7,
      '八': 8,
      '九': 9,
    };
    if (cn == '十') return 10;
    if (cn.length == 1) return digits[cn] ?? 0;

    int total = 0;
    int current = 0;
    for (int i = 0; i < cn.length; i++) {
      final ch = cn[i];
      if (digits.containsKey(ch)) {
        current = digits[ch]!;
      } else if (ch == '十') {
        total += (current == 0 ? 1 : current) * 10;
        current = 0;
      } else if (ch == '百') {
        total += (current == 0 ? 1 : current) * 100;
        current = 0;
      }
    }
    return total + current;
  }
}
