import 'dart:js_interop';

import 'package:web/web.dart' as web;

/// One media element, and only the active chapter's MP3 is requested.
class TutorialVoice {
  web.HTMLAudioElement? _audio;
  String? _file;
  int _playRequest = 0;
  double get seconds => _audio?.currentTime ?? 0;
  bool get ended => _audio?.ended ?? false;

  Future<bool> play(String file, double position) async {
    final request = ++_playRequest;
    final audio = _audio ??= web.HTMLAudioElement()..preload = 'none';
    try {
      if (_file != file) {
        audio.pause();
        audio.src = Uri.base
            .resolve('assets/${Uri(path: 'assets/idle/tutorial/$file')}')
            .toString();
        _file = file;
      }
      if (position == 0 || (audio.currentTime - position).abs() > .5) {
        audio.currentTime = position;
      }
      await audio.play().toDart.timeout(const Duration(seconds: 6));
      return request == _playRequest && identical(_audio, audio);
    } catch (_) {
      if (request == _playRequest) audio.pause();
      return false;
    }
  }

  void pause() {
    _playRequest++;
    _audio?.pause();
  }

  void seek(double seconds) {
    final audio = _audio;
    if (audio != null) audio.currentTime = seconds;
  }

  void dispose() {
    _playRequest++;
    final audio = _audio;
    _audio = null;
    _file = null;
    if (audio == null) return;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
}
