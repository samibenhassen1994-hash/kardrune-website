const _menuTracks = {'home_music', 'summon_music', 'shop_music'};

/// Keep the persisted music preference unchanged; mix only the current track.
double mixedMusicGain(String? track, double preference, double battleMix) =>
    preference * battleMix * (_menuTracks.contains(track) ? .55 : 1);
