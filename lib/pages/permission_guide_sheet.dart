import 'package:flutter/material.dart';

import '../services/native_bridge.dart';
import '../widgets/ios_controls.dart';

/// 自动待机权限与触发条件设置抽屉
class PermissionGuideSheet extends StatefulWidget {
  final bool requireCharging;
  final ValueChanged<bool> onRequireChargingChanged;

  const PermissionGuideSheet({
    super.key,
    required this.requireCharging,
    required this.onRequireChargingChanged,
  });

  static Future<void> show(
    BuildContext context, {
    required bool requireCharging,
    required ValueChanged<bool> onRequireChargingChanged,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => PermissionGuideSheet(
        requireCharging: requireCharging,
        onRequireChargingChanged: onRequireChargingChanged,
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
  late bool _requireCharging;

  @override
  void initState() {
    super.initState();
    _requireCharging = widget.requireCharging;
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
    final res = await NativeBridge.getPermissionStatus();
    if (mounted) {
      setState(() => _status = res);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
      decoration: const BoxDecoration(
        color: Color(0xFF1C1C1E),
        borderRadius: BorderRadius.vertical(top: Radius.circular(32)),
        border: Border(top: BorderSide(color: Color(0x26FFFFFF), width: 0.8)),
      ),
      child: SafeArea(
        top: false,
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
                  '自动唤醒与权限设置',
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
            const SizedBox(height: 16),

            // 触发条件开关
            Container(
              decoration: BoxDecoration(
                color: const Color(0xFF2C2C2E).withValues(alpha: 0.72),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Colors.white.withValues(alpha: 0.06)),
              ),
              child: IosSwitchRow(
                title: '仅在充电时触发',
                subtitle: '关闭后，手机无需充电横置即可显示待机时钟',
                value: _requireCharging,
                onChanged: (val) {
                  setState(() => _requireCharging = val);
                  widget.onRequireChargingChanged(val);
                },
              ),
            ),

            const SizedBox(height: 20),
            Text(
              '普通安卓机自动唤醒所需权限',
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
                border: Border.all(color: Colors.white.withValues(alpha: 0.06)),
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
