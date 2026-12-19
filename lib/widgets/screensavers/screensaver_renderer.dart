import 'dart:async';
import 'package:flutter/material.dart';
import '../../models/screensaver_config.dart';
import 'widgets_face.dart';
import 'float_face.dart';
import 'flip_face.dart';
import 'vocab_face.dart';
import 'sailboat_face.dart';
import 'ai_pet_face.dart';
import 'aquarium_face.dart';
import 'black_hole_face.dart';
import 'paper_diorama_face.dart';

/// 统一表盘渲染分发器（主卡片、两列缩略图、编辑预览、全屏待机共用）
class ScreensaverRenderer extends StatefulWidget {
  final ScreensaverConfig config;
  final bool isCompact;
  final bool forceNightRed;
  final int batteryLevel;
  final bool isCharging;
  final bool liveTick;
  final bool interactive;
  final double tiltX;
  final double shakeImpulse;

  const ScreensaverRenderer({
    super.key,
    required this.config,
    this.isCompact = false,
    this.forceNightRed = false,
    this.batteryLevel = 86,
    this.isCharging = false,
    this.liveTick = true,
    this.interactive = false,
    this.tiltX = 0.0,
    this.shakeImpulse = 0.0,
  });

  @override
  State<ScreensaverRenderer> createState() => _ScreensaverRendererState();
}

class _ScreensaverRendererState extends State<ScreensaverRenderer> {
  late DateTime _now;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _now = DateTime.now();
    if (widget.liveTick) {
      _startTimer();
    }
  }

  @override
  void didUpdateWidget(covariant ScreensaverRenderer oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.liveTick != widget.liveTick) {
      if (widget.liveTick) {
        _now = DateTime.now();
        _startTimer();
      } else {
        _timer?.cancel();
        _timer = null;
      }
    }
  }

  void _startTimer() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      final next = DateTime.now();
      // 未开启秒数且非单词卡/帆船时，仅在分钟跳变时才触发重建，大幅减少无效渲染
      final needsPerSecond = widget.config.showSeconds ||
          widget.config.type == ScreensaverType.vocab;
      if (needsPerSecond || next.minute != _now.minute) {
        setState(() => _now = next);
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  String _weekdayZh(int weekday) => FontStyleVariant.weekdayZh(weekday);

  @override
  Widget build(BuildContext context) {
    // 夜间红光模式开关开启，或环境光线传感器触发暗光时，生效低刺激暗红光
    final isNightRed = widget.forceNightRed || widget.config.nightRedMode;
    final effectiveColor = isNightRed
        ? ScreensaverDefaults.nightRedColor
        : widget.config.accentColor;

    Widget face;
    switch (widget.config.type) {
      case ScreensaverType.widgets:
        face = WidgetsFace(
          config: widget.config,
          now: _now,
          effectiveColor: effectiveColor,
          isCompact: widget.isCompact,
        );
        break;
      case ScreensaverType.float:
        face = FloatFace(
          config: widget.config,
          now: _now,
          effectiveColor: effectiveColor,
          isCompact: widget.isCompact,
        );
        break;
      case ScreensaverType.flip:
        face = FlipFace(
          config: widget.config,
          now: _now,
          effectiveColor: effectiveColor,
          isCompact: widget.isCompact,
          enableAnimation: widget.liveTick,
        );
        break;
      case ScreensaverType.vocab:
        face = VocabFace(
          config: widget.config,
          now: _now,
          effectiveColor: effectiveColor,
          isCompact: widget.isCompact,
          enableAnimation: widget.liveTick,
          interactive: widget.interactive,
        );
        break;
      case ScreensaverType.sailboat:
        face = SailboatFace(
          config: widget.config,
          now: _now,
          forceNightRed: isNightRed,
          isCompact: widget.isCompact,
          enableAnimation: widget.liveTick,
          tiltX: widget.tiltX,
          shakeImpulse: widget.shakeImpulse,
        );
        break;
      case ScreensaverType.aiPet:
        face = AiPetFace(
          config: widget.config,
          now: _now,
          effectiveColor: effectiveColor,
          isCompact: widget.isCompact,
          enableAnimation: widget.liveTick,
          interactive: widget.interactive,
          shakeImpulse: widget.shakeImpulse,
        );
        break;
      case ScreensaverType.aquarium:
        face = AquariumFace(
          config: widget.config,
          now: _now,
          effectiveColor: effectiveColor,
          isCompact: widget.isCompact,
          enableAnimation: widget.liveTick,
          forceNightRed: isNightRed,
        );
        break;
      case ScreensaverType.blackHole:
        face = BlackHoleFace(
          config: widget.config,
          now: _now,
          forceNightRed: isNightRed,
          isCompact: widget.isCompact,
          enableAnimation: widget.liveTick,
          interactive: widget.interactive,
          tiltX: widget.tiltX,
        );
        break;
      case ScreensaverType.paperDiorama:
        face = PaperDioramaFace(
          config: widget.config,
          now: _now,
          forceNightRed: isNightRed,
          isCompact: widget.isCompact,
          enableAnimation: widget.liveTick,
          interactive: widget.interactive,
          tiltX: widget.tiltX,
        );
        break;
    }

    final isAquariumInlineTime =
        widget.config.type == ScreensaverType.aquarium &&
            !widget.config.aquariumShowClock;
    final showInlineTimeInStatus = isAquariumInlineTime ||
        widget.config.type == ScreensaverType.aiPet ||
        widget.config.type == ScreensaverType.vocab;
    final hhmm =
        '${_now.hour.toString().padLeft(2, '0')}:${_now.minute.toString().padLeft(2, '0')}';
    final ss = _now.second.toString().padLeft(2, '0');
    final inlineTimeText =
        (isAquariumInlineTime && widget.config.showSeconds) ? '$hhmm:$ss' : hhmm;
    final leftStatusText = [
      if (widget.config.showDate)
        '${_now.month}月${_now.day}日 ${_weekdayZh(_now.weekday)}',
      if (showInlineTimeInStatus) inlineTimeText,
    ].join('  ');

    final hasTopStatus = !widget.isCompact &&
        (widget.config.showDate ||
            widget.config.showBattery ||
            showInlineTimeInStatus);

    final isFullBleedBackground =
        widget.config.type == ScreensaverType.sailboat ||
            widget.config.type == ScreensaverType.blackHole ||
            widget.config.type == ScreensaverType.paperDiorama;
    final useLightOverlayStatus = !isNightRed &&
        (widget.config.type == ScreensaverType.paperDiorama ||
            widget.config.type == ScreensaverType.blackHole);
    final statusTextColor = useLightOverlayStatus
        ? Colors.white.withValues(alpha: 0.82)
        : effectiveColor.withValues(alpha: 0.72);
    final statusShadows = useLightOverlayStatus
        ? const [Shadow(color: Color(0x88000000), blurRadius: 8)]
        : null;

    final topStatusWidget = hasTopStatus
        ? Padding(
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 4),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  leftStatusText,
                  style: TextStyle(
                    color: statusTextColor,
                    fontSize: 12,
                    fontWeight: FontWeight.w500,
                    fontFeatures: const [FontFeature.tabularFigures()],
                    shadows: statusShadows,
                  ),
                ),
                if (widget.config.showBattery)
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (widget.isCharging)
                        Padding(
                          padding: const EdgeInsets.only(right: 3),
                          child: Icon(
                            Icons.bolt_rounded,
                            size: 14,
                            color: useLightOverlayStatus
                                ? Colors.white.withValues(alpha: 0.88)
                                : effectiveColor.withValues(alpha: 0.82),
                          ),
                        ),
                      Text(
                        '${widget.batteryLevel}%',
                        style: TextStyle(
                          color: statusTextColor,
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          fontFeatures: const [FontFeature.tabularFigures()],
                          shadows: statusShadows,
                        ),
                      ),
                    ],
                  ),
              ],
            ),
          )
        : const SizedBox.shrink();

    // 全屏背景型屏保（漂浮帆船、奇点黑洞、光影纸雕）采用 Stack 铺满画布并悬浮叠加顶部状态栏，保持整体一致无顶部黑带
    if (isFullBleedBackground) {
      return Stack(
        fit: StackFit.expand,
        children: [
          face,
          if (hasTopStatus)
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              child: IgnorePointer(child: topStatusWidget),
            ),
        ],
      );
    }

    // 其余屏保采用 Column 独立分区，物理隔离顶部状态栏与主体内容，彻底杜绝重合
    if (hasTopStatus) {
      return Column(
        children: [
          topStatusWidget,
          Expanded(
            child: ClipRect(
              child: Center(child: face),
            ),
          ),
        ],
      );
    }

    return Center(child: face);
  }
}
