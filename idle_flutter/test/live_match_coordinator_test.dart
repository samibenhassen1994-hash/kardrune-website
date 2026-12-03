import 'dart:async';
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/features/pvp/live_match_coordinator.dart';
import 'package:idle_kardrune/repositories/pvp_repository.dart';
import 'package:idle_kardrune/services/api_client.dart';
import 'package:idle_kardrune/services/live_pvp_socket.dart';

class _Auth implements AuthTokenProvider {
  @override
  Future<String> idToken() async => 't';
}

class _Transport implements ApiTransport {
  final requests = <ApiRequest>[];
  @override
  Future<ApiResponse> send(ApiRequest r) async {
    requests.add(r);
    if (r.path.endsWith('live-ticket')) {
      return const ApiResponse(
        200,
        '{"url":"wss://pvp.test/connect","ticket":"abc","expiresAt":99}',
      );
    }
    if (r.path.endsWith('/deck')) {
      return const ApiResponse(200, '{"cards":["sam:1"],"revision":1}');
    }
    return const ApiResponse(200, '{}');
  }
}

class _Socket implements PvpEventSocket {
  final controller = StreamController<PvpEvent>();
  final sent = <String>[];
  bool closed = false;
  @override
  Stream<PvpEvent> get events => controller.stream;
  @override
  void send(String value) => sent.add(value);
  @override
  Future<void> close() async {
    closed = true;
    await controller.close();
  }
}

const hand = HandEvent(
  round: 1,
  opponent: 'Rival',
  score: [0, 0],
  hand: [PvpCard(id: 'sam:1', hero: 'sam', stage: 1, attack: 40, crit: 4)],
  deckSize: 9,
  usedCount: 0,
  durationMs: 30000,
  deadline: 30000,
  matchId: 'm',
);

void main() {
  test('iOS sees understandable errors instead of minified class names', () {
    expect(
      describeLivePvpError(const ApiFailure(503, 'unavailable')),
      'Live PvP server unavailable. Please try again later.',
    );
    expect(
      describeLivePvpError(
        const ApiFailure(400, 'Save and configure your deck first'),
      ),
      contains('Save and configure your deck first'),
    );
    expect(
      describeLivePvpError(const FormatException('bad response')),
      contains('invalid server response'),
    );
    expect(
      describeLivePvpError(StateError('connection refused')),
      contains('Check your internet connection'),
    );
  });
  test('ticket opens socket and first hand opens arena', () async {
    final transport = _Transport(), socket = _Socket();
    final c = LiveMatchCoordinator(
      repository: PvpRepository(ApiClient(_Auth(), transport)),
      connect: (url, ticket) => socket,
    );
    await c.findMatch();
    expect(c.state, LiveMatchState.waiting);
    socket.controller.add(hand);
    await Future<void>.delayed(Duration.zero);
    expect(c.state, LiveMatchState.arena);
    expect(c.arena.hand?.opponent, 'Rival');
    expect(c.arena.seconds, 30);
    expect(c.play('sam:1'), isTrue);
    expect(jsonDecode(socket.sent.single), {'type': 'play', 'id': 'sam:1'});
    await c.close();
    expect(socket.closed, isTrue);
    expect(c.arena.hand, isNull);
    c.dispose();
  });
  test(
    'authoritative replay sends ready once and disconnect is visible',
    () async {
      final socket = _Socket();
      final c = LiveMatchCoordinator(
        repository: PvpRepository(ApiClient(_Auth(), _Transport())),
        connect: (url, ticket) => socket,
        hitDuration: Duration.zero,
      );
      await c.findMatch();
      socket.controller.add(hand);
      await Future<void>.delayed(Duration.zero);
      final result = RoundResultEvent({
        'winner': 0,
        'cards': [
          {'id': 'sam:1', 'hero': 'sam', 'stage': 1, 'attack': 40, 'crit': 4},
          {'id': 'dren:1', 'hero': 'dren', 'stage': 1, 'attack': 65, 'crit': 7},
        ],
        'log': [],
        'score': [1, 0],
      });
      socket.controller.add(result);
      socket.controller.add(result);
      await Future<void>.delayed(const Duration(milliseconds: 2100));
      expect(
        socket.sent.where((v) => jsonDecode(v)['type'] == 'ready').length,
        1,
      );
      await socket.controller.close();
      await Future<void>.delayed(Duration.zero);
      expect(c.arena.popup, 'CONNECTION LOST');
      c.dispose();
    },
  );
  test('deck saves and reloads through existing endpoint', () async {
    final transport = _Transport();
    final c = LiveMatchCoordinator(
      repository: PvpRepository(ApiClient(_Auth(), transport)),
      connect: (url, ticket) => _Socket(),
    );
    await c.saveDeck(['sam:1'], 0);
    final loaded = await c.loadDeck();
    expect(loaded.cards, ['sam:1']);
    expect(loaded.revision, 1);
    expect(
      transport.requests.any(
        (r) => r.method == 'PUT' && r.path == '/api/pvp/deck',
      ),
      isTrue,
    );
    c.dispose();
  });
  test('duplicate session error leaves the first match untouched and never shows connection lost', () async {
    final socket = _Socket();
    final c = LiveMatchCoordinator(
      repository: PvpRepository(ApiClient(_Auth(), _Transport())),
      connect: (_, _) => socket,
    );
    await c.findMatch();
    socket.controller.add(const ErrorEvent('', code: 'account_session_active'));
    await socket.controller.close();
    await Future<void>.delayed(Duration.zero);
    expect(c.state, LiveMatchState.error);
    expect(
      c.message,
      'Account already in a match or matchmaking on another device.',
    );
    expect(c.arena.popup, isNot('CONNECTION LOST'));
    c.dispose();
  });
  test('duplicate combat preparation preserves the mounted arena and resends readiness', () async {
    final socket=_Socket();
    final c=LiveMatchCoordinator(repository:PvpRepository(ApiClient(_Auth(),_Transport())),connect:(_,_)=>socket);
    await c.findMatch();
    final prepare={'type':'combat_prepare','matchId':'same','round':1};
    socket.controller.add(CombatEvent(prepare));
    await Future<void>.delayed(Duration.zero);
    final original=c.arena.prepare3d;
    c.arena.sendCombat!({'type':'combat_ready','matchId':'same','round':1});
    socket.controller.add(CombatEvent({...prepare}));
    await Future<void>.delayed(Duration.zero);
    expect(identical(c.arena.prepare3d,original),isTrue);
    expect(socket.sent.where((s)=>jsonDecode(s)['type']=='combat_ready').length,2);
    socket.controller.add(CombatEvent({...prepare,'round':2}));
    await Future<void>.delayed(Duration.zero);
    expect(identical(c.arena.prepare3d,original),isFalse);
    c.dispose();
  });

}
