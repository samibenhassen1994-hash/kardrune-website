import 'dart:convert';

import 'package:web_socket_channel/web_socket_channel.dart';

class PvpCard {
  const PvpCard({
    required this.id,
    required this.hero,
    required this.stage,
    required this.attack,
    required this.crit,
    this.skillId,
    this.skillRarity,
    this.skillVersion,
  });
  final String id, hero;
  final int stage, attack, crit;
  final String? skillId, skillRarity;
  final int? skillVersion;
  factory PvpCard.fromJson(Map<String, dynamic> j) => PvpCard(
    id: j['id'] as String,
    hero: j['hero'] as String,
    stage: j['stage'] as int,
    attack: j['attack'] as int,
    crit: j['crit'] as int,
    skillId: j['skillId'] as String?,
    skillRarity: j['skillRarity'] as String?,
    skillVersion: j['skillVersion'] as int?,
  );
}

sealed class PvpEvent {
  const PvpEvent();
  static PvpEvent decode(Map<String, dynamic> j) {
    switch (j['type']) {
      case 'ping':
        return const PingEvent();
      case 'waiting':
        return const WaitingEvent();
      case 'dice':
        return DiceEvent(
          online:j['protocol']==2,team:j['team']==true,
          rolls: List<int>.from(j['rolls'] as List),
          attempts: (j['attempts'] as List)
              .map((value) => List<int>.from(value as List))
              .toList(),
          starter: j['starter'] as int,
          matchId: j['matchId'] as String,
        );
      case 'hand':
        return HandEvent(
          draft: j['team']==true?Map<String,dynamic>.from(j):null,
          round: j['round'] as int,
          opponent: j['opponent'] as String,
          nextBlessing: (j['nextBlessing'] as Map?)?.cast<String, dynamic>(),
          playerName: j['playerName'] as String?,
          playerAvatar: j['playerAvatar'] as String?,
          opponentAvatar: j['opponentAvatar'] as String?,
          score: List<int>.from(j['score'] as List),
          hand: (j['hand'] as List)
              .map((v) => PvpCard.fromJson(Map<String, dynamic>.from(v as Map)))
              .toList(),
          deckSize: j['deckSize'] as int,
          usedCount: j['usedCount'] as int,
          durationMs: j['durationMs'] as int,
          deadline: j['deadline'] as int,
          matchId: j['matchId'] as String,
        );
      case 'locked':
        return LockedEvent(j['card'] as String, j['automatic'] == true);
      case 'opponent_locked':
        return const OpponentLockedEvent();
      case 'combat_prepare':
      case 'scene_clock':
      case 'combat_state':
      case 'combat_ack':
        return CombatEvent(j);
      case 'round_result':
        return RoundResultEvent(Map<String, dynamic>.from(j));
      case 'finished':
        return FinishedEvent(
          j['reason'] as String,
          j['winner'] as String,
          List<int>.from(j['score'] as List),
          reward: (j['reward'] as num?)?.toInt() ?? 0,
          rankDelta:(j['rankDelta'] as num?)?.toInt(),
          combat:j['combat'] is Map?Map<String,dynamic>.from(j['combat'] as Map):null,
        );
      case 'error':
        return ErrorEvent(
          j['message'] as String? ?? '',
          code: j['code'] as String?,
        );
      default:
        throw FormatException('Unknown PvP event ${j['type']}');
    }
  }
}

class CombatEvent extends PvpEvent {
  const CombatEvent(this.json);
  final Map<String,dynamic> json;
}

class PingEvent extends PvpEvent {
  const PingEvent();
}

class WaitingEvent extends PvpEvent {
  const WaitingEvent();
}

class DiceEvent extends PvpEvent {
  final bool online,team;
  const DiceEvent({this.online=false,this.team=false,
    required this.rolls,
    required this.attempts,
    required this.starter,
    required this.matchId,
  });
  final List<int> rolls;
  final List<List<int>> attempts;
  final int starter;
  final String matchId;
}

class OpponentLockedEvent extends PvpEvent {
  const OpponentLockedEvent();
}

class HandEvent extends PvpEvent {
  const HandEvent({
    this.draft,
    required this.round,
    required this.opponent,
    this.nextBlessing,
    this.playerName,
    this.playerAvatar,
    this.opponentAvatar,
    required this.score,
    required this.hand,
    required this.deckSize,
    required this.usedCount,
    required this.durationMs,
    required this.deadline,
    required this.matchId,
  });
  final Map<String,dynamic>? draft;
  final int round, deckSize, usedCount, durationMs, deadline;
  final Map<String,dynamic>? nextBlessing;
  final String opponent, matchId;
  final String? playerName, playerAvatar, opponentAvatar;
  final List<int> score;
  final List<PvpCard> hand;
}

class LockedEvent extends PvpEvent {
  const LockedEvent(this.card, this.automatic);
  final String card;
  final bool automatic;
}

class RoundResultEvent extends PvpEvent {
  RoundResultEvent(this.json);
  final Map<String, dynamic> json;
}

class FinishedEvent extends PvpEvent {
  const FinishedEvent(this.reason, this.winner, this.score, {this.reward = 0,this.combat,this.rankDelta});
  final String reason, winner;
  final List<int> score;
  final int reward;
  final Map<String,dynamic>? combat;
  final int? rankDelta;
}

class ErrorEvent extends PvpEvent {
  const ErrorEvent(this.message, {this.code});
  final String message;
  final String? code;
}

abstract interface class PvpSocketPort {
  void send(String value);
  Future<void> close();
}

abstract interface class PvpEventSocket implements PvpSocketPort {
  Stream<PvpEvent> get events;
}

class LivePvpSocket implements PvpEventSocket {
  LivePvpSocket._(this.channel);
  final WebSocketChannel channel;
  static Uri connectionUri(String url, String ticket) {
    final base = Uri.parse(url);
    return base.replace(
      path: '/connect',
      queryParameters: {...base.queryParameters, 'ticket': ticket},
    );
  }

  factory LivePvpSocket.connect(String url, String ticket) =>
      LivePvpSocket._(WebSocketChannel.connect(connectionUri(url, ticket)));
  @override
  Stream<PvpEvent> get events => channel.stream
      .where((value) => value is String)
      .map(
        (value) => PvpEvent.decode(
          Map<String, dynamic>.from(jsonDecode(value as String) as Map),
        ),
      );
  @override
  void send(String value) => channel.sink.add(value);
  @override
  Future<void> close() => channel.sink.close();
}
