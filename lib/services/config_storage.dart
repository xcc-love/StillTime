import 'package:shared_preferences/shared_preferences.dart';
import '../models/screensaver_config.dart';

/// 本地配置持久化管理
class ConfigStorage {
  ConfigStorage._();

  static const String _keyConfigs = 'stilltime_configs_v1';
  static const String _keyActiveId = 'stilltime_active_id_v1';
  static const String _keyMonitorEnabled = 'stilltime_monitor_enabled_v1';
  static const String _keyRequireCharging = 'stilltime_require_charging_v1';
  static const String _keyBurnInEnabled = 'stilltime_burn_in_enabled_v1';

  /// 加载所有表盘配置，如无本地记录则使用预设
  static Future<List<ScreensaverConfig>> loadConfigs() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();
    final raw = prefs.getString(_keyConfigs);
    if (raw == null || raw.isEmpty) {
      return ScreensaverDefaults.initialConfigs();
    }
    try {
      final parsed = ScreensaverConfig.decodeList(raw);
      if (parsed.isEmpty) return ScreensaverDefaults.initialConfigs();
      // 自动合并版本升级新增的内置屏保（如 vocab）
      final defaults = ScreensaverDefaults.initialConfigs();
      final existingIds = parsed.map((e) => e.id).toSet();
      final merged = [
        ...parsed.map((c) {
          if (c.id == 'ai_pet' && c.name != 'AI助手') {
            return c.copyWith(name: 'AI助手', desc: '免提语音唤醒 · 极简表情与指令陪伴');
          }
          if (c.id == 'aquarium' && c.name != '字符小鱼缸') {
            return c.copyWith(
              name: '字符小鱼缸',
              customText:
                  c.customText == '赛博小鱼缸' ? '字符小鱼缸' : c.customText,
            );
          }
          return c;
        }),
        ...defaults.where((d) => !existingIds.contains(d.id)),
      ];
      return merged;
    } catch (_) {
      return ScreensaverDefaults.initialConfigs();
    }
  }

  /// 保存所有表盘配置
  static Future<void> saveConfigs(List<ScreensaverConfig> configs) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_keyConfigs, ScreensaverConfig.encodeList(configs));
  }

  /// 读取当前正在使用的卡片 ID（默认流体巨幕文字）
  static Future<String> loadActiveId() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();
    return prefs.getString(_keyActiveId) ?? 'float';
  }

  /// 保存当前正在使用的表盘 ID
  static Future<void> saveActiveId(String id) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_keyActiveId, id);
  }

  /// 读取是否开启后台自动横屏唤醒（默认开启）
  static Future<bool> loadMonitorEnabled() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_keyMonitorEnabled) ?? true;
  }

  /// 保存后台监听开关状态
  static Future<void> saveMonitorEnabled(bool enabled) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_keyMonitorEnabled, enabled);
  }

  /// 读取是否“仅充电时才触发”（默认 false，不需要充电也能显示）
  static Future<bool> loadRequireCharging() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_keyRequireCharging) ?? false;
  }

  /// 保存“仅充电时触发”开关
  static Future<void> saveRequireCharging(bool requireCharging) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_keyRequireCharging, requireCharging);
  }

  /// 读取全局 OLED 防烧屏位移开关（默认开启）
  static Future<bool> loadBurnInEnabled() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();
    return prefs.getBool(_keyBurnInEnabled) ?? true;
  }

  /// 保存全局 OLED 防烧屏位移开关
  static Future<void> saveBurnInEnabled(bool enabled) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_keyBurnInEnabled, enabled);
  }
}
