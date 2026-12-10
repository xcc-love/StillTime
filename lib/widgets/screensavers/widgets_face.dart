import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../models/screensaver_config.dart';

/// 表盘一：双列小组件（左侧模拟指针时钟 + 右侧玻璃日期与自定义短句卡）
class WidgetsFace extends StatelessWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final Color effectiveColor;
  final bool isCompact;

  const WidgetsFace({
    super.key,
    required this.config,
    required this.now,
    required this.effectiveColor,
    this.isCompact = false,
  });

  String _weekdayZh(int weekday) {
    const names = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    return names[(weekday - 1).clamp(0, 6)];
  }

  FontWeight _dateFontWeight() {
    switch (config.fontVariant) {
      case FontStyleVariant.classic:
        return FontWeight.w300;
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
        final dialSize = isCompact ? math.min(h * 0.62, 62.0) : math.min(h * 0.56, 150.0);
        final cardMaxWidth = isCompact ? 86.0 : 210.0;
        final gap = isCompact ? 8.0 : 20.0;

        return Transform.scale(
          scale: config.scale,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              // 左侧：精密圆形指针表盘
              Container(
                width: dialSize,
                height: dialSize,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: Colors.white.withValues(alpha: 0.06),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.10),
                    width: 1,
                  ),
                ),
                child: CustomPaint(
                  painter: _AnalogClockPainter(
                    now: now,
                    accentColor: effectiveColor,
                    showSeconds: config.showSeconds,
                    isCompact: isCompact,
                  ),
                ),
              ),
              SizedBox(width: gap),
              // 右侧：日期与自定义文字玻璃卡片
              Container(
                constraints: BoxConstraints(maxWidth: cardMaxWidth),
                padding: EdgeInsets.symmetric(
                  horizontal: isCompact ? 8 : 16,
                  vertical: isCompact ? 6 : 14,
                ),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(isCompact ? 12 : 20),
                  color: Colors.white.withValues(alpha: 0.07),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.10),
                    width: 1,
                  ),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _weekdayZh(now.weekday),
                      style: TextStyle(
                        color: effectiveColor,
                        fontSize: isCompact ? 9 : 13,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 0.8,
                      ),
                    ),
                    SizedBox(height: isCompact ? 2 : 4),
                    Text(
                      isCompact ? '${now.day}日' : '${now.month}月${now.day}日',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: isCompact ? 16 : 30,
                        fontWeight: _dateFontWeight(),
                        height: 1.08,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                    if (customText.isNotEmpty) ...[
                      SizedBox(height: isCompact ? 4 : 10),
                      Container(
                        padding: EdgeInsets.symmetric(
                          horizontal: isCompact ? 5 : 8,
                          vertical: isCompact ? 2 : 4,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.07),
                          borderRadius: BorderRadius.circular(isCompact ? 5 : 8),
                        ),
                        child: Text(
                          customText,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: effectiveColor,
                            fontSize: isCompact ? 8 : 12,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _AnalogClockPainter extends CustomPainter {
  final DateTime now;
  final Color accentColor;
  final bool showSeconds;
  final bool isCompact;

  _AnalogClockPainter({
    required this.now,
    required this.accentColor,
    required this.showSeconds,
    required this.isCompact,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2;

    // 绘制 12 小时刻度
    for (int i = 0; i < 12; i++) {
      final angle = (i * 30) * math.pi / 180;
      final isMajor = i % 3 == 0;
      final tickLen = isCompact ? (isMajor ? 4.0 : 2.0) : (isMajor ? 7.0 : 4.0);
      final outer = Offset(
        center.dx + (radius - (isCompact ? 3 : 6)) * math.sin(angle),
        center.dy - (radius - (isCompact ? 3 : 6)) * math.cos(angle),
      );
      final inner = Offset(
        center.dx + (radius - (isCompact ? 3 : 6) - tickLen) * math.sin(angle),
        center.dy - (radius - (isCompact ? 3 : 6) - tickLen) * math.cos(angle),
      );
      final paint = Paint()
        ..color = isMajor
            ? Colors.white.withValues(alpha: 0.78)
            : Colors.white.withValues(alpha: 0.25)
        ..strokeWidth = isCompact ? 1.2 : (isMajor ? 2.0 : 1.2)
        ..strokeCap = StrokeCap.round;
      canvas.drawLine(inner, outer, paint);
    }

    // 时针
    final hourAngle = ((now.hour % 12) + now.minute / 60.0) * 30 * math.pi / 180;
    canvas.drawLine(
      center,
      Offset(
        center.dx + radius * 0.46 * math.sin(hourAngle),
        center.dy - radius * 0.46 * math.cos(hourAngle),
      ),
      Paint()
        ..color = accentColor
        ..strokeWidth = isCompact ? 2.4 : 4.2
        ..strokeCap = StrokeCap.round,
    );

    // 分针
    final minAngle = (now.minute + now.second / 60.0) * 6 * math.pi / 180;
    canvas.drawLine(
      center,
      Offset(
        center.dx + radius * 0.68 * math.sin(minAngle),
        center.dy - radius * 0.68 * math.cos(minAngle),
      ),
      Paint()
        ..color = Colors.white.withValues(alpha: 0.92)
        ..strokeWidth = isCompact ? 1.6 : 2.8
        ..strokeCap = StrokeCap.round,
    );

    // 秒针
    if (showSeconds) {
      final secAngle = now.second * 6 * math.pi / 180;
      canvas.drawLine(
        center,
        Offset(
          center.dx + radius * 0.76 * math.sin(secAngle),
          center.dy - radius * 0.76 * math.cos(secAngle),
        ),
        Paint()
          ..color = const Color(0xFFFF9F0A)
          ..strokeWidth = isCompact ? 0.9 : 1.4
          ..strokeCap = StrokeCap.round,
      );
    }

    // 中心轴点
    canvas.drawCircle(
      center,
      isCompact ? 2.2 : 3.8,
      Paint()..color = Colors.white,
    );
  }

  @override
  bool shouldRepaint(covariant _AnalogClockPainter oldDelegate) {
    return oldDelegate.now.second != now.second ||
        oldDelegate.now.minute != now.minute ||
        oldDelegate.accentColor != accentColor ||
        oldDelegate.showSeconds != showSeconds;
  }
}
