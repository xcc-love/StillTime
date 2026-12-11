import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/screensaver_config.dart';
import '../models/vocab_word.dart';
import '../services/vocab_service.dart';
import '../widgets/ios_controls.dart';
import '../widgets/screensavers/screensaver_renderer.dart';
import 'vocab_manager_sheet.dart';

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

class _EditorSheetState extends State<EditorSheet> with WidgetsBindingObserver {
  late ScreensaverConfig _draft;
  late TextEditingController _textController;
  int _starredCount = 0;
  bool _isPreviewActive = true;

  static const List<String> _presetPhrases = [
    '保持专注',
    '此刻刚好',
    'STAY STILL',
    '早睡早起',
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _draft = widget.initialConfig;
    _textController = TextEditingController(text: _draft.sanitizedCustomText);
    if (_draft.type == ScreensaverType.vocab) {
      _refreshStarredCount();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // 当待机页覆盖或切后台时，立即暂停编辑页预览动画，杜绝双重动画消耗资源
    final active = state == AppLifecycleState.resumed;
    if (mounted && _isPreviewActive != active) {
      setState(() => _isPreviewActive = active);
    }
  }

  Future<void> _refreshStarredCount() async {
    final starred = await VocabService.loadStarredWords();
    if (mounted) {
      setState(() => _starredCount = starred.length);
    }
  }

  Future<void> _showCustomNumberDialog({
    required String title,
    required String hint,
    required int min,
    required int max,
    required int initialValue,
    required ValueChanged<int> onConfirm,
  }) async {
    final res = await showDialog<int>(
      context: context,
      builder: (_) => CustomNumberDialog(
        title: title,
        hint: hint,
        min: min,
        max: max,
        initialValue: initialValue,
      ),
    );
    if (res != null && mounted) {
      onConfirm(res);
    }
  }

  Future<void> _openStarredManager() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const StarredBookManagerSheet(),
    );
    await _refreshStarredCount();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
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
    final currentPalettes = ScreensaverDefaults.palettesFor(_draft.type);
    final currentColorName = currentPalettes
        .firstWhere(
          (p) => p.hex == _draft.colorHex,
          orElse: () => AppleColorOption(
            id: 'custom',
            name: '专属配色',
            hex: _draft.colorHex,
          ),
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
              child: IgnorePointer(
                child: ScreensaverRenderer(
                  config: _draft,
                  isCompact: false,
                  liveTick: _isPreviewActive,
                  interactive: false,
                ),
              ),
            ),
          ),

          // 个性化参数表单
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 24),
              children: [
                // 0. 自定义文字（英语单词卡不展示该项）
                if (_draft.type != ScreensaverType.vocab) ...[
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        '卡片自定义文字',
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
                          color: textLen >=
                                  ScreensaverDefaults.maxCustomTextLength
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
                      hintStyle: TextStyle(
                          color: Colors.white.withValues(alpha: 0.3)),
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
                ],

                // 1. 色调与氛围（漂浮帆船不设置液体颜色，改为时段氛围选择）
                if (_draft.type != ScreensaverType.sailboat) ...[
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        _draft.type == ScreensaverType.vocab ? '单词颜色' : '色调与氛围',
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
                    options: currentPalettes,
                    onSelect: (option) {
                      setState(() {
                        _draft = _draft.copyWith(colorHex: option.hex);
                      });
                    },
                  ),
                ] else ...[
                  Text(
                    '天色与背景光晕',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: Colors.white.withValues(alpha: 0.6),
                    ),
                  ),
                  const SizedBox(height: 10),
                  IosSegmentedControl<SailboatAtmosphere>(
                    value: _draft.sailboatAtmosphere,
                    items: const [
                      (SailboatAtmosphere.auto, '自动'),
                      (SailboatAtmosphere.day, '白天'),
                      (SailboatAtmosphere.dusk, '黄昏'),
                      (SailboatAtmosphere.night, '夜晚'),
                    ],
                    onChanged: (v) {
                      setState(
                          () => _draft = _draft.copyWith(sailboatAtmosphere: v));
                    },
                  ),
                ],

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

                // 2.5 英语单词卡专属设置（仅 vocab 类型显示）
                if (_draft.type == ScreensaverType.vocab) ...[
                  Text(
                    '词书与展示设置',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: Colors.white.withValues(alpha: 0.6),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: VocabBook.values.map((book) {
                      final selected = _draft.vocabBook == book;
                      return GestureDetector(
                        onTap: () => setState(
                            () => _draft = _draft.copyWith(vocabBook: book)),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 7,
                          ),
                          decoration: BoxDecoration(
                            color: selected
                                ? Colors.white
                                : const Color(0xFF2C2C2E),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: Colors.white.withValues(alpha: 0.08),
                            ),
                          ),
                          child: Text(
                            book.label,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                              color: selected
                                  ? Colors.black
                                  : Colors.white.withValues(alpha: 0.8),
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 10),
                  GestureDetector(
                    onTap: _openStarredManager,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 11,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.06),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.08),
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.star_rounded,
                            size: 18,
                            color: Color(0xFFFF9F0A),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              '管理生词本 / 手动添加单词（当前 $_starredCount 词）',
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w500,
                                color: Colors.white,
                              ),
                            ),
                          ),
                          Icon(
                            Icons.chevron_right_rounded,
                            size: 18,
                            color: Colors.white.withValues(alpha: 0.45),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    decoration: BoxDecoration(
                      color: const Color(0xFF2C2C2E).withValues(alpha: 0.72),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                          color: Colors.white.withValues(alpha: 0.06)),
                    ),
                    child: Column(
                      children: [
                        _ChoiceRow<int>(
                          title: '展示数量',
                          options: const [20, 50],
                          value: _draft.vocabWordCount,
                          labelBuilder: (v) => '$v词',
                          onChanged: (v) => setState(() =>
                              _draft = _draft.copyWith(vocabWordCount: v)),
                          onCustomTap: () => _showCustomNumberDialog(
                            title: '自定义展示数量',
                            hint: '输入 1 ~ 200 之间的数量',
                            min: 1,
                            max: 200,
                            initialValue: _draft.vocabWordCount,
                            onConfirm: (n) => setState(() =>
                                _draft = _draft.copyWith(vocabWordCount: n)),
                          ),
                        ),
                        Divider(
                            height: 1,
                            color: Colors.white.withValues(alpha: 0.06)),
                        _ChoiceRow<int>(
                          title: '切换间隔',
                          options: const [10, 15],
                          value: _draft.vocabIntervalSec,
                          labelBuilder: (v) => '${v}s',
                          onChanged: (v) => setState(() =>
                              _draft = _draft.copyWith(vocabIntervalSec: v)),
                          onCustomTap: () => _showCustomNumberDialog(
                            title: '自定义切换间隔',
                            hint: '输入 5 ~ 300 之间的秒数',
                            min: 5,
                            max: 300,
                            initialValue: _draft.vocabIntervalSec,
                            onConfirm: (n) => setState(() =>
                                _draft = _draft.copyWith(vocabIntervalSec: n)),
                          ),
                        ),
                        Divider(
                            height: 1,
                            color: Colors.white.withValues(alpha: 0.06)),
                        IosSwitchRow(
                          title: '显示音标与词书标签',
                          value: _draft.vocabShowPhonetic,
                          onChanged: (v) => setState(() =>
                              _draft = _draft.copyWith(vocabShowPhonetic: v)),
                        ),
                        Divider(
                            height: 1,
                            color: Colors.white.withValues(alpha: 0.06)),
                        IosSwitchRow(
                          title: '显示双语例句（点击可朗读）',
                          value: _draft.vocabShowExample,
                          onChanged: (v) => setState(() =>
                              _draft = _draft.copyWith(vocabShowExample: v)),
                        ),
                        Divider(
                            height: 1,
                            color: Colors.white.withValues(alpha: 0.06)),
                        IosSwitchRow(
                          title: '限制展示时间段',
                          subtitle: _draft.vocabScheduleEnabled
                              ? '${_draft.vocabStartHour.toString().padLeft(2, '0')}:00 - ${_draft.vocabEndHour.toString().padLeft(2, '0')}:00 展示单词'
                              : '全天任意时刻均可展示',
                          value: _draft.vocabScheduleEnabled,
                          onChanged: (v) => setState(() => _draft =
                              _draft.copyWith(vocabScheduleEnabled: v)),
                        ),
                        if (_draft.vocabScheduleEnabled)
                          Padding(
                            padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                            child: Row(
                              children: [
                                Expanded(
                                  child: _HourStepper(
                                    label: '开始',
                                    hour: _draft.vocabStartHour,
                                    onChanged: (h) => setState(() => _draft =
                                        _draft.copyWith(vocabStartHour: h)),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: _HourStepper(
                                    label: '结束',
                                    hour: _draft.vocabEndHour,
                                    onChanged: (h) => setState(() => _draft =
                                        _draft.copyWith(vocabEndHour: h)),
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 22),
                ],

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
                      if (_draft.type == ScreensaverType.sailboat) ...[
                        Divider(
                            height: 1,
                            color: Colors.white.withValues(alpha: 0.06)),
                        IosSwitchRow(
                          title: '重力感应晃动',
                          subtitle: '倾斜或晃动手机时液体与小船随之摆动',
                          value: _draft.sailboatMotionEnabled,
                          onChanged: (v) => setState(() => _draft =
                              _draft.copyWith(sailboatMotionEnabled: v)),
                        ),
                      ],
                      if (_draft.type != ScreensaverType.vocab &&
                          _draft.type != ScreensaverType.sailboat) ...[
                        Divider(
                            height: 1,
                            color: Colors.white.withValues(alpha: 0.06)),
                        IosSwitchRow(
                          title: '秒数 / 动态秒针',
                          value: _draft.showSeconds,
                          onChanged: (v) => setState(
                              () => _draft = _draft.copyWith(showSeconds: v)),
                        ),
                      ],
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
                        subtitle: '开启后立即切换为低刺激护眼暗红光',
                        value: _draft.nightRedMode,
                        onChanged: (v) => setState(
                            () => _draft = _draft.copyWith(nightRedMode: v)),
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

class _ChoiceRow<T> extends StatelessWidget {
  final String title;
  final List<T> options;
  final T value;
  final String Function(T) labelBuilder;
  final ValueChanged<T> onChanged;
  final VoidCallback? onCustomTap;

  const _ChoiceRow({
    required this.title,
    required this.options,
    required this.value,
    required this.labelBuilder,
    required this.onChanged,
    this.onCustomTap,
  });

  @override
  Widget build(BuildContext context) {
    final isCustomSelected = onCustomTap != null && !options.contains(value);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      child: Row(
        children: [
          Text(
            title,
            style: TextStyle(
              fontSize: 14,
              color: Colors.white.withValues(alpha: 0.9),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Align(
              alignment: Alignment.centerRight,
              child: Wrap(
                spacing: 6,
                runSpacing: 6,
                alignment: WrapAlignment.end,
                children: [
                  ...options.map((opt) {
                    final selected = opt == value;
                    return GestureDetector(
                      onTap: () => onChanged(opt),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: selected
                              ? Colors.white
                              : Colors.white.withValues(alpha: 0.08),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          labelBuilder(opt),
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            color: selected
                                ? Colors.black
                                : Colors.white.withValues(alpha: 0.72),
                          ),
                        ),
                      ),
                    );
                  }),
                  if (onCustomTap != null)
                    GestureDetector(
                      onTap: onCustomTap,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: isCustomSelected
                              ? const Color(0xFF0A84FF)
                              : Colors.white.withValues(alpha: 0.08),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              isCustomSelected ? labelBuilder(value) : '自定义',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w600,
                                color: isCustomSelected
                                    ? Colors.white
                                    : const Color(0xFF0A84FF),
                              ),
                            ),
                            const SizedBox(width: 3),
                            Icon(
                              Icons.edit_rounded,
                              size: 12,
                              color: isCustomSelected
                                  ? Colors.white.withValues(alpha: 0.9)
                                  : const Color(0xFF0A84FF),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _HourStepper extends StatelessWidget {
  final String label;
  final int hour;
  final ValueChanged<int> onChanged;

  const _HourStepper({
    required this.label,
    required this.hour,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.32),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            '$label ${hour.toString().padLeft(2, '0')}:00',
            style: const TextStyle(fontSize: 12.5, color: Colors.white),
          ),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              GestureDetector(
                onTap: () => onChanged((hour + 23) % 24),
                child: Icon(Icons.remove_circle_outline,
                    size: 18, color: Colors.white.withValues(alpha: 0.65)),
              ),
              const SizedBox(width: 8),
              GestureDetector(
                onTap: () => onChanged((hour + 1) % 24),
                child: Icon(Icons.add_circle_outline,
                    size: 18, color: Colors.white.withValues(alpha: 0.65)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
