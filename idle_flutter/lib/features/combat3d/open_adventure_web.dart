import 'dart:js_interop';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

import '../../services/live_pvp_socket.dart';
import 'adventure_quota.dart';
import '../../game/catalog.dart';
import '../../game/combat_rules.dart';
import '../../game/skill_catalog.dart';
import '../../localization/kr_localizations.dart';
import '../../localization/skill_localizations.dart';

const bool adventureAvailable = true;
void openAdventure(
  BuildContext context,
  List<PvpCard> cards, {
  Future<Map<String, dynamic>> Function()? ticket,
  Future<Map<String, dynamic>> Function()? quota,
  bool reducedMotion = false,
  ValueChanged<bool>? onWorldActive,
  VoidCallback? onReturn,
}) {
  final lang = context.krLanguage.code;
  final skillNames = {
    for (final skill in SkillCatalog.skills)
      skill.id: skill.localized(context).name,
  };
  final title =
      const {
        'it': 'Avventura · Scegli un campione',
        'es': 'Aventura · Elige un campeón',
        'de': 'Abenteuer · Held wählen',
        'ja': '冒険 · 英雄を選択',
        'ko': '모험 · 영웅 선택',
        'zh': '冒险 · 选择英雄',
      }[lang] ??
      'Adventure · Choose a champion';

  final info =
      const {
        'it': 'Rovine nel bosco · 60 × 60 m · 10 min · 12 giocatori · Liv. 1–10\n6 forzieri · Estrazione a sud (3 s) · Se muori perdi il bottino.\nPvP nel cerchio centrale · +50 Shards per rivale per stanza · Gruppo protetto',
        'es': 'Ruinas · 60 × 60 m · 10 min · 12 jugadores · Nv. 1–10\n6 cofres · Salida sur (3 s) · Al morir pierdes el botín.\nJcJ central · +50 Shards por rival por sala · Grupo protegido',
        'de': 'Waldruinen · 60 × 60 m · 10 Min · 12 Spieler · Stufe 1–10\n6 Truhen · Ausgang Süd (3 s) · Tod kostet Beute.\nPvP im Zentrum · +50 Shards je Gegner und Raum · Gruppenschutz',
        'ja': '森の遺跡 · 60 × 60 m · 10分 · 12人 · Lv 1–10\n宝箱6個 · 南で脱出 (3秒) · 死亡で戦利品消失\n中央PvP · 部屋ごとに敵1人につき+50 Shards · 味方攻撃なし',
        'ko': '숲 유적 · 60 × 60 m · 10분 · 12명 · 레벨 1–10\n상자 6개 · 남쪽 탈출 (3초) · 사망 시 전리품 소실\n중앙 PvP · 방마다 상대별 +50 Shards · 파티 보호',
        'zh': '森林遗迹 · 60 × 60 m · 10分钟 · 12人 · 等级 1–10\n6个宝箱 · 南边撤离 (3秒) · 死亡丢失战利品\n中央 PvP · 每房每位对手 +50 Shards · 队友免伤',
      }[lang] ??
      'Forest ruins · 60 × 60 m · 10 min · 12 players · Lv 1–10\n6 chests · South exit (3 s) · Death loses loot.\nCentral PvP · +50 Shards per rival per room · Party protected';
  final options = [
    for (final c in cards)
      (() {
        final hero = KardRuneCatalog.heroes.firstWhere((h) => h.id == c.hero);
        return <String, dynamic>{
          'id': c.id,
          'hero': c.hero,
          'name': hero.name,
          'stage': c.stage,
          'art': hero.cardAsset(
            hero.stages[(c.stage - 1).clamp(0, hero.stages.length - 1)],
          ),
          'attack': c.attack,
          'crit': c.crit,
          'hp': CombatRules.hpForStage(c.stage),
          'skill':
              SkillCatalog.byId(c.skillId)?.localized(context).name ??
              c.skillId ??
              '—',
        };
      })(),
  ];
  Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (menu) => Scaffold(
        backgroundColor: const Color(0xff102338),
        body: SafeArea(
          child: _ChampionPicker(
            data: {
              'cards': options,
              'lang': lang,
              'info': info.replaceAll('Shards', context.tr('Shards')),
              'title': title,
              'reduced': reducedMotion,
              'labels':
                  AdventureQuotaState.labels[lang] ??
                  AdventureQuotaState.labels['en'],
            },
            quota: quota,
            enter: (id) async {
              final index = cards.indexWhere((c) => c.id == id);
              if (index < 0) return;
              final connection = await ticket?.call();
              if (!menu.mounted || ModalRoute.of(menu)?.isCurrent != true) {
                return;
              }
              onWorldActive?.call(true);
              try {
                await Navigator.of(menu).push(
                  MaterialPageRoute<void>(
                    builder: (_) => Scaffold(
                      backgroundColor: const Color(0xff0a1724),
                      body: _Adventure(
                        team: [cards[index]],
                        skillNames: skillNames,
                        skill: options[index]['skill'] as String,
                        connection: connection,
                        language: lang,
                        reducedMotion: reducedMotion,
                      ),
                    ),
                  ),
                );
              } finally {
                onWorldActive?.call(false);
              }
              if (connection?['ticket'] != null) onReturn?.call();
            },
          ),
        ),
      ),
    ),
  );
}

class _ChampionPicker extends StatefulWidget {
  const _ChampionPicker({required this.data, required this.enter, this.quota});
  final Map<String, dynamic> data;
  final Future<void> Function(String) enter;
  final Future<Map<String, dynamic>> Function()? quota;
  @override
  State<_ChampionPicker> createState() => _ChampionPickerState();
}

class _ChampionPickerState extends State<_ChampionPicker> {
  web.HTMLIFrameElement? frame;
  bool busy = false, loadingQuota = false;
  void send(String type, [Object? payload]) {
    if (!mounted) return;
    frame?.contentWindow?.postMessage(
      {'type': type, 'payload': payload}.jsify(),
      web.window.location.origin.toJS,
    );
  }

  Future<void> refresh() async {
    if (loadingQuota) return;
    loadingQuota = true;
    try {
      final q = await widget.quota?.call();
      send(
        'quota',
        q == null || q['practice'] == true
            ? {'practice': true}
            : {
                'remaining': q['remaining'],
                'resetAt': q['resetAt'],
                'now': q['now'],
              },
      );
    } catch (_) {
      send('quota', {'error': true});
    } finally {
      loadingQuota = false;
    }
  }

  late final JSFunction listener = ((web.Event raw) {
    final e = raw as web.MessageEvent;
    if (!mounted ||
        frame == null ||
        e.origin != web.window.location.origin ||
        e.source != frame!.contentWindow ||
        busy ||
        ModalRoute.of(context)?.isCurrent != true) {
      return;
    }
    final msg = e.data.dartify();
    if (msg == 'ready') {
      send('init', widget.data);
      refresh();
    }
    if (msg == 'quota') refresh();
    if (msg == 'back') Navigator.of(context).pop();
    if (msg is String && msg.startsWith('enter:')) enter(msg.substring(6));
  }).toJS;
  Future<void> enter(String id) async {
    busy = true;
    try {
      await widget.enter(id);
      send('resume');
      if (mounted) refresh();
    } catch (_) {
      send('offline');
    } finally {
      busy = false;
    }
  }

  @override
  void initState() {
    super.initState();
    web.window.addEventListener('message', listener);
  }

  @override
  Widget build(BuildContext context) => HtmlElementView.fromTagName(
    tagName: 'iframe',
    onElementCreated: (e) {
      final f = frame = e as web.HTMLIFrameElement;
      f.setAttribute('allow','autoplay');
      f.title = widget.data['title'] as String;
      f.style
        ..border = '0'
        ..width = '100%'
        ..height = '100%';
      f.src = Uri.parse(web.document.baseURI)
          .resolve('combat3d/champion.html?v=26')
          .toString();
    },
  );
  @override
  void dispose() {
    web.window.removeEventListener('message', listener);
    frame?.src = 'about:blank';
    frame = null;
    super.dispose();
  }
}

class _Adventure extends StatefulWidget {
  const _Adventure({
    required this.team,
    required this.skill,
    required this.skillNames,
    this.connection,
    this.language,
    this.reducedMotion = false,
  });
  final Map<String, dynamic>? connection;
  final String? language;
  final bool reducedMotion;
  final String skill;
  final Map<String, String> skillNames;
  final List<PvpCard> team;
  @override
  State<_Adventure> createState() => _AdventureState();
}

class _AdventureState extends State<_Adventure> {
  web.HTMLIFrameElement? _frame;
  bool _leaving = false;
  late final JSFunction _exit = ((web.Event raw) {
    final event = raw as web.MessageEvent;
    if (!mounted ||
        _leaving ||
        _frame == null ||
        event.origin != web.window.location.origin ||
        event.source != _frame!.contentWindow ||
        event.data.dartify() != 'territory-exit' ||
        ModalRoute.of(context)?.isCurrent != true) {
      return;
    }
    _leaving = true;
    Navigator.of(context).pop();
  }).toJS;

  @override
  void initState() {
    super.initState();
    web.document.body?.classList.add('adventure-active');
    web.window.addEventListener('message', _exit);
  }

  @override
  Widget build(BuildContext context) => HtmlElementView.fromTagName(
    tagName: 'iframe',
    onElementCreated: (element) {
      final frame = _frame = element as web.HTMLIFrameElement;
      frame.title = 'KardRune · ${context.tr('Adventure')}';
      final cards = widget.team
          .map(
            (c) => {
              'id': c.id,
              'hero': c.hero,
              'stage': c.stage,
              'attack': c.attack,
              'crit': c.crit,
              'skillId': c.skillId,
            },
          )
          .toList();

      final url = Uri.parse(web.document.baseURI).resolve(
        'combat3d/territory.html?v=39${Uri.base.queryParameters['diagnostics'] == '1' ? '&diagnostics=1' : ''}',
      );
      final data = {
        ...cards.single,
        'hp': CombatRules.hpForStage(widget.team.single.stage),
        'skillName': widget.skill,
        'skillNames': widget.skillNames,
        'language': widget.language,
        'reducedMotion': widget.reducedMotion,
        'live': widget.connection,
      };
      frame.setAttribute('allow', 'autoplay');
      frame.style.background = "center / cover no-repeat url('/idle/arena_loading.webp?v=20261213a')";
      frame.src = '$url#${Uri.encodeComponent(jsonEncode(data))}';
      frame.style
        ..display = 'block'
        ..border = '0'
        ..width = '100%'
        ..height = '100%';
      // An iframe does not necessarily receive the top-level viewport's insets.
      for (final side in ['top', 'right', 'bottom', 'left']) {
        frame.style.setProperty(
          '--kr-safe-$side',
          'env(safe-area-inset-$side, 0px)',
        );
      }
    },
  );
  @override
  void dispose() {
    web.window.removeEventListener('message', _exit);
    web.document.body?.classList.remove('adventure-active');
    _frame?.src = 'about:blank';
    _frame = null;
    super.dispose();
  }
}
