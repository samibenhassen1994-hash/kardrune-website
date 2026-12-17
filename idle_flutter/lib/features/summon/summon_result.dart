import 'dart:math' as math;

import 'summon_video.dart';

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;

import '../cards/card_stat_badges.dart';
import '../../game/skill_catalog.dart';
import '../../localization/skill_localizations.dart';
import '../../localization/kr_localizations.dart';

enum SummonPracticeFocus { cards, stats, skills }

class SummonResult extends StatefulWidget {
  const SummonResult({
    super.key,
    required this.heroName,
    required this.stage,
    required this.asset,
    required this.hp,
    required this.newAttack,
    required this.newCrit,
    required this.onKeep,
    required this.onReplace,
    required this.onContinue,
    this.onVideoComplete,
    this.onEffect,
    this.freeDuplicate = false,
    this.eventHero = false,
    this.allowVideoWithReducedMotion = false,
    this.reducedMotion = false,
    this.oldAttack,
    this.oldCrit,
    this.oldSkillId,
    this.newSkillId,
    this.practiceGuide,
    this.practiceChoiceEnabled = false,
    this.practicePointer,
    this.practiceFocus,
    this.playPracticeAnimation = false,
    this.onResultReady,
  });
  // Training reuses the ordinary result panel but supplies only local callbacks.
  final Widget? practiceGuide;
  final bool practiceChoiceEnabled;
  final Widget Function(bool replace)? practicePointer;
  final SummonPracticeFocus? practiceFocus;
  final bool playPracticeAnimation;
  final VoidCallback? onResultReady;
  final bool freeDuplicate;
  final bool eventHero;
  final bool allowVideoWithReducedMotion, reducedMotion;
  final String heroName, asset;
  final int stage, hp, newAttack, newCrit;
  final int? oldAttack, oldCrit;
  final String? oldSkillId, newSkillId;
  final VoidCallback onKeep, onReplace, onContinue;
  final VoidCallback? onVideoComplete;
  final ValueChanged<String>? onEffect;
  bool get duplicate => oldAttack != null && oldCrit != null;
  @override
  State<SummonResult> createState() => _SummonResultState();
}

enum _Phase { video, reveal, result }

class _SummonResultState extends State<SummonResult> {
  _Phase phase = _Phase.video;
  bool started = false;

  final _practiceSections = {
    for (final section in SummonPracticeFocus.values) section: GlobalKey(),
  };

  @override
  void didUpdateWidget(covariant SummonResult oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.practiceFocus == oldWidget.practiceFocus) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final target = _practiceSections[widget.practiceFocus]?.currentContext;
      if (target != null) {
        Scrollable.ensureVisible(target);
      }
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (started) return;
    started = true;
    if ((widget.practiceGuide != null && !widget.playPracticeAnimation) ||
        widget.reducedMotion ||
        (MediaQuery.disableAnimationsOf(context) &&
            !widget.allowVideoWithReducedMotion)) {
      phase = _Phase.result;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        widget.onVideoComplete?.call();
        widget.onResultReady?.call();
      });
    }
  }

  void finishVideo() {
    if (!mounted || phase != _Phase.video) return;
    final reveal =
        kIsWeb &&
        (!MediaQuery.disableAnimationsOf(context) ||
            widget.allowVideoWithReducedMotion);
    setState(() => phase = reveal ? _Phase.reveal : _Phase.result);
    widget.onVideoComplete?.call();
    widget.onEffect?.call(reveal ? 'quick_swipe' : 'card_reveal');
    if (!reveal) widget.onResultReady?.call();
  }

  @override
  Widget build(BuildContext context) {
    final skill = SkillCatalog.byId(widget.newSkillId);
    final color = skill?.color ?? const Color(0xff59759b);
    return PopScope(
      canPop: false,
      child: switch (phase) {
        _Phase.video => SizedBox.expand(
          child: ColoredBox(
            color: Colors.black,
            child: SummonVideo(
              key: widget.practiceGuide == null
                  ? null
                  : const Key('tutorial-practice-video'),
              onComplete: finishVideo,
            ),
          ),
        ),
        _Phase.reveal => SizedBox.expand(
          child: SummonReveal(
            asset: widget.asset,
            attack: widget.newAttack,
            crit: widget.newCrit,
            hp: widget.hp,
            skill: skill?.localized(context).name ?? '',
            tint:
                '#${color.toARGB32().toRadixString(16).padLeft(8, '0').substring(2)}',
            onReveal: () => widget.onEffect?.call('card_reveal'),
            onEnd: () {
              if (!mounted || phase != _Phase.reveal) return;
              setState(() => phase = _Phase.result);
              widget.onEffect?.call(
                widget.duplicate ? 'pop_up_notification' : 'chest_reward',
              );
              widget.onResultReady?.call();
            },
          ),
        ),
        _Phase.result => Dialog(
          insetPadding: const EdgeInsets.all(8),
          backgroundColor: Colors.transparent,
          child: Container(
            width: 510,
            height: math.min(730, MediaQuery.sizeOf(context).height * .94),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(19),
              border: Border.all(color: const Color(0xff8d7046)),
              gradient: const RadialGradient(
                center: Alignment.topCenter,
                radius: 1,
                colors: [
                  Color(0xff23324d),
                  Color(0xff131f35),
                  Color(0xff101a2e),
                ],
              ),
            ),
            child: _result(),
          ),
        ),
      },
    );
  }

  Widget _result() => Column(
    children: [
      const SizedBox(height: 10),
      const Text(
        '━━   K A R D R U N E   ━━',
        style: TextStyle(
          color: Color(0xffc7a16a),
          fontSize: 10,
          fontWeight: FontWeight.w800,
        ),
      ),
      const SizedBox(height: 4),
      Text(
        context.tr(widget.duplicate ? 'DUPLICATE CARD' : 'NEW HERO UNLOCKED'),
        style: const TextStyle(
          fontFamily: 'Georgia',
          fontSize: 20,
          fontWeight: FontWeight.bold,
          color: Color(0xffffe1a3),
        ),
      ),
      const SizedBox(height: 4),
      Text(
        widget.eventHero
            ? '${widget.heroName.toUpperCase()} · ULTRA'
            : '${widget.heroName.toUpperCase()} · ${context.tr('STAGE')} ${widget.stage}',
        style: const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w800,
          letterSpacing: 1.1,
        ),
      ),
      Padding(
        padding: const EdgeInsets.all(8),
        child: Text(
          context.tr(
            widget.duplicate
                ? 'Compare both cards, then choose which one to keep.'
                : 'A new champion joins your collection!',
          ),
          textAlign: TextAlign.center,
          style: const TextStyle(color: Color(0xffb4c2d6), fontSize: 10),
        ),
      ),
      Expanded(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: widget.duplicate ? _compare() : _newCard(),
        ),
      ),
      ?widget.practiceGuide,
      Padding(
        padding: const EdgeInsets.fromLTRB(10, 8, 10, 13),
        child: widget.duplicate
            ? Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: _button(
                          widget.freeDuplicate
                              ? 'KEEP CURRENT'
                              : 'KEEP CURRENT · +100',
                          const Key('summon-keep'),
                          widget.onKeep,
                          false,
                        ),
                      ),
                      const SizedBox(width: 7),
                      Expanded(
                        child: _button(
                          'REPLACE',
                          const Key('summon-replace'),
                          widget.onReplace,
                          true,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 7),
                  Text(
                    context.tr(
                      widget.freeDuplicate
                          ? 'REPLACE = NEW STATS'
                          : 'KEEP = +100 SHARDS  ·  REPLACE = NEW STATS',
                    ),
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Color(0xffacbdd5), fontSize: 8),
                  ),
                ],
              )
            : _button(
                'CONTINUE',
                const Key('summon-continue'),
                widget.onContinue,
                true,
              ),
      ),
    ],
  );
  // Full-height card comparison. Keep actions pinned below the scrollable area.
  Widget _compare() => Column(
    children: [
      SizedBox(
        key: widget.practiceGuide == null
            ? null
            : _practiceSections[SummonPracticeFocus.cards],
        height: widget.practiceGuide != null
            ? (MediaQuery.sizeOf(context).height * .28).clamp(136.0, 205.0)
            : (MediaQuery.sizeOf(context).height * .36).clamp(195.0, 290.0),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: _card(
                'YOUR CARD',
                widget.oldAttack!,
                widget.oldCrit!,
                true,
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _card('NEW CARD', widget.newAttack, widget.newCrit, false),
            ),
          ],
        ),
      ),
      const SizedBox(height: 12),
      Column(
        key: widget.practiceGuide == null
            ? null
            : _practiceSections[SummonPracticeFocus.stats],
        children: [
          _stat('ATK', widget.oldAttack!, widget.newAttack),
          const SizedBox(height: 6),
          _stat('CRIT', widget.oldCrit!, widget.newCrit, percent: true),
          const SizedBox(height: 6),
          _stat('HP', widget.hp, widget.hp),
        ],
      ),
      const SizedBox(height: 8),
      Row(
        key: widget.practiceGuide == null
            ? null
            : _practiceSections[SummonPracticeFocus.skills],
        children: [
          Expanded(child: _skillSummary(widget.oldSkillId)),
          const SizedBox(width: 8),
          Expanded(child: _skillSummary(widget.newSkillId)),
        ],
      ),
      const SizedBox(height: 10),
      Text(
        context.tr('▲ GREEN: BETTER    ▼ RED: WORSE'),
        style: TextStyle(
          color: Color(0xffd2dfef),
          fontSize: 11,
          fontWeight: FontWeight.bold,
        ),
      ),
    ],
  );

  Widget _card(String label, int atk, int crit, bool old) {
    final line = old ? const Color(0xff71859e) : const Color(0xffd7a85f);
    final skill = SkillCatalog.byId(
      old ? widget.oldSkillId : widget.newSkillId,
    );
    return Container(
      key: Key(old ? 'summon-old-card' : 'summon-new-card'),
      padding: EdgeInsets.all(MediaQuery.sizeOf(context).width < 355 ? 4 : 6),
      decoration: BoxDecoration(
        border: Border.all(color: line),
        borderRadius: BorderRadius.circular(10),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            old ? const Color(0xff263852) : const Color(0xff3a354e),
            const Color(0xff0d172b),
          ],
        ),
      ),
      child: Column(
        children: [
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              context.tr(label),
              style: TextStyle(
                color: old ? const Color(0xffd6e1f0) : const Color(0xffffdda7),
                fontSize: 12,
                fontWeight: FontWeight.w800,
                letterSpacing: .5,
              ),
            ),
          ),
          const SizedBox(height: 5),
          Row(
            children: [
              Expanded(
                child: _cardStat(
                  'ATK',
                  '$atk',
                  old ? null : atk - widget.oldAttack!,
                ),
              ),
              const SizedBox(width: 3),
              Expanded(
                child: _cardStat(
                  'CRIT',
                  '$crit%',
                  old ? null : crit - widget.oldCrit!,
                ),
              ),
              const SizedBox(width: 3),
              Expanded(child: _cardStat('HP', '${widget.hp}', null)),
            ],
          ),
          const SizedBox(height: 5),
          Expanded(
            child: Container(
              decoration: BoxDecoration(
                border: Border.all(color: line),
                borderRadius: BorderRadius.circular(7),
                gradient: const RadialGradient(
                  colors: [Color(0xff37516e), Color(0xff172640)],
                ),
              ),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  Image.asset(widget.asset, fit: BoxFit.contain),
                  if (skill != null && widget.practiceGuide == null)
                    CardSkillOverlay(skill: skill),
                ],
              ),
            ),
          ),
          if (skill != null && widget.practiceGuide != null) ...[
            const SizedBox(height: 4),
            Container(
              key: Key(
                old
                    ? 'tutorial-practice-skill-old'
                    : 'tutorial-practice-skill-new',
              ),
              width: double.infinity,
              decoration: BoxDecoration(
                color: const Color(0xff111c30),
                border: Border.all(color: skill.color),
                borderRadius: BorderRadius.circular(5),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 3),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  skill.localized(context).name,
                  maxLines: 1,
                  style: TextStyle(
                    color: skill.color,
                    fontWeight: FontWeight.w800,
                    fontSize: 11,
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  // Green/red feedback is displayed ON the new card, not hidden below it.
  Widget _cardStat(String label, String value, int? delta) {
    final better = delta != null && delta > 0;
    final worse = delta != null && delta < 0;
    final color = better
        ? const Color(0xff79ffae)
        : worse
        ? const Color(0xffff9999)
        : const Color(0xffffe0a0);
    return Semantics(
      label:
          '$label $value${better
              ? ' ${context.tr('BETTER')}'
              : worse
              ? ' ${context.tr('WORSE')}'
              : ''}',
      child: Container(
        height: 43,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(5),
          color: better
              ? const Color(0xff10472e)
              : worse
              ? const Color(0xff542329)
              : const Color(0xee172237),
          border: Border.all(
            color: better
                ? const Color(0xff3fe58f)
                : worse
                ? const Color(0xffff7474)
                : const Color(0xff647892),
          ),
        ),
        padding: const EdgeInsets.symmetric(horizontal: 1),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              context.tr(label),
              maxLines: 1,
              style: const TextStyle(
                color: Color(0xffeff5ff),
                fontSize: 9,
                fontWeight: FontWeight.w800,
              ),
            ),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                '${better
                    ? '▲ '
                    : worse
                    ? '▼ '
                    : ''}$value',
                maxLines: 1,
                style: TextStyle(
                  color: color,
                  fontSize: 14,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _stat(String label, int old, int next, {bool percent = false}) {
    final delta = next - old;
    final color = delta > 0
        ? const Color(0xff81e0b4)
        : delta < 0
        ? const Color(0xffff9b9e)
        : const Color(0xffc9d5e2);
    String fmt(int v) => percent ? '$v%' : '$v';
    return Container(
      height: 29,
      padding: const EdgeInsets.symmetric(horizontal: 9),
      decoration: BoxDecoration(
        color: const Color(0xff22334d),
        borderRadius: BorderRadius.circular(7),
        border: Border.all(color: const Color(0xff3a506b)),
      ),
      child: Row(
        children: [
          SizedBox(
            width: 47,
            child: Text(
              context.tr(label),
              style: const TextStyle(
                color: Color(0xffffe1a3),
                fontWeight: FontWeight.w900,
                fontSize: 11,
              ),
            ),
          ),
          Expanded(
            child: Text(
              fmt(old),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 13, color: Color(0xffd0deed)),
            ),
          ),
          const Icon(Icons.arrow_forward, color: Color(0xff9caec8), size: 15),
          Expanded(
            child: Row(
              key: Key('summon-delta-${label.toLowerCase()}'),
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                Icon(
                  delta == 0
                      ? Icons.remove
                      : delta > 0
                      ? Icons.arrow_upward
                      : Icons.arrow_downward,
                  color: color,
                  size: 17,
                ),
                Flexible(
                  child: Text(
                    ' ${fmt(next)}',
                    maxLines: 1,
                    overflow: TextOverflow.fade,
                    style: TextStyle(
                      color: color,
                      fontSize: 13,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _newCard() => Column(
    children: [
      SizedBox(
        height: 300,
        child: CharacterCardArt(
          key: const Key('summon-new-card'),
          asset: widget.asset,
          hp: widget.hp,
          attack: widget.newAttack,
          crit: widget.newCrit,
          skillId: widget.newSkillId,
        ),
      ),
      const SizedBox(height: 12),
      Text(
        context.tr('ADDED TO YOUR COLLECTION'),
        style: TextStyle(
          color: Color(0xff85e4b0),
          fontSize: 11,
          fontWeight: FontWeight.w900,
        ),
      ),
    ],
  );
  Widget _skillSummary(String? id) {
    final skill = SkillCatalog.byId(id)?.localized(context);
    if (skill == null) return const SizedBox.shrink();
    return Column(
      children: [
        Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 145),
            child: SkillRarityBadge(skill: skill, compact: true),
          ),
        ),
        const SizedBox(height: 3),
        Text(
          skill.description,
          textAlign: TextAlign.center,
          style: const TextStyle(color: Color(0xffc9d6e5), fontSize: 11),
        ),
      ],
    );
  }

  Widget _button(String label, Key key, VoidCallback action, bool gold) {
    final button = ElevatedButton(
      key: key,
      onPressed: widget.practiceGuide != null && !widget.practiceChoiceEnabled
          ? null
          : () {
              widget.onEffect?.call(
                gold && widget.duplicate ? 'rune_absorb' : 'button_click',
              );
              action();
            },
      style: ElevatedButton.styleFrom(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        side: BorderSide(
          color: gold ? const Color(0xfff9d58e) : const Color(0xff4c6686),
        ),
        backgroundColor: gold
            ? const Color(0xffe5bf79)
            : const Color(0xff233a55),
        foregroundColor: gold
            ? const Color(0xff241b12)
            : const Color(0xffffe6ba),
        minimumSize: const Size.fromHeight(45),
        padding: const EdgeInsets.symmetric(horizontal: 4),
      ),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Text(
          context.tr(label),
          maxLines: 1,
          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w900),
        ),
      ),
    );
    final pointer = widget.practicePointer;
    if (pointer == null) return button;
    return Stack(
      clipBehavior: Clip.none,
      alignment: AlignmentDirectional.center,
      children: [
        SizedBox(width: double.infinity, child: button),
        PositionedDirectional(end: 7, top: -19, child: pointer(gold)),
      ],
    );
  }
}
