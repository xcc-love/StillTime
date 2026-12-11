import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/vocab_word.dart';
import '../services/vocab_service.dart';
import '../widgets/ios_controls.dart';

/// 独立 StatefulWidget 管理自定义数值输入框生命周期，避免弹窗退场动画期间 dispose 触发断言错误
class CustomNumberDialog extends StatefulWidget {
  final String title;
  final String hint;
  final int min;
  final int max;
  final int initialValue;

  const CustomNumberDialog({
    super.key,
    required this.title,
    required this.hint,
    required this.min,
    required this.max,
    required this.initialValue,
  });

  @override
  State<CustomNumberDialog> createState() => _CustomNumberDialogState();
}

class _CustomNumberDialogState extends State<CustomNumberDialog> {
  late final TextEditingController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = TextEditingController(text: widget.initialValue.toString());
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppleStyleDialog(
      title: widget.title,
      subtitle: widget.hint,
      content: AppleDialogTextField(
        controller: _ctrl,
        hintText: widget.hint,
        autofocus: true,
        keyboardType: TextInputType.number,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
      ),
      onCancel: () => Navigator.of(context).pop(),
      onConfirm: () {
        final n = int.tryParse(_ctrl.text.trim());
        if (n != null && n >= widget.min && n <= widget.max) {
          Navigator.of(context).pop(n);
        }
      },
    );
  }
}

/// 生词本管理与手动添加单词弹窗
class StarredBookManagerSheet extends StatefulWidget {
  const StarredBookManagerSheet({super.key});

  @override
  State<StarredBookManagerSheet> createState() =>
      _StarredBookManagerSheetState();
}

class _StarredBookManagerSheetState extends State<StarredBookManagerSheet> {
  List<VocabWord> _allWords = const [];
  Set<String> _starred = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final words = await VocabService.loadAllWords();
    final starred = await VocabService.loadStarredWords();
    if (mounted) {
      setState(() {
        _allWords = words;
        _starred = starred;
      });
    }
  }

  Future<void> _showAddCustomWordDialog() async {
    final added = await showDialog<VocabWord>(
      context: context,
      builder: (_) => const _AddCustomWordDialog(),
    );
    if (added != null) {
      await VocabService.addCustomWord(added);
      await _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      height: MediaQuery.of(context).size.height * 0.78,
      decoration: const BoxDecoration(
        color: Color(0xFF1C1C1E),
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 16, 12),
            child: Row(
              children: [
                Text(
                  '生词本管理 (${_starred.length})',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                    color: Colors.white,
                  ),
                ),
                const Spacer(),
                IconButton(
                  onPressed: _showAddCustomWordDialog,
                  tooltip: '添加生词',
                  icon: const Icon(
                    Icons.add_circle_outline_rounded,
                    color: Color(0xFF0A84FF),
                  ),
                ),
                TextButton(
                  onPressed: () => Navigator.of(context).pop(),
                  child: const Text('完成'),
                ),
              ],
            ),
          ),
          Divider(height: 1, color: Colors.white.withValues(alpha: 0.08)),
          Expanded(
            child: ListView.separated(
              itemCount: _allWords.length,
              separatorBuilder: (_, _) => Divider(
                height: 1,
                color: Colors.white.withValues(alpha: 0.05),
              ),
              itemBuilder: (_, idx) {
                final item = _allWords[idx];
                final isStar = _starred.contains(item.word);
                return ListTile(
                  title: Text(
                    item.word,
                    style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  subtitle: Text(
                    item.meaning,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: Colors.white.withValues(alpha: 0.55),
                      fontSize: 12,
                    ),
                  ),
                  trailing: IconButton(
                    onPressed: () async {
                      final updated =
                          await VocabService.toggleStarred(item.word);
                      if (mounted) setState(() => _starred = updated);
                    },
                    icon: Icon(
                      isStar
                          ? Icons.star_rounded
                          : Icons.star_border_rounded,
                      color: isStar
                          ? const Color(0xFFFF9F0A)
                          : Colors.white.withValues(alpha: 0.4),
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _AddCustomWordDialog extends StatefulWidget {
  const _AddCustomWordDialog();

  @override
  State<_AddCustomWordDialog> createState() => _AddCustomWordDialogState();
}

class _AddCustomWordDialogState extends State<_AddCustomWordDialog> {
  late final TextEditingController _wordCtrl;
  late final TextEditingController _phoneticCtrl;
  late final TextEditingController _meaningCtrl;
  late final TextEditingController _exampleCtrl;

  @override
  void initState() {
    super.initState();
    _wordCtrl = TextEditingController();
    _phoneticCtrl = TextEditingController();
    _meaningCtrl = TextEditingController();
    _exampleCtrl = TextEditingController();
  }

  @override
  void dispose() {
    _wordCtrl.dispose();
    _phoneticCtrl.dispose();
    _meaningCtrl.dispose();
    _exampleCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppleStyleDialog(
      title: '添加自定义生词',
      confirmText: '保存并标星',
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AppleDialogTextField(
              controller: _wordCtrl,
              hintText: '英文单词（必填）',
              autofocus: true,
            ),
            const SizedBox(height: 10),
            AppleDialogTextField(
              controller: _phoneticCtrl,
              hintText: '音标，如 /rɪˈzɪliənt/（选填）',
            ),
            const SizedBox(height: 10),
            AppleDialogTextField(
              controller: _meaningCtrl,
              hintText: '中文释义（必填）',
            ),
            const SizedBox(height: 10),
            AppleDialogTextField(
              controller: _exampleCtrl,
              hintText: '英文例句（选填）',
            ),
          ],
        ),
      ),
      onCancel: () => Navigator.of(context).pop(),
      onConfirm: () {
        final w = _wordCtrl.text.trim();
        final m = _meaningCtrl.text.trim();
        if (w.isEmpty || m.isEmpty) return;
        Navigator.of(context).pop(
          VocabWord(
            word: w,
            phonetic: _phoneticCtrl.text.trim(),
            meaning: m,
            example: _exampleCtrl.text.trim(),
            exampleZh: '',
            book: 'starred',
          ),
        );
      },
    );
  }
}
