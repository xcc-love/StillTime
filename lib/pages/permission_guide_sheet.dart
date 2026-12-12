import 'package:flutter/material.dart';

import '../services/native_bridge.dart';
import '../widgets/ios_controls.dart';

/// 应用设置与权限检查抽屉
class PermissionGuideSheet extends StatefulWidget {
  final bool monitorEnabled;
  final bool requireCharging;
  final bool burnInEnabled;
  final Future<bool> Function(bool enabled) onMonitorChanged;
  final ValueChanged<bool> onRequireChargingChanged;
  final ValueChanged<bool> onBurnInChanged;

  const PermissionGuideSheet({
    super.key,
    required this.monitorEnabled,
    required this.requireCharging,
    required this.burnInEnabled,
    required this.onMonitorChanged,
    required this.onRequireChargingChanged,
    required this.onBurnInChanged,
  });

  static Future<void> show(
    BuildContext context, {
    required bool monitorEnabled,
    required bool requireCharging,
    required bool burnInEnabled,
    required Future<bool> Function(bool enabled) onMonitorChanged,
    required ValueChanged<bool> onRequireChargingChanged,
    required ValueChanged<bool> onBurnInChanged,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => PermissionGuideSheet(
        monitorEnabled: monitorEnabled,
        requireCharging: requireCharging,
        burnInEnabled: burnInEnabled,
        onMonitorChanged: onMonitorChanged,
        onRequireChargingChanged: onRequireChargingChanged,
        onBurnInChanged: onBurnInChanged,
      ),
    );
  }

  @override
  State<PermissionGuideSheet> createState() => _PermissionGuideSheetState();
}

class _PermissionGuideSheetState extends State<PermissionGuideSheet>
    with WidgetsBindingObserver {
  NativePermissionStatus _status = const NativePermissionStatus(
    overlayGranted: false,
    batteryOptimizationIgnored: false,
    notificationGranted: true,
  );
  bool _micGranted = false;
  late bool _monitorEnabled;
  late bool _requireCharging;
  late bool _burnInEnabled;

  @override
  void initState() {
    super.initState();
    _monitorEnabled = widget.monitorEnabled;
    _requireCharging = widget.requireCharging;
    _burnInEnabled = widget.burnInEnabled;
    WidgetsBinding.instance.addObserver(this);
    _refreshStatus();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _refreshStatus();
    }
  }

  Future<void> _refreshStatus() async {
    final results = await Future.wait([
      NativeBridge.getPermissionStatus(),
      NativeBridge.checkMicPermission(),
    ]);
    if (mounted) {
      setState(() {
        _status = results[0] as NativePermissionStatus;
        _micGranted = results[1] as bool;
      });
    }
  }

  Future<void> _handleMonitorToggle(bool value) async {
    final next = await widget.onMonitorChanged(value);
    if (mounted) {
      setState(() => _monitorEnabled = next);
    }
  }

  Future<void> _handleBurnInToggle(bool value) async {
    if (value) {
      setState(() => _burnInEnabled = true);
      widget.onBurnInChanged(true);
      return;
    }

    // 关闭防烧屏时进行二次确认
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AppleStyleDialog(
        title: '关闭 OLED 防烧屏？',
        subtitle: '开启防烧屏会每分钟像素级微幅移动画面以保护屏幕。关闭后长时间静止显示可能增加烧屏风险，确定要关闭吗？',
        cancelText: '保持开启',
        confirmText: '确认关闭',
        confirmColor: const Color(0xFFFF453A),
        onCancel: () => Navigator.of(ctx).pop(false),
        onConfirm: () => Navigator.of(ctx).pop(true),
      ),
    );

    if (confirmed == true && mounted) {
      setState(() => _burnInEnabled = false);
      widget.onBurnInChanged(false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * 0.88,
      ),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
      decoration: const BoxDecoration(
        color: Color(0xFF1C1C1E),
        borderRadius: BorderRadius.vertical(top: Radius.circular(32)),
        border: Border(top: BorderSide(color: Color(0x26FFFFFF), width: 0.8)),
      ),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.25),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    '设置',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                  GestureDetector(
                    onTap: () => Navigator.of(context).pop(),
                    child: const Text(
                      '完成',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: Color(0xFF0A84FF),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 18),

              // 1. 应用设置
              Text(
                '应用设置',
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                  color: Colors.white.withValues(alpha: 0.6),
                ),
              ),
              const SizedBox(height: 10),
              Container(
                decoration: BoxDecoration(
                  color: const Color(0xFF2C2C2E).withValues(alpha: 0.72),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.06),
                  ),
                ),
                child: Column(
                  children: [
                    IosSwitchRow(
                      title: '自动待机',
                      subtitle: '横置手机时自动唤醒待机界面',
                      value: _monitorEnabled,
                      onChanged: _handleMonitorToggle,
                    ),
                    Divider(
                      height: 1,
                      color: Colors.white.withValues(alpha: 0.06),
                    ),
                    IosSwitchRow(
                      title: '仅在充电时触发',
                      subtitle: '关闭后，手机无需充电横置即可显示',
                      value: _requireCharging,
                      onChanged: (val) {
                        setState(() => _requireCharging = val);
                        widget.onRequireChargingChanged(val);
                      },
                    ),
                    Divider(
                      height: 1,
                      color: Colors.white.withValues(alpha: 0.06),
                    ),
                    IosSwitchRow(
                      title: 'OLED 防烧屏位移',
                      subtitle: '每分钟像素级微幅移动保护屏幕',
                      value: _burnInEnabled,
                      onChanged: _handleBurnInToggle,
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 22),

              // 2. 权限检查
              Text(
                '权限检查',
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                  color: Colors.white.withValues(alpha: 0.6),
                ),
              ),
              const SizedBox(height: 10),
              Container(
                decoration: BoxDecoration(
                  color: const Color(0xFF2C2C2E).withValues(alpha: 0.72),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.06),
                  ),
                ),
                child: Column(
                  children: [
                    _PermissionTile(
                      title: '悬浮窗 / 上层显示权限',
                      subtitle: '必须开启，用于在后台及锁屏时拉起横屏界面',
                      granted: _status.overlayGranted,
                      onTap: () => NativeBridge.requestOverlayPermission(),
                    ),
                    Divider(
                      height: 1,
                      color: Colors.white.withValues(alpha: 0.06),
                    ),
                    _PermissionTile(
                      title: '后台通知权限',
                      subtitle: '前台保活服务需要展示低干扰状态通知',
                      granted: _status.notificationGranted,
                      onTap: () => NativeBridge.requestNotificationPermission(),
                    ),
                    Divider(
                      height: 1,
                      color: Colors.white.withValues(alpha: 0.06),
                    ),
                    _PermissionTile(
                      title: '忽略电池优化',
                      subtitle: '防止息屏或后台时系统冻结横屏监听服务',
                      granted: _status.batteryOptimizationIgnored,
                      onTap: () => NativeBridge.requestBatteryOptimization(),
                    ),
                    Divider(
                      height: 1,
                      color: Colors.white.withValues(alpha: 0.06),
                    ),
                    _PermissionTile(
                      title: '麦克风权限',
                      subtitle: 'AI 助手语音对话与唤醒词识别需要开启',
                      granted: _micGranted,
                      onTap: () => NativeBridge.requestMicPermission(),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 12),
              GestureDetector(
                onTap: () => NativeBridge.openVendorSettings(),
                child: Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 13,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.06),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: Colors.white.withValues(alpha: 0.08),
                    ),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              '部分手机需额外设置',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w500,
                                color: Colors.white,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '建议在应用权限中打开“锁屏显示”与“后台弹出界面”',
                              style: TextStyle(
                                fontSize: 11.5,
                                color: Colors.white.withValues(alpha: 0.48),
                              ),
                            ),
                          ],
                        ),
                      ),
                      Icon(
                        Icons.chevron_right_rounded,
                        color: Colors.white.withValues(alpha: 0.45),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PermissionTile extends StatelessWidget {
  final String title;
  final String subtitle;
  final bool granted;
  final VoidCallback onTap;

  const _PermissionTile({
    required this.title,
    required this.subtitle,
    required this.granted,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: granted ? null : onTap,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: TextStyle(
                      fontSize: 11.5,
                      color: Colors.white.withValues(alpha: 0.45),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: granted
                    ? const Color(0xFF30D158).withValues(alpha: 0.18)
                    : const Color(0xFF0A84FF).withValues(alpha: 0.2),
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                granted ? '已开启' : '去开启',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: granted
                      ? const Color(0xFF30D158)
                      : const Color(0xFF0A84FF),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
