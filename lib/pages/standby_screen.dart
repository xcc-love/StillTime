import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/screensaver_config.dart';
import '../services/config_storage.dart';
import '../services/native_bridge.dart';
import '../widgets/screensavers/screensaver_renderer.dart';

/// 全屏横屏待机展示页（路由 /standby）
class StandByScreen extends StatefulWidget {
  const StandByScreen({super.key});

  @override
  State<StandByScreen> createState() => _StandByScreenState();
}

class _StandByScreenState extends State<StandByScreen> {
  ScreensaverConfig? _config;
  StreamSubscription<StandByDeviceEvent>? _eventSub;
  Timer? _burnInTimer;

  int _batteryLevel = 86;
  bool _isCharging = false;
  bool _isLowLight = false;
  Offset _burnInOffset = Offset.zero;
  int _burnInStep = 0;

  static const List<Offset> _offsets = [
    Offset(0, 0),
    Offset(6, -4),
    Offset(-5, 5),
    Offset(7, 4),
    Offset(-6, -5),
  ];

  @override
  void initState() {
    super.initState();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    _loadActiveConfig();
    _subscribeNativeEvents();
    _startBurnInTimer();
  }

  Future<void> _loadActiveConfig() async {
    final configs = await ConfigStorage.loadConfigs();
    final activeId = await ConfigStorage.loadActiveId();
    final matched = configs.firstWhere(
      (c) => c.id == activeId,
      orElse: () => configs.first,
    );
    if (mounted) {
      setState(() => _config = matched);
    }
  }

  void _subscribeNativeEvents() {
    _eventSub = NativeBridge.deviceEvents().listen((event) {
      if (!mounted) return;
      if (event.shouldClose) {
        _exitStandBy();
        return;
      }
      setState(() {
        _batteryLevel = event.batteryLevel;
        _isCharging = event.isCharging;
        _isLowLight = event.lux < 12.0;
      });
    });
  }

  void _startBurnInTimer() {
    _burnInTimer = Timer.periodic(const Duration(minutes: 1), (_) {
      if (!mounted || !(_config?.burnInProtection ?? true)) return;
      setState(() {
        _burnInStep = (_burnInStep + 1) % _offsets.length;
        _burnInOffset = _offsets[_burnInStep];
      });
    });
  }

  void _exitStandBy() {
    NativeBridge.closeStandByActivity();
  }

  @override
  void dispose() {
    _eventSub?.cancel();
    _burnInTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cfg = _config;
    if (cfg == null) {
      return const Scaffold(backgroundColor: Colors.black);
    }

    final forceNightRed = cfg.nightRedMode && _isLowLight;

    return Scaffold(
      backgroundColor: Colors.black,
      body: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onDoubleTap: _exitStandBy,
        onVerticalDragEnd: (details) {
          if ((details.primaryVelocity ?? 0) < -300) {
            _exitStandBy();
          }
        },
        child: Stack(
          fit: StackFit.expand,
          children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 800),
              curve: Curves.easeInOut,
              transform: Matrix4.translationValues(
                _burnInOffset.dx,
                _burnInOffset.dy,
                0,
              ),
              child: ScreensaverRenderer(
                config: cfg,
                isCompact: false,
                forceNightRed: forceNightRed,
                batteryLevel: _batteryLevel,
                isCharging: _isCharging,
              ),
            ),
            // 底部极浅手势提示
            Positioned(
              bottom: 10,
              left: 0,
              right: 0,
              child: Center(
                child: Text(
                  '双击或上滑退出',
                  style: TextStyle(
                    fontSize: 10.5,
                    color: Colors.white.withValues(alpha: 0.16),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
