import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/tutorial/home_tutorial_flow.dart';

void main() {
  test('navigation only advances when the real requested tab is selected', () {
    final flow = GuildTrainingFlow(rewatch: false, alreadyPulled: false);
    flow.moveTo(500);
    expect(flow.action, TrainingAction.cards);
    expect(flow.allowTab(2), isFalse);
    expect(flow.selectedTab(2), isFalse);
    expect(flow.chapter, 0);
    expect(flow.selectedTab(1), isTrue);
    expect(flow.chapter, 1);
    expect(flow.elapsed, 0);
  });

  test('the first guide permits one accepted free pull, not a paid or repeated pull', () {
    final flow = GuildTrainingFlow(rewatch: false, alreadyPulled: false);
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
        rewatch: rewatch,
        alreadyPulled: alreadyPulled,
      );
      reachPull(flow);
      expect(flow.action, isNull);
      expect(flow.beginPull(free: true), isFalse);
    }
    final flow = GuildTrainingFlow(rewatch: false, alreadyPulled: false);
    reachPull(flow);
    flow.skipFreePull();
    expect(flow.action, isNull);
    expect(flow.didPull, isFalse);
  });
}

void reachPull(GuildTrainingFlow flow) {
  flow.moveTo(500);
  flow.selectedTab(1);
  flow.moveTo(500);
  flow.completeAction(TrainingAction.openCard);
  flow.moveTo(500);
  flow.completeAction(TrainingAction.closeCard);
  flow.moveTo(500);
  flow.selectedTab(4);
  flow.moveTo(500);
  flow.selectedTab(2);
  flow.moveTo(500);
  flow.completeAction(TrainingAction.openInfo);
  flow.moveTo(500);
  flow.completeAction(TrainingAction.closeInfo);
}
