// ignore_for_file: prefer_interpolation_to_compose_strings
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flame/game.dart';

import '../../game/catalog.dart';
import '../../game/combat_rules.dart';
import '../../game/skill_catalog.dart';
import '../../localization/kr_localizations.dart';
import '../../localization/skill_localizations.dart';
import '../../services/live_pvp_socket.dart';
import '../cards/card_stat_badges.dart';
import '../cards/skill_preview.dart';
import 'flame_battle_audio.dart';
import 'dice_frame_assets.dart';
import 'live_flame_battle.dart';
import '../combat3d/live_frame_stub.dart' if (dart.library.js_interop) '../combat3d/live_frame_web.dart';

class ArenaViewController extends ChangeNotifier {
  ArenaViewController({this.hitDuration = const Duration(milliseconds: 650)});
  final Duration hitDuration;
  Map<String,dynamic>? prepare3d;
  final combatStates=StreamController<Map<String,dynamic>>.broadcast(sync:true);
  void Function(Map<String,dynamic>)? sendCombat;
  void prepareCombat(Map<String,dynamic> value){prepare3d=value;_clock?.cancel();notifyListeners();}
  HandEvent? hand;
  List<int> score = [0, 0];
  final Set<String> used = {};
  String? lockedCard, popup, effect;
  PvpCard? playerCard, opponentCard;
  int playerHp = 240, opponentHp = 240, attackActor = -1;
  bool automatic = false;
  int seconds = 30, generation = 0;
  bool _replaying = false;
  int _replaySequence = 0;
  bool _readySent = false;
  Map<String, dynamic>? _replayPayload;
  bool get replaying => _replaying;
  bool battleStarted = false;
  int hitSerial = 0;
  int lastDamage = 0;
  bool lastCritical = false;
  String actionText = '';
  final List<Map<String, dynamic>> battleLog = [];
  void _recordLog(Map<String, dynamic> event) {
    battleLog.add(event);
    if (battleLog.length > 5) battleLog.removeAt(0);
  }
  bool attackWindup = false;
  bool matchFinished = false;
  int skillSerial = 0, skillActor = -1, skillTarget = -1;
  String? lastSkillId;
  final Map<int,String> divineNext = {};
  final Map<int,String> divineActive = {};
  final Map<int, String> runtimeSkillState = {};
  String? runtimeFor(PvpCard card) {
    if (identical(card, playerCard)) return runtimeSkillState[0];
    if (identical(card, opponentCard)) return runtimeSkillState[1];
    return null;
  }

  String matchWinner = 'draw';
  int roundsPlayed = 0;
  int? rankDelta;
  String rewardStatus='none';
  void setRewardStatus(String status){rewardStatus=status;notifyListeners();}
  final Map<int,List<int>> _roundStatistics={};
  List<int> get statistics {
    final sum=List<int>.filled(8,0);
    for(final row in _roundStatistics.values){for(var i=0;i<8;i++){sum[i]+=row[i];}}
    return sum;
  }
  void recordStatistics(Map<String,dynamic> payload){
    final stats=List<int>.filled(8,0),self=payload['selfIndex'] as int? ?? 0;
    for(final raw in (payload['log'] as List? ?? [])){
      final log=Map<String,dynamic>.from(raw as Map);
      final side=(log['source']??log['actor']??0)==self?0:1;
      final kind=log['kind']??'hit';
      if(const ['hit','dot','counter','extra_hit'].contains(kind))stats[side]+=(log['damage'] as num? ?? 0).toInt();
      if(const ['hit','counter','extra_hit'].contains(kind)&&log['critical']==true)stats[2+side]++;
      if(kind=='skill')stats[4+side]++;
      if(kind=='heal')stats[6+side]+=(log['heal'] as num? ?? 0).toInt();
    }
    _roundStatistics[payload['round'] as int? ?? hand?.round ?? 1]=stats;
  }
  DiceEvent? dice;
  bool diceVisible = false, diceSettled = false, diceResultVisible = false;
  VoidCallback? onReady;
  Timer? _clock;
  Timer? _diceSettle, _diceReveal, _diceHide;

  void showDice(DiceEvent value) {
    dice = value;
    diceVisible = true;
    diceSettled = false;
    diceResultVisible = false;
    _diceSettle?.cancel();
    _diceReveal?.cancel();
    _diceHide?.cancel();
    // Give both sprite animations time to play before showing the rolls.
    _diceSettle = Timer(const Duration(milliseconds: 1200), () {
      diceSettled = true;
      notifyListeners();
    });
    _diceReveal = Timer(const Duration(milliseconds: 2200), () {
      diceResultVisible = true;
      notifyListeners();
    });
    _diceHide = Timer(const Duration(milliseconds: 4600), () {
      diceVisible = false;
      notifyListeners();
    });
    notifyListeners();
  }

  void startHand(HandEvent value) {
    prepare3d=null;
    hand = value;
    score = [...value.score];
    lockedCard = popup = effect = null;
    playerCard = opponentCard = null;
    battleStarted = false;
    matchFinished = false;
    attackActor = -1;
    automatic = false;
    battleStarted = false;
    hitSerial = 0;
    skillSerial = 0;
    lastSkillId = null;
    runtimeSkillState.clear();
    divineNext.clear(); divineActive.clear();
    lastDamage = 0;
    lastCritical = false;
    actionText = '';
    battleLog.clear();
    attackWindup = false;
    _replaying = false;
    _replaySequence++;
    _readySent = false;
    _replayPayload = null;
    seconds = (value.durationMs / 1000).ceil();
    generation++;
    _clock?.cancel();
    _clock = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (seconds == 0) return timer.cancel();
      seconds = value.deadline > 1000000000000
          ? ((value.deadline - DateTime.now().millisecondsSinceEpoch) / 1000)
                .ceil()
                .clamp(0, 30)
          : (seconds - 1).clamp(0, 30);
      notifyListeners();
    });
    notifyListeners();
  }

  bool select(String id) {
    if (hand == null ||
        diceVisible ||
        lockedCard != null ||
        _replaying ||
        !hand!.hand.any((c) => c.id == id)) {
      return false;
    }
    lock(id, automatic: false);
    return true;
  }

  void lock(String id, {required bool automatic}) {
    if (lockedCard != null && lockedCard != id) return;
    lockedCard = id;
    this.automatic = automatic;
    used.addAll(hand?.hand.map((c) => c.id) ?? [id]);
    // Keep the server deadline visible while the opponent is choosing.
    notifyListeners();
  }

  Future<void> replay(Map<String, dynamic> json) async {
    if (_replaying) return;
    _replaying = true;
    _replayPayload = json;
    recordStatistics(json);
    final serial = ++_replaySequence;
    _clock?.cancel();
    battleStarted = true;
    popup = 'BATTLE START';
    actionText = 'Prepare for combat';
    battleLog.clear();
    effect = null;
    notifyListeners();
    final token = generation;
    final selfIndex = json['selfIndex'] as int? ?? 0;
    int localIndex(int canonical) => canonical == selfIndex ? 0 : 1;
    if (json['cards'] is List && (json['cards'] as List).length >= 2) {
      final cards = json['cards'] as List;
      playerCard = PvpCard.fromJson(Map<String, dynamic>.from(cards[0] as Map));
      opponentCard = PvpCard.fromJson(
        Map<String, dynamic>.from(cards[1] as Map),
      );
      final startHp = json['startHp'] as List?;
      playerHp =
          startHp != null && startHp.length > 1 && startHp[selfIndex] is int
          ? startHp[selfIndex] as int
          : CombatRules.hpForStage(playerCard!.stage);
      opponentHp =
          startHp != null && startHp.length > 1 && startHp[1 - selfIndex] is int
          ? startHp[1 - selfIndex] as int
          : CombatRules.hpForStage(opponentCard!.stage);
      attackActor = -1;
      effect = null;
      notifyListeners();
    }
    if (hitDuration > Duration.zero) {
      await Future<void>.delayed(const Duration(milliseconds: 550));
    }
    if (token != generation || serial != _replaySequence) return;
    popup = null;
    notifyListeners();
    for (final raw in (json['log'] as List? ?? const [])) {
      if (token != generation || serial != _replaySequence) return;
      final log = Map<String, dynamic>.from(raw as Map);
      final kind = log['kind'] as String? ?? 'hit';
      final target = localIndex(
        log['target'] as int? ?? 1 - (log['actor'] as int? ?? 0),
      );
      if (kind == 'status_apply') {
        runtimeSkillState[target] =
            '${log['status'] ?? 'Attiva'} · ${log['turns'] ?? 0} azioni';
        notifyListeners();
        continue;
      }
      if (kind == 'status_expire') {
        runtimeSkillState.remove(target);
        notifyListeners();
        continue;
      }
      if (kind == 'attack_start' ||
          kind == 'round_end' ||
          kind == 'knock_out' ||
          kind == 'shield') {
        continue;
      }
      if (kind == 'skill') {
        skillActor = localIndex(
          log['source'] as int? ?? log['actor'] as int? ?? 0,
        );
        skillTarget = localIndex(
          log['target'] as int? ?? log['actor'] as int? ?? 0,
        );
        lastSkillId = log['skillId'] as String?;
        if (log['status']=='next_card_blessing' && lastSkillId!=null) {
          divineActive[skillActor]=lastSkillId!;
        } else if (lastSkillId?.startsWith('D')==true &&
            lastSkillId==(skillActor==0?playerCard:opponentCard)?.skillId) {
          divineNext[skillActor]=lastSkillId!;
        }
        runtimeSkillState[skillActor] = log['charges'] == 0
            ? 'CONSUMATA'
            : (log['status'] as String? ?? 'ATTIVA').toUpperCase();
        skillSerial++;
        final skill = SkillCatalog.byId(lastSkillId);
        actionText = skill == null
            ? 'SKILL ACTIVATED'
            : skill.name.toUpperCase();
        effect = actionText;
        _recordLog({'actor': skillActor, 'skillId': lastSkillId, 'kind': 'skill'});
        notifyListeners();
        if (hitDuration > Duration.zero) {
          await Future<void>.delayed(const Duration(milliseconds: 310));
        }
        continue;
      }
      if (kind == 'dot' ||
          kind == 'heal' ||
          kind == 'dodge' ||
          kind == 'skip') {
        final effectSkillId = log['skillId'] as String?;
        if (effectSkillId != null) {
          skillActor = localIndex(log['source'] as int? ?? 0);
          skillTarget = target;
          lastSkillId = effectSkillId;
          skillSerial++;
        }
        if (log['hp'] is int) {
          if (target == 0) playerHp = log['hp'] as int;
          if (target == 1) opponentHp = log['hp'] as int;
        }
        actionText =
            SkillCatalog.byId(log['skillId'] as String?)?.name.toUpperCase() ??
            kind.toUpperCase();
        _recordLog({'actor': localIndex(log['source'] as int? ?? log['actor'] as int? ?? 0),
          'skillId': effectSkillId, 'kind': kind, 'amount': log['heal'] ?? log['damage'] ?? 0});
        effect = kind == 'heal'
            ? '+${log['heal'] ?? 0} HP'
            : kind == 'dodge'
            ? 'SCHIVATA'
            : kind == 'skip'
            ? 'CONGELATO'
            : '-${log['damage'] ?? 0} HP';
        notifyListeners();
        if (hitDuration > Duration.zero) {
          await Future<void>.delayed(const Duration(milliseconds: 390));
        }
        continue;
      }
      attackActor = localIndex(log['actor'] as int? ?? 0);
      actionText = attackActor == 0
          ? 'YOU ATTACK → RIVAL'
          : 'RIVAL ATTACK → YOU';
      attackWindup = true;
      hitSerial++;
      notifyListeners();
      await Future<void>.delayed(hitDuration);
      if (token != generation || serial != _replaySequence) return;
      attackWindup = false;
      if (target == 0) playerHp = log['hp'] as int;
      if (target == 1) opponentHp = log['hp'] as int;
      effect = log['critical'] == true
          ? 'CRITICAL!  -${log['damage']} HP'
          : '-${log['damage']} HP';
      lastDamage = log['damage'] as int;
      lastCritical = log['critical'] == true;
      _recordLog({'actor': attackActor, 'kind': 'hit', 'amount': lastDamage, 'critical': lastCritical});
      notifyListeners();
      if (hitDuration > Duration.zero) {
        await Future<void>.delayed(const Duration(milliseconds: 390));
      }
    }
    if (token != generation || serial != _replaySequence) return;
    actionText = 'ROUND COMPLETE';
    popup = json['winner'] == 0
        ? 'ROUND WON'
        : json['winner'] == 1
        ? 'ROUND LOST'
        : 'ROUND DRAW';
    if (json['score'] is List) score = List<int>.from(json['score'] as List);
    roundsPlayed = (json['round'] as int?) ?? hand?.round ?? roundsPlayed;
    _replaying = false;
    notifyListeners();
    await Future<void>.delayed(const Duration(seconds: 2));
    if (token == generation && serial == _replaySequence) _sendReady();
  }

  void _sendReady() {
    if (_readySent) return;
    _readySent = true;
    onReady?.call();
  }

  void skipReplay() {
    final payload = _replayPayload;
    if (!_replaying || payload == null) return;
    final serial = ++_replaySequence;
    final selfIndex = payload['selfIndex'] as int? ?? 0;
    final finalHp = payload['finalHp'] as List?;
    if (finalHp != null && finalHp.length > 1) {
      playerHp = finalHp[selfIndex] as int;
      opponentHp = finalHp[1 - selfIndex] as int;
    }
    if (payload['score'] is List) {
      score = List<int>.from(payload['score'] as List);
    }
    roundsPlayed = payload['round'] as int? ?? roundsPlayed;
    attackWindup = false;
    _replaying = false;
    actionText = 'ROUND COMPLETE';
    popup = payload['winner'] == 0
        ? 'ROUND WON'
        : payload['winner'] == 1
        ? 'ROUND LOST'
        : 'ROUND DRAW';
    notifyListeners();
    Future<void>.delayed(const Duration(seconds: 2), () {
      if (serial == _replaySequence) _sendReady();
    });
  }

  void finish(String winner, List<int> value, {int reward = 0}) {
    if(prepare3d?['team']!=true||prepare3d?['phase']!='combat')prepare3d=null;
    matchFinished = true;
    rewardStatus=reward==100 ? 'pending' : 'none';
    matchWinner = winner;
    score = [...value];
    roundsPlayed = hand?.round ?? roundsPlayed;
    _clock?.cancel();
    attackWindup = false;
    // The Worker result advertises eligibility, not a confirmed D1 credit.
    actionText = 'MATCH ENDED';
    popup = winner == 'you'
        ? 'VICTORY'
        : winner == 'opponent'
        ? 'DEFEAT'
        : 'DRAW';
    notifyListeners();
  }

  void resetMatch() {
    generation++;
    _clock?.cancel();
    prepare3d=null;
    hand = null;
    score = [0, 0];
    used.clear();
    divineNext.clear(); divineActive.clear();
    lockedCard = popup = effect = null;
    playerCard = opponentCard = null;
    playerHp = opponentHp = 240;
    attackActor = -1;
    automatic = false;
    battleStarted = false;
    matchFinished = false;
    matchWinner = 'draw';
    roundsPlayed = 0;
    _roundStatistics.clear();
    rewardStatus='none';
    _diceSettle?.cancel();
    _diceReveal?.cancel();
    _diceHide?.cancel();
    dice = null;
    diceVisible = diceSettled = diceResultVisible = false;
    attackWindup = false;
    actionText = '';
    battleLog.clear();
    _replaying = false;
    lastDamage = 0;
    lastCritical = false;
    seconds = 30;
    notifyListeners();
  }

  void detachView() {
    _clock?.cancel();
    _clock = null;
  }

  void disconnect() {
    _clock?.cancel();
    popup = 'CONNECTION LOST';
    notifyListeners();
  }

  @override
  void dispose() {
    combatStates.close();
    _clock?.cancel();
    _diceSettle?.cancel();
    _diceReveal?.cancel();
    _diceHide?.cancel();
    super.dispose();
  }
}

class LivePvpArena extends StatefulWidget {
  const LivePvpArena({
    super.key,
    required this.controller,
    required this.onPlay,
    required this.onReady,
    this.audio,
    this.onDraftSound,
    this.playerName = 'Runebearer',
    this.playerAvatar = 'player',
    this.onSurrender,
    this.onComplete,
  });
  final ArenaViewController controller;
  final ValueChanged<String> onPlay;
  final VoidCallback onReady;
  final FlameBattleAudio? audio;
  final ValueChanged<String>? onDraftSound;
  final String playerName, playerAvatar;
  final VoidCallback? onSurrender;
  final VoidCallback? onComplete;
  @override
  State<LivePvpArena> createState() => _LivePvpArenaState();
}

class _LivePvpArenaState extends State<LivePvpArena> {
  late final FlameBattleAudio _audio = widget.audio ?? createFlameBattleAudio();
  int dealt = 0, seenGeneration = -1;
  final _deals = <Timer>[];
  @override
  void initState() {
    super.initState();
    widget.controller.onReady = widget.onReady;
    widget.controller.addListener(_changed);
  }

  void _changed() {
    if (!mounted) return;
    if (seenGeneration != widget.controller.generation &&
        widget.controller.hand != null) {
      seenGeneration = widget.controller.generation;
      dealt = 0;
      for (final timer in _deals) {
        timer.cancel();
      }
      _deals.clear();
      final reduced = MediaQuery.disableAnimationsOf(context);
      for (var i = 0; i < widget.controller.hand!.hand.length; i++) {
        _deals.add(
          Timer(
            reduced ? Duration.zero : Duration(milliseconds: 250 * (i + 1)),
            () {
              if (mounted && seenGeneration == widget.controller.generation) {
                setState(() => dealt = i + 1);
              }
            },
          ),
        );
      }
    }
    setState(() {});
  }

  @override
  void dispose() {
    for (final timer in _deals) {
      timer.cancel();
    }
    widget.controller.removeListener(_changed);
    widget.controller.detachView();
    if (widget.audio == null) _audio.dispose();
    super.dispose();
  }

  void _play(String id) {
    _audio.unlock();
    if (widget.controller.select(id)) widget.onPlay(id);
  }

  void _inspect(PvpCard card) {
    _audio.unlock();
    final hero = KardRuneCatalog.heroes.firstWhere(
      (item) => item.id == card.hero,
    );
    final skill = SkillCatalog.byId(card.skillId)?.localized(context);
    showDialog<void>(
      context: context,
      builder: (dialogContext) => Dialog(
        backgroundColor: const Color(0xff111e35),
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: Color(0xffd5ae61)),
          borderRadius: BorderRadius.circular(12),
        ),
        child: SizedBox(
          width: 390,
          height: MediaQuery.sizeOf(dialogContext).height * .82,
          child: SingleChildScrollView(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    hero.name.toUpperCase(),
                    style: const TextStyle(
                      color: Color(0xffffd993),
                      fontSize: 18,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  Text(
                    hero.element.toUpperCase(),
                    style: const TextStyle(
                      color: Color(0xffb7cceb),
                      fontSize: 11,
                    ),
                  ),
                  const SizedBox(height: 10),
                  _BattleCard(
                    card: card,
                    selected: false,
                    width: 220,
                    height: 290,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    '${KardRuneCatalog.isOlympus(card.hero) ? 'ULTRA' : 'STAGE ${card.stage}'}  ·  ATK ${card.attack}  ·  CRIT ${card.crit}%  ·  HP ${CombatRules.hpForStage(card.stage)}',
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.white),
                  ),
                  if (skill != null) ...[
                    const SizedBox(height: 8),
                    Center(child: SkillRarityBadge(skill: skill)),
                    Text(
                      skill.description,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Color(0xffd1dfed),
                        fontSize: 11,
                      ),
                    ),
                    Text(
                      '${skill.trigger} · ${skill.limit}',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Color(0xffa9bdd4),
                        fontSize: 10,
                      ),
                    ),
                    Text(
                      'Stato: ${widget.controller.runtimeFor(card) ?? 'DISPONIBILE'}',
                      style: const TextStyle(
                        color: Color(0xffd1dfed),
                        fontSize: 10,
                      ),
                    ),
                    Text(
                      KardRuneCatalog.isOlympus(card.hero) ? 'GODS OF OLYMPUS · 1.67% per pull' : 'Stage ${card.stage}: ${(SkillCatalog.weights[card.stage]![SkillCatalog.rarities.indexOf(skill.rarity)] / 50).toStringAsFixed(2)}% per pull',
                      style: const TextStyle(
                        color: Color(0xffa9bdd4),
                        fontSize: 10,
                      ),
                    ),
                    SkillPreviewButton(skill: skill),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: [
                      TextButton(
                        onPressed: () => Navigator.pop(dialogContext),
                        child: Text(context.tr('CLOSE')),
                      ),
                      if (widget.controller.lockedCard == null)
                        TextButton(
                          onPressed: () {
                            Navigator.pop(dialogContext);
                            _play(card.id);
                          },
                          child: Text(context.tr('PLAY CARD')),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    if(c.prepare3d!=null && c.sendCombat!=null){
      final current=c.hand;
      Widget identity(bool rival){
        final key=rival?'opponent':'playerName';
        final name=c.prepare3d?[key] as String? ?? (rival?current?.opponent??'':current?.playerName??widget.playerName);
        final id=c.prepare3d?[rival?'opponentAvatar':'playerAvatar'] ?? (rival?current?.opponentAvatar:current?.playerAvatar??widget.playerAvatar);
        final avatar=const ['player','king','guard','vassal'].contains(id)?id:'player';
        final color=rival?const Color(0xffff7979):const Color(0xff65cdff);
        return Expanded(child:Row(textDirection:rival?TextDirection.rtl:TextDirection.ltr,children:[
          CircleAvatar(radius:15,backgroundColor:color,child:CircleAvatar(radius:13,backgroundImage:AssetImage('assets/idle/avatars/avatar_$avatar.webp'))),
          const SizedBox(width:5),
          Flexible(child:Text(name,maxLines:1,overflow:TextOverflow.ellipsis,style:TextStyle(color:color,fontWeight:FontWeight.bold))),
        ]));
      }
      final ui=<String,dynamic>{'language':context.krLanguage.code,'skillNames':{for(final skill in SkillCatalog.skills)skill.id:skill.localized(context).name},'nativeResult':true,'finished':c.matchFinished,'enabled':c.matchFinished?widget.onComplete!=null:widget.onSurrender!=null,'button':context.tr(c.matchFinished?'CONTINUE':'SURRENDER'),'points':c.rankDelta==null?'':'${c.rankDelta!>=0?'+':''}${c.rankDelta} ${context.tr('Points')}','reward':c.rewardStatus=='credited'?'+100 ${context.tr('Shards')}':context.tr(c.rewardStatus=='pending'?'REWARD PENDING':c.rewardStatus=='limit'?'PvP daily reward limit reached (10/24h).':'No PvP reward for this match.')};
      return Material(color:const Color(0xff091225),child:Stack(children:[
        Positioned.fill(top:38+MediaQuery.paddingOf(context).top,bottom:c.matchFinished?90+MediaQuery.paddingOf(context).bottom:0,child:onlineArena(c.prepare3d!,c.combatStates.stream,c.sendCombat!,onComplete:widget.onComplete,onSurrender:widget.onSurrender,ui:ui)),
        if(c.matchFinished) Positioned(left:0,right:0,bottom:0,child:SafeArea(top:false,child:SizedBox(height:90,child:Padding(padding:const EdgeInsets.symmetric(horizontal:10),child:Row(children:[
          Expanded(child:Column(mainAxisAlignment:MainAxisAlignment.center,crossAxisAlignment:CrossAxisAlignment.start,children:[
            Text(ui['points'] as String,style:const TextStyle(color:Colors.amber,fontWeight:FontWeight.bold)),
            Flexible(child:Text(ui['reward'] as String,maxLines:3,overflow:TextOverflow.ellipsis,style:const TextStyle(color:Colors.white,fontSize:12))),
          ])),
          TextButton(onPressed:widget.onComplete,child:Text(context.tr('CONTINUE'),style:const TextStyle(color:Colors.amber))),
        ]))))),
        SafeArea(child:Column(children:[
        IgnorePointer(child:Container(color:const Color(0xbb081426),padding:const EdgeInsets.symmetric(horizontal:8,vertical:4),child:Row(children:[
          identity(false),
          Text(c.matchFinished?context.tr(c.popup??'MATCH ENDED'):c.prepare3d?['phase']=='initiative'?'D20':'3 vs 3',style:const TextStyle(color:Colors.amberAccent,fontWeight:FontWeight.bold)),
          identity(true),
        ]))),
        const Spacer(),
      ])),]));
    }
    if(c.hand?.draft!=null && !c.matchFinished){
      final h=c.hand!,d=h.draft!,teams=d['teams'] as List,own=d['selfIndex'] as int;
      Widget squad(int side,double height)=>Container(
        padding:const EdgeInsets.only(top:4),
        decoration:BoxDecoration(
          gradient:LinearGradient(colors:[side==own?const Color(0xbb113c66):const Color(0xbb652335),const Color(0x99101a2b)],begin:Alignment.topCenter,end:Alignment.bottomCenter),
          borderRadius:BorderRadius.circular(14),
          border:Border.all(color:side==own?Colors.lightBlueAccent:Colors.redAccent)),
        child:Column(children:[
        Text(side==own?h.playerName??widget.playerName:h.opponent,maxLines:1,overflow:TextOverflow.ellipsis,
          style:TextStyle(color:side==own?Colors.lightBlueAccent:Colors.redAccent,fontWeight:FontWeight.bold)),
        Expanded(child:Row(mainAxisAlignment:MainAxisAlignment.spaceEvenly,children:List.generate(3,(i){
          final picked=teams[side] as List;
          return Expanded(child:Padding(padding:const EdgeInsets.all(4),child:AnimatedSwitcher(duration:const Duration(milliseconds:260),
            transitionBuilder:(child,animation)=>SlideTransition(position:Tween<Offset>(begin:const Offset(0,.35),end:Offset.zero).animate(animation),child:FadeTransition(opacity:animation,child:child)),
            child:i<picked.length?FittedBox(key:ValueKey(picked[i]['id']),child:_BattleCard(card:PvpCard.fromJson(Map<String,dynamic>.from(picked[i] as Map)),selected:false,width:88,height:132)):
              Container(key:ValueKey('empty-$side-$i'),width:88,height:height,decoration:BoxDecoration(color:const Color(0x88102135),borderRadius:BorderRadius.circular(9),border:Border.all(color:side==own?Colors.lightBlueAccent:Colors.redAccent)),child:Center(child:Text('${i+1}',style:const TextStyle(color:Colors.white54,fontSize:24)))))));
        }))),
      ]));
      return Material(color:const Color(0xff091225),child:SafeArea(child:Container(
        decoration:const BoxDecoration(image:DecorationImage(image:AssetImage('assets/idle/arena/background_fight_idlearena.webp'),fit:BoxFit.cover,colorFilter:ColorFilter.mode(Color(0x66031222),BlendMode.darken))),
        padding:const EdgeInsets.symmetric(horizontal:10,vertical:6),child:LayoutBuilder(builder:(context,bounds)=>Column(children:[
          Expanded(flex:3,child:squad(1-own,bounds.maxHeight*.22)),
          Padding(padding:const EdgeInsets.symmetric(vertical:6),child:Container(padding:const EdgeInsets.all(8),
            decoration:BoxDecoration(color:const Color(0xdd101e35),border:Border.all(color:Colors.amber),borderRadius:BorderRadius.circular(10)),
            child:Row(children:[Expanded(child:Text(d['activeSide']==own?h.playerName??widget.playerName:h.opponent,maxLines:1,overflow:TextOverflow.ellipsis,style:TextStyle(color:d['activeSide']==own?Colors.lightBlueAccent:Colors.redAccent))),
              Text('${(d['turn'] as int)+1} / 6',style:const TextStyle(color:Colors.amber,fontWeight:FontWeight.bold)),const SizedBox(width:16),Text('${c.seconds.clamp(0,10)}s',style:const TextStyle(color:Colors.white,fontSize:24))]))),
          TweenAnimationBuilder<double>(key:ValueKey(d['turn']),tween:Tween(begin:(((h.deadline-DateTime.now().millisecondsSinceEpoch))/10000).clamp(0.0,1.0),end:0),duration:Duration(milliseconds:(h.deadline-DateTime.now().millisecondsSinceEpoch).clamp(0,10000)),builder:(context,value,child)=>LinearProgressIndicator(value:value,minHeight:6,backgroundColor:Colors.white12,color:value<=.3?Colors.redAccent:value<.5?Colors.orange:Colors.amber)),
          if(d['activeSide']==own)Padding(padding:const EdgeInsets.symmetric(vertical:4),child:Text(context.tr('CHOOSE YOUR CARD'),style:const TextStyle(color:Color(0xffffde91),fontWeight:FontWeight.bold))) else Padding(padding:const EdgeInsets.only(top:6),child:Row(mainAxisAlignment:MainAxisAlignment.center,children:[const SizedBox(width:14,height:14,child:CircularProgressIndicator(strokeWidth:2)),const SizedBox(width:8),Flexible(child:Text(context.tr('Waiting for opponent...'),style:const TextStyle(color:Colors.amber)))])),
          Expanded(flex:3,child:squad(own,bounds.maxHeight*.22)),
          Expanded(flex:4,child:ClipRect(child:Row(children:[
            if(h.hand.isEmpty)for(int i=0;i<3;i++)Expanded(child:Center(child:AspectRatio(aspectRatio:.71,child:Container(
              margin:const EdgeInsets.all(6),alignment:Alignment.center,
              decoration:BoxDecoration(color:const Color(0xd9112039),borderRadius:BorderRadius.circular(9),border:Border.all(color:const Color(0xaaefc67d))),
              child:const Text('KR',style:TextStyle(fontFamily:'Georgia',color:Color(0xffffda8b),fontSize:25)))))),
            for(final (index,card) in h.hand.indexed)Expanded(child:_DraftDeal(
              key:ValueKey('${h.matchId}/${d['turn']}/${card.id}'),index:index,onSound:widget.onDraftSound,
              child:Padding(padding:const EdgeInsets.all(4),child:Column(children:[
            Expanded(child:GestureDetector(onTap:(){widget.onDraftSound?.call('button_click');widget.onPlay(card.id);},child:FittedBox(child:_BattleCard(card:card,selected:false,width:100,height:148)))),
            Text(card.hero.toUpperCase(),maxLines:1,style:const TextStyle(color:Colors.amber,fontSize:12)),
            TextButton(onPressed:(){widget.onDraftSound?.call('button_click_2');final skill=SkillCatalog.byId(card.skillId)?.localized(context);if(skill!=null)showDialog<void>(context:context,builder:(ctx)=>AlertDialog(title:Text(skill.name),content:Text(skill.description),actions:[TextButton(onPressed:()=>Navigator.pop(ctx),child:Text(context.tr('CLOSE')))]));},
              child:Text(SkillCatalog.byId(card.skillId)?.localized(context).name??'INFO',maxLines:2,textAlign:TextAlign.center,style:const TextStyle(fontSize:11))),
          ]))))]))),
          if(widget.onSurrender!=null)TextButton(onPressed:widget.onSurrender,child:Text(context.tr('SURRENDER'))),
        ])),
      )));
    }
    final reduced = MediaQuery.disableAnimationsOf(context);
    final cards = c.hand?.hand ?? const <PvpCard>[];
    final battle =
        c.battleStarted && c.playerCard != null && c.opponentCard != null;
    final choosing = c.hand != null && c.lockedCard == null && !c.battleStarted;
    // The server owns the draw. Local replay history must never hide a card
    // from an authoritative hand (including after a rolling Worker update).
    final handCards = c.lockedCard == null ? cards : const <PvpCard>[];
    return Stack(
      children: [
        Scaffold(
          backgroundColor: const Color(0xff091225),
          body: SafeArea(
            child: LayoutBuilder(
              builder: (context, bounds) => Container(
                decoration: const BoxDecoration(
                  image: DecorationImage(
                    image: AssetImage('assets/idle/arena/background_fight_idlearena.webp'),
                    fit: BoxFit.cover,
                    alignment: Alignment.center,
                  ),
                ),
                child: Column(
                  children: [
                    Container(
                      key: const Key('pvp-round-header'),
                      padding: EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: bounds.maxHeight < 620 ? 5 : 8,
                      ),
                      decoration: const BoxDecoration(
                        color: Color(0xff121e33),
                        border: Border(
                          bottom: BorderSide(color: Color(0xffdfb76c)),
                        ),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: _profileIdentity(
                              label: context.tr('YOU'),
                              name: c.hand?.playerName ?? widget.playerName,
                              avatar:
                                  c.hand?.playerAvatar ?? widget.playerAvatar,
                              imageKey: const Key('player-avatar'),
                              accent: const Color(0xff4ba8ff),
                              compact:
                                  bounds.maxWidth < 360 ||
                                  bounds.maxHeight < 620,
                            ),
                          ),
                          SizedBox(
                            width: bounds.maxWidth < 360 ? 94 : 104,
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                FittedBox(
                                  fit: BoxFit.scaleDown,
                                  child: Text(
                                    'ROUND ${c.hand?.round ?? 1} / 3',
                                    key: const Key('round-counter'),
                                    style: const TextStyle(
                                      color: Color(0xffffe0a1),
                                      fontSize: 13,
                                      fontWeight: FontWeight.w900,
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 5),
                                Row(
                                  key: const Key('round-score'),
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    _roundWin(
                                      c.score[0],
                                      const Color(0xff4ba8ff),
                                    ),
                                    const Padding(
                                      padding: EdgeInsets.symmetric(
                                        horizontal: 5,
                                      ),
                                      child: Text(
                                        'VS',
                                        style: TextStyle(
                                          color: Color(0xffffd993),
                                          fontFamily: 'Georgia',
                                          fontSize: 13,
                                          fontWeight: FontWeight.w900,
                                        ),
                                      ),
                                    ),
                                    _roundWin(
                                      c.score[1],
                                      const Color(0xffff6c6c),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          Expanded(
                            child: _profileIdentity(
                              label: context.tr('RIVAL'),
                              name: c.hand?.opponent ?? 'SEARCHING',
                              avatar: c.hand?.opponentAvatar ?? 'player',
                              imageKey: const Key('opponent-avatar'),
                              accent: const Color(0xffff6c6c),
                              compact:
                                  bounds.maxWidth < 360 ||
                                  bounds.maxHeight < 620,
                              reverse: true,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      key: const Key('pvp-timer'),
                      margin: const EdgeInsets.fromLTRB(12, 8, 12, 4),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 13,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xff162941),
                        border: Border.all(
                          color: c.seconds <= 10 && choosing
                              ? Colors.redAccent
                              : const Color(0xffd7b26e),
                        ),
                        borderRadius: BorderRadius.circular(9),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.timer_outlined,
                            color: Color(0xffffd993),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              alignment: Alignment.centerLeft,
                              child: Text(
                                choosing
                                    ? context.tr('CHOOSE YOUR CARD')
                                    : battle
                                    ? context.tr('BATTLE IN PROGRESS')
                                    : c.lockedCard != null
                                    ? context.tr('WAITING FOR RIVAL')
                                    : context.tr('READY'),
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          if (widget.onSurrender != null &&
                              !c.matchFinished) ...[
                            GestureDetector(
                              key: const Key('surrender-live-arena'),
                              behavior: HitTestBehavior.opaque,
                              onTap: widget.onSurrender,
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 7,
                                  vertical: 7,
                                ),
                                decoration: BoxDecoration(
                                  color: const Color(0xff49212b),
                                  border: Border.all(
                                    color: const Color(0xffff7777),
                                  ),
                                  borderRadius: BorderRadius.circular(7),
                                ),
                                child: Text(
                                  context.tr('SURRENDER'),
                                  style: const TextStyle(
                                    color: Color(0xffffc7c7),
                                    fontSize: 10,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                          ],
                          Text(
                            c.seconds.toString() + 's',
                            style: const TextStyle(
                              fontSize: 28,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                        ],
                      ),
                    ),
                    OlympusBattleNotice(controller:c,playerName:widget.playerName),
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(12, 7, 12, 5),
                        child: Stack(
                          alignment: Alignment.center,
                          children: [
                            Positioned.fill(
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  color: const Color(0xaa0c172c),
                                  borderRadius: BorderRadius.circular(16),
                                  border: Border.all(
                                    color: const Color(0xff496183),
                                  ),
                                ),
                              ),
                            ),
                            if (!battle && !c.matchFinished)
                              Column(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceEvenly,
                                children: [
                                  _slot(
                                    context.tr('RIVAL CARD'),
                                    'Opponent selects secretly',
                                    const Color(0xff9c718c),
                                    const Key('opponent-play-zone'),
                                  ),
                                  const Text(
                                    'VS',
                                    style: TextStyle(
                                      color: Color(0xffffd993),
                                      fontSize: 26,
                                      fontFamily: 'Georgia',
                                    ),
                                  ),
                                  DragTarget<String>(
                                    key: const Key('play-zone'),
                                    onWillAcceptWithDetails: (_) => choosing,
                                    onAcceptWithDetails: (details) =>
                                        _play(details.data),
                                    builder: (context, candidate, rejected) {
                                      final selected = c.lockedCard == null
                                          ? null
                                          : cards
                                                .where(
                                                  (card) =>
                                                      card.id == c.lockedCard,
                                                )
                                                .firstOrNull;
                                      if (selected != null) {
                                        return Container(
                                          key: const Key('player-play-zone'),
                                          height: bounds.maxHeight < 620
                                              ? 90
                                              : 104,
                                          alignment: Alignment.center,
                                          child: _BattleCard(
                                            card: selected,
                                            selected: true,
                                            width: 70,
                                            height: 98,
                                          ),
                                        );
                                      }
                                      return _slot(
                                        context.tr('YOUR CARD SLOT'),
                                        context.tr('DRAG A CARD HERE'),
                                        candidate.isNotEmpty
                                            ? Colors.greenAccent
                                            : const Color(0xffd5ae61),
                                        const Key('player-play-zone'),
                                      );
                                    },
                                  ),
                                ],
                              ),
                            if (battle && !c.matchFinished)
                              Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Text(
                                    context.tr('BATTLE ARENA'),
                                    style: TextStyle(
                                      color: Color(0xffffd993),
                                      fontWeight: FontWeight.bold,
                                      letterSpacing: 2,
                                    ),
                                  ),
                                  const SizedBox(height: 5),
                                  BattleEventLog(controller: c, playerName: widget.playerName),
                                  const SizedBox(height: 5),
                                  SizedBox(
                                    height: bounds.maxHeight < 620 ? 165 : 250,
                                    child: LiveFlameBattleStage(
                                      key: ValueKey(
                                        'live-battle-${c.generation}',
                                      ),
                                      controller: c,
                                      audio: _audio,
                                      onInspect: _inspect,
                                    ),
                                  ),
                                ],
                              ),
                            if (c.matchFinished)
                              SingleChildScrollView(child:Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Text(
                                    c.matchWinner == 'you'
                                        ? 'VICTORY'
                                        : c.matchWinner == 'opponent'
                                        ? 'DEFEAT'
                                        : 'DRAW',
                                    key: const Key('pvp-final-result'),
                                    style: const TextStyle(
                                      color: Color(0xffffd993),
                                      fontSize: 30,
                                      fontWeight: FontWeight.w900,
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  Text(
                                    'FINAL SCORE  ${c.score[0]} - ${c.score[1]}',
                                    key: const Key('pvp-final-score'),
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 22,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  Text(
                                    '${c.roundsPlayed} / 3 ROUNDS PLAYED',
                                    style: const TextStyle(
                                      color: Color(0xffb7cceb),
                                      fontSize: 14,
                                    ),
                                  ),
                                  if (c.playerCard != null &&
                                      c.opponentCard != null)
                                    SizedBox(
                                      height: 92,
                                      child: Row(
                                        mainAxisAlignment:
                                            MainAxisAlignment.center,
                                        children: [
                                          GestureDetector(
                                            onTap: () =>
                                                _inspect(c.playerCard!),
                                            child: _BattleCard(
                                              card: c.playerCard!,
                                              selected: false,
                                              width: 62,
                                              height: 86,
                                              hp: c.playerHp,
                                            ),
                                          ),
                                          const SizedBox(width: 18),
                                          GestureDetector(
                                            onTap: () =>
                                                _inspect(c.opponentCard!),
                                            child: _BattleCard(
                                              card: c.opponentCard!,
                                              selected: false,
                                              width: 62,
                                              height: 86,
                                              hp: c.opponentHp,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  const SizedBox(height: 8),
                                  Container(
                                    key:const Key('pvp-reward-summary'),
                                    padding:const EdgeInsets.all(12),
                                    decoration:BoxDecoration(color:const Color(0xff20354a),border:Border.all(color:const Color(0xffffd98a)),borderRadius:BorderRadius.circular(12)),
                                    child:Column(children:[
                                      Text(context.tr('REWARDS'),style:const TextStyle(color:Color(0xffffd98a),fontWeight:FontWeight.bold)),
                                      Text(c.rewardStatus=='credited'?'+100 ${context.tr('Shards')}':c.rewardStatus=='pending'?context.tr('REWARD PENDING'):c.rewardStatus=='limit'?context.tr('PvP daily reward limit reached (10/24h).'):context.tr('No PvP reward for this match.'),textAlign:TextAlign.center,style:TextStyle(color:c.rewardStatus=='credited'?const Color(0xff79ffae):Colors.white,fontSize:20,fontWeight:FontWeight.bold)),
                                    ]),
                                  ),
                                  const SizedBox(height:8),
                                  Table(columnWidths:const {0:FlexColumnWidth(2),1:FlexColumnWidth(),2:FlexColumnWidth()},children:[
                                    TableRow(children:[const SizedBox(),Text(widget.playerName,maxLines:1,overflow:TextOverflow.ellipsis),Text(c.hand?.opponent ?? context.tr('OPPONENT'),maxLines:1,overflow:TextOverflow.ellipsis)]),
                                    for(var i=0;i<4;i++)TableRow(children:[
                                      Padding(padding:const EdgeInsets.symmetric(vertical:3),child:Text(context.tr(const ['DAMAGE DEALT','CRITICAL HITS','SKILLS USED','HEALING'][i]))),
                                      Text('${c.statistics[i*2]}',style:const TextStyle(color:Color(0xff79ffae))),
                                      Text('${c.statistics[i*2+1]}',style:const TextStyle(color:Color(0xffff7777))),
                                    ]),
                                  ]),
                                  const SizedBox(height: 8),
                                  BattleEventLog(controller: c, playerName: widget.playerName),
                                  const SizedBox(height: 24),
                                  ElevatedButton(
                                    key: const Key('pvp-complete'),
                                    onPressed: widget.onComplete,
                                    child: Text(
                                      context.tr('COMPLETE'),
                                      style: TextStyle(
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                  ),
                                ],
                              )),
                            if (!c.matchFinished && c.popup != null)
                              Container(
                                key: const Key('battle-announcement'),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 16,
                                  vertical: 13,
                                ),
                                decoration: BoxDecoration(
                                  color: const Color(0xf009172d),
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(
                                    color: const Color(0xffffd993),
                                    width: 2,
                                  ),
                                ),
                                child: Text(
                                  c.popup!,
                                  style: const TextStyle(
                                    fontSize: 24,
                                    fontWeight: FontWeight.w900,
                                    color: Color(0xffffd993),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                    if (!c.matchFinished)
                      Container(
                        padding: const EdgeInsets.fromLTRB(10, 7, 10, 9),
                        decoration: const BoxDecoration(
                          color: Color(0xff111f34),
                          border: Border(
                            top: BorderSide(color: Color(0xffd5ae61)),
                          ),
                        ),
                        child: Column(
                          children: [
                            Row(
                              children: [
                                Text(
                                  context.tr('HAND'),
                                  style: const TextStyle(
                                    color: Color(0xffffd993),
                                    fontSize: 11,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                                const Spacer(),
                                const Icon(
                                  Icons.layers_outlined,
                                  key: Key('deck-pile'),
                                  size: 16,
                                ),
                                const SizedBox(width: 3),
                                Text(
                                  (c.hand == null
                                              ? 0
                                              : (c.hand!.deckSize -
                                                    c.hand!.usedCount -
                                                    c.hand!.hand.length).clamp(0, 99))
                                          .toString() +
                                      ' ${context.tr('DECK')}',
                                  key: const Key('deck-remaining'),
                                  style: const TextStyle(fontSize: 11),
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  '${context.tr('GRAVEYARD')} ${c.used.length}',
                                  key: const Key('discard-count'),
                                  style: const TextStyle(fontSize: 11),
                                ),
                              ],
                            ),
                            const SizedBox(height: 7),
                            SizedBox(
                              height: bounds.maxHeight < 620 ? 95 : 124,
                              child: Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceEvenly,
                                children: [
                                  SizedBox(
                                    width: 46,
                                    child: Column(
                                      mainAxisAlignment:
                                          MainAxisAlignment.center,
                                      children: [
                                        const Icon(
                                          Icons.inventory_2_outlined,
                                          color: Color(0xffd5ae61),
                                        ),
                                        Text(
                                          '${c.used.length}',
                                          key: const Key('discard-count-pile'),
                                          style: const TextStyle(
                                            color: Color(0xffffd993),
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                        Text(
                                          context.tr('USED'),
                                          style: TextStyle(fontSize: 9),
                                        ),
                                      ],
                                    ),
                                  ),
                                  for (
                                    var index = 0;
                                    index < handCards.length;
                                    index++
                                  )
                                    Expanded(
                                      child: Padding(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 2,
                                        ),
                                        child: GestureDetector(
                                          key: const Key('hand-card'),
                                          onTap: () =>
                                              _inspect(handCards[index]),
                                          child: Draggable<String>(
                                            data: handCards[index].id,
                                            maxSimultaneousDrags: choosing
                                                ? 1
                                                : 0,
                                            feedback: Material(
                                              color: Colors.transparent,
                                              child: _BattleCard(
                                                card: handCards[index],
                                                selected: true,
                                              ),
                                            ),
                                            childWhenDragging: Opacity(
                                              opacity: .3,
                                              child: _BattleCard(
                                                card: handCards[index],
                                                selected: false,
                                                width: bounds.maxHeight < 620
                                                    ? 65
                                                    : 88,
                                                height: bounds.maxHeight < 620
                                                    ? 90
                                                    : 122,
                                              ),
                                            ),
                                            child: AnimatedSlide(
                                              duration: reduced
                                                  ? Duration.zero
                                                  : const Duration(
                                                      milliseconds: 380,
                                                    ),
                                              curve: Curves.easeOutCubic,
                                              offset: index < dealt
                                                  ? Offset.zero
                                                  : const Offset(1.5, -.9),
                                              child: AnimatedOpacity(
                                                duration: reduced
                                                    ? Duration.zero
                                                    : const Duration(
                                                        milliseconds: 300,
                                                      ),
                                                opacity: index < dealt ? 1 : 0,
                                                child: _BattleCard(
                                                  key: ValueKey(
                                                    'hand-${handCards[index].id}',
                                                  ),
                                                  card: handCards[index],
                                                  selected: false,
                                                  width: bounds.maxHeight < 620
                                                      ? 65
                                                      : 88,
                                                  height: bounds.maxHeight < 620
                                                      ? 90
                                                      : 122,
                                                ),
                                              ),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  if (handCards.isEmpty)
                                    Expanded(
                                      child: Center(
                                        child: Text(
                                          context.tr('CARD LOCKED / DISCARDED'),
                                        ),
                                      ),
                                    ),
                                  SizedBox(
                                    width: 46,
                                    child: Column(
                                      mainAxisAlignment:
                                          MainAxisAlignment.center,
                                      children: [
                                        const Icon(
                                          Icons.layers_outlined,
                                          key: Key('deck-pile-bottom'),
                                          color: Color(0xffd5ae61),
                                          size: 30,
                                        ),
                                        Text(
                                          '${c.hand == null ? 0 : (c.hand!.deckSize - c.hand!.usedCount - c.hand!.hand.length).clamp(0, 99)}',
                                          style: const TextStyle(
                                            color: Color(0xffffd993),
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                        Text(
                                          context.tr('DECK'),
                                          style: TextStyle(fontSize: 9),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (c.automatic)
                              Text(
                                context.tr('TIME EXPIRED — RANDOM CARD SELECTED'),
                                style: TextStyle(
                                  color: Colors.orangeAccent,
                                  fontSize: 11,
                                ),
                              ),
                            Text(
                              c.used.isEmpty
                                  ? 'Each card can be used only once'
                                  : '${context.tr('GRAVEYARD')}: ' + c.used.join(' · '),
                              key: const Key('used-card'),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: Color(0xffadbbce),
                                fontSize: 10,
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
        if (c.diceVisible && c.dice != null)
          Positioned.fill(
            child: AbsorbPointer(
              child: ColoredBox(
                color: const Color(0xf5091225),
                child: SafeArea(child: Center(child: _diceIntro(c))),
              ),
            ),
          ),
      ],
    );
  }

  Widget _diceIntro(ArenaViewController controller) {
    final event = controller.dice!;
    final size = ((MediaQuery.sizeOf(context).width - 110) / 2).clamp(
      96.0,
      156.0,
    );
    Widget die(int value, Key key, String label) {
      final settled = controller.diceSettled;
      return Expanded(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: const TextStyle(
                color: Color(0xffd9e4f2),
                fontWeight: FontWeight.w900,
                fontSize: 16,
              ),
            ),
            const SizedBox(height: 10),
            _KrV2Die(key: key, size: size, value: value, settled: settled),
            const SizedBox(height: 8),
            Text(
              controller.diceResultVisible ? '$value' : '…',
              style: const TextStyle(
                color: Color(0xffffe0a1),
                fontSize: 30,
                fontWeight: FontWeight.w900,
              ),
            ),
          ],
        ),
      );
    }

    return Padding(
      key: const Key('pvp-dice-intro'),
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 440),
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 26),
          decoration: BoxDecoration(
            color: const Color(0xff15233b),
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: const Color(0xffffd993), width: 2),
            boxShadow: const [
              BoxShadow(
                color: Color(0x99ffca65),
                blurRadius: 24,
                spreadRadius: 1,
              ),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                context.tr('INITIATIVE ROLL'),
                style: const TextStyle(
                  color: Color(0xffffd993),
                  fontSize: 21,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 1.4,
                ),
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  die(
                    event.rolls[0],
                    const Key('pvp-player-die'),
                    context.tr('YOU'),
                  ),
                  const Text(
                    'VS',
                    style: TextStyle(
                      color: Color(0xffffd993),
                      fontSize: 20,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  die(
                    event.rolls[1],
                    const Key('pvp-rival-die'),
                    context.tr('RIVAL'),
                  ),
                ],
              ),
              const SizedBox(height: 18),
              Text(
                controller.diceResultVisible
                    ? (event.starter == 0 ? 'YOU START' : 'RIVAL STARTS')
                    : 'ROLLING D20…',
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 19,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _slot(String title, String detail, Color accent, Key key) => Container(
    key: key,
    height: MediaQuery.sizeOf(context).height < 620 ? 90 : 104,
    width: double.infinity,
    margin: const EdgeInsets.symmetric(horizontal: 18),
    decoration: BoxDecoration(
      color: const Color(0xff182940),
      border: Border.all(color: accent, width: 2),
      borderRadius: BorderRadius.circular(13),
    ),
    child: Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        const Icon(
          Icons.add_circle_outline,
          color: Color(0xffffd993),
          size: 24,
        ),
        const SizedBox(height: 4),
        Text(
          title,
          style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15),
        ),
        Text(
          detail,
          style: const TextStyle(color: Color(0xffb3c7dd), fontSize: 11),
        ),
      ],
    ),
  );

  Widget _roundWin(int wins, Color accent) => Container(
    width: 25,
    height: 30,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: accent.withValues(alpha: .18),
      border: Border.all(color: accent, width: 1.5),
      borderRadius: BorderRadius.circular(7),
      boxShadow: [
        BoxShadow(color: accent.withValues(alpha: .2), blurRadius: 8),
      ],
    ),
    child: Text(
      '$wins',
      style: TextStyle(
        color: accent,
        fontSize: 17,
        fontWeight: FontWeight.w900,
      ),
    ),
  );

  Widget _profileIdentity({
    required String label,
    required String name,
    required String avatar,
    required Key imageKey,
    required Color accent,
    required bool compact,
    bool reverse = false,
  }) {
    final safeAvatar =
        const ['player', 'guard', 'vassal', 'king'].contains(avatar)
        ? avatar
        : 'player';
    final size = compact ? 44.0 : 56.0;
    final portrait = Container(
      key: imageKey,
      width: size,
      height: size,
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: LinearGradient(
          colors: [accent, const Color(0xffffd993), accent],
        ),
        border: Border.all(color: accent, width: 2),
        boxShadow: [
          BoxShadow(color: accent.withValues(alpha: .55), blurRadius: 9),
        ],
      ),
      child: Container(
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: const Color(0xff101b31), width: 2),
          image: DecorationImage(
            image: AssetImage('assets/idle/avatars/avatar_$safeAvatar.webp'),
            fit: BoxFit.cover,
          ),
        ),
      ),
    );
    final identity = Expanded(
      child: Column(
        crossAxisAlignment: reverse
            ? CrossAxisAlignment.end
            : CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            style: TextStyle(
              color: accent,
              fontSize: 9,
              fontWeight: FontWeight.w900,
            ),
          ),
          Text(
            name,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: reverse ? TextAlign.right : TextAlign.left,
            style: const TextStyle(
              color: Color(0xffffe4a3),
              fontSize: 11,
              fontWeight: FontWeight.w900,
            ),
          ),
        ],
      ),
    );
    return Row(
      children: reverse
          ? [identity, const SizedBox(width: 4), portrait]
          : [portrait, const SizedBox(width: 4), identity],
    );
  }
}

class LiveFlameBattleStage extends StatefulWidget {
  const LiveFlameBattleStage({
    super.key,
    required this.controller,
    required this.audio,
    required this.onInspect,
  });
  final ArenaViewController controller;
  final FlameBattleAudio audio;
  final ValueChanged<PvpCard> onInspect;
  @override
  State<LiveFlameBattleStage> createState() => _LiveFlameBattleStageState();
}

class _LiveFlameBattleStageState extends State<LiveFlameBattleStage> {
  final playerPose = ValueNotifier<LiveCardPose>(liveCardRest);
  final rivalPose = ValueNotifier<LiveCardPose>(liveCardRest);
  late final LiveFlameBattleGame game;
  int seenStrike = 0;
  int seenSkill = 0;
  bool seenImpact = false;

  @override
  void initState() {
    super.initState();
    game = LiveFlameBattleGame(
      audio: widget.audio,
      onPose: (player, rival) {
        playerPose.value = player;
        rivalPose.value = rival;
      },
    );
    widget.controller.addListener(_changed);
  }

  void _changed() {
    final c = widget.controller;
    if (c.skillSerial != seenSkill) {
      seenSkill = c.skillSerial;
      if (c.lastSkillId != null && c.skillActor >= 0) {
        game.skill(
          c.skillActor,
          c.skillTarget,
          c.lastSkillId!,
          SkillCatalog.byId(c.lastSkillId)?.localized(context).name,
        );
      }
    }
    if (c.hitSerial != seenStrike && c.attackWindup) {
      seenStrike = c.hitSerial;
      seenImpact = false;
      final card = c.attackActor == 0 ? c.playerCard : c.opponentCard;
      if (card != null) game.strike(c.attackActor, card);
    } else if (seenStrike == c.hitSerial &&
        !c.attackWindup &&
        !seenImpact &&
        c.effect != null &&
        c.attackActor >= 0) {
      seenImpact = true;
      final card = c.attackActor == 0 ? c.playerCard : c.opponentCard;
      if (card != null) {
        game.impact(c.attackActor, card, c.lastDamage, c.lastCritical);
      }
    }
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    widget.controller.removeListener(_changed);
    game.dispose();
    playerPose.dispose();
    rivalPose.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    final cardWidth = MediaQuery.sizeOf(context).width < 360 ? 104.0 : 135.0;
    final cardHeight = MediaQuery.sizeOf(context).height < 620
        ? 112.0
        : MediaQuery.sizeOf(context).height < 900
        ? 128.0
        : 175.0;
    Widget fighter(
      PvpCard card,
      int hp,
      String side,
      ValueNotifier<LiveCardPose> pose,
    ) => Expanded(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            side == 'you' ? 'YOU' : 'RIVAL',
            style: const TextStyle(
              color: Color(0xffd9e4f2),
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 5),
          ValueListenableBuilder<LiveCardPose>(
            valueListenable: pose,
            builder: (context, value, child) => Transform.translate(
              offset: Offset(value.x, value.y),
              child: Transform.rotate(angle: value.angle, child: child),
            ),
            child: RepaintBoundary(
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => widget.onInspect(card),
                child: _BattleCard(
                  card: card,
                  selected: false,
                  width: cardWidth,
                  height: cardHeight,
                  hp: hp,
                ),
              ),
            ),
          ),
          const SizedBox(height: 5),
          Text(
            '$hp HP',
            key: Key('pvp-$side-hp'),
            style: const TextStyle(
              color: Color(0xff88c9ff),
              fontWeight: FontWeight.w900,
            ),
          ),
        ],
      ),
    );
    return Stack(
      children: [
        Row(
          children: [
            fighter(c.playerCard!, c.playerHp, 'you', playerPose),
            const SizedBox(
              width: 24,
              child: Center(
                child: Text(
                  'VS',
                  style: TextStyle(
                    color: Color(0xffffd993),
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ),
            fighter(c.opponentCard!, c.opponentHp, 'rival', rivalPose),
          ],
        ),
        Positioned.fill(
          child: IgnorePointer(
            child: RepaintBoundary(child: GameWidget(game: game)),
          ),
        ),
      ],
    );
  }
}

class _BattleCard extends StatelessWidget {
  const _BattleCard({
    super.key,
    required this.card,
    required this.selected,
    this.width = 88,
    this.height = 122,
    this.hp,
  });
  final PvpCard card;
  final bool selected;
  final double width, height;
  final int? hp;
  String get asset {
    final hero = KardRuneCatalog.heroes.firstWhere(
      (item) => item.id == card.hero,
    );
    final index = (card.stage - 1).clamp(0, hero.stages.length - 1);
    return hero.cardAsset(hero.stages[index]);
  }

  @override
  Widget build(BuildContext context) => AnimatedScale(
    scale: selected ? 1.08 : 1,
    duration: const Duration(milliseconds: 150),
    child: Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xff382867), Color(0xff171b34)],
        ),
        border: Border.all(
          color: selected ? Colors.greenAccent : Colors.amber,
          width: 2,
        ),
        borderRadius: BorderRadius.circular(9),
      ),
      child: CharacterCardArt(
        key: ValueKey('battle-card-frame-${card.id}'),
        asset: asset,
        artKey: ValueKey('card-art-${card.id}'),
        hp: hp ?? CombatRules.hpForStage(card.stage),
        attack: card.attack,
        crit: card.crit,
        skillId: card.skillId,
        compact: true,
        imageCacheWidth: 320,
      ),
    ),
  );
}

/// Plays optimized 256x256 frame files. The browser never decodes the original
/// 1536px atlases during a live match, avoiding mobile Safari texture eviction.
class _KrV2Die extends StatefulWidget {
  const _KrV2Die({
    super.key,
    required this.size,
    required this.value,
    required this.settled,
  });

  final double size;
  final int value;
  final bool settled;

  @override
  State<_KrV2Die> createState() => _KrV2DieState();
}

class _KrV2DieState extends State<_KrV2Die>
    with SingleTickerProviderStateMixin {
  late final AnimationController _animation;

  @override
  void initState() {
    super.initState();
    _animation = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1000),
    )..repeat();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _warmFrames();
  }

  void _warmFrames() {
    unawaited(
      Future.wait<void>([
        precacheImage(AssetImage(DiceFrameAssets.spinFrames.first), context),
        precacheImage(
          AssetImage(DiceFrameAssets.result(widget.value)),
          context,
        ),
      ]).catchError((_) => <void>[]),
    );
  }

  @override
  void didUpdateWidget(covariant _KrV2Die oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.value != widget.value) _warmFrames();
    if (widget.settled) {
      _animation.stop();
    } else if (!_animation.isAnimating) {
      _animation.repeat();
    }
  }

  @override
  void dispose() {
    _animation.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: widget.size,
      height: widget.size,
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _animation,
          builder: (context, _) {
            final frame = (_animation.value * 12).floor().clamp(0, 11);
            final asset = widget.settled
                ? DiceFrameAssets.result(widget.value)
                : DiceFrameAssets.spinFrames[frame * 2];
            return Image.asset(
              asset,
              width: widget.size,
              height: widget.size,
              fit: BoxFit.contain,
              gaplessPlayback: true,
              filterQuality: FilterQuality.medium,
              errorBuilder: (_, _, _) => Icon(
                Icons.casino_outlined,
                color: const Color(0xffffd993),
                size: widget.size * .7,
              ),
            );
          },
        ),
      ),
    );
  }
}

String _localizedAction(BuildContext context, String text) {
  for (final skill in SkillCatalog.skills) {
    if (text == skill.name.toUpperCase()) return skill.localized(context).name.toUpperCase();
  }
  return context.tr(text);
}

String battleLogText(BuildContext context, ArenaViewController controller, String playerName) {
  if (controller.battleLog.isEmpty) {
    return _localizedAction(context, controller.attackWindup ? 'Prepare for combat' : controller.actionText);
  }
  return controller.battleLog.map((event) => _battleEventText(context, controller, playerName, event)).join('\n');
}

String _battleEventText(BuildContext context, ArenaViewController controller, String playerName, Map<String, dynamic> event) {
    final actor = event['actor'] == 0
        ? controller.hand?.playerName ?? playerName
        : controller.hand?.opponent ?? context.tr('OPPONENT');
    final skill = SkillCatalog.byId(event['skillId'] as String?)?.localized(context);
    final amount = event['amount'] ?? 0;
    if (event['kind'] == 'hit' || event['kind'] == 'dot') {
      final damage = context.tr('{name} deals {damage} damage').replaceAll('{name}', actor).replaceAll('{damage}', '$amount');
      return '$damage${event['critical'] == true ? ' · ${context.tr('CRITICAL!')}' : ''}';
    }
    if (event['kind'] == 'heal') {
      return context.tr('{name} restores {hp} HP').replaceAll('{name}', actor).replaceAll('{hp}', '$amount');
    }
    return context.tr('{name} uses {skill}').replaceAll('{name}', actor)
        .replaceAll('{skill}', skill?.name ?? context.tr('SKILL ACTIVATED'));
}


class BattleEventLog extends StatelessWidget {
  const BattleEventLog({super.key, required this.controller, required this.playerName});
  final ArenaViewController controller;
  final String playerName;
  @override
  Widget build(BuildContext context) => SizedBox(
    height: 80,
    width: double.infinity,
    child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
      if (controller.battleLog.isEmpty)
        Text(battleLogText(context, controller, playerName), style: const TextStyle(fontSize: 11)),
      for (final event in controller.battleLog)
        SizedBox(height: 16, width: double.infinity, child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(_battleEventText(context, controller, playerName, event),
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700,
              color: event['kind'] == 'hit' || event['kind'] == 'dot'
                ? (event['actor'] == 0 ? const Color(0xff79ffae) : const Color(0xffff7777))
                : SkillCatalog.byId(event['skillId'] as String?)?.color ?? const Color(0xffffe2a4)),
          ),
        )),
    ]),
  );
}

class OlympusBattleNotice extends StatelessWidget {
 const OlympusBattleNotice({super.key,required this.controller,required this.playerName});
 final ArenaViewController controller;final String playerName;
 @override Widget build(BuildContext context){
  final c=controller;
  final active={...c.divineActive};
  if(!c.battleStarted && c.hand?.nextBlessing?['skillId'] is String)active[0]=c.hand!.nextBlessing!['skillId'] as String;
  final rows=<Widget>[];
  for(final side in [0,1]){
   final next=c.divineNext[side],received=active[side];
   if(next==null&&received==null)continue;
   final name=side==0?c.hand?.playerName??playerName:c.hand?.opponent??context.tr('OPPONENT');
   final id=next??received!,skill=SkillCatalog.byId(id)?.localized(context);
   final messages=[if(received!=null)'${context.tr('OLYMPUS_ACTIVE')}: ${context.tr('OLYMPUS_BONUS_$received')}',if(next!=null)'${context.tr('OLYMPUS_NEXT')}: ${context.tr('OLYMPUS_BONUS_$next')}'];
   rows.add(SizedBox(width:double.infinity,child:FittedBox(fit:BoxFit.scaleDown,child:Text('$name · ${skill?.name??id}\n${messages.join(' · ')}',
    textAlign:TextAlign.center,style:TextStyle(fontSize:11,fontWeight:FontWeight.w800,color:side==0?const Color(0xff8cdbff):const Color(0xffff9999))))));
  }
  if(rows.isEmpty||c.matchFinished)return const SizedBox.shrink();
  return Container(key:const Key('olympus-battle-notice'),width:double.infinity,
   margin:const EdgeInsets.symmetric(horizontal:12,vertical:3),padding:const EdgeInsets.all(5),
   decoration:BoxDecoration(color:const Color(0xdd211b35),border:Border.all(color:const Color(0xffffd16a)),borderRadius:BorderRadius.circular(8)),
   child:Column(mainAxisSize:MainAxisSize.min,children:rows));
 }
}

class _DraftDeal extends StatefulWidget {
  const _DraftDeal({super.key,required this.index,required this.child,this.onSound});
  final int index;
  final Widget child;
  final ValueChanged<String>? onSound;
  @override
  State<_DraftDeal> createState()=>_DraftDealState();
}

class _DraftDealState extends State<_DraftDeal> with SingleTickerProviderStateMixin {
  late final AnimationController deal;
  bool sounded=false;
  @override
  void initState(){
    super.initState();
    deal=AnimationController(vsync:this,animationBehavior:AnimationBehavior.preserve,
      duration:const Duration(milliseconds:820));
    WidgetsBinding.instance.addPostFrameCallback((_){
      if(!mounted)return;
      if(MediaQuery.disableAnimationsOf(context)){
        if(widget.index==0)widget.onSound?.call('quick_swipe');
        deal.value=1;
        return;
      }
      deal.addListener(_playSound);
      deal.forward();
    });
  }
  void _playSound(){
    if(!sounded&&deal.value>=widget.index*140/820){
      sounded=true;
      widget.onSound?.call('quick_swipe');
    }
  }
  @override
  void dispose(){deal.dispose();super.dispose();}
  @override
  Widget build(BuildContext context){
    if(MediaQuery.disableAnimationsOf(context))return widget.child;
    return AnimatedBuilder(
      animation:deal,
      child:RepaintBoundary(child:widget.child),
      builder:(context,child){
        final progress=((deal.value*820-widget.index*140)/540).clamp(0.0,1.0);
        final t=Curves.easeOutCubic.transform(progress);
        return FractionalTranslation(translation:Offset((2-widget.index+.6)*(1-t),.9*(1-t)),
          child:Transform.rotate(angle:.34*(1-t),child:Transform.scale(scale:.48+.52*t,child:Opacity(opacity:t,child:child))));
      });
  }
}
