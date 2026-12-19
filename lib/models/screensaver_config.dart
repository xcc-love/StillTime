import 'dart:convert';
import 'package:flutter/material.dart';
import '../utils/wake_word_tokenizer.dart';
import 'vocab_word.dart';

/// 卡片与屏保类型枚举：流体巨幕文字、双列小组件、精密机械翻页、英语单词卡、漂浮帆船、AI助手、字符小鱼缸、奇点黑洞、光影纸雕
enum ScreensaverType {
  widgets,
  float,
  flip,
  vocab,
  sailboat,
  aiPet,
  aquarium,
  blackHole,
  paperDiorama,
}

/// 漂浮帆船氛围状态：自动、白天、黄昏、夜晚
enum SailboatAtmosphere {
  auto,
  day,
  dusk,
  night;

  /// 根据当前时间解析实际生效的天色氛围
  SailboatAtmosphere resolve(DateTime now) {
    if (this != SailboatAtmosphere.auto) return this;
    final minutes = now.hour * 60 + now.minute;
    // 06:00 ~ 16:59 为白天，17:00 ~ 19:29 为黄昏，19:30 ~ 05:59 为夜晚
    if (minutes >= 6 * 60 && minutes < 17 * 60) {
      return SailboatAtmosphere.day;
    }
    if (minutes >= 17 * 60 && minutes < 19 * 60 + 30) {
      return SailboatAtmosphere.dusk;
    }
    return SailboatAtmosphere.night;
  }
}

/// 字体与排版风格枚举
enum FontStyleVariant {
  rounded,
  classic,
  heavy;

  /// 统一字重映射（消除各卡片重复 switch）
  FontWeight get weight {
    switch (this) {
      case FontStyleVariant.classic:
        return FontWeight.w300;
      case FontStyleVariant.heavy:
        return FontWeight.w900;
      case FontStyleVariant.rounded:
        return FontWeight.w700;
    }
  }

  /// 统一中文星期格式化
  static String weekdayZh(int weekday) {
    const names = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    return names[(weekday - 1).clamp(0, 6)];
  }
}

/// 苹果风色板选项
class AppleColorOption {
  final String id;
  final String name;
  final int hex;

  const AppleColorOption({
    required this.id,
    required this.name,
    required this.hex,
  });

  Color get color => Color(hex);
}

/// 全局常量与预设色板
class ScreensaverDefaults {
  ScreensaverDefaults._();

  /// 自定义文字最大长度限制
  static const int maxCustomTextLength = 12;

  /// 夜间红光护眼色值
  static const Color nightRedColor = Color(0xFFFF3B30);

  /// 根据不同屏保的视觉特色，返回更加和谐的专属色板
  static List<AppleColorOption> palettesFor(ScreensaverType type) {
    switch (type) {
      case ScreensaverType.widgets:
        return const [
          AppleColorOption(id: 'sand', name: '暖砂白', hex: 0xFFF2EDE4),
          AppleColorOption(id: 'apricot', name: '落日杏', hex: 0xFFF5A65B),
          AppleColorOption(id: 'mist_blue', name: '雾霭蓝', hex: 0xFF7AB8E8),
          AppleColorOption(id: 'sage', name: '鼠尾草', hex: 0xFF72C49A),
          AppleColorOption(id: 'lavender', name: '柔薰衣草', hex: 0xFFB49BF2),
          AppleColorOption(id: 'coral', name: '珊瑚橘', hex: 0xFFF07B6E),
        ];
      case ScreensaverType.float:
        return const [
          AppleColorOption(id: 'glacier', name: '冰川银', hex: 0xFFD6E4FF),
          AppleColorOption(id: 'sky_cyan', name: '晴空青', hex: 0xFF6BCBFF),
          AppleColorOption(id: 'dawn_orange', name: '晨曦橙', hex: 0xFFFFB070),
          AppleColorOption(id: 'mint', name: '薄荷碧', hex: 0xFF5CE0A8),
          AppleColorOption(id: 'twilight', name: '暮光紫', hex: 0xFFC09BFF),
          AppleColorOption(id: 'rose_glow', name: '晚霞粉', hex: 0xFFFF88A8),
        ];
      case ScreensaverType.flip:
        return const [
          AppleColorOption(id: 'brushed_silver', name: '拉丝银白', hex: 0xFFECEEF2),
          AppleColorOption(id: 'champagne', name: '香槟钛金', hex: 0xFFE6C896),
          AppleColorOption(id: 'braun_orange', name: '博朗橙', hex: 0xFFFF7A33),
          AppleColorOption(id: 'steel_blue', name: '冷钢灰蓝', hex: 0xFF9AB4CC),
          AppleColorOption(id: 'olive', name: '军表橄榄', hex: 0xFF94B88E),
          AppleColorOption(id: 'ivory', name: '复古象牙', hex: 0xFFF5E6CA),
        ];
      case ScreensaverType.vocab:
        return const [
          AppleColorOption(id: 'parchment', name: '羊皮纸白', hex: 0xFFF4F1EA),
          AppleColorOption(id: 'pine_green', name: '护眼松绿', hex: 0xFF6CD4A0),
          AppleColorOption(id: 'calm_blue', name: '静谧天青', hex: 0xFF78C2F0),
          AppleColorOption(id: 'warm_amber', name: '暖琥珀黄', hex: 0xFFF2B866),
          AppleColorOption(id: 'lilac', name: '淡丁香紫', hex: 0xFFC2A8F5),
          AppleColorOption(id: 'rose_gold', name: '浅玫瑰金', hex: 0xFFEFA39D),
        ];
      case ScreensaverType.sailboat:
        return palettes;
      case ScreensaverType.aiPet:
        return const [
          AppleColorOption(id: 'ice_white', name: '柔光银白', hex: 0xFFF2F5FA),
          AppleColorOption(id: 'cyber_cyan', name: '极光电青', hex: 0xFF64D2FF),
          AppleColorOption(id: 'peach', name: '甜桃珊瑚', hex: 0xFFFF8A80),
          AppleColorOption(id: 'mint_pet', name: '薄荷微绿', hex: 0xFF5EEAD4),
          AppleColorOption(id: 'amber_pet', name: '暖阳琥珀', hex: 0xFFFFB74D),
          AppleColorOption(id: 'nebula', name: '星云淡紫', hex: 0xFFC4B5FD),
        ];
      case ScreensaverType.aquarium:
        return const [
          AppleColorOption(id: 'cyber_blue', name: '冰川青蓝', hex: 0xFF64D2FF),
          AppleColorOption(id: 'neon_mint', name: '霓虹薄荷', hex: 0xFF30D158),
          AppleColorOption(id: 'titanium', name: '原色钛白', hex: 0xFFF5F5F7),
          AppleColorOption(id: 'amber', name: '落日琥珀', hex: 0xFFFF9F0A),
          AppleColorOption(id: 'violet', name: '幻彩紫', hex: 0xFFBF5AF2),
          AppleColorOption(id: 'sakura', name: '珊瑚樱粉', hex: 0xFFFF6482),
        ];
      case ScreensaverType.blackHole:
        return const [
          AppleColorOption(id: 'gargantua', name: '炽金星际', hex: 0xFFFF9E3D),
          AppleColorOption(id: 'ice_singularity', name: '冰蓝奇点', hex: 0xFF38BDF8),
          AppleColorOption(id: 'void_violet', name: '紫晶虚空', hex: 0xFFC084FC),
        ];
      case ScreensaverType.paperDiorama:
        return const [
          AppleColorOption(id: 'starry_night', name: '静谧星夜', hex: 0xFF4F8FF7),
          AppleColorOption(id: 'sunset_glow', name: '橘红晚霞', hex: 0xFFE0635A),
          AppleColorOption(id: 'morning_mist', name: '青岚晨雾', hex: 0xFF3B9B96),
          AppleColorOption(id: 'moon_violet', name: '紫境月光', hex: 0xFFA78BFA),
        ];
    }
  }

  /// 兼容默认色板列表
  static const List<AppleColorOption> palettes = [
    AppleColorOption(id: 'sand', name: '暖砂白', hex: 0xFFF2EDE4),
    AppleColorOption(id: 'apricot', name: '落日杏', hex: 0xFFF5A65B),
    AppleColorOption(id: 'sky_cyan', name: '晴空青', hex: 0xFF6BCBFF),
    AppleColorOption(id: 'pine_green', name: '护眼松绿', hex: 0xFF6CD4A0),
    AppleColorOption(id: 'twilight', name: '暮光紫', hex: 0xFFC09BFF),
    AppleColorOption(id: 'rose_gold', name: '浅玫瑰金', hex: 0xFFEFA39D),
  ];

  /// 预设核心屏保配置（流体巨幕文字置顶为默认首款）
  static List<ScreensaverConfig> initialConfigs() => const [
        ScreensaverConfig(
          id: 'float',
          name: '流体巨幕文字',
          desc: '饱满渐变数字 · 醒目自定义短句',
          type: ScreensaverType.float,
          customText: '此刻刚好',
          colorHex: 0xFF6BCBFF,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: false,
          showBattery: true,
          nightRedMode: false,
          scale: 1.0,
        ),
        ScreensaverConfig(
          id: 'widgets',
          name: '双列小组件',
          desc: '经典 StandBy · 指针与信息卡',
          type: ScreensaverType.widgets,
          customText: '保持专注',
          colorHex: 0xFFF5A65B,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: true,
          showBattery: true,
          nightRedMode: false,
          scale: 1.0,
        ),
        ScreensaverConfig(
          id: 'flip',
          name: '精密机械翻页',
          desc: '金属转轴 · 铭牌短语展示',
          type: ScreensaverType.flip,
          customText: 'STAY STILL',
          colorHex: 0xFFECEEF2,
          fontVariant: FontStyleVariant.heavy,
          showDate: true,
          showSeconds: true,
          showBattery: true,
          nightRedMode: false,
          scale: 1.0,
        ),
        ScreensaverConfig(
          id: 'vocab',
          name: '英语单词卡',
          desc: '四六级/考研/雅思 · 点击朗读与标星',
          type: ScreensaverType.vocab,
          customText: '每日词汇',
          colorHex: 0xFF6CD4A0,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: false,
          showBattery: true,
          nightRedMode: false,
          scale: 1.0,
          vocabBook: VocabBook.all,
          vocabWordCount: 20,
          vocabIntervalSec: 15,
          vocabScheduleEnabled: false,
          vocabStartHour: 8,
          vocabEndHour: 22,
          vocabShowPhonetic: true,
          vocabShowExample: true,
        ),
        ScreensaverConfig(
          id: 'sailboat',
          name: '漂浮小帆船',
          desc: '重力液体海洋 · 随波摇曳永不沉没',
          type: ScreensaverType.sailboat,
          customText: '乘风破浪',
          colorHex: 0xFF38BDF8,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: false,
          showBattery: true,
          nightRedMode: false,
          scale: 1.0,
          sailboatAtmosphere: SailboatAtmosphere.auto,
          sailboatMotionEnabled: true,
        ),
        ScreensaverConfig(
          id: 'ai_pet',
          name: 'AI助手',
          desc: '免提语音唤醒 · 极简表情与指令陪伴',
          type: ScreensaverType.aiPet,
          customText: '随时都在',
          colorHex: 0xFF64D2FF,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: false,
          showBattery: true,
          nightRedMode: false,
          scale: 1.0,
          aiPetSleepSchedule: true,
          aiWakeEnabled: true,
          aiWakeWord: WakeWordTokenizer.defaultWakeWord,
        ),
        ScreensaverConfig(
          id: 'aquarium',
          name: '字符小鱼缸',
          desc: '霓虹字符鱼 · 点击喂鱼膨胀重生',
          type: ScreensaverType.aquarium,
          customText: '字符小鱼缸',
          colorHex: 0xFF64D2FF,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: false,
          showBattery: true,
          nightRedMode: false,
          scale: 1.0,
          aquariumFishCount: 6,
          aquariumShowClock: true,
        ),
        ScreensaverConfig(
          id: 'black_hole',
          name: '奇点黑洞',
          desc: '3D 引力透镜吸积盘 · 拖拽调倾角长按爆燃',
          type: ScreensaverType.blackHole,
          customText: '奇点黑洞',
          colorHex: 0xFFFF9E3D,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: false,
          showBattery: true,
          nightRedMode: false,
          scale: 1.0,
        ),
        ScreensaverConfig(
          id: 'paper_diorama',
          name: '光影纸雕',
          desc: '3D 裸眼多层山月 · 拖拽景深点击流星雨',
          type: ScreensaverType.paperDiorama,
          customText: '光影纸雕',
          colorHex: 0xFF4F8FF7,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: false,
          showBattery: true,
          nightRedMode: false,
          scale: 1.0,
        ),
      ];
}

/// 单个屏保的个性化配置模型
class ScreensaverConfig {
  final String id;
  final String name;
  final String desc;
  final ScreensaverType type;
  final String customText;
  final int colorHex;
  final FontStyleVariant fontVariant;
  final bool showDate;
  final bool showSeconds;
  final bool showBattery;
  final bool nightRedMode;
  final double scale;

  // 英语单词屏保专属设置
  final VocabBook vocabBook;
  final int vocabWordCount;
  final int vocabIntervalSec;
  final bool vocabScheduleEnabled;
  final int vocabStartHour;
  final int vocabEndHour;
  final bool vocabShowPhonetic;
  final bool vocabShowExample;

  // 漂浮帆船专属设置
  final SailboatAtmosphere sailboatAtmosphere;
  final bool sailboatMotionEnabled;

  // AI助手专属设置
  final bool aiPetSleepSchedule;
  final bool aiWakeEnabled;
  final String aiWakeWord;

  // 赛博电子鱼缸专属设置
  final int aquariumFishCount;
  final bool aquariumShowClock;

  const ScreensaverConfig({
    required this.id,
    required this.name,
    required this.desc,
    required this.type,
    required this.customText,
    required this.colorHex,
    required this.fontVariant,
    required this.showDate,
    required this.showSeconds,
    required this.showBattery,
    required this.nightRedMode,
    required this.scale,
    this.vocabBook = VocabBook.all,
    this.vocabWordCount = 20,
    this.vocabIntervalSec = 15,
    this.vocabScheduleEnabled = false,
    this.vocabStartHour = 8,
    this.vocabEndHour = 22,
    this.vocabShowPhonetic = true,
    this.vocabShowExample = true,
    this.sailboatAtmosphere = SailboatAtmosphere.auto,
    this.sailboatMotionEnabled = true,
    this.aiPetSleepSchedule = true,
    this.aiWakeEnabled = true,
    this.aiWakeWord = WakeWordTokenizer.defaultWakeWord,
    this.aquariumFishCount = 6,
    this.aquariumShowClock = true,
  });

  Color get accentColor => Color(colorHex);

  /// 截断超长文字，保证排版不溢出
  String get sanitizedCustomText {
    final trimmed = customText.trim();
    if (trimmed.length <= ScreensaverDefaults.maxCustomTextLength) {
      return trimmed;
    }
    return trimmed.substring(0, ScreensaverDefaults.maxCustomTextLength);
  }

  /// 判断当前时刻是否在设定的单词展示时间段内
  bool isWithinVocabSchedule(DateTime now) {
    if (!vocabScheduleEnabled) return true;
    final h = now.hour;
    if (vocabStartHour <= vocabEndHour) {
      return h >= vocabStartHour && h < vocabEndHour;
    }
    // 跨午夜时段（如 22:00 - 06:00）
    return h >= vocabStartHour || h < vocabEndHour;
  }

  /// 校验并返回合法的 2~4 字唤醒词
  String get sanitizedWakeWord {
    final clean = WakeWordTokenizer.sanitize(aiWakeWord);
    if (clean.length >= WakeWordTokenizer.minLen &&
        clean.length <= WakeWordTokenizer.maxLen) {
      return clean;
    }
    return WakeWordTokenizer.defaultWakeWord;
  }

  ScreensaverConfig copyWith({
    String? name,
    String? desc,
    String? customText,
    int? colorHex,
    FontStyleVariant? fontVariant,
    bool? showDate,
    bool? showSeconds,
    bool? showBattery,
    bool? nightRedMode,
    double? scale,
    VocabBook? vocabBook,
    int? vocabWordCount,
    int? vocabIntervalSec,
    bool? vocabScheduleEnabled,
    int? vocabStartHour,
    int? vocabEndHour,
    bool? vocabShowPhonetic,
    bool? vocabShowExample,
    SailboatAtmosphere? sailboatAtmosphere,
    bool? sailboatMotionEnabled,
    bool? aiPetSleepSchedule,
    bool? aiWakeEnabled,
    String? aiWakeWord,
    int? aquariumFishCount,
    bool? aquariumShowClock,
  }) {
    return ScreensaverConfig(
      id: id,
      name: name ?? this.name,
      desc: desc ?? this.desc,
      type: type,
      customText: customText ?? this.customText,
      colorHex: colorHex ?? this.colorHex,
      fontVariant: fontVariant ?? this.fontVariant,
      showDate: showDate ?? this.showDate,
      showSeconds: showSeconds ?? this.showSeconds,
      showBattery: showBattery ?? this.showBattery,
      nightRedMode: nightRedMode ?? this.nightRedMode,
      scale: scale ?? this.scale,
      vocabBook: vocabBook ?? this.vocabBook,
      vocabWordCount: vocabWordCount ?? this.vocabWordCount,
      vocabIntervalSec: vocabIntervalSec ?? this.vocabIntervalSec,
      vocabScheduleEnabled: vocabScheduleEnabled ?? this.vocabScheduleEnabled,
      vocabStartHour: vocabStartHour ?? this.vocabStartHour,
      vocabEndHour: vocabEndHour ?? this.vocabEndHour,
      vocabShowPhonetic: vocabShowPhonetic ?? this.vocabShowPhonetic,
      vocabShowExample: vocabShowExample ?? this.vocabShowExample,
      sailboatAtmosphere: sailboatAtmosphere ?? this.sailboatAtmosphere,
      sailboatMotionEnabled:
          sailboatMotionEnabled ?? this.sailboatMotionEnabled,
      aiPetSleepSchedule: aiPetSleepSchedule ?? this.aiPetSleepSchedule,
      aiWakeEnabled: aiWakeEnabled ?? this.aiWakeEnabled,
      aiWakeWord: aiWakeWord ?? this.aiWakeWord,
      aquariumFishCount: aquariumFishCount ?? this.aquariumFishCount,
      aquariumShowClock: aquariumShowClock ?? this.aquariumShowClock,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'desc': desc,
        'type': type.name,
        'customText': sanitizedCustomText,
        'colorHex': colorHex,
        'fontVariant': fontVariant.name,
        'showDate': showDate,
        'showSeconds': showSeconds,
        'showBattery': showBattery,
        'nightRedMode': nightRedMode,
        'scale': scale,
        'vocabBook': vocabBook.name,
        'vocabWordCount': vocabWordCount,
        'vocabIntervalSec': vocabIntervalSec,
        'vocabScheduleEnabled': vocabScheduleEnabled,
        'vocabStartHour': vocabStartHour,
        'vocabEndHour': vocabEndHour,
        'vocabShowPhonetic': vocabShowPhonetic,
        'vocabShowExample': vocabShowExample,
        'sailboatAtmosphere': sailboatAtmosphere.name,
        'sailboatMotionEnabled': sailboatMotionEnabled,
        'aiPetSleepSchedule': aiPetSleepSchedule,
        'aiWakeEnabled': aiWakeEnabled,
        'aiWakeWord': sanitizedWakeWord,
        'aquariumFishCount': aquariumFishCount,
        'aquariumShowClock': aquariumShowClock,
      };

  factory ScreensaverConfig.fromJson(Map<String, dynamic> json) {
    final typeName = json['type'] as String? ?? 'widgets';
    final fontName = json['fontVariant'] as String? ?? 'rounded';
    final bookName = json['vocabBook'] as String? ?? 'all';
    final atmoName = json['sailboatAtmosphere'] as String? ?? 'auto';
    return ScreensaverConfig(
      id: json['id'] as String? ?? 'widgets',
      name: json['name'] as String? ?? '双列小组件',
      desc: json['desc'] as String? ?? '',
      type: ScreensaverType.values.firstWhere(
        (e) => e.name == typeName,
        orElse: () => ScreensaverType.widgets,
      ),
      customText: json['customText'] as String? ?? '',
      colorHex: json['colorHex'] as int? ?? 0xFFFF9F0A,
      fontVariant: FontStyleVariant.values.firstWhere(
        (e) => e.name == fontName,
        orElse: () => FontStyleVariant.rounded,
      ),
      showDate: json['showDate'] as bool? ?? true,
      showSeconds: json['showSeconds'] as bool? ?? true,
      showBattery: json['showBattery'] as bool? ?? true,
      nightRedMode: json['nightRedMode'] as bool? ?? false,
      scale: (json['scale'] as num?)?.toDouble() ?? 1.0,
      vocabBook: VocabBook.values.firstWhere(
        (e) => e.name == bookName,
        orElse: () => VocabBook.all,
      ),
      vocabWordCount: (json['vocabWordCount'] as num?)?.toInt() ?? 20,
      vocabIntervalSec: (json['vocabIntervalSec'] as num?)?.toInt() ?? 15,
      vocabScheduleEnabled: json['vocabScheduleEnabled'] as bool? ?? false,
      vocabStartHour: (json['vocabStartHour'] as num?)?.toInt() ?? 8,
      vocabEndHour: (json['vocabEndHour'] as num?)?.toInt() ?? 22,
      vocabShowPhonetic: json['vocabShowPhonetic'] as bool? ?? true,
      vocabShowExample: json['vocabShowExample'] as bool? ?? true,
      sailboatAtmosphere: SailboatAtmosphere.values.firstWhere(
        (e) => e.name == atmoName,
        orElse: () => SailboatAtmosphere.auto,
      ),
      sailboatMotionEnabled: json['sailboatMotionEnabled'] as bool? ?? true,
      aiPetSleepSchedule: json['aiPetSleepSchedule'] as bool? ?? true,
      aiWakeEnabled: json['aiWakeEnabled'] as bool? ?? true,
      aiWakeWord: json['aiWakeWord'] as String? ?? WakeWordTokenizer.defaultWakeWord,
      aquariumFishCount: (json['aquariumFishCount'] as num?)?.toInt() ?? 6,
      aquariumShowClock: json['aquariumShowClock'] as bool? ?? true,
    );
  }

  static String encodeList(List<ScreensaverConfig> list) =>
      jsonEncode(list.map((e) => e.toJson()).toList());

  static List<ScreensaverConfig> decodeList(String raw) {
    final decoded = jsonDecode(raw) as List<dynamic>;
    return decoded
        .map((e) => ScreensaverConfig.fromJson(e as Map<String, dynamic>))
        .toList();
  }
}
