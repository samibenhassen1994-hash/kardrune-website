import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/app.dart';
import 'package:idle_kardrune/features/forge/forge_screen.dart';
import 'package:idle_kardrune/features/summon/summon_screen.dart';

void main() {
  testWidgets('only visited menu screens mount and revisiting retains state', (tester) async {
    tester.view.physicalSize = const Size(393, 852);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(const KardRuneApp(enableCloudBootstrap: false));
    final summon = find.byType(SummonScreen, skipOffstage: false);
    final forge = find.byType(ForgeScreen, skipOffstage: false);
    expect(summon, findsNothing);
    expect(forge, findsNothing);
    await tester.tap(find.text('SUMMON').last);
    await tester.pumpAndSettle();
    final original = tester.state(summon);
    expect(forge, findsNothing);
    await tester.tap(find.text('ARENA').last);
    await tester.pumpAndSettle();
    expect(tester.state(summon), same(original));
    expect(TickerMode.valuesOf(tester.element(summon)).enabled, isFalse);
    await tester.tap(find.text('SUMMON').last);
    await tester.pumpAndSettle();
    expect(tester.state(summon), same(original));
    expect(TickerMode.valuesOf(tester.element(summon)).enabled, isTrue);
    expect(tester.takeException(), isNull);
  });
}
