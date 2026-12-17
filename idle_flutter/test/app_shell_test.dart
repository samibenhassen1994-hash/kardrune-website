import 'package:flutter/material.dart';
import 'package:idle_kardrune/localization/kr_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/app.dart';
import 'package:idle_kardrune/tutorial/home_tutorial.dart';
import 'package:idle_kardrune/models/player_save.dart';
import 'package:idle_kardrune/services/local_save_service.dart';

class _MemoryStorage implements KeyValueStorage {
  final values = <String, String>{
    'idle-tutorial-arena-v1': 'seen',
    'idle-tutorial-cards-v1': 'seen',
    'idle-tutorial-summon-v1': 'seen',
  };
  @override
  String? read(String key) => values[key];
  @override
  void write(String key, String value) => values[key] = value;
}

void main() {
  testWidgets('replay advances through real tabs and dialogues without a pull', (tester) async {
    tester.view.physicalSize = const Size(393, 852);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final local = LocalSaveService(_MemoryStorage());
    await tester.pumpWidget(KardRuneApp(saveService: local, enableCloudBootstrap: false));
    await tester.pumpAndSettle();

    Future<void> jumpToGate() async {
      final guide = tester.widget<GuildMasterHomeTutorial>(
        find.byType(GuildMasterHomeTutorial),
      ).controller;
      guide.seek(guide.flow!.script.seconds);
      await tester.pumpAndSettle();
    }

    Future<void> tapText(String text) async {
      await tester.tap(find.text(text).last);
      await tester.pumpAndSettle();
    }

    await tester.tap(find.byKey(const Key('home-tutorial-info')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('home-tutorial-start')));
    await tester.pumpAndSettle();
    await jumpToGate();
    expect(find.text('SUMMON').last.hitTestable(), findsNothing);
    expect(find.byKey(const Key('collection-scroll-grid')), findsNothing);
    await tester.tap(find.byKey(const Key('home-tutorial-dismiss')));
    await tester.pumpAndSettle();
    await tapText('CARDS');
    expect(find.byKey(const Key('collection-scroll-grid')), findsOneWidget);
    await tester.tap(find.byKey(const Key('home-tutorial-info')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('home-tutorial-start')));
    await tester.pumpAndSettle();
    await jumpToGate();
    await tester.tap(find.byKey(const ValueKey('collection-card-sam:1')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('card-details-sam:1')), findsOneWidget);
    await jumpToGate();
    await tapText('CLOSE');
    expect(find.byKey(const ValueKey('card-details-sam:1')), findsNothing);
    await jumpToGate();
    expect(find.byKey(const Key('collection-scroll-grid')), findsOneWidget);
    await tester.tap(find.byKey(const Key('home-tutorial-dismiss')));
    await tester.pumpAndSettle();
    await tapText('SUMMON');
    expect(find.text('STANDARD SUMMON'), findsOneWidget);
    await tester.tap(find.byKey(const Key('home-tutorial-info')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('home-tutorial-start')));
    await tester.pumpAndSettle();
    await jumpToGate();
    await tapText('INFO');
    expect(find.text('All 9 heroes: 11.11% each.'), findsOneWidget);
    await jumpToGate();
    await tapText('CLOSE');
    expect(find.byKey(const Key('home-tutorial-skip-pull')), findsNothing);
    expect(find.text('FREE SUMMON').hitTestable(), findsNothing);
    expect(find.byKey(const Key('tutorial-practice-video')), findsNothing);
    await tester.tap(find.byKey(const Key('tutorial-replay-animation')));
    await tester.pump();
    expect(find.byKey(const Key('tutorial-practice-video')), findsOneWidget);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('summon-old-card')), findsOneWidget);
    expect(local.load().pulls, 0);
    expect(local.load().shards, 1500);
    await tester.pumpWidget(const SizedBox());
  });

  for (final choice in ['summon-keep', 'summon-replace']) {
    testWidgets('first summon compares a guaranteed test duplicate without changing the save: $choice', (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final storage = _MemoryStorage();
      final local = LocalSaveService(storage);
      await tester.pumpWidget(KardRuneApp(saveService: local, enableCloudBootstrap: false));
      await tester.pumpAndSettle();
      await tester.tap(find.text('SUMMON').last);
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('home-tutorial-info')));
      await tester.pumpAndSettle();
      final guide = tester.widget<GuildMasterHomeTutorial>(
        find.byType(GuildMasterHomeTutorial),
      ).controller;
      guide.close();
      guide.open(chapter: 3, rewatch: false, autoplay: true);
      await tester.pumpAndSettle();
      Future<void> jump() async {
        guide.seek(68.12);
        await tester.pumpAndSettle();
      }
      await jump();
      await tester.tap(find.text('INFO').last);
      await tester.pumpAndSettle();
      await jump();
      await tester.tap(find.text('CLOSE').last);
      await tester.pumpAndSettle();
      final pointing = find.byKey(const Key('home-tutorial-tapping-finger'));
      expect(pointing, findsOneWidget);
      final resting = tester.widget<Transform>(pointing).transform.getTranslation().y;
      final before = Map<String, String>.of(storage.values);
      final practice = find.text('Test summon');
      expect(practice.hitTestable(), findsOneWidget);
      await tester.tap(practice);
      await tester.pump();
      expect(find.byKey(const Key('tutorial-practice-video')), findsOneWidget);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('tutorial-practice-video')), findsNothing);
      expect(find.byKey(const Key('tutorial-practice-skill-old')), findsOneWidget);
      expect(find.byKey(const Key('tutorial-practice-skill-new')), findsOneWidget);
      expect(find.byKey(const Key('summon-old-card')), findsOneWidget);
      expect(find.byKey(const Key('summon-new-card')), findsOneWidget);
      for (final (cardKey, skillKey) in const [
        ('summon-old-card', 'tutorial-practice-skill-old'),
        ('summon-new-card', 'tutorial-practice-skill-new'),
      ]) {
        final art = find.descendant(of: find.byKey(Key(cardKey)), matching: find.byType(Image));
        expect(tester.getRect(find.byKey(Key(skillKey))).top,
          greaterThanOrEqualTo(tester.getRect(art).bottom));
      }
      final button = find.byKey(Key(choice));
      expect(tester.widget<ElevatedButton>(button).onPressed, isNull);
      guide.seek(68.12);
      await tester.pump();
      final hands = find.byKey(const Key('home-tutorial-tapping-finger'));
      expect(hands, findsNWidgets(2));
      await tester.pump(const Duration(milliseconds: 350));
      expect(tester.widget<Transform>(hands.first).transform.getTranslation().y,
        isNot(closeTo(resting, .1)));
      await tester.pumpAndSettle();
      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('summon-old-card')), findsNothing);
      expect(storage.values, before);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    });
  }

  for (final size in const [Size(320, 568), Size(393, 852), Size(1200, 800)]) {
    testWidgets('Home tutorial can be replayed over the real Arena at $size', (tester) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(const KardRuneApp(enableCloudBootstrap: false));
      await tester.pumpAndSettle();
      final info = find.byKey(const Key('home-tutorial-info'));
      final startMatch = find.byKey(const Key('find-live-match'), skipOffstage: false);
      final startTutorial = find.byKey(const Key('home-tutorial-start'));
      final tutorial = find.byKey(const Key('home-tutorial-overlay'));
      expect(info.hitTestable(), findsOneWidget);
      await tester.tap(info);
      await tester.pumpAndSettle();
      expect(tutorial, findsOneWidget);
      expect(startMatch, findsOneWidget, reason: 'the real Home stays mounted');
      expect(startMatch.hitTestable(), findsNothing, reason: 'no accidental matchmaking');
      await tester.tap(startTutorial);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('home-tutorial-timeline')), findsNothing);
      expect(find.byKey(const Key('home-tutorial-next-cue')), findsNothing);
      expect(find.text('Skip tutorial').hitTestable(), findsOneWidget);
      final guide = tester.widget<GuildMasterHomeTutorial>(
        find.byType(GuildMasterHomeTutorial),
      ).controller;
      guide.seek(8.48);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('home-tutorial-spotlight')), findsOneWidget);
      expect(find.byKey(const Key('home-tutorial-pointing-hand')), findsOneWidget);
      expect(find.byKey(const Key('home-tutorial-portrait-halo')), findsOneWidget);
      expect(find.byKey(const Key('home-tutorial-portrait-fade')), findsOneWidget);
      await tester.tap(find.byKey(const Key('home-tutorial-dismiss')));
      await tester.pumpAndSettle();
      expect(tutorial, findsNothing);
      expect(startMatch.hitTestable(), findsOneWidget);
      await tester.tap(info);
      await tester.pumpAndSettle();
      expect(startTutorial, findsOneWidget, reason: 'replay starts from the beginning');
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('a fresh save can open Arena, Cards and Summon without tutorials', (
    tester,
  ) async {
    final storage = _MemoryStorage()..values.clear();
    await tester.pumpWidget(
      KardRuneApp(
        enableCloudBootstrap: false,
        saveService: LocalSaveService(storage),
      ),
    );
    await tester.pumpAndSettle();
    final tutorial = find.byKey(const Key('idle-first-visit-tutorial'));
    expect(tutorial, findsNothing, reason: 'initial Arena visit');
    expect(find.byKey(const Key('find-live-match')).hitTestable(), findsOneWidget);

    await tester.tap(find.text('CARDS').last);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('collection-scroll-grid')), findsOneWidget);
    expect(tutorial, findsNothing, reason: 'first Cards visit');

    await tester.tap(find.text('SUMMON').last);
    await tester.pumpAndSettle();
    expect(find.text('STANDARD SUMMON'), findsOneWidget);
    expect(tutorial, findsNothing, reason: 'first Summon visit');
    expect(
      storage.values.keys.where((key) => key.startsWith('idle-tutorial-')),
      isEmpty,
    );
  });

  for (final language in KrLanguage.values) {
    testWidgets('duplicate dialog inherits ${language.code} at 320px', (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final storage = _MemoryStorage();
      storage.values['idle-language-v1'] = language.code;
      await tester.pumpWidget(KardRuneApp(random: () => 0,
        saveService: LocalSaveService(storage)));
      await tester.pumpAndSettle();
      for (final section in ['PROFILE', 'CARDS', 'ARENA']) {
        await tester.tap(find.text(KrTranslations.translate(language, section)).last);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull, reason: '${language.code}: $section at 320px');
      }
      await tester.tap(find.text(KrTranslations.translate(language, 'SUMMON')).last);
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const Key('summon-paid-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('summon-paid-button')));
      await tester.pumpAndSettle();
      expect(find.text(KrTranslations.translate(language, 'DUPLICATE CARD')), findsOneWidget);
      expect(find.text(KrTranslations.translate(language, 'KEEP CURRENT · +100')), findsOneWidget);
      expect(find.text(KrTranslations.translate(language, 'LATER')), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }

  for (final size in const [
    Size(320, 568),
    Size(375, 667),
    Size(390, 844),
    Size(393, 852),
    Size(430, 932),
  ]) {
    testWidgets(
      'main screens fit ${size.width.toInt()}x${size.height.toInt()} without overflow',
      (tester) async {
        tester.view.physicalSize = size;
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        await tester.pumpWidget(const KardRuneApp());
        await tester.pump();
        expect(find.byKey(const Key('find-live-match')), findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.tap(find.text('CARDS').last);
        await tester.pump();
        expect(find.byKey(const Key('collection-scroll-grid')), findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.tap(find.text('SUMMON').last);
        await tester.pumpAndSettle();
        expect(find.text('STANDARD SUMMON'), findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.tap(find.text('PROFILE').last);
        await tester.pump();
        expect(find.byKey(const Key('account-section')), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }
  testWidgets('summon banner follows the selected section without overflow', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(const KardRuneApp(enableCloudBootstrap: false));
    await tester.tap(find.text('SUMMON').last);
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('summon-banner-frame')), findsOneWidget);
    final panel = tester.widget<Container>(
      find.byKey(const Key('summon-content-panel')),
    );
    final panelDecoration = panel.decoration! as BoxDecoration;
    expect(panelDecoration.color!.a, lessThan(.75));
    expect(find.byKey(const Key('summon-banner-art-standard')), findsOneWidget);
    expect(find.byKey(const Key('summon-banner-art-featured')), findsNothing);
    expect(
      find.byKey(const Key('summon-paid-button')).hitTestable(),
      findsOneWidget,
    );
    expect(tester.takeException(), isNull);

    await tester.tap(find.text('FEATURED'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('summon-banner-art-featured')), findsOneWidget);
    expect(find.byKey(const Key('summon-banner-art-standard')), findsNothing);
    expect(tester.takeException(), isNull);

    await tester.tap(find.text('EVENT'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('summon-banner-art-event')), findsOneWidget);
    expect(find.byKey(const Key('summon-banner-art-featured')), findsNothing);
    expect(find.byKey(const Key('summon-event-button')), findsOneWidget);
    expect(find.text('COMING SOON'), findsNothing);
    expect(tester.takeException(), isNull);
  });
  for (final size in const [Size(320, 568), Size(430, 932), Size(1200, 800)]) {
    testWidgets('Olympus restores its panel and masks only the dark exterior, at $size', (tester) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(const KardRuneApp(enableCloudBootstrap: false));
      await tester.tap(find.text('SUMMON').last);
      await tester.pumpAndSettle();
      await tester.tap(find.text('EVENT'));
      await tester.pumpAndSettle();
      final art = find.byKey(const Key('summon-banner-art-event'));
      final panel = find.byKey(const Key('summon-content-panel'));
      final banner = tester.getRect(art);
      final decoration = tester.widget<Container>(panel).decoration as BoxDecoration;
      expect(decoration.border, isNotNull);
      final clip = tester.widget<ClipPath>(find.byKey(const Key('summon-event-matte-clip')));
      final path = clip.clipper!.getClip(const Size(1672, 941));
      expect(path.contains(const Offset(2, 2)), isFalse);
      expect(path.contains(const Offset(200, 8)), isFalse);
      expect(path.contains(const Offset(1350, 932)), isFalse);
      expect(path.contains(const Offset(837, 940)), isTrue, reason: 'bottom jewel');
      expect(path.contains(const Offset(838, 4)), isTrue, reason: 'top jewel');
      expect(path.contains(const Offset(340, 5)), isTrue, reason: 'helmet plume');
      expect(path.contains(const Offset(28, 445)), isTrue, reason: 'left jewel');
      expect(path.contains(const Offset(835, 800)), isTrue, reason: 'art and title');
      expect(find.byKey(const Key('summon-banner-frame')), findsNothing);
      expect(tester.widget<Image>(art).fit, BoxFit.contain);
      expect(banner.width / banner.height, closeTo(1672 / 941, .001));
      expect(banner.top, greaterThanOrEqualTo(75));
      expect(tester.getRect(find.byKey(const Key('summon-event-button'))).bottom,
          lessThanOrEqualTo(tester.getRect(find.byKey(const Key('idle-navigation-bar'))).top + 1));
      await tester.tap(find.text('STANDARD'));
      await tester.pumpAndSettle();
      expect(tester.widget<Container>(panel).decoration, isNotNull);
      expect(find.byKey(const Key('summon-banner-frame')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  for (final size in const [Size(320, 568), Size(375, 620), Size(393, 690)]) {
    testWidgets('summon controls stay above bottom navigation on compact $size', (
      tester,
    ) async {
      // Simulates Android browser/PWA viewports reduced by a native title bar.
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(const KardRuneApp(enableCloudBootstrap: false));
      await tester.tap(find.text('SUMMON').last);
      await tester.pumpAndSettle();

      final panel = tester.getRect(find.byKey(const Key('summon-content-panel')));
      final navigation = tester.getRect(find.byKey(const Key('idle-navigation-bar')));
      expect(panel.bottom, lessThanOrEqualTo(navigation.top + 1));
      expect(find.byKey(const Key('summon-banner-frame')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  for (final size in const [Size(320, 568), Size(375, 620), Size(393, 690), Size(430, 932)]) {
    testWidgets('Summon banner remains prominent with no wasted panel space at $size', (
      tester,
    ) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(const KardRuneApp(enableCloudBootstrap: false));
      await tester.tap(find.text('SUMMON').last);
      await tester.pumpAndSettle();
      final banner = tester.getRect(find.byKey(const Key('summon-banner-frame')));
      final panel = tester.getRect(find.byKey(const Key('summon-content-panel')));
      final navigation = tester.getRect(find.byKey(const Key('idle-navigation-bar')));
      expect(banner.height, greaterThanOrEqualTo(165));
      expect(panel.top, greaterThanOrEqualTo(75));
      expect(panel.bottom, lessThanOrEqualTo(navigation.top + 1));
      expect(panel.height - banner.height, lessThanOrEqualTo(285));
      expect(find.byKey(const Key('summon-paid-button')).hitTestable(), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('summon content panel enters upward when opened', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(const KardRuneApp(enableCloudBootstrap: false));
    await tester.tap(find.text('SUMMON').last);
    await tester.pump();
    final panel = find.byKey(const Key('summon-content-panel'));
    final enteringY = tester.getTopLeft(panel).dy;
    await tester.pump(const Duration(milliseconds: 500));
    final settledY = tester.getTopLeft(panel).dy;
    expect(enteringY - settledY, greaterThan(40));
  });
  testWidgets('card detail has glass, larger art and stage-specific lore', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(const KardRuneApp(enableCloudBootstrap: false));
    await tester.tap(find.text('CARDS').last);
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('collection-card-sam:1')));
    await tester.pump();
    expect(find.byKey(const ValueKey('card-details-sam:1')), findsOneWidget);
    expect(find.byKey(const ValueKey('card-story-info-sam:1')), findsOneWidget);
    expect(find.text('VIEW EFFECT'), findsNothing);
    final image = tester.getRect(find.byKey(const ValueKey('card-detail-frame-sam:1')));
    expect(image.height, greaterThan(220));
    await tester.tap(find.byKey(const ValueKey('card-story-info-sam:1')));
    await tester.pump();
    expect(find.byKey(const ValueKey('card-story-dialog-sam:1')), findsOneWidget);
    expect(find.textContaining('Sam is a young swordsman'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('cards collection and summon update the wallet', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(KardRuneApp(random: () => 0));
    await tester.tap(find.text('CARDS').last);
    await tester.pump();
    expect(find.byKey(const Key('collection-scroll-grid')), findsOneWidget);
    final glassCard = tester.widget<AnimatedContainer>(
      find.descendant(
        of: find.byKey(const Key('collection-scroll-grid')),
        matching: find.byType(AnimatedContainer),
      ).first,
    );
    final glass = glassCard.decoration! as BoxDecoration;
    final glassGradient = glass.gradient! as LinearGradient;
    expect(glassGradient.colors.every((color) => color.a < 1), isTrue);
    expect(find.textContaining('1/33'), findsOneWidget);
    await tester.tap(find.text('SUMMON').last);
    await tester.pumpAndSettle();
    expect(find.text('1,500'), findsOneWidget);
    await tester.tap(find.textContaining('SUMMON 1'));
    await tester.pump();
    expect(find.text('1,200'), findsOneWidget);
  });
  testWidgets('an unavailable Arena sign-in does not force the Profile open', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(KardRuneApp(random: () => 0));
    await tester.tap(find.byKey(const Key('find-live-match')));
    await tester.pump();
    expect(find.byKey(const Key('account-section')), findsNothing);
    expect(find.byKey(const Key('find-live-match')), findsOneWidget);
    expect(find.text('1,500'), findsOneWidget);
  });
  testWidgets('duplicate pull requires keep or replace and keep refunds 100', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(KardRuneApp(random: () => 0));
    await tester.tap(find.text('SUMMON').last);
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('SUMMON 1'));
    await tester.pump();
    await tester.pumpAndSettle();
    expect(find.text('DUPLICATE CARD'), findsOneWidget);
    expect(find.byKey(const Key('summon-old-card')), findsOneWidget);
    expect(find.byKey(const Key('summon-new-card')), findsOneWidget);
    expect(find.byKey(const Key('summon-delta-atk')), findsOneWidget);
    expect(find.byKey(const Key('summon-delta-crit')), findsOneWidget);
    await tester.tap(find.text('KEEP CURRENT · +100'));
    await tester.pump();
    expect(find.text('1,300'), findsOneWidget);
  });
  testWidgets('duplicate arrows and pending save survive until choice', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final storage = _MemoryStorage(), service = LocalSaveService(storage);
    var index = 0;
    const rolls = [0.0, 0.0, 0.0, 0.8, 0.0];
    await tester.pumpWidget(
      KardRuneApp(
        saveService: service,
        enableCloudBootstrap: false,
        random: () => rolls[index++ % rolls.length],
      ),
    );
    await tester.tap(find.text('SUMMON').last);
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('SUMMON 1'));
    await tester.pumpAndSettle();
    expect(find.text('DUPLICATE CARD'), findsOneWidget);
    expect(service.load().pendingDuplicate, {
      'id': 'sam:1',
      'attack': 25,
      'crit': 0,
      'skillId': 'C5',
      'skillVersion': 1,
    });
    expect(
      find.descendant(
        of: find.byKey(const Key('summon-delta-atk')),
        matching: find.byIcon(Icons.arrow_downward),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: find.byKey(const Key('summon-delta-crit')),
        matching: find.byIcon(Icons.arrow_downward),
      ),
      findsOneWidget,
    );
    expect(service.load().attacks['sam:1'], 40);
    await tester.tap(find.byKey(const Key('summon-replace')));
    await tester.pumpAndSettle();
    expect(service.load().attacks['sam:1'], 25);
    expect(service.load().crits['sam:1'], 0);
    expect(service.load().skills['sam:1'], 'C5');
    expect(service.load().pendingDuplicate, isNull);
  });

  testWidgets('unresolved duplicate is reopened after app restart', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final service = LocalSaveService(_MemoryStorage());
    service.save(
      PlayerSave.initial().copyWith(
        shards: 1200,
        pendingDuplicate: {'id': 'sam:1', 'attack': 92, 'crit': 2},
      ),
    );
    await tester.pumpWidget(
      KardRuneApp(saveService: service, enableCloudBootstrap: false),
    );
    await tester.pumpAndSettle();
    expect(find.text('DUPLICATE CARD'), findsOneWidget);
    await tester.tap(find.byKey(const Key('summon-keep')));
    await tester.pumpAndSettle();
    expect(service.load().shards, 1300);
    expect(service.load().pendingDuplicate, isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpWidget(
      KardRuneApp(saveService: service, enableCloudBootstrap: false),
    );
    await tester.pumpAndSettle();
    expect(find.text('DUPLICATE CARD'), findsNothing);
  });

  testWidgets('profile language selector exposes all languages', (
    tester,
  ) async {
    await tester.pumpWidget(const KardRuneApp());
    await tester.tap(find.text('PROFILE').last);
    await tester.pump();
    await tester.tap(find.textContaining('English'));
    await tester.pumpAndSettle();
    for (final label in [
      'English',
      'Italiano',
      'Español',
      '日本語',
      '한국어',
      '简体中文',
      'Deutsch',
    ]) {
      expect(find.text(label), findsOneWidget);
    }
    await tester.tap(find.text('Italiano'));
    await tester.pumpAndSettle();
    expect(find.text('CARTE'), findsOneWidget);
  });
  testWidgets('Cards opens the integrated nine-slot deck builder', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(const KardRuneApp());
    await tester.tap(find.text('CARDS').last);
    await tester.pump();
    await tester.tap(find.byKey(const Key('collection-edit-deck')));
    await tester.pump();
    expect(find.byKey(const Key('deck-slot')), findsNWidgets(9));
  });
  testWidgets('owned card image tap selects it and persists real statistics', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final storage = _MemoryStorage(), service = LocalSaveService(storage);
    service.save(
      PlayerSave.initial().copyWith(
        owned: ['sam:1', 'sam:2'],
        attacks: {'sam:1': 40, 'sam:2': 73},
        crits: {'sam:1': 4, 'sam:2': 19},
      ),
    );

    await tester.pumpWidget(KardRuneApp(saveService: service));
    await tester.tap(find.text('CARDS').last);
    await tester.pump();
    expect(find.byKey(const Key('card-stats-sam:2')), findsOneWidget);
    final stats = find.byKey(const Key('card-stats-sam:2'));
    final frame = find.byKey(const Key('card-frame-sam:2'));
    expect(frame, findsOneWidget);
    expect(
      find.descendant(
        of: stats,
        matching: find.byKey(const Key('stat-badge-atk')),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: stats,
        matching: find.byKey(const Key('stat-badge-crit')),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: stats,
        matching: find.byKey(const Key('stat-badge-hp')),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(of: stats, matching: find.text('340')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: stats, matching: find.text('73')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: stats, matching: find.text('16%')),
      findsOneWidget,
    );
    final frameRect = tester.getRect(frame);
    for (final badgeKey in const [
      Key('stat-badge-atk'),
      Key('stat-badge-crit'),
      Key('stat-badge-hp'),
    ]) {
      final badge = find.descendant(of: frame, matching: find.byKey(badgeKey));
      expect(frameRect.contains(tester.getCenter(badge)), isTrue);
    }

    await tester.tap(find.byKey(const Key('card-art-sam:2')));
    await tester.pump();
    expect(find.byKey(const Key('card-details-sam:2')), findsOneWidget);
    expect(find.text('ACTIVE CHAMPION'), findsOneWidget);
    expect(service.load().active, 'sam:2');
  });

  testWidgets('unowned card image tap opens preview without selecting it', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final storage = _MemoryStorage(), service = LocalSaveService(storage);
    service.save(PlayerSave.initial());

    await tester.pumpWidget(KardRuneApp(saveService: service));
    await tester.tap(find.text('CARDS').last);
    await tester.pump();
    await tester.tap(find.text('ALL'));
    await tester.pump();
    await tester.scrollUntilVisible(
      find.byKey(const Key('card-art-sam:3')),
      250,
      scrollable: find.descendant(
        of: find.byKey(const Key('collection-scroll-grid')),
        matching: find.byType(Scrollable),
      ),
    );
    await tester.tap(find.byKey(const Key('card-art-sam:3')));
    await tester.pump();
    final details = find.byKey(const Key('card-details-sam:3'));
    expect(details, findsOneWidget);
    expect(find.text('NOT COLLECTED'), findsOneWidget);
    expect(
      find.descendant(of: details, matching: find.text('430')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: details, matching: find.text('—')),
      findsNWidgets(2),
    );
    expect(service.load().active, 'sam:1');
  });

  testWidgets('selected saved ATK and Stage persist when returning to Arena', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final storage = _MemoryStorage(), service = LocalSaveService(storage);
    service.save(
      PlayerSave.initial().copyWith(
        owned: ['sam:1', 'sam:2'],
        attacks: {'sam:1': 1, 'sam:2': 100},
        crits: {'sam:1': 4, 'sam:2': 19},
      ),
    );
    await tester.pumpWidget(
      KardRuneApp(saveService: service, random: () => .75),
    );
    await tester.tap(find.text('CARDS').last);
    await tester.pump();
    await tester.tap(find.byKey(const Key('card-art-sam:2')));
    await tester.pump();
    await tester.tap(find.text('CLOSE'));
    await tester.pump();
    await tester.tap(find.text('ARENA').last);
    await tester.pump();
    expect(service.load().active, 'sam:2');
    expect(service.load().attacks['sam:2'], 75);
  });

  testWidgets(
    'duplicate replacement refreshes and persists card ATK and CRIT',
    (tester) async {
      final storage = _MemoryStorage(), service = LocalSaveService(storage);
      service.save(PlayerSave.initial());
      await tester.pumpWidget(
        KardRuneApp(saveService: service, random: () => 0),
      );
      await tester.tap(find.text('SUMMON').last);
      await tester.pumpAndSettle();
      await tester.tap(find.textContaining('SUMMON 1'));
      await tester.pump();
      await tester.pumpAndSettle();
      await tester.tap(find.text('REPLACE'));
      await tester.pump();
      await tester.tap(find.text('CARDS').last);
      await tester.pump();
      expect(find.text('25'), findsWidgets);
      expect(find.text('0%'), findsWidgets);
      expect(service.load().attacks['sam:1'], 25);
      expect(service.load().crits['sam:1'], 0);
    },
  );
  testWidgets('runtime loads and displays the legacy save', (tester) async {
    final storage = _MemoryStorage();
    final service = LocalSaveService(storage);
    service.save(
      PlayerSave.initial().copyWith(name: 'Saved Hero', shards: 900),
    );
    await tester.pumpWidget(
      KardRuneApp(
        random: () => .99,
        saveService: service,
        nowMs: () => DateTime(2026, 10, 25).millisecondsSinceEpoch,
      ),
    );
    await tester.tap(find.text('PROFILE').last);
    await tester.pump();
    expect(find.text('Saved Hero'), findsOneWidget);
    final saved = service.load(
      nowMs: DateTime(2026, 10, 25).millisecondsSinceEpoch,
    );
    expect(saved.name, 'Saved Hero');
    expect(saved.shards, 900);
    expect(saved.duels, 0);
    expect(saved.wins, 0);
    expect(saved.practiceCount, 0);
  });

  testWidgets('animation preference persists outside the game save', (
    tester,
  ) async {
    final storage = _MemoryStorage(), service = LocalSaveService(storage);
    await tester.pumpWidget(KardRuneApp(saveService: service));
    final gameSaveBefore = storage.values[LocalSaveService.legacySaveKey];
    await tester.tap(find.text('PROFILE').last);
    await tester.pump();
    await tester.tap(find.byKey(const Key('motion-reduced')));
    await tester.pump();
    expect(storage.values['idle-motion-preference-v1'], 'reduced');
    expect(find.byKey(const Key('motion-reduced-selected')), findsOneWidget);
    expect(storage.values[LocalSaveService.legacySaveKey], gameSaveBefore);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpWidget(KardRuneApp(saveService: service));
    await tester.tap(find.text('PROFILE').last);
    await tester.pump();
    expect(find.byKey(const Key('motion-reduced-selected')), findsOneWidget);
    await tester.tap(find.byKey(const Key('motion-full')));
    await tester.pump();
    expect(storage.values['idle-motion-preference-v1'], 'full');
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpWidget(KardRuneApp(saveService: service));
    await tester.tap(find.text('PROFILE').last);
    await tester.pump();
    expect(find.byKey(const Key('motion-full-selected')), findsOneWidget);
  });

  testWidgets('selected language persists outside the game save', (
    tester,
  ) async {
    final storage = _MemoryStorage(), service = LocalSaveService(storage);
    await tester.pumpWidget(
      KardRuneApp(saveService: service, enableCloudBootstrap: false),
    );
    await tester.tap(find.text('PROFILE').last);
    await tester.pump();
    await tester.tap(find.textContaining('English'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Deutsch'));
    await tester.pumpAndSettle();
    expect(storage.values['idle-language-v1'], 'de');
    expect(find.text('KARTEN'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpWidget(
      KardRuneApp(saveService: service, enableCloudBootstrap: false),
    );
    await tester.pumpAndSettle();
    expect(find.text('KARTEN'), findsOneWidget);
  });

  testWidgets('Korean translates collection sorting and card details dialogs', (
    tester,
  ) async {
    final storage = _MemoryStorage()..values['idle-language-v1'] = 'ko';
    final service = LocalSaveService(storage);
    final initial = PlayerSave.initial();
    service.save(initial.copyWith(skills: {...initial.skills, 'sam:1': 'R2'}));
    await tester.pumpWidget(
      KardRuneApp(saveService: service, enableCloudBootstrap: false),
    );
    await tester.tap(find.text('카드').last);
    await tester.pump();

    await tester.tap(find.text('ATK 높은 순 → 낮은 순'));
    await tester.pumpAndSettle();
    expect(find.text('CRIT 높은 순 → 낮은 순'), findsOneWidget);
    expect(find.text('스킬 희귀도'), findsOneWidget);
    expect(find.text('스테이지 높은 순 → 낮은 순'), findsOneWidget);
    expect(find.text('이름 A–Z'), findsOneWidget);
    await tester.tap(find.text('ATK 높은 순 → 낮은 순').last);
    await tester.pumpAndSettle();

    final cardArt = find.byKey(const Key('card-art-sam:1'));
    await tester.ensureVisible(cardArt);
    await tester.pump();
    await tester.tap(cardArt);
    await tester.pumpAndSettle();
    expect(find.text('회피'), findsWidgets);
    expect(find.text('효과 보기'), findsNothing);
    expect(find.byKey(const ValueKey('card-story-info-sam:1')), findsOneWidget);
    expect(find.text('활성 챔피언'), findsOneWidget);
    expect(find.text('닫기'), findsOneWidget);
    expect(find.textContaining('회당'), findsOneWidget);
    expect(find.text('DODGE'), findsNothing);
    expect(find.text('VIEW EFFECT'), findsNothing);
    expect(find.text('ACTIVE CHAMPION'), findsNothing);
  });
}
