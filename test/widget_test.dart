import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:stilltime/main.dart';
import 'package:stilltime/models/screensaver_config.dart';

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

  testWidgets('主应用启动渲染待机显示标题与三款表盘', (WidgetTester tester) async {
    await tester.pumpWidget(const StillTimeApp());
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pump(const Duration(milliseconds: 200));

    expect(find.text('待机显示'), findsOneWidget);
    expect(find.text('当前使用'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('流体巨幕文字'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('双列小组件'), findsWidgets);
    expect(find.text('流体巨幕文字'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('精密机械翻页'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('精密机械翻页'), findsOneWidget);
  });
}
