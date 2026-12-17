import 'package:flutter/material.dart';

import '../../localization/kr_localizations.dart';
import '../../theme/kardrune_theme.dart';

/// The gate is presentation only. The caller still owns authentication,
/// practice mode, and the transition to the account screen.
class GuestEntryDialog extends StatelessWidget {
  const GuestEntryDialog({
    super.key,
    required this.allowPractice,
    this.onPlay,
    this.onSecondary,
    this.onClose,
    this.onRetry,
    this.status,
    this.busy = false,
  });

  final bool allowPractice;
  final VoidCallback? onPlay, onSecondary, onClose, onRetry;
  final String? status;
  final bool busy;

  static const _gold = KardRuneTheme.gold;
  static const _paper = KardRuneTheme.parchment;
  static const _ink = Color(0xff091526);

  @override
  Widget build(BuildContext context) => Dialog(
    key: const Key('kr-guest-entry'),
    backgroundColor: Colors.transparent,
    elevation: 0,
    insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
    child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 374),
      child: Stack(
        children: [
          Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xff183353), _ink, Color(0xff101f36)],
                  stops: [0, .66, 1],
                ),
                borderRadius: BorderRadius.circular(13),
                boxShadow: const [
                  BoxShadow(
                    color: Color(0xbb000000),
                    blurRadius: 28,
                    offset: Offset(0, 9),
                  ),
                ],
              ),
            ),
          ),
          ClipRRect(
            borderRadius: BorderRadius.circular(13),
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(19, 0, 19, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  SizedBox(
                    height: 128,
                    child: Stack(
                      clipBehavior: Clip.none,
                      children: [
                        Positioned(
                          top: 0,
                          bottom: 0,
                          left: -19,
                          right: -19,
                          child: Image.asset(
                            'assets/idle/arena/arena-senza-logo.png',
                            alignment: const Alignment(0, .36),
                            fit: BoxFit.cover,
                            cacheWidth: 1080,
                            excludeFromSemantics: true,
                          ),
                        ),
                        const Positioned(
                          top: 0,
                          bottom: 0,
                          left: -19,
                          right: -19,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.topCenter,
                                end: Alignment.bottomCenter,
                                colors: [
                                  Color(0x44142338),
                                  Color(0x99203852),
                                  _ink,
                                ],
                                stops: [0, .52, 1],
                              ),
                            ),
                          ),
                        ),
                        if (onClose != null)
                          Positioned(
                            top: 6,
                            right: -12,
                            child: IconButton(
                              key: const Key('kr-guest-close'),
                              tooltip: context.tr('CANCEL'),
                              onPressed: onClose,
                              icon: const Icon(Icons.close, size: 20),
                              color: _paper,
                              style: IconButton.styleFrom(
                                backgroundColor: const Color(0xb8071426),
                              ),
                            ),
                          ),
                        Align(
                          alignment: Alignment.bottomCenter,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const _GuestSigil(),
                              const SizedBox(height: 12),
                              Text(
                                context
                                    .tr(allowPractice ? 'Adventure' : 'ARENA')
                                    .toUpperCase(),
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontFamily: 'Georgia',
                                  color: _gold,
                                  fontWeight: FontWeight.w700,
                                  fontSize: 11,
                                  letterSpacing: 4,
                                  shadows: [
                                    Shadow(color: Colors.black, blurRadius: 7),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 9),
                  Semantics(
                    header: true,
                    child: Text(
                      context.tr('ENTER KARDRUNE'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontFamily: 'Georgia',
                        color: _paper,
                        fontSize: 26,
                        fontWeight: FontWeight.w700,
                        height: 1.12,
                      ),
                    ),
                  ),
                  const SizedBox(height: 9),
                  Text(
                    context.tr(
                      'Play without email. Link an account later to recover your progress.',
                    ),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Color(0xffd9dfeb),
                      fontSize: 13,
                      height: 1.42,
                    ),
                  ),
                  if (status != null) ...[
                    const SizedBox(height: 10),
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        context.tr(status!),
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: busy ? _paper : const Color(0xffffcf91),
                          fontSize: 12,
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 17),
                  const _GuestDivider(),
                  const SizedBox(height: 17),
                  FilledButton(
                    key: const Key('start-guest-session'),
                    onPressed: onPlay,
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(50),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 13,
                      ),
                      backgroundColor: _gold,
                      foregroundColor: const Color(0xff22170b),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8),
                      ),
                      textStyle: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 13,
                        letterSpacing: .5,
                      ),
                    ),
                    child: Text(
                      context.tr('PLAY AS GUEST'),
                      textAlign: TextAlign.center,
                    ),
                  ),
                  const SizedBox(height: 9),
                  if (onRetry != null)
                    OutlinedButton(
                      key: const Key('kr-auth-retry'),
                      onPressed: onRetry,
                      child: Text(context.tr('RETRY CONNECTION')),
                    )
                  else
                    OutlinedButton(
                      key: const Key('kr-guest-secondary'),
                      onPressed: onSecondary,
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size.fromHeight(48),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 12,
                        ),
                        foregroundColor: _paper,
                        backgroundColor: const Color(0xff142a46),
                        side: const BorderSide(color: Color(0xff8e784f)),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(8),
                        ),
                        textStyle: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 12,
                          letterSpacing: .35,
                        ),
                      ),
                      child: Text(
                        context.tr(
                          allowPractice
                              ? 'PRACTICE ONLY'
                              : 'I ALREADY HAVE AN ACCOUNT',
                        ),
                        textAlign: TextAlign.center,
                      ),
                    ),
                ],
              ),
            ),
          ),
          const Positioned.fill(
            child: IgnorePointer(child: CustomPaint(painter: _GuestFrame())),
          ),
        ],
      ),
    ),
  );
}

class _GuestSigil extends StatelessWidget {
  const _GuestSigil();

  @override
  Widget build(BuildContext context) => SizedBox.square(
    dimension: 54,
    child: Stack(
      alignment: Alignment.center,
      children: [
        Transform.rotate(
          angle: .7853981634,
          child: Container(
            width: 39,
            height: 39,
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xff2e5b7c), Color(0xff10263d)],
              ),
              border: Border.all(color: KardRuneTheme.gold, width: 1.4),
              borderRadius: BorderRadius.circular(5),
              boxShadow: const [
                BoxShadow(color: Color(0xa1061426), blurRadius: 12),
              ],
            ),
          ),
        ),
        const Icon(
          Icons.shield_outlined,
          size: 29,
          color: KardRuneTheme.parchment,
        ),
      ],
    ),
  );
}

class _GuestDivider extends StatelessWidget {
  const _GuestDivider();

  @override
  Widget build(BuildContext context) => Row(
    children: [
      const Expanded(child: Divider(height: 1, color: Color(0xff665634))),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 9),
        child: Transform.rotate(
          angle: .7853981634,
          child: const ColoredBox(
            color: KardRuneTheme.gold,
            child: SizedBox.square(dimension: 5),
          ),
        ),
      ),
      const Expanded(child: Divider(height: 1, color: Color(0xff665634))),
    ],
  );
}

class _GuestFrame extends CustomPainter {
  const _GuestFrame();
  @override
  void paint(Canvas canvas, Size size) {
    final frame = Paint()
      ..color = const Color(0xffa58650)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        (Offset.zero & size).deflate(.6),
        const Radius.circular(13),
      ),
      frame,
    );
    frame.color = const Color(0xff5d4c32);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        (Offset.zero & size).deflate(4),
        const Radius.circular(10),
      ),
      frame,
    );
    frame.color = const Color(0xffe6c27a);
    frame.strokeWidth = 1.5;
    for (final (x, y) in [(1.0, 1.0), (-1.0, 1.0), (1.0, -1.0), (-1.0, -1.0)]) {
      canvas.save();
      canvas.translate(x > 0 ? 8 : size.width - 8, y > 0 ? 8 : size.height - 8);
      canvas.scale(x, y);
      canvas.drawPath(
        Path()
          ..moveTo(0, 12)
          ..lineTo(0, 4)
          ..lineTo(4, 0)
          ..lineTo(12, 0),
        frame,
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(covariant _GuestFrame oldDelegate) => false;
}
