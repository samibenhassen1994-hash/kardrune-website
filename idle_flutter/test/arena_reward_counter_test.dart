import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/features/pvp/arena_landing.dart';
import 'package:idle_kardrune/localization/kr_localizations.dart';

void main() {
  for (final size in const [Size(320, 568), Size(390, 844), Size(500, 725), Size(600, 900)]) {
    testWidgets('Arena label and reward stay within one painted CTA at $size', (tester) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(MaterialApp(home: KrLocaleScope(
        language: KrLanguage.italian,
        child: Scaffold(body: ArenaLanding(
          header: const SizedBox.shrink(),
          hint: '',
          searching: false,
          onStart: () {},
          onAdventure: () {},
        rewardRemaining: 7,
        )),
      )));
      final button = tester.getRect(find.byKey(const Key('find-live-match')));
      final anchor = tester.getRect(find.byKey(const Key('arena-painted-cta-anchor')));
      final image = tester.getRect(find.byKey(const Key('arena-start-image')));
      final quota = tester.getRect(find.byKey(const Key('pvp-rewards-remaining')));
      expect((image.center.dx - button.center.dx).abs(), lessThan(1));
      expect((image.center.dy - button.center.dy).abs(), lessThan(1));
      // WebP buttons are 2:1 and are displayed at twice the original
      // height-limited size. Test at each viewport so a compact phone cannot
      // silently shrink or distort either asset.
      final imageRatio = image.width / image.height;
      expect(imageRatio, closeTo(2.0, .02));
      final originalSize = (size.height * .14) - (size.height * .034);
      expect(image.height, greaterThanOrEqualTo(originalSize * 1.85));
      expect(button.width, greaterThanOrEqualTo(image.width - 1));
      expect((button.top - anchor.top).abs(), lessThan(1));
      // The rendered artwork and its tap region must share actual bounds.
      expect(quota.top, greaterThanOrEqualTo(button.bottom - 1));
      expect(quota.bottom, lessThanOrEqualTo(anchor.bottom + 1));
      expect(anchor.bottom, lessThanOrEqualTo(size.height));
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('PvP quota is translated and placed under Start Match', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(MaterialApp(home: KrLocaleScope(
      language: KrLanguage.italian,
      child: Scaffold(body: ArenaLanding(
        header: const SizedBox.shrink(),
        hint: '',
        searching: false,
        onStart: () {},
        onAdventure: () {},
        rewardRemaining: 7,
        rewardLimit: 10,
      )),
    )));
    expect(find.byKey(const Key('find-live-match')), findsOneWidget);
    expect(find.byType(DuelingSwords), findsNothing);
    expect(tester.widget<GestureDetector>(find.byKey(const Key('arena-shop'))).onTap, isNull);
    final button = tester.getRect(find.byKey(const Key('find-live-match')));
    final adventure = tester.getRect(find.byKey(const Key('arena-adventure')));
    final image = tester.getRect(find.byKey(const Key('arena-start-image')));
    expect((image.center.dx - button.center.dx).abs(), lessThan(1));
    expect((image.center.dy - button.center.dy).abs(), lessThan(1));
    expect((adventure.center.dx - button.center.dx).abs(), lessThan(1));
    expect(adventure.bottom, lessThan(button.top));
    expect(find.text('Ricompense PvP rimaste (24 ore): 7/10'), findsOneWidget);
    expect(find.text('INIZIA PARTITA'), findsNothing);
    expect(find.byKey(const Key('arena-start-image')), findsOneWidget);
    expect(find.byKey(const Key('arena-cancel-image')), findsNothing);
    expect(tester.takeException(), isNull);
  });
  testWidgets('Arena CANCEL art cancels active matchmaking', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    var startCalls = 0;
    var cancelCalls = 0;
    await tester.pumpWidget(MaterialApp(home: KrLocaleScope(
      language: KrLanguage.italian,
      child: Scaffold(body: ArenaLanding(
        header: const SizedBox.shrink(),
        hint: '',
        searching: true,
        onStart: () => startCalls++,
        onCancel: () => cancelCalls++,
        onAdventure: () {},
        rewardRemaining: 7,
      )),
    )));
    expect(find.byKey(const Key('arena-cancel-image')), findsOneWidget);
    expect(find.byKey(const Key('arena-adventure')), findsNothing);
    expect(tester.getRect(find.byType(DuelingSwords)).bottom,
        lessThan(tester.getRect(find.byKey(const Key('find-live-match'))).top));
    expect(find.byKey(const Key('arena-start-image')), findsNothing);
    expect(find.text('INIZIA PARTITA'), findsNothing);
    final image = tester.getRect(find.byKey(const Key('arena-cancel-image')));
    final target = tester.getRect(find.byKey(const Key('find-live-match')));
    expect((image.center.dx - target.center.dx).abs(), lessThan(1));
    expect((image.center.dy - target.center.dy).abs(), lessThan(1));
    await tester.tap(find.byKey(const Key('find-live-match')));
    expect(cancelCalls, 1);
    expect(startCalls, 0);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Arena START art launches matchmaking', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    var startCalls = 0;
    await tester.pumpWidget(MaterialApp(home: KrLocaleScope(
      language: KrLanguage.italian,
      child: Scaffold(body: ArenaLanding(
        header: const SizedBox.shrink(),
        hint: '',
        searching: false,
        onStart: () => startCalls++,
      )),
    )));
    await tester.tap(find.byKey(const Key('find-live-match')));
    expect(startCalls, 1);
    expect(tester.takeException(), isNull);
  });

  for (final searching in [false, true]) {
    testWidgets('Arena button remains the same size while PvP quota loads (searching: $searching)', (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      Widget screen(int? remaining) => MaterialApp(
        home: KrLocaleScope(
          language: KrLanguage.italian,
          child: Scaffold(
            body: ArenaLanding(
              header: const SizedBox.shrink(),
              hint: '',
              searching: searching,
              onStart: () {},
              onCancel: () {},
              rewardRemaining: remaining,
              rewardLimit: 10,
            ),
          ),
        ),
      );

      await tester.pumpWidget(screen(null));
      final key = Key(searching ? 'arena-cancel-image' : 'arena-start-image');
      final firstImage = tester.getRect(find.byKey(key));
      final firstTap = tester.getRect(find.byKey(const Key('find-live-match')));
      expect(find.byKey(const Key('pvp-rewards-remaining')), findsNothing);

      await tester.pumpWidget(screen(7));
      final loadedImage = tester.getRect(find.byKey(key));
      final loadedTap = tester.getRect(find.byKey(const Key('find-live-match')));
      expect(loadedImage, firstImage);
      expect(loadedTap, firstTap);
      expect(find.byKey(const Key('pvp-rewards-remaining')), findsOneWidget);

      await tester.pumpWidget(screen(null));
      expect(tester.getRect(find.byKey(key)), firstImage);
      expect(tester.getRect(find.byKey(const Key('find-live-match'))), firstTap);
      expect(tester.takeException(), isNull);
    });
  }


}
