import 'dart:math' as math;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import '../features/summon/summon_result.dart';
import '../game/combat_rules.dart';
import '../game/catalog.dart';
import '../localization/kr_localizations.dart';
import 'home_tutorial_flow.dart';
import 'tutorial_controller.dart';

class GuildMasterHomeTutorial extends StatefulWidget {
  const GuildMasterHomeTutorial({super.key, required this.controller});
  final GuildTutorialController controller;

  @override
  State<GuildMasterHomeTutorial> createState() =>
      _GuildMasterHomeTutorialState();
}

class _GuildMasterHomeTutorialState extends State<GuildMasterHomeTutorial> {
  GuildTutorialController get guide => widget.controller;
  Rect? _highlight;
  String? _measuredAnchor;

  void _measureTarget(String? id, Size size) {
    if (id == null) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || guide.flow == null) return;
      final render = guide.targets.contextFor(id)?.findRenderObject();
      final overlay = context.findRenderObject();
      Rect? rect;
      if (overlay is RenderBox && overlay.attached && overlay.hasSize) {
        final forge = id.startsWith('forge.')
            ? guide.targets.forgeBounds?.call(id)
            : null;
        final global =
            forge ??
            ((render is RenderBox && render.attached && render.hasSize)
                ? render.localToGlobal(Offset.zero) & render.size
                : null);
        if (global != null) {
          final visible = Rect.fromPoints(
            overlay.globalToLocal(global.topLeft),
            overlay.globalToLocal(global.bottomRight),
          ).intersect(Offset.zero & size);
          if (!visible.isEmpty) rect = visible;
        }
      }
      if (_measuredAnchor != id || rect != _highlight) {
        setState(() {
          _highlight = rect;
          _measuredAnchor = id;
        });
      }
    });
  }

  String? _cueAnchor(GuildTrainingFlow flow) {
    if (!guide.started || flow.finished) return null;
    final beat = flow.beat, prefix = flow.script.id;
    final action = flow.action;
    if (action == TrainingAction.openCard &&
        guide.targets.contextFor(TrainingAction.openCard.anchor) == null) {
      return 'cards.browse';
    }
    if (action != null) return action.anchor;
    final target = beat.target;
    if (target == null) return null;
    if (prefix == 'cards') {
      if (beat.view == 'detail') return 'cards.detail';
      if ([
        'locked',
        'attack',
        'crit',
        'hp',
        'compare',
        'stats',
        'athena',
        'abilities',
      ].contains(target)) {
        return 'cards.example';
      }
    }
    if (prefix == 'summon' && beat.view == 'info') return 'summon.odds';
    if (prefix == 'summon' &&
        target == 'recharge' &&
        guide.targets.contextFor('summon.recharge') == null) {
      return 'summon.free';
    }
    return '$prefix.$target';
  }

  String _instruction(BuildContext context, TrainingAction action) =>
      context.tr(switch (action) {
        TrainingAction.openCard => 'TRAINING_OPEN_CARD',
        TrainingAction.closeCard ||
        TrainingAction.closeInfo => 'TRAINING_CLOSE_PANEL',
        TrainingAction.openInfo ||
        TrainingAction.reopenInfo => 'TRAINING_OPEN_INFO',
        TrainingAction.testPull => 'TRAINING_TEST_PULL_HINT',
        TrainingAction.choosePracticeCard => 'TRAINING_TEST_CHOICE',
      });

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: guide,
    builder: (context, _) {
      final flow = guide.flow;
      if (flow == null) {
        return const SizedBox.shrink();
      }
      final intro = !guide.started;
      final action = flow.action;
      if (!intro && flow.showingComparison) {
        return Material(
          key: const Key('home-tutorial-overlay'),
          type: MaterialType.transparency,
          child: Stack(
            fit: StackFit.expand,
            children: [
              const ModalBarrier(color: Color(0xa6000712), dismissible: false),
              _PracticeComparison(guide: guide, flow: flow),
            ],
          ),
        );
      }
      return Material(
        key: const Key('home-tutorial-overlay'),
        type: MaterialType.transparency,
        child: LayoutBuilder(
          builder: (context, limits) {
            final size = limits.biggest;
            final anchor = _cueAnchor(flow);
            _measureTarget(anchor, size);
            final rect = anchor == _measuredAnchor ? _highlight : null;
            final safe = MediaQuery.paddingOf(context);
            final cardWidth = (size.width - 22).clamp(0, 440).toDouble();
            final nearBottom = rect != null && rect.center.dy > size.height / 2;
            final nearTop = rect != null && !nearBottom;
            final showAt = nearBottom
                ? .16
                : nearTop
                ? .56
                : .33;
            return Stack(
              fit: StackFit.expand,
              children: [
                CustomPaint(
                  key: rect == null
                      ? null
                      : const Key('home-tutorial-spotlight'),
                  painter: _TutorialSpotlight(rect, action != null),
                ),
                Positioned(
                  left: (size.width - cardWidth) / 2,
                  width: cardWidth,
                  top: (size.height * showAt)
                      .clamp(
                        safe.top + 8,
                        (size.height - 170).clamp(
                          safe.top + 8,
                          double.infinity,
                        ),
                      )
                      .toDouble(),
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxHeight: size.height * .43),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        _GuildPortrait(
                          width: cardWidth * .25,
                          height: cardWidth * .28,
                        ),
                        Expanded(
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(
                                colors: [Color(0xff273249), Color(0xff151b2c)],
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                              ),
                              border: Border.all(
                                color: const Color(0xffbb8850),
                              ),
                              borderRadius: BorderRadius.circular(13),
                              boxShadow: const [
                                BoxShadow(
                                  color: Colors.black54,
                                  blurRadius: 12,
                                ),
                              ],
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(11),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      const Expanded(
                                        child: Text(
                                          'Guild Master',
                                          style: TextStyle(
                                            fontFamily: 'Georgia',
                                            color: Color(0xfff3cc8e),
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ),
                                      Text(
                                        context.tr(
                                          const [
                                            'ARENA',
                                            'CARDS',
                                            'FORGE',
                                            'SUMMON',
                                          ][flow.chapter],
                                        ),
                                        style: const TextStyle(
                                          color: Color(0xffebd4a8),
                                          fontSize: 10,
                                        ),
                                      ),
                                    ],
                                  ),
                                  const Divider(
                                    color: Color(0x70c98d59),
                                    height: 14,
                                  ),
                                  Flexible(
                                    child: SingleChildScrollView(
                                      child: Text(
                                        intro
                                            ? (flow.chapter == 0
                                                  ? context.tr(
                                                      'HOME TUTORIAL WELCOME',
                                                    )
                                                  : flow.beat.caption)
                                            : flow.finished
                                            ? context.tr('TRAINING_FINISHED')
                                            : action != null
                                            ? _instruction(context, action)
                                            : flow.beat.caption,
                                        style: const TextStyle(
                                          color: Color(0xffffefd3),
                                          height: 1.32,
                                          fontSize: 14,
                                        ),
                                      ),
                                    ),
                                  ),
                                  Align(
                                    alignment: AlignmentDirectional.centerEnd,
                                    child: Wrap(
                                      alignment: WrapAlignment.end,
                                      crossAxisAlignment:
                                          WrapCrossAlignment.center,
                                      children: [
                                        TextButton(
                                          key: const Key(
                                            'home-tutorial-dismiss',
                                          ),
                                          onPressed: guide.close,
                                          style: TextButton.styleFrom(
                                            foregroundColor: const Color(
                                              0xffebd4a8,
                                            ),
                                            textStyle: const TextStyle(
                                              fontSize: 12,
                                            ),
                                          ),
                                          child: Text(
                                            context.tr(
                                              flow.finished
                                                  ? 'CLOSE'
                                                  : 'TRAINING_SKIP',
                                            ),
                                          ),
                                        ),
                                        if (kIsWeb &&
                                            !intro &&
                                            !flow.finished &&
                                            action == null &&
                                            guide.voiceUnavailable)
                                          TextButton(
                                            key: const Key(
                                              'home-tutorial-enable-voice',
                                            ),
                                            onPressed: guide.enableVoice,
                                            child: Text(
                                              context.tr(
                                                'TRAINING_ENABLE_VOICE',
                                              ),
                                            ),
                                          ),
                                        if (intro)
                                          TextButton(
                                            key: const Key(
                                              'home-tutorial-start',
                                            ),
                                            onPressed: guide.start,
                                            child: Text(
                                              context.tr('START TUTORIAL'),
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
                      ],
                    ),
                  ),
                ),
                if (rect != null && size.width >= 48 && size.height >= 54)
                  Positioned(
                    left: (rect.left + rect.width * .71 - 22)
                        .clamp(0, size.width - 44)
                        .toDouble(),
                    top: (nearBottom ? rect.top - 49 : rect.bottom - 3)
                        .clamp(0, size.height - 51)
                        .toDouble(),
                    child: KeyedSubtree(
                      key: const Key('home-tutorial-pointing-hand'),
                      child: _PointingHand(
                        key: ValueKey(anchor),
                        down: nearBottom,
                        animateTap: action != null && !guide.reducedMotion,
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      );
    },
  );
}

class _GuildPortrait extends StatelessWidget {
  const _GuildPortrait({required this.width, required this.height});
  final double width, height;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: width,
    height: height,
    child: const ShaderMask(
      key: Key('home-tutorial-portrait-fade'),
      blendMode: BlendMode.dstIn,
      shaderCallback: _portraitFade,
      child: DecoratedBox(
        key: Key('home-tutorial-portrait-halo'),
        decoration: BoxDecoration(
          gradient: RadialGradient(
            center: Alignment(0, .45),
            radius: .60,
            colors: [Color(0x9cebba72), Color(0x40b98048), Color(0x00b98048)],
            stops: [0, .46, 1],
          ),
        ),
        child: Image(
          image: AssetImage('assets/idle/tutorial/guild-master.webp'),
          fit: BoxFit.contain,
          alignment: Alignment.bottomCenter,
          semanticLabel: 'Guild Master',
        ),
      ),
    ),
  );

  static Shader _portraitFade(Rect bounds) => const LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [Colors.white, Colors.white, Color(0xc0ffffff), Color(0x00ffffff)],
    stops: [0, .73, .83, 1],
  ).createShader(bounds);
}

class _PracticeComparison extends StatelessWidget {
  const _PracticeComparison({required this.guide, required this.flow});
  final GuildTutorialController guide;
  final GuildTrainingFlow flow;

  @override
  Widget build(BuildContext context) {
    final sam = KardRuneCatalog.heroes.firstWhere((hero) => hero.id == 'sam');
    final choosing = flow.action == TrainingAction.choosePracticeCard;
    final target = flow.beat.target;
    final line = choosing
        ? 'TRAINING_TEST_CHOICE'
        : switch (target) {
            'green' || 'red' => 'TRAINING_TEST_STATS',
            'keep' => 'TRAINING_TEST_KEEP',
            'replace' => 'TRAINING_TEST_REPLACE',
            'skills' || 'both' => 'TRAINING_TEST_SKILLS',
            _ => 'TRAINING_TEST_COMPARE',
          };
    void choose() => guide.matched(TrainingAction.choosePracticeCard);
    return SummonResult(
      key: ValueKey(flow.practiceAnimationRun),
      heroName: sam.name,
      stage: 1,
      asset: sam.cardAsset(sam.stages.first),
      hp: CombatRules.hpForStage(1),
      oldAttack: 37,
      oldCrit: 13,
      oldSkillId: 'C1',
      newAttack: 31,
      newCrit: 8,
      newSkillId: 'N2',
      // Meshy narrates the paid-pull refund. Both decisions are local to the guide.
      onKeep: choose,
      onReplace: choose,
      onContinue: () {},
      practiceChoiceEnabled: choosing,
      playPracticeAnimation: flow.revealingPractice,
      reducedMotion: guide.reducedMotion,
      onResultReady: () => guide.practiceRevealFinished(flow),
      practiceFocus: choosing
          ? null
          : switch (target) {
              'cards' || 'duplicateTitle' => SummonPracticeFocus.cards,
              'green' || 'red' => SummonPracticeFocus.stats,
              'both' || 'skills' => SummonPracticeFocus.skills,
              _ => null,
            },
      practicePointer: (replace) =>
          (choosing || target == (replace ? 'replace' : 'keep'))
          ? _PointingHand(
              down: true,
              width: 30,
              animateTap: choosing && !guide.reducedMotion,
            )
          : const SizedBox.shrink(),
      practiceGuide: Container(
        margin: const EdgeInsets.fromLTRB(8, 3, 8, 0),
        decoration: BoxDecoration(
          color: const Color(0xff19283e),
          border: Border.all(color: const Color(0xffbb8850)),
          borderRadius: BorderRadius.circular(9),
        ),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
        child: Row(
          children: [
            const _GuildPortrait(width: 50, height: 57),
            const SizedBox(width: 4),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.tr('TRAINING_DUPLICATE_EXAMPLE'),
                    style: const TextStyle(
                      color: Color(0xffffd990),
                      fontWeight: FontWeight.w700,
                      fontSize: 10,
                    ),
                  ),
                  Text(
                    context.tr(line),
                    style: const TextStyle(
                      color: Color(0xffffefd3),
                      fontSize: 12,
                    ),
                  ),
                  Wrap(
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      TextButton(
                        key: const Key('home-tutorial-dismiss'),
                        onPressed: guide.close,
                        child: Text(context.tr('TRAINING_SKIP')),
                      ),
                      if (flow.rewatch &&
                          !guide.reducedMotion &&
                          !MediaQuery.disableAnimationsOf(context))
                        TextButton(
                          key: const Key('tutorial-replay-animation'),
                          onPressed: guide.replayPracticeAnimation,
                          child: Text(context.tr('TRAINING_REPLAY_ANIMATION')),
                        ),
                      if (kIsWeb && !choosing && guide.voiceUnavailable)
                        TextButton(
                          onPressed: guide.enableVoice,
                          child: Text(context.tr('TRAINING_ENABLE_VOICE')),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PointingHand extends StatelessWidget {
  const _PointingHand({
    super.key,
    required this.down,
    required this.animateTap,
    this.width = 44,
  });
  final bool down, animateTap;
  final double width;

  @override
  Widget build(BuildContext context) {
    final hand = RotatedBox(
      quarterTurns: down ? 2 : 0,
      child: CustomPaint(
        size: Size(width, width * 68 / 60),
        painter: const _MeshyHandPainter(),
      ),
    );
    return IgnorePointer(
      child: !animateTap || MediaQuery.disableAnimationsOf(context)
          ? hand
          : TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: 3),
              duration: const Duration(milliseconds: 2460),
              child: hand,
              builder: (_, cycle, child) {
                final phase = cycle % 1;
                // Lift slowly, then tap quickly at the end of each cycle.
                final lift = phase < .62
                    ? Curves.easeOut.transform(phase / .62)
                    : 1 - Curves.easeIn.transform((phase - .62) / .38);
                final offset = math.max(0.0, lift) * (width * .20);
                return Transform.translate(
                  key: const Key('home-tutorial-tapping-finger'),
                  offset: Offset(0, down ? -offset : offset),
                  child: child,
                );
              },
            ),
    );
  }
}

class _MeshyHandPainter extends CustomPainter {
  const _MeshyHandPainter();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 60, size.height / 68);
    final hand = Path()
      ..moveTo(18, 53)
      ..relativeCubicTo(-2, -7, -10, -15, -12, -20)
      ..relativeCubicTo(-2, -5, 2, -9, 7, -6)
      ..relativeLineTo(7, 6)
      ..lineTo(20, 9)
      ..cubicTo(20, 2, 30, 2, 30, 9)
      ..lineTo(30, 25)
      ..cubicTo(32, 21, 38, 22, 39, 27)
      ..cubicTo(42, 23, 47, 25, 47, 30)
      ..cubicTo(51, 26, 55, 30, 55, 34)
      ..lineTo(55, 42)
      ..relativeCubicTo(0, 6, -3, 10, -5, 14)
      ..relativeLineTo(-1, 7)
      ..lineTo(21, 63)
      ..close();
    final cuff = Path()
      ..moveTo(20, 54)
      ..lineTo(50, 54)
      ..lineTo(49, 63)
      ..lineTo(21, 63)
      ..close();
    canvas.drawCircle(
      const Offset(25, 5),
      7,
      Paint()
        ..color = const Color(0xaaffd78b)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5,
    );
    canvas.drawShadow(hand, const Color(0xff120a11), 4, true);
    canvas.drawPath(
      hand,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xfffff6d9), Color(0xfff4c675)],
        ).createShader(const Rect.fromLTWH(0, 4, 60, 59)),
    );
    final ink = Paint()
      ..color = const Color(0xff4e2d25)
      ..style = PaintingStyle.stroke
      ..strokeJoin = StrokeJoin.round
      ..strokeWidth = 2.25;
    canvas.drawPath(hand, ink);
    canvas.drawPath(cuff, Paint()..color = const Color(0xff253350));
    canvas.drawPath(cuff, ink);
    final seam = Paint()
      ..color = const Color(0xffa97342)
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(const Offset(29, 27), const Offset(29, 35), seam);
    canvas.drawLine(const Offset(39, 27), const Offset(39, 36), seam);
    canvas.drawLine(const Offset(47, 30), const Offset(47, 37), seam);
    canvas.drawLine(const Offset(27, 58), const Offset(43, 58), seam);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_MeshyHandPainter oldDelegate) => false;
}

class _TutorialSpotlight extends CustomPainter {
  const _TutorialSpotlight(this.highlight, this.acceptsClick);
  final Rect? highlight;
  final bool acceptsClick;

  @override
  bool hitTest(Offset position) =>
      !(acceptsClick && highlight?.contains(position) == true);

  @override
  void paint(Canvas canvas, Size size) {
    final veil = Path()
      ..fillType = PathFillType.evenOdd
      ..addRect(Offset.zero & size);
    final rect = highlight;
    if (rect != null) {
      final ring = RRect.fromRectAndRadius(
        rect.inflate(3),
        const Radius.circular(11),
      );
      veil.addRRect(ring);
      canvas.drawPath(veil, Paint()..color = const Color(0x7d0c0d17));
      canvas.drawRRect(
        ring,
        Paint()
          ..color = const Color(0xffffe1a0)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      );
    } else {
      canvas.drawPath(veil, Paint()..color = const Color(0x7d0c0d17));
    }
  }

  @override
  bool shouldRepaint(_TutorialSpotlight oldDelegate) =>
      oldDelegate.highlight != highlight ||
      oldDelegate.acceptsClick != acceptsClick;
}
