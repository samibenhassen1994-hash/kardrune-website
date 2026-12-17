class TutorialVoice {
  double get seconds => 0;
  bool get ended => false;
  Future<bool> play(String file, double position) async => false;
  void pause() {}
  void seek(double seconds) {}
  void dispose() {}
}
