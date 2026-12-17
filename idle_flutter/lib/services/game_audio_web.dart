import 'dart:async';
import 'dart:js_interop';
import 'dart:js_interop_unsafe';
import 'package:flutter/foundation.dart';
import 'package:web/web.dart' as web;

import 'menu_music_mix.dart';

class GameAudio extends ChangeNotifier {
  static const musicTracks = <String>{
    'home_music','battle_music','boss_battle_music','journey_music','shop_music','summon_music',
    'critical_story_music','fear_moment_story_music','fun_moment_story_music','quite_story_music',
    'sad_moment_story','suspance_story_music',
  };
  static const effects = <String>{
    'button_click','button_click_2','card_reveal','chest_reward','defeat','dice_roll',
    'evolution_audio','level_up','pop_up_notification','rune_absorb','rune_altar_spin',
    'rune_altar_victory','select_amount','victory','quick_swipe',
  };
  static const _prefix = 'idle-audio-v1-';
  bool musicEnabled = true, sfxEnabled = true;
  double musicVolume = .35, sfxVolume = .70;
  double _battleMix=1;
  double get effectiveMusicVolume =>
      mixedMusicGain(_track, musicVolume, _battleMix);

  void setBattleMix(bool active){
    final target=active ? 0.32 : 1.0;if(_battleMix==target)return;_battleMix=target;
    final gain=_musicGain?.gain,now=_context?.currentTime;
    if(gain!=null&&now!=null){gain.cancelScheduledValues(now);gain.setValueAtTime(gain.value,now);gain.linearRampToValueAtTime(effectiveMusicVolume,now+.35);}
  }
  web.AudioContext? _context;
  web.GainNode? _musicGain, _sfxGain;
  void _connect(web.HTMLAudioElement player, bool music) {
    _createContext();
    final context = _context!;
    context.createMediaElementSource(player).connect(music ? _musicGain! : _sfxGain!);
  }
  bool get _ios => RegExp(r'iPhone|iPad|iPod').hasMatch(web.window.navigator.userAgent);
  Timer? _musicSwitch;
  bool _disposed = false;
  final Map<String, web.AudioBuffer> _clickBuffers = {};
  final Map<String, web.HTMLAudioElement> _iosMusic = {};
  web.AudioBufferSourceNode? _clickSource;

  void _createContext() {
    if (_context != null) return;
    final context = _context = web.AudioContext();
    web.window.setProperty('kardruneAudioContext'.toJS, context);
    _musicGain = context.createGain()..gain.value = effectiveMusicVolume;
    _sfxGain = context.createGain()..gain.value = sfxVolume;
    _musicGain!.connect(context.destination);
    _sfxGain!.connect(context.destination);
  }

  Future<void> _prepareClick(String name) async {
    try {
      final response = await web.window.fetch('assets/assets/audio/sfx/$name.mp3'.toJS).toDart;
      if (!response.ok || _disposed) return;
      final bytes = await response.arrayBuffer().toDart;
      if (_disposed) return;
      final buffer = await _context!.decodeAudioData(bytes).toDart;
      if (!_disposed) _clickBuffers[name] = buffer;
    } catch (_) { /* Never queue a late click after a failed load. */ }
  }

  void _stopClick() {
    final source = _clickSource;
    _clickSource = null;
    if (source != null) { source.stop(); source.disconnect(); }
  }
  bool _unlocked = false;
  bool _suspended = false;
  void suspendMusic(bool value) {
    _suspended = value;
    if (value) { _music?.pause(); } else { _resume(); }
  }
  String? _track;
  web.HTMLAudioElement? _music;
  final Map<String, web.HTMLAudioElement> _sfx = {};
  late final web.EventListener _visibilityListener;

  late final web.EventListener _retryMusic;
  GameAudio() {
    // Safari can reject a track change that follows the network handshake.
    _retryMusic = ((web.Event _) {
      if (_unlocked && _music?.paused == true && !_disposed) {
        _context?.resume().toDart.ignore();
        _resume();
      }
    }).toJS;
    if (_ios) {
      web.window.addEventListener('pointerup',_retryMusic);
      web.window.addEventListener('arena-music-resume',_retryMusic);
    }
    _visibilityListener = ((web.Event _) {
      if (web.document.visibilityState == 'visible') { if (_unlocked) _context?.resume().toDart.ignore(); _resume(); } else {
        _stopClick();
        _music?.pause();
        for (final player in _sfx.values) { player.pause(); }
      }
    }).toJS;
    web.document.addEventListener('visibilitychange', _visibilityListener);
    final store = web.window.localStorage;
    musicEnabled = store.getItem('${_prefix}music') != 'false';
    sfxEnabled = store.getItem('${_prefix}sfx') != 'false';
    musicVolume = (double.tryParse(store.getItem('${_prefix}musicVolume') ?? '') ?? .35).clamp(0,1);
    sfxVolume = (double.tryParse(store.getItem('${_prefix}sfxVolume') ?? '') ?? .70).clamp(0,1);
    if (_ios) {
      _createContext();
      unawaited(_prepareClick('button_click'));
      unawaited(_prepareClick('button_click_2'));
    }
  }

  void unlock() {
    _createContext();
    if (_context!.state != 'running') _context!.resume().toDart.ignore();
    if (_unlocked) return;
    _unlocked = true;
    _resume();
  }

  void prepareSummon() {
    if (!sfxEnabled) return;
    unlock();
    for (final effect in ['quick_swipe','card_reveal','pop_up_notification','chest_reward','rune_absorb']) {
      if (!_clickBuffers.containsKey(effect)) unawaited(_prepareClick(effect));
    }
  }

  void prepareBattle() {
    unlock();
    for (final track in ['battle_music','boss_battle_music','fun_moment_story_music']) {
      _iosMusic.putIfAbsent(track, () {
        final player=web.HTMLAudioElement()..src='assets/assets/audio/music/$track.mp3'..preload='auto';
        _connect(player,true); player.load(); return player;
      });
    }
    for (final effect in ['victory','defeat','chest_reward','dice_roll','quick_swipe']) {
      if (!_clickBuffers.containsKey(effect)) unawaited(_prepareClick(effect));
    }
  }

  void music(String track) {
    if (!musicTracks.contains(track) || _track == track) return;
    _track = track;
    void change() {
      _music?.pause();
      // Keep just the requested track until music can actually play.
      // Assigning src here made Chrome download the entire Home MP3 at startup.
      _music = null;
      if (_unlocked) _resume();
    }
    if (_ios) {
      _musicSwitch?.cancel();
      _music?.pause();
      _musicSwitch = Timer(Duration.zero, change);
    } else { change(); }
  }

  void _resume() {
    if (_ios && (_musicSwitch?.isActive ?? false)) return;
    if (_suspended || !_unlocked || !musicEnabled || _track == null || web.document.visibilityState != 'visible') return;
    final track = _track!;
    final player = _music ??= _iosMusic.putIfAbsent(track, () {
      final audio = web.HTMLAudioElement()..preload = 'none';
      _connect(audio, true);
      return audio;
    });
    if (player.src.isEmpty) player.src = 'assets/assets/audio/music/$track.mp3';
    player.loop = true;
    player.preload = 'auto';
    _musicGain?.gain.value = effectiveMusicVolume;
    try { player.play().toDart.ignore(); } catch (_) { /* Audio is optional. */ }
  }

  void effect(String effect) {
    if (!_unlocked || !sfxEnabled || !effects.contains(effect)) return;
    if (_clickBuffers.containsKey(effect) || (_ios && (effect == 'button_click' || effect == 'button_click_2'))) {
      if (effect.startsWith('button_click')) _stopClick();
      final buffer = _clickBuffers[effect];
      if (buffer == null || web.document.visibilityState != 'visible') return;
      final source = _context!.createBufferSource()..buffer = buffer;
      if (effect.startsWith('button_click')) _clickSource=source;
      source.connect(_sfxGain!);
      source.addEventListener('ended', ((web.Event _) {
        source.disconnect();
        if (identical(_clickSource, source)) _clickSource = null;
      }).toJS);
      source.start();
      return;
    }
    final player = _sfx.putIfAbsent(effect, () {
      final audio = web.HTMLAudioElement()
        ..src = 'assets/assets/audio/sfx/$effect.mp3'..preload = 'auto';
      _connect(audio, false);
      return audio;
    });
    _sfxGain?.gain.value = sfxVolume;
    player.currentTime = 0;
    try { player.play().toDart.ignore(); } catch (_) { /* Audio is optional. */ }
  }

  void setMusicEnabled(bool value) {
    musicEnabled = value;
    web.window.localStorage.setItem('${_prefix}music', '$value');
    if (value) { _resume(); } else { _music?.pause(); }
    notifyListeners();
  }
  void setSfxEnabled(bool value) {
    sfxEnabled = value;
    if (!value) { _stopClick(); for (final player in _sfx.values) { player.pause(); } }
    web.window.localStorage.setItem('${_prefix}sfx', '$value');
    notifyListeners();
  }
  void setMusicVolume(double value) {
    musicVolume = value.clamp(0,1);
    web.window.localStorage.setItem('${_prefix}musicVolume', '$musicVolume');
    _musicGain?.gain.value = effectiveMusicVolume;
    notifyListeners();
  }
  void setSfxVolume(double value) {
    sfxVolume = value.clamp(0,1);
    _sfxGain?.gain.value = sfxVolume;
    web.window.localStorage.setItem('${_prefix}sfxVolume', '$sfxVolume');
    notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    if (_ios) {
      web.window.removeEventListener('pointerup',_retryMusic);
      web.window.removeEventListener('arena-music-resume',_retryMusic);
    }
    _musicSwitch?.cancel();
    _stopClick();
    for (final player in _iosMusic.values) { player.pause(); player.src = ''; }
    _iosMusic.clear();
    _clickBuffers.clear();
    web.document.removeEventListener('visibilitychange', _visibilityListener);
    _music?.pause(); _music?.src = '';
    for (final player in _sfx.values) { player.pause(); player.src = ''; }
    _sfx.clear();
    _context?.close().toDart.ignore();
    super.dispose();
  }
}
