import 'package:flutter/material.dart';

class SummonVideo extends StatelessWidget {
  const SummonVideo({super.key, required this.onComplete});
  final VoidCallback onComplete;
  @override
  Widget build(BuildContext context) {
    WidgetsBinding.instance.addPostFrameCallback((_) => onComplete());
    return const SizedBox.shrink();
  }
}

class SummonReveal extends StatelessWidget {
  const SummonReveal({
    super.key,
    required this.asset,
    required this.attack,
    required this.crit,
    required this.hp,
    required this.skill,
    required this.tint,
    required this.onReveal,
    required this.onEnd,
  });
  final String asset, skill, tint;
  final int attack, crit, hp;
  final VoidCallback onReveal, onEnd;
  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}
