import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../models/screensaver_config.dart';
import '../../services/native_bridge.dart';
import '../../services/offline_asr_service.dart';
import '../../services/tts_service.dart';
import '../../services/wake_word_service.dart';
import '../../utils/pet_voice_parser.dart';

/// AI助手表情状态
enum AiPetMood {
  idle,
  listening,
  thinking,
  speaking,
  dizzy,
  sleepy,
  focus,
  countdown,
}

/// 卡片六：AI助手极简表情桌面伴侣（含免提离线唤醒与语音模式：专注、侧目倒计时、随机决策）
class AiPetFace extends StatefulWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final Color effectiveColor;
  final bool isCompact;
  final bool enableAnimation;
  final bool interactive;
  final double shakeImpulse;

  const AiPetFace({
    super.key,
    required this.config,
    required this.now,
    required this.effectiveColor,
    this.isCompact = false,
    this.enableAnimation = false,
    this.interactive = false,
    this.shakeImpulse = 0.0,
  });

  @override
  State<AiPetFace> createState() => _AiPetFaceState();
}

class _AiPetFaceState extends State<AiPetFace>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  final math.Random _rng = math.Random();

  AiPetMood _baseMood = AiPetMood.idle;
  AiPetMood? _overrideMood;
  Timer? _overrideTimer;
  bool _isHeartWink = false;
  double _heartWinkProgress = 0.0;

  // 计时模式状态（专注 & 倒计时）
  Timer? _countdownTimer;
  Duration _totalDuration = Duration.zero;
  Duration _remainingDuration = Duration.zero;

  // 语音、离线唤醒与决策结果卡片状态
  String? _statusHint;
  String? _decisionTitle;
  String? _decisionValue;
  Timer? _decisionHideTimer;
  bool _isVoiceListening = false;
  bool _isSpeaking = false;
  bool _isWakeActive = false;
  bool _wakeBlockedHint = false;

  // 动画连续状态（仅局部画布更新）
  DateTime _lastTick = DateTime.now();
  double _elapsed = 0.0;
  double _nextBlinkAt = 3.2;
  double _blinkProgress = 0.0;
  double _lookTargetX = 0.0;
  double _lookTargetY = 0.0;
  double _lookX = 0.0;
  double _lookY = 0.0;
  double _nextLookAt = 2.5;
  double _yawnProgress = 0.0;
  double _nextYawnAt = 8.0;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 60),
    );
    if (widget.enableAnimation && !widget.isCompact) {
      _controller.repeat();
    }
    _syncWakeWordEngine();
  }

  @override
  void didUpdateWidget(covariant AiPetFace oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.enableAnimation != widget.enableAnimation) {
      if (widget.enableAnimation && !widget.isCompact) {
        _lastTick = DateTime.now();
        _controller.repeat();
      } else {
        _controller.stop();
      }
    }

    if (oldWidget.enableAnimation != widget.enableAnimation ||
        oldWidget.interactive != widget.interactive ||
        oldWidget.isCompact != widget.isCompact ||
        oldWidget.config.aiWakeEnabled != widget.config.aiWakeEnabled ||
        oldWidget.config.sanitizedWakeWord != widget.config.sanitizedWakeWord) {
      _syncWakeWordEngine();
    }

    if (widget.enableAnimation &&
        widget.interactive &&
        widget.shakeImpulse > 0.14) {
      _triggerTemporaryMood(AiPetMood.dizzy, const Duration(milliseconds: 2200));
    }
  }

  @override
  void dispose() {
    _overrideTimer?.cancel();
    _countdownTimer?.cancel();
    _decisionHideTimer?.cancel();
    OfflineAsrService.instance.cancel();
    WakeWordService.instance.stop();
    _controller.dispose();
    super.dispose();
  }

  bool get _shouldRunWakeEngine =>
      widget.interactive &&
      widget.enableAnimation &&
      !widget.isCompact &&
      widget.config.aiWakeEnabled;

  /// 根据当前可见性、交互态及用户配置启停离线唤醒引擎
  Future<void> _syncWakeWordEngine() async {
    if (!_shouldRunWakeEngine) {
      if (_isWakeActive || _wakeBlockedHint) {
        setState(() {
          _isWakeActive = false;
          _wakeBlockedHint = false;
        });
      }
      await WakeWordService.instance.stop();
      return;
    }
    if (_isVoiceListening || _isSpeaking) return;

    final ok = await WakeWordService.instance.start(
      wakeWord: widget.config.sanitizedWakeWord,
      onDetected: _onWakeWordDetected,
    );
    if (mounted) {
      setState(() {
        _isWakeActive = ok;
        _wakeBlockedHint = !ok;
      });
    }
  }

  /// 在指令识别或 TTS 播报结束后按需恢复离线唤醒监听
  Future<void> _resumeWakeIfEligible() async {
    if (!mounted || !_shouldRunWakeEngine || _isVoiceListening || _isSpeaking) {
      return;
    }
    var ok = await WakeWordService.instance.resume();
    if (!ok) {
      ok = await WakeWordService.instance.start(
        wakeWord: widget.config.sanitizedWakeWord,
        onDetected: _onWakeWordDetected,
      );
    }
    if (mounted) {
      setState(() {
        _isWakeActive = ok;
        _wakeBlockedHint = !ok;
      });
    }
  }

  void _onWakeWordDetected() {
    if (!mounted || !_shouldRunWakeEngine || _isVoiceListening || _isSpeaking) {
      return;
    }
    HapticFeedback.mediumImpact();
    _onMicTap(fromWakeWord: true);
  }

  bool _isSleepTime(DateTime now) {
    if (!widget.config.aiPetSleepSchedule) return false;
    return now.hour >= 23 || now.hour < 6;
  }

  AiPetMood get _effectiveMood {
    if (_overrideMood != null) return _overrideMood!;
    if (_baseMood != AiPetMood.idle) return _baseMood;
    if (_isSleepTime(widget.now)) return AiPetMood.sleepy;
    return AiPetMood.idle;
  }

  void _triggerTemporaryMood(AiPetMood mood, Duration duration) {
    _overrideTimer?.cancel();
    setState(() => _overrideMood = mood);
    _overrideTimer = Timer(duration, () {
      if (mounted) setState(() => _overrideMood = null);
    });
  }

  void _showHint(String msg) {
    if (!mounted) return;
    setState(() => _statusHint = msg);
    Future.delayed(const Duration(seconds: 3), () {
      if (mounted && _statusHint == msg) {
        setState(() => _statusHint = null);
      }
    });
  }

  /// 语音播报并同步切换 speaking 说话嘴型（期间暂停唤醒防止回声自唤醒）
  Future<void> _speakZh(String text) async {
    _overrideTimer?.cancel();
    _isSpeaking = true;
    await WakeWordService.instance.pause();
    if (mounted) {
      setState(() => _overrideMood = AiPetMood.speaking);
    }
    try {
      await TtsService.speak(text, lang: 'zh-CN');
    } finally {
      _isSpeaking = false;
      if (mounted && _overrideMood == AiPetMood.speaking) {
        setState(() => _overrideMood = null);
      }
      await _resumeWakeIfEligible();
    }
  }

  /// 点击麦克风或命中离线唤醒词后发起语音指令识别
  Future<void> _onMicTap({bool fromWakeWord = false}) async {
    if (!widget.interactive || _isVoiceListening) return;

    setState(() {
      _isVoiceListening = true;
      _overrideMood = AiPetMood.listening;
      _statusHint = fromWakeWord ? '已唤醒，请说指令…' : '正在聆听…';
    });

    // 先暂停离线唤醒录音器释放麦克风，避免与指令识别抢占音频设备
    await WakeWordService.instance.pause();

    // 语音唤醒触发时先播放短促清脆的提示音，再开启后续指令识别
    if (fromWakeWord) {
      await NativeBridge.playWakeChime();
      await Future.delayed(const Duration(milliseconds: 120));
      if (!mounted) return;
    }

    // 使用本地离线中文 ASR（不依赖系统 SpeechRecognizer，兼容华为/荣耀/小米等全机型）
    final res = await OfflineAsrService.instance.listen(
      onPartialText: (partial) {
        if (mounted && _isVoiceListening) {
          setState(() => _statusHint = partial);
        }
      },
    );
    if (!mounted) return;

    final status = res['status'] as String? ?? 'error';
    setState(() {
      _isVoiceListening = false;
      if (_overrideMood == AiPetMood.listening) {
        _overrideMood = null;
      }
    });

    var deferredWakeResume = false;
    if (status == 'ok') {
      final text = res['text'] as String? ?? '';
      final rawCandidates = res['candidates'];
      final candidates = rawCandidates is List
          ? rawCandidates.map((e) => e.toString()).toList()
          : <String>[text];
      deferredWakeResume = await _handleVoiceCommand(
        text,
        candidates: candidates,
      );
    } else if (status == 'locked' ||
        status == 'locked_cancelled' ||
        status == 'locked_error') {
      _showHint('请先解锁屏幕后再使用语音指令');
    } else if (status == 'permission_denied') {
      _showHint('需要麦克风权限才能语音互动');
    } else if (status == 'unavailable') {
      _showHint('系统未内置语音识别引擎');
    } else if (status != 'cancelled') {
      debugPrint('[AiPetFace] voice listen failed: $res');
      _showHint('没有听清，请再试一次');
    } else {
      setState(() => _statusHint = null);
    }

    if (!deferredWakeResume) {
      await _resumeWakeIfEligible();
    }
  }

  /// 解析并执行语音指令（支持多候选与同音容错）；返回值表示是否由后续异步 TTS 负责恢复唤醒引擎
  Future<bool> _handleVoiceCommand(
    String rawText, {
    List<String> candidates = const [],
  }) async {
    final intent = candidates.isNotEmpty
        ? PetVoiceParser.parseCandidates(candidates, fallback: rawText)
        : PetVoiceParser.parse(rawText);
    switch (intent.type) {
      case PetVoiceModeType.focus:
        _startTimedMode(AiPetMood.focus, intent.duration);
        await _speakZh('好的，开始陪你专注 ${_formatDurationZh(intent.duration)}');
        return true;
      case PetVoiceModeType.countdown:
        _startTimedMode(AiPetMood.countdown, intent.duration);
        await _speakZh('倒计时 ${_formatDurationZh(intent.duration)}，开始');
        return true;
      case PetVoiceModeType.cancel:
        final msg = _cancelTimedModeByVoice(intent.rawText);
        await _speakZh(msg);
        return true;
      case PetVoiceModeType.coin:
        _runRandomDecision(
          title: '抛硬币',
          generator: () => _rng.nextBool() ? '正面' : '反面',
          speechBuilder: (val) => '硬币结果是$val',
        );
        return true;
      case PetVoiceModeType.dice:
        _runRandomDecision(
          title: '掷骰子',
          generator: () => '${_rng.nextInt(6) + 1} 点',
          speechBuilder: (val) => '骰子点数是$val',
        );
        return true;
      case PetVoiceModeType.randomNumber:
        _runRandomDecision(
          title: '随机数 (0-100)',
          generator: () => '${_rng.nextInt(101)}',
          speechBuilder: (val) => '随机数是 $val',
        );
        return true;
      case PetVoiceModeType.moodIdle:
        await _switchMoodByVoice(AiPetMood.idle, '好的，已恢复待机');
        return true;
      case PetVoiceModeType.moodListening:
        await _switchMoodByVoice(AiPetMood.listening, '我在认真听着呢');
        return true;
      case PetVoiceModeType.moodThinking:
        await _switchMoodByVoice(AiPetMood.thinking, '让我想一想');
        return true;
      case PetVoiceModeType.moodSpeaking:
        await _switchMoodByVoice(AiPetMood.speaking, '你好呀，很高兴陪着你');
        return true;
      case PetVoiceModeType.moodDizzy:
        await _switchMoodByVoice(AiPetMood.dizzy, '哎呀，有点晕乎乎的');
        return true;
      case PetVoiceModeType.moodSleepy:
        await _switchMoodByVoice(AiPetMood.sleepy, '好困呀，打个盹');
        return true;
      case PetVoiceModeType.unknown:
        _showHint('识别到：“${intent.rawText}”');
        return false;
    }
  }

  /// 通过语音指令直接切换基础表情，播报完成后保持该表情
  Future<void> _switchMoodByVoice(AiPetMood mood, String speech) async {
    _overrideTimer?.cancel();
    _decisionHideTimer?.cancel();
    _countdownTimer?.cancel();
    setState(() {
      _decisionTitle = null;
      _decisionValue = null;
      _statusHint = null;
      _totalDuration = Duration.zero;
      _remainingDuration = Duration.zero;
      _baseMood = mood;
    });
    await _speakZh(speech);
  }

  /// 语音取消当前倒计时或专注状态
  String _cancelTimedModeByVoice(String rawText) {
    final current = _baseMood;
    if (current != AiPetMood.focus && current != AiPetMood.countdown) {
      return rawText.contains('倒计时')
          ? '当前没有进行中的倒计时'
          : (rawText.contains('专注') ? '当前没有进行中的专注' : '当前没有进行中的计时');
    }

    _countdownTimer?.cancel();
    setState(() {
      _baseMood = AiPetMood.idle;
      _totalDuration = Duration.zero;
      _remainingDuration = Duration.zero;
      _statusHint = null;
    });

    if (current == AiPetMood.focus) return '好的，已取消专注';
    return '好的，已取消倒计时';
  }

  void _startTimedMode(AiPetMood mood, Duration duration) {
    _countdownTimer?.cancel();
    _decisionHideTimer?.cancel();
    setState(() {
      _decisionTitle = null;
      _decisionValue = null;
      _baseMood = mood;
      _totalDuration = duration;
      _remainingDuration = duration;
      _statusHint = null;
    });

    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      if (_remainingDuration.inSeconds <= 1) {
        timer.cancel();
        final finishedMood = _baseMood;
        setState(() {
          _remainingDuration = Duration.zero;
          _baseMood = AiPetMood.idle;
        });
        final msg = finishedMood == AiPetMood.focus
            ? '专注时间到了，起来休息一下吧'
            : '倒计时时间到';
        _speakZh(msg);
      } else {
        setState(() {
          _remainingDuration -= const Duration(seconds: 1);
        });
      }
    });
  }

  void _runRandomDecision({
    required String title,
    required String Function() generator,
    required String Function(String) speechBuilder,
  }) {
    _countdownTimer?.cancel();
    _decisionHideTimer?.cancel();
    _overrideTimer?.cancel();

    // 先进入 1.5 秒思考态，再展示结果卡片并语音播报
    setState(() {
      _baseMood = AiPetMood.idle;
      _decisionTitle = null;
      _decisionValue = null;
      _overrideMood = AiPetMood.thinking;
      _statusHint = null;
    });

    _overrideTimer = Timer(const Duration(milliseconds: 1500), () {
      if (!mounted) return;
      final value = generator();
      setState(() {
        _overrideMood = null;
        _decisionTitle = title;
        _decisionValue = value;
      });
      _speakZh(speechBuilder(value));

      _decisionHideTimer = Timer(const Duration(seconds: 6), () {
        if (mounted) {
          setState(() {
            _decisionTitle = null;
            _decisionValue = null;
          });
        }
      });
    });
  }

  String _formatDurationZh(Duration d) {
    if (d.inHours > 0) return '${d.inHours}小时';
    if (d.inMinutes > 0) return '${d.inMinutes}分钟';
    return '${d.inSeconds}秒';
  }

  String _formatClock(Duration d) {
    final totalSec = d.inSeconds.clamp(0, 99 * 3600);
    final h = totalSec ~/ 3600;
    final m = (totalSec % 3600) ~/ 60;
    final s = totalSec % 60;
    String p(int v) => v.toString().padLeft(2, '0');
    return h > 0 ? '${p(h)}:${p(m)}:${p(s)}' : '${p(m)}:${p(s)}';
  }

  void _handleTapDown(TapDownDetails _) {
    if (!widget.interactive) return;
    if (_baseMood == AiPetMood.focus || _baseMood == AiPetMood.countdown) {
      return;
    }
    setState(() {
      _isHeartWink = true;
      _heartWinkProgress = 0.0;
    });
  }

  void _stepAnimation() {
    final now = DateTime.now();
    final dt =
        (now.difference(_lastTick).inMicroseconds / 1000000.0).clamp(0.008, 0.05);
    _lastTick = now;
    _elapsed += dt;

    final mood = _effectiveMood;

    // 1. 自然眨眼调度
    if (mood == AiPetMood.idle ||
        mood == AiPetMood.listening ||
        mood == AiPetMood.focus ||
        mood == AiPetMood.countdown) {
      if (_elapsed >= _nextBlinkAt) {
        final blinkT = (_elapsed - _nextBlinkAt) / 0.24;
        if (blinkT <= 1.0) {
          _blinkProgress = math.sin(blinkT * math.pi).clamp(0.0, 1.0);
        } else {
          _blinkProgress = 0.0;
          _nextBlinkAt = _elapsed + 3.0 + _rng.nextDouble() * 2.8;
        }
      }
    } else {
      _blinkProgress = 0.0;
    }

    // 2. 眼神注视目标
    if (mood == AiPetMood.countdown) {
      // 侧目一直盯着右侧倒计时数字
      _lookTargetX = 0.90;
      _lookTargetY = 0.05;
    } else if (mood == AiPetMood.thinking) {
      _lookTargetX = 0.55;
      _lookTargetY = -0.45;
    } else if (mood == AiPetMood.idle) {
      if (_elapsed >= _nextLookAt) {
        _lookTargetX = (_rng.nextDouble() - 0.5) * 1.1;
        _lookTargetY = (_rng.nextDouble() - 0.5) * 0.5;
        _nextLookAt = _elapsed + 2.4 + _rng.nextDouble() * 2.6;
      }
    } else {
      _lookTargetX = 0.0;
      _lookTargetY = 0.0;
    }
    _lookX += (_lookTargetX - _lookX) * (dt * 4.5).clamp(0.0, 1.0);
    _lookY += (_lookTargetY - _lookY) * (dt * 4.5).clamp(0.0, 1.0);

    // 3. 深夜困倦态打哈欠
    if (mood == AiPetMood.sleepy) {
      if (_elapsed >= _nextYawnAt) {
        final yawnT = (_elapsed - _nextYawnAt) / 1.8;
        if (yawnT <= 1.0) {
          _yawnProgress = math.sin(yawnT * math.pi).clamp(0.0, 1.0);
        } else {
          _yawnProgress = 0.0;
          _nextYawnAt = _elapsed + 7.5 + _rng.nextDouble() * 5.0;
        }
      }
    } else {
      _yawnProgress = 0.0;
    }

    // 4. 点击 >_< 眨眼小心心渐隐进度
    if (_isHeartWink) {
      _heartWinkProgress += dt / 1.35;
      if (_heartWinkProgress >= 1.0) {
        _isHeartWink = false;
        _heartWinkProgress = 0.0;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final mood = _effectiveMood;
    final customText = widget.config.sanitizedCustomText;
    final c = widget.effectiveColor;
    final isCountdownLayout = mood == AiPetMood.countdown && !widget.isCompact;

    return LayoutBuilder(
      builder: (context, constraints) {
        final h = constraints.maxHeight;
        final isSmall = widget.isCompact || h < 230;
        final progress = _totalDuration.inSeconds > 0
            ? (1.0 -
                    (_remainingDuration.inSeconds / _totalDuration.inSeconds))
                .clamp(0.0, 1.0)
            : 0.0;

        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: _handleTapDown,
          child: Stack(
            fit: StackFit.expand,
            children: [
              // 1. 极简表情画布（侧目倒计时模式下表情略微左移，给右侧数字留出平衡空间）
              AnimatedBuilder(
                animation: _controller,
                builder: (context, _) {
                  if (widget.enableAnimation && !widget.isCompact) {
                    _stepAnimation();
                  }
                  return CustomPaint(
                    painter: _AiPetPainter(
                      color: c,
                      mood: mood,
                      elapsed: _elapsed,
                      blinkProgress: _blinkProgress,
                      lookOffset: Offset(_lookX, _lookY),
                      yawnProgress: _yawnProgress,
                      isHeartWink: _isHeartWink,
                      heartWinkProgress: _heartWinkProgress,
                      scale: widget.config.scale,
                      isCompact: widget.isCompact,
                      isSmall: isSmall,
                      centerXRatio: isCountdownLayout ? 0.34 : 0.50,
                    ),
                  );
                },
              ),

              // 2. 侧目倒计时模式：右侧显示倒计时大数字
              if (isCountdownLayout)
                Positioned(
                  right: constraints.maxWidth * 0.12,
                  top: 0,
                  bottom: 0,
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          '倒计时',
                          style: TextStyle(
                            color: c.withValues(alpha: 0.65),
                            fontSize: 13,
                            fontWeight: FontWeight.w500,
                            letterSpacing: 1.5,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _formatClock(_remainingDuration),
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: isSmall ? 34 : 56,
                            fontWeight: FontWeight.w700,
                            letterSpacing: -1.5,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

              // 3. 随机决策结果极简卡片（抛硬币 / 筛子 / 随机数）
              if (_decisionValue != null && widget.interactive)
                Center(
                  child: GestureDetector(
                    onTap: () => setState(() {
                      _decisionTitle = null;
                      _decisionValue = null;
                    }),
                    child: Container(
                      margin: const EdgeInsets.only(top: 110),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 22,
                        vertical: 12,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFF1C1C1E).withValues(alpha: 0.92),
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(
                          color: c.withValues(alpha: 0.35),
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: c.withValues(alpha: 0.18),
                            blurRadius: 20,
                          ),
                        ],
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            _decisionTitle ?? '',
                            style: TextStyle(
                              color: c.withValues(alpha: 0.78),
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            _decisionValue!,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 28,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

              // 4. 状态提示胶囊（如锁屏解锁引导、识别提示）
              if (_statusHint != null && widget.interactive)
                Positioned(
                  top: 38,
                  left: 0,
                  right: 0,
                  child: Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.10),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        _statusHint!,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 12,
                        ),
                      ),
                    ),
                  ),
                ),

              // 5. 专注模式底部极细进度条与剩余时间
              if (_baseMood == AiPetMood.focus && !widget.isCompact)
                Positioned(
                  bottom: 0,
                  left: 0,
                  right: 0,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(bottom: 14),
                        child: Text(
                          '专注中 · ${_formatClock(_remainingDuration)}',
                          style: TextStyle(
                            color: c.withValues(alpha: 0.78),
                            fontSize: 12.5,
                            fontWeight: FontWeight.w500,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                      ),
                      LinearProgressIndicator(
                        value: progress,
                        minHeight: 3.0,
                        backgroundColor: Colors.white.withValues(alpha: 0.08),
                        valueColor: AlwaysStoppedAnimation<Color>(c),
                      ),
                    ],
                  ),
                ),

              // 6.5 锁屏或无麦克风权限导致唤醒未激活时的温和提示
              if (widget.interactive &&
                  !widget.isCompact &&
                  _wakeBlockedHint &&
                  _baseMood != AiPetMood.focus &&
                  _statusHint == null)
                Positioned(
                  bottom: 30,
                  left: 24,
                  right: 24,
                  child: Center(
                    child: Text(
                      '锁屏保护或未授录音权限 · 解锁并授权后可用语音唤醒',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.32),
                        fontSize: 11.5,
                        fontWeight: FontWeight.w400,
                      ),
                    ),
                  ),
                ),

              // 6. 非交互模式下的极简文字标签
              if (!widget.isCompact &&
                  !widget.interactive &&
                  customText.isNotEmpty)
                Positioned(
                  bottom: isSmall ? 8 : 22,
                  left: 0,
                  right: 0,
                  child: Center(
                    child: Text(
                      mood == AiPetMood.sleepy ? '夜深了，早点休息' : customText,
                      style: TextStyle(
                        color: c.withValues(alpha: 0.55),
                        fontSize: isSmall ? 10.5 : 13,
                        letterSpacing: 1.5,
                      ),
                    ),
                  ),
                ),

            ],
          ),
        );
      },
    );
  }
}

class _AiPetPainter extends CustomPainter {
  final Color color;
  final AiPetMood mood;
  final double elapsed;
  final double blinkProgress;
  final Offset lookOffset;
  final double yawnProgress;
  final bool isHeartWink;
  final double heartWinkProgress;
  final double scale;
  final bool isCompact;
  final bool isSmall;
  final double centerXRatio;

  _AiPetPainter({
    required this.color,
    required this.mood,
    required this.elapsed,
    required this.blinkProgress,
    required this.lookOffset,
    required this.yawnProgress,
    required this.isHeartWink,
    required this.heartWinkProgress,
    required this.scale,
    required this.isCompact,
    required this.isSmall,
    required this.centerXRatio,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center =
        Offset(size.width * centerXRatio, size.height * (isSmall ? 0.46 : 0.44));
    final unit = (isCompact
            ? size.height * 0.30
            : (isSmall
                ? size.height * 0.28
                : math.min(size.height * 0.26, 76.0))) *
        scale;

    // 1. 柔和背景情绪微光
    final glowColor = isHeartWink ? const Color(0xFFFF8A80) : color;
    final pulse = mood == AiPetMood.thinking || mood == AiPetMood.listening
        ? 0.15 + math.sin(elapsed * 3.5) * 0.05
        : 0.11;
    canvas.drawCircle(
      center,
      unit * 2.5,
      Paint()
        ..shader = RadialGradient(
          colors: [glowColor.withValues(alpha: pulse), Colors.transparent],
        ).createShader(Rect.fromCircle(center: center, radius: unit * 2.5)),
    );

    final lookFactor = mood == AiPetMood.thinking ? unit * 0.22 : unit * 0.14;
    // 点击 >_< 时双眼适当收拢，表情更紧凑可爱
    final eyeSpacing = isHeartWink ? unit * 0.62 : unit * 0.78;
    final leftEyePos =
        center + Offset(-eyeSpacing, -unit * 0.22) + lookOffset * lookFactor;
    final rightEyePos =
        center + Offset(eyeSpacing, -unit * 0.22) + lookOffset * lookFactor;
    final mouthPos =
        center + Offset(0, unit * 0.42) + lookOffset * (unit * 0.05);

    // 2. 专注模式：绘制极简圆润头戴式耳机
    if (mood == AiPetMood.focus) {
      _drawHeadphones(canvas, center, unit);
    }

    // 3. 倾听模式：左右耳朵位置绘制三根小巧声波竖线动画
    if (mood == AiPetMood.listening) {
      _drawListeningEars(canvas, center, unit);
    }

    // 4. 思考模式：表情上方脑袋位置绘制思考三点动画
    if (mood == AiPetMood.thinking) {
      _drawThinkingHeadAnim(canvas, center, unit);
    }

    // 5. 左右眼与嘴巴（点击触发 >_< 与右眼右上角渐隐小心心）
    _drawEye(canvas, leftEyePos, unit, isLeft: true);
    _drawEye(canvas, rightEyePos, unit, isLeft: false);
    _drawMouth(canvas, mouthPos, unit);

    if (isHeartWink) {
      final fade = heartWinkProgress < 0.15
          ? (heartWinkProgress / 0.15).clamp(0.0, 1.0)
          : (1.0 - (heartWinkProgress - 0.15) / 0.85).clamp(0.0, 1.0);
      final popScale = heartWinkProgress < 0.18
          ? 0.65 + (heartWinkProgress / 0.18) * 0.42
          : 1.07 - ((heartWinkProgress - 0.18) * 0.12);
      final heartPos = rightEyePos +
          Offset(unit * 0.44, -unit * 0.44 - unit * 0.14 * heartWinkProgress);
      final heartColor = color == ScreensaverDefaults.nightRedColor
          ? color.withValues(alpha: fade)
          : const Color(0xFFFF5C8A).withValues(alpha: fade);
      _drawHeartEye(canvas, heartPos, unit * 0.34 * popScale, heartColor);
    }

    // 6. 深夜 z 气泡
    if (mood == AiPetMood.sleepy && !isCompact) {
      _drawSleepyZ(
          canvas, rightEyePos + Offset(unit * 0.7, -unit * 0.55), unit);
    }
  }

  /// 专注模式头戴耳机
  void _drawHeadphones(Canvas canvas, Offset center, double unit) {
    final bandPaint = Paint()
      ..color = color.withValues(alpha: 0.72)
      ..style = PaintingStyle.stroke
      ..strokeWidth = (unit * 0.10).clamp(2.2, 5.5)
      ..strokeCap = StrokeCap.round;

    final bandRect = Rect.fromCenter(
      center: center - Offset(0, unit * 0.10),
      width: unit * 2.95,
      height: unit * 2.35,
    );
    canvas.drawArc(bandRect, math.pi * 1.06, math.pi * 0.88, false, bandPaint);

    final cupPaint = Paint()..color = color.withValues(alpha: 0.85);
    final cupW = unit * 0.28;
    final cupH = unit * 0.74;
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: center + Offset(-unit * 1.52, -unit * 0.08),
          width: cupW,
          height: cupH,
        ),
        Radius.circular(cupW * 0.5),
      ),
      cupPaint,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: center + Offset(unit * 1.52, -unit * 0.08),
          width: cupW,
          height: cupH,
        ),
        Radius.circular(cupW * 0.5),
      ),
      cupPaint,
    );
  }

  /// 倾听模式：左右耳朵位置仅保留三根小巧律动竖线
  void _drawListeningEars(Canvas canvas, Offset center, double unit) {
    final strokeW = (unit * 0.08).clamp(2.2, 4.5);
    final earY = center.dy - unit * 0.16;

    for (final side in [-1.0, 1.0]) {
      for (int i = 0; i < 3; i++) {
        final wave = math.sin(elapsed * 8.2 - i * 0.95).abs();
        final barH = unit * (0.14 + wave * 0.24 - i * 0.025);
        final bx = center.dx + side * (unit * (1.28 + i * 0.16));
        canvas.drawLine(
          Offset(bx, earY - barH * 0.5),
          Offset(bx, earY + barH * 0.5),
          Paint()
            ..color = color.withValues(alpha: (0.90 - i * 0.22))
            ..style = PaintingStyle.stroke
            ..strokeWidth = strokeW
            ..strokeCap = StrokeCap.round,
        );
      }
    }
  }

  /// 思考模式：表情脑袋正上方展示纯三点加载动画（无浮层卡片）
  void _drawThinkingHeadAnim(Canvas canvas, Offset center, double unit) {
    final baseY = center.dy - unit * 1.12;
    for (int i = 0; i < 3; i++) {
      final phase = (elapsed * 4.8) - i * 0.85;
      final wave = math.sin(phase).clamp(0.0, 1.0);
      final lift = wave * unit * 0.16;
      final radius = (unit * (0.095 + wave * 0.03)).clamp(2.8, 7.2);
      final alpha = 0.35 + wave * 0.65;
      final dx = (i - 1) * unit * 0.38;
      canvas.drawCircle(
        Offset(center.dx + dx, baseY - lift),
        radius,
        Paint()..color = color.withValues(alpha: alpha),
      );
    }
  }

  void _drawEye(Canvas canvas, Offset pos, double unit, {required bool isLeft}) {
    final eyePaint = Paint()
      ..color = color
      ..style = PaintingStyle.fill;
    final strokePaint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = (unit * 0.125).clamp(2.2, 7.0)
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    // 点击触发 >_< 紧闭挤眼效果
    if (isHeartWink) {
      _drawSqueezeEye(canvas, pos, unit, strokePaint, isLeft: isLeft);
      return;
    }

    switch (mood) {
      case AiPetMood.sleepy:
        final arcRect = Rect.fromCenter(
          center: pos,
          width: unit * 0.70,
          height: unit * 0.36,
        );
        canvas.drawArc(
            arcRect, math.pi * 0.12, math.pi * 0.76, false, strokePaint);
        break;

      case AiPetMood.dizzy:
        final spiralPath = Path();
        final dir = isLeft ? 1.0 : -1.0;
        final rotOffset = elapsed * 6.0 * dir;
        for (double t = 0; t <= 3.2 * math.pi; t += 0.18) {
          final r = (t / (3.2 * math.pi)) * unit * 0.38;
          final px = pos.dx + r * math.cos(t * dir + rotOffset);
          final py = pos.dy + r * math.sin(t * dir + rotOffset);
          if (t == 0) {
            spiralPath.moveTo(px, py);
          } else {
            spiralPath.lineTo(px, py);
          }
        }
        canvas.drawPath(
          spiralPath,
          strokePaint..strokeWidth = (unit * 0.095).clamp(1.8, 5.2),
        );
        break;

      case AiPetMood.idle:
      case AiPetMood.listening:
      case AiPetMood.thinking:
      case AiPetMood.speaking:
      case AiPetMood.focus:
      case AiPetMood.countdown:
        final openFactor = (1.0 - blinkProgress).clamp(0.08, 1.0);
        // 思考态：左眼微微半眯思索，右眼保持睁开向右上斜视
        final thinkingSquint =
            (mood == AiPetMood.thinking && isLeft) ? 0.52 : 1.0;
        final focusScaleW = mood == AiPetMood.listening ? 1.12 : 1.0;
        final focusScaleH = mood == AiPetMood.listening ? 1.06 : 1.0;
        final w = unit * 0.52 * focusScaleW;
        final h = unit * 0.72 * focusScaleH * openFactor * thinkingSquint;
        final rrect = RRect.fromRectAndRadius(
          Rect.fromCenter(center: pos, width: w, height: h),
          Radius.circular((math.min(w, h) * 0.5)),
        );
        canvas.drawRRect(rrect, eyePaint);

        if (openFactor > 0.45 && thinkingSquint > 0.7) {
          canvas.drawCircle(
            pos + Offset(-w * 0.18, -h * 0.22),
            (w * 0.15).clamp(1.6, 4.8),
            Paint()..color = Colors.white.withValues(alpha: 0.80),
          );
        }
        break;
    }
  }

  /// 点击触发 >_< 挤眼折线（左眼 >，右眼 <）
  void _drawSqueezeEye(
      Canvas canvas, Offset pos, double unit, Paint strokePaint,
      {required bool isLeft}) {
    final dir = isLeft ? 1.0 : -1.0;
    final path = Path()
      ..moveTo(pos.dx - dir * unit * 0.22, pos.dy - unit * 0.20)
      ..lineTo(pos.dx + dir * unit * 0.18, pos.dy)
      ..lineTo(pos.dx - dir * unit * 0.22, pos.dy + unit * 0.20);
    canvas.drawPath(path, strokePaint);
  }

  /// 右眼心形（^_* 眨眼送心）
  void _drawHeartEye(
      Canvas canvas, Offset pos, double size, Color heartColor) {
    canvas.save();
    canvas.translate(pos.dx, pos.dy + size * 0.06);
    final paint = Paint()
      ..color = heartColor
      ..style = PaintingStyle.fill;
    final path = Path()
      ..moveTo(0, size * 0.38)
      ..cubicTo(-size * 0.72, -size * 0.18, -size * 0.38, -size * 0.72, 0,
          -size * 0.26)
      ..cubicTo(
          size * 0.38, -size * 0.72, size * 0.72, -size * 0.18, 0, size * 0.38)
      ..close();
    canvas.drawPath(path, paint);
    canvas.restore();
  }

  void _drawMouth(Canvas canvas, Offset pos, double unit) {
    final strokePaint = Paint()
      ..color = color.withValues(alpha: 0.92)
      ..style = PaintingStyle.stroke
      ..strokeWidth = (unit * 0.095).clamp(1.8, 5.2)
      ..strokeCap = StrokeCap.round;

    // 点击 >_< 时嘴巴同样采用横线
    if (isHeartWink) {
      canvas.drawLine(
        Offset(pos.dx - unit * 0.18, pos.dy),
        Offset(pos.dx + unit * 0.18, pos.dy),
        strokePaint,
      );
      return;
    }

    switch (mood) {
      case AiPetMood.idle:
        final rect = Rect.fromCenter(
          center: pos - Offset(0, unit * 0.04),
          width: unit * 0.44,
          height: unit * 0.28,
        );
        canvas.drawArc(rect, math.pi * 0.16, math.pi * 0.68, false, strokePaint);
        break;

      case AiPetMood.listening:
      case AiPetMood.thinking:
      case AiPetMood.focus:
      case AiPetMood.countdown:
        // 倾听、思考、专注、倒计时态：干净平直的横线嘴巴
        canvas.drawLine(
          Offset(pos.dx - unit * 0.20, pos.dy),
          Offset(pos.dx + unit * 0.20, pos.dy),
          strokePaint,
        );
        break;

      case AiPetMood.speaking:
        // 轻柔小巧的说话嘴型，避免张嘴过高显得像在吵架
        final open = 0.22 + (math.sin(elapsed * 11.0).abs() * 0.78);
        final rrect = RRect.fromRectAndRadius(
          Rect.fromCenter(
            center: pos,
            width: unit * 0.24,
            height: unit * 0.14 * open,
          ),
          Radius.circular(unit * 0.07),
        );
        canvas.drawRRect(rrect, Paint()..color = color);
        break;

      case AiPetMood.dizzy:
        final p = Path()
          ..moveTo(pos.dx - unit * 0.22, pos.dy)
          ..cubicTo(
            pos.dx - unit * 0.08,
            pos.dy - unit * 0.12,
            pos.dx + unit * 0.08,
            pos.dy + unit * 0.12,
            pos.dx + unit * 0.22,
            pos.dy,
          );
        canvas.drawPath(p, strokePaint);
        break;

      case AiPetMood.sleepy:
        final r = unit * (0.08 + yawnProgress * 0.14);
        canvas.drawOval(
          Rect.fromCenter(center: pos, width: r * 1.35, height: r * 1.7),
          strokePaint,
        );
        break;
    }
  }

  void _drawSleepyZ(Canvas canvas, Offset origin, double unit) {
    final floatY = (elapsed * 14.0) % (unit * 0.8);
    final alpha = (1.0 - floatY / (unit * 0.8)).clamp(0.0, 0.75);
    final tp = TextPainter(
      text: TextSpan(
        text: 'z',
        style: TextStyle(
          color: color.withValues(alpha: alpha),
          fontSize: unit * 0.34,
          fontWeight: FontWeight.w600,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, origin + Offset(floatY * 0.3, -floatY));
  }

  @override
  bool shouldRepaint(covariant _AiPetPainter oldDelegate) => true;
}
