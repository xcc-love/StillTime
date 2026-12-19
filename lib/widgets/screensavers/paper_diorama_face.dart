import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import '../../models/screensaver_config.dart';

/// 3D 光影纸雕卡片（7 层裸眼立体山月光影盒）
/// - 拖拽 / 手机微倾：7 层立体山峦与悬浮时间产生真实裸眼景深位移
/// - 点击：在夜空触发划过的流星雨
class PaperDioramaFace extends StatefulWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final bool forceNightRed;
  final bool isCompact;
  final bool enableAnimation;
  final bool interactive;
  final double tiltX;

  const PaperDioramaFace({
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
  State<PaperDioramaFace> createState() => _PaperDioramaFaceState();
}

class _DioramaTheme {
  final Color skyTop;
  final Color skyBot;
  final Color moon;
  final List<Color> layers;
  final Color firefly;

  const _DioramaTheme({
    required this.skyTop,
    required this.skyBot,
    required this.moon,
    required this.layers,
    required this.firefly,
  });
}

class _Firefly {
  double x;
  double y;
  final double vx;
  final double vy;
  final double phase;
  final double size;

  _Firefly({
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
    required this.phase,
    required this.size,
  });
}

class _Meteor {
  double x;
  double y;
  final double vx;
  final double vy;
  double life = 1.0;

  _Meteor({
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
  });
}

class _PaperDioramaFaceState extends State<PaperDioramaFace>
    with SingleTickerProviderStateMixin {
  static const Map<int, _DioramaTheme> _themes = {
    // 静谧星夜
    0xFF4F8FF7: _DioramaTheme(
      skyTop: Color(0xFF081026),
      skyBot: Color(0xFF16284C),
      moon: Color(0xFFFFF7D6),
      layers: [
        Color(0xFF1A355C),
        Color(0xFF132847),
        Color(0xFF0E1E36),
        Color(0xFF091426),
        Color(0xFF050B16),
      ],
      firefly: Color(0xFFFDE68A),
    ),
    // 橘红晚霞
    0xFFE0635A: _DioramaTheme(
      skyTop: Color(0xFF2B1035),
      skyBot: Color(0xFFD9534F),
      moon: Color(0xFFFFE8A3),
      layers: [
        Color(0xFF8F334A),
        Color(0xFF69233C),
        Color(0xFF47182F),
        Color(0xFF2B0F21),
        Color(0xFF160712),
      ],
      firefly: Color(0xFFFED7AA),
    ),
    // 青岚晨雾
    0xFF3B9B96: _DioramaTheme(
      skyTop: Color(0xFF0C2730),
      skyBot: Color(0xFF3B8C88),
      moon: Color(0xFFF0FDFA),
      layers: [
        Color(0xFF2C6E70),
        Color(0xFF1F5359),
        Color(0xFF163D45),
        Color(0xFF0E2930),
        Color(0xFF07171C),
      ],
      firefly: Color(0xFF99F6E4),
    ),
    // 紫境月光
    0xFFA78BFA: _DioramaTheme(
      skyTop: Color(0xFF120B29),
      skyBot: Color(0xFF3B246B),
      moon: Color(0xFFF5EEFF),
      layers: [
        Color(0xFF432874),
        Color(0xFF311C59),
        Color(0xFF221240),
        Color(0xFF150A2B),
        Color(0xFF0B0518),
      ],
      firefly: Color(0xFFE9D5FF),
    ),
  };

  static const _DioramaTheme _nightRedTheme = _DioramaTheme(
    skyTop: Color(0xFF120303),
    skyBot: Color(0xFF2C0808),
    moon: Color(0xFFFF6961),
    layers: [
      Color(0xFF3D0C0C),
      Color(0xFF2D0808),
      Color(0xFF200505),
      Color(0xFF140303),
      Color(0xFF090101),
    ],
    firefly: Color(0xFFFF453A),
  );

  final math.Random _rng = math.Random(108);
  late final List<_Firefly> _fireflies;
  final List<_Meteor> _meteors = [];
  Ticker? _ticker;
  Duration _lastTick = Duration.zero;
  double _elapsed = 0.0;

  double _dragX = 0.0;
  double _dragY = 0.0;
  double _targetDragX = 0.0;
  double _targetDragY = 0.0;
  bool _pointerDown = false;

  @override
  void initState() {
    super.initState();
    final count = widget.isCompact ? 10 : 26;
    _fireflies = List.generate(
      count,
      (_) => _Firefly(
        x: _rng.nextDouble(),
        y: 0.45 + _rng.nextDouble() * 0.48,
        vx: (_rng.nextDouble() - 0.5) * 0.03,
        vy: -0.01 - _rng.nextDouble() * 0.02,
        phase: _rng.nextDouble() * math.pi * 2,
        size: 1.4 + _rng.nextDouble() * 1.9,
      ),
    );
    if (widget.enableAnimation) {
      _ticker = createTicker(_onTick)..start();
    }
  }

  @override
  void didUpdateWidget(covariant PaperDioramaFace oldWidget) {
    super.didUpdateWidget(oldWidget);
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

    if (!_pointerDown) {
      final damp = math.max(0.0, 1.0 - dt * 2.6);
      _targetDragX *= damp;
      _targetDragY *= damp;
    }

    // 融合手机重力倾斜与手指拖拽
    final combinedX =
        (_targetDragX + widget.tiltX.clamp(-1.0, 1.0) * 0.55).clamp(-1.4, 1.4);
    _dragX += (combinedX - _dragX) * math.min(1.0, dt * 8.0);
    _dragY += (_targetDragY - _dragY) * math.min(1.0, dt * 8.0);

    for (final f in _fireflies) {
      f.x = (f.x + f.vx * dt + 1.0) % 1.0;
      f.y += f.vy * dt;
      if (f.y < 0.30) {
        f.y = 0.96;
        f.x = _rng.nextDouble();
      }
    }

    for (int i = _meteors.length - 1; i >= 0; i--) {
      final m = _meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt * 1.35;
      if (m.life <= 0) {
        _meteors.removeAt(i);
      }
    }

    if (mounted) setState(() {});
  }

  _DioramaTheme get _activeTheme {
    if (widget.forceNightRed) return _nightRedTheme;
    return _themes[widget.config.colorHex] ?? _themes[0xFF4F8FF7]!;
  }

  @override
  Widget build(BuildContext context) {
    final canInteract = widget.interactive && !widget.isCompact;
    final theme = _activeTheme;
    final hh = widget.now.hour.toString().padLeft(2, '0');
    final mm = widget.now.minute.toString().padLeft(2, '0');
    final ss = widget.now.second.toString().padLeft(2, '0');

    final content = CustomPaint(
      painter: _PaperDioramaPainter(
        theme: theme,
        fireflies: _fireflies,
        meteors: _meteors,
        dragX: _dragX,
        dragY: _dragY,
        elapsed: _elapsed,
        timeText: '$hh:$mm',
        secText: widget.config.showSeconds && !widget.isCompact ? ':$ss' : null,
        fontWeight: widget.config.fontVariant.weight,
        forceNightRed: widget.forceNightRed,
        isCompact: widget.isCompact,
      ),
      child: const SizedBox.expand(),
    );

    if (!canInteract) return content;

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onPanStart: (_) => _pointerDown = true,
      onPanUpdate: (details) {
        final box = context.findRenderObject() as RenderBox?;
        final w = box?.size.width ?? 400.0;
        final h = box?.size.height ?? 200.0;
        _targetDragX =
            (_targetDragX + details.delta.dx / w * 2.4).clamp(-1.3, 1.3);
        _targetDragY =
            (_targetDragY + details.delta.dy / h * 2.0).clamp(-1.0, 1.0);
      },
      onPanEnd: (_) => _pointerDown = false,
      onPanCancel: () => _pointerDown = false,
      onTapUp: (details) {
        final box = context.findRenderObject() as RenderBox?;
        if (box == null) return;
        final pos = box.globalToLocal(details.globalPosition);
        final w = box.size.width;
        final h = box.size.height;
        setState(() {
          _meteors.add(
            _Meteor(
              x: (pos.dx / w).clamp(0.05, 0.85),
              y: (pos.dy / h).clamp(0.06, 0.42),
              vx: 0.46,
              vy: 0.24,
            ),
          );
          if (_meteors.length > 6) _meteors.removeAt(0);
        });
      },
      child: content,
    );
  }
}

class _PaperDioramaPainter extends CustomPainter {
  final _DioramaTheme theme;
  final List<_Firefly> fireflies;
  final List<_Meteor> meteors;
  final double dragX;
  final double dragY;
  final double elapsed;
  final String timeText;
  final String? secText;
  final FontWeight fontWeight;
  final bool forceNightRed;
  final bool isCompact;

  _PaperDioramaPainter({
    required this.theme,
    required this.fireflies,
    required this.meteors,
    required this.dragX,
    required this.dragY,
    required this.elapsed,
    required this.timeText,
    required this.secText,
    required this.fontWeight,
    required this.forceNightRed,
    required this.isCompact,
  });

  void _drawRidge(
    Canvas canvas,
    Size size, {
    required double yBase,
    required double amp,
    required double freq,
    required double phase,
    required double offsetX,
    required double offsetY,
    required Color fill,
  }) {
    final w = size.width;
    final h = size.height;
    final step = isCompact ? 14.0 : 22.0;
    final path = Path()..moveTo(-80, h + 80);
    for (double x = -80; x <= w + 80; x += step) {
      final nx = (x - offsetX) / w;
      final y = yBase +
          offsetY -
          math.sin(nx * freq + phase) * amp -
          math.cos(nx * freq * 2.1 - phase) * amp * 0.38;
      path.lineTo(x, y);
    }
    path
      ..lineTo(w + 80, h + 80)
      ..close();

    // 1:1 复原 HTML Demo：纯深色向上投影（shadowColor=rgba(0,0,0,0.52), shadowBlur=18 -> sigma=9, shadowOffsetY=-6），无顶部亮边
    canvas.drawPath(
      path.shift(Offset(0, isCompact ? -3.0 : -6.0)),
      Paint()
        ..color = Colors.black.withValues(alpha: 0.56)
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, isCompact ? 4.5 : 9.0),
    );
    canvas.drawPath(path, Paint()..color = fill);
  }

  void _drawClockInDepth(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final fontSize =
        math.min(w * 0.115, h * 0.25).clamp(16.0, 92.0);
    final clockColor =
        forceNightRed ? const Color(0xFFFF453A) : Colors.white;

    final span = TextSpan(
      text: timeText,
      style: TextStyle(
        fontSize: fontSize,
        fontWeight: fontWeight,
        color: clockColor,
        letterSpacing: -1.2,
        fontFeatures: const [FontFeature.tabularFigures()],
        shadows: [
          Shadow(
            color: clockColor.withValues(alpha: 0.45),
            blurRadius: isCompact ? 8 : 22,
          ),
        ],
      ),
      children: secText == null
          ? null
          : [
              TextSpan(
                text: ' $secText',
                style: TextStyle(
                  fontSize: fontSize * 0.24,
                  fontWeight: FontWeight.w500,
                  color: clockColor.withValues(alpha: 0.72),
                ),
              ),
            ],
    );

    final tp = TextPainter(
      text: span,
      textDirection: TextDirection.ltr,
    )..layout();

    final cx = w * 0.36 - dragX * (isCompact ? 10 : 28);
    final cy = h * 0.42 - dragY * (isCompact ? 5 : 14);
    tp.paint(canvas, Offset(cx - tp.width / 2, cy - tp.height / 2));
  }

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final depthScale = isCompact ? 0.35 : 1.0;

    // 1. 远景天空渐变
    canvas.drawRect(
      Offset.zero & size,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [theme.skyTop, theme.skyBot],
        ).createShader(Offset.zero & size),
    );

    // 2. 巨大剪纸月亮与外光晕（1:1 对齐 HTML mr*0.7 ~ mr*2.6 渐变）
    final mx = w * 0.72 - dragX * 12 * depthScale;
    final my = h * 0.27 - dragY * 8 * depthScale;
    final mr = math.min(w, h) * 0.14;
    final haloColor =
        forceNightRed ? theme.moon : const Color(0xFFFFF8DC);
    canvas.drawCircle(
      Offset(mx, my),
      mr * 2.6,
      Paint()
        ..shader = RadialGradient(
          colors: [
            haloColor.withValues(alpha: 0.42),
            haloColor.withValues(alpha: 0.0),
          ],
          stops: const [0.27, 1.0],
        ).createShader(Rect.fromCircle(center: Offset(mx, my), radius: mr * 2.6)),
    );
    canvas.drawCircle(Offset(mx, my), mr, Paint()..color = theme.moon);

    // 3. 流星雨
    for (final m in meteors) {
      final p1 = Offset(m.x * w, m.y * h);
      final p0 = Offset((m.x - m.vx * 0.22) * w, (m.y - m.vy * 0.22) * h);
      final paint = Paint()
        ..strokeWidth = 2.2
        ..strokeCap = StrokeCap.round
        ..shader = LinearGradient(
          colors: [
            Colors.white.withValues(alpha: m.life.clamp(0.0, 1.0)),
            Colors.white.withValues(alpha: 0.0),
          ],
        ).createShader(Rect.fromPoints(p1, p0));
      canvas.drawLine(p1, p0, paint);
    }

    // 4. 5 层立体纸雕山峦（时间夹在第 2 层与第 3 层之间形成 3D 纵深夹层）
    final layers = [
      (y: h * 0.56, amp: h * 0.12, freq: 5.2, ph: 0.4, depth: 18.0),
      (y: h * 0.65, amp: h * 0.11, freq: 6.5, ph: 1.9, depth: 32.0),
      (y: h * 0.74, amp: h * 0.10, freq: 7.8, ph: 3.1, depth: 50.0),
      (y: h * 0.83, amp: h * 0.08, freq: 9.0, ph: 4.5, depth: 72.0),
      (y: h * 0.92, amp: h * 0.06, freq: 11.2, ph: 0.9, depth: 98.0),
    ];

    for (int i = 0; i < layers.length; i++) {
      final lc = layers[i];
      _drawRidge(
        canvas,
        size,
        yBase: lc.y,
        amp: lc.amp,
        freq: lc.freq,
        phase: lc.ph,
        offsetX: -dragX * lc.depth * depthScale,
        offsetY: -dragY * lc.depth * 0.35 * depthScale,
        fill: theme.layers[i],
      );
      if (i == 1) {
        _drawClockInDepth(canvas, size);
      }
    }

    // 5. 前景飘浮萤火虫（1:1 复原 HTML：清晰实心圆点 + shadowBlur=10 等价外光晕）
    final glowPaint = Paint()
      ..maskFilter = MaskFilter.blur(BlurStyle.normal, isCompact ? 2.5 : 5.0);
    final corePaint = Paint();
    for (final f in fireflies) {
      final a = 0.3 + 0.7 * (0.5 + 0.5 * math.sin(elapsed * 4.0 + f.phase));
      final fx = f.x * w - dragX * 110 * depthScale;
      final fy = f.y * h - dragY * 40 * depthScale;
      final r = f.size * (isCompact ? 0.75 : 1.0);
      final pos = Offset(fx, fy);

      glowPaint.color = theme.firefly.withValues(alpha: a * 0.7);
      canvas.drawCircle(pos, r * 1.4, glowPaint);
      corePaint.color = theme.firefly.withValues(alpha: a);
      canvas.drawCircle(pos, r, corePaint);
    }

    // 6. 纸雕盒四周内阴影边框（1:1 对齐 HTML 0.35 ~ 0.72 渐暗）
    final maxDim = math.max(w, h);
    final minDim = math.min(w, h);
    canvas.drawRect(
      Offset.zero & size,
      Paint()
        ..shader = RadialGradient(
          radius: (maxDim * 0.72) / (maxDim * 0.5),
          colors: [
            Colors.transparent,
            Colors.black.withValues(alpha: 0.62),
          ],
          stops: [(minDim * 0.35) / (maxDim * 0.72), 1.0],
        ).createShader(Offset.zero & size),
    );
  }

  @override
  bool shouldRepaint(covariant _PaperDioramaPainter oldDelegate) => true;
}
