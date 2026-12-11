import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../models/screensaver_config.dart';

/// 卡片三：精密机械翻页（真实 3D 上下折叠翻页动效 + 铭牌短语）
class FlipFace extends StatelessWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final Color effectiveColor;
  final bool isCompact;
  final bool enableAnimation;

  const FlipFace({
    super.key,
    required this.config,
    required this.now,
    required this.effectiveColor,
    this.isCompact = false,
    this.enableAnimation = false,
  });

  String _pad2(int v) => v.toString().padLeft(2, '0');

  FontWeight _fontWeight() {
    switch (config.fontVariant) {
      case FontStyleVariant.classic:
        return FontWeight.w400;
      case FontStyleVariant.heavy:
        return FontWeight.w900;
      case FontStyleVariant.rounded:
        return FontWeight.w700;
    }
  }

  @override
  Widget build(BuildContext context) {
    final customText = config.sanitizedCustomText;

    return LayoutBuilder(
      builder: (context, constraints) {
        final h = constraints.maxHeight;
        final digitSize = isCompact
            ? (h * 0.28).clamp(20.0, 28.0)
            : (h * 0.34).clamp(40.0, 88.0);
        final padH = isCompact ? 10.0 : 20.0;
        final padV = isCompact ? 6.0 : 14.0;
        final radius = isCompact ? 8.0 : 16.0;
        final canFlip = enableAnimation && !isCompact;

        return Transform.scale(
          scale: config.scale,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  _FlipCard(
                    value: _pad2(now.hour),
                    color: effectiveColor,
                    fontSize: digitSize,
                    fontWeight: _fontWeight(),
                    padH: padH,
                    padV: padV,
                    radius: radius,
                    enableAnimation: canFlip,
                  ),
                  Padding(
                    padding: EdgeInsets.symmetric(
                      horizontal: isCompact ? 4 : 10,
                      vertical: isCompact ? 10 : 22,
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        _Dot(color: effectiveColor, size: isCompact ? 3 : 5),
                        SizedBox(height: isCompact ? 5 : 10),
                        _Dot(color: effectiveColor, size: isCompact ? 3 : 5),
                      ],
                    ),
                  ),
                  _FlipCard(
                    value: _pad2(now.minute),
                    color: effectiveColor,
                    fontSize: digitSize,
                    fontWeight: _fontWeight(),
                    padH: padH,
                    padV: padV,
                    radius: radius,
                    enableAnimation: canFlip,
                  ),
                  if (config.showSeconds && !isCompact) ...[
                    const SizedBox(width: 10),
                    _FlipCard(
                      value: _pad2(now.second),
                      color: effectiveColor.withValues(alpha: 0.85),
                      fontSize: digitSize * 0.34,
                      fontWeight: FontWeight.w600,
                      padH: 9,
                      padV: 6,
                      radius: 8,
                      enableAnimation: canFlip,
                    ),
                  ],
                ],
              ),
              if (customText.isNotEmpty) ...[
                SizedBox(height: isCompact ? 6 : 14),
                Container(
                  constraints: BoxConstraints(maxWidth: isCompact ? 120 : 280),
                  padding: EdgeInsets.symmetric(
                    horizontal: isCompact ? 7 : 14,
                    vertical: isCompact ? 2 : 5,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.06),
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(
                      color: Colors.white.withValues(alpha: 0.09),
                    ),
                  ),
                  child: Text(
                    customText,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: effectiveColor,
                      fontSize: isCompact ? 8.5 : 12.5,
                      fontWeight: FontWeight.w500,
                      letterSpacing: isCompact ? 1.0 : 2.4,
                    ),
                  ),
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}

/// 单个机械翻页数字单元，支持真实 3D 上下折叠翻页动画
class _FlipCard extends StatefulWidget {
  final String value;
  final Color color;
  final double fontSize;
  final FontWeight fontWeight;
  final double padH;
  final double padV;
  final double radius;
  final bool enableAnimation;

  const _FlipCard({
    required this.value,
    required this.color,
    required this.fontSize,
    required this.fontWeight,
    required this.padH,
    required this.padV,
    required this.radius,
    required this.enableAnimation,
  });

  @override
  State<_FlipCard> createState() => _FlipCardState();
}

class _FlipCardState extends State<_FlipCard>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late String _currentValue;
  late String _previousValue;

  @override
  void initState() {
    super.initState();
    _currentValue = widget.value;
    _previousValue = widget.value;
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 600),
    )..addStatusListener((status) {
        if (status == AnimationStatus.completed && mounted) {
          setState(() => _previousValue = _currentValue);
        }
      });

    // 进入全屏预览或待机时，触发一次入场翻页动画，立刻展现机械翻页质感
    if (widget.enableAnimation) {
      final numVal = int.tryParse(widget.value);
      if (numVal != null) {
        final prevNum = (numVal - 1 + 60) % 60;
        _previousValue = prevNum.toString().padLeft(2, '0');
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _controller.forward(from: 0.0);
        });
      }
    }
  }

  @override
  void didUpdateWidget(covariant _FlipCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.value != _currentValue) {
      _previousValue = _currentValue;
      _currentValue = widget.value;
      if (widget.enableAnimation) {
        _controller.forward(from: 0.0);
      } else {
        _previousValue = _currentValue;
      }
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Widget _buildFullDigitCard(String text) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(widget.radius),
        gradient: const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            Color(0xFF28282D),
            Color(0xFF1A1A1E),
            Color(0xFF111114),
            Color(0xFF1D1D22),
          ],
          stops: [0.0, 0.49, 0.51, 1.0],
        ),
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.09),
          width: 0.8,
        ),
      ),
      padding: EdgeInsets.symmetric(
        horizontal: widget.padH,
        vertical: widget.padV,
      ),
      child: Text(
        text,
        style: TextStyle(
          color: widget.color,
          fontSize: widget.fontSize,
          fontWeight: widget.fontWeight,
          height: 1.0,
          fontFeatures: const [FontFeature.tabularFigures()],
        ),
      ),
    );
  }

  Widget _buildHalf(String text, {required bool isTop, double darken = 0.0}) {
    return ClipRect(
      child: Align(
        alignment: isTop ? Alignment.topCenter : Alignment.bottomCenter,
        heightFactor: 0.5,
        child: ColorFiltered(
          colorFilter: ColorFilter.mode(
            Colors.black.withValues(alpha: darken.clamp(0.0, 0.55)),
            BlendMode.srcATop,
          ),
          child: _buildFullDigitCard(text),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(widget.radius),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.65),
            blurRadius: 14,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: AnimatedBuilder(
        animation: _controller,
        builder: (context, _) {
          final isAnimating = _controller.isAnimating;
          final t = Curves.easeInOut.transform(_controller.value);

          if (!isAnimating) {
            return Stack(
              alignment: Alignment.center,
              children: [
                _buildFullDigitCard(_currentValue),
                Positioned(
                  left: 0,
                  right: 0,
                  child: Container(
                    height: 1.5,
                    color: Colors.black.withValues(alpha: 0.88),
                  ),
                ),
              ],
            );
          }

          return Stack(
            alignment: Alignment.center,
            children: [
              // 底层静态：上半部为新数字，下半部为旧数字
              Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _buildHalf(_currentValue, isTop: true),
                  _buildHalf(_previousValue, isTop: false),
                ],
              ),

              // 前半程（t < 0.5）：旧数字上半片绕中缝向屏幕前翻转 90°
              if (t < 0.5)
                Positioned(
                  top: 0,
                  left: 0,
                  right: 0,
                  child: Transform(
                    alignment: Alignment.bottomCenter,
                    transform: Matrix4.identity()
                      ..setEntry(3, 2, 0.0055)
                      ..rotateX(-(t * 2.0) * (math.pi / 2)),
                    child: _buildHalf(
                      _previousValue,
                      isTop: true,
                      darken: t * 1.1,
                    ),
                  ),
                ),

              // 后半程（t >= 0.5）：新数字下半片从水平面落定至 0°
              if (t >= 0.5)
                Positioned(
                  bottom: 0,
                  left: 0,
                  right: 0,
                  child: Transform(
                    alignment: Alignment.topCenter,
                    transform: Matrix4.identity()
                      ..setEntry(3, 2, 0.0055)
                      ..rotateX(((1.0 - t) * 2.0) * (math.pi / 2)),
                    child: _buildHalf(
                      _currentValue,
                      isTop: false,
                      darken: (1.0 - t) * 0.9,
                    ),
                  ),
                ),

              // 机械中缝转轴线
              Positioned(
                left: 0,
                right: 0,
                child: Container(
                  height: 1.5,
                  color: Colors.black.withValues(alpha: 0.88),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Dot extends StatelessWidget {
  final Color color;
  final double size;

  const _Dot({required this.color, required this.size});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: color.withValues(alpha: 0.45),
      ),
    );
  }
}
