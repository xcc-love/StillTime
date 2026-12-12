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

/// 本地中文语音意图与时长解析器（零网络依赖，支持阿拉伯数字与常见中文数字）
class PetVoiceParser {
  PetVoiceParser._();

  static PetVoiceIntent parse(String raw) {
    final text = raw.trim();
    if (text.isEmpty) {
      return PetVoiceIntent(type: PetVoiceModeType.unknown, rawText: text);
    }

    // 0. 优先识别取消/停止类指令（防止“取消倒计时”被误判为开启倒计时）
    const cancelKeywords = ['取消', '停止', '关闭', '结束', '退出', '别专注', '不专注', '别倒计时', '不倒计时'];
    if (cancelKeywords.any(text.contains)) {
      return PetVoiceIntent(type: PetVoiceModeType.cancel, rawText: text);
    }

    // 1. 倒计时模式：包含“倒计时”
    if (text.contains('倒计时')) {
      final dur = _extractDuration(text) ?? const Duration(minutes: 10);
      return PetVoiceIntent(
        type: PetVoiceModeType.countdown,
        duration: dur,
        rawText: text,
      );
    }

    // 2. 专注模式：包含“专注”（有具体时长按指定时长，否则默认 25 分钟）
    if (text.contains('专注')) {
      final dur = _extractDuration(text) ?? const Duration(minutes: 25);
      return PetVoiceIntent(
        type: PetVoiceModeType.focus,
        duration: dur,
        rawText: text,
      );
    }

    // 3. 随机决策小游戏：抛硬币 / 筛子(骰子) / 随机数
    if (text.contains('硬币')) {
      return PetVoiceIntent(type: PetVoiceModeType.coin, rawText: text);
    }
    if (text.contains('筛子') || text.contains('骰子')) {
      return PetVoiceIntent(type: PetVoiceModeType.dice, rawText: text);
    }
    if (text.contains('随机数') || text.contains('随机')) {
      return PetVoiceIntent(type: PetVoiceModeType.randomNumber, rawText: text);
    }

    // 4. 表情切换指令：聆听 / 思考 / 说话 / 眩晕 / 困倦 / 待机
    if (text.contains('聆听') || text.contains('倾听') || text.contains('听我说')) {
      return PetVoiceIntent(type: PetVoiceModeType.moodListening, rawText: text);
    }
    if (text.contains('思考') || text.contains('想一想') || text.contains('想想')) {
      return PetVoiceIntent(type: PetVoiceModeType.moodThinking, rawText: text);
    }
    if (text.contains('说话') || text.contains('讲话') || text.contains('开口')) {
      return PetVoiceIntent(type: PetVoiceModeType.moodSpeaking, rawText: text);
    }
    if (text.contains('眩晕') ||
        text.contains('晕眩') ||
        text.contains('头晕') ||
        text.contains('晕了') ||
        text.contains('装晕')) {
      return PetVoiceIntent(type: PetVoiceModeType.moodDizzy, rawText: text);
    }
    if (text.contains('困倦') ||
        text.contains('困了') ||
        text.contains('睡觉') ||
        text.contains('打瞌睡') ||
        text.contains('想睡')) {
      return PetVoiceIntent(type: PetVoiceModeType.moodSleepy, rawText: text);
    }
    if (text.contains('待机') || text.contains('正常') || text.contains('恢复表情')) {
      return PetVoiceIntent(type: PetVoiceModeType.moodIdle, rawText: text);
    }

    return PetVoiceIntent(type: PetVoiceModeType.unknown, rawText: text);
  }

  /// 从文本中提取时长（支持 “25分钟”、“10秒”、“半小时”、“二十五分钟”等）
  static Duration? _extractDuration(String text) {
    if (text.contains('半小时') || text.contains('半个小时')) {
      return const Duration(minutes: 30);
    }
    if (text.contains('一刻钟')) {
      return const Duration(minutes: 15);
    }

    // 匹配阿拉伯数字 + 单位
    final numMatch = RegExp(r'(\d+)\s*(小时|个小时|分钟|分|秒钟|秒)').firstMatch(text);
    if (numMatch != null) {
      final val = int.tryParse(numMatch.group(1)!) ?? 0;
      final unit = numMatch.group(2)!;
      if (val > 0) {
        return _toDuration(val, unit);
      }
    }

    // 匹配中文数字 + 单位
    final cnMatch =
        RegExp(r'([零一二两三四五六七八九十百]+)\s*(小时|个小时|分钟|分|秒钟|秒)').firstMatch(text);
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
