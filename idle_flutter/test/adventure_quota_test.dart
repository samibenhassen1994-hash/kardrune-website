import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/features/combat3d/adventure_quota.dart';

void main() {
  testWidgets(
    'remaining loot and no-reward warning refresh without polling D1',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var requests = 0;
      final key = GlobalKey<AdventureQuotaState>();
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: AdventureQuota(
              key: key,
              language: 'it',
              load: () async => {
                'now': 1000,
                'resetAt': 3601000,
                'remaining': requests++ == 0 ? 1 : 0,
              },
            ),
          ),
        ),
      );
      await tester.pump();
      expect(find.textContaining('1/2'), findsOneWidget);
      expect(find.textContaining('01:00:00'), findsOneWidget);
      await tester.pump(const Duration(seconds: 3));
      expect(requests, 1);
      await key.currentState!.refresh();
      await tester.pump();
      expect(find.textContaining('0/2'), findsOneWidget);
      expect(find.textContaining('senza ricompense'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );
}
