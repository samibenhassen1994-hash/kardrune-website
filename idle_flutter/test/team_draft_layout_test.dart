import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/features/pvp/live_pvp_arena.dart';
import 'package:idle_kardrune/services/live_pvp_socket.dart';
void main(){
 for(final size in [const Size(320,568),const Size(390,844),const Size(430,932)]){
  testWidgets('team draft fits $size and selects card',(tester)async{
   tester.view.physicalSize=size;tester.view.devicePixelRatio=1;
   addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
   final cards=['sam','lira','dren'].map((hero)=>{'id':'$hero:1','hero':hero,'stage':1,'attack':40,'crit':4,'skillId':'N2'}).toList();
   final c=ArenaViewController();
   c.startHand(PvpEvent.decode({'type':'hand','team':true,'round':1,'matchId':'draft','selfIndex':0,'activeSide':0,'turn':4,
    'playerName':'Player','opponent':'Opponent','score':[0,0],'hand':cards,'teams':[cards.take(2).toList(),cards.take(2).toList()],
    'deckSize':9,'usedCount':6,'durationMs':10000,'deadline':DateTime.now().millisecondsSinceEpoch+10000}) as HandEvent);
   String? selected;
   await tester.pumpWidget(MaterialApp(home:LivePvpArena(controller:c,onPlay:(id)=>selected=id,onReady:(){})));
   await tester.pump(); // Start the post-frame deal ticker.
   await tester.pump(const Duration(milliseconds:820));
   expect(tester.takeException(),isNull);
   expect(find.text('10s'),findsOneWidget);
   expect(tester.widget<LinearProgressIndicator>(find.byType(LinearProgressIndicator)).color,Colors.amber);
   final hand = find.byKey(const ValueKey('draft/4/sam:1'));
   final cardTap = find.descendant(
     of: hand,
     matching: find.byWidgetPredicate(
       (w) => w is GestureDetector && w.onTap != null && w.child is FittedBox,
     ),
   );
   expect(cardTap.hitTestable(), findsOneWidget);
   await tester.tap(cardTap);
   expect(selected, 'sam:1');
   expect(find.text('5 / 6'), findsOneWidget);
   expect(find.text('CHOOSE YOUR CARD'), findsOneWidget);
   await tester.pumpWidget(const SizedBox.shrink());c.dispose();
  });
 }
}
