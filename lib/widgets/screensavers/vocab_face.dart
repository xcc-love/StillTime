import 'dart:async';
import 'package:flutter/material.dart';
import '../../models/screensaver_config.dart';
import '../../models/vocab_word.dart';
import '../../services/tts_service.dart';
import '../../services/vocab_service.dart';

/// 屏保四：苹果风极简英语单词卡
/// 支持：词书筛选、字体排版风格、强调色仅作用于单词、点击单词/例句朗读并在播完后恢复倒计时
class VocabFace extends StatefulWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final Color effectiveColor;
  final bool isCompact;
  final bool enableAnimation;
  final bool interactive;

  const VocabFace({
    super.key,
    required this.config,
    required this.now,
    required this.effectiveColor,
    this.isCompact = false,
    this.enableAnimation = false,
    this.interactive = false,
  });

  @override
  State<VocabFace> createState() => _VocabFaceState();
}

class _VocabFaceState extends State<VocabFace> {
  List<VocabWord> _deck = const [];
  Set<String> _starred = {};
  Set<String> _known = {};
  int _index = 0;
  bool _loading = true;
  bool _isSpeakingWord = false;
  bool _isSpeakingExample = false;
  Timer? _autoNextTimer;

  static const VocabWord _fallbackPreviewWord = VocabWord(
    word: 'resilient',
    phonetic: '/rɪˈzɪliənt/',
    meaning: 'adj. 有弹性的；能迅速恢复的，有韧性的',
    example: 'She proved remarkably resilient in the face of adversity.',
    exampleZh: '她在逆境中表现出了惊人的韧性。',
    book: 'ielts',
  );

  @override
  void initState() {
    super.initState();
    if (!widget.isCompact) {
      _loadDeck();
    } else {
      _loading = false;
    }
  }

  @override
  void didUpdateWidget(covariant VocabFace oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!widget.isCompact &&
        (oldWidget.config.vocabBook != widget.config.vocabBook ||
            oldWidget.config.vocabWordCount != widget.config.vocabWordCount ||
            oldWidget.config.vocabIntervalSec !=
                widget.config.vocabIntervalSec)) {
      _loadDeck();
    } else if (oldWidget.enableAnimation != widget.enableAnimation) {
      _restartAutoTimer();
    }
  }

  @override
  void dispose() {
    _autoNextTimer?.cancel();
    super.dispose();
  }

  Future<void> _loadDeck() async {
    final deck = await VocabService.getDeck(
      book: widget.config.vocabBook,
      maxCount: widget.config.vocabWordCount,
    );
    final starred = await VocabService.loadStarredWords();
    final known = await VocabService.loadKnownWords();
    if (!mounted) return;
    setState(() {
      _deck = deck;
      _starred = starred;
      _known = known;
      _index = 0;
      _loading = false;
    });
    _prefetchCurrentCard();
    _restartAutoTimer();
  }

  /// 后台静默预合成当前卡片的单词与例句音频，使点击朗读秒出声
  void _prefetchCurrentCard() {
    if (!widget.interactive || widget.isCompact || _deck.isEmpty) return;
    final current = _deck[_index % _deck.length];
    unawaited(
      TtsService.prefetch(current.word, lang: 'en-US').then((_) {
        if (mounted &&
            widget.config.vocabShowExample &&
            current.example.trim().isNotEmpty) {
          return TtsService.prefetch(current.example, lang: 'en-US');
        }
      }),
    );
  }

  /// 重新开启自动切换倒计时（仅在开启动画预览或全屏待机时启用）
  void _restartAutoTimer() {
    _autoNextTimer?.cancel();
    if (!widget.enableAnimation || widget.isCompact || _deck.length <= 1) return;
    if (_isSpeakingWord || _isSpeakingExample) return;

    final sec = widget.config.vocabIntervalSec.clamp(5, 120);
    _autoNextTimer = Timer.periodic(Duration(seconds: sec), (_) {
      if (mounted && !_isSpeakingWord && !_isSpeakingExample) {
        _nextWord();
      }
    });
  }

  void _prevWord() {
    if (_deck.isEmpty) return;
    setState(() {
      _index = (_index - 1 + _deck.length) % _deck.length;
    });
    _prefetchCurrentCard();
    _restartAutoTimer();
  }

  void _nextWord() {
    if (_deck.isEmpty) return;
    setState(() {
      _index = (_index + 1) % _deck.length;
    });
    _prefetchCurrentCard();
    _restartAutoTimer();
  }

  /// 点击朗读单词：先暂停自动切换，播完后再重新开始倒计时
  Future<void> _speakWord(String word) async {
    _autoNextTimer?.cancel();
    setState(() {
      _isSpeakingWord = true;
      _isSpeakingExample = false;
    });
    await TtsService.speak(word).timeout(
      const Duration(seconds: 6),
      onTimeout: () {},
    );
    if (!mounted) return;
    setState(() => _isSpeakingWord = false);
    _restartAutoTimer();
  }

  /// 点击朗读例句：先暂停自动切换，播完后再重新开始倒计时
  Future<void> _speakExample(String sentence) async {
    _autoNextTimer?.cancel();
    setState(() {
      _isSpeakingExample = true;
      _isSpeakingWord = false;
    });
    await TtsService.speak(sentence).timeout(
      const Duration(seconds: 10),
      onTimeout: () {},
    );
    if (!mounted) return;
    setState(() => _isSpeakingExample = false);
    _restartAutoTimer();
  }

  Future<void> _toggleStar(String word) async {
    _autoNextTimer?.cancel();
    final updated = await VocabService.toggleStarred(word);
    if (!mounted) return;
    setState(() => _starred = updated);
    _restartAutoTimer();
  }

  Future<void> _toggleKnown(String word) async {
    _autoNextTimer?.cancel();
    final updated = await VocabService.toggleKnown(word);
    if (!mounted) return;
    setState(() => _known = updated);
    if (updated.contains(word) && _deck.length > 1) {
      Future.delayed(const Duration(milliseconds: 240), () {
        if (mounted) _nextWord();
      });
    } else {
      _restartAutoTimer();
    }
  }

  FontWeight _wordFontWeight() {
    switch (widget.config.fontVariant) {
      case FontStyleVariant.classic:
        return FontWeight.w300;
      case FontStyleVariant.heavy:
        return FontWeight.w900;
      case FontStyleVariant.rounded:
        return FontWeight.w700;
    }
  }

  double _wordLetterSpacing() {
    switch (widget.config.fontVariant) {
      case FontStyleVariant.classic:
        return -0.2;
      case FontStyleVariant.heavy:
        return -1.6;
      case FontStyleVariant.rounded:
        return -0.8;
    }
  }

  String _pad2(int v) => v.toString().padLeft(2, '0');

  @override
  Widget build(BuildContext context) {
    final wordColor = widget.effectiveColor;

    // 紧凑缩略图模式（颜色仅作用于单词）
    if (widget.isCompact) {
      return Transform.scale(
        scale: widget.config.scale,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                _fallbackPreviewWord.word,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: wordColor,
                  fontSize: 21,
                  fontWeight: _wordFontWeight(),
                  letterSpacing: _wordLetterSpacing(),
                ),
              ),
              if (widget.config.vocabShowPhonetic) ...[
                const SizedBox(height: 2),
                Text(
                  _fallbackPreviewWord.phonetic,
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.6),
                    fontSize: 9.5,
                  ),
                ),
              ],
              const SizedBox(height: 4),
              Text(
                '有韧性的 · 迅速恢复',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.65),
                  fontSize: 10,
                ),
              ),
            ],
          ),
        ),
      );
    }

    // 非学习时间段回退为极简休息时钟
    if (widget.enableAnimation &&
        !widget.config.isWithinVocabSchedule(widget.now)) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            '${_pad2(widget.now.hour)}:${_pad2(widget.now.minute)}',
            style: TextStyle(
              color: wordColor,
              fontSize: 64,
              fontWeight: FontWeight.w300,
              letterSpacing: -2,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
          const SizedBox(height: 6),
          Text(
            '休息时段 · 单词将在 ${widget.config.vocabStartHour.toString().padLeft(2, '0')}:00 恢复展示',
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.45),
              fontSize: 12.5,
            ),
          ),
        ],
      );
    }

    if (_loading) {
      return const SizedBox.shrink();
    }

    // 生词本为空时的友好提示
    if (widget.config.vocabBook == VocabBook.starred && _deck.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.star_border_rounded,
              size: 36,
              color: wordColor.withValues(alpha: 0.8),
            ),
            const SizedBox(height: 10),
            const Text(
              '生词本暂无单词',
              style: TextStyle(
                color: Colors.white,
                fontSize: 18,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              '可在编辑设置中“管理生词本”，或待机时点击星标 ★ 收藏',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.5),
                fontSize: 12,
              ),
            ),
          ],
        ),
      );
    }

    final currentWord =
        _deck.isNotEmpty ? _deck[_index % _deck.length] : _fallbackPreviewWord;
    final isStarred = _starred.contains(currentWord.word);
    final isKnown = _known.contains(currentWord.word);

    return LayoutBuilder(
      builder: (context, constraints) {
        final isSmallPreview = constraints.maxHeight < 250;
        final wordSize = isSmallPreview ? 22.0 : 48.0;
        final meaningSize = isSmallPreview ? 10.5 : 17.0;
        final exampleSize = isSmallPreview ? 10.0 : 14.0;

        return GestureDetector(
          behavior: HitTestBehavior.translucent,
          onHorizontalDragEnd: widget.interactive
              ? (details) {
                  final vx = details.primaryVelocity ?? 0;
                  if (vx < -220) {
                    _nextWord();
                  } else if (vx > 220) {
                    _prevWord();
                  }
                }
              : null,
          child: Transform.scale(
            scale: widget.config.scale,
            child: Padding(
              padding: EdgeInsets.fromLTRB(
                isSmallPreview ? 18 : 44,
                isSmallPreview ? 2 : 0,
                isSmallPreview ? 18 : 44,
                isSmallPreview ? 8 : 0,
              ),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: ConstrainedBox(
                  constraints: BoxConstraints(
                    maxWidth: (constraints.maxWidth - (isSmallPreview ? 36 : 88))
                        .clamp(120.0, 900.0),
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                  AnimatedSwitcher(
                    duration: const Duration(milliseconds: 280),
                    switchInCurve: Curves.easeOutCubic,
                    switchOutCurve: Curves.easeInCubic,
                    child: Column(
                      key: ValueKey(currentWord.word),
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        // 单词主体（全屏交互模式下点击可朗读）
                        GestureDetector(
                          onTap: widget.interactive
                              ? () => _speakWord(currentWord.word)
                              : null,
                          child: AnimatedScale(
                            scale: _isSpeakingWord ? 1.03 : 1.0,
                            duration: const Duration(milliseconds: 180),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              crossAxisAlignment: CrossAxisAlignment.center,
                              children: [
                                Flexible(
                                  child: Text(
                                    currentWord.word,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      color: wordColor,
                                      fontSize: wordSize,
                                      fontWeight: _wordFontWeight(),
                                      letterSpacing: _wordLetterSpacing(),
                                      height: 1.08,
                                    ),
                                  ),
                                ),
                                SizedBox(width: isSmallPreview ? 5 : 8),
                                Icon(
                                  Icons.volume_up_rounded,
                                  size: isSmallPreview ? 14 : 21,
                                  color: _isSpeakingWord
                                      ? wordColor
                                      : Colors.white.withValues(alpha: 0.4),
                                ),
                              ],
                            ),
                          ),
                        ),

                        // 音标 + 词书标签（保持中性白灰）
                        if (widget.config.vocabShowPhonetic) ...[
                          SizedBox(height: isSmallPreview ? 2 : 6),
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                currentWord.phonetic,
                                style: TextStyle(
                                  color: Colors.white.withValues(alpha: 0.72),
                                  fontSize: isSmallPreview ? 10.5 : 15,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Container(
                                padding: EdgeInsets.symmetric(
                                  horizontal: isSmallPreview ? 5 : 7,
                                  vertical: isSmallPreview ? 1 : 2,
                                ),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.08),
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Text(
                                  currentWord.book.toUpperCase(),
                                  style: TextStyle(
                                    color: Colors.white.withValues(alpha: 0.62),
                                    fontSize: isSmallPreview ? 8.5 : 10,
                                    fontWeight: FontWeight.w600,
                                    letterSpacing: 0.6,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],

                        // 中文翻译
                        SizedBox(height: isSmallPreview ? 4 : 12),
                        Text(
                          currentWord.meaning,
                          maxLines: isSmallPreview ? 1 : 2,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.88),
                            fontSize: meaningSize,
                            fontWeight: FontWeight.w500,
                          ),
                        ),

                        // 双语例句（全屏交互模式下点击可直接朗读例句）
                        if (widget.config.vocabShowExample) ...[
                          SizedBox(height: isSmallPreview ? 4 : 14),
                          GestureDetector(
                            onTap: widget.interactive
                                ? () => _speakExample(currentWord.example)
                                : null,
                            child: Container(
                              constraints: BoxConstraints(
                                maxWidth: isSmallPreview ? 280 : 540,
                              ),
                              padding: EdgeInsets.symmetric(
                                horizontal: isSmallPreview ? 10 : 16,
                                vertical: isSmallPreview ? 4 : 10,
                              ),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.05),
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color: _isSpeakingExample
                                      ? wordColor.withValues(alpha: 0.65)
                                      : Colors.white.withValues(alpha: 0.08),
                                ),
                              ),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    currentWord.example,
                                    maxLines: isSmallPreview ? 1 : 2,
                                    overflow: TextOverflow.ellipsis,
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      color:
                                          Colors.white.withValues(alpha: 0.78),
                                      fontSize: exampleSize,
                                      height: 1.32,
                                    ),
                                  ),
                                  if (!isSmallPreview) ...[
                                    const SizedBox(height: 4),
                                    Text(
                                      currentWord.exampleZh,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        color: Colors.white
                                            .withValues(alpha: 0.48),
                                        fontSize: 12.5,
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),

                  // 极简纯图标控制栏（主页与编辑页仅作按比例缩小的纯 UI 展示，全屏待机支持点击）
                  SizedBox(height: isSmallPreview ? 6 : 16),
                  IgnorePointer(
                    ignoring: !widget.interactive,
                    child: Container(
                      padding: EdgeInsets.symmetric(
                        horizontal: isSmallPreview ? 6 : 10,
                        vertical: isSmallPreview ? 3 : 6,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.06),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.08),
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          _IconAction(
                            icon: Icons.chevron_left_rounded,
                            size: isSmallPreview ? 13 : 19,
                            compact: isSmallPreview,
                            onTap: _prevWord,
                          ),
                          _IconAction(
                            icon: isStarred
                                ? Icons.star_rounded
                                : Icons.star_border_rounded,
                            size: isSmallPreview ? 13 : 19,
                            compact: isSmallPreview,
                            color: isStarred
                                ? const Color(0xFFFF9F0A)
                                : Colors.white.withValues(alpha: 0.72),
                            onTap: () => _toggleStar(currentWord.word),
                          ),
                          _IconAction(
                            icon: Icons.volume_up_rounded,
                            size: isSmallPreview ? 13 : 19,
                            compact: isSmallPreview,
                            color: _isSpeakingWord
                                ? wordColor
                                : Colors.white.withValues(alpha: 0.72),
                            onTap: () => _speakWord(currentWord.word),
                          ),
                          _IconAction(
                            icon: isKnown
                                ? Icons.check_circle_rounded
                                : Icons.check_circle_outline_rounded,
                            size: isSmallPreview ? 13 : 19,
                            compact: isSmallPreview,
                            color: isKnown
                                ? const Color(0xFF30D158)
                                : Colors.white.withValues(alpha: 0.72),
                            onTap: () => _toggleKnown(currentWord.word),
                          ),
                          _IconAction(
                            icon: Icons.chevron_right_rounded,
                            size: isSmallPreview ? 13 : 19,
                            compact: isSmallPreview,
                            onTap: _nextWord,
                          ),
                          if (_deck.isNotEmpty) ...[
                            Container(
                              width: 1,
                              height: isSmallPreview ? 9 : 13,
                              margin: EdgeInsets.symmetric(
                                horizontal: isSmallPreview ? 4 : 6,
                              ),
                              color: Colors.white.withValues(alpha: 0.14),
                            ),
                            Padding(
                              padding: EdgeInsets.only(
                                right: isSmallPreview ? 4 : 6,
                              ),
                              child: Text(
                                '${(_index % _deck.length) + 1}/${_deck.length}',
                                style: TextStyle(
                                  fontSize: isSmallPreview ? 9.5 : 11.5,
                                  color: Colors.white.withValues(alpha: 0.5),
                                  fontFeatures: const [
                                    FontFeature.tabularFigures()
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        ),
        );
      },
    );
  }
}

class _IconAction extends StatelessWidget {
  final IconData icon;
  final double size;
  final bool compact;
  final Color? color;
  final VoidCallback onTap;

  const _IconAction({
    required this.icon,
    required this.size,
    required this.compact,
    this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Padding(
        padding: EdgeInsets.symmetric(
          horizontal: compact ? 5 : 8,
          vertical: compact ? 2 : 5,
        ),
        child: Icon(
          icon,
          size: size,
          color: color ?? Colors.white.withValues(alpha: 0.75),
        ),
      ),
    );
  }
}
