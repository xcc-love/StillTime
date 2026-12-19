import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/screensaver_config.dart';
import '../services/config_storage.dart';
import '../services/native_bridge.dart';
import '../services/offline_asr_service.dart';
import '../services/offline_tts_service.dart';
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
  bool _burnInEnabled = true;
  bool _appeared = false;
  bool _isVisible = true;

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
    final visible = state == AppLifecycleState.resumed;
    if (mounted && _isVisible != visible) {
      setState(() => _isVisible = visible);
    }
    if (visible) {
      _loadActiveConfig();
    }
  }

  Future<void> _loadActiveConfig({String? overrideActiveId}) async {
    final configs = await ConfigStorage.loadConfigs();
    final burnIn = await ConfigStorage.loadBurnInEnabled();
    final launchId =
        overrideActiveId == null ? await NativeBridge.getStandByLaunchActiveId() : null;
    final activeId =
        overrideActiveId ?? launchId ?? await ConfigStorage.loadActiveId();
    final idx = configs.indexWhere((c) => c.id == activeId);
    debugPrint('[StandByScreen] loadActiveConfig activeId=$activeId idx=$idx');
    if (mounted) {
      final resolvedIdx = idx >= 0 ? idx : 0;
      setState(() {
        _configs = configs;
        _burnInEnabled = burnIn;
        _activeIndex = resolvedIdx;
      });
      if (configs.isNotEmpty) {
        final activeType = configs[resolvedIdx].type;
        NativeBridge.setMotionSensorEnabled(
          activeType == ScreensaverType.sailboat ||
              activeType == ScreensaverType.aiPet,
        );
      }
      Future.delayed(const Duration(milliseconds: 20), () {
        if (mounted) setState(() => _appeared = true);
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
      final nextLowLight = event.lux < 12.0;
      final needsMotion = _configs.isNotEmpty &&
          (_configs[_activeIndex].type == ScreensaverType.sailboat ||
              _configs[_activeIndex].type == ScreensaverType.aiPet);
      final changed = _batteryLevel != event.batteryLevel ||
          _isCharging != event.isCharging ||
          _isLowLight != nextLowLight ||
          (needsMotion &&
              ((_tiltX - event.tiltX).abs() > 0.015 ||
                  event.shakeImpulse > 0.06));
      if (changed) {
        setState(() {
          _batteryLevel = event.batteryLevel;
          _isCharging = event.isCharging;
          _isLowLight = nextLowLight;
          _tiltX = event.tiltX;
          _shakeImpulse = event.shakeImpulse;
        });
      }
    });
  }

  void _startBurnInTimer() {
    _burnInTimer = Timer.periodic(const Duration(minutes: 1), (_) {
      if (_configs.isEmpty) return;
      if (!mounted || !_burnInEnabled) return;
      setState(() {
        _burnInStep = (_burnInStep + 1) % _offsets.length;
        _burnInOffset = _offsets[_burnInStep];
      });
    });
  }

  void _exitStandBy() {
    OfflineAsrService.instance.cancel();
    TtsService.stop();
    NativeBridge.closeStandByActivity();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    OfflineAsrService.instance.dispose();
    OfflineTtsService.instance.dispose();
    TtsService.stop();
    _eventSub?.cancel();
    _burnInTimer?.cancel();
    super.dispose();
  }

  bool _allowDoubleTapExit(ScreensaverType type) {
    switch (type) {
      case ScreensaverType.aquarium:
      case ScreensaverType.vocab:
      case ScreensaverType.aiPet:
      case ScreensaverType.sailboat:
      case ScreensaverType.blackHole:
      case ScreensaverType.paperDiorama:
        return false;
      case ScreensaverType.widgets:
      case ScreensaverType.float:
      case ScreensaverType.flip:
        return true;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_configs.isEmpty) {
      return const Scaffold(backgroundColor: Colors.black);
    }

    final cfg = _configs[_activeIndex];
    final forceNightRed = cfg.nightRedMode && _isLowLight;
    final allowDoubleTap = _allowDoubleTapExit(cfg.type);

    return Scaffold(
      backgroundColor: Colors.black,
      body: AnimatedOpacity(
        opacity: _appeared ? 1.0 : 0.0,
        duration: const Duration(milliseconds: 360),
        curve: Curves.easeOutCubic,
        child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onDoubleTap: allowDoubleTap ? _exitStandBy : null,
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
                  liveTick: _isVisible,
                  interactive: _isVisible,
                  tiltX: _tiltX,
                  shakeImpulse: _shakeImpulse,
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
                  allowDoubleTap ? '双击或上滑退出' : '上滑退出',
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
      ),
    );
  }
}
