import 'dart:async';

import 'package:flutter/material.dart';

class AdventureQuota extends StatefulWidget {
  const AdventureQuota({super.key, required this.language, required this.load});
  final String language;
  final Future<Map<String, dynamic>> Function()? load;
  @override
  AdventureQuotaState createState() => AdventureQuotaState();
}

class AdventureQuotaState extends State<AdventureQuota> {
  static const labels = {
    'it': [
      'Estrazioni con bottino rimaste',
      'Reset tra',
      'Puoi uscire, ma senza ricompense',
      'Prova senza ricompense',
      'Riprova',
    ],
    'en': [
      'Rewarded extractions left',
      'Resets in',
      'You can extract without rewards',
      'Practice without rewards',
      'Retry',
    ],
    'es': [
      'Extracciones con botín restantes',
      'Reinicio en',
      'Puedes salir sin recompensas',
      'Práctica sin recompensas',
      'Reintentar',
    ],
    'de': [
      'Verbleibende Bergungen mit Beute',
      'Zurücksetzung in',
      'Ausstieg ohne Belohnung möglich',
      'Übung ohne Belohnung',
      'Erneut versuchen',
    ],
    'ja': ['報酬付き脱出の残り回数', 'リセットまで', '報酬なしで脱出できます', '練習・報酬なし', '再試行'],
    'ko': ['보상 탈출 잔여 횟수', '초기화까지', '보상 없이 탈출 가능', '연습 · 보상 없음', '다시 시도'],
    'zh': ['剩余奖励撤离次数', '重置倒计时', '可撤离，但无奖励', '练习模式，无奖励', '重试'],
  };
  Timer? timer;
  int? remaining;
  int seconds = 0;
  bool failed = false, practice = false;
  int revision = 0;

  @override
  void initState() {
    super.initState();
    refresh();
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  Future<void> refresh() async {
    timer?.cancel();
    final request = ++revision;
    final load = widget.load;
    setState(() {
      remaining = null;
      failed = false;
      practice = load == null;
    });
    if (load == null) return;
    try {
      final data = await load();
      if (!mounted || request != revision) return;
      if (data['practice'] == true) {
        setState(() => practice = true);
        return;
      }
      final duration = (data['resetAt'] as int) - (data['now'] as int);
      if (duration <= 0) throw const FormatException();
      final until = DateTime.now().add(Duration(milliseconds: duration));
      setState(() {
        remaining = data['remaining'] as int;
        seconds = (duration / 1000).ceil();
      });
      timer = Timer.periodic(const Duration(seconds: 1), (_) {
        final left = until.difference(DateTime.now()).inMilliseconds;
        if (left <= 0) {
          refresh();
          return;
        }
        setState(() => seconds = (left / 1000).ceil());
      });
    } catch (_) {
      if (mounted && revision == request) setState(() => failed = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = labels[widget.language] ?? labels['en']!;
    final time = [
      seconds ~/ 3600,
      seconds ~/ 60 % 60,
      seconds % 60,
    ].map((n) => n.toString().padLeft(2, '0')).join(':');
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.fromLTRB(12, 6, 12, 0),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xff13243b),
        border: Border.all(color: const Color(0xff957343)),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            practice ? t[3] : '${t[0]}  ${remaining ?? "—"}/2',
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: Color(0xffffda8b),
              fontWeight: FontWeight.bold,
            ),
          ),
          if (failed) TextButton(onPressed: refresh, child: Text(t[4])),
          if (remaining != null)
            Text(
              '${t[1]}  $time',
              style: const TextStyle(
                color: Colors.white,
                fontFeatures: [FontFeature.tabularFigures()],
              ),
            ),
          if (remaining == 0)
            Text(
              t[2],
              textAlign: TextAlign.center,
              style: const TextStyle(color: Color(0xffffab88)),
            ),
        ],
      ),
    );
  }
}
