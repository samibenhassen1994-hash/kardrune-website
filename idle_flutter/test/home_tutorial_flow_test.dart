import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/tutorial/home_tutorial_flow.dart';

void main() {
  test('Arena and Forge close independently with no tab change', () {
    for (final (chapter, id) in [(0, 'arena'), (2, 'forge')]) {
      final flow = GuildTrainingFlow(
        chapter: chapter,
        rewatch: false,
        alreadyPulled: false,
      );
      flow.moveTo(500);
      expect(flow.finished, isTrue);
      expect(flow.chapter, chapter);
      expect(flow.script.id, id);
      expect(flow.action, isNull);
    }
  });

  test('the first guide permits one accepted free pull, not a paid or repeated pull', () {
    final flow = GuildTrainingFlow(
      chapter: 3,
      rewatch: false,
      alreadyPulled: false,
    );
    expect(flow.beginPull(free: true), isFalse);
    reachPull(flow);
    expect(flow.action, TrainingAction.freePull);
    expect(flow.beginPull(free: false), isFalse);
    expect(flow.beginPull(free: true), isTrue);
    expect(flow.beginPull(free: true), isFalse);
    flow.pullFinished(success: false);
    expect(flow.action, TrainingAction.freePull);
    expect(flow.beginPull(free: true), isTrue);
    flow.pullFinished(success: true);
    expect(flow.didPull, isTrue);
    expect(flow.beginPull(free: true), isFalse);
    flow.moveTo(0);
    flow.moveTo(41);
    expect(flow.beginPull(free: true), isFalse);
  });

  test('rewatch, earlier pulls and lack of a free charge never require a paid pull', () {
    for (final (rewatch, alreadyPulled) in [(true, false), (false, true)]) {
      final flow = GuildTrainingFlow(
        chapter: 3,
        rewatch: rewatch,
        alreadyPulled: alreadyPulled,
      );
      reachPull(flow);
      expect(flow.action, isNull);
      expect(flow.beginPull(free: true), isFalse);
    }
    final flow = GuildTrainingFlow(
      chapter: 3,
      rewatch: false,
      alreadyPulled: false,
    );
    reachPull(flow);
    flow.skipFreePull();
    expect(flow.action, isNull);
    expect(flow.didPull, isFalse);
  });
}

void reachPull(GuildTrainingFlow flow) {
  flow.moveTo(500);
  flow.completeAction(TrainingAction.openInfo);
  flow.moveTo(500);
  flow.completeAction(TrainingAction.closeInfo);
}
