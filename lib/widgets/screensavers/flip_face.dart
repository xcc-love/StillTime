import 'package:flutter/material.dart';
import '../../models/screensaver_config.dart';

/// 表盘三：精密机械翻页（金属转轴翻页卡 + 底部极简铭牌文字）
class FlipFace extends StatelessWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final Color effectiveColor;
  final bool isCompact;

  const FlipFace({
    super.key,
    required this.config,
    required this.now,
    required this.effectiveColor,
    this.isCompact = false,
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
        final digitSize = isCompact ? (h * 0.28).clamp(20.0, 28.0) : (h * 0.34).clamp(40.0, 88.0);
        final padH = isCompact ? 10.0 : 20.0;
        final padV = isCompact ? 6.0 : 14.0;
        final radius = isCompact ? 8.0 : 16.0;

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

class _FlipCard extends StatelessWidget {
  final String value;
  final Color color;
  final double fontSize;
  final FontWeight fontWeight;
  final double padH;
  final double padV;
  final double radius;

  const _FlipCard({
    required this.value,
    required this.color,
    required this.fontSize,
    required this.fontWeight,
    required this.padH,
    required this.padV,
    required this.radius,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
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
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.65),
            blurRadius: 14,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Stack(
        alignment: Alignment.center,
        children: [
          Padding(
            padding: EdgeInsets.symmetric(horizontal: padH, vertical: padV),
            child: Text(
              value,
              style: TextStyle(
                color: color,
                fontSize: fontSize,
                fontWeight: fontWeight,
                height: 1.0,
                fontFeatures: const [FontFeature.tabularFigures()],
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
