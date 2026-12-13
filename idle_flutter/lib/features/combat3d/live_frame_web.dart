import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';
import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

Future<Map<String, dynamic>>? _assetManifest;
Future<Map<String, dynamic>> _manifest() => _assetManifest ??= () async {
  final url=Uri.parse(web.document.baseURI).resolve('combat3d/optimized/manifest.json?v=20261213d');
  final response=await web.window.fetch(url.toString().toJS).toDart;
  if(!response.ok)throw StateError('Asset manifest unavailable');
  return jsonDecode((await response.text().toDart).toDart) as Map<String,dynamic>;
}();
void _preload(String id,String path){
  if(web.document.getElementById(id)!=null)return;
  final link=web.HTMLLinkElement()..id=id..rel='preload'..setAttribute('as','fetch')..crossOrigin='anonymous'
    ..href=Uri.parse(web.document.baseURI).resolve('combat3d/$path').toString();
  web.document.head?.appendChild(link);
}
void preloadCombatArena(){unawaited(() async {
  try {final m=await _manifest();_preload('kr-combat-arena-preload',m['arena']['url'] as String);}
  catch(_){_assetManifest=null;}
}());}
void preloadTeamHeroes(Iterable<String> heroes){unawaited(() async {
  try {final m=await _manifest();for(final hero in heroes.toSet()){
    final key={'athena':'atena','hades':'ade'}[hero]??hero;
    final row=m['heroes'][key];if(row!=null)_preload('kr-preload-hero-$hero',row['url'] as String);
  }}catch(_){_assetManifest=null;}
}());}

Widget onlineArena(Map<String,dynamic> prepare, Stream<Map<String,dynamic>> states, void Function(Map<String,dynamic>) send, {Map<String,dynamic>? ui, VoidCallback? onComplete, VoidCallback? onSurrender}) =>
    _Frame(key:ObjectKey(prepare),prepare:prepare,states:states,send:send,ui:ui,onComplete:onComplete,onSurrender:onSurrender);

class _Frame extends StatefulWidget {
 const _Frame({super.key,required this.prepare,required this.states,required this.send,this.ui,this.onComplete,this.onSurrender});
 final Map<String,dynamic> prepare;
 final Stream<Map<String,dynamic>> states;
 final void Function(Map<String,dynamic>) send;
 final Map<String,dynamic>? ui;
 final VoidCallback? onComplete,onSurrender;
 @override State<_Frame> createState()=>_FrameState();
}

int _activeArenaFrames=0;
class _FrameState extends State<_Frame> {
 web.HTMLIFrameElement? frame;
 late final StreamSubscription<Map<String,dynamic>> subscription;
 late final web.EventListener listener;
 @override void initState(){
  super.initState();_activeArenaFrames++;web.document.body?.classList.add('pvp-fullscreen');
  listener=((web.Event raw){
   final event=raw as web.MessageEvent;
   if(frame==null || event.origin!=web.window.location.origin || event.source!=frame!.contentWindow)return;
   final data=event.data.dartify();
   if(data is! Map || data['matchId']!=widget.prepare['matchId'] || data['round']!=widget.prepare['round'])return;
   if(data['type']=='arena_ui_ready'){_sendUi();return;}
   if(data['type']=='arena_continue'&&widget.ui?['finished']==true){widget.onComplete?.call();return;}
   if(data['type']=='arena_surrender'&&widget.ui?['finished']!=true){widget.onSurrender?.call();return;}
   if(data['type']=='scene_ready'||data['type']=='combat_ready'||data['type']=='combat_input')widget.send(Map<String,dynamic>.from(data));
  }).toJS;
  web.window.addEventListener('message',listener);
  subscription=widget.states.listen((s)=>frame?.contentWindow?.postMessage(s.jsify(),web.window.location.origin.toJS));
 }
 void _sendUi(){frame?.contentWindow?.postMessage({'type':'arena_ui','matchId':widget.prepare['matchId'],'round':widget.prepare['round'],...?widget.ui}.jsify(),web.window.location.origin.toJS);}
 @override void didUpdateWidget(covariant _Frame oldWidget){super.didUpdateWidget(oldWidget);_sendUi();}
 @override Widget build(BuildContext context)=>HtmlElementView.fromTagName(tagName:'iframe',onElementCreated:(e){
  final f=frame=e as web.HTMLIFrameElement;
  f.title='KardRune PvP 3D';
  f.setAttribute('allow','autoplay');
  f.style.background='#101b30 url(arena_loading.webp) center/cover no-repeat';
  f.style..width='100%'..height='100%'..border='0';
  final base=Uri.parse(web.document.baseURI).resolve(widget.prepare['phase']=='initiative'?'combat3d/initiative.html?v=20261213d':'combat3d/duel.html?mode=online&embedded=1&v=20261213d${Uri.base.queryParameters['pvpDiagnostics']=='1'?'&diagnostics=1':''}');
  f.src='$base#${Uri.encodeComponent(jsonEncode({...widget.prepare,'language':widget.ui?['language'],'skillNames':widget.ui?['skillNames']}))}';
 });
 @override void dispose(){
  web.window.removeEventListener('message',listener);subscription.cancel();frame?.src='about:blank';if(--_activeArenaFrames==0)web.document.body?.classList.remove('pvp-fullscreen');super.dispose();
 }
}

