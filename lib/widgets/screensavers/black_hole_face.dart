import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import '../../models/screensaver_config.dart';

/// 3D 奇点黑洞卡片（Gargantua 引力透镜吸积盘）
/// - 拖拽：360° 调整黑洞俯仰与滚转倾角
/// - 长按：触发引力爆燃加速
/// - 轻点：临时切换光谱（炽金星际 / 冰蓝奇点 / 紫晶虚空）
class BlackHoleFace extends StatefulWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final bool forceNightRed;
  final bool isCompact;
  final bool enableAnimation;
  final bool interactive;
  final double tiltX;

  const BlackHoleFace({
    super.key,
    required this.config,
    required this.now,
    this.forceNightRed = false,
    this.isCompact = false,
    this.enableAnimation = true,
    this.interactive = true,
    this.tiltX = 0.0,
  });

  @override
  State<BlackHoleFace> createState() => _BlackHoleFaceState();
}

class _BlackHolePalette {
  final Color core;
  final Color mid;
  final Color outer;
  final Color halo;

  const _BlackHolePalette({
    required this.core,
    required this.mid,
    required this.outer,
    required this.halo,
  });
}

class _OrbitParticle {
  double angle;
  final double radius;
  final double speed;
  final double yOff;
  final double size;
  final bool isLensed;
  final double lensSign;

  _OrbitParticle({
    required this.angle,
    required this.radius,
    required this.speed,
    required this.yOff,
    required this.size,
    required this.isLensed,
    required this.lensSign,
  });
}

class _BgStar {
  final double x;
  final double y;
  final double size;
  final double alpha;

  const _BgStar({
    required this.x,
    required this.y,
    required this.size,
    required this.alpha,
  });
}

class _ProjectedDot {
  final double x;
  final double y;
  final double radius;
  final double size;

  const _ProjectedDot({
    required this.x,
    required this.y,
    required this.radius,
    required this.size,
  });
}

class _BlackHoleFaceState extends State<BlackHoleFace>
    with SingleTickerProviderStateMixin {
  static const List<_BlackHolePalette> _palettes = [
    // 炽金星际
    _BlackHolePalette(
      core: Color(0xFFFFF5D6),
      mid: Color(0xFFFF9E3D),
      outer: Color(0xFFB82900),
      halo: Color(0x73FF8C28),
    ),
    // 冰蓝奇点
    _BlackHolePalette(
      core: Color(0xFFE0F7FF),
      mid: Color(0xFF38BDF8),
      outer: Color(0xFF1D4ED8),
      halo: Color(0x7338BDF8),
    ),
    // 紫晶虚空
    _BlackHolePalette(
      core: Color(0xFFF5E1FF),
      mid: Color(0xFFC084FC),
      outer: Color(0xFF6D28D9),
      halo: Color(0x73C084FC),
    ),
  ];

  static const _BlackHolePalette _nightRedPalette = _BlackHolePalette(
    core: Color(0xFFFF8A80),
    mid: Color(0xFFFF3B30),
    outer: Color(0xFF7F0000),
    halo: Color(0x55FF3B30),
  );

  late final List<_OrbitParticle> _particles;
  late final List<_BgStar> _bgStars;
  Ticker? _ticker;
  Duration _lastTick = Duration.zero;
  double _elapsed = 0.0;

  // 交互状态
  int _paletteIndex = 0;
  double _dragX = 0.0;
  double _dragY = 0.0;
  double _targetDragX = 0.0;
  double _targetDragY = 0.0;
  bool _pointerDown = false;
  double _holdTime = 0.0;
  double _boost = 1.0;

  @override
  void initState() {
    super.initState();
    _paletteIndex = _paletteIndexFromHex(widget.config.colorHex);
    final rng = math.Random(42);
    final count = widget.isCompact ? 200 : 540;
    _particles = List.generate(count, (_) {
      final layer = rng.nextDouble();
      final isLensed = layer >= 0.78;
      final r = isLensed
          ? 1.04 + rng.nextDouble() * 0.40
          : 1.14 + math.pow(rng.nextDouble(), 1.55).toDouble() * 1.65;
      return _OrbitParticle(
        angle: rng.nextDouble() * math.pi * 2,
        radius: r,
        speed: (1.5 / math.pow(r, 1.35)) * (0.85 + rng.nextDouble() * 0.3),
        yOff: (rng.nextDouble() - 0.5) * 0.13 * (r - 0.9),
        size: rng.nextDouble() * 1.9 + 0.65,
        isLensed: isLensed,
        lensSign: rng.nextBool() ? 1.0 : -1.0,
      );
    });

    final starCount = widget.isCompact ? 45 : 110;
    _bgStars = List.generate(
      starCount,
      (_) => _BgStar(
        x: rng.nextDouble(),
        y: rng.nextDouble(),
        size: rng.nextDouble() * 1.4 + 0.4,
        alpha: rng.nextDouble() * 0.65 + 0.2,
      ),
    );

    if (widget.enableAnimation) {
      _ticker = createTicker(_onTick)..start();
    }
  }

  int _paletteIndexFromHex(int hex) {
    if (hex == 0xFF38BDF8) return 1;
    if (hex == 0xFFC084FC) return 2;
    return 0;
  }

  @override
  void didUpdateWidget(covariant BlackHoleFace oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.config.colorHex != widget.config.colorHex) {
      _paletteIndex = _paletteIndexFromHex(widget.config.colorHex);
    }
    if (widget.enableAnimation && _ticker == null) {
      _lastTick = Duration.zero;
      _ticker = createTicker(_onTick)..start();
    } else if (!widget.enableAnimation && _ticker != null) {
      _ticker?.dispose();
      _ticker = null;
    }
  }

  @override
  void dispose() {
    _ticker?.dispose();
    super.dispose();
  }

  void _onTick(Duration elapsed) {
    if (_lastTick == Duration.zero) {
      _lastTick = elapsed;
      return;
    }
    final dt = ((elapsed - _lastTick).inMicroseconds / 1e6).clamp(0.0, 0.05);
    _lastTick = elapsed;
    _elapsed += dt;

    if (_pointerDown) {
      _holdTime += dt;
    } else {
      final damp = math.max(0.0, 1.0 - dt * 0.9);
      _targetDragX *= damp;
      _targetDragY *= damp;
    }

    final targetBoost = (_pointerDown && _holdTime > 0.16) ? 3.2 : 1.0;
    _boost += (targetBoost - _boost) * math.min(1.0, dt * 6.0);

    final tiltTargetX = _targetDragX + widget.tiltX.clamp(-1.0, 1.0) * 0.25;
    _dragX += (tiltTargetX - _dragX) * math.min(1.0, dt * 7.5);
    _dragY += (_targetDragY - _dragY) * math.min(1.0, dt * 7.5);

    for (final p in _particles) {
      p.angle += p.speed * dt * _boost;
    }

    if (mounted) setState(() {});
  }

  _BlackHolePalette get _activePalette =>
      widget.forceNightRed ? _nightRedPalette : _palettes[_paletteIndex];

  @override
  Widget build(BuildContext context) {
    final canInteract = widget.interactive && !widget.isCompact;
    final palette = _activePalette;

    final content = LayoutBuilder(
      builder: (context, constraints) {
        final size = constraints.biggest;
        return Stack(
          fit: StackFit.expand,
          children: [
            CustomPaint(
              painter: _BlackHolePainter(
                particles: _particles,
                bgStars: _bgStars,
                palette: palette,
                dragX: _dragX,
                dragY: _dragY,
                boost: _boost,
                elapsed: _elapsed,
                isCompact: widget.isCompact,
              ),
            ),
            // 左侧悬浮极简时钟（左对齐留白，避免小屏/缩略图与黑洞吸积盘挤压）
            Align(
              alignment: Alignment.centerLeft,
              child: Padding(
                padding: EdgeInsets.only(
                  left: size.width * (widget.isCompact ? 0.075 : 0.085),
                ),
                child: _buildClock(size, palette),
              ),
            ),
          ],
        );
      },
    );

    if (!canInteract) return content;

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onPanStart: (_) {
        _pointerDown = true;
        _holdTime = 0.0;
      },
      onPanUpdate: (details) {
        final box = context.findRenderObject() as RenderBox?;
        final w = box?.size.width ?? 400.0;
        final h = box?.size.height ?? 200.0;
        _targetDragX =
            (_targetDragX + details.delta.dx / w * 2.5).clamp(-1.6, 1.6);
        _targetDragY =
            (_targetDragY + details.delta.dy / h * 2.2).clamp(-1.2, 1.2);
      },
      onPanEnd: (_) {
        _pointerDown = false;
        _holdTime = 0.0;
      },
      onPanCancel: () {
        _pointerDown = false;
        _holdTime = 0.0;
      },
      onLongPressStart: (_) {
        _pointerDown = true;
        _holdTime = 0.25;
      },
      onLongPressEnd: (_) {
        _pointerDown = false;
        _holdTime = 0.0;
      },
      onTap: () {
        if (!widget.forceNightRed) {
          setState(() {
            _paletteIndex = (_paletteIndex + 1) % _palettes.length;
          });
        }
      },
      child: content,
    );
  }

  Widget _buildClock(Size size, _BlackHolePalette palette) {
    final hh = widget.now.hour.toString().padLeft(2, '0');
    final mm = widget.now.minute.toString().padLeft(2, '0');
    final ss = widget.now.second.toString().padLeft(2, '0');
    final fontSize = math
        .min(
          size.width * (widget.isCompact ? 0.125 : 0.098),
          size.height * 0.23,
        )
        .clamp(15.0, 84.0);
    final textColor =
        widget.forceNightRed ? const Color(0xFFFF453A) : Colors.white;

    return IgnorePointer(
      child: Row(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.baseline,
        textBaseline: TextBaseline.alphabetic,
        children: [
          Text(
            '$hh:$mm',
            style: TextStyle(
              fontSize: fontSize,
              fontWeight: widget.config.fontVariant.weight,
              color: textColor,
              letterSpacing: -1.2,
              fontFeatures: const [FontFeature.tabularFigures()],
              shadows: [
                Shadow(
                  color: palette.halo,
                  blurRadius: widget.isCompact ? 8 : 22,
                ),
              ],
            ),
          ),
          if (widget.config.showSeconds && !widget.isCompact)
            Padding(
              padding: const EdgeInsets.only(left: 4),
              child: Text(
                ':$ss',
                style: TextStyle(
                  fontSize: fontSize * 0.30,
                  fontWeight: FontWeight.w500,
                  color: textColor.withValues(alpha: 0.72),
                  fontFeatures: const [FontFeature.tabularFigures()],
                  shadows: [
                    Shadow(color: palette.halo, blurRadius: 10),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _BlackHolePainter extends CustomPainter {
  final List<_OrbitParticle> particles;
  final List<_BgStar> bgStars;
  final _BlackHolePalette palette;
  final double dragX;
  final double dragY;
  final double boost;
  final double elapsed;
  final bool isCompact;

  _BlackHolePainter({
    required this.particles,
    required this.bgStars,
    required this.palette,
    required this.dragX,
    required this.dragY,
    required this.boost,
    required this.elapsed,
    required this.isCompact,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final cx = w * (isCompact ? 0.69 : 0.66);
    final cy = h * 0.51;
    // 兼顾窄幅缩略图、编辑页预览与宽幅横屏全屏，确保吸积盘舒展不溢屏、不与时钟重叠
    final maxByHeight = h * (isCompact ? 0.145 : 0.155);
    final maxByWidth = w * (isCompact ? 0.088 : 0.095);
    final baseR = math.min(maxByHeight, maxByWidth);

    // 1. 纯黑太空底
    canvas.drawRect(
      Offset.zero & size,
      Paint()..color = const Color(0xFF020205),
    );

    // 2. 背景星尘
    final starPaint = Paint();
    for (final s in bgStars) {
      final twinkle = 0.7 + 0.3 * math.sin(elapsed + s.x * 20.0);
      starPaint.color = Colors.white.withValues(alpha: s.alpha * twinkle);
      canvas.drawRect(
        Rect.fromLTWH(s.x * w, s.y * h, s.size, s.size),
        starPaint,
      );
    }

    // 3. 外围引力大光晕
    final haloRadius = baseR * 3.5;
    final haloPaint = Paint()
      ..shader = RadialGradient(
        colors: [
          palette.halo,
          const Color(0x10000000),
          Colors.transparent,
        ],
        stops: const [0.0, 0.5, 1.0],
      ).createShader(Rect.fromCircle(center: Offset(cx, cy), radius: haloRadius));
    canvas.drawCircle(Offset(cx, cy), haloRadius, haloPaint);

    // 4. 投影 3D 吸积盘与引力透镜粒子，按 z 轴分前后两层
    final tiltX = 0.28 + dragY * 0.55;
    final rotZ = -0.18 + dragX * 0.45;
    final cosR = math.cos(rotZ);
    final sinR = math.sin(rotZ);
    final cosT = math.cos(tiltX);
    final sinT = math.sin(tiltX);
    final sizeScale = (isCompact ? 0.52 : 0.95) * (boost > 1.5 ? 1.25 : 1.0);

    final backList = <_ProjectedDot>[];
    final frontList = <_ProjectedDot>[];

    for (final p in particles) {
      double x3, y3, z3;
      if (!p.isLensed) {
        x3 = math.cos(p.angle) * p.radius;
        z3 = math.sin(p.angle) * p.radius;
        y3 = p.yOff;
        final yRot = y3 * cosT - z3 * sinT;
        final zRot = y3 * sinT + z3 * cosT;
        y3 = yRot;
        z3 = zRot;
      } else {
        x3 = math.cos(p.angle) * p.radius;
        y3 = p.lensSign * math.sin(p.angle).abs() * p.radius * 0.92;
        z3 = -0.2;
      }

      final rx = x3 * cosR - y3 * sinR;
      final ry = x3 * sinR + y3 * cosR;
      final persp = 4.6 / (4.6 - z3 * 0.55);
      final dot = _ProjectedDot(
        x: cx + rx * baseR * persp,
        y: cy + ry * baseR * persp,
        radius: p.radius,
        size: p.size * persp * sizeScale,
      );
      if (z3 < 0) {
        backList.add(dot);
      } else {
        frontList.add(dot);
      }
    }

    final particlePaint = Paint()..blendMode = BlendMode.plus;

    void drawList(List<_ProjectedDot> list) {
      for (final it in list) {
        final hot = (1.0 - (it.radius - 1.04) / 1.75).clamp(0.0, 1.0);
        final color = hot > 0.65
            ? palette.core
            : (hot > 0.28 ? palette.mid : palette.outer);
        particlePaint.color =
            color.withValues(alpha: (0.25 + hot * 0.7).clamp(0.0, 0.95));
        canvas.drawCircle(Offset(it.x, it.y), it.size, particlePaint);
      }
    }

    // 先画黑洞背面吸积盘
    drawList(backList);

    // 再画事件视界纯黑核心 + 光子环辉光
    canvas.drawCircle(
      Offset(cx, cy),
      baseR * 0.98,
      Paint()..color = Colors.black,
    );
    canvas.drawCircle(
      Offset(cx, cy),
      baseR * 0.99,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = isCompact ? 1.5 : 2.6
        ..color = palette.mid.withValues(alpha: 0.75)
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, isCompact ? 3 : 8),
    );
    canvas.drawCircle(
      Offset(cx, cy),
      baseR * 0.98,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = isCompact ? 1.0 : 1.8
        ..color = palette.core,
    );

    // 最后画黑洞前方吸积盘（真实前后遮挡）
    drawList(frontList);
  }

  @override
  bool shouldRepaint(covariant _BlackHolePainter oldDelegate) => true;
}
