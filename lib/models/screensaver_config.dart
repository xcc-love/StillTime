import 'dart:convert';
import 'package:flutter/material.dart';

/// 表盘类型枚举：双列小组件、流体巨幕文字、精密机械翻页
enum ScreensaverType {
  widgets,
  float,
  flip,
}

/// 字体与排版风格枚举
enum FontStyleVariant {
  rounded,
  classic,
  heavy,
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

  /// 预设 6 款苹果风格高质感强调色
  static const List<AppleColorOption> palettes = [
    AppleColorOption(id: 'titanium', name: '原色钛白', hex: 0xFFF5F5F7),
    AppleColorOption(id: 'amber', name: '落日琥珀', hex: 0xFFFF9F0A),
    AppleColorOption(id: 'ice', name: '冰川微蓝', hex: 0xFF64D2FF),
    AppleColorOption(id: 'mint', name: '森系薄荷', hex: 0xFF30D158),
    AppleColorOption(id: 'coral', name: '珊瑚暖粉', hex: 0xFFFF375F),
    AppleColorOption(id: 'crimson', name: '暗夜红光', hex: 0xFFFF453A),
  ];

  /// 预设 3 款核心表盘配置
  static List<ScreensaverConfig> initialConfigs() => const [
        ScreensaverConfig(
          id: 'widgets',
          name: '双列小组件',
          desc: '经典 StandBy · 指针与信息卡',
          type: ScreensaverType.widgets,
          customText: '保持专注',
          colorHex: 0xFFFF9F0A,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: true,
          showBattery: true,
          nightRedMode: true,
          burnInProtection: true,
          scale: 1.0,
        ),
        ScreensaverConfig(
          id: 'float',
          name: '流体巨幕文字',
          desc: '饱满渐变数字 · 醒目自定义短句',
          type: ScreensaverType.float,
          customText: '此刻刚好',
          colorHex: 0xFF64D2FF,
          fontVariant: FontStyleVariant.rounded,
          showDate: true,
          showSeconds: false,
          showBattery: true,
          nightRedMode: true,
          burnInProtection: true,
          scale: 1.0,
        ),
        ScreensaverConfig(
          id: 'flip',
          name: '精密机械翻页',
          desc: '金属转轴 · 铭牌短语展示',
          type: ScreensaverType.flip,
          customText: 'STAY STILL',
          colorHex: 0xFFF5F5F7,
          fontVariant: FontStyleVariant.heavy,
          showDate: true,
          showSeconds: false,
          showBattery: true,
          nightRedMode: false,
          burnInProtection: true,
          scale: 1.0,
        ),
      ];
}

/// 单个屏保表盘的个性化配置模型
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
  final bool burnInProtection;
  final double scale;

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
    required this.burnInProtection,
    required this.scale,
  });

  Color get accentColor => Color(colorHex);

  /// 截断超长文字，保证表盘排版不溢出
  String get sanitizedCustomText {
    final trimmed = customText.trim();
    if (trimmed.length <= ScreensaverDefaults.maxCustomTextLength) {
      return trimmed;
    }
    return trimmed.substring(0, ScreensaverDefaults.maxCustomTextLength);
  }

  ScreensaverConfig copyWith({
    String? customText,
    int? colorHex,
    FontStyleVariant? fontVariant,
    bool? showDate,
    bool? showSeconds,
    bool? showBattery,
    bool? nightRedMode,
    bool? burnInProtection,
    double? scale,
  }) {
    return ScreensaverConfig(
      id: id,
      name: name,
      desc: desc,
      type: type,
      customText: customText ?? this.customText,
      colorHex: colorHex ?? this.colorHex,
      fontVariant: fontVariant ?? this.fontVariant,
      showDate: showDate ?? this.showDate,
      showSeconds: showSeconds ?? this.showSeconds,
      showBattery: showBattery ?? this.showBattery,
      nightRedMode: nightRedMode ?? this.nightRedMode,
      burnInProtection: burnInProtection ?? this.burnInProtection,
      scale: scale ?? this.scale,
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
        'burnInProtection': burnInProtection,
        'scale': scale,
      };

  factory ScreensaverConfig.fromJson(Map<String, dynamic> json) {
    final typeName = json['type'] as String? ?? 'widgets';
    final fontName = json['fontVariant'] as String? ?? 'rounded';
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
      nightRedMode: json['nightRedMode'] as bool? ?? true,
      burnInProtection: json['burnInProtection'] as bool? ?? true,
      scale: (json['scale'] as num?)?.toDouble() ?? 1.0,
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
