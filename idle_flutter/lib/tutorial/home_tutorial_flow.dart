import 'home_tutorial_data.dart';

enum TrainingAction {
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
  GuildTrainingFlow({
    required this.rewatch,
    required this.alreadyPulled,
    this.chapter = 0,
  });

  final bool rewatch, alreadyPulled;
  final int chapter;
  double elapsed = 0;
  bool didPull = false, pulling = false;
  final _cleared = <TrainingAction>{};
  TrainingAction? action;

  GuideChapter get script => guildMasterChapters[chapter];
  bool get finished => elapsed >= script.seconds && action == null;
  bool get mayPull => !rewatch && !alreadyPulled && !didPull;
  GuideBeat get beat => script.beats.lastWhere((beat) => beat.at <= elapsed);

  List<(double, TrainingAction)> get _gates => switch (chapter) {
    0 => const [],
    1 => [(25.42, TrainingAction.openCard), (36.54, TrainingAction.closeCard)],
    2 => const [],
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

  bool completeAction(TrainingAction completed) {
    if (action != completed || completed == TrainingAction.freePull) {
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
