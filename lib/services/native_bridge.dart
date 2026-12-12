import 'dart:async';
import 'package:flutter/services.dart';

/// 权限状态快照
class NativePermissionStatus {
  final bool overlayGranted;
  final bool batteryOptimizationIgnored;
  final bool notificationGranted;
  final bool isFromNative;

  const NativePermissionStatus({
    required this.overlayGranted,
    required this.batteryOptimizationIgnored,
    required this.notificationGranted,
    this.isFromNative = true,
  });

  bool get isReadyForAutoTrigger => overlayGranted && notificationGranted;

  factory NativePermissionStatus.fromMap(Map<dynamic, dynamic> map) {
    return NativePermissionStatus(
      overlayGranted: map['overlayGranted'] as bool? ?? false,
      batteryOptimizationIgnored:
          map['batteryOptimizationIgnored'] as bool? ?? false,
      notificationGranted: map['notificationGranted'] as bool? ?? true,
    );
  }
}

/// 原生设备实时事件（电量、充电状态、环境光、横屏倾斜与晃动）
class StandByDeviceEvent {
  final int batteryLevel;
  final bool isCharging;
  final double lux;
  final double tiltX;
  final double shakeImpulse;
  final bool shouldClose;
  final String? activeId;

  const StandByDeviceEvent({
    required this.batteryLevel,
    required this.isCharging,
    required this.lux,
    this.tiltX = 0.0,
    this.shakeImpulse = 0.0,
    required this.shouldClose,
    this.activeId,
  });

  factory StandByDeviceEvent.fromMap(Map<dynamic, dynamic> map) {
    return StandByDeviceEvent(
      batteryLevel: (map['batteryLevel'] as num?)?.toInt() ?? 100,
      isCharging: map['isCharging'] as bool? ?? false,
      lux: (map['lux'] as num?)?.toDouble() ?? 100.0,
      tiltX: (map['tiltX'] as num?)?.toDouble() ?? 0.0,
      shakeImpulse: (map['shakeImpulse'] as num?)?.toDouble() ?? 0.0,
      shouldClose: map['shouldClose'] as bool? ?? false,
      activeId: map['activeId'] as String?,
    );
  }
}

/// Flutter 与 Android 原生 Kotlin 服务层的通信桥接
class NativeBridge {
  NativeBridge._();

  static const MethodChannel _channel =
      MethodChannel('com.stilltime.stilltime/standby_control');
  static const EventChannel _eventChannel =
      EventChannel('com.stilltime.stilltime/standby_events');

  /// 查询当前权限状态
  static Future<NativePermissionStatus> getPermissionStatus() async {
    try {
      final result =
          await _channel.invokeMethod<Map<dynamic, dynamic>>('getPermissionStatus');
      if (result != null) {
        return NativePermissionStatus.fromMap(result);
      }
    } catch (_) {}
    return const NativePermissionStatus(
      overlayGranted: false,
      batteryOptimizationIgnored: false,
      notificationGranted: false,
      isFromNative: false,
    );
  }

  /// 开启后台自动横屏监听服务
  static Future<bool> startMonitorService({required bool requireCharging}) async {
    try {
      final ok = await _channel.invokeMethod<bool>('startMonitorService', {
        'requireCharging': requireCharging,
      });
      return ok ?? false;
    } catch (_) {
      return false;
    }
  }

  /// 停止后台监听服务
  static Future<void> stopMonitorService() async {
    try {
      await _channel.invokeMethod<void>('stopMonitorService');
    } catch (_) {}
  }

  /// 更新触发策略（如：是否需要充电才触发）
  static Future<void> updateTriggerConfig({required bool requireCharging}) async {
    try {
      await _channel.invokeMethod<void>('updateTriggerConfig', {
        'requireCharging': requireCharging,
      });
    } catch (_) {}
  }

  /// 请求悬浮窗权限（Android 10+ 后台唤醒待机页必须）
  static Future<void> requestOverlayPermission() async {
    try {
      await _channel.invokeMethod<void>('requestOverlayPermission');
    } catch (_) {}
  }

  /// 请求忽略电池优化
  static Future<void> requestBatteryOptimization() async {
    try {
      await _channel.invokeMethod<void>('requestBatteryOptimization');
    } catch (_) {}
  }

  /// 请求通知权限（Android 13+ 前台服务通知需要）
  static Future<void> requestNotificationPermission() async {
    try {
      await _channel.invokeMethod<void>('requestNotificationPermission');
    } catch (_) {}
  }

  /// 跳转厂商自启动/锁屏显示设置页
  static Future<void> openVendorSettings() async {
    try {
      await _channel.invokeMethod<void>('openVendorSettings');
    } catch (_) {}
  }

  /// 直接拉起原生横屏待机 Activity 预览真实效果
  static Future<void> launchStandByPreview({String? activeId}) async {
    try {
      await _channel.invokeMethod<void>('launchStandByPreview', {
        'activeId': ?activeId,
      });
    } catch (_) {}
  }

  /// 关闭当前待机 Activity（用于手势退出）
  static Future<void> closeStandByActivity() async {
    try {
      await _channel.invokeMethod<void>('closeStandByActivity');
    } catch (_) {}
  }

  /// 查询启动 StandByActivity 时传入的当前表盘 ID
  static Future<String?> getStandByLaunchActiveId() async {
    try {
      return await _channel.invokeMethod<String?>('getStandByLaunchActiveId');
    } catch (_) {
      return null;
    }
  }

  /// 唤起原生语音识别（若处于锁屏状态会自动引导解锁后继续）
  static Future<Map<String, dynamic>> startVoiceListen() async {
    try {
      final res =
          await _channel.invokeMethod<Map<dynamic, dynamic>>('startVoiceListen');
      if (res != null) {
        return res.map((k, v) => MapEntry(k.toString(), v));
      }
    } catch (_) {}
    return const {'status': 'error'};
  }

  /// 取消原生语音识别
  static Future<void> cancelVoiceListen() async {
    try {
      await _channel.invokeMethod<void>('cancelVoiceListen');
    } catch (_) {}
  }

  /// 检查是否已授予麦克风权限
  static Future<bool> checkMicPermission() async {
    try {
      return await _channel.invokeMethod<bool>('checkMicPermission') ?? false;
    } catch (_) {
      return false;
    }
  }

  /// 请求麦克风权限（用于开启免提语音唤醒时）
  static Future<void> requestMicPermission() async {
    try {
      await _channel.invokeMethod<void>('requestMicPermission');
    } catch (_) {}
  }

  /// 开启 16kHz 离线唤醒词音频流采集（仅解锁态前台有效）
  static Future<bool> startWakeAudioStream() async {
    try {
      return await _channel.invokeMethod<bool>('startWakeAudioStream') ?? false;
    } catch (_) {
      return false;
    }
  }

  /// 停止离线唤醒词音频流采集并释放麦克风
  static Future<void> stopWakeAudioStream() async {
    try {
      await _channel.invokeMethod<void>('stopWakeAudioStream');
    } catch (_) {}
  }

  /// 播放简短清脆的唤醒提示音
  static Future<void> playWakeChime() async {
    try {
      await _channel.invokeMethod<void>('playWakeChime');
    } catch (_) {}
  }

  /// 监听原生推送的设备状态事件流
  static Stream<StandByDeviceEvent> deviceEvents() {
    return _eventChannel.receiveBroadcastStream().map((event) {
      if (event is Map) {
        return StandByDeviceEvent.fromMap(event);
      }
      return const StandByDeviceEvent(
        batteryLevel: 100,
        isCharging: false,
        lux: 100.0,
        shouldClose: false,
      );
    });
  }
}
