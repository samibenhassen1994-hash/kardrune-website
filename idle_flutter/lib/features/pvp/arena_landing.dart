import 'dart:math' as math;
import 'dart:async';

import 'package:flutter/material.dart';


import '../../localization/kr_localizations.dart';
import '../../tutorial/tutorial_controller.dart';
import 'arena_logo_stub.dart' if (dart.library.js_interop) 'arena_logo_web.dart';

/// Illustrated entrance to the existing live matchmaking flow.
/// The artwork includes the frame; the button hit area and title are Flutter.
class ArenaLanding extends StatefulWidget {
  const ArenaLanding({
    super.key,
    required this.header,
    required this.onStart,
    required this.hint,
    required this.searching,
    this.onCancel,
    this.onLeaderboard,
    this.onClans,
    this.onAdventure,
    this.onTutorial,
    this.tutorialTargets,
    this.rewardRemaining,
    this.rewardLimit = 10,
    this.now,
  });

  final VoidCallback? onClans;
  final VoidCallback? onAdventure;
  final VoidCallback? onTutorial;
  final HomeTutorialTargets? tutorialTargets;
  final VoidCallback? onStart;
  final Widget header;
  final VoidCallback? onCancel;
  final VoidCallback? onLeaderboard;
  final String hint;
  final bool searching;
  final int? rewardRemaining;
  final int rewardLimit;
  final DateTime Function()? now;

  @override
  State<ArenaLanding> createState() => _ArenaLandingState();
}

class _ArenaLandingState extends State<ArenaLanding> {
  DateTime? _startedAt;
  Duration _elapsed = Duration.zero;
  Timer? _tick;

  @override
  void initState() {
    super.initState();
    if (widget.searching) _start();
  }

  void _start() {
    _startedAt = (widget.now ?? DateTime.now)();
    _elapsed = Duration.zero;
    _tick?.cancel();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _elapsed = (widget.now ?? DateTime.now)().difference(_startedAt!));
    });
  }

  @override
  void didUpdateWidget(covariant ArenaLanding oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.searching && !oldWidget.searching) _start();
    if (!widget.searching && oldWidget.searching) {
      _startedAt = null;
      _tick?.cancel();
      _tick = null;
    }
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, bounds) {
      final seconds = _elapsed.inSeconds;
      final elapsedText = '${(seconds ~/ 60).toString().padLeft(2, '0')}:${(seconds % 60).toString().padLeft(2, '0')}';
      final width = bounds.maxWidth;
      final height = bounds.maxHeight;
      const imageTop = 0.0;
      final imageHeight = height - imageTop;
      // Scale controls with the original 964×1632 artwork, not just the
      // viewport: BoxFit.cover crops vertically in wider browser windows.
      const sourceRatio = 964 / 1632;
      const frameBottomInArt = .875;
      final artWidth = math.min(
        width,
        math.min(
          height * .70,
          (height - 70).clamp(1.0, double.infinity) *
              sourceRatio / frameBottomInArt,
        ),
      );
      final renderedArtHeight = math.max(height, artWidth / sourceRatio);
      // Match the gilded button painted into the original image.
      final ctaTop = renderedArtHeight * .735;
      final ctaHeight = renderedArtHeight * .14;
      // Raise the title and its tappable area by approximately 1.5 cm,
      // while keeping the painted frame and PvP quota in place.
      // Limit the offset on shorter viewports so the title remains visible.
      final titleRise = math.min(56.0, renderedArtHeight * .08);
      // Reserve the reward-row height even while the server quota is loading.
// Otherwise the START/CANCEL image abruptly shrinks when rewardRemaining
// changes from null to a number on app startup.
final quotaHeight = renderedArtHeight * .034;
      // START/CANCEL art is 2:1. The old image was height-limited by the
      // button row, so changing only width did not make it visually bigger.
      // Double the visible graphic height and its tap area while preserving
      // their center and the PvP reward row's original position.
      final oldButtonHeight = ctaHeight - quotaHeight;
      final buttonGrowth = oldButtonHeight / 2;
      final graphicWidth = math.min(artWidth * .95, oldButtonHeight * 4);
      final small = height < 650;
      final swordsSize = small ? 76.0 : 106.0;
      return ColoredBox(
        color: const Color(0xff170f16),
        child: Center(
          child: SizedBox(
            width: artWidth,
            height: height,
            child: Stack(
              fit: StackFit.expand,
              children: [
                Positioned.fill(
                  top: imageTop,
                  child: Image.asset(
                    'assets/idle/arena/arena-senza-logo.png',
                    fit: BoxFit.cover,
                    alignment: Alignment.topCenter,
                    filterQuality: FilterQuality.medium,
                    cacheWidth: 1080,
                  ),
                ),
                if (TickerMode.valuesOf(context).enabled)
                  Positioned(
                    top: height * .035, left: 0, right: 0, height: height * .37,
                    child: IgnorePointer(key: widget.tutorialTargets?.anchor('arena.logo'), child: arenaLogo()),
                  ),
                Positioned(top: 0, left: 0, right: 0, child: KeyedSubtree(
                  key: widget.tutorialTargets?.header,
                  child: widget.header,
                )),
                if (!widget.searching && widget.onTutorial != null)
                  Positioned(
                    top: math.max(70.0, MediaQuery.paddingOf(context).top + 68),
                    right: 4,
                    child: IconButton(
                      key: const Key('home-tutorial-info'),
                      tooltip: context.tr('HOME TUTORIAL'),
                      style: IconButton.styleFrom(
                        backgroundColor: const Color(0xcf101c30),
                        foregroundColor: const Color(0xffffe1a0),
                      ),
                      onPressed: widget.onTutorial,
                      icon: const Icon(Icons.info_outline),
                    ),
                  ),
                if (widget.searching)
                Positioned(
                  top: imageTop + imageHeight * (small ? .455 : .49),
                  left: 0,
                  right: 0,
                  child: Center(
                    child: RepaintBoundary(
                      child: DuelingSwords(
                        size: swordsSize,
                        fighting: widget.searching,
                      ),
                    ),
                  ),
                ),
                if (widget.hint.isNotEmpty)
                  Positioned(
                    top: imageTop + imageHeight * .425,
                    left: artWidth * .09,
                    right: artWidth * .09,
                    child: Text(
                      widget.hint,
                      maxLines: 2,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: const Color(0xffffe5af),
                        fontFamily: 'Georgia',
                        fontSize: small ? 10 : 12,
                        fontWeight: FontWeight.w700,
                        shadows: const [
                          Shadow(color: Colors.black, blurRadius: 7),
                        ],
                      ),
                    ),
                  ),
                Positioned(
                  key: const Key('arena-painted-cta-anchor'),
                  // Shift the actual tap area, not just the image rendering:
                  // a Transform outside its parent's bounds cannot hit-test.
                  top: imageTop + ctaTop - titleRise - buttonGrowth,
                  left: artWidth * .025,
                  right: artWidth * .025,
                  height: ctaHeight + titleRise + buttonGrowth,
                  child: Column(
                    children: [
                      Expanded(
                        child: Semantics(
                          button: true,
                          label: widget.searching
                              ? context.tr('CANCEL')
                              : context.tr('START MATCH'),
                          child: InkWell(
                            key: const Key('find-live-match'),
                            onTap: widget.searching ? widget.onCancel : widget.onStart,
                            borderRadius: BorderRadius.circular(20),
                            child: Center(
                              child: SizedBox(
                                key: widget.tutorialTargets?.startMatch,
                                width: graphicWidth,
                                height: graphicWidth / 2,
                                child: Image.asset(
                                  widget.searching
                                      ? 'assets/idle/arena/cancel.webp'
                                      : 'assets/idle/arena/start.webp',
                                  key: Key(widget.searching
                                      ? 'arena-cancel-image'
                                      : 'arena-start-image'),
                                  fit: BoxFit.contain,
                                  filterQuality: FilterQuality.high,
                                  excludeFromSemantics: true,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                      if (widget.searching)
                        Padding(padding: const EdgeInsets.only(top: 6, bottom: 2),
                          child: Text(elapsedText, key: const Key('pvp-search-elapsed'),
                            style: const TextStyle(color: Color(0xffffdc83),
                              fontSize: 12, fontWeight: FontWeight.bold))),
                      // The spacer retains the original PvP counter position,
                      // while both image variants share the exact same tap area.
                      SizedBox(
                        height: titleRise + quotaHeight - buttonGrowth,
                        child: widget.rewardRemaining == null
                            ? const SizedBox.shrink()
                            : Align(
                                alignment: Alignment.bottomCenter,
                                child: SizedBox(
                                  height: quotaHeight,
                                  child: Center(
                                    child: FittedBox(
                                      key: widget.tutorialTargets?.anchor('arena.reward'),
                                      fit: BoxFit.scaleDown,
                                      child: Text(
                                        '${context.tr('PvP rewards left (24h)')}: ${widget.rewardRemaining}/${widget.rewardLimit}',
                                        key: const Key('pvp-rewards-remaining'),
                                        maxLines: 1,
                                        textAlign: TextAlign.center,
                                        style: TextStyle(
                                          color: const Color(0xffffdfa8),
                                          fontFamily: 'Georgia',
                                          fontSize: (artWidth * .025).clamp(8.0, 11.0).toDouble(),
                                          fontWeight: FontWeight.w700,
                                          shadows: const [
                                            Shadow(color: Colors.black, blurRadius: 7),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                      ),
                    ],
                  ),
                ),
                if (!widget.searching && widget.onAdventure != null)
                  Positioned(
                    bottom: height - (ctaTop - titleRise - buttonGrowth) + 2,
                    left: artWidth * .19, right: artWidth * .19,
                    height: height * .132,
                    child: Semantics(
                      key: widget.tutorialTargets?.adventure,
                      button: true, label: context.tr('Adventure'),
                      child: GestureDetector(
                        key: const Key('arena-adventure'),
                        behavior: HitTestBehavior.opaque,
                        onTap: widget.onAdventure,
                        child: Center(child: AspectRatio(
                          aspectRatio: 724 / 293,
                          child: ClipPath(clipper: const _AdventureFrame(),
                            child: Image.asset('assets/idle/arena/adventure.webp')),
                        )),
                      ),
                    ),
                  ),
                Positioned(
                  right: artWidth * .016, top: height * .38,
                  child: Column(children: [
                    if (widget.onLeaderboard != null)
                      KeyedSubtree(key: widget.tutorialTargets?.leaderboard,
                        child: _homeIcon('pvp-leaderboard', 'ranking', context.tr('PVP LEAGUES'), widget.onLeaderboard, height)),
                    if (widget.onClans != null)
                      KeyedSubtree(key: widget.tutorialTargets?.clans,
                        child: _homeIcon('arena-clans', 'gilde', context.tr('CLANS'), widget.onClans, height)),
                    KeyedSubtree(key: widget.tutorialTargets?.shop,
                      child: _homeIcon('arena-shop', 'shop', 'Shop', null, height)),
                  ]),
                ),
              ],
            ),
          ),
        ),
      );
    },
  );
}


Widget _homeIcon(String key, String image, String label, VoidCallback? tap, double height) {
  final size = (height * .077).clamp(40.0, 60.0);
  return Padding(
    padding: const EdgeInsets.only(bottom: 5),
    child: Semantics(label: label, button: true, enabled: tap != null,
      child: GestureDetector(key: Key(key), onTap: tap,
        child: SizedBox.square(dimension: size, child: Stack(children: [
          Positioned.fill(child: ClipOval(child: Image.asset('assets/idle/arena/$image.webp'))),
          if (tap == null) const Positioned(right: 0, bottom: 0, child: CircleAvatar(
            radius: 11, backgroundColor: Color(0xff211d31),
            child: Icon(Icons.lock, size: 15, color: Color(0xffffdf93)))),
        ])),
      )),
  );
}

// Follow the gold outline so the source artwork's caption stays outside the button.
class _AdventureFrame extends CustomClipper<Path> {
  const _AdventureFrame();
  @override
  Path getClip(Size size) {
    final path = Path()..moveTo(5,153)..lineTo(47,113)..lineTo(46,80)
      ..lineTo(74,42)..lineTo(120,58)..lineTo(311,58)..lineTo(362,0)
      ..lineTo(412,58)..lineTo(603,58)..lineTo(650,42)..lineTo(680,80)
      ..lineTo(677,112)..lineTo(722,153)..lineTo(678,194)..lineTo(678,224)
      ..lineTo(650,264)..lineTo(605,246)..lineTo(411,246)..lineTo(362,292)
      ..lineTo(313,246)..lineTo(120,246)..lineTo(74,264)..lineTo(46,225)
      ..lineTo(47,193)..close();
    return path.transform(Matrix4.diagonal3Values(size.width/724, size.height/293, 1).storage);
  }

  @override
  bool shouldReclip(_AdventureFrame oldClipper) => false;
}

class DuelingSwords extends StatefulWidget {
  const DuelingSwords({super.key, required this.size, required this.fighting});
  final double size;
  final bool fighting;

  @override
  State<DuelingSwords> createState() => _DuelingSwordsState();
}

class _DuelingSwordsState extends State<DuelingSwords>
    with SingleTickerProviderStateMixin {
  late final AnimationController controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 820),
  );

  @override
  void initState() {
    super.initState();
    if (widget.fighting) controller.repeat();
  }

  @override
  void didUpdateWidget(covariant DuelingSwords oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.fighting == oldWidget.fighting) return;
    if (widget.fighting) {
      controller.repeat();
    } else {
      controller.stop();
      controller.value = 0;
    }
  }

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    return SizedBox(
      width: widget.size,
      height: widget.size,
      child: AnimatedBuilder(
        animation: controller,
        builder: (context, child) {
          final swing = widget.fighting && !reduceMotion
              ? math.sin(controller.value * math.pi * 2) * .22
              : 0.0;
          final flash = widget.fighting && !reduceMotion
              ? math
                    .pow(
                      math.max(0, math.cos(controller.value * math.pi * 4)),
                      8,
                    )
                    .toDouble()
              : 0.0;
          return Stack(
            alignment: Alignment.center,
            children: [
              Transform.rotate(
                angle: -.64 + swing,
                child: CustomPaint(
                  size: Size(widget.size * .72, widget.size * .72),
                  painter: const _SwordPainter(),
                ),
              ),
              Transform.rotate(
                angle: .64 - swing,
                child: CustomPaint(
                  size: Size(widget.size * .72, widget.size * .72),
                  painter: const _SwordPainter(),
                ),
              ),
              if (flash > .02)
                Container(
                  width: 9 + flash * 17,
                  height: 9 + flash * 17,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: const Color(0xffffe9ac)
                        .withValues(alpha: flash * .9),
                    boxShadow: [
                      BoxShadow(
                        color: const Color(0xffffd58a).withValues(alpha: flash),
                        blurRadius: 20,
                      ),
                    ],
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}

class _SwordPainter extends CustomPainter {
  const _SwordPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final x = size.width / 2;
    final blade = Path()
      ..moveTo(x, size.height * .02)
      ..lineTo(x + size.width * .075, size.height * .24)
      ..lineTo(x + size.width * .048, size.height * .67)
      ..lineTo(x - size.width * .048, size.height * .67)
      ..lineTo(x - size.width * .075, size.height * .24)
      ..close();
    canvas.drawPath(
      blade,
      Paint()
        ..shader = const LinearGradient(
          colors: [Color(0xff91a7bb), Color(0xffffffff), Color(0xff6b8fae)],
        ).createShader(Rect.fromLTWH(0, 0, size.width, size.height)),
    );
    canvas.drawLine(
      Offset(x, size.height * .11),
      Offset(x, size.height * .67),
      Paint()
        ..color = const Color(0xffeff9ff)
        ..strokeWidth = 1.5,
    );
    final gold = Paint()..color = const Color(0xffffc76c);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: Offset(x, size.height * .7),
          width: size.width * .38,
          height: size.height * .07,
        ),
        const Radius.circular(3),
      ),
      gold,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: Offset(x, size.height * .82),
          width: size.width * .08,
          height: size.height * .22,
        ),
        const Radius.circular(3),
      ),
      Paint()..color = const Color(0xff63341d),
    );
    canvas.drawCircle(Offset(x, size.height * .94), size.width * .055, gold);
  }

  @override
  bool shouldRepaint(covariant _SwordPainter oldDelegate) => false;
}
