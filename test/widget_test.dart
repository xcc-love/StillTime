import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:stilltime/main.dart';
import 'package:stilltime/models/screensaver_config.dart';
import 'package:stilltime/models/vocab_word.dart';
import 'package:stilltime/services/vocab_service.dart';
import 'package:stilltime/utils/pet_voice_parser.dart';
import 'package:stilltime/utils/wake_word_tokenizer.dart';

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
      find.text('AI助手'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('双列小组件'), findsWidgets);
    expect(find.text('流体巨幕文字'), findsWidgets);
    expect(find.text('精密机械翻页'), findsOneWidget);
    expect(find.text('英语单词卡'), findsOneWidget);
    expect(find.text('漂浮小帆船'), findsOneWidget);
    expect(find.text('AI助手'), findsOneWidget);
  });

  test('唤醒词严格限制 2~4 个字且正确切分为模型声韵母音素', () {
    expect(WakeWordTokenizer.isValidLength('好'), isFalse);
    expect(WakeWordTokenizer.isValidLength('小助手'), isTrue);
    expect(WakeWordTokenizer.isValidLength('你好助手'), isTrue);
    expect(WakeWordTokenizer.isValidLength('你好小助手'), isFalse);

    final tokensRaw = File('assets/kws/tokens.txt').readAsStringSync();
    final validTokens = WakeWordTokenizer.parseValidTokens(tokensRaw);
    expect(
      WakeWordTokenizer.toKeywordLine('小爱同学', validTokens),
      'x iǎo ài t óng x ué @小爱同学',
    );
    final defaultLine =
        WakeWordTokenizer.toKeywordLine('你好助手', validTokens);
    expect(defaultLine, isNotNull);
    expect(defaultLine!.endsWith('@你好助手'), isTrue);

    final mixLine = WakeWordTokenizer.toKeywordLine('ST9号', validTokens);
    expect(mixLine, isNotNull);
    expect(mixLine!.startsWith('S T j iǔ h ào @ST9号'), isTrue);
  });

  test('语音意图解析支持专注、倒计时与随机决策', () {
    final focus = PetVoiceParser.parse('陪我专注 25 分钟');
    expect(focus.type, PetVoiceModeType.focus);
    expect(focus.duration, const Duration(minutes: 25));

    final countdown = PetVoiceParser.parse('倒计时十分钟');
    expect(countdown.type, PetVoiceModeType.countdown);
    expect(countdown.duration, const Duration(minutes: 10));

    expect(PetVoiceParser.parse('抛硬币').type, PetVoiceModeType.coin);
    expect(PetVoiceParser.parse('帮我掷筛子').type, PetVoiceModeType.dice);
    expect(
        PetVoiceParser.parse('来个随机数').type, PetVoiceModeType.randomNumber);
    expect(PetVoiceParser.parse('取消倒计时').type, PetVoiceModeType.cancel);
    expect(PetVoiceParser.parse('停止专注').type, PetVoiceModeType.cancel);

    final defaultFocus = PetVoiceParser.parse('进入专注');
    expect(defaultFocus.type, PetVoiceModeType.focus);
    expect(defaultFocus.duration, const Duration(minutes: 25));

    expect(PetVoiceParser.parse('聆听').type, PetVoiceModeType.moodListening);
    expect(PetVoiceParser.parse('思考').type, PetVoiceModeType.moodThinking);
    expect(PetVoiceParser.parse('说话').type, PetVoiceModeType.moodSpeaking);
    expect(PetVoiceParser.parse('眩晕').type, PetVoiceModeType.moodDizzy);
    expect(PetVoiceParser.parse('困倦').type, PetVoiceModeType.moodSleepy);
    expect(PetVoiceParser.parse('恢复待机').type, PetVoiceModeType.moodIdle);

    // 同音字与近音词纠错 + 多候选匹配
    final homophoneCountdown = PetVoiceParser.parse('到计时十分钟');
    expect(homophoneCountdown.type, PetVoiceModeType.countdown);
    expect(homophoneCountdown.duration, const Duration(minutes: 10));

    final homophoneFocus = PetVoiceParser.parse('陪我专住25分种');
    expect(homophoneFocus.type, PetVoiceModeType.focus);
    expect(homophoneFocus.duration, const Duration(minutes: 25));

    expect(PetVoiceParser.parse('回复表情').type, PetVoiceModeType.moodIdle);
    expect(PetVoiceParser.parse('带机').type, PetVoiceModeType.moodIdle);
    expect(PetVoiceParser.parse('抛应闭').type, PetVoiceModeType.coin);
    expect(PetVoiceParser.parse('掷晒子').type, PetVoiceModeType.dice);
    expect(PetVoiceParser.parse('灵听').type, PetVoiceModeType.moodListening);

    final multi = PetVoiceParser.parseCandidates(['不知道什么词', '到计时五分钟']);
    expect(multi.type, PetVoiceModeType.countdown);
    expect(multi.duration, const Duration(minutes: 5));
  });

  test('赛博电子鱼缸配置支持序列化与默认值', () {
    final configs = ScreensaverDefaults.initialConfigs();
    final aquarium = configs.firstWhere((c) => c.id == 'aquarium');
    expect(aquarium.type, ScreensaverType.aquarium);
    expect(aquarium.aquariumFishCount, 6);
    expect(aquarium.aquariumShowClock, isTrue);

    final restored = ScreensaverConfig.fromJson(
      aquarium.copyWith(aquariumFishCount: 8, aquariumShowClock: false).toJson(),
    );
    expect(restored.aquariumFishCount, 8);
    expect(restored.aquariumShowClock, isFalse);
  });

  test('3D 奇点黑洞与光影纸雕配置支持序列化与专属色板', () {
    final configs = ScreensaverDefaults.initialConfigs();
    final blackHole = configs.firstWhere((c) => c.id == 'black_hole');
    final paper = configs.firstWhere((c) => c.id == 'paper_diorama');

    expect(blackHole.type, ScreensaverType.blackHole);
    expect(paper.type, ScreensaverType.paperDiorama);
    expect(
      ScreensaverDefaults.palettesFor(ScreensaverType.blackHole).length,
      3,
    );
    expect(
      ScreensaverDefaults.palettesFor(ScreensaverType.paperDiorama).length,
      4,
    );

    final restoredBh = ScreensaverConfig.fromJson(
      blackHole.copyWith(colorHex: 0xFF38BDF8, showSeconds: true).toJson(),
    );
    expect(restoredBh.type, ScreensaverType.blackHole);
    expect(restoredBh.colorHex, 0xFF38BDF8);
    expect(restoredBh.showSeconds, isTrue);

    final restoredPaper = ScreensaverConfig.fromJson(
      paper.copyWith(colorHex: 0xFFE0635A).toJson(),
    );
    expect(restoredPaper.type, ScreensaverType.paperDiorama);
    expect(restoredPaper.colorHex, 0xFFE0635A);
  });
}
