import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/features/pvp/live_pvp_arena.dart';
import 'package:idle_kardrune/services/live_pvp_socket.dart';
void main(){
 test('finished result preserves the loaded team scene and server payload',(){
  final event=PvpEvent.decode({'type':'finished','reason':'completed','winner':'you','score':[2,0],'reward':100,'rankDelta':25,'combat':{'summary':{'mvp':4}}}) as FinishedEvent;
  expect(event.rankDelta,25);expect(event.combat?['summary']['mvp'],4);
  final controller=ArenaViewController();
  final scene={'phase':'combat','team':true};controller.prepareCombat(scene);
  controller.finish(event.winner,event.score,reward:event.reward);
  expect(identical(controller.prepare3d,scene),true);
  expect(controller.rewardStatus,'pending');
  controller.setRewardStatus('credited');expect(controller.rewardStatus,'credited');controller.dispose();
 });
 test('failed initiative does not keep an unfinished dice iframe',(){
  final controller=ArenaViewController();controller.prepareCombat({'phase':'initiative','team':true});
  controller.finish('draw',[0,0]);expect(controller.prepare3d,isNull);controller.dispose();
 });
}
