import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/tutorial/home_tutorial_flow.dart';

void main() {
  test('Arena and Forge close independently with no tab change', () {
    for (final (chapter, id) in [(0, 'arena'), (2, 'forge')]) {
      final flow = GuildTrainingFlow(chapter: chapter, rewatch: false);
      flow.moveTo(500);
      expect(flow.finished, isTrue);
      expect(flow.chapter, chapter);
      expect(flow.script.id, id);
      expect(flow.action, isNull);
    }
  });

  test('Forge guide describes the card shown without pretending its stat is capped', () {
    final flow = GuildTrainingFlow(chapter: 2, rewatch: false);
    flow.moveTo(25.6);
    expect(flow.beat.target, 'cap');
    expect(flow.beat.caption, isNot(contains('già al massimo')));
  });

  test('first Summon asks for one test pull, then one practice choice', () {
    final flow = GuildTrainingFlow(chapter: 3, rewatch: false);
    expect(flow.completeAction(TrainingAction.testPull), isFalse);
    reachPull(flow);
    expect(flow.action, TrainingAction.testPull);
    expect(flow.showingComparison, isFalse);
    expect(flow.completeAction(TrainingAction.testPull), isTrue);
    expect(flow.showingComparison, isTrue);
    expect(flow.revealingPractice, isTrue);
    flow.moveTo(68.12);
    expect(flow.elapsed, 40.92);
    expect(flow.completePracticeReveal(), isTrue);
    expect(flow.completePracticeReveal(), isFalse);
    expect(flow.completeAction(TrainingAction.testPull), isFalse);
    expect(flow.completeAction(TrainingAction.choosePracticeCard), isFalse);
    flow.moveTo(68.12);
    expect(flow.action, TrainingAction.choosePracticeCard);
    expect(flow.showingComparison, isTrue);
    expect(flow.completeAction(TrainingAction.choosePracticeCard), isTrue);
    expect(flow.showingComparison, isFalse);
    flow.moveTo(40.92);
    expect(flow.action, isNull);
  });

  test('replay shows an example without asking for a test pull or choice', () {
    final flow = GuildTrainingFlow(chapter: 3, rewatch: true);
    reachPull(flow);
    expect(flow.showingComparison, isTrue);
    expect(flow.action, isNull);
    expect(flow.completeAction(TrainingAction.testPull), isFalse);
    flow.moveTo(68.12);
    expect(flow.action, isNull);
    expect(flow.showingComparison, isFalse);
  });
}

void reachPull(GuildTrainingFlow flow) {
  flow.moveTo(500);
  flow.completeAction(TrainingAction.openInfo);
  flow.moveTo(500);
  flow.completeAction(TrainingAction.closeInfo);
}
