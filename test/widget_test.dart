import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:stilltime/main.dart';
import 'package:stilltime/models/screensaver_config.dart';
import 'package:stilltime/models/vocab_word.dart';
import 'package:stilltime/services/vocab_service.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  test('自定义文字长度限制不超过 12 个字符', () {
    final base = ScreensaverDefaults.initialConfigs().first;
    final longTextConfig = base.copyWith(customText: '这是一段超过十二个字符限制的测试文字');
    expect(
      longTextConfig.sanitizedCustomText.length,
      ScreensaverDefaults.maxCustomTextLength,
    );
  });

  test('内置高频词库包含四级六级考研雅思分类', () async {
    TestWidgetsFlutterBinding.ensureInitialized();
    final cet4 = await VocabService.getDeck(book: VocabBook.cet4, maxCount: 50);
    final cet6 = await VocabService.getDeck(book: VocabBook.cet6, maxCount: 50);
    final kaoyan =
        await VocabService.getDeck(book: VocabBook.kaoyan, maxCount: 50);
    final ielts =
        await VocabService.getDeck(book: VocabBook.ielts, maxCount: 50);

    expect(cet4.isNotEmpty, isTrue);
    expect(cet6.isNotEmpty, isTrue);
    expect(kaoyan.isNotEmpty, isTrue);
    expect(ielts.isNotEmpty, isTrue);
  });

  testWidgets('主应用启动渲染 StillTime 标题与四款屏保', (WidgetTester tester) async {
    await tester.pumpWidget(const StillTimeApp());
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pump(const Duration(milliseconds: 200));

    expect(find.text('StillTime'), findsOneWidget);
    expect(find.text('当前使用'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('漂浮小帆船'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('双列小组件'), findsWidgets);
    expect(find.text('流体巨幕文字'), findsOneWidget);
    expect(find.text('精密机械翻页'), findsOneWidget);
    expect(find.text('英语单词卡'), findsOneWidget);
    expect(find.text('漂浮小帆船'), findsOneWidget);
  });
}
