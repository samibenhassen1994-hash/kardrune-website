import 'dart:async';
import 'package:flutter/material.dart';
import 'package:idle_kardrune/features/pvp/live_match_coordinator.dart';
import 'package:idle_kardrune/features/pvp/live_pvp_arena.dart';
import 'package:idle_kardrune/repositories/pvp_repository.dart';
import 'package:idle_kardrune/services/live_pvp_socket.dart';
import 'package:web/web.dart' as web;

// Browser integration fixture. All traffic stays on the loopback test server.
class _LocalTickets implements PvpRepository {
  @override
  Future<LiveTicket> liveTicket() async {
    final uri = Uri.base;
    if (uri.host != '127.0.0.1') throw StateError('Loopback only');
    return LiveTicket(uri.replace(scheme:'ws',path:'/connect').toString(),'fixture',0);
  }
  @override dynamic noSuchMethod(Invocation i) => super.noSuchMethod(i);
}

void main(){
  WidgetsFlutterBinding.ensureInitialized();
  final coordinator=LiveMatchCoordinator(repository:_LocalTickets(),connect:LivePvpSocket.connect);
  final selected=<int>{};
  coordinator.addListener((){
    final arena=coordinator.arena,hand=coordinator.arena.hand;
    if(hand!=null && hand.hand.isNotEmpty && selected.add(hand.draft?['turn'] as int? ?? hand.round))scheduleMicrotask(()=>coordinator.play(hand.hand.first.id));
    if(arena.matchFinished)web.document.body?.dataset['result']=arena.matchWinner;
  });
  runApp(MaterialApp(home:Scaffold(body:LivePvpArena(controller:coordinator.arena,onReady:coordinator.ready,onPlay:coordinator.play))));
  unawaited(coordinator.findMatch());
}
