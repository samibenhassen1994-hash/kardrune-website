import 'package:flutter/material.dart';
import 'package:idle_kardrune/game/skill_catalog.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/features/pvp/live_pvp_arena.dart';
import 'package:idle_kardrune/services/live_pvp_socket.dart';

const cards = [
  PvpCard(id: 'sam:1', hero: 'sam', stage: 1, attack: 40, crit: 4),
  PvpCard(id: 'lira:1', hero: 'lira', stage: 1, attack: 46, crit: 5),
  PvpCard(id: 'dren:1', hero: 'dren', stage: 1, attack: 65, crit: 7),
];
void main() {
 testWidgets('draft deals exactly three cards and keeps selection usable at 320px',(tester)async{
  tester.view.physicalSize=const Size(320,568);
  tester.view.devicePixelRatio=1;
  addTearDown(tester.view.resetDevicePixelRatio);
  addTearDown(tester.view.resetPhysicalSize);
  final c=ArenaViewController();
  tester.binding.platformDispatcher.accessibilityFeaturesTestValue=const FakeAccessibilityFeatures(disableAnimations:true);
  addTearDown(tester.binding.platformDispatcher.clearAccessibilityFeaturesTestValue);
  final sounds=<String>[],picks=<String>[];
  await tester.pumpWidget(MaterialApp(home:MediaQuery(data:const MediaQueryData(size:Size(320,568),disableAnimations:false),child:LivePvpArena(controller:c,onPlay:picks.add,onReady:(){},onDraftSound:sounds.add))));
  for(final turn in [0,1]){
   c.startHand(HandEvent(draft:{'turn':turn,'teams':[[],[]],'activeSide':turn,'selfIndex':0},
     round:1,opponent:'Rival',score:[0,0],hand:turn==0?cards:[],deckSize:9,usedCount:0,durationMs:10000,
     deadline:DateTime.now().millisecondsSinceEpoch+10000,matchId:'draft'));
   await tester.pump();
   await tester.pump();
   await tester.pump(const Duration(milliseconds:200));
   if(turn==0){
    expect(sounds.length,2);
    final moving=tester.getCenter(find.text('SAM'));
    await tester.pump(const Duration(milliseconds:680));
    expect(tester.getCenter(find.text('SAM')).dx,lessThan(moving.dx));
    expect(sounds.where((s)=>s=='quick_swipe').length,3);
    await tester.tapAt(tester.getCenter(find.text('SAM'))-const Offset(0,30));
    expect(picks,['sam:1']);
   }else{expect(find.text('KR'),findsNWidgets(3));}
   expect(tester.takeException(),isNull);
  }
  await tester.pumpWidget(const SizedBox.shrink());c.dispose();
 });
 testWidgets('MVP continue exits independently of the 3D iframe', (tester) async {
  tester.view.physicalSize=const Size(320,568);
  tester.view.devicePixelRatio=1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final c=ArenaViewController()..sendCombat=(_){};
  var exits=0;
  c.prepareCombat({'phase':'combat','team':true});
  await tester.pumpWidget(MaterialApp(home:LivePvpArena(controller:c,onPlay:(_){},onReady:(){},onComplete:()=>exits++)));
  c.finish('you',[1,0],reward:100);
  await tester.pump();
  await tester.tap(find.byType(TextButton));
  await tester.pump();
  expect(exits,1);
  expect(tester.takeException(),isNull);
  await tester.pumpWidget(const SizedBox.shrink());
  c.dispose();
 });
 testWidgets('Olympus notice shows server blessing and both sides at 320px',(tester) async {
  tester.view.physicalSize=const Size(320,568);tester.view.devicePixelRatio=1;
  addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
  final c=ArenaViewController();
  final e=PvpEvent.decode({'type':'hand','round':2,'opponent':'Rival','score':[1,0],
   'hand':[],'deckSize':9,'usedCount':3,'durationMs':30000,'deadline':30000,'matchId':'olympus',
   'nextBlessing':{'skillId':'D4','type':'crit_pct','value':3}}) as HandEvent;
  c.startHand(e);
  await tester.pumpWidget(MaterialApp(home:SizedBox(width:296,child:OlympusBattleNotice(controller:c,playerName:'Sam'))));
  expect(find.textContaining('+3% CRIT'),findsOneWidget);
  c.divineNext[1]='D1';
  await tester.pumpWidget(MaterialApp(home:SizedBox(width:296,child:OlympusBattleNotice(controller:c,playerName:'Sam'))));
  expect(find.textContaining('+15% ATK'),findsOneWidget);expect(tester.takeException(),isNull);
  await tester.pumpWidget(MaterialApp(home:LivePvpArena(controller:c,onPlay:(_){},onReady:(){})));
  await tester.pump(const Duration(milliseconds:1100));expect(tester.takeException(),isNull);
  await tester.pumpWidget(const SizedBox.shrink());
  c.resetMatch();expect(c.divineNext,isEmpty);expect(c.divineActive,isEmpty);c.dispose();
 });

 for(final self in [0,1]) {
  test('Olympus replay displays all divine skills and blessings for seat $self',() async {
   final c=ArenaViewController(hitDuration:Duration.zero);
   for(var n=1;n<=6;n++) {
    await c.replay({'round':n,'selfIndex':self,'winner':0,'score':[1,0],
     'log':[{'kind':'skill','source':self,'target':self,'skillId':'D$n','status':'next_card_blessing'},
      {'kind':'heal','source':self,'target':self,'skillId':'D$n','heal':8,'hp':400}]});
    expect(c.lastSkillId,'D$n');expect(c.skillActor,0);expect(c.playerHp,400);
    expect(SkillCatalog.byId('D$n')!.rarity,'ultra');
    expect(c.battleLog.any((e)=>e['skillId']=='D$n'),true);
   }
   c.dispose();
  });
 }

 testWidgets('server hand shows all three cards despite stale local history', (tester) async {
  final c = ArenaViewController();
  c.used.addAll(['sam:1', 'lira:1']);
  c.startHand(const HandEvent(round: 2, opponent: 'Rival', score: [1, 0],
    hand: cards, deckSize: 9, usedCount: 3, durationMs: 30000,
    deadline: 30000, matchId: 'authoritative-hand'));
  await tester.pumpWidget(MaterialApp(home: LivePvpArena(
    controller: c, onPlay: (_) {}, onReady: () {})));
  await tester.pump(const Duration(milliseconds: 1100));
  expect(find.byKey(const Key('hand-card')), findsNWidgets(3));
  expect(c.select('sam:1'), isTrue);
  await tester.pumpWidget(const SizedBox.shrink());
  c.dispose();
 });
 test('locking one card moves the entire drawn hand to the graveyard', () {
  final c = ArenaViewController();
  c.startHand(const HandEvent(round: 1, opponent: 'Rival', score: [0, 0],
    hand: cards, deckSize: 9, usedCount: 0, durationMs: 30000,
    deadline: 30000, matchId: 'graveyard'));
  expect(c.select('sam:1'), isTrue);
  expect(c.used, ['sam:1', 'lira:1', 'dren:1']);
  expect(c.select('lira:1'), isFalse);
  c.dispose();
 });
 test('summary is server-log based and replay-safe; reward requires confirmation',(){
  final c=ArenaViewController();
  final payload=<String,dynamic>{'round':1,'selfIndex':1,'log':[
   {'kind':'hit','actor':1,'damage':40,'critical':true},
   {'kind':'hit','actor':0,'damage':12},
   {'kind':'counter','actor':0,'damage':5},
   {'kind':'extra_hit','actor':1,'damage':10},
   {'kind':'skill','source':1},
   {'kind':'heal','source':0,'heal':8},
  ]};
  c.recordStatistics(payload);c.recordStatistics(payload);
  expect(c.statistics,[50,17,1,0,1,0,0,8]);
  c.finish('you',[2,0],reward:100);expect(c.rewardStatus,'pending');
  c.setRewardStatus('credited');expect(c.rewardStatus,'credited');
  c.resetMatch();expect(c.statistics,List.filled(8,0));expect(c.rewardStatus,'none');c.dispose();
 });

  testWidgets('five battle events fit 320px with damage and skill colors', (tester) async {
    final controller = ArenaViewController();
    controller.battleLog.addAll([
      {'actor': 0, 'kind': 'hit', 'amount': 20},
      {'actor': 1, 'kind': 'hit', 'amount': 30},
      {'actor': 0, 'kind': 'skill', 'skillId': 'C1'},
      {'actor': 0, 'kind': 'hit', 'amount': 40},
      {'actor': 1, 'kind': 'hit', 'amount': 50},
    ]);
    await tester.pumpWidget(MaterialApp(home: Center(child: SizedBox(width: 296,
      child: BattleEventLog(controller: controller, playerName: 'Sam')))));
    final labels = tester.widgetList<Text>(find.descendant(of: find.byType(BattleEventLog), matching: find.byType(Text))).toList();
    expect(labels.length, 5);
    expect(labels[0].style!.color, const Color(0xff79ffae));
    expect(labels[1].style!.color, const Color(0xffff7777));
    expect(labels[2].style!.color, SkillCatalog.byId('C1')!.color);
    expect(tester.takeException(), isNull);
    controller.dispose();
  });

  testWidgets('authoritative dice intro shows both rolls before card choice', (
    tester,
  ) async {
    final c = ArenaViewController();
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(controller: c, onPlay: (_) {}, onReady: () {}),
      ),
    );
    c.showDice(
      const DiceEvent(
        rolls: [7, 18],
        attempts: [
          [7, 18],
        ],
        starter: 1,
        matchId: 'dice',
      ),
    );
    await tester.pump();
    expect(find.byKey(const Key('pvp-dice-intro')), findsOneWidget);
    expect(find.byKey(const Key('pvp-player-die')), findsOneWidget);
    expect(find.byKey(const Key('pvp-rival-die')), findsOneWidget);
    expect(find.text('ROLLING D20…'), findsOneWidget);
    expect(find.text('RIVAL STARTS'), findsNothing);

    // The server can send the hand immediately after the dice event.
    // The intro must remain visible, and card selection must be blocked.
    c.startHand(
      const HandEvent(
        round: 1,
        opponent: 'Rival',
        score: [0, 0],
        hand: cards,
        deckSize: 9,
        usedCount: 0,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'dice',
      ),
    );
    await tester.pump();
    expect(find.byKey(const Key('pvp-dice-intro')), findsOneWidget);
    expect(c.select('sam:1'), isFalse);

    // The renderer swaps lightweight frame files, never a giant atlas.
    expect(
      find.descendant(
        of: find.byKey(const Key('pvp-player-die')),
        matching: find.byType(Image),
      ),
      findsOneWidget,
    );

    await tester.pump(const Duration(milliseconds: 1300));
    expect(find.byKey(const Key('pvp-dice-intro')), findsOneWidget);
    expect(find.text('ROLLING D20…'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 1100));
    expect(find.text('RIVAL STARTS'), findsOneWidget);
    expect(find.text('18'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 2400));
    expect(find.byKey(const Key('pvp-dice-intro')), findsNothing);
    expect(c.select('sam:1'), isTrue);

    await tester.pumpWidget(const SizedBox.shrink());
    c.dispose();
  });
  testWidgets('live hand fits a large iPhone viewport', (tester) async {
    tester.view.physicalSize = const Size(430, 932);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final c = ArenaViewController();
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(controller: c, onPlay: (_) {}, onReady: () {}),
      ),
    );
    c.startHand(
      const HandEvent(
        round: 1,
        opponent: 'Rival',
        score: [0, 0],
        hand: cards,
        deckSize: 9,
        usedCount: 0,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'large',
      ),
    );
    await tester.pump(const Duration(milliseconds: 1100));
    expect(find.byKey(const Key('hand-card')), findsNWidgets(3));
    expect(tester.takeException(), isNull);
  });
  testWidgets('header shows both names, profile images and round wins', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final c = ArenaViewController();
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(controller: c, onPlay: (_) {}, onReady: () {}),
      ),
    );
    c.startHand(
      const HandEvent(
        round: 2,
        opponent: 'Rival',
        score: [1, 0],
        playerName: 'Sam',
        playerAvatar: 'guard',
        opponentAvatar: 'king',
        hand: cards,
        deckSize: 9,
        usedCount: 1,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'score',
      ),
    );
    await tester.pump();
    expect(find.text('Sam'), findsOneWidget);
    expect(find.text('Rival'), findsOneWidget);
    expect(find.byKey(const Key('player-avatar')), findsOneWidget);
    expect(find.byKey(const Key('opponent-avatar')), findsOneWidget);
    expect(
      tester.getSize(find.byKey(const Key('player-avatar'))).width,
      greaterThanOrEqualTo(44),
    );
    expect(
      tester.getSize(find.byKey(const Key('opponent-avatar'))).width,
      greaterThanOrEqualTo(44),
    );
    expect(find.textContaining('LIVE RUNE CLASH'), findsNothing);
    final roundCenter = tester.getCenter(
      find.byKey(const Key('round-counter')),
    );
    expect((roundCenter.dx - 160).abs(), lessThan(8));
    expect(find.text('1'), findsOneWidget);
    expect(find.byKey(const Key('round-score')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('surrender button stays clear of the avatar on a small iPhone', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final c = ArenaViewController();
    var surrendered = false;
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(
          controller: c,
          onPlay: (_) {},
          onReady: () {},
          onSurrender: () => surrendered = true,
        ),
      ),
    );
    c.startHand(
      const HandEvent(
        round: 1,
        opponent: 'Rival',
        score: [0, 0],
        hand: cards,
        deckSize: 9,
        usedCount: 0,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'surrender',
      ),
    );
    await tester.pump();
    final button = tester.getRect(
      find.byKey(const Key('surrender-live-arena')),
    );
    final avatar = tester.getRect(find.byKey(const Key('player-avatar')));
    expect(button.overlaps(avatar), isFalse);
    expect(tester.takeException(), isNull);
    await tester.tap(find.byKey(const Key('surrender-live-arena')));
    expect(surrendered, isTrue);
  });
  testWidgets('live hand and Flame stage fit a small iPhone viewport', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final c = ArenaViewController(
      hitDuration: const Duration(milliseconds: 940),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(controller: c, onPlay: (_) {}, onReady: () {}),
      ),
    );
    c.startHand(
      const HandEvent(
        round: 1,
        opponent: 'Rival',
        score: [0, 0],
        hand: cards,
        deckSize: 9,
        usedCount: 0,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'small',
      ),
    );
    await tester.pump(const Duration(milliseconds: 1100));
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('deck-pile-bottom')), findsOneWidget);
    expect(find.byKey(const Key('discard-count-pile')), findsOneWidget);
    final replay = c.replay({
      'winner': 0,
      'round': 1,
      'score': [1, 0],
      'cards': [
        {'id': 'sam:1', 'hero': 'sam', 'stage': 1, 'attack': 40, 'crit': 4},
        {'id': 'dren:1', 'hero': 'dren', 'stage': 1, 'attack': 65, 'crit': 7},
      ],
      'log': [
        {'actor': 0, 'damage': 40, 'critical': false, 'hp': 200},
      ],
    });
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.byType(LiveFlameBattleStage), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pump(const Duration(seconds: 1));
    await tester.pump(const Duration(seconds: 3));
    await replay;
  });
  testWidgets('two round wins display final result until COMPLETE', (
    tester,
  ) async {
    final c = ArenaViewController(hitDuration: Duration.zero);
    var completed = false;
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(
          controller: c,
          onPlay: (_) {},
          onReady: () {},
          onComplete: () => completed = true,
        ),
      ),
    );
    c.startHand(
      const HandEvent(
        round: 2,
        opponent: 'Rival',
        score: [1, 0],
        hand: cards,
        deckSize: 3,
        usedCount: 1,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'best-of-three',
      ),
    );
    c.finish('you', [2, 0], reward: 100);
    await tester.pump();
    expect(find.byKey(const Key('pvp-final-result')), findsOneWidget);
    expect(find.text('FINAL SCORE  2 - 0'), findsOneWidget);
    expect(find.text('2 / 3 ROUNDS PLAYED'), findsOneWidget);
    expect(find.text('+100 Shards'),findsNothing);
    c.setRewardStatus('credited');await tester.pump();
    expect(find.text('+100 Shards'),findsOneWidget);
    await tester.ensureVisible(find.byKey(const Key('pvp-complete')));
    await tester.tap(find.byKey(const Key('pvp-complete')));
    expect(completed, isTrue);
  });
  testWidgets('three cards physically deal from deck and timer is visible', (
    tester,
  ) async {
    final c = ArenaViewController();
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(controller: c, onPlay: (_) {}, onReady: () {}),
      ),
    );
    c.startHand(
      const HandEvent(
        round: 1,
        opponent: 'Rival',
        score: [0, 0],
        hand: cards,
        deckSize: 9,
        usedCount: 0,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'm',
      ),
    );
    await tester.pump();
    expect(find.text('30s'), findsOneWidget);
    expect(find.byKey(const Key('player-play-zone')), findsOneWidget);
    expect(find.byKey(const Key('opponent-play-zone')), findsOneWidget);
    expect(find.byKey(const Key('deck-pile')), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 1200));
    expect(find.byKey(const Key('hand-card')), findsNWidgets(3));
    expect(find.text('40'), findsOneWidget);
    expect(find.text('4%'), findsOneWidget);
    expect(find.text('240'), findsNWidgets(3));
    expect(find.byKey(const Key('battle-card-frame-sam:1')), findsOneWidget);
  });
  testWidgets('tap enlarges card and PLAY CARD selects once', (tester) async {
    final c = ArenaViewController();
    final played = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(controller: c, onPlay: played.add, onReady: () {}),
      ),
    );
    c.startHand(
      const HandEvent(
        round: 1,
        opponent: 'R',
        score: [0, 0],
        hand: cards,
        deckSize: 3,
        usedCount: 0,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'm',
      ),
    );
    await tester.pump(const Duration(milliseconds: 1200));
    await tester.tap(find.byKey(const ValueKey('hand-sam:1')));
    await tester.pump();
    expect(
      find.text('STAGE 1  ·  ATK 40  ·  CRIT 4%  ·  HP 240'),
      findsOneWidget,
    );
    expect(played, isEmpty);
    await tester.tap(find.text('PLAY CARD'));
    await tester.pump();
    expect(played, ['sam:1']);
    c.lock('sam:1', automatic: true);
    await tester.pump();
    expect(find.text('TIME EXPIRED — RANDOM CARD SELECTED'), findsOneWidget);
  });
  testWidgets('critical replay shows damage then popup and ready', (
    tester,
  ) async {
    final c = ArenaViewController(
      hitDuration: const Duration(milliseconds: 100),
    );
    var ready = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(
          controller: c,
          onPlay: (_) {},
          onReady: () => ready++,
        ),
      ),
    );
    c.startHand(
      const HandEvent(
        round: 1,
        opponent: 'R',
        score: [0, 0],
        hand: cards,
        deckSize: 3,
        usedCount: 0,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'm',
      ),
    );
    c.replay({
      'winner': 0,
      'cards': [
        {'id': 'sam:1', 'hero': 'sam', 'stage': 1, 'attack': 40, 'crit': 4},
        {'id': 'dren:1', 'hero': 'dren', 'stage': 1, 'attack': 65, 'crit': 7},
      ],
      'log': [
        {'actor': 0, 'damage': 80, 'critical': true, 'hp': 160},
      ],
      'score': [1, 0],
    });
    await tester.pump(const Duration(milliseconds: 570));
    await tester.pump(const Duration(milliseconds: 130));
    expect(c.effect, contains('CRITICAL!'));
    expect(find.textContaining('deals 80 damage'), findsOneWidget);
    expect(c.battleLog.last['amount'], 80);
    expect(find.textContaining('REPLAY'), findsNothing);
    await tester.pump(const Duration(seconds: 2));
    expect(find.textContaining('ROUND WON'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    expect(ready, 1);
  });
  testWidgets('new match clears every previous visual state', (tester) async {
    final c = ArenaViewController();
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(controller: c, onPlay: (_) {}, onReady: () {}),
      ),
    );
    c.lock('sam:1', automatic: true);
    c.finish('you', [3, 1]);
    c.resetMatch();
    await tester.pump();
    expect(find.text('TIME EXPIRED — RANDOM CARD SELECTED'), findsNothing);
    expect(find.textContaining('VICTORY'), findsNothing);
    expect(c.used, isEmpty);
    expect(c.score, [0, 0]);
  });

  testWidgets('drag selects a card and replay uses authoritative hp', (
    tester,
  ) async {
    final c = ArenaViewController(
      hitDuration: const Duration(milliseconds: 50),
    );
    final played = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        home: LivePvpArena(controller: c, onPlay: played.add, onReady: () {}),
      ),
    );
    c.startHand(
      const HandEvent(
        round: 1,
        opponent: 'R',
        score: [0, 0],
        hand: cards,
        deckSize: 3,
        usedCount: 0,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'm',
      ),
    );
    await tester.pump(const Duration(milliseconds: 1200));
    final from = tester.getCenter(find.byKey(const ValueKey('hand-lira:1')));
    final to = tester.getCenter(find.byKey(const Key('player-play-zone')));
    await tester.dragFrom(from, to - from);
    await tester.pump();
    expect(played, ['lira:1']);
    final replay = c.replay({
      'winner': 1,
      'cards': [
        {'id': 'lira:1', 'hero': 'lira', 'stage': 1, 'attack': 46, 'crit': 5},
        {'id': 'dren:1', 'hero': 'dren', 'stage': 1, 'attack': 65, 'crit': 7},
      ],
      'log': [
        {'actor': 1, 'damage': 65, 'critical': false, 'hp': 175},
      ],
      'score': [0, 1],
    });
    await tester.pump(const Duration(milliseconds: 570));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('175 HP'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    await tester.pump(const Duration(seconds: 2));
    await replay;
  });

  test(
    'late replay is cancelled by a second match and disconnect is final',
    () async {
      final c = ArenaViewController(
        hitDuration: const Duration(milliseconds: 20),
      );
      c.startHand(
        const HandEvent(
          round: 1,
          opponent: 'R',
          score: [0, 0],
          hand: cards,
          deckSize: 3,
          usedCount: 0,
          durationMs: 30000,
          deadline: 30000,
          matchId: 'one',
        ),
      );
      final late = c.replay({
        'winner': 0,
        'log': [
          {'actor': 0, 'damage': 80, 'critical': true, 'hp': 160},
        ],
        'score': [1, 0],
      });
      c.resetMatch();
      c.startHand(
        const HandEvent(
          round: 1,
          opponent: 'N',
          score: [0, 0],
          hand: cards,
          deckSize: 3,
          usedCount: 0,
          durationMs: 30000,
          deadline: 30000,
          matchId: 'two',
        ),
      );
      await late;
      expect(c.popup, isNull);
      c.disconnect();
      expect(c.popup, 'CONNECTION LOST');
      c.dispose();
    },
  );

  test('duplicate round results only advance ready once', () async {
    final c = ArenaViewController(hitDuration: const Duration(milliseconds: 1));
    var ready = 0;
    c.onReady = () => ready++;
    c.startHand(
      const HandEvent(
        round: 1,
        opponent: 'R',
        score: [0, 0],
        hand: cards,
        deckSize: 3,
        usedCount: 0,
        durationMs: 30000,
        deadline: 30000,
        matchId: 'same',
      ),
    );
    final result = {
      'winner': 0,
      'log': <Object>[],
      'score': [1, 0],
    };
    await Future.wait([c.replay(result), c.replay(result)]);
    expect(ready, 1);
    c.dispose();
  });

  testWidgets(
    'each replay resets HP from card stage and renders original art',
    (tester) async {
      final c = ArenaViewController(hitDuration: Duration.zero);
      await tester.pumpWidget(
        MaterialApp(
          home: LivePvpArena(controller: c, onPlay: (_) {}, onReady: () {}),
        ),
      );
      c.startHand(
        const HandEvent(
          round: 1,
          opponent: 'R',
          score: [0, 0],
          hand: cards,
          deckSize: 3,
          usedCount: 0,
          durationMs: 30000,
          deadline: 30000,
          matchId: 'm',
        ),
      );
      var replay = c.replay({
        'winner': 2,
        'cards': [
          {'id': 'sam:2', 'hero': 'sam', 'stage': 2, 'attack': 40, 'crit': 4},
          {'id': 'dren:3', 'hero': 'dren', 'stage': 3, 'attack': 65, 'crit': 7},
        ],
        'log': <Object>[],
        'score': [0, 0],
      });
      await tester.pump();
      expect(c.playerHp, 340);
      expect(c.opponentHp, 430);
      expect(find.byKey(const ValueKey('card-art-dren:3')), findsOneWidget);
      await tester.pump(const Duration(seconds: 2));
      await replay;

      c.startHand(
        const HandEvent(
          round: 2,
          opponent: 'R',
          score: [0, 0],
          hand: cards,
          deckSize: 3,
          usedCount: 0,
          durationMs: 30000,
          deadline: 30000,
          matchId: 'm',
        ),
      );
      replay = c.replay({
        'winner': 2,
        'cards': [
          {'id': 'sam:1', 'hero': 'sam', 'stage': 1, 'attack': 40, 'crit': 4},
          {'id': 'dren:2', 'hero': 'dren', 'stage': 2, 'attack': 65, 'crit': 7},
        ],
        'log': <Object>[],
        'score': [0, 0],
      });
      await tester.pump();
      expect(c.playerHp, 240);
      expect(c.opponentHp, 340);
      await tester.pump(const Duration(seconds: 2));
      await replay;
    },
  );
}
