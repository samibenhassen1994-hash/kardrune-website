import 'home_tutorial_data.dart';

enum TrainingAction {
  cards('arena.cards'),
  forge('arena.forge'),
  summon('arena.summon'),
  openCard('cards.example'),
  closeCard('cards.close'),
  openInfo('summon.infoButton'),
  reopenInfo('summon.infoButton'),
  closeInfo('summon.closeInfo'),
  freePull('summon.free');

  const TrainingAction(this.anchor);
  final String anchor;
}

class GuildTrainingFlow {
  GuildTrainingFlow({required this.rewatch, required this.alreadyPulled});

  final bool rewatch, alreadyPulled;
  int chapter = 0;
  double elapsed = 0;
  bool didPull = false, pulling = false;
  final _cleared = <TrainingAction>{};
  TrainingAction? action;

  GuideChapter get script => guildMasterChapters[chapter];
  bool get finished =>
      chapter == guildMasterChapters.length - 1 &&
      elapsed >= script.seconds &&
      action == null;
  bool get mayPull => !rewatch && !alreadyPulled && !didPull;
  GuideBeat get beat => script.beats.lastWhere((beat) => beat.at <= elapsed);

  List<(double, TrainingAction)> get _gates => switch (chapter) {
    0 => [(script.seconds, TrainingAction.cards)],
    1 => [
      (25.42, TrainingAction.openCard),
      (36.54, TrainingAction.closeCard),
      (script.seconds, TrainingAction.forge),
    ],
    2 => [(script.seconds, TrainingAction.summon)],
    _ => [
      (15.44, TrainingAction.openInfo),
      (40.92, TrainingAction.closeInfo),
      if (mayPull) (40.92, TrainingAction.freePull),
      (74.2, TrainingAction.reopenInfo),
    ],
  };

  void moveTo(double seconds) {
    if (action != null || pulling) return;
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

  int? get actionTab => switch (action) {
    TrainingAction.cards => 1,
    TrainingAction.forge => 4,
    TrainingAction.summon => 2,
    _ => null,
  };

  bool allowTab(int tab) => actionTab == tab;

  bool selectedTab(int tab) {
    if (!allowTab(tab)) return false;
    chapter++;
    elapsed = 0;
    action = null;
    return true;
  }

  bool completeAction(TrainingAction completed) {
    if (action != completed ||
        completed == TrainingAction.freePull ||
        actionTab != null) {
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

  bool beginPull({required bool free}) {
    if (!free || !mayPull || action != TrainingAction.freePull || pulling) {
      return false;
    }
    pulling = true;
    return true;
  }

  void pullFinished({required bool success}) {
    if (!pulling) return;
    pulling = false;
    if (success) {
      didPull = true;
      _complete(TrainingAction.freePull);
    }
  }

  void skipFreePull() {
    if (action == TrainingAction.freePull && !pulling) {
      _complete(TrainingAction.freePull);
    }
  }
}
