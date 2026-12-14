import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

import '../../services/live_pvp_socket.dart';
import 'adventure_draft.dart';
import 'adventure_quota.dart';
import '../../game/catalog.dart';
import '../../game/combat_rules.dart';
import '../../game/skill_catalog.dart';
import '../../localization/kr_localizations.dart';
import '../../localization/skill_localizations.dart';
import '../cards/card_stat_badges.dart';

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
  final status = GlobalKey<AdventureQuotaState>();
  final lang = context.krLanguage.code;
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
  PvpCard? selected;
  var busy = false;
  final info =
      const {
        'it': 'Rovine nel bosco · 60 × 60 m · 10 min · 12 giocatori · Liv. 1–10\n6 forzieri · Estrazione a sud (3 s) · Se muori perdi il bottino.\nPvP nel cerchio centrale · +50 Shards per rivale per stanza · Party protetto',
        'es': 'Ruinas · 60 × 60 m · 10 min · 12 jugadores · Nv. 1–10\n6 cofres · Salida sur (3 s) · Al morir pierdes el botín.\nPvP central · +50 Shards por rival por sala · Grupo protegido',
        'de': 'Waldruinen · 60 × 60 m · 10 Min · 12 Spieler · Stufe 1–10\n6 Truhen · Ausgang Süd (3 s) · Tod kostet Beute.\nPvP im Zentrum · +50 Shards je Gegner und Raum · Gruppenschutz',
        'ja': '森の遺跡 · 60 × 60 m · 10分 · 12人 · Lv 1–10\n宝箱6個 · 南で脱出 (3秒) · 死亡で戦利品消失\n中央PvP · 部屋ごとに敵1人につき+50 Shards · 味方攻撃なし',
        'ko': '숲 유적 · 60 × 60 m · 10분 · 12명 · Lv 1–10\n상자 6개 · 남쪽 탈출 (3초) · 사망 시 전리품 소실\n중앙 PvP · 방마다 상대별 +50 Shards · 파티 보호',
        'zh': '森林遗迹 · 60 × 60 m · 10分钟 · 12人 · Lv 1–10\n6个宝箱 · 南边撤离 (3秒) · 死亡丢失战利品\n中央 PvP · 每房每位对手 +50 Shards · 队友免伤',
      }[lang] ??
      'Forest ruins · 60 × 60 m · 10 min · 12 players · Lv 1–10\n6 chests · South exit (3 s) · Death loses loot.\nCentral PvP · +50 Shards per rival per room · Party protected';
  Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (menu) => Scaffold(
        backgroundColor: const Color(0xff081425),
        appBar: AppBar(
          title: FittedBox(
            child: Text(
              title,
              style: const TextStyle(color: Color(0xffffd990)),
            ),
          ),
        ),
        body: SafeArea(
          child: StatefulBuilder(
            builder: (menu, update) => Column(
              children: [
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                  child: Text(
                    info,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Color(0xffdfebff),
                      fontSize: 12,
                    ),
                  ),
                ),
                AdventureQuota(key: status, language: lang, load: quota),
                Expanded(
                  child: GridView.count(
                    padding: const EdgeInsets.all(12),
                    crossAxisCount: 3,
                    childAspectRatio: .59,
                    mainAxisSpacing: 10,
                    crossAxisSpacing: 6,
                    children: [
                      for (final card in cards)
                        Builder(
                          builder: (_) {
                            final h = KardRuneCatalog.heroes.firstWhere(
                              (v) => v.id == card.hero,
                            );
                            final skill =
                                SkillCatalog.byId(card.skillId)
                                    ?.localized(context)
                                    .name ??
                                'Skill';
                            return InkWell(
                              onTap: busy
                                  ? null
                                  : () => update(() => selected = card),
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  color: selected == card
                                      ? const Color(0x332acfc9)
                                      : Colors.transparent,
                                  border: Border.all(
                                    color: selected == card
                                        ? const Color(0xffffd990)
                                        : Colors.transparent,
                                    width: 2,
                                  ),
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Column(
                                  children: [
                                    Expanded(
                                      child: FittedBox(
                                        child: SizedBox(
                                          width: 112,
                                          height: 148,
                                          child: CharacterCardArt(
                                            asset: h.cardAsset(
                                              h.stages[(card.stage - 1).clamp(
                                                0,
                                                h.stages.length - 1,
                                              )],
                                            ),
                                            hp: CombatRules.hpForStage(
                                              card.stage,
                                            ),
                                            attack: card.attack,
                                            crit: card.crit,
                                            skillId: card.skillId,
                                            compact: true,
                                            imageCacheWidth: 320,
                                          ),
                                        ),
                                      ),
                                    ),
                                    Text(
                                      card.hero.toUpperCase(),
                                      style: const TextStyle(
                                        color: Color(0xffffda8b),
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                    Text(
                                      skill,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        color: Colors.white70,
                                        fontSize: 11,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                    ],
                  ),
                ),
                FilledButton(
                  onPressed: selected == null || busy
                      ? null
                      : () async {
                          final card = selected!;
                          final skill =
                              SkillCatalog.byId(card.skillId)
                                  ?.localized(context)
                                  .name ??
                              'Skill';
                          update(() => busy = true);
                          try {
                            Map<String, dynamic>? connection;
                            try {
                              connection = await ticket?.call();
                            } catch (_) {
                              if (menu.mounted) {
                                ScaffoldMessenger.of(menu).showSnackBar(
                                  const SnackBar(
                                    content: Text('Adventure offline'),
                                  ),
                                );
                              }
                              return;
                            }
                            if (!menu.mounted) return;
                            onWorldActive?.call(true);
                            try {
                              await Navigator.of(menu).push(
                                MaterialPageRoute<void>(
                                  builder: (world) => Scaffold(
                                    backgroundColor: const Color(0xff0a1724),
                                    body: SafeArea(
                                      child: Column(
                                        children: [
                                          SizedBox(
                                            height: 40,
                                            child: Row(
                                              children: [
                                                BackButton(
                                                  onPressed: () =>
                                                      Navigator.pop(world),
                                                ),
                                                Expanded(
                                                  child: Text(
                                                    card.hero.toUpperCase(),
                                                    style: const TextStyle(
                                                      color: Color(0xffffda8b),
                                                    ),
                                                  ),
                                                ),
                                                Text(
                                                  'ATK ${card.attack}    CRIT ${card.crit}%    ',
                                                  style: const TextStyle(
                                                    fontSize: 12,
                                                    color: Colors.white,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          Expanded(
                                            child: _Adventure(
                                              team: [card],
                                              skill: skill,
                                              connection: connection,
                                              language: lang,
                                              reducedMotion: reducedMotion,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              );
                            } finally {
                              onWorldActive?.call(false);
                            }
                            if (connection?['ticket'] != null) {
                              status.currentState?.refresh();
                              onReturn?.call();
                            }
                          } finally {
                            if (menu.mounted) update(() => busy = false);
                          }
                        },
                  child: Text(
                    busy
                        ? '…'
                        : selected == null
                        ? 'START'
                        : 'START  ·  ${selected!.hero.toUpperCase()}',
                  ),
                ),
              ],
            ),
          ),
        ),
        bottomNavigationBar: SafeArea(
          child: TextButton(
            onPressed: () => Navigator.of(menu).push(
              MaterialPageRoute<void>(
                builder: (_) => AdventureDraft(
                  cards: cards,
                  battle: (team) => _Adventure(team: team),
                ),
              ),
            ),
            child: const Text('Goblin Lootrunner · 3 vs 3'),
          ),
        ),
      ),
    ),
  );
}

class _Adventure extends StatefulWidget {
  const _Adventure({
    required this.team,
    this.skill,
    this.connection,
    this.language,
    this.reducedMotion = false,
  });
  final Map<String, dynamic>? connection;
  final String? language;
  final bool reducedMotion;
  final String? skill;
  final List<PvpCard> team;
  @override
  State<_Adventure> createState() => _AdventureState();
}

class _AdventureState extends State<_Adventure> {
  web.HTMLIFrameElement? _frame;
  @override
  Widget build(BuildContext context) => HtmlElementView.fromTagName(
    tagName: 'iframe',
    onElementCreated: (element) {
      final frame = _frame = element as web.HTMLIFrameElement;
      frame.title = 'KardRune Adventure';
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
      if (widget.skill != null) {
        final url = Uri.parse(web.document.baseURI)
            .resolve('combat3d/territory.html?v=18');
        final data = {
          ...cards.single,
          'hp': CombatRules.hpForStage(widget.team.single.stage),
          'skillName': widget.skill,
          'language': widget.language,
          'reducedMotion': widget.reducedMotion,
          'live': widget.connection,
        };
        frame.setAttribute('allow', 'autoplay');
        frame.style.background = "center / cover no-repeat url('/idle/arena_loading.webp?v=20261213a')";
        frame.src = '$url#${Uri.encodeComponent(jsonEncode(data))}';
        frame.style
          ..border = '0'
          ..width = '100%'
          ..height = '100%';
        return;
      }
      final base = Uri.parse(web.document.baseURI)
          .resolve('combat3d/adventure.html?mode=adventure&embedded=1&v=3');
      frame.src = '$base#${Uri.encodeComponent(jsonEncode(cards))}';
      frame.style
        ..border = '0'
        ..width = '100%'
        ..height = '100%';
    },
  );
  @override
  void dispose() {
    _frame?.src = 'about:blank';
    _frame = null;
    super.dispose();
  }
}
