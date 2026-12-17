import '../../tutorial/tutorial_controller.dart';
import 'dart:convert';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../services/local_save_service.dart';
import '../../game/catalog.dart';
import '../../game/combat_rules.dart';
import '../../game/skill_catalog.dart';
import '../../localization/kr_localizations.dart';
import '../../localization/skill_localizations.dart';
import '../cards/card_stat_badges.dart';
import 'forge_video.dart';
import 'overlay_stub.dart' if (dart.library.js_interop) 'overlay_web.dart';

class ForgeScreen extends StatefulWidget {
  const ForgeScreen({
    super.key,
    this.api,
    this.uid,
    this.storage,
    required this.active,
    required this.onLogin,
    required this.onSave,
    this.accountCurrent,
    this.header,
    this.onVideoActive,
    this.tutorial,
  });
  final GuildTutorialController? tutorial;
  final Widget? header;
  final ValueChanged<bool>? onVideoActive;
  final ApiClient? api;
  final String? uid;
  final KeyValueStorage? storage;
  final bool active;
  final VoidCallback onLogin;
  final void Function(Map<String, dynamic>) onSave;
  final bool Function()? accountCurrent;
  @override
  State<ForgeScreen> createState() => _ForgeState();
}

class _ForgeState extends State<ForgeScreen> {
  Map<String, dynamic>? state, result, pending;
  String? cardId, error;
  String color = 'green', stat = 'ATK';
  bool loading = false, busy = false, animating = false;
  int cardPage = 0;
  String get pendingKey => 'idle-forge-pending-v1:${widget.uid}';
  @override
  void initState() {
    super.initState();
    try {
      final p = jsonDecode(widget.storage?.read(pendingKey) ?? 'null');
      if (p is Map) {
        pending = Map<String, dynamic>.from(p);
        cardId = p['cardId'] as String?;
        color = p['color'] as String? ?? 'green';
        stat = p['stat'] as String? ?? 'ATK';
      }
    } catch (_) {}
    if (widget.active) _load();
  }

  @override
  void didUpdateWidget(ForgeScreen old) {
    super.didUpdateWidget(old);
    if (widget.active && !old.active) _load();
  }

  List<Map<String, dynamic>> get cards => (state?['cards'] as List? ?? [])
      .map((e) => Map<String, dynamic>.from(e as Map))
      .toList();
  Map<String, dynamic>? get card =>
      cards.where((c) => c['id'] == cardId).firstOrNull;
  bool get skillLocked => card?['skillLocked'] == true ||
      KardRuneCatalog.isOlympus(cardId?.split(':').first ?? '');
  Color get forgeAccent => switch (color) {
    'red' => const Color(0xffff7964),
    'blue' => const Color(0xff70cfff),
    _ => const Color(0xff8ee5a4),
  };
  void _selectCard(String? id) {
    cardId = id;
    if (skillLocked && stat == 'SKILL') stat = 'ATK';
  }
  int get stage => int.tryParse(cardId?.split(':').last ?? '1') ?? 1;
  int get cap =>
      ((state?['caps'] as Map?)?['$stage'] as Map?)?[stat == 'ATK'
              ? 'attack'
              : 'crit']?[1]
          as int? ??
      0;
  int get current =>
      (card?[stat == 'ATK' ? 'attack' : 'crit'] as num?)?.toInt() ?? 0;
  int get quantity => ((state?['keys'] as Map?)?[color] as num?)?.toInt() ?? 0;
  bool get atCap => stat != 'SKILL' && card != null && current >= cap;
  Future<void> _load() async {
    if (widget.api == null || widget.uid == null || loading) return;
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final data = await widget.api!.get('/api/forge');
      if (!mounted || widget.accountCurrent?.call() == false) return;
      if (data['save'] is Map) widget.onSave(data);
      setState(() {
        state = data;
        if (data['pendingSkill'] is Map) {
          result = Map<String, dynamic>.from(data['pendingSkill'] as Map);
          cardId = result!['cardId'] as String;
          stat = 'SKILL';
          _clearPending();
        } else if (result?['pendingSkill'] == true) {
          result = null;
        }

        if (!cards.any((c) => c['id'] == cardId)) {
          _selectCard(cards.firstOrNull?['id'] as String?);
        }
        if (skillLocked && stat == 'SKILL' && pending == null && result == null) stat = 'ATK';
      });
    } catch (e) {
      if (mounted) {
        setState(
          () => error = e is ApiFailure && e.message.startsWith('FORGE_')
              ? e.message
              : 'FORGE_UNAVAILABLE',
        );
      }
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  void _clearPending() {
    pending = null;
    widget.storage?.write(pendingKey, 'null');
  }

  Future<void> _start() async {
    if (widget.tutorial?.active == true) return;
    if (busy ||
        widget.api == null ||
        widget.uid == null ||
        widget.accountCurrent?.call() == false) {
      return;
    }
    if (skillLocked && (stat == 'SKILL' || pending?['stat'] == 'SKILL')) return;
    if (pending == null && (card == null || quantity < 1 || atCap)) return;
    pending ??= {
      'requestId': List.generate(
        32,
        (_) => Random.secure().nextInt(16).toRadixString(16),
      ).join(),
      'cardId': cardId,
      'color': color,
      'stat': stat,
      'revision': state!['revision'],
    };
    widget.storage?.write(pendingKey, jsonEncode(pending));
    setState(() {
      busy = true;
      animating = true;
      error = null;
      result = null;
    });
    final language = KrLocaleScope.languageOf(context);
    widget.onVideoActive?.call(true);
    final playback = showGeneralDialog<void>(
      context: context,
      useRootNavigator: true,
      barrierDismissible: false,
      transitionDuration: Duration.zero,
      pageBuilder: (videoContext, _, _) => KrLocaleScope(
        language: language,
        child: PopScope(
          canPop: false,
          child: Material(
            color: Colors.black,
            child: SizedBox.expand(
              key: const Key('forge-fullscreen-video'),
              child: ForgeVideo(onDone: () => Navigator.of(videoContext).pop()),
            ),
          ),
        ),
      ),
    );
    try {
      final response = await widget.api!.post('/api/forge', pending);
      if (!mounted || widget.accountCurrent?.call() == false) return;
      widget.onSave(response);
      setState(() {
        result = Map<String, dynamic>.from(response['result'] as Map);
        stat = pending!['stat'] as String;
        state = response;
        _clearPending();
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          animating = false;
          error = e is ApiFailure && e.message.startsWith('FORGE_')
              ? e.message
              : 'FORGE_RETRY';
          if (e is ApiFailure && [400, 403, 413, 422].contains(e.statusCode)) {
            _clearPending();
          }
        });
      }
    } finally {
      await playback;
      widget.onVideoActive?.call(false);
      if (mounted) {
        setState(() {
          busy = false;
          animating = false;
        });
      }
    }
  }

  Future<void> _decideSkill(bool accept) async {
    if (busy ||
        result?['pendingSkill'] != true ||
        widget.accountCurrent?.call() == false) {
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final response = await widget.api!.post('/api/forge', {
        'action': 'decision',
        'requestId': result!['requestId'],
        'accept': accept,
        'revision': state!['revision'],
      });
      if (!mounted || widget.accountCurrent?.call() == false) return;
      widget.onSave(response);
      setState(() {
        state = response;
        result = null;
      });
    } catch (e) {
      if (mounted) {
        setState(
          () => error = e is ApiFailure && e.message.startsWith('FORGE_')
              ? e.message
              : 'FORGE_RETRY',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  String skillName(dynamic id) =>
      SkillCatalog.byId(id as String?)?.localized(context).name ?? '—';
  Widget art(Map<String, dynamic> c, double height, {bool upgrade = false}) {
    final parts = (c['id'] as String).split(':'),
        hero = KardRuneCatalog.heroes.firstWhere((h) => h.id == parts.first);
    return SizedBox(
      key: upgrade ? const Key('forge-upgrade-card') : null,
      height: height,
      width: height * .75,
      child: FittedBox(
        fit: BoxFit.contain,
        child: SizedBox(
          width: 180,
          height: 240,
          child: Stack(
            children: [
              CharacterCardArt(
                asset: hero.cardAsset(hero.stages[int.parse(parts.last) - 1]),
                hp: CombatRules.hpForStage(int.parse(parts.last)),
                attack: c['attack'] as int,
                crit: c['crit'] as int,
                skillId: c['skillId'] as String?,
              ),
              if (upgrade)
                Positioned(
                  left: stat == 'ATK'
                      ? 4
                      : stat == 'CRT'
                      ? 76
                      : 76,
                  top: stat == 'SKILL' ? 176 : 32,
                  child: const Icon(
                    Icons.arrow_upward,
                    color: Colors.greenAccent,
                    size: 26,
                    shadows: [Shadow(color: Colors.black, blurRadius: 5)],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget keyArt(String c, double size) => Image.asset(
    'assets/idle/forge/key_$c.webp',
    width: size,
    height: size,
    fit: BoxFit.contain,
    cacheWidth: 256,
  );
  Widget slot(Widget child) => AnimatedContainer(
    duration: const Duration(milliseconds: 220),
    padding: const EdgeInsets.all(8),
    decoration: BoxDecoration(
      gradient: const LinearGradient(
        begin: Alignment.topLeft, end: Alignment.bottomRight,
        colors: [Color(0xe62b2632), Color(0xe6101825)],
      ),
      border: Border.all(color: forgeAccent.withValues(alpha: .8), width: 1.5),
      boxShadow: [BoxShadow(color: forgeAccent.withValues(alpha: .18), blurRadius: 12)],
      borderRadius: BorderRadius.circular(14),
    ),
    child: child,
  );
  void _odds() {
    final skill = SkillCatalog.byId(card?['skillId'] as String?);
    final text = skill?.localized(context);
    final language = context.krLanguage;
    final n = stage;
    showDialog<void>(
      context: context,
      builder: (route) => KrLocaleScope(
        language: language,
        child: Builder(builder: (c) => AlertDialog(
          insetPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
          title: Row(children: [
            Expanded(child: Text(c.tr('SKILL'))),
            IconButton(
              tooltip: c.tr('CLOSE'),
              onPressed: () => Navigator.pop(route),
              icon: const Icon(Icons.close),
            ),
          ]),
          content: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (skill != null && text != null) ...[
                  Text(text.name, style: TextStyle(color: skill.color,
                      fontWeight: FontWeight.bold, fontSize: 19)),
                  Text(c.tr(skill.rarity.toUpperCase()), style: TextStyle(color: skill.color)),
                  const SizedBox(height: 8),
                  Text(text.description, key: const Key('forge-skill-description')),
                  const SizedBox(height: 6),
                  Text('${text.trigger} · ${text.limit}'),
                  const Divider(height: 24),
                ],
                if (!skillLocked) ...[
                  Text(c.tr('FORGE_SKILL_INFO')),
                  const SizedBox(height: 8),
                  for (var i = 0; i < 6; i++)
                    Text('${c.tr(SkillCatalog.rarities[i].toUpperCase())}: ${SkillCatalog.weights[n]![i] / 10}%'),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(route),
              child: Text(c.tr('CLOSE')),
            ),
          ],
        )),
      ),
    );
  }

  void _skillInfo() {
    final language = context.krLanguage;
    final current = SkillCatalog.byId(result?['before']['skillId'] as String?);
    final proposed = SkillCatalog.byId(result?['after']['skillId'] as String?);
    showDialog<void>(
      context: context,
      builder: (dialogContext) => KrLocaleScope(
        language: language,
        child: Builder(
          builder: (c) => AlertDialog(
            backgroundColor: const Color(0xff132032),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: const BorderSide(color: Color(0xffe6ba68)),
            ),
            title: Text(c.tr('SKILL')),
            content: SizedBox(
              width: 400,
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final entry in [
                      ('FORGE_CURRENT_SKILL', current),
                      ('FORGE_PROPOSED_SKILL', proposed),
                    ])
                      if (entry.$2 case final skill?)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 14),
                          child: Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: skill.color.withValues(alpha: .1),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: skill.color),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  c.tr(entry.$1),
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: Colors.white70,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  skill.localized(c).name,
                                  style: TextStyle(
                                    fontSize: 20,
                                    fontWeight: FontWeight.bold,
                                    color: skill.color,
                                  ),
                                ),
                                Text(
                                  c.tr(skill.rarity.toUpperCase()),
                                  style: TextStyle(
                                    fontWeight: FontWeight.bold,
                                    color: skill.color,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  skill.localized(c).description,
                                  style: const TextStyle(fontSize: 16),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  '${skill.localized(c).trigger} · ${skill.localized(c).limit}',
                                  style: const TextStyle(
                                    color: Colors.white70,
                                    fontSize: 13,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                  ],
                ),
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(dialogContext).pop(),
                child: Text(c.tr('CLOSE')),
              ),
            ],
          ),
        ),
      ),
    );
  }

  bool get locked => busy || pending != null || result != null;
  Widget pickCard(Map<String, dynamic> c, double height) => GestureDetector(
    onTap: locked ? null : () => setState(() => _selectCard(c['id'] as String)),
    child: LongPressDraggable<String>(
      data: c['id'] as String,
      maxSimultaneousDrags: locked ? 0 : 1,
      feedback: Material(color: Colors.transparent, child: art(c, 130)),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(10),
          color: cardId == c['id'] ? const Color(0x55090c13) : Colors.transparent,
        ),
        child: AnimatedScale(
          scale: cardId == c['id'] ? 1.0 : .86,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
          child: art(c, height),
        ),
      ),
    ),
  );
  Widget outcome() {
    final before = result!['before'] as Map, after = result!['after'] as Map;
    final success = result!['success'] == true;
    final displayed = <String, dynamic>{
      'id': cardId,
      'attack': after['attack'],
      'crit': after['crit'],
      'skillId': after['skillId'],
    };
    const gold = Color(0xffedb665);
    const ivory = Color(0xffffebc4);
    final accent = success ? const Color(0xff81f4ca) : const Color(0xffff9783);
    final primary = FilledButton.styleFrom(
      foregroundColor: const Color(0xff422015),
      backgroundColor: gold,
      side: const BorderSide(color: ivory),
      shape: const BeveledRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(12))),
      padding: const EdgeInsets.symmetric(horizontal: 12),
      minimumSize: const Size(0, 44),
    );
    Widget line(IconData icon, String label, String old, String next) {
      final changed = old != next;
      Widget cell(String value, Color color) => Expanded(
        flex: 3,
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(value, style: TextStyle(color: color, fontSize: 16, fontWeight: FontWeight.w600)),
        ),
      );
      return SizedBox(height: 25, child: Row(children: [
        Icon(icon, size: 16, color: gold),
        const SizedBox(width: 4),
        Expanded(flex: 2, child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft,
          child: Text(label, style: const TextStyle(color: ivory, fontSize: 12)))),
        cell(old, ivory),
        Icon(changed ? Icons.double_arrow : Icons.arrow_forward, size: 16,
          color: changed ? gold : const Color(0xffb49a86)),
        cell(next, changed ? const Color(0xff81f4ca) : ivory),
      ]));
    }
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Column(
        children: [
          TweenAnimationBuilder<double>(
            tween: Tween(begin: .85, end: 1),
            duration: const Duration(milliseconds: 350),
            curve: Curves.easeOutCubic,
            builder: (context, scale, child) => Transform.scale(scale: scale, child: child),
            child: SizedBox(height: 42, child: FittedBox(fit: BoxFit.scaleDown,
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(success ? Icons.auto_awesome : Icons.shield_outlined, color: accent),
                const SizedBox(width: 8),
                Text(context.tr(success ? 'FORGE_SUCCESS' : 'FORGE_FAILED'),
                  style: TextStyle(fontSize: 26, fontWeight: FontWeight.bold, color: accent,
                    shadows: const [Shadow(blurRadius: 6, color: Colors.black)])),
              ]),
            )),
          ),
          Expanded(child: LayoutBuilder(builder: (c, b) => DecoratedBox(
            decoration: BoxDecoration(gradient: RadialGradient(
              colors: [accent.withValues(alpha: .28), Colors.transparent])),
            child: Center(child: art(displayed, max(0.0, min(b.maxHeight - 8, b.maxWidth / .75)))),
          ))),
          Container(
            margin: const EdgeInsets.only(top: 6),
            padding: const EdgeInsets.fromLTRB(12, 6, 12, 8),
            decoration: BoxDecoration(
              gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight,
                colors: [Color(0xf24a2d22), Color(0xf21e161b)]),
              border: Border.all(color: gold),
              borderRadius: BorderRadius.circular(7),
            ),
            child: Column(children: [
              Row(children: [
                const Expanded(child: Divider(color: gold)),
                const SizedBox(width: 8),
                Flexible(flex: 4, child: FittedBox(fit: BoxFit.scaleDown,
                  child: Text('${context.tr('BEFORE')}  ◆  ${context.tr('AFTER')}',
                    style: const TextStyle(color: gold, fontWeight: FontWeight.bold)))),
                const SizedBox(width: 8),
                const Expanded(child: Divider(color: gold)),
              ]),
              line(Icons.flash_on, context.tr('ATK'), "${before['attack']}", "${after['attack']}"),
              line(Icons.gps_fixed, context.tr('CRT'), "${before['crit']}%", "${after['crit']}%"),
              if (!skillLocked) line(Icons.auto_awesome, context.tr('SKILL'),
                skillName(before['skillId']), skillName(after['skillId'])),
            ]),
          ),
          if (result?['pendingSkill'] == true)
            SizedBox(
              height: 36,
              child: TextButton.icon(
                key: const Key('forge-skill-info'),
                onPressed: _skillInfo,
                icon: const Icon(Icons.info_outline, size: 18),
                label: Text(context.tr('INFO')),
              ),
            ),
          const SizedBox(height: 10),
          if (result?['pendingSkill'] == true)
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    key: const Key('forge-reject'),
                    style: OutlinedButton.styleFrom(foregroundColor: ivory, backgroundColor: const Color(0xcc291c1c), side: const BorderSide(color: gold), minimumSize: const Size(0, 44)),
                    onPressed: busy ? null : () => _decideSkill(false),
                    child: Text(context.tr('FORGE_REJECT')),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: FilledButton(
                    key: const Key('forge-accept'),
                    style: primary,
                    onPressed: busy ? null : () => _decideSkill(true),
                    child: Text(context.tr('FORGE_ACCEPT')),
                  ),
                ),
              ],
            )
          else
            SizedBox(width: double.infinity, child: FilledButton(
              style: primary,
              onPressed: () => setState(() => result = null),
              child: Text(context.tr('CONFIRM')),
            )),
        ],
      ),
    );
  }

  Map<String,dynamic> _overlayData(){
    final items=<Map<String,dynamic>>[];
    for(final c in cards){
      final parts=(c['id'] as String).split(':');
      final h=KardRuneCatalog.heroes.firstWhere((h)=>h.id==parts.first);
      final n=int.parse(parts.last);
      items.add({'id':c['id'],'hero':h.id,'stage':n,'art':h.cardAsset(h.stages[n-1]),
        'attack':c['attack'],'crit':c['crit'],'hp':CombatRules.hpForStage(n),'skill':skillName(c['skillId'])});
    }
    return {
      'lang':context.krLanguage.code,'cards':items,'id':cardId,'color':color,'stat':stat,
      'keys':state?['keys'],'chance':(state?['chances'] as Map?)?[color]??0,
      'cap':cap,'current':current,'locked':locked||loading,'fixed':skillLocked,
      'refresh':!busy&&!loading,'start':!busy&&!loading&&result==null&&(pending!=null||
        (card!=null&&quantity>0&&!atCap&&!(skillLocked&&stat=='SKILL'))),
      'button':context.tr(pending!=null?'RETRY':'START'),
      'labels':{for(final k in ['FORGE','FORGE_CHANCE','FORGE_CAP','FORGE_COST','SKILL','INFO','ATK','CRT','BEFORE','AFTER']) k:context.tr(k)},
    };
  }

  void _overlayAction(String msg){
    if(!widget.active||loading||busy||widget.tutorial?.active==true)return;
    if(msg=='refresh'){_load();return;}
    if(msg=='enhance'){if(result==null)_start();return;}
    if(locked)return;
    if(msg=='info'){_odds();return;}
    if(['green','blue','red'].contains(msg)){setState(()=>color=msg);return;}
    if(['ATK','CRT',if(!skillLocked)'SKILL'].contains(msg)){setState(()=>stat=msg);return;}
    if(cards.any((c)=>c['id']==msg))setState(()=>_selectCard(msg));
  }

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      ImageFiltered(
        imageFilter: ui.ImageFilter.blur(sigmaX: 2, sigmaY: 2),
        child: Image.asset(
          'assets/idle/forge/background.webp',
          fit: BoxFit.cover,
          cacheWidth: 1080,
        ),
      ),
      const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(
        begin: Alignment.topCenter, end: Alignment.bottomCenter,
        colors: [Color(0x99100b15), Color(0x331b1110), Color(0xdd0b101a)],
      ))),
      SafeArea(
        bottom: false,
        child: Column(
          children: [
            if (widget.header != null) widget.header!,
            Expanded(
              child: widget.uid == null
                  ? Center(
                      child: FilledButton(
                        onPressed: widget.onLogin,
                        child: Text(context.tr('CLAN_LOGIN')),
                      ),
                    )
                  : result != null && !animating
                  ? outcome()
                  : (error == null && widget.active
                      ? forgeOverlay(_overlayData, _overlayAction, widget.tutorial)
                      : null) ?? LayoutBuilder(
                      builder: (context, bounds) => Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 10),
                        child: Column(
                          children: [
                            SizedBox(
                              height: 36,
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      key: widget.tutorial?.targets.anchor('forge.title'),
                                      context.tr('FORGE'),
                                      style: const TextStyle(
                                        fontSize: 22,
                                        color: Color(0xffffdf99),
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                  ),
                                  IconButton(
                                    onPressed: busy ? null : _load,
                                    icon: const Icon(Icons.refresh),
                                    padding: EdgeInsets.zero,
                                  ),
                                ],
                              ),
                            ),
                            SizedBox(
                              height: 3,
                              child: loading || busy
                                  ? const LinearProgressIndicator()
                                  : null,
                            ),
                            Expanded(
                              flex: 5,
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: SizedBox(
                                  width: bounds.maxWidth - 20,
                                  child: Column(
                                    children: [
                                      Row(
                                        mainAxisAlignment:
                                            MainAxisAlignment.spaceEvenly,
                                        children: [
                                          DragTarget<String>(
                                            onWillAcceptWithDetails: (d) =>
                                                !locked &&
                                                cards.any(
                                                  (c) => c['id'] == d.data,
                                                ),
                                            onAcceptWithDetails: (d) =>
                                                setState(() => _selectCard(d.data)),
                                            builder: (c, a, r) => slot(
                                              card == null
                                                  ? const SizedBox(
                                                      width: 90,
                                                      height: 120,
                                                      child: Icon(
                                                        Icons.style_outlined,
                                                      ),
                                                    )
                                                  : art(
                                                      card!,
                                                      155,
                                                      upgrade: true,
                                                    ),
                                            ),
                                          ),
                                          DragTarget<String>(
                                            onWillAcceptWithDetails: (d) =>
                                                !locked &&
                                                [
                                                  'green',
                                                  'blue',
                                                  'red',
                                                ].contains(d.data),
                                            onAcceptWithDetails: (d) =>
                                                setState(() => color = d.data),
                                            builder: (c, a, r) =>
                                                slot(keyArt(color, 45)),
                                          ),
                                          Column(
                                            children: [
                                              for (final c in [
                                                'green',
                                                'blue',
                                                'red',
                                              ])
                                                GestureDetector(
                                                  onTap: locked
                                                      ? null
                                                      : () => setState(
                                                          () => color = c,
                                                        ),
                                                  child: LongPressDraggable<String>(
                                                    data: c,
                                                    maxSimultaneousDrags: locked
                                                        ? 0
                                                        : 1,
                                                    feedback: Material(
                                                      color: Colors.transparent,
                                                      child: keyArt(c, 70),
                                                    ),
                                                    child: Container(
                                                      decoration: BoxDecoration(
                                                        border: Border.all(
                                                          color: color == c
                                                              ? Colors.amber
                                                              : Colors
                                                                    .transparent,
                                                        ),
                                                      ),
                                                      child: Row(
                                                        children: [
                                                          keyArt(c, 42),
                                                          Text(
                                                            '${(state?['keys'] as Map?)?[c] ?? 0}',
                                                          ),
                                                        ],
                                                      ),
                                                    ),
                                                  ),
                                                ),
                                            ],
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 12),
                                      Wrap(
                                        key: widget.tutorial?.targets.anchor('forge.tabs'),
                                        spacing: 4,
                                        children: [
                                          for (final s in [
                                            'ATK',
                                            'CRT',
                                            if (!skillLocked) 'SKILL',
                                          ])
                                            ChoiceChip(
                                              key: widget.tutorial?.targets.anchor('forge.${s == 'CRT' ? 'crit' : s.toLowerCase()}'),
                                              label: Text(context.tr(s)),
                                              avatar: Icon(s == 'ATK' ? Icons.flash_on : s == 'CRT' ? Icons.gps_fixed : Icons.auto_awesome, size: 16),
                                              selectedColor: const Color(0xff795326),
                                              selected: stat == s,
                                              onSelected: locked || (skillLocked && s == 'SKILL')
                                                  ? null
                                                  : (_) => setState(
                                                      () => stat = s,
                                                    ),
                                            ),
                                        ],
                                      ),
                                      if (skillLocked)
                                        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                                          const Icon(Icons.lock_outline, size: 14, color: Colors.amber),
                                          const SizedBox(width: 5),
                                          Text(skillName(card?['skillId']), style: const TextStyle(color: Colors.amber, fontSize: 12)),
                                        ]),
                                      Text(
                                        key: widget.tutorial?.targets.anchor('forge.rate'),
                                        '${context.tr('FORGE_CHANCE')}: ${(state?['chances'] as Map?)?[color] ?? 0}%',
                                        style: const TextStyle(
                                          color: Colors.amber,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                      Padding(
                                        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 4),
                                        child: TweenAnimationBuilder<double>(
                                          tween: Tween(end: ((state?['chances'] as Map?)?[color] as num? ?? 0).toDouble() / 100),
                                          duration: const Duration(milliseconds: 250),
                                          builder: (context, value, _) => LinearProgressIndicator(value: value, color: forgeAccent, backgroundColor: const Color(0xff302a30), borderRadius: BorderRadius.circular(6)),
                                        ),
                                      ),
                                      SizedBox(
                                        height: 48,
                                        child: Center(
                                          child: stat == 'SKILL' && !skillLocked
                                              ? TextButton(
                                                  onPressed: _odds,
                                                  child: Text(
                                                    context.tr('INFO'),
                                                  ),
                                                )
                                              : Text(
                                                  card == null
                                                      ? ''
                                                      : '$stat $current / $cap · ${atCap ? context.tr('FORGE_CAP') : '+1–${min(stat == 'ATK' ? 5 : 2, cap - current)}${stat == 'CRT' ? '%' : ''}'}',
                                                  textAlign: TextAlign.center,
                                                ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                            SizedBox(
                              height: 32,
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  IconButton(
                                    key: const Key('forge-prev'),
                                    onPressed: cardPage > 0
                                        ? () => setState(() => cardPage--)
                                        : null,
                                    icon: const Icon(Icons.chevron_left),
                                    padding: EdgeInsets.zero,
                                  ),
                                  Text(
                                    '${min(cardPage + 1, max(1, (cards.length / 4).ceil()))} / ${max(1, (cards.length / 4).ceil())}',
                                  ),
                                  IconButton(
                                    key: const Key('forge-next'),
                                    onPressed: (cardPage + 1) * 4 < cards.length
                                        ? () => setState(() => cardPage++)
                                        : null,
                                    icon: const Icon(Icons.chevron_right),
                                    padding: EdgeInsets.zero,
                                  ),
                                ],
                              ),
                            ),
                            Expanded(
                              flex: 4,
                              child: LayoutBuilder(
                                builder: (c, b) => Container(
                                  key: widget.tutorial?.targets.anchor('forge.carousel'),
                                  decoration: BoxDecoration(
                                    color: const Color(0x99132032),
                                    borderRadius: BorderRadius.circular(12),
                                    border: Border.all(
                                      color: const Color(0x66e6ba68),
                                    ),
                                  ),
                                  child: GridView.count(
                                    key: const Key('forge-card-grid'),
                                    padding: EdgeInsets.zero,
                                    crossAxisCount: 2,
                                    physics:
                                        const NeverScrollableScrollPhysics(),
                                    mainAxisExtent: (b.maxHeight - 2) / 2,
                                    children: [
                                      for (final c
                                          in cards.skip(cardPage * 4).take(4))
                                        pickCard(
                                          c,
                                          max(20, b.maxHeight / 2 - 4),
                                        ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                            SizedBox(
                              height: 42,
                              width: double.infinity,
                              child: FilledButton(
                                key: const Key('forge-start'),
                                onPressed:
                                    busy ||
                                        loading ||
                                        result != null ||
                                        pending == null &&
                                            (card == null ||
                                                quantity < 1 ||
                                                atCap || (skillLocked && stat == 'SKILL'))
                                    ? null
                                    : _start,
                                child: Text(
                                  context.tr(
                                    pending != null ? 'RETRY' : 'START',
                                  ),
                                ),
                              ),
                            ),
                            SizedBox(
                              key: widget.tutorial?.targets.anchor('forge.cost'),
                              height: 28,
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: Text(
                                  context.tr('FORGE_COST'),
                                  style: const TextStyle(fontSize: 11),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
            ),
          ],
        ),
      ),
      if (error != null && !animating)
        Center(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: slot(
              Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(context.tr(error!), textAlign: TextAlign.center),
                  TextButton(
                    onPressed: busy
                        ? null
                        : pending != null
                        ? _start
                        : _load,
                    child: Text(context.tr('RETRY')),
                  ),
                ],
              ),
            ),
          ),
        ),
    ],
  );
}
