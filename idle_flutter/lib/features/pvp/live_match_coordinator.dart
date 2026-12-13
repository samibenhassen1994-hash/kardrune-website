import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../../repositories/pvp_repository.dart';
import '../../services/api_client.dart';
import '../../services/live_pvp_socket.dart';
import 'live_pvp_arena.dart';
import 'pvp_controller.dart';
import '../combat3d/live_frame_stub.dart' if (dart.library.js_interop) '../combat3d/live_frame_web.dart' show preloadCombatArena, preloadTeamHeroes;

typedef PvpSocketConnector = PvpEventSocket Function(String url, String ticket);

enum LiveMatchState { idle, connecting, waiting, arena, error }

class LiveMatchCoordinator extends ChangeNotifier {
  LiveMatchCoordinator({
    required this.repository,
    required this.connect,
    Duration hitDuration = const Duration(milliseconds: 940),
  }) : arena = ArenaViewController(hitDuration: hitDuration) {
    arena.onReady = ready;
    arena.sendCombat=(data){
      if(data['type']=='combat_ready')_frameReady=true;
      _socket?.send(jsonEncode(data));
    };
  }

  final PvpRepository repository;
  final PvpSocketConnector connect;
  final ArenaViewController arena;
  PvpEventSocket? _socket;
  PvpController? _protocol;
  StreamSubscription<PvpEvent>? _subscription;
  LiveMatchState state = LiveMatchState.idle;
  String message = 'Ready for a live match.';
  bool _closing = false;
  bool _duplicateRejected = false;
  void Function(String matchId, String reason, int reward)? onMatchFinished;

  Future<CloudDeck> loadDeck() => repository.loadDeck();
  Future<CloudDeck> saveDeck(List<String> cards, int revision) =>
      repository.saveDeck(cards, revision);

  Future<void> findMatch() async {
    await close();
    _duplicateRejected = false;
    state = LiveMatchState.connecting;
    message = 'Requesting secure match ticket…';
    notifyListeners();
    try {
      final ticket = await repository.liveTicket();
      final socket = connect(kIsWeb ? Uri.parse(ticket.url).replace(queryParameters:{...Uri.parse(ticket.url).queryParameters,'protocol':'2','format':'team3','rules':'2'}).toString() : ticket.url, ticket.ticket);
      _listen(socket);
      state = LiveMatchState.waiting;
      message = 'Connected. Finding another player…';
      notifyListeners();
    } catch (error) {
      state = LiveMatchState.error;
      message = describeLivePvpError(error);
      notifyListeners();
    }
  }

  int _epoch=0;
  bool _online=false;
  bool _frameReady=false;
  bool _recovering=false;
  Completer<bool>? _resumeAttempt;
  void _resolveAttempt(bool value){
    final attempt=_resumeAttempt;
    if(attempt!=null&&!attempt.isCompleted)attempt.complete(value);
  }
  void _listen(PvpEventSocket socket) {
    _socket=socket;
    _protocol=PvpController(socket);
    _closing=false;
    void lost(){
      if(_closing||arena.matchFinished||_duplicateRejected||socket!=_socket)return;
      if(_recovering){_resolveAttempt(false);return;}
      if(_online){unawaited(_resume());}else{_disconnected('Connection lost. Match forfeited.');}
    }
    _subscription=socket.events.listen(_handle,onError:(Object error)=>lost(),onDone:lost);
  }
  Future<void> _resume() async {
    final id=arena.hand?.matchId;
    if(_recovering||id==null)return;
    _recovering=true;
    final epoch=_epoch;
    final deadline=DateTime.now().add(const Duration(seconds:27));
    while(!_closing && epoch==_epoch && _recovering && DateTime.now().isBefore(deadline)){
      await Future<void>.delayed(const Duration(seconds:1));
      if(epoch!=_epoch||_closing||!_recovering)return;
      try{
        final ticket=await repository.liveTicket();
        if(epoch!=_epoch||_closing||!_recovering)return;
        final base=Uri.parse(ticket.url);
        await _subscription?.cancel();
        if(epoch!=_epoch||_closing||!_recovering)return;
        await _socket?.close();
        if(epoch!=_epoch||_closing||!_recovering)return;
        final attempt=_resumeAttempt=Completer<bool>();
        _listen(connect(base.replace(queryParameters:{...base.queryParameters,'resume':id,'protocol':'2','format':'team3','rules':'2'}).toString(),ticket.ticket));
        final left=deadline.difference(DateTime.now());
        if(left.isNegative)break;
        final wait=left<const Duration(seconds:9)?left:const Duration(seconds:9);
        if(await attempt.future.timeout(wait,onTimeout:()=>false))return;
      }catch(_){/* Network may be transient during mobile foregrounding. */}
    }
    if(epoch==_epoch && _recovering){_recovering=false;_disconnected('Connection lost.');}
  }

  void _handle(PvpEvent event) {
    _protocol?.handle(event);
    switch (event) {
      case PingEvent():
        break;
      case WaitingEvent():
        state = LiveMatchState.waiting;
        message = 'Waiting for an opponent…';
      case DiceEvent():
        _online=event.online;
        if(event.online)preloadCombatArena();
        if(!event.online)arena.showDice(event);
        state = LiveMatchState.arena;
        message = event.starter == 0
            ? 'You won initiative.'
            : 'Rival won initiative.';
      case HandEvent():
        final teams=event.draft?['teams'] as List?;
        if(teams!=null)preloadTeamHeroes(teams.expand((team)=>(team as List)).map((card)=>(card as Map)['hero'] as String));
        final sameScene=_recovering && arena.prepare3d?['matchId']==event.matchId
            && arena.prepare3d?['round']==event.round;
        _resolveAttempt(true);_recovering=false;
        if(!sameScene){_frameReady=false;arena.startHand(event);}
        state = LiveMatchState.arena;
        message = 'Round ${event.round}';
      case LockedEvent():
        arena.lock(event.card, automatic: event.automatic);
      case OpponentLockedEvent():
        message = 'Opponent locked a card.';
      case CombatEvent():
        if(event.json['type']=='combat_prepare'){
          final existing=arena.prepare3d;
          if(existing!=null && existing['matchId']==event.json['matchId'] && existing['round']==event.json['round']){
            if(_frameReady)_socket?.send(jsonEncode({'type':'combat_ready','matchId':existing['matchId'],'round':existing['round']}));
          }else{
            _frameReady=false;
            arena.prepareCombat(event.json);
          }
        }
        if(event.json['type']=='scene_clock'||event.json['type']=='combat_state'){arena.combatStates.add(event.json);return;}
        if(event.json['type']=='combat_ack')return;
      case RoundResultEvent():
        if(event.json['protocol']==2){
          arena.recordStatistics(event.json);
          arena.score=List<int>.from(event.json['score'] as List);
          final generation=arena.generation;
          Future<void>.delayed(const Duration(seconds:2),(){if(!_closing&&generation==arena.generation)ready();});
        }else{arena.replay(event.json);}
      case FinishedEvent():
        if(event.combat!=null)arena.combatStates.add(event.combat!);
        arena.rankDelta=event.rankDelta;
        _resolveAttempt(true);_recovering=false;_online=false;
        arena.finish(event.winner, event.score, reward: event.reward);
        final id = _protocol?.matchId ?? arena.hand?.matchId;
        if (id != null) onMatchFinished?.call(id, event.reason, event.reward);
      case ErrorEvent():
        if(_recovering && event.code=='resume_unavailable'){_resolveAttempt(false);return;}
        _duplicateRejected = event.code == 'account_session_active';
        message = _duplicateRejected
            ? 'Account already in a match or matchmaking on another device.'
            : event.message;
        state = LiveMatchState.error;
    }
    notifyListeners();
  }

  bool play(String id) => _protocol?.play(id) ?? false;
  void ready() => _protocol?.ready();

  void _disconnected(String value) {
    arena.disconnect();
    state = LiveMatchState.arena;
    message = value;
    notifyListeners();
  }

  Future<void> close() async {
    _resolveAttempt(false);_epoch++;_recovering=false;
    _closing = true;
    if(_online&&!arena.matchFinished && _socket!=null){try{_socket!.send(jsonEncode({'type':'surrender'}));}catch(_){}}
    _online=false;
    arena.resetMatch();
    state = LiveMatchState.idle;
    message = 'Ready for a live match.';
    notifyListeners();
    await _subscription?.cancel();
    _subscription = null;
    final socket = _socket;
    _socket = null;
    _protocol?.reset();
    _protocol = null;
    if (socket != null) await socket.close();
  }

  @override
  void dispose() {
    _resolveAttempt(false);_epoch++;_recovering=false;
    _closing = true;
    _subscription?.cancel();
    _socket?.close();
    arena.dispose();
    super.dispose();
  }
}

String describeLivePvpError(Object error) {
  if (error is ApiFailure) {
    switch (error.statusCode) {
      case 401:
      case 403:
        return 'Live PvP: sign in again, then retry.';
      case 400:
      case 409:
        return 'Live PvP: ${error.message}';
      case 503:
        return 'Live PvP server unavailable. Please try again later.';
      default:
        return 'Live PvP request failed (HTTP ${error.statusCode}): ${error.message}';
    }
  }
  if (error is FormatException || error is TypeError) {
    return 'Live PvP received an invalid server response. Please try again later.';
  }
  return 'Could not connect to live PvP. Check your internet connection and retry.';
}
