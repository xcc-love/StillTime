import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/screensaver_config.dart';
import '../services/config_storage.dart';
import '../services/native_bridge.dart';
import '../services/tts_service.dart';
import '../widgets/screensavers/screensaver_renderer.dart';

/// 全屏横屏待机展示页（路由 /standby）
class StandByScreen extends StatefulWidget {
  const StandByScreen({super.key});

  @override
  State<StandByScreen> createState() => _StandByScreenState();
}

class _StandByScreenState extends State<StandByScreen>
    with WidgetsBindingObserver {
  List<ScreensaverConfig> _configs = const [];
  int _activeIndex = 0;
  StreamSubscription<StandByDeviceEvent>? _eventSub;
  Timer? _burnInTimer;

  int _batteryLevel = 86;
  bool _isCharging = false;
  bool _isLowLight = false;
  double _tiltX = 0.0;
  double _shakeImpulse = 0.0;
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
    WidgetsBinding.instance.addObserver(this);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    _loadActiveConfig();
    _subscribeNativeEvents();
    _startBurnInTimer();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _loadActiveConfig();
    }
  }

  Future<void> _loadActiveConfig({String? overrideActiveId}) async {
    final configs = await ConfigStorage.loadConfigs();
    final launchId =
        overrideActiveId == null ? await NativeBridge.getStandByLaunchActiveId() : null;
    final activeId =
        overrideActiveId ?? launchId ?? await ConfigStorage.loadActiveId();
    final idx = configs.indexWhere((c) => c.id == activeId);
    debugPrint('[StandByScreen] loadActiveConfig activeId=$activeId idx=$idx');
    if (mounted) {
      setState(() {
        _configs = configs;
        _activeIndex = idx >= 0 ? idx : 0;
      });
    }
  }

  void _subscribeNativeEvents() {
    _eventSub = NativeBridge.deviceEvents().listen((event) {
      if (!mounted) return;
      if (event.shouldClose) {
        _exitStandBy();
        return;
      }
      if (event.activeId != null) {
        _loadActiveConfig(overrideActiveId: event.activeId);
      }
      setState(() {
        _batteryLevel = event.batteryLevel;
        _isCharging = event.isCharging;
        _isLowLight = event.lux < 12.0;
        _tiltX = event.tiltX;
        _shakeImpulse = event.shakeImpulse;
      });
    });
  }

  void _startBurnInTimer() {
    _burnInTimer = Timer.periodic(const Duration(minutes: 1), (_) {
      if (_configs.isEmpty) return;
      final cfg = _configs[_activeIndex];
      if (!mounted || !cfg.burnInProtection) return;
      setState(() {
        _burnInStep = (_burnInStep + 1) % _offsets.length;
        _burnInOffset = _offsets[_burnInStep];
      });
    });
  }

  Future<void> _switchFace(int nextIndex) async {
    if (_configs.isEmpty) return;
    final targetIdx = (nextIndex + _configs.length) % _configs.length;
    setState(() => _activeIndex = targetIdx);
    await ConfigStorage.saveActiveId(_configs[targetIdx].id);
  }

  void _exitStandBy() {
    TtsService.stop();
    NativeBridge.closeStandByActivity();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    TtsService.stop();
    _eventSub?.cancel();
    _burnInTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_configs.isEmpty) {
      return const Scaffold(backgroundColor: Colors.black);
    }

    final cfg = _configs[_activeIndex];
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
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 320),
                child: ScreensaverRenderer(
                  key: ValueKey(cfg.id),
                  config: cfg,
                  isCompact: false,
                  forceNightRed: forceNightRed,
                  batteryLevel: _batteryLevel,
                  isCharging: _isCharging,
                  interactive: true,
                  tiltX: _tiltX,
                  shakeImpulse: _shakeImpulse,
                ),
              ),
            ),

            // 顶部居中屏保切换指示圆点（轻点圆点即可在待机下快速切换屏保）
            Positioned(
              top: 14,
              left: 0,
              right: 0,
              child: Center(
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: List.generate(_configs.length, (i) {
                    final selected = i == _activeIndex;
                    return GestureDetector(
                      onTap: () => _switchFace(i),
                      child: Container(
                        margin: const EdgeInsets.symmetric(horizontal: 4),
                        width: selected ? 16 : 6,
                        height: 6,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(999),
                          color: selected
                              ? Colors.white.withValues(alpha: 0.72)
                              : Colors.white.withValues(alpha: 0.22),
                        ),
                      ),
                    );
                  }),
                ),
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
