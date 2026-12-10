import 'package:flutter/material.dart';
import '../../models/screensaver_config.dart';

/// 表盘二：流体巨幕文字（渐变大号数字时钟 + 柔和辉光 + 自定义短句）
class FloatFace extends StatelessWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final Color effectiveColor;
  final bool isCompact;

  const FloatFace({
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
        return FontWeight.w200;
      case FontStyleVariant.heavy:
        return FontWeight.w900;
      case FontStyleVariant.rounded:
        return FontWeight.w700;
    }
  }

  double _letterSpacing() {
    switch (config.fontVariant) {
      case FontStyleVariant.classic:
        return -1.0;
      case FontStyleVariant.heavy:
        return -3.0;
      case FontStyleVariant.rounded:
        return -2.0;
    }
  }

  @override
  Widget build(BuildContext context) {
    final hhmm = '${_pad2(now.hour)}:${_pad2(now.minute)}';
    final customText = config.sanitizedCustomText;

    return LayoutBuilder(
      builder: (context, constraints) {
        final h = constraints.maxHeight;
        final mainSize = isCompact ? (h * 0.34).clamp(24.0, 38.0) : (h * 0.42).clamp(48.0, 118.0);

        return Transform.scale(
          scale: config.scale,
          child: Stack(
            alignment: Alignment.center,
            children: [
              // 柔和背景环境辉光
              Container(
                width: mainSize * 2.1,
                height: mainSize * 1.1,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                      color: effectiveColor.withValues(alpha: 0.24),
                      blurRadius: isCompact ? 26 : 64,
                      spreadRadius: isCompact ? 2 : 10,
                    ),
                  ],
                ),
              ),
              Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.baseline,
                    textBaseline: TextBaseline.alphabetic,
                    children: [
                      ShaderMask(
                        shaderCallback: (bounds) => LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            Colors.white,
                            effectiveColor,
                          ],
                          stops: const [0.18, 1.0],
                        ).createShader(bounds),
                        child: Text(
                          hhmm,
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: mainSize,
                            fontWeight: _fontWeight(),
                            letterSpacing: _letterSpacing(),
                            height: 0.96,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                      ),
                      if (config.showSeconds && !isCompact)
                        Padding(
                          padding: const EdgeInsets.only(left: 6),
                          child: Text(
                            _pad2(now.second),
                            style: TextStyle(
                              color: effectiveColor.withValues(alpha: 0.68),
                              fontSize: mainSize * 0.26,
                              fontWeight: FontWeight.w500,
                              fontFeatures: const [FontFeature.tabularFigures()],
                            ),
                          ),
                        ),
                    ],
                  ),
                  if (customText.isNotEmpty) ...[
                    SizedBox(height: isCompact ? 4 : 10),
                    ConstrainedBox(
                      constraints: BoxConstraints(
                        maxWidth: isCompact ? 120 : 320,
                      ),
                      child: Text(
                        customText,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: effectiveColor.withValues(alpha: 0.9),
                          fontSize: isCompact ? 9.5 : 16,
                          fontWeight: FontWeight.w500,
                          letterSpacing: isCompact ? 1.2 : 3.0,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}
