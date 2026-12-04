import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart';
import '../../game/catalog.dart';
import '../../game/combat_rules.dart';
import '../../game/skill_catalog.dart';
import '../../localization/skill_localizations.dart';
import '../../services/live_pvp_socket.dart';
import '../cards/card_stat_badges.dart';

class AdventureDraft extends StatefulWidget {
  const AdventureDraft({super.key, required this.cards, required this.battle});
  final List<PvpCard> cards;
  final Widget Function(List<PvpCard>) battle;
  @override
  State<AdventureDraft> createState() => _AdventureDraftState();
}
class _AdventureDraftState extends State<AdventureDraft> {
  final random = Random();
  final team = <PvpCard>[];
  late List<PvpCard> pool;
  Timer? timer;
  int seconds = 5;
  @override
  void initState() {super.initState(); pool = [...widget.cards]..shuffle(random); arm();}
  List<PvpCard> get hand => pool.take(3).toList();
  void arm() {
    timer?.cancel();
    seconds=5;
    timer=Timer.periodic(const Duration(seconds:1), (_) {
      if(!mounted || team.length==3)return;
      if(seconds<=1){pick(hand[random.nextInt(hand.length)]);return;}
      setState(()=>seconds--);
    });
  }
  void pick(PvpCard c) {
    if(team.length==3||!hand.any((x)=>x.id==c.id))return;
    timer?.cancel();
    setState((){team.add(c);pool.removeRange(0,3);});
    if(team.length<3)arm();
  }
  void restart(){timer?.cancel();setState((){team.clear();pool=[...widget.cards]..shuffle(random);seconds=5;});arm();}
  @override
  void dispose(){timer?.cancel();super.dispose();}
  Widget card(PvpCard c) {
    final hero=KardRuneCatalog.heroes.firstWhere((h)=>h.id==c.hero);
    return CharacterCardArt(asset:hero.cardAsset(hero.stages[(c.stage-1).clamp(0,hero.stages.length-1)]),hp:CombatRules.hpForStage(c.stage),attack:c.attack,crit:c.crit,skillId:c.skillId,compact:true,imageCacheWidth:320);
  }
  Widget empty(int i)=>Container(margin:const EdgeInsets.all(4),decoration:BoxDecoration(color:const Color(0x88102135),borderRadius:BorderRadius.circular(9),border:Border.all(color:Colors.lightBlueAccent)),child:Center(child:Text('${i+1}',style:const TextStyle(color:Colors.white54,fontSize:24))));
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar:AppBar(title:const Text('Adventure · 1-1'),actions:[if(team.length==3)TextButton(onPressed:restart,child:const Text('Nuova pesca'))]),
    body:team.length==3?widget.battle(List.unmodifiable(team)):SafeArea(child:Container(
      decoration:const BoxDecoration(image:DecorationImage(image:AssetImage('assets/idle/arena/background_fight_idlearena.webp'),fit:BoxFit.cover)),
      padding:const EdgeInsets.all(10),child:Column(children:[
        const Text('GOBLIN LOOTRUNNER · 3 VS 3',style:TextStyle(color:Colors.amber,fontWeight:FontWeight.bold)),
        Expanded(flex:2,child:Row(children:List.generate(3,(i)=>Expanded(child:Container(margin:const EdgeInsets.all(4),decoration:BoxDecoration(color:const Color(0xdd231624),borderRadius:BorderRadius.circular(10),border:Border.all(color:Colors.redAccent)),child:Column(mainAxisAlignment:MainAxisAlignment.center,children:[const Icon(Icons.pets,color:Colors.redAccent),Text('Goblin ${i+1}'),const Text('300 HP')])))))),
        Text('Pesca ${team.length+1}/3 · ${seconds}s',style:const TextStyle(color:Colors.amber,fontSize:22,fontWeight:FontWeight.bold)),
        Expanded(flex:3,child:Row(children:List.generate(3,(i)=>Expanded(child:i<team.length?card(team[i]):empty(i))))),
        const Text('Scegli una carta: le altre due vengono scartate.'),
        Expanded(flex:4,child:Row(children:hand.map((c)=>Expanded(child:Column(children:[
          Expanded(child:GestureDetector(key:ValueKey('adventure-pick-${c.id}'),onTap:()=>pick(c),child:card(c))),
          TextButton(onPressed:(){final skill=SkillCatalog.byId(c.skillId)?.localized(context);if(skill!=null)showDialog<void>(context:context,builder:(ctx)=>AlertDialog(title:Text(skill.name),content:Text(skill.description),actions:[TextButton(onPressed:()=>Navigator.pop(ctx),child:const Text('OK'))]));},child:Text(SkillCatalog.byId(c.skillId)?.localized(context).name??'Skill',maxLines:2,textAlign:TextAlign.center)),
        ]))).toList())),
      ]))),
  );
}
