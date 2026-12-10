import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/screensaver_config.dart';
import '../widgets/ios_controls.dart';
import '../widgets/screensavers/screensaver_renderer.dart';

/// 编辑弹窗返回结果
class EditorSheetResult {
  final ScreensaverConfig updatedConfig;
  final bool setAsActive;

  const EditorSheetResult({
    required this.updatedConfig,
    required this.setAsActive,
  });
}

/// 底部弹出个性化编辑抽屉
class EditorSheet extends StatefulWidget {
  final ScreensaverConfig initialConfig;
  final bool isCurrentlyActive;

  const EditorSheet({
    super.key,
    required this.initialConfig,
    required this.isCurrentlyActive,
  });

  static Future<EditorSheetResult?> show(
    BuildContext context, {
    required ScreensaverConfig config,
    required bool isCurrentlyActive,
  }) {
    return showModalBottomSheet<EditorSheetResult>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => EditorSheet(
        initialConfig: config,
        isCurrentlyActive: isCurrentlyActive,
      ),
    );
  }

  @override
  State<EditorSheet> createState() => _EditorSheetState();
}

class _EditorSheetState extends State<EditorSheet> {
  late ScreensaverConfig _draft;
  late TextEditingController _textController;

  static const List<String> _presetPhrases = [
    '保持专注',
    '此刻刚好',
    'STAY STILL',
    '早睡早起',
  ];

  @override
  void initState() {
    super.initState();
    _draft = widget.initialConfig;
    _textController = TextEditingController(text: _draft.sanitizedCustomText);
  }

  @override
  void dispose() {
    _textController.dispose();
    super.dispose();
  }

  void _applyText(String value) {
    final clipped = value.length > ScreensaverDefaults.maxCustomTextLength
        ? value.substring(0, ScreensaverDefaults.maxCustomTextLength)
        : value;
    if (_textController.text != clipped) {
      _textController.value = TextEditingValue(
        text: clipped,
        selection: TextSelection.collapsed(offset: clipped.length),
      );
    }
    setState(() {
      _draft = _draft.copyWith(customText: clipped);
    });
  }

  @override
  Widget build(BuildContext context) {
    final maxHeight = MediaQuery.of(context).size.height * 0.92;
    final currentColorName = ScreensaverDefaults.palettes
        .firstWhere(
          (p) => p.hex == _draft.colorHex,
          orElse: () => ScreensaverDefaults.palettes.first,
        )
        .name;
    final textLen = _draft.customText.length;

    return Container(
      height: maxHeight,
      decoration: const BoxDecoration(
        color: Color(0xFF1C1C1E),
        borderRadius: BorderRadius.vertical(top: Radius.circular(32)),
        border: Border(
          top: BorderSide(color: Color(0x26FFFFFF), width: 0.8),
        ),
      ),
      child: Column(
        children: [
          // 顶部拖拽条 + 导航栏
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
            child: Column(
              children: [
                Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.25),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    GestureDetector(
                      onTap: () => Navigator.of(context).pop(),
                      child: Text(
                        '取消',
                        style: TextStyle(
                          fontSize: 15,
                          color: Colors.white.withValues(alpha: 0.65),
                        ),
                      ),
                    ),
                    Text(
                      _draft.name,
                      style: const TextStyle(
                        fontSize: 15.5,
                        fontWeight: FontWeight.w600,
                        color: Colors.white,
                      ),
                    ),
                    GestureDetector(
                      onTap: () => Navigator.of(context).pop(
                        EditorSheetResult(
                          updatedConfig: _draft,
                          setAsActive: widget.isCurrentlyActive,
                        ),
                      ),
                      child: const Text(
                        '完成',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF0A84FF),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          // 实时横屏预览区
          Container(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 14),
            decoration: BoxDecoration(
              color: Colors.black.withValues(alpha: 0.35),
              border: Border.symmetric(
                horizontal: BorderSide(
                  color: Colors.white.withValues(alpha: 0.06),
                ),
              ),
            ),
            child: TitaniumPreviewFrame(
              outerRadius: 22,
              child: ScreensaverRenderer(
                config: _draft,
                isCompact: false,
              ),
            ),
          ),

          // 个性化参数表单
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 24),
              children: [
                // 0. 自定义文字（限制最多 12 字）
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      '表盘自定义文字',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                        color: Colors.white.withValues(alpha: 0.6),
                      ),
                    ),
                    Text(
                      '$textLen/${ScreensaverDefaults.maxCustomTextLength}',
                      style: TextStyle(
                        fontSize: 12,
                        fontFeatures: const [FontFeature.tabularFigures()],
                        color: textLen >= ScreensaverDefaults.maxCustomTextLength
                            ? const Color(0xFFFF9F0A)
                            : Colors.white.withValues(alpha: 0.45),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _textController,
                  maxLength: ScreensaverDefaults.maxCustomTextLength,
                  maxLengthEnforcement: MaxLengthEnforcement.enforced,
                  onChanged: _applyText,
                  style: const TextStyle(color: Colors.white, fontSize: 14.5),
                  decoration: InputDecoration(
                    counterText: '',
                    hintText: '输入短句（最多 12 字）',
                    hintStyle:
                        TextStyle(color: Colors.white.withValues(alpha: 0.3)),
                    filled: true,
                    fillColor: const Color(0xFF2C2C2E),
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 12,
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: BorderSide(
                        color: Colors.white.withValues(alpha: 0.08),
                      ),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: BorderSide(
                        color: Colors.white.withValues(alpha: 0.08),
                      ),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: BorderSide(
                        color: Colors.white.withValues(alpha: 0.3),
                      ),
                    ),
                    suffixIcon: textLen > 0
                        ? IconButton(
                            icon: Icon(
                              Icons.cancel_rounded,
                              size: 18,
                              color: Colors.white.withValues(alpha: 0.45),
                            ),
                            onPressed: () => _applyText(''),
                          )
                        : null,
                  ),
                ),
                const SizedBox(height: 8),
                SizedBox(
                  height: 30,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _presetPhrases.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (_, idx) {
                      final phrase = _presetPhrases[idx];
                      return GestureDetector(
                        onTap: () => _applyText(phrase),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 11,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.07),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            phrase,
                            style: TextStyle(
                              fontSize: 11.5,
                              color: Colors.white.withValues(alpha: 0.72),
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),

                const SizedBox(height: 22),

                // 1. 色调与氛围
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      '色调与氛围',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                        color: Colors.white.withValues(alpha: 0.6),
                      ),
                    ),
                    Text(
                      currentColorName,
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.white.withValues(alpha: 0.45),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                AppleColorSelector(
                  selectedHex: _draft.colorHex,
                  onSelect: (option) {
                    setState(() {
                      _draft = _draft.copyWith(colorHex: option.hex);
                    });
                  },
                ),

                const SizedBox(height: 22),

                // 2. 数字与排版风格
                Text(
                  '数字与排版风格',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: Colors.white.withValues(alpha: 0.6),
                  ),
                ),
                const SizedBox(height: 10),
                IosSegmentedControl<FontStyleVariant>(
                  value: _draft.fontVariant,
                  items: const [
                    (FontStyleVariant.rounded, '圆润现代'),
                    (FontStyleVariant.classic, '纤细经典'),
                    (FontStyleVariant.heavy, '厚重冲击'),
                  ],
                  onChanged: (v) {
                    setState(() => _draft = _draft.copyWith(fontVariant: v));
                  },
                ),

                const SizedBox(height: 22),

                // 3. 小组件与护眼开关组
                Text(
                  '小组件与护眼',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: Colors.white.withValues(alpha: 0.6),
                  ),
                ),
                const SizedBox(height: 10),
                Container(
                  decoration: BoxDecoration(
                    color: const Color(0xFF2C2C2E).withValues(alpha: 0.72),
                    borderRadius: BorderRadius.circular(16),
                    border:
                        Border.all(color: Colors.white.withValues(alpha: 0.06)),
                  ),
                  child: Column(
                    children: [
                      IosSwitchRow(
                        title: '日期与星期',
                        value: _draft.showDate,
                        onChanged: (v) => setState(
                            () => _draft = _draft.copyWith(showDate: v)),
                      ),
                      Divider(
                          height: 1,
                          color: Colors.white.withValues(alpha: 0.06)),
                      IosSwitchRow(
                        title: '秒数 / 动态秒针',
                        value: _draft.showSeconds,
                        onChanged: (v) => setState(
                            () => _draft = _draft.copyWith(showSeconds: v)),
                      ),
                      Divider(
                          height: 1,
                          color: Colors.white.withValues(alpha: 0.06)),
                      IosSwitchRow(
                        title: '电量与充电角标',
                        value: _draft.showBattery,
                        onChanged: (v) => setState(
                            () => _draft = _draft.copyWith(showBattery: v)),
                      ),
                      Divider(
                          height: 1,
                          color: Colors.white.withValues(alpha: 0.06)),
                      IosSwitchRow(
                        title: '夜间红光模式',
                        subtitle: '暗光环境自动转为低刺激红光',
                        value: _draft.nightRedMode,
                        onChanged: (v) => setState(
                            () => _draft = _draft.copyWith(nightRedMode: v)),
                      ),
                      Divider(
                          height: 1,
                          color: Colors.white.withValues(alpha: 0.06)),
                      IosSwitchRow(
                        title: 'OLED 防烧屏位移',
                        subtitle: '每分钟像素级微幅移动',
                        value: _draft.burnInProtection,
                        onChanged: (v) => setState(() =>
                            _draft = _draft.copyWith(burnInProtection: v)),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 22),

                // 4. 画面缩放
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      '画面缩放',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                        color: Colors.white.withValues(alpha: 0.6),
                      ),
                    ),
                    Text(
                      '${(_draft.scale * 100).round()}%',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                        fontFeatures: const [FontFeature.tabularFigures()],
                        color: Colors.white.withValues(alpha: 0.8),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                  decoration: BoxDecoration(
                    color: const Color(0xFF2C2C2E).withValues(alpha: 0.72),
                    borderRadius: BorderRadius.circular(16),
                    border:
                        Border.all(color: Colors.white.withValues(alpha: 0.06)),
                  ),
                  child: Row(
                    children: [
                      Text('小',
                          style: TextStyle(
                              fontSize: 12,
                              color: Colors.white.withValues(alpha: 0.4))),
                      Expanded(
                        child: Slider(
                          value: _draft.scale,
                          min: 0.85,
                          max: 1.15,
                          divisions: 6,
                          activeColor: Colors.white,
                          inactiveColor: Colors.white.withValues(alpha: 0.16),
                          onChanged: (v) {
                            setState(
                                () => _draft = _draft.copyWith(scale: v));
                          },
                        ),
                      ),
                      Text('大',
                          style: TextStyle(
                              fontSize: 13,
                              color: Colors.white.withValues(alpha: 0.4))),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // 底部主按钮：保存并设为当前屏保
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
              decoration: BoxDecoration(
                color: const Color(0xFF1C1C1E),
                border: Border(
                  top: BorderSide(color: Colors.white.withValues(alpha: 0.08)),
                ),
              ),
              child: SizedBox(
                width: double.infinity,
                height: 50,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: Colors.black,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  onPressed: () {
                    Navigator.of(context).pop(
                      EditorSheetResult(
                        updatedConfig: _draft,
                        setAsActive: true,
                      ),
                    );
                  },
                  child: const Text(
                    '设为当前待机屏幕',
                    style: TextStyle(
                      fontSize: 15.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
