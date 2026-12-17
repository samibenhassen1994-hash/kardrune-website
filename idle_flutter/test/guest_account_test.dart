import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/app.dart';
import 'package:idle_kardrune/features/pvp/arena_landing.dart';
import 'package:idle_kardrune/tutorial/home_tutorial.dart';
import 'package:idle_kardrune/features/profile/cloud_account_controller.dart';
import 'package:idle_kardrune/features/profile/guest_entry_dialog.dart';
import 'package:idle_kardrune/localization/kr_localizations.dart';
import 'package:idle_kardrune/models/player_save.dart';
import 'package:idle_kardrune/services/api_client.dart';
import 'package:idle_kardrune/services/local_save_service.dart';

class _Storage implements KeyValueStorage {
  final values = <String, String>{
    'idle-language-v1': 'en',
    'idle-tutorial-arena-v1': 'seen',
  };
  @override
  String? read(String key) => values[key];
  @override
  void write(String key, String value) => values[key] = value;
}

class _Auth implements CloudAuthPort, GuestAuthPort {
  final changes = StreamController<CloudIdentity?>.broadcast();
  @override
  CloudIdentity? currentIdentity;
  bool rejectLink = false, rejectGuest = false;
  int guests = 0, links = 0;
  @override
  Stream<CloudIdentity?> get accountChanges => changes.stream;
  @override
  Future<String> idToken() async => 'guest-test-token';
  @override
  Future<void> startGuestSession() async {
    guests++;
    if (rejectGuest) throw StateError('guest auth failed');
    currentIdentity = const CloudIdentity(uid: 'guest-1', isAnonymous: true);
    changes.add(currentIdentity);
  }

  @override
  Future<void> signInGoogle() async {
    links++;
    if (rejectLink) throw StateError('already linked');
    currentIdentity = const CloudIdentity(
      uid: 'guest-1',
      email: 'test@example.com',
    );
    changes.add(currentIdentity);
  }

  @override
  Future<void> signInEmail(
    String email,
    String password, {
    required bool register,
  }) async {
    throw StateError('must not replace guest UID');
  }

  @override
  Future<void> sendPasswordReset(String email) async {}
  @override
  Future<void> signOutAccount() async {
    currentIdentity = null;
    changes.add(null);
  }
}

class _Api implements ApiTransport {
  int saves = 0;
  List<String>? ownedCards;
  int? freeCharges;
  Completer<ApiResponse>? deckResponse;
  final profiles = <String>[];
  final requests = <ApiRequest>[];
  @override
  Future<ApiResponse> send(ApiRequest request) async {
    requests.add(request);
    if (request.path == '/api/me') {
      if (profiles.isNotEmpty) return ApiResponse(200, profiles.removeAt(0));
      return const ApiResponse(
        200,
        '{"nameChosen":true,"player":{"display_name":"RuneGuest"}}',
      );
    }
    if (request.path == '/api/save') {
      if (request.method == 'GET') {
        return const ApiResponse(200, '{"revision":0}');
      }
      saves++;
      return ApiResponse(
        200,
        jsonEncode({
          'revision': 7,
          'save': PlayerSave.initial()
              .copyWith(shards: 2222, owned: ownedCards)
              .toJson(),
        }),
      );
    }
    if (request.method == 'GET' && request.path == '/api/summon' && freeCharges != null) {
      return ApiResponse(200, jsonEncode({'available': freeCharges}));
    }
    if (request.path == '/api/pvp/deck') {
      if (request.method == 'PUT') {
        return ApiResponse(
          200,
          jsonEncode({
            'revision': 1,
            'cards': (jsonDecode(request.body!) as Map)['cards'],
          }),
        );
      }
      return deckResponse?.future ?? const ApiResponse(200, '{"revision":0,"cards":[]}');
    }
    if (request.path == '/api/pvp/live-ticket') {
      return const ApiResponse(
        503,
        '{"error":"Test transport stops before joining a real match"}',
      );
    }
    return const ApiResponse(200, '{}');
  }
}

void main() {

  testWidgets('a restored account does not show the nine-card warning until its deck loads', (tester) async {
    final auth = _Auth()..currentIdentity = const CloudIdentity(uid: 'guest-1', isAnonymous: true);
    final api = _Api()..deckResponse = Completer<ApiResponse>();
    final local = LocalSaveService(_Storage());
    final cloud = CloudAccountController(auth: auth, api: ApiClient(auth, api), local: local);
    await tester.pumpWidget(KardRuneApp(saveService: local, cloudController: cloud,
      enableCloudBootstrap: false, requireAuthentication: true));
    await tester.pumpAndSettle();
    ArenaLanding landing() => tester.widget<ArenaLanding>(find.byType(ArenaLanding));
    expect(landing().hint, 'Loading deck…');
    expect(landing().onStart, isNull);
    expect(landing().onAdventure, isNull);
    api.deckResponse!.complete(const ApiResponse(200, '{"revision":1,"cards":[]}'));
    await tester.pumpAndSettle();
    expect(landing().hint, 'You must put 9 cards in your deck to start a battle.');

    await tester.pumpWidget(const SizedBox());
    cloud.dispose();
    await auth.changes.close();
  });

  testWidgets('a missing deck response can be retried without treating the deck as empty', (tester) async {
    final auth = _Auth()..currentIdentity = const CloudIdentity(uid: 'guest-1', isAnonymous: true);
    final api = _Api()..deckResponse = Completer<ApiResponse>();
    final local = LocalSaveService(_Storage());
    final cloud = CloudAccountController(auth: auth, api: ApiClient(auth, api), local: local);
    await tester.pumpWidget(KardRuneApp(saveService: local, cloudController: cloud,
      enableCloudBootstrap: false, requireAuthentication: true));
    await tester.pumpAndSettle();
    ArenaLanding landing() => tester.widget<ArenaLanding>(find.byType(ArenaLanding));
    api.deckResponse!.complete(const ApiResponse(503, '{}'));
    await tester.pumpAndSettle();
    expect(landing().hint, 'Deck cloud unavailable. Changes on this device are not synchronized.');
    expect(landing().onAdventure, isNull);
    api.deckResponse = Completer<ApiResponse>();
    landing().onStart!();
    await tester.pumpAndSettle();
    expect(landing().hint, 'Loading deck…');
    api.deckResponse!.complete(const ApiResponse(200, '{"revision":1,"cards":[]}'));
    await tester.pumpAndSettle();
    expect(landing().hint, 'You must put 9 cards in your deck to start a battle.');

    await tester.pumpWidget(const SizedBox());
    cloud.dispose();
    await auth.changes.close();
  });

  testWidgets('a failed optional guest sign-in stays on the arena and can be retried', (tester) async {
    final auth = _Auth()..rejectGuest = true;
    final api = _Api();
    final local = LocalSaveService(_Storage());
    final cloud = CloudAccountController(auth: auth, api: ApiClient(auth, api), local: local);
    await tester.pumpWidget(KardRuneApp(saveService: local, cloudController: cloud,
      enableCloudBootstrap: false, requireAuthentication: false));
    await tester.pumpAndSettle();
    final findMatch = find.byKey(const Key('find-live-match'));
    final guest = find.byKey(const Key('start-guest-session'));
    await tester.ensureVisible(findMatch);
    await tester.tap(findMatch);
    await tester.pumpAndSettle();
    await tester.tap(guest);
    await tester.pumpAndSettle();
    expect(findMatch, findsOneWidget);
    expect(auth.guests, 1);
    auth.rejectGuest = false;
    await tester.ensureVisible(findMatch);
    await tester.tap(findMatch);
    await tester.pumpAndSettle();
    await tester.tap(guest);
    await tester.pumpAndSettle();
    expect(cloud.identity?.isAnonymous, isTrue);
    await tester.pumpWidget(const SizedBox());
    cloud.dispose();
    await auth.changes.close();
  });

  testWidgets('the updated first guide offers one test summon even without real charges', (tester) async {
    tester.view.physicalSize = const Size(393, 852);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final auth = _Auth()..currentIdentity = const CloudIdentity(uid: 'guest-1', isAnonymous: true);
    final api = _Api()..freeCharges = 0;
    final storage = _Storage()
      ..values['idle-motion-preference-v1'] = 'reduced'
      ..values['idle-guild-training-v2:guest-1:3'] = 'seen';
    final local = LocalSaveService(storage);
    final cloud = CloudAccountController(auth: auth, api: ApiClient(auth, api), local: local);
    await tester.pumpWidget(KardRuneApp(
      saveService: local,
      cloudController: cloud,
      enableCloudBootstrap: false,
      requireAuthentication: true,
      autoTutorial: true,
    ));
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

    GuildMasterHomeTutorial tutorial() =>
        tester.widget<GuildMasterHomeTutorial>(find.byType(GuildMasterHomeTutorial));
    Future<void> skipGuide() async {
      await tester.tap(find.byKey(const Key('home-tutorial-dismiss')));
      await tester.pumpAndSettle();
      expect(find.byType(GuildMasterHomeTutorial), findsNothing);
    }
    void expectChapter(String id) {
      expect(tutorial().controller.started, isTrue);
      expect(tutorial().controller.flow!.script.id, id);
      expect(find.byKey(const Key('home-tutorial-start')), findsNothing);
    }

    expectChapter('arena');
    await skipGuide();
    await tapText('CARDS');
    expectChapter('cards');
    await skipGuide();
    await tapText('FORGE');
    expectChapter('forge');
    await skipGuide();
    await tapText('CARDS');
    expect(find.byType(GuildMasterHomeTutorial), findsNothing);
    await tapText('SUMMON');
    expectChapter('summon');
    await jumpToGate();
    await tapText('INFO');
    await jumpToGate();
    await tapText('CLOSE');
    expect(find.byKey(const Key('summon-paid-button')).hitTestable(), findsNothing);
    expect(find.text('Test summon').hitTestable(), findsOneWidget);
    expect(storage.values['idle-summon-practice-v1:guest-1'], 'seen');
    final before = local.load().toJson();
    await tapText('Test summon');
    expect(find.byKey(const Key('summon-old-card')), findsOneWidget);
    expect(find.byKey(const Key('summon-new-card')), findsOneWidget);
    tutorial().controller.seek(68.12);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('summon-keep')));
    await tester.pumpAndSettle();
    expect(local.load().toJson(), before);
    expect(api.requests.where((r) =>
      r.method == 'POST' && r.path.startsWith('/api/summon')), isEmpty);
    await skipGuide();
    await tapText('CARDS');
    await tapText('SUMMON');
    expect(find.byType(GuildMasterHomeTutorial), findsNothing);
    expect(find.text('Test summon'), findsNothing);
    await tester.pumpWidget(const SizedBox());
    await auth.changes.close();
  });

  for (final (label, session) in const <(String, CloudIdentity?)>[
    ('returning guest', CloudIdentity(uid: 'guest-1', isAnonymous: true)),
    ('returning registered player', CloudIdentity(uid: 'registered-1', email: 'test@example.invalid')),
    ('new player', null),
  ]) {
    testWidgets('auth choices wait for session restoration: $label', (tester) async {
      final auth = _Auth();
      final api = _Api();
      final local = LocalSaveService(_Storage());
      final restored = Completer<CloudAccountController?>();
      await tester.pumpWidget(
        KardRuneApp(
          saveService: local,
          cloudBootstrap: (_, _) => restored.future,
          requireAuthentication: true,
        ),
      );
      final guest = find.byKey(const Key('start-guest-session'));
      final signIn = find.byKey(const Key('kr-guest-secondary'));
      final nav = find.byKey(const Key('idle-navigation-bar'));
      void expectNoGateChoices() {
        expect(guest, findsNothing);
        expect(signIn, findsNothing);
      }

      expectNoGateChoices();
      expect(nav, findsNothing);
      await tester.pump(const Duration(milliseconds: 800));
      expectNoGateChoices();
      expect(nav, findsNothing);
      expect(api.requests, isEmpty);

      auth.currentIdentity = session;
      restored.complete(CloudAccountController(auth: auth, api: ApiClient(auth, api), local: local));
      // Check the first rendered frame after the provider resolves, not just
      // the settled frame, since the regression lasts only briefly.
      await tester.pump();
      if (session != null) expectNoGateChoices();
      await tester.pumpAndSettle();
      if (session == null) {
        expect(guest, findsOneWidget);
        expect(signIn, findsOneWidget);
        expect(nav, findsNothing);
      } else {
        expectNoGateChoices();
        expect(nav, findsOneWidget);
      }
      await tester.pumpWidget(const SizedBox());
      await auth.changes.close();
    });
  }

  testWidgets('the assigned guest handle is shown without renaming the save', (tester) async {
    final auth = _Auth();
    final api = _Api()..profiles.addAll([
      '{"nameChosen":true,"guestName":"Guest#4837","player":{"display_name":"Guest#4837"}}',
      '{"nameChosen":false,"guestName":"Guest#4837","player":{"display_name":"Guest#4837"}}',
    ]);
    final local = LocalSaveService(_Storage());
    final cloud = CloudAccountController(auth: auth, api: ApiClient(auth, api), local: local);
    addTearDown(auth.changes.close);
    await tester.pumpWidget(
      KardRuneApp(
        saveService: local,
        cloudController: cloud,
        enableCloudBootstrap: false,
        requireAuthentication: true,
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('start-guest-session')));
    await tester.pumpAndSettle();
    expect(find.text('Guest#4837'), findsWidgets);
    expect(local.load().name, isNot('Guest#4837'));
    await tester.tap(find.text('PROFILE').last);
    await tester.pumpAndSettle();
    expect(find.textContaining('Guest#4837'), findsWidgets);

    expect(await cloud.signInGoogle(), isTrue);
    await tester.pumpAndSettle();
    expect(cloud.identity?.uid, 'guest-1');
    expect(cloud.nameChosen, isFalse);
    expect(find.text('Guest#4837'), findsWidgets);
    expect(local.load().shards, 2222);
    expect(api.saves, 1);
  });

  testWidgets(
    'the start screen locks every menu until auth and locks again on logout',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final auth = _Auth(), api = _Api(), local = LocalSaveService(_Storage());
      final cloud = CloudAccountController(
        auth: auth,
        api: ApiClient(auth, api),
        local: local,
      );
      await tester.pumpWidget(
        KardRuneApp(
          saveService: local,
          cloudController: cloud,
          enableCloudBootstrap: false,
          requireAuthentication: true,
        ),
      );
      await tester.pumpAndSettle();
      final gate = find.byKey(const Key('kr-mandatory-auth'));
      final nav = find.byKey(const Key('idle-navigation-bar'));
      expect(gate, findsOneWidget);
      expect(nav, findsNothing);
      expect(find.byKey(const Key('kr-guest-close')), findsNothing);
      expect(find.byKey(const Key('find-live-match')), findsNothing);
      expect(
        api.requests,
        isEmpty,
        reason: 'menus must not start guest-only or signed-in calls',
      );
      await tester.tap(find.byKey(const Key('kr-guest-secondary')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('kr-start-google')), findsOneWidget);
      expect(find.byKey(const Key('kr-start-email')), findsOneWidget);
      await tester.tap(find.text('CANCEL'));
      await tester.pumpAndSettle();
      expect(nav, findsNothing);
      auth.rejectGuest = true;
      await tester.tap(find.byKey(const Key('start-guest-session')));
      await tester.pumpAndSettle();
      expect(gate, findsOneWidget);
      expect(nav, findsNothing);
      auth.rejectGuest = false;
      await tester.tap(find.byKey(const Key('start-guest-session')));
      await tester.pumpAndSettle();
      expect(cloud.identity?.isAnonymous, isTrue);
      expect(gate, findsNothing);
      expect(nav, findsOneWidget);
      await cloud.signOut();
      await tester.pumpAndSettle();
      expect(gate, findsOneWidget);
      expect(nav, findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
      cloud.dispose();
      await auth.changes.close();
    },
  );

  testWidgets(
    'without account services the gate offers retry, not local navigation',
    (tester) async {
      await tester.pumpWidget(
        const KardRuneApp(
          enableCloudBootstrap: false,
          requireAuthentication: true,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('kr-mandatory-auth')), findsOneWidget);
      expect(find.byKey(const Key('kr-auth-retry')), findsOneWidget);
      expect(find.byKey(const Key('idle-navigation-bar')), findsNothing);
    },
  );

  for (final (locales, saved, title) in const [
    ([Locale('en', 'US')], null, 'Enter KardRune'),
    ([Locale('it', 'IT')], null, 'Entra in KardRune'),
    ([Locale('es', 'MX')], null, 'Entra en KardRune'),
    ([Locale('ja', 'JP')], null, 'KardRuneへようこそ'),
    ([Locale('ko', 'KR')], null, 'KardRune에 입장'),
    ([Locale('zh', 'TW')], null, '进入 KardRune'),
    ([Locale('fr', 'FR'), Locale('de', 'DE')], null, 'Betritt KardRune'),
    ([Locale('fr', 'FR')], null, 'Enter KardRune'),
    ([Locale('es', 'ES')], 'de', 'Betritt KardRune'),
  ]) {
    testWidgets('guest gate locale: $locales, saved: $saved', (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      tester.binding.platformDispatcher.localesTestValue = locales;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.binding.platformDispatcher.clearLocalesTestValue);
      final storage = _Storage();
      if (saved == null) {
        storage.values.remove('idle-language-v1');
      } else {
        storage.values['idle-language-v1'] = saved;
      }
      final auth = _Auth(), api = _Api(), local = LocalSaveService(storage);
      final cloud = CloudAccountController(
        auth: auth,
        api: ApiClient(auth, api),
        local: local,
      );
      await tester.pumpWidget(
        KardRuneApp(
          saveService: local,
          cloudController: cloud,
          enableCloudBootstrap: false,
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('find-live-match')));
      await tester.pumpAndSettle();
      expect(find.text(title), findsOneWidget);
      final gate = tester.element(find.byKey(const Key('kr-guest-entry')));
      final lang = KrLocaleScope.languageOf(gate);
      for (final key in [
        'PLAY AS GUEST',
        'I ALREADY HAVE AN ACCOUNT',
        'Play without email. Link an account later to recover your progress.',
      ]) {
        final translated = KrTranslations.translate(lang, key);
        if (lang != KrLanguage.english) expect(translated, isNot(key));
        expect(
          find.descendant(
            of: find.byKey(const Key('kr-guest-entry')),
            matching: find.text(translated),
          ),
          findsOneWidget,
        );
      }
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
      cloud.dispose();
      await auth.changes.close();
    });
  }

  testWidgets(
    'guest gate fits compact Italian screens and keeps practice secondary',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var played = false;
      var practiced = false;
      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => KrLocaleScope(
            language: KrLanguage.italian,
            child: MediaQuery(
              data: MediaQuery.of(context)
                  .copyWith(textScaler: TextScaler.linear(1.35)),
              child: child!,
            ),
          ),
          home: Scaffold(
            body: GuestEntryDialog(
              allowPractice: true,
              onPlay: () => played = true,
              onSecondary: () => practiced = true,
              onClose: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Entra in KardRune'), findsOneWidget);
      expect(find.text('SOLO PROVA'), findsOneWidget);
      final choose = find.byKey(const Key('kr-guest-secondary'));
      await tester.ensureVisible(choose);
      await tester.tap(choose);
      expect(practiced, isTrue);
      expect(played, isFalse);
      expect(tester.takeException(), isNull);
    },
  );

  test('guest obtains a cloud identity and linking preserves data, ranking UID and revision', () async {
    final auth = _Auth(), api = _Api(), local = LocalSaveService(_Storage());
    final cloud = CloudAccountController(
      auth: auth,
      api: ApiClient(auth, api),
      local: local,
    );
    addTearDown(() async {
      cloud.dispose();
      await auth.changes.close();
    });
    cloud.start();
    await cloud.settle;
    expect(
      await Future.wait([cloud.startGuestSession(), cloud.startGuestSession()]),
      everyElement(isTrue),
    );
    expect(auth.guests, 1);
    expect(cloud.identity?.isAnonymous, isTrue);
    expect(cloud.state, CloudAccountState.synced);
    expect(cloud.revision, 7);
    expect(api.saves, 1);
    expect(
      await cloud.signInEmail(
        'test@example.com',
        'test-password',
        register: false,
      ),
      isFalse,
    );
    auth.rejectLink = true;
    expect(await cloud.signInGoogle(), isFalse);
    expect(cloud.identity?.isAnonymous, isTrue);
    expect(cloud.state, CloudAccountState.synced);
    auth.rejectLink = false;
    expect(await cloud.signInGoogle(), isTrue);
    await cloud.settle;
    expect(cloud.identity?.uid, 'guest-1');
    expect(cloud.identity?.isAnonymous, isFalse);
    expect(cloud.revision, 7);
    expect(cloud.chosenDisplayName, 'RuneGuest');
    expect(local.load().shards, 2222);
    expect(api.saves, 1, reason: 'linking must not create another save or UID');
  });

  testWidgets(
    'Arena lets a new visitor continue as guest and ask for a ranked match without email',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final auth = _Auth(), api = _Api(), local = LocalSaveService(_Storage());
      const deck = [
        'sam:1',
        'lira:1',
        'rhea:1',
        'dren:1',
        'tor:1',
        'aria:1',
        'kael:1',
        'neris:1',
        'nyra:1',
      ];
      local.save(PlayerSave.initial().copyWith(owned: deck));
      local.saveDeck(deck);
      api.ownedCards = deck;
      final cloud = CloudAccountController(
        auth: auth,
        api: ApiClient(auth, api),
        local: local,
      );
      await tester.pumpWidget(
        KardRuneApp(
          saveService: local,
          cloudController: cloud,
          enableCloudBootstrap: false,
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('find-live-match')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('start-guest-session')), findsOneWidget);
      expect(find.byKey(const Key('kr-guest-entry')), findsOneWidget);
      expect(find.byKey(const Key('kr-guest-secondary')), findsOneWidget);
      expect(
        tester.getSize(find.byKey(const Key('start-guest-session'))).height,
        greaterThanOrEqualTo(48),
      );
      await tester.tap(find.byKey(const Key('start-guest-session')));
      await tester.pumpAndSettle();
      expect(auth.guests, 1);
      expect(cloud.identity?.isAnonymous, isTrue);
      expect(find.byKey(const Key('account-section')), findsNothing);
      expect(find.byKey(const Key('cloud-email-field')), findsNothing);
      expect(
        local.loadDeck(),
        deck,
        reason: 'existing local deck survives first guest activation',
      );
      await tester.tap(find.byKey(const Key('find-live-match')));
      await tester.pumpAndSettle();
      final requests = api.requests
          .where((r) => r.path == '/api/pvp/live-ticket')
          .toList();
      expect(requests, hasLength(1));
      expect(requests.single.method, 'POST');
      expect(
        requests.single.headers.values,
        contains('Bearer guest-test-token'),
      );
      expect(
        api.requests.where(
          (r) => r.path == '/api/pvp/deck' && r.method == 'PUT',
        ),
        hasLength(1),
      );
      await tester.pumpWidget(const SizedBox());
      cloud.dispose();
      await auth.changes.close();
    },
  );
}
