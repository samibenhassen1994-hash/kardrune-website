import 'dart:async';

import 'package:flutter/widgets.dart';

import 'home_tutorial_flow.dart';
import 'tutorial_voice.dart';

class HomeTutorialTargets {
  final _keys = <String, GlobalKey>{};
  GlobalKey anchor(String id) =>
      _keys.putIfAbsent(id, () => GlobalKey(debugLabel: id));
  BuildContext? contextFor(String id) => _keys[id]?.currentContext;
  GlobalKey get header => anchor('arena.header');
  GlobalKey get startMatch => anchor('arena.start');
  GlobalKey get adventure => anchor('arena.adventure');
  GlobalKey get leaderboard => anchor('arena.ranking');
  GlobalKey get clans => anchor('arena.clans');
  GlobalKey get shop => anchor('arena.shop');
  GlobalKey get navigation => anchor('arena.nav');
}

class GuildTutorialController extends ChangeNotifier {
  final targets = HomeTutorialTargets();
  final _voice = TutorialVoice();
  final _clock = Stopwatch();
  Timer? _timer;
  GuildTrainingFlow? flow;
  bool started = false, playing = false, _usingVoice = false;
  bool voiceUnavailable = false;
  bool suspendForResult = false;
  int _playAttempt = 0;
  double _silentStart = 0;

  bool get active => flow != null;
  bool get allowsInput => !active || suspendForResult;

  void open({
    required int chapter,
    required bool rewatch,
    required bool alreadyPulled,
    bool autoplay = false,
  }) {
    if (active) return;
    flow = GuildTrainingFlow(
      rewatch: rewatch,
      alreadyPulled: alreadyPulled,
      chapter: chapter,
    );
    started = false;
    voiceUnavailable = false;
    if (autoplay) {
      start();
    } else {
      notifyListeners();
    }
  }

  void start() {
    if (!active || started) return;
    started = true;
    _play();
  }

  void _play() {
    final current = flow;
    if (current == null ||
        current.action != null ||
        current.finished ||
        suspendForResult) {
      notifyListeners();
      return;
    }
    _timer?.cancel();
    final attempt = ++_playAttempt;
    playing = true;
    final startAt = current.elapsed;
    _silentStart = startAt;
    _clock
      ..reset()
      ..stop();
    notifyListeners();
    // Starts in the user gesture whenever possible; blocked audio uses the
    // same timing for captions rather than making the guide unusable.
    unawaited(
      _voice.play(current.script.audio, startAt).then((withVoice) {
        if (!identical(flow, current) || attempt != _playAttempt) return;
        _usingVoice = withVoice;
        voiceUnavailable = !withVoice;
        if (!withVoice) _clock.start();
        notifyListeners();
        _timer = Timer.periodic(const Duration(milliseconds: 125), (_) {
          final seconds = _usingVoice
              ? (_voice.ended ? current.script.seconds : _voice.seconds)
              : _silentStart + _clock.elapsedMilliseconds / 1000;
          current.moveTo(seconds);
          if (current.action != null || current.finished) {
            _pause();
            _voice.seek(current.elapsed);
          }
          notifyListeners();
        });
      }),
    );
  }

  void _pause() {
    _playAttempt++;
    playing = false;
    _timer?.cancel();
    _clock.stop();
    _voice.pause();
  }

  void seek(double seconds) {
    final current = flow;
    if (current == null || current.action != null) return;
    final resume = playing;
    _pause();
    current.moveTo(seconds);
    if (current.action == null) _voice.seek(current.elapsed);
    if (resume) {
      _play();
    } else {
      notifyListeners();
    }
  }

  void enableVoice() {
    if (voiceUnavailable) _play();
  }

  bool get opensCard => flow?.action == TrainingAction.openCard;

  void matched(TrainingAction action) {
    if (flow?.completeAction(action) != true) return;
    _play();
  }

  bool beginFreePull() => flow?.beginPull(free: true) ?? false;

  void pullFinished({required bool success, required bool revealing}) {
    flow?.pullFinished(success: success);
    if (!active) return;
    suspendForResult = success && revealing;
    if (suspendForResult) {
      notifyListeners();
    } else {
      _play();
    }
  }

  void resumeAfterResult() {
    if (!suspendForResult) return;
    suspendForResult = false;
    _play();
  }

  void continueWithoutPull() {
    flow?.skipFreePull();
    _play();
  }

  void close() {
    if (!active) return;
    _pause();
    _voice.dispose();
    started = false;
    voiceUnavailable = false;
    flow = null;
    suspendForResult = false;
    notifyListeners();
  }

  @override
  void dispose() {
    _pause();
    _voice.dispose();
    super.dispose();
  }
}
