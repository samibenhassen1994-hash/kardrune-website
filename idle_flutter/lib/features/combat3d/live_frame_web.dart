import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';
import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

void preloadCombatArena() {
  const id='kr-combat-arena-preload';
  if(web.document.getElementById(id)!=null)return;
  final link=web.HTMLLinkElement()
    ..id=id
    ..rel='preload'
    ..setAttribute('as','fetch')
    ..crossOrigin='anonymous'
    ..href=Uri.parse(web.document.baseURI).resolve('combat3d/RoyalArena.glb').toString();
  web.document.head?.appendChild(link);
}

void preloadTeamHeroes(Iterable<String> heroes){
 const assets={'sam':'SamCombat.glb?v=20261127-new','lira':'Lira.glb','rhea':'Rhea.glb','dren':'Dren.glb','tor':'Tor.glb','aria':'Aria.glb','kael':'Kael.glb','neris':'Neris.glb','nyra':'Nyra.glb','zeus':'ZeusCombat.glb','poseidon':'Poseidon.glb','hades':'Hades.glb','athena':'Athena.glb','ares':'Ares.glb?v=60fps','apollo':'Apollo.glb'};
 for(final hero in heroes.toSet()){
  final path=assets[hero],id='kr-preload-hero-$hero';
  if(path==null||web.document.getElementById(id)!=null)continue;
  final link=web.HTMLLinkElement()..id=id..rel='preload'..setAttribute('as','fetch')..crossOrigin='anonymous'
    ..href=Uri.parse(web.document.baseURI).resolve('combat3d/$path').toString();
  web.document.head?.appendChild(link);
 }
}

Widget onlineArena(Map<String,dynamic> prepare, Stream<Map<String,dynamic>> states, void Function(Map<String,dynamic>) send) =>
    _Frame(key:ObjectKey(prepare),prepare:prepare,states:states,send:send);

class _Frame extends StatefulWidget {
 const _Frame({super.key,required this.prepare,required this.states,required this.send});
 final Map<String,dynamic> prepare;
 final Stream<Map<String,dynamic>> states;
 final void Function(Map<String,dynamic>) send;
 @override State<_Frame> createState()=>_FrameState();
}

class _FrameState extends State<_Frame> {
 web.HTMLIFrameElement? frame;
 late final StreamSubscription<Map<String,dynamic>> subscription;
 late final web.EventListener listener;
 @override void initState(){
  super.initState();
  listener=((web.Event raw){
   final event=raw as web.MessageEvent;
   if(frame==null || event.origin!=web.window.location.origin || event.source!=frame!.contentWindow)return;
   final data=event.data.dartify();
   if(data is! Map || data['matchId']!=widget.prepare['matchId'] || data['round']!=widget.prepare['round'])return;
   if(data['type']=='combat_ready'||data['type']=='combat_input')widget.send(Map<String,dynamic>.from(data));
  }).toJS;
  web.window.addEventListener('message',listener);
  subscription=widget.states.listen((s)=>frame?.contentWindow?.postMessage(s.jsify(),web.window.location.origin.toJS));
 }
 @override Widget build(BuildContext context)=>HtmlElementView.fromTagName(tagName:'iframe',onElementCreated:(e){
  final f=frame=e as web.HTMLIFrameElement;
  f.title='KardRune PvP 3D';
  f.style..width='100%'..height='100%'..border='0';
  final base=Uri.parse(web.document.baseURI).resolve(widget.prepare['phase']=='initiative'?'combat3d/initiative.html':'combat3d/duel.html?mode=online&embedded=1');
  f.src='$base#${Uri.encodeComponent(jsonEncode(widget.prepare))}';
 });
 @override void dispose(){
  web.window.removeEventListener('message',listener);subscription.cancel();frame?.src='about:blank';super.dispose();
 }
}
