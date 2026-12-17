import 'home_tutorial_data.dart';

enum TrainingAction {
  openCard('cards.example'),
  closeCard('cards.close'),
  openInfo('summon.infoButton'),
  reopenInfo('summon.infoButton'),
  closeInfo('summon.closeInfo'),
  testPull('summon.free'),
  choosePracticeCard('');

  const TrainingAction(this.anchor);
  final String anchor;
}

class GuildTrainingFlow {
  GuildTrainingFlow({required this.rewatch, this.chapter = 0});

  final bool rewatch;
  final int chapter;
  double elapsed = 0;
  final _cleared = <TrainingAction>{};
  TrainingAction? action;

  GuideChapter get script => guildMasterChapters[chapter];
  bool get finished => elapsed >= script.seconds && action == null;
  bool get showingComparison =>
      chapter == 3 &&
      (action == null || action == TrainingAction.choosePracticeCard) &&
      elapsed >= 40.92 &&
      (elapsed < 68.12 || action == TrainingAction.choosePracticeCard);
  GuideBeat get beat => script.beats.lastWhere((beat) => beat.at <= elapsed);

  List<(double, TrainingAction)> get _gates => switch (chapter) {
    0 => const [],
    1 => [(25.42, TrainingAction.openCard), (36.54, TrainingAction.closeCard)],
    2 => const [],
    _ => [
      (15.44, TrainingAction.openInfo),
      (40.92, TrainingAction.closeInfo),
      if (!rewatch) (40.92, TrainingAction.testPull),
      if (!rewatch) (68.12, TrainingAction.choosePracticeCard),
      (74.2, TrainingAction.reopenInfo),
    ],
  };

  void moveTo(double seconds) {
    if (action != null) return;
    elapsed = seconds.clamp(0, script.seconds);
    _checkGate();
  }

  void _checkGate() {
    for (final (at, gate) in _gates) {
      if (elapsed >= at && !_cleared.contains(gate)) {
        elapsed = at;
        action = gate;
        return;
      }
    }
  }

  bool completeAction(TrainingAction completed) {
    if (action != completed) {
      return false;
    }
    _complete(completed);
    return true;
  }

  void _complete(TrainingAction completed) {
    _cleared.add(completed);
    action = null;
    _checkGate();
  }
}
