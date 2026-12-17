import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import '../features/cards/card_stat_badges.dart';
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
      if (render is RenderBox &&
          render.attached &&
          render.hasSize &&
          overlay is RenderBox &&
          overlay.attached &&
          overlay.hasSize) {
        final topLeft = overlay.globalToLocal(
          render.localToGlobal(Offset.zero),
        );
        final visible = (topLeft & render.size).intersect(Offset.zero & size);
        if (!visible.isEmpty) rect = visible;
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
    if (prefix == 'summon' && beat.view == 'duplicate') return null;
    return '$prefix.$target';
  }

  String _instruction(BuildContext context, TrainingAction action) =>
      context.tr(switch (action) {
        TrainingAction.openCard => 'TRAINING_OPEN_CARD',
        TrainingAction.closeCard ||
        TrainingAction.closeInfo => 'TRAINING_CLOSE_PANEL',
        TrainingAction.openInfo ||
        TrainingAction.reopenInfo => 'TRAINING_OPEN_INFO',
        TrainingAction.freePull => 'TRAINING_FREE_PULL',
      });

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: guide,
    builder: (context, _) {
      final flow = guide.flow;
      if (flow == null || guide.suspendForResult) {
        return const SizedBox.shrink();
      }
      final intro = !guide.started;
      final action = flow.action;
      final sample =
          !intro &&
          action == null &&
          flow.script.id == 'summon' &&
          flow.beat.view == 'duplicate';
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
                if (rect != null && action != null)
                  Positioned(
                    left: (rect.center.dx - 18)
                        .clamp(0, size.width - 36)
                        .toDouble(),
                    top: (nearBottom ? rect.top - 44 : rect.bottom + 5)
                        .clamp(safe.top + 10, size.height - 44)
                        .toDouble(),
                    child: IgnorePointer(
                      child: Container(
                        width: 36,
                        height: 36,
                        decoration: const BoxDecoration(
                          shape: BoxShape.circle,
                          color: Color(0xda252137),
                          boxShadow: [
                            BoxShadow(color: Color(0x99ffc16d), blurRadius: 9),
                          ],
                        ),
                        child: Transform.rotate(
                          angle: nearBottom ? 3.14159265 : 0,
                          child: const Icon(
                            Icons.touch_app_rounded,
                            color: Color(0xffffe1a0),
                          ),
                        ),
                      ),
                    ),
                  ),
                if (sample)
                  Positioned(
                    top: safe.top + 17,
                    left: (size.width - cardWidth) / 2,
                    width: cardWidth,
                    height: size.height * .34,
                    child: const _DuplicateExample(),
                  ),
                Positioned(
                  left: (size.width - cardWidth) / 2,
                  width: cardWidth,
                  top: (sample ? size.height * .40 : size.height * showAt)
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
                        SizedBox(
                          width: cardWidth * .25,
                          height: cardWidth * .28,
                          child: Image.asset(
                            'assets/idle/tutorial/guild-master.webp',
                            fit: BoxFit.contain,
                            alignment: Alignment.bottomCenter,
                            semanticLabel: 'Guild Master',
                          ),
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
                                        if (intro ||
                                            (action ==
                                                    TrainingAction.freePull &&
                                                !flow.pulling))
                                          TextButton(
                                            key: Key(
                                              intro
                                                  ? 'home-tutorial-start'
                                                  : 'home-tutorial-skip-pull',
                                            ),
                                            onPressed: intro
                                                ? guide.start
                                                : guide.continueWithoutPull,
                                            child: Text(
                                              context.tr(
                                                intro
                                                    ? 'START TUTORIAL'
                                                    : 'TRAINING_WITHOUT_PULL',
                                              ),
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
              ],
            );
          },
        ),
      );
    },
  );
}

class _DuplicateExample extends StatelessWidget {
  const _DuplicateExample();
  @override
  Widget build(BuildContext context) {
    final sam = KardRuneCatalog.heroes.firstWhere((hero) => hero.id == 'sam');
    return IgnorePointer(
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xf2151b2c),
          border: Border.all(color: const Color(0xffbb8850)),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(5),
              child: Text(
                context.tr('TRAINING_DUPLICATE_EXAMPLE'),
                style: const TextStyle(
                  color: Color(0xffffe1a0),
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            Expanded(
              child: Row(
                children: [
                  for (final (label, attack, crit) in [
                    ('KEEP CURRENT', 37, 13),
                    ('REPLACE', 31, 8),
                  ])
                    Expanded(
                      child: Column(
                        children: [
                          Expanded(
                            child: AspectRatio(
                              aspectRatio: .70,
                              child: CharacterCardArt(
                                asset: sam.cardAsset(sam.stages.first),
                                hp: 240,
                                attack: attack,
                                crit: crit,
                              ),
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(4),
                            child: Text(
                              context.tr(label),
                              style: const TextStyle(
                                fontSize: 11,
                                color: Color(0xffffefd3),
                              ),
                            ),
                          ),
                        ],
                      ),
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
