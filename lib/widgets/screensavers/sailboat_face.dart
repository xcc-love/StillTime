import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../models/screensaver_config.dart';

/// 屏保五：液体漂浮小帆船（支持重力倾斜晃动、昼/暮/夜三种背景光晕与极简白色几何帆船）
class SailboatFace extends StatefulWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final bool forceNightRed;
  final bool isCompact;
  final bool enableAnimation;
  final double tiltX;
  final double shakeImpulse;

  const SailboatFace({
    super.key,
    required this.config,
    required this.now,
    this.forceNightRed = false,
    this.isCompact = false,
    this.enableAnimation = false,
    this.tiltX = 0.0,
    this.shakeImpulse = 0.0,
  });

  @override
  State<SailboatFace> createState() => _SailboatFaceState();
}

class _SailboatFaceState extends State<SailboatFace>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  double _phase = 0.0;
  double _smoothedTilt = 0.0;
  double _sloshAngle = 0.0;
  double _sloshVelocity = 0.0;
  double _waveBoost = 0.0;
  double _boatXRatio = 0.5;
  DateTime _lastTick = DateTime.now();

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
  }

  @override
  void didUpdateWidget(covariant SailboatFace oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.enableAnimation != widget.enableAnimation) {
      if (widget.enableAnimation && !widget.isCompact) {
        _lastTick = DateTime.now();
        _controller.repeat();
      } else {
        _controller.stop();
      }
    }
    if (widget.enableAnimation &&
        widget.config.sailboatMotionEnabled &&
        widget.shakeImpulse > 0.08) {
      final dir = widget.tiltX >= 0 ? 1.0 : -1.0;
      _sloshVelocity += widget.shakeImpulse * 1.4 * dir;
      _waveBoost = (_waveBoost + widget.shakeImpulse * 0.85).clamp(0.0, 1.4);
    }
  }

  void _stepPhysics() {
    final now = DateTime.now();
    final dt =
        (now.difference(_lastTick).inMicroseconds / 1000000.0).clamp(0.008, 0.05);
    _lastTick = now;

    // 推进基础海浪相位
    _phase += dt * (1.8 + _waveBoost * 2.2);

    final targetTilt =
        widget.config.sailboatMotionEnabled ? widget.tiltX.clamp(-0.9, 0.9) : 0.0;
    _smoothedTilt += (targetTilt - _smoothedTilt) * (dt * 6.0).clamp(0.0, 1.0);

    // 弹簧阻尼晃动模拟
    final springForce = (-_sloshAngle * 14.0) - (_sloshVelocity * 2.4);
    _sloshVelocity += springForce * dt;
    _sloshAngle = (_sloshAngle + _sloshVelocity * dt).clamp(-0.35, 0.35);

    // 波浪能量自然衰减
    _waveBoost = math.max(0.0, _waveBoost - dt * 0.9);

    // 小船随液面倾斜轻微滑动，但始终保持在视野安全区域内
    final targetBoatX = (0.5 + _smoothedTilt * 0.22).clamp(0.28, 0.72);
    _boatXRatio += (targetBoatX - _boatXRatio) * (dt * 1.6).clamp(0.0, 1.0);
  }

  /// 点击水面激起波浪（仅开启动画时响应）
  void _triggerTapRipple() {
    if (!widget.enableAnimation || widget.isCompact) return;
    _sloshVelocity += (_boatXRatio > 0.5 ? -0.45 : 0.45);
    _waveBoost = (_waveBoost + 0.75).clamp(0.0, 1.4);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  String _pad2(int v) => v.toString().padLeft(2, '0');

  FontWeight _timeWeight() {
    switch (widget.config.fontVariant) {
      case FontStyleVariant.classic:
        return FontWeight.w200;
      case FontStyleVariant.heavy:
        return FontWeight.w800;
      case FontStyleVariant.rounded:
        return FontWeight.w600;
    }
  }

  _AtmospherePalette _palette() {
    if (widget.forceNightRed || widget.config.nightRedMode) {
      return const _AtmospherePalette(
        skyTop: Color(0xFF0A0202),
        skyBottom: Color(0xFF1A0606),
        glowColor: Color(0xFFFF3B30),
        glowOpacity: 0.22,
        waterTop: Color(0xFF6B1410),
        waterBottom: Color(0xFF280504),
        backWave: Color(0x669E1F19),
        crestHighlight: Color(0xAAFF6B63),
        boatColor: Color(0xFFFFB4AE),
        textColor: Color(0xFFFF453A),
        showStars: false,
      );
    }

    final resolvedAtmosphere = widget.config.sailboatAtmosphere.resolve(widget.now);
    switch (resolvedAtmosphere) {
      case SailboatAtmosphere.auto:
      case SailboatAtmosphere.day:
        return const _AtmospherePalette(
          skyTop: Color(0xFF081421),
          skyBottom: Color(0xFF0F2740),
          glowColor: Color(0xFF7DD3FC),
          glowOpacity: 0.30,
          waterTop: Color(0xFF38BDF8),
          waterBottom: Color(0xFF0369A1),
          backWave: Color(0x700EA5E9),
          crestHighlight: Color(0xCCBAE6FD),
          boatColor: Color(0xFFFFFFFF),
          textColor: Color(0xFFF0F9FF),
          showStars: false,
        );
      case SailboatAtmosphere.dusk:
        return const _AtmospherePalette(
          skyTop: Color(0xFF110D1C),
          skyBottom: Color(0xFF2A192E),
          glowColor: Color(0xFFFB923C),
          glowOpacity: 0.34,
          waterTop: Color(0xFF3B82F6),
          waterBottom: Color(0xFF1E1B4B),
          backWave: Color(0x756366F1),
          crestHighlight: Color(0xBBFDBA74),
          boatColor: Color(0xFFFAF8F5),
          textColor: Color(0xFFFFEDD5),
          showStars: false,
        );
      case SailboatAtmosphere.night:
        return const _AtmospherePalette(
          skyTop: Color(0xFF03060C),
          skyBottom: Color(0xFF091322),
          glowColor: Color(0xFF60A5FA),
          glowOpacity: 0.16,
          waterTop: Color(0xFF1D4ED8),
          waterBottom: Color(0xFF0A192F),
          backWave: Color(0x661E3A8A),
          crestHighlight: Color(0x9993C5FD),
          boatColor: Color(0xFFE2E8F0),
          textColor: Color(0xFFE2E8F0),
          showStars: true,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final pal = _palette();
    final hhmm = '${_pad2(widget.now.hour)}:${_pad2(widget.now.minute)}';
    final timeText = (!widget.isCompact && widget.config.showSeconds)
        ? '$hhmm:${_pad2(widget.now.second)}'
        : hhmm;
    final customText = widget.config.sanitizedCustomText;

    return LayoutBuilder(
      builder: (context, constraints) {
        final h = constraints.maxHeight;
        final isSmall = widget.isCompact || h < 230;

        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: _triggerTapRipple,
          child: Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [pal.skyTop, pal.skyBottom],
              ),
            ),
            child: Stack(
              fit: StackFit.expand,
              children: [
                // 氛围光晕 + 液体海洋 + 白色小帆船（仅重绘 CustomPaint，不重建外层 Widget 树）
                AnimatedBuilder(
                  animation: _controller,
                  builder: (context, _) {
                    if (widget.enableAnimation && !widget.isCompact) {
                      _stepPhysics();
                    }
                    return CustomPaint(
                      painter: _SailboatOceanPainter(
                        palette: pal,
                        phase: widget.isCompact ? 0.6 : _phase,
                        tiltAngle: (_smoothedTilt * 0.28) + _sloshAngle,
                        waveBoost: _waveBoost,
                        boatXRatio: widget.isCompact ? 0.5 : _boatXRatio,
                        scale: widget.config.scale,
                        isCompact: widget.isCompact,
                      ),
                    );
                  },
                ),

                // 上半部悬浮极简时钟与短句（避开顶部日期与电量状态栏区域）
                Positioned(
                  top: widget.isCompact ? 10 : (isSmall ? 34 : 46),
                  left: 0,
                  right: 0,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        timeText,
                        style: TextStyle(
                          color: pal.textColor,
                          fontSize: widget.isCompact ? 22 : (isSmall ? 30 : 52),
                          fontWeight: _timeWeight(),
                          letterSpacing: -1.5,
                          height: 1.0,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                      if (!widget.isCompact && customText.isNotEmpty) ...[
                        const SizedBox(height: 6),
                        Text(
                          customText,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: pal.textColor.withValues(alpha: 0.68),
                            fontSize: isSmall ? 11 : 13.5,
                            fontWeight: FontWeight.w500,
                            letterSpacing: 2.0,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _AtmospherePalette {
  final Color skyTop;
  final Color skyBottom;
  final Color glowColor;
  final double glowOpacity;
  final Color waterTop;
  final Color waterBottom;
  final Color backWave;
  final Color crestHighlight;
  final Color boatColor;
  final Color textColor;
  final bool showStars;

  const _AtmospherePalette({
    required this.skyTop,
    required this.skyBottom,
    required this.glowColor,
    required this.glowOpacity,
    required this.waterTop,
    required this.waterBottom,
    required this.backWave,
    required this.crestHighlight,
    required this.boatColor,
    required this.textColor,
    required this.showStars,
  });
}

class _SailboatOceanPainter extends CustomPainter {
  final _AtmospherePalette palette;
  final double phase;
  final double tiltAngle;
  final double waveBoost;
  final double boatXRatio;
  final double scale;
  final bool isCompact;

  _SailboatOceanPainter({
    required this.palette,
    required this.phase,
    required this.tiltAngle,
    required this.waveBoost,
    required this.boatXRatio,
    required this.scale,
    required this.isCompact,
  });

  /// 计算某横向坐标 x 处的波浪基准高度 y
  double _waveY(double x, Size size, double baseLineY, double amp, double freq,
      double phaseOffset) {
    final centerOffset = x - size.width * 0.5;
    final tiltY = centerOffset * math.tan(tiltAngle.clamp(-0.42, 0.42));
    final wave = math.sin(x * freq + phase + phaseOffset) * amp +
        math.cos(x * freq * 0.55 - phase * 0.7 + phaseOffset) * (amp * 0.42);
    return baseLineY + tiltY + wave;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final baseLineY = size.height * 0.60;
    final amp = (isCompact ? 3.0 : 6.5) * (1.0 + waveBoost * 1.5);
    final freq = isCompact ? 0.045 : 0.016;

    // 1. 绘制背景光晕
    final glowCenter = Offset(size.width * 0.5, baseLineY - size.height * 0.14);
    final glowRadius = size.width * 0.58;
    final glowPaint = Paint()
      ..shader = RadialGradient(
        colors: [
          palette.glowColor.withValues(alpha: palette.glowOpacity),
          Colors.transparent,
        ],
      ).createShader(Rect.fromCircle(center: glowCenter, radius: glowRadius));
    canvas.drawCircle(glowCenter, glowRadius, glowPaint);

    // 夜晚模式绘制极克制的微弱星点
    if (palette.showStars && !isCompact) {
      final starPaint = Paint()..color = Colors.white.withValues(alpha: 0.45);
      const stars = [
        Offset(0.14, 0.18),
        Offset(0.28, 0.11),
        Offset(0.74, 0.14),
        Offset(0.86, 0.24),
        Offset(0.64, 0.31),
        Offset(0.21, 0.34),
      ];
      for (final s in stars) {
        canvas.drawCircle(
          Offset(size.width * s.dx, size.height * s.dy),
          1.2,
          starPaint,
        );
      }
    }

    // 2. 绘制后层远景半透明波浪
    final backPath = Path()..moveTo(0, size.height);
    for (double x = 0; x <= size.width; x += 6) {
      final y = _waveY(x, size, baseLineY - 3, amp * 0.85, freq * 0.9, 1.4);
      backPath.lineTo(x, y);
    }
    backPath.lineTo(size.width, size.height);
    backPath.close();
    canvas.drawPath(backPath, Paint()..color = palette.backWave);

    // 3. 计算小船所在液面位置与斜率，保证小船始终浮在水面上
    final boatX = size.width * boatXRatio;
    final yLeft = _waveY(boatX - 8, size, baseLineY, amp, freq, 0.0);
    final yRight = _waveY(boatX + 8, size, baseLineY, amp, freq, 0.0);
    final boatY = (yLeft + yRight) * 0.5;
    final boatSlopeAngle = math.atan2(yRight - yLeft, 16.0);

    // 4. 绘制前层主海洋之前先画小帆船上半身（让船底自然微浸入前浪之中）
    _drawMinimalSailboat(canvas, size, Offset(boatX, boatY), boatSlopeAngle);

    // 5. 绘制前层主液体海洋（覆盖船底吃水线，呈现半浸浮力感）
    final frontPath = Path()..moveTo(0, size.height);
    final crestPath = Path();
    for (double x = 0; x <= size.width; x += 6) {
      final y = _waveY(x, size, baseLineY, amp, freq, 0.0);
      frontPath.lineTo(x, y);
      if (x == 0) {
        crestPath.moveTo(x, y);
      } else {
        crestPath.lineTo(x, y);
      }
    }
    frontPath.lineTo(size.width, size.height);
    frontPath.close();

    final waterPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          palette.waterTop.withValues(alpha: 0.86),
          palette.waterBottom.withValues(alpha: 0.96),
        ],
      ).createShader(Rect.fromLTWH(0, baseLineY - 30, size.width, size.height));
    canvas.drawPath(frontPath, waterPaint);

    // 液面高光轮廓线
    canvas.drawPath(
      crestPath,
      Paint()
        ..color = palette.crestHighlight
        ..style = PaintingStyle.stroke
        ..strokeWidth = isCompact ? 1.2 : 2.0,
    );
  }

  /// 绘制极简几何白色小帆船
  void _drawMinimalSailboat(
      Canvas canvas, Size size, Offset pos, double slopeAngle) {
    final unit = (isCompact ? size.height * 0.22 : math.min(size.height * 0.24, 72.0)) *
        scale;

    canvas.save();
    canvas.translate(pos.dx, pos.dy);
    canvas.rotate(slopeAngle);

    // 水下柔和白色倒影
    final reflectionPaint = Paint()
      ..color = palette.boatColor.withValues(alpha: 0.14);
    final refHull = Path()
      ..moveTo(-unit * 0.62, unit * 0.08)
      ..lineTo(unit * 0.62, unit * 0.08)
      ..lineTo(unit * 0.42, unit * 0.34)
      ..lineTo(-unit * 0.42, unit * 0.34)
      ..close();
    canvas.drawPath(refHull, reflectionPaint);

    // 船体（极简白色流线梯形，吃水线略微向下延伸被前浪遮挡）
    final hullPaint = Paint()..color = palette.boatColor;
    final hull = Path()
      ..moveTo(-unit * 0.68, -unit * 0.08)
      ..lineTo(unit * 0.72, -unit * 0.08)
      ..lineTo(unit * 0.46, unit * 0.18)
      ..lineTo(-unit * 0.46, unit * 0.18)
      ..close();
    canvas.drawPath(hull, hullPaint);

    // 细桅杆
    canvas.drawLine(
      Offset(-unit * 0.02, -unit * 0.08),
      Offset(-unit * 0.02, -unit * 1.15),
      Paint()
        ..color = palette.boatColor.withValues(alpha: 0.9)
        ..strokeWidth = isCompact ? 1.2 : 2.2
        ..strokeCap = StrokeCap.round,
    );

    // 主帆（右侧大几何三角帆）
    final mainSail = Path()
      ..moveTo(unit * 0.03, -unit * 1.12)
      ..lineTo(unit * 0.58, -unit * 0.18)
      ..lineTo(unit * 0.03, -unit * 0.18)
      ..close();
    canvas.drawPath(mainSail, hullPaint);

    // 前副帆（左侧略透小几何三角帆，增加层次感）
    final jibSail = Path()
      ..moveTo(-unit * 0.07, -unit * 0.96)
      ..lineTo(-unit * 0.52, -unit * 0.18)
      ..lineTo(-unit * 0.07, -unit * 0.18)
      ..close();
    canvas.drawPath(
      jibSail,
      Paint()..color = palette.boatColor.withValues(alpha: 0.78),
    );

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _SailboatOceanPainter oldDelegate) {
    return oldDelegate.phase != phase ||
        oldDelegate.tiltAngle != tiltAngle ||
        oldDelegate.boatXRatio != boatXRatio ||
        oldDelegate.waveBoost != waveBoost ||
        oldDelegate.palette != palette ||
        oldDelegate.scale != scale;
  }
}
