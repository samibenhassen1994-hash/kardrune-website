import 'package:flutter_test/flutter_test.dart';
import 'package:idle_kardrune/services/menu_music_mix.dart';

void main() {
  test('lowers menu tracks but preserves the volume preference and combat mix', () {
    for (final track in ['home_music', 'summon_music', 'shop_music']) {
      expect(mixedMusicGain(track, .35, 1), closeTo(.1925, 1e-8));
      expect(mixedMusicGain(track, .8, 1), closeTo(.44, 1e-8));
      expect(mixedMusicGain(track, 0, 1), 0);
    }
    for (final track in ['battle_music', 'boss_battle_music', 'journey_music']) {
      expect(mixedMusicGain(track, .4, 1), .4);
      expect(mixedMusicGain(track, .4, .32), closeTo(.128, 1e-8));
    }
  });
}
