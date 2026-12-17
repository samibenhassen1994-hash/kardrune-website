import 'dart:async';
import 'dart:math' as math;
import 'dart:convert';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'game/catalog.dart';
import 'game/combat_rules.dart';
import 'game/game_rules.dart';
import 'game/summon_rules.dart';
import 'game/skill_catalog.dart';
import 'game/deck_power.dart';
import 'features/cards/deck_builder.dart';
import 'features/forge/forge_screen.dart';
import 'features/cards/card_stat_badges.dart';
import 'features/summon/summon_result.dart';
import 'features/summon/summon_screen.dart';
import 'features/summon/free_pull_notifications.dart';
import 'features/profile/cloud_account_controller.dart';
import 'features/profile/guest_entry_dialog.dart';
import 'features/profile/admin_test_tools.dart';
import 'features/pvp/live_match_coordinator.dart';
import 'features/pvp/live_pvp_arena.dart';
import 'tutorial/home_tutorial.dart';
import 'tutorial/home_tutorial_flow.dart';
import 'tutorial/tutorial_controller.dart';
import 'features/pvp/flame_battle_audio.dart';
import 'features/pvp/arena_landing.dart';
import 'features/combat3d/open_adventure.dart';
import 'features/pvp/league_leaderboard.dart';
import 'features/clans/clans_screen.dart';
import 'features/clans/clan_invite_persistence.dart';
import 'features/clans/clan_share.dart';
import 'models/player_save.dart';
import 'services/local_save_service.dart';
import 'services/live_pvp_socket.dart';
import 'services/api_client.dart';
import 'repositories/pvp_repository.dart';
import 'services/cloud_factory.dart';
import 'services/app_update_controller.dart';
import 'services/update_factory.dart';
import 'services/storage_factory.dart';
import 'services/game_audio.dart';
import 'theme/kardrune_theme.dart';
import 'localization/kr_localizations.dart';
import 'localization/skill_localizations.dart';
import 'localization/card_lore.dart';

// Preserve visited screens (deck drafts, scroll position and forge state)
// without initializing their widgets or loading their artwork on boot.
class _VisitedMenuStack extends StatefulWidget {
  const _VisitedMenuStack({required this.index, required this.children});
  final int index;
  final List<Widget> children;

  @override
  State<_VisitedMenuStack> createState() => _VisitedMenuStackState();
}

class _VisitedMenuStackState extends State<_VisitedMenuStack> {
  late final Set<int> _visited = {widget.index};

  @override
  void didUpdateWidget(covariant _VisitedMenuStack oldWidget) {
    super.didUpdateWidget(oldWidget);
    _visited.add(widget.index);
  }

  @override
  Widget build(BuildContext context) => IndexedStack(
    index: widget.index,
    children: [
      for (var index = 0; index < widget.children.length; index++)
        if (_visited.contains(index))
          TickerMode(
            enabled: widget.index == index,
            child: widget.children[index],
          )
        else
          const SizedBox.shrink(),
    ],
  );
}

typedef RandomRoll = double Function();
typedef CloudBootstrap = Future<CloudAccountController?> Function(
  LocalSaveService,
  void Function(PlayerSave),
);

enum MotionPreference { automatic, full, reduced }

enum _GuestEntry { play, account, practice }

class KardRuneApp extends StatelessWidget {
  const KardRuneApp({
    super.key,
    this.random,
    this.saveService,
    this.cloudController,
    this.cloudBootstrap,
    this.liveMatchCoordinator,
    this.updateController,
    this.enableCloudBootstrap = true,
    this.requireAuthentication,
    this.autoTutorial,
    this.nowMs,
  });
  final RandomRoll? random;
  final LocalSaveService? saveService;
  final CloudAccountController? cloudController;
  final CloudBootstrap? cloudBootstrap;
  final LiveMatchCoordinator? liveMatchCoordinator;
  final AppUpdateController? updateController;
  final bool enableCloudBootstrap;
  final bool? requireAuthentication;
  final bool? autoTutorial;
  final int Function()? nowMs;
  @override
  Widget build(BuildContext context) => _AppLocaleHost(builder: (language, changeLanguage, guide) => MaterialApp(
    locale: language.locale,
    builder: (context, child) => KrLocaleScope(
      language: language,
      child: AnimatedBuilder(
        animation: guide,
        child: child,
        builder: (_, navigator) => Stack(
          fit: StackFit.expand,
          children: [
            navigator!,
            if (guide.active)
              Overlay(initialEntries: [
                OverlayEntry(builder: (_) => GuildMasterHomeTutorial(controller: guide)),
              ]),
          ],
        ),
      ),
    ),
    debugShowCheckedModeBanner: false,
    title: 'Idle KardRune',
    theme: KardRuneTheme.data,
    localizationsDelegates: const [
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    supportedLocales: KrLanguage.values.map((value) => value.locale).toList(),
    home: IdleShell(
      onLanguageChanged: changeLanguage,
      tutorial: guide,
      autoTutorial: autoTutorial ?? (kIsWeb && enableCloudBootstrap),
      random: random ?? math.Random().nextDouble,
      saveService: saveService,
      cloudController: cloudController,
      cloudBootstrap: cloudBootstrap,
      liveMatchCoordinator: liveMatchCoordinator,
      updateController: updateController,
      enableCloudBootstrap: enableCloudBootstrap,
      requireAuthentication: requireAuthentication ?? (kIsWeb && enableCloudBootstrap),
      nowMs: nowMs ?? (() => DateTime.now().millisecondsSinceEpoch),
    ),
  ));
}

class _AppLocaleHost extends StatefulWidget {
  const _AppLocaleHost({required this.builder});
  final Widget Function(KrLanguage, ValueChanged<KrLanguage>, GuildTutorialController) builder;
  @override
  State<_AppLocaleHost> createState() => _AppLocaleHostState();
}

class _AppLocaleHostState extends State<_AppLocaleHost> {
  KrLanguage language = KrLanguage.resolve(
    preferred: WidgetsBinding.instance.platformDispatcher.locales,
  );
  final _tutorial = GuildTutorialController();

  @override
  void dispose() {
    _tutorial.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.builder(language, (value) {
    if (mounted && value != language) setState(() => language = value);
  }, _tutorial);
}

class IdleShell extends StatefulWidget {
  const IdleShell({
    super.key,
    required this.random,
    required this.tutorial,
    required this.autoTutorial,
    this.onLanguageChanged,
    this.saveService,
    this.cloudController,
    this.cloudBootstrap,
    this.liveMatchCoordinator,
    this.updateController,
    required this.enableCloudBootstrap,
    required this.requireAuthentication,
    required this.nowMs,
  });
  final GuildTutorialController tutorial;
  final bool autoTutorial;
  final ValueChanged<KrLanguage>? onLanguageChanged;
  final RandomRoll random;
  final LocalSaveService? saveService;
  final CloudAccountController? cloudController;
  final CloudBootstrap? cloudBootstrap;
  final LiveMatchCoordinator? liveMatchCoordinator;
  final AppUpdateController? updateController;
  final bool enableCloudBootstrap;
  final bool requireAuthentication;
  final int Function() nowMs;
  @override
  State<IdleShell> createState() => _IdleShellState();
}

class _IdleShellState extends State<IdleShell> {
  static const _freeSummonKey = 'idle-free-standard-v1';
  static const _freeSummonWindowMs = 12 * 60 * 60 * 1000;
  static const _motionKey = 'idle-motion-preference-v1';
  static const _languageKey = 'idle-language-v1';

  void _chooseTab(int value) {
    if (widget.requireAuthentication && _cloud?.identity == null) return;
    if (widget.tutorial.active) return;
    if (value == tab && Theme.of(context).platform == TargetPlatform.iOS) return;
    _gameAudio.music(value == 2 ? 'summon_music' : 'home_music');
    _gameAudio.unlock();
    _gameAudio.effect('button_click');
    setState(() => tab = value);
    _offerFirstTutorial(fromTap: true);
    if (value == 1) unawaited(_loadCloudDeck());
    if (value == 0 && _cloud?.identity != null) unawaited(_refreshQuota());
  }

  int tab = 0, shards = 1500, page = 0;
  int _deckRevision = 0;
  String? _deckUid;
  String? _guestDeckDraftUid;
  List<String> _guestDeckDraft = const [];
  String? _deckLoadedUid, _deckLoadFailedUid;
  Object? _deckLoadRequest;
  bool _deckDirty = false;
  String name = 'Runebearer', avatar = 'player';
  String get _publicName => _cloud?.publicDisplayName ?? name;
  HomeTutorialTargets get _homeTutorialTargets => widget.tutorial.targets;
  String? _pendingTrainingVisit;
  static const _trainingSeen = 'idle-guild-training-v2:';
  static const _arenaSeenV1 = 'idle-guild-training-v1:';
  static const _summonTrainingSeen = 'idle-summon-practice-v1:';
  bool _trainingMusicPaused = false;
  bool _trainingWasActive = false;

  int? get _sectionTutorial => switch (tab) {
    0 => 0, // Arena
    1 => 1, // Cards
    4 => 2, // Forge
    2 => 3, // Summon
    _ => null,
  };

  void _openHomeTutorial() {
    final chapter = _sectionTutorial;
    if (chapter == null ||
        (widget.requireAuthentication && _cloud?.identity == null)) {
      return;
    }
    widget.tutorial.open(chapter: chapter, rewatch: true);
  }

  void _offerFirstTutorial({bool fromTap = false}) {
    final chapter = _sectionTutorial;
    final uid = _cloud?.identity?.uid;
    final storage = _saveService?.storage;
    if (!widget.autoTutorial || chapter == null || uid == null ||
        storage == null || widget.tutorial.active ||
        _cloud?.state != CloudAccountState.synced ||
        _pendingDuplicate != null || _summonOpen || _pendingClanInvite != null) {
      return;
    }
    final visit = chapter == 3 ? '$_summonTrainingSeen$uid' : '$_trainingSeen$uid:$chapter';
    if (_pendingTrainingVisit == visit || storage.read(visit) == 'seen' ||
        (chapter == 0 && storage.read('$_arenaSeenV1$uid') == 'seen')) {
      return;
    }

    void open() {
      if (_pendingTrainingVisit == visit) _pendingTrainingVisit = null;
      if (!mounted || _sectionTutorial != chapter ||
          _cloud?.identity?.uid != uid || widget.tutorial.active ||
          storage.read(visit) == 'seen' || _summonOpen || _clansOpen ||
          ModalRoute.of(context)?.isCurrent != true) {
        return;
      }
      storage.write(visit, 'seen');
      widget.tutorial.open(
        chapter: chapter,
        autoplay: true,
        rewatch: false,
      );
    }

    if (fromTap) {
      // Start inside the player's actual tab tap when the browser requires a
      // user gesture before playing media.
      open();
    } else {
      _pendingTrainingVisit = visit;
      WidgetsBinding.instance.addPostFrameCallback((_) => open());
    }
  }

  void _trainingAudioChanged() {
    final active = widget.tutorial.active;
    if (active != _trainingWasActive) {
      _trainingWasActive = active;
      if (mounted) setState(() {});
    }
    final next = widget.tutorial.active && widget.tutorial.started;
    if (_trainingMusicPaused == next) return;
    _trainingMusicPaused = next;
    _gameAudio.suspendMusic(next);
  }

  KrLanguage language = KrLanguage.english;
  final owned = <String>{};
  final attacks = <String, int>{}, crits = <String, int>{};
  final skills = <String, String>{};
  var active = 'sam:1',
      duels = 0,
      wins = 0,
      pulls = 0,
      practiceDay = '',
      practiceCount = 0;
  List<String> deck = [];
  Map<String, Object?>? _pendingDuplicate;
  bool _summonOpen = false;
  bool _summonRequestPending = false;
  String? _pendingOnlineRollId;
  MotionPreference motion = MotionPreference.automatic;
  late final LocalSaveService? _saveService;
  CloudAccountController? _cloud;
  bool _cloudInitializing = false;
  String _cloudInitializationMessage = 'Connecting account services…';
  LiveMatchCoordinator? _pvp;
  Timer? _opponentIntroTimer;
  String? _introMatchId;
  bool _showOpponentIntro = false;
  late final FlameBattleAudio _flameAudio = createFlameBattleAudio();
  late final GameAudio _gameAudio = GameAudio();
  String? _audioDiceMatchId;
  String? _battleMusicMatchId;
  bool _nextBossMusic = false;
  String? _audioFinishedMatchId;
  bool _ownsCloud = false;
  String? _quotaUid;
  int? _quotaRemaining;
  int _quotaLimit = 10;
  int _quotaVersion = 0;
  Timer? _quotaTimer;
  late final AppUpdateController? _updates;
  bool _ownsUpdates = false;

  @override
  void initState() {
    super.initState();
    widget.tutorial.addListener(_trainingAudioChanged);
    _gameAudio.music('home_music');
    _saveService = widget.saveService ?? createDefaultLocalSave();
    // Each URL invite is a one-shot navigation request, not a startup screen.
    // Preserve it only while an account-login redirect is in progress.
    final incomingClanInvite = Uri.base.queryParameters['clan'];
    _pendingClanInvite = ClanInvitePersistence.read(
      _saveService?.storage,
      incoming: incomingClanInvite,
    );
    if (incomingClanInvite != null) clearClanInviteUrl();
    final save =
        _saveService?.load(nowMs: widget.nowMs()) ?? PlayerSave.initial();
    name = save.name;
    avatar = save.avatar;
    shards = save.shards;
    active = save.active;
    duels = save.duels;
    wins = save.wins;
    pulls = save.pulls;
    practiceDay = save.practiceDay;
    practiceCount = save.practiceCount;
    owned.addAll(save.owned);
    attacks.addAll(save.attacks);
    crits.addAll(save.crits);
    skills.addAll(save.skills);
    if (_saveService?.storage.read(CloudAccountController.lastUserKey) ==
        null) {
      var migrated = false;
      for (final id in owned) {
        if (skills.containsKey(id)) continue;
        final stage = int.tryParse(id.split(':').last) ?? 1;
        skills[id] = KardRuneCatalog.isOlympus(id.split(':').first)
          ? SkillCatalog.olympusSkills[id.split(':').first]!
          : SkillCatalog.roll(stage,widget.random(),widget.random()).id;
        migrated = true;
      }
      if (migrated) _saveService?.save(save.copyWith(skills: Map.of(skills)));
    }
    _pendingDuplicate = save.pendingDuplicate;
    if (_pendingDuplicate != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _resumeDuplicate();
      });
    }
    deck = _saveService?.loadDeck().where(owned.contains).toList() ?? [];
    motion = MotionPreference.values.firstWhere(
      (value) => value.name == _saveService?.storage.read(_motionKey),
      orElse: () => MotionPreference.automatic,
    );
    widget.tutorial.reducedMotion = motion == MotionPreference.reduced;
    language = KrLanguage.resolve(
      saved: _saveService?.storage.read(_languageKey),
      preferred: WidgetsBinding.instance.platformDispatcher.locales,
    );
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        widget.onLanguageChanged?.call(language);
      }
    });
    final daily = GameRules.dailyRewardState(
      DailyRewardState(day: practiceDay, count: practiceCount),
      widget.nowMs(),
    );
    practiceDay = daily.day;
    practiceCount = daily.count;
    _pvp = widget.liveMatchCoordinator;
    _pvp?.addListener(_pvpChanged);
    _pvp?.onMatchFinished = _pvpFinished;
    _updates = widget.updateController ?? createDefaultUpdateController();
    _ownsUpdates = widget.updateController == null && _updates != null;
    _updates?.addListener(_updateChanged);
    _updates?.start();
    _cloud = widget.cloudController;
    if (_cloud != null) {
      _cloud!.addListener(_cloudChanged);
      _cloud!.start();
    } else if (_saveService != null && widget.enableCloudBootstrap) {
      _initializeCloud();
    } else {
      _cloudInitializationMessage =
          'Account services unavailable. Local progress is safe.';
    }
  }

  Future<bool> _openGuestEntry({bool allowPractice = false}) async {
    final cloud = _cloud;
    if (cloud == null || !cloud.supportsGuest) {
      if (!allowPractice && cloud != null) await _openSignInMethods(cloud);
      return allowPractice;
    }
    final choice = await showDialog<_GuestEntry>(
      context: context,
      barrierColor: const Color(0xc8050b15),
      builder: (dialog) => GuestEntryDialog(
        allowPractice: allowPractice,
        onClose: () => Navigator.pop(dialog),
        onSecondary: () => Navigator.pop(dialog,
          allowPractice ? _GuestEntry.practice : _GuestEntry.account),
        onPlay: () => Navigator.pop(dialog, _GuestEntry.play),
      ),
    );
    if (!mounted || choice == null) return false;
    if (choice == _GuestEntry.practice) return true;
    if (choice == _GuestEntry.account) {
      _chooseTab(3);
      return false;
    }
    final started = await cloud.startGuestSession();
    if (!started && mounted && _cloud == cloud && cloud.identity == null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(context.tr('Guest access unavailable. Local progress is safe.')),
        action: SnackBarAction(label: context.tr('RETRY'),
          onPressed: () => unawaited(_openGuestEntry(allowPractice: allowPractice))),
      ));
    }
    return started && mounted && _cloud == cloud;
  }

  Future<void> _initializeCloud() async {
    if (_cloudInitializing || _cloud != null || _saveService == null) return;
    setState(() {
      _cloudInitializing = true;
      _cloudInitializationMessage = 'Connecting account services…';
    });
    try {
      final controller = await (widget.cloudBootstrap ?? createDefaultCloudController)(
        _saveService,
        _applyRemoteSave,
      );
      if (!mounted) return;
      if (controller == null) {
        setState(() {
          _cloudInitializationMessage =
              'Account services unavailable. Local progress is safe.';
        });
        return;
      }
      _cloud = controller;
      _ownsCloud = true;
      controller.addListener(_cloudChanged);
      controller.start();
      _maybeOpenClanInvite();
      await completeMobileBootstrap(controller);
      if (mounted) setState(() {});
    } catch (_) {
      if (mounted) {
        setState(() {
          _cloudInitializationMessage =
              'Account services unavailable. Local progress is safe.';
        });
      }
    } finally {
      if (mounted) setState(() => _cloudInitializing = false);
    }
  }

  String? _pendingClanInvite, _inviteShownFor;
  bool _clansOpen = false;
  void _maybeOpenClanInvite() {
    if (widget.requireAuthentication && _cloud?.identity == null) return;
    final account = _cloud?.identity?.uid ?? 'guest';
    if (_pendingClanInvite == null || _cloud == null || _clansOpen || _inviteShownFor == account) return;
    _inviteShownFor = account;
    WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) _openClans(invite: _pendingClanInvite); });
  }
  Future<void> _openClans({String? invite}) async {
    if (_clansOpen || (widget.requireAuthentication && _cloud?.identity == null)) return;
    final cloud = _cloud;
    if (cloud == null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(context.tr('CLAN_UNAVAILABLE'))));
      return;
    }
    _clansOpen = true;
    final uid = cloud.identity?.uid;
    var continuingToLogin = false;
    try {
      await showDialog<void>(
        context: context,
        useSafeArea: false,
        builder: (dialogContext) => ClansScreen(
          api: cloud.api,
          signedIn: uid != null,
          invite: invite,
          accountCurrent: () => cloud.identity?.uid == uid,
          onLogin: () {
            continuingToLogin = true;
            Navigator.pop(dialogContext);
            _chooseTab(3);
          },
        ),
      );
    } finally {
      _clansOpen = false;
      if (invite != null && !continuingToLogin) {
        // This invite was viewed or dismissed: do not reopen it next launch.
        _pendingClanInvite = null;
        ClanInvitePersistence.clear(_saveService?.storage);
      }
      if (mounted) _maybeOpenClanInvite();
    }
  }

  void _cloudChanged() {
    _maybeOpenClanInvite();
    final uid = _cloud?.identity?.uid;
    if (_deckUid != null && _deckUid != uid && widget.tutorial.active) {
      widget.tutorial.close();
    }
    _offerFirstTutorial();
    if (widget.requireAuthentication && _deckUid != null && uid == null) {
      tab = 0;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _cloud?.identity == null) {
          Navigator.of(context, rootNavigator: true).popUntil((route) => route.isFirst);
        }
      });
    }
    if (uid != _deckUid) {
      final firstGuest = uid != null && _deckUid == null &&
          _cloud?.isGuest == true &&
          _saveService?.storage.read(CloudAccountController.lastUserKey) == null;
      _guestDeckDraftUid = firstGuest ? uid : null;
      _guestDeckDraft = firstGuest ? List<String>.of(deck) : const [];
      if (widget.requireAuthentication && uid != null && _pendingDuplicate != null) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted && _cloud?.identity?.uid == uid) _resumeDuplicate();
        });
      }
      _deckUid = uid;
      _deckRevision = 0;
      _deckDirty = false;
      _deckLoadedUid = _deckLoadFailedUid = null;
      _deckLoadRequest = null;
      deck = [];
      if (uid != null) {
        final pending = _saveService?.loadPendingDeck(uid);
        if (pending != null) {
          deck = pending.cards;
          _deckRevision = pending.revision;
          _deckDirty = true;
        }
      }
    }
    if (uid != _quotaUid) {
      _quotaUid = uid;
      _quotaRemaining = null;
      _quotaTimer?.cancel();
      _quotaVersion++;
    }
    if (uid != null &&
        _quotaRemaining == null &&
        _cloud?.state == CloudAccountState.synced) {
      unawaited(_refreshQuota());
    }
    unawaited(
      notificationAccountChanged(_cloud?.identity?.uid ?? 'guest')
          .then((_) async {
            await refreshFreePullNotifications(
              api: _cloud?.identity == null ? null : _cloud?.api,
              uid: _cloud?.identity?.uid,
            );
            if (mounted) setState(() {});
          }),
    );
    if (_cloud?.identity != null && _pvp == null) {
      _pvp = LiveMatchCoordinator(
        repository: PvpRepository(_cloud!.api),
        connect: LivePvpSocket.connect,
      )..addListener(_pvpChanged);
      _pvp!.onMatchFinished = _pvpFinished;
    } else if (_cloud?.identity == null && _pvp != null) {
      _pvp!.removeListener(_pvpChanged);
      _pvp!.dispose();
      _pvp = null;
    }
    if (_cloud?.identity != null && _cloud?.state == CloudAccountState.synced) {
      if (_deckLoadedUid != uid && _deckLoadFailedUid != uid) unawaited(_loadCloudDeck());
      unawaited(_recoverPvpRewards(_cloud!));
    }
    if (mounted) setState(() {});
  }

  Future<void> _refreshQuota() async {
    final cloud = _cloud;
    final uid = cloud?.identity?.uid;
    if (uid == null) return;
    final version = ++_quotaVersion;
    try {
      final response = await cloud!.api.get('/api/pvp/reward');
      if (!mounted || _cloud?.identity?.uid != uid || version != _quotaVersion) {
        return;
      }
      final remaining = response['remaining'], limit = response['limit'];
      if (remaining is! int || limit is! int || limit < 1) return;
      setState(() {
        _quotaRemaining = remaining.clamp(0, limit);
        _quotaLimit = limit;
      });
      _quotaTimer?.cancel();
      final next = response['nextRefreshAt'];
      if (next is int && next > DateTime.now().millisecondsSinceEpoch) {
        final delay = (next - DateTime.now().millisecondsSinceEpoch + 1000)
            .clamp(1000, 86400000);
        _quotaTimer = Timer(Duration(milliseconds: delay.toInt()), () {
          if (mounted && tab == 0) unawaited(_refreshQuota());
        });
      }
    } catch (_) {
      // Never substitute an unverified local quota.
    }
  }

  void _pvpFinished(String matchId, String reason, int reward) {
    _gameAudio.setBattleMix(false);
    if (_audioFinishedMatchId != matchId) {
      _audioFinishedMatchId = matchId;
      final winner = _pvp?.arena.matchWinner;
      _gameAudio.music(winner == 'you' ? 'fun_moment_story_music' : 'home_music');
      if (winner == 'you') _gameAudio.effect('victory');
      if (winner == 'opponent') _gameAudio.effect('defeat');
    }
    if (reward == 100 && _cloud?.identity != null) {
      unawaited(_claimPvpReward(matchId));
    }
  }

  Future<void> _claimPvpReward(String matchId) async {
    final cloud = _cloud;
    if (cloud == null) return;
    final uid=cloud.identity?.uid;
    final outcome = await cloud.claimPvpRewardOutcome(matchId);
    if (!mounted || _cloud?.identity?.uid != uid) return;
    final arena=_pvp?.arena;
    if ((arena?.hand?.matchId ?? arena?.dice?.matchId)==matchId) {
      arena?.setRewardStatus(switch(outcome){
        PvpRewardClaimOutcome.credited || PvpRewardClaimOutcome.alreadyClaimed => 'credited',
        PvpRewardClaimOutcome.dailyLimit => 'limit',
        PvpRewardClaimOutcome.ineligible => 'none',
        _ => 'pending',
      });
    }
    if (outcome == PvpRewardClaimOutcome.credited) _gameAudio.effect('chest_reward');
    unawaited(_refreshQuota());
    if (mounted && _cloud?.identity?.uid == cloud.identity?.uid && outcome != PvpRewardClaimOutcome.alreadyClaimed) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            context.tr(switch (outcome) {
              PvpRewardClaimOutcome.credited => '+100 Shards credited.',
              PvpRewardClaimOutcome.dailyLimit => 'PvP daily reward limit reached (10/24h).',
              PvpRewardClaimOutcome.ineligible => 'No PvP reward for this match.',
              _ => 'PvP reward temporarily unavailable. Try again later.',
            }),
          ),
        ),
      );
    }
  }

  Future<void> _recoverPvpRewards(CloudAccountController cloud) async {
    final recovered = await cloud.recoverPvpRewards();
    if (recovered > 0) unawaited(_refreshQuota());
    if (recovered > 0 && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('${context.tr('Recovered PvP rewards')}: $recovered')),
      );
    }
  }

  void _pvpChanged() {
    _gameAudio.setBattleMix(_pvp?.arena.prepare3d?['phase']=='combat' && _pvp?.arena.matchFinished==false);
    if (_pvp?.state == LiveMatchState.arena) {
      final arena = _pvp!.arena;
      final inBattle = arena.prepare3d?['phase']=='combat' && !arena.matchFinished;
      final matchId = inBattle ? (arena.prepare3d?['matchId'] as String?)
          : arena.hand?.draft==null && arena.prepare3d==null && !arena.matchFinished
              ? arena.dice?.matchId ?? arena.hand?.matchId : null;
      if (matchId != null && matchId != _battleMusicMatchId) {
        _battleMusicMatchId = matchId;
        _gameAudio.music(_nextBossMusic ? 'boss_battle_music' : 'battle_music');
        _nextBossMusic = !_nextBossMusic;
      }
      final diceId = _pvp?.arena.dice?.matchId;
      if (diceId != null && diceId != _audioDiceMatchId) {
        _audioDiceMatchId = diceId;
        _gameAudio.effect('dice_roll');
      }
    } else {
      _gameAudio.music(_pvp?.state == LiveMatchState.connecting || _pvp?.state == LiveMatchState.waiting
          ? 'suspance_story_music' : tab == 2 ? 'summon_music' : 'home_music');
    }
    _updates?.setMatchActive(_pvp?.state == LiveMatchState.arena);
    final hand = _pvp?.arena.hand;
    if (_pvp?.state == LiveMatchState.arena &&
        hand != null &&
        hand.draft == null &&
        hand.round == 1 &&
        hand.matchId != _introMatchId) {
      _introMatchId = hand.matchId;
      _showOpponentIntro = true;
      _opponentIntroTimer?.cancel();
      _opponentIntroTimer = Timer(const Duration(milliseconds: 1800), () {
        if (mounted) setState(() => _showOpponentIntro = false);
      });
    }
    if (_pvp?.state != LiveMatchState.arena) _showOpponentIntro = false;
    if (mounted) setState(() {});
  }

  void _updateChanged() {
    if (mounted) setState(() {});
  }

  Future<void> _loadCloudDeck({bool discardLocal = false}) async {
    final uid = _cloud?.identity?.uid;
    final pvp = _pvp;
    if (uid == null || pvp == null || _cloud?.state != CloudAccountState.synced ||
        _deckLoadRequest != null || (_deckDirty && !discardLocal)) {
      return;
    }
    final request = _deckLoadRequest = Object();
    if (_deckLoadFailedUid != null) setState(() => _deckLoadFailedUid = null);
    try {
      final value = await pvp.loadDeck();
      if (!mounted || _deckLoadRequest != request ||
          uid != _cloud?.identity?.uid ||
          (_deckDirty && !discardLocal)) {
        return;
      }
      final localDraft = uid == _guestDeckDraftUid &&
          value.revision == 0 && value.cards.isEmpty
          ? _guestDeckDraft.where(owned.contains).take(9).toList()
          : const <String>[];
      _guestDeckDraftUid = null;
      _guestDeckDraft = const [];
      setState(() {
        deck = localDraft.isNotEmpty
            ? localDraft
            : value.cards.where(owned.contains).take(9).toList();
        _deckRevision = value.revision;
        _deckLoadedUid = uid;
        _deckDirty = localDraft.isNotEmpty;
      });
      if (_deckDirty) {
        _saveService?.savePendingDeck(uid, deck, _deckRevision);
      } else {
        _saveService?.clearPendingDeck(uid);
      }
      _saveService?.saveDeck(deck);
    } catch (_) {
      if (mounted && _deckLoadRequest == request && uid == _cloud?.identity?.uid) {
        setState(() => _deckLoadFailedUid = uid);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(context.tr('Deck cloud unavailable. Changes on this device are not synchronized.')),
            action: SnackBarAction(label: context.tr('RETRY'), onPressed: () => unawaited(_loadCloudDeck())),
          ),
        );
      }
    } finally {
      if (_deckLoadRequest == request) _deckLoadRequest = null;
    }
  }

  Future<void> _saveDeck(List<String> value) async {
    final uid = _cloud?.identity?.uid;
    setState(() {
      deck = [...value];
      _deckDirty = uid != null;
    });
    _saveService?.saveDeck(deck);
    if (uid != null) _saveService?.savePendingDeck(uid, deck, _deckRevision);
    if (_pvp != null && uid != null) {
      try {
        final saved = await _pvp!.saveDeck(deck, _deckRevision);
        if (!mounted || uid != _cloud?.identity?.uid) return;
        setState(() {
          _deckRevision = saved.revision;
          _deckLoadedUid = uid;
          _deckLoadFailedUid = null;
          _deckDirty = false;
        });
        _saveService?.clearPendingDeck(uid);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              KrTranslations.translate(language, 'Deck saved to cloud.'),
            ),
          ),
        );
      } catch (error) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                KrTranslations.translate(
                  language,
                  error is SaveConflict
                      ? 'Deck changed on another device. Local changes are not synchronized.'
                      : 'Deck saved locally. Cloud sync failed.',
                ),
              ),
              action: error is SaveConflict
                  ? SnackBarAction(
                      label: KrTranslations.translate(
                        language,
                        'LOAD CLOUD DECK',
                      ),
                      onPressed: () =>
                          unawaited(_loadCloudDeck(discardLocal: true)),
                    )
                  : null,
            ),
          );
        }
      }
    }
  }

  void _applyRemoteSave(PlayerSave save) {
    if (!mounted) return;
    setState(() {
      name = save.name;
      avatar = save.avatar;
      shards = save.shards;
      active = save.active;
      duels = save.duels;
      wins = save.wins;
      pulls = save.pulls;
      practiceDay = save.practiceDay;
      practiceCount = save.practiceCount;
      owned
        ..clear()
        ..addAll(save.owned);
      attacks
        ..clear()
        ..addAll(save.attacks);
      crits
        ..clear()
        ..addAll(save.crits);
      skills
        ..clear()
        ..addAll(save.skills);
      _pendingDuplicate = save.pendingDuplicate;
      if (_cloud?.identity == null) {
        deck = _saveService?.loadDeck().where(owned.contains).toList() ?? [];
      }
    });
  }

  @override
  void dispose() {
    _quotaTimer?.cancel();
    _opponentIntroTimer?.cancel();
    _cloud?.removeListener(_cloudChanged);
    _pvp?.removeListener(_pvpChanged);
    _pvp?.dispose();
    _updates?.removeListener(_updateChanged);
    if (_ownsUpdates) _updates?.dispose();
    if (_ownsCloud) _cloud?.dispose();
    widget.tutorial.removeListener(_trainingAudioChanged);
    _flameAudio.dispose();
    _gameAudio.dispose();
    super.dispose();
  }

  void _persist() {
    _saveService?.save(
      PlayerSave(
        name: name,
        avatar: avatar,
        shards: shards,
        owned: owned.toList(),
        active: active,
        duels: duels,
        wins: wins,
        pulls: pulls,
        practiceDay: practiceDay,
        practiceCount: practiceCount,
        attacks: Map.of(attacks),
        crits: Map.of(crits),
        skills: Map.of(skills),
        pendingDuplicate: _pendingDuplicate,
      ),
    );
    _cloud?.localChanged();
  }

  Future<void> _openSignInMethods(CloudAccountController cloud) async {
    await showDialog<void>(
      context: context,
      barrierColor: const Color(0xc8050b15),
      builder: (dialog) => AlertDialog(
        backgroundColor: KardRuneTheme.navy,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: KardRuneTheme.gold),
          borderRadius: BorderRadius.circular(13),
        ),
        title: Text(dialog.tr('KARDRUNE ACCOUNT'),
            style: const TextStyle(color: KardRuneTheme.parchment)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            FilledButton(
              key: const Key('kr-start-google'),
              onPressed: () {
                Navigator.pop(dialog);
                unawaited(cloud.signInGoogle());
              },
              child: Text(dialog.tr('GOOGLE')),
            ),
            OutlinedButton(
              key: const Key('kr-start-email'),
              onPressed: () {
                Navigator.pop(dialog);
                if (mounted) unawaited(_showCloudEmailDialog(context, cloud));
              },
              child: Text(dialog.tr('EMAIL')),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: Text(dialog.tr('CANCEL')),
          ),
        ],
      ),
    );
  }

  Widget _authenticationGate() {
    final cloud = _cloud;
    // A null identity is not yet a signed-out result during bootstrap.
    // Keep game navigation and sign-in choices unmounted until Firebase
    // has restored (or ruled out) a previously remembered session.
    if (_cloudInitializing || cloud == null) {
      return Scaffold(
        key: const Key('kr-mandatory-auth'),
        backgroundColor: KardRuneTheme.navy,
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (_cloudInitializing) ...[
                    const CircularProgressIndicator(color: KardRuneTheme.gold),
                    const SizedBox(height: 16),
                  ],
                  Text(
                    context.tr(_cloudInitializing
                        ? 'CONNECTING TO KARDRUNE'
                        : 'CONNECT TO SIGN IN'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: KardRuneTheme.parchment),
                  ),
                  if (!_cloudInitializing)
                    TextButton(
                      key: const Key('kr-auth-retry'),
                      onPressed: _initializeCloud,
                      child: Text(context.tr('RETRY')),
                    ),
                ],
              ),
            ),
          ),
        ),
      );
    }
    final busy = cloud.state == CloudAccountState.loading;
    final status = busy
        ? 'CONNECTING TO KARDRUNE'
        : cloud.state == CloudAccountState.error ? cloud.message : null;
    return Scaffold(
      key: const Key('kr-mandatory-auth'),
      body: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset(
            'assets/idle/arena/arena-senza-logo.png',
            fit: BoxFit.cover,
            cacheWidth: 1080,
            excludeFromSemantics: true,
          ),
          const ColoredBox(color: Color(0xa5071122)),
          SafeArea(
            child: GuestEntryDialog(
              allowPractice: false,
              busy: busy,
              status: status,
              onPlay: !busy && cloud.supportsGuest
                  ? () => unawaited(cloud.startGuestSession())
                  : null,
              onSecondary: !busy
                  ? () => unawaited(_openSignInMethods(cloud))
                  : null,
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    // The gameplay subtree is not mounted until Firebase has authenticated
    // either a guest or an existing account. There is no dismissible gate.
    if (widget.requireAuthentication && _cloud?.identity == null) {
      return _authenticationGate();
    }
    final forgeUid=_cloud?.identity?.uid;
    final waitingForDeck = forgeUid != null && forgeUid != _deckLoadedUid && !_deckDirty;
    final deckLoadFailed = waitingForDeck && forgeUid == _deckLoadFailedUid;
    final cloudNeedsAttention = waitingForDeck &&
        (_cloud?.state == CloudAccountState.error || _cloud?.state == CloudAccountState.review);
    final deckPower = DeckPower.calculate(deck, owned, attacks, crits, skills);
    if (_pvp?.state == LiveMatchState.arena) {
      return _motionWrap(
        _withUpdate(
          Stack(
            children: [
              Positioned.fill(
                child: LivePvpArena(
                  controller: _pvp!.arena,
                  audio: _flameAudio,
                  onDraftSound: _gameAudio.effect,
                  playerName: _publicName,
                  playerAvatar: avatar,
                  onPlay: _pvp!.play,
                  onReady: _pvp!.ready,
                  onSurrender: _pvp!.close,
                  onComplete: () {
                    setState(() => tab = 0);
                    _pvp?.close();
                  },
                ),
              ),
              if (_showOpponentIntro && _pvp!.arena.hand != null)
                Positioned.fill(
                  child: _OpponentIntro(
                    name: _pvp!.arena.hand!.opponent,
                    avatar: _pvp!.arena.hand!.opponentAvatar ?? 'player',
                  ),
                ),
            ],
          ),
        ),
      );
    }
    return _motionWrap(
      _withUpdate(
        Stack(
          children: [
            Scaffold(
              backgroundColor: Colors.transparent,
              // Keep Arena immersive. Summon must reserve the bottom navigation
              // height so its purchase buttons never sit behind the nav bar.
              extendBody: tab == 0,
              body: SafeArea(
                top: tab != 0 && tab != 2 && tab != 4,
                bottom: tab != 0,
                child: DecoratedBox(
                  decoration: const BoxDecoration(
                    color: Color(0xff070e20),
                    gradient: RadialGradient(
                      center: Alignment(0, -1.12),
                      radius: 1.25,
                      colors: [Color(0xff1c3256), Color(0xff070e20)],
                      stops: [0, .58],
                    ),
                  ),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 720),
                      child: Column(
                        children: [
                          if (tab != 0 && tab != 2 && tab != 4)
                            _Header(shards: shards, name: _publicName, avatar: avatar,power:deckPower,onTutorial: tab == 1 ? _openHomeTutorial : null),
                          Expanded(
                            child: _VisitedMenuStack(
                              index: tab,
                              children: [
                                ArenaLanding(
                                  tutorialTargets: _homeTutorialTargets,
                                  onTutorial: _openHomeTutorial,
                                  onClans: _openClans,
                                  onAdventure: adventureAvailable && !waitingForDeck && deck.length == 9 && deck.toSet().length == 9 && deck.every((id) => owned.contains(id) && SkillCatalog.validForCard(id, skills[id], int.tryParse(id.split(':').last) ?? 0)) && _pvp?.state != LiveMatchState.connecting && _pvp?.state != LiveMatchState.waiting
                                      ? () async {
                                          final cards = deck.map((id) {
                                            final parts = id.split(':');
                                            final stage = int.parse(parts.last);
                                            return PvpCard(id: id, hero: parts.first, stage: stage,
                                              attack: attacks[id] ?? CombatRules.legacyAttack(id),
                                              crit: crits[id] ?? CombatRules.legacyCrit(id),
                                              skillId: skills[id]);
                                          }).toList();
                                          if (_cloud?.identity == null && _cloud?.supportsGuest == true) {
                                            if (!await _openGuestEntry(allowPractice: true)) return;
                                          }
                                          if (!context.mounted) return;
                                          final account = _cloud;
                                          final uid = account?.identity?.uid;
                                          openAdventure(context, cards,
                                            reducedMotion: motion == MotionPreference.reduced,
                                            onWorldActive: _gameAudio.suspendMusic,
                                            quota: uid != null && account?.state == CloudAccountState.synced
                                              ? () => account!.api.get('/api/adventure-ticket') : null,
                                            ticket: uid != null && account?.state == CloudAccountState.synced
                                              ? () => account!.api.post('/api/adventure-ticket') : null,
                                            onReturn: () {
                                              if(uid != null && account?.identity?.uid == uid && account?.state == CloudAccountState.synced) {
                                                account!.loadCloud();
                                              }
                                            });
                                        }
                                      : null,
                                  onLeaderboard: _cloud?.identity == null ? null : () => showModalBottomSheet<void>(
                                    context: context,
                                    isScrollControlled: true,
                                    backgroundColor: const Color(0xff0b1930),
                                    builder: (sheetContext) => FractionallySizedBox(
                                      heightFactor: .87,
                                      child: LeagueLeaderboard(
                                        api: _cloud!.api,
                                        onClaimed: () => _cloud!.loadCloud(),
                                      ),
                                    ),
                                  ),
                                  header: _Header(
                                    power:deckPower,
                                    shards: shards,
                                    name: _publicName,
                                    avatar: avatar,
                                    transparent: true,
                                    tutorialTargets: _homeTutorialTargets,
                                  ),
                                  hint: _cloud?.identity == null
                                      ? KrTranslations.translate(
                                          language,
                                          _cloud?.supportsGuest == true
                                              ? 'PLAY AS GUEST'
                                              : 'SIGN IN FROM PROFILE TO PLAY LIVE',
                                        )
                                      : waitingForDeck
                                      ? context.tr(cloudNeedsAttention
                                          ? _cloud!.message
                                          : deckLoadFailed
                                              ? 'Deck cloud unavailable. Changes on this device are not synchronized.'
                                              : 'Loading deck…')
                                      : deck.length != 9
                                      ? KrTranslations.translate(
                                          language,
                                          'ADD NINE CARDS TO YOUR DECK',
                                        )
                                      : _pvp?.state == LiveMatchState.idle
                                      ? ''
                                      : KrTranslations.translate(
                                          language,
                                          _pvp?.message ?? '',
                                        ),
                                  rewardRemaining: _quotaRemaining,
                                  rewardLimit: _quotaLimit,
                                  searching:
                                      _pvp?.state ==
                                          LiveMatchState.connecting ||
                                      _pvp?.state == LiveMatchState.waiting,
                                  onStart: deckLoadFailed
                                      ? _loadCloudDeck
                                      : !waitingForDeck && _pvp != null && deck.length == 9
                                      ? () async {
                                          final pvp = _pvp;
                                          final uid = _cloud?.identity?.uid;
                                          _flameAudio.unlock();
                                          _gameAudio.prepareBattle();
                                          _gameAudio.music('suspance_story_music');
                                          _gameAudio.unlock();
                                          _gameAudio.effect('button_click_2');
                                          if (_cloud?.isGuest == true && _deckDirty) {
                                            await _saveDeck(deck);
                                            if (!mounted || _deckDirty || _cloud?.identity?.uid != uid || _pvp != pvp) return;
                                          }
                                          pvp?.findMatch();
                                        }
                                      : _cloud != null && _cloud?.identity == null
                                          ? _openGuestEntry
                                          : null,
                                  onCancel: _pvp?.close,
                                ),
                                _Cards(
                                  tutorial: widget.tutorial,
                                  page: page,
                                  language: language,
                                  title: KrTranslations.translate(
                                    language,
                                    'CARDS',
                                  ),
                                  owned: owned.toList(),
                                  deck: deck,
                                  deckDirty: _deckDirty,
                                  active: active,
                                  attacks: attacks,
                                  crits: crits,
                                  skills: skills,
                                  onPage: (v) => setState(() => page = v),
                                  onDeck: _saveDeck,
                                  onOpenDeck: _loadCloudDeck,
                                  onSelect: (id) {
                                    setState(() => active = id);
                                    _persist();
                                  },
                                ),
                                SummonScreen(
                                  tutorial: widget.tutorial,
                                  header: _Header(
                                    power:deckPower,
                                    shards: shards,
                                    name: _publicName,
                                    avatar: avatar,
                                    transparent: true,
                                    onTutorial: _openHomeTutorial,
                                    onNotifications: () async {
                                      try {
                                        await toggleFreePullNotifications(
                                          api: _cloud?.identity == null
                                              ? null
                                              : _cloud?.api,
                                          uid: _cloud?.identity?.uid,
                                        );
                                        if (mounted) setState(() {});
                                      } catch (error) {
                                        if (context.mounted) {
                                          ScaffoldMessenger.of(
                                            context,
                                          ).showSnackBar(
                                            SnackBar(
                                              content: Text(
                                                'Notifications unavailable: $error',
                                              ),
                                            ),
                                          );
                                        }
                                      }
                                    },
                                  ),
                                  shards: shards,
                                  active: tab == 2,
                                  accountKey: _cloud?.identity?.uid ?? 'guest',
                                  loadFreeStatus: _freeSummonStatus,
                                  onSummon: _summon,
                                   onEventSummon: () => _summon(false,event:true),
                                  onFreeSummon: () => _summon(false, free: true),
                                ),
                                _Profile(
                                  name: _publicName,
                                  avatar: avatar,
                                  onName: (v) async {
                                    final cloud = _cloud;
                                    if (cloud?.identity == null ||
                                        cloud!.nameChosen) {
                                      return;
                                    }
                                    try {
                                      await cloud.chooseDisplayName(v);
                                      if (mounted &&
                                          cloud.chosenDisplayName != null) {
                                        setState(
                                          () => name = cloud.chosenDisplayName!,
                                        );
                                        _persist();
                                      }
                                    } catch (_) {
                                      if (mounted) {
                                        ScaffoldMessenger.of(this.context)
                                            .showSnackBar(
                                              SnackBar(
                                                content: Text(
                                                  this.context.tr(
                                                    'Name must be 3–16 characters, with no spaces or inappropriate words.',
                                                  ),
                                                ),
                                              ),
                                            );
                                      }
                                    }
                                  },
                                  onAvatar: (v) {
                                    setState(() => avatar = v);
                                    _persist();
                                  },
                                  language: language,
                                  onLanguage: () =>
                                      _showLanguagePicker(context),
                                  motion: motion,
                                  onMotion: (value) {
                                    setState(() {
                                      motion = value;
                                      widget.tutorial.reducedMotion = value == MotionPreference.reduced;
                                    });
                                    _saveService?.storage.write(
                                      _motionKey,
                                      value.name,
                                    );
                                  },
                                  audio: _gameAudio,
                                  onAudioChanged: () => setState(() {}),
                                  cloud: _cloud,
                                  cloudMessage: _cloudInitializationMessage,
                                  onCloudRetry: _initializeCloud,
                                ),
                                ForgeScreen(tutorial:widget.tutorial, onVideoActive: _gameAudio.suspendMusic,header: _Header(shards: shards, name: _publicName, avatar: avatar, power: deckPower, transparent: true,onTutorial: _openHomeTutorial),key:ValueKey('forge-${_cloud?.identity?.uid}'),active:tab==4,api:_cloud?.api,uid:_cloud?.identity?.uid,storage:_saveService?.storage,onLogin:()=>_chooseTab(3),accountCurrent:()=>_cloud?.identity?.uid==forgeUid,onSave:(response){if(_cloud?.identity?.uid==forgeUid)_cloud?.applyServerSave(response);}),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              bottomNavigationBar: KeyedSubtree(
                key: _homeTutorialTargets.navigation,
                child: _RuneNavigation(
                  current: tab,
                  language: language,
                  arenaOverlay: tab == 0,
                  tutorialTargets: _homeTutorialTargets,
                  onTap: _chooseTab,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _motionWrap(Widget child) {
    final media = MediaQuery.of(context);
    final reduce = switch (motion) {
      MotionPreference.automatic => false,
      MotionPreference.full => false,
      MotionPreference.reduced => true,
    };
    return MediaQuery(
      data: media.copyWith(disableAnimations: reduce),
      child: Localizations.override(
        context: context,
        locale: language.locale,
        child: KrLocaleScope(language: language, child: child),
      ),
    );
  }

  Future<void> _showLanguagePicker(BuildContext context) async {
    final selected = await showDialog<KrLanguage>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(KrTranslations.translate(language, 'SELECT LANGUAGE')),
        content: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 360),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final option in KrLanguage.values)
                ListTile(
                  dense: true,
                  leading: Text(
                    option.flag,
                    style: const TextStyle(fontSize: 24),
                  ),
                  title: Text(option.label),
                  trailing: option == language
                      ? const Icon(Icons.check, color: Color(0xffffcf69))
                      : null,
                  onTap: () => Navigator.pop(dialogContext, option),
                ),
            ],
          ),
        ),
      ),
    );
    if (selected == null || selected == language || !mounted) return;
    setState(() => language = selected);
    widget.onLanguageChanged?.call(selected);
    _saveService?.storage.write(_languageKey, selected.code);
  }

  Widget _withUpdate(Widget child) => Stack(
    children: [
      Positioned.fill(child: child),
      if (_updates?.available == true)
        Positioned(
          top: 8,
          left: 16,
          right: 16,
          child: SafeArea(
            child: Material(
              color: const Color(0xff2c2350),
              borderRadius: BorderRadius.circular(10),
              elevation: 8,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(context.tr('A new version is ready.')),
                    ),
                    TextButton(
                      key: const Key('apply-update'),
                      onPressed: _updates!.apply,
                      child: Text(context.tr('UPDATE')),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
    ],
  );

  Future<Map<String, dynamic>> _freeSummonStatus() async {
    if (_cloud?.identity != null) return _cloud!.api.get('/api/summon');
    final now = widget.nowMs();
    final used = _localFreeSummons(now);
    return {
      'available': 2 - used.length,
      'nextAt': used.isEmpty ? null : used.first + _freeSummonWindowMs,
      'serverNow': now,
    };
  }

  List<int> _localFreeSummons(int now) {
    try {
      final decoded = jsonDecode(
        _saveService?.storage.read(_freeSummonKey) ?? '[]',
      );
      if (decoded is List) {
        return decoded
            .whereType<int>()
            .where((v) => v > now - _freeSummonWindowMs && v <= now)
            .toList()
          ..sort();
      }
    } catch (_) {}
    return [];
  }

  Future<void> _summon(bool featured, {bool free = false, bool event = false}) async {
    if (widget.tutorial.active) return;
    if (_pendingDuplicate != null) {
      _resumeDuplicate();
      return;
    }
    if (_summonOpen ||
        _summonRequestPending ||
        (!free && shards < SummonRules.cost(featured,event:event))) {
      return;
    }
    if (free && (featured || event || (await _freeSummonStatus())['available'] == 0)) {
      return;
    }
    if (!mounted) return;
    if (_cloud?.identity != null) {
      if (_cloud!.state != CloudAccountState.synced) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              context.tr('Review or sync your cloud save before summoning.'),
            ),
          ),
        );
        return;
      }
      await _summonOnline(featured, free: free,event:event);
      return;
    }
    final divine = event && SummonRules.isOlympusPull(widget.random());
    final stage = divine ? 3 : SummonRules.stageFor(featured,widget.random(),event:event);
    final hero = divine
        ? KardRuneCatalog.heroes.firstWhere((h) => h.id ==
            const ['zeus','poseidon','hades','athena','ares','apollo'][(widget.random()*6).floor().clamp(0,5)])
        : KardRuneCatalog.heroes[SummonRules.heroIndex(
            featured || event, widget.random(), widget.random())];
    final id = '${hero.id}:$stage';
    final duplicate = owned.contains(id);
    final attack = CombatRules.rollAttack(stage, widget.random);
    final crit = CombatRules.rollCrit(stage, widget.random);
    final skill = divine
        ? SkillCatalog.byId(SkillCatalog.olympusSkills[hero.id])!
        : SkillCatalog.roll(stage, widget.random(), widget.random());
    setState(() {
      if (!free) {
        shards -= SummonRules.cost(featured,event:event);
      }
      pulls++;
      if (duplicate) {
        _pendingDuplicate = {
          'id': id,
          'attack': attack,
          'crit': crit,
          'skillId': skill.id,
          'skillVersion': SkillCatalog.version,
          if (free) 'free': true,
        };
      } else {
        owned.add(id);
        attacks[id] = attack;
        crits[id] = crit;
        skills[id] = skill.id;
      }
    });
    if (free) {
      _saveService?.storage.write(
        _freeSummonKey,
        jsonEncode([..._localFreeSummons(widget.nowMs()), widget.nowMs()]),
      );
    }
    _persist();
    _reveal(id, attack, crit, duplicate, skill.id);
  }

  String _newRollId() {
    final random = math.Random.secure();
    final bytes = List<int>.generate(16, (_) => random.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    final hex = bytes.map((v) => v.toRadixString(16).padLeft(2, '0')).join();
    return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
  }

  Future<void> _summonOnline(bool featured, {bool free = false,bool event=false}) async {
    final cloud = _cloud!;
    final accountUid = cloud.identity?.uid;
    _summonRequestPending = true;
    final rollId = _pendingOnlineRollId ??= _newRollId();
    try {
      if (!await cloud.prepareServerMutation()) {
        throw StateError('Cloud save needs review');
      }
      final result = await cloud.api.post('/api/summon', {
        'featured': featured,
        'event': event,
        'free': free,
        'revision': cloud.revision,
        'rollId': rollId,
      });
      if (!mounted || cloud.identity?.uid != accountUid) return;
      cloud.applyServerSave(result);
      _pendingOnlineRollId = null;
      if (result['card'] is! Map) return;
      final card = Map<String, dynamic>.from(result['card'] as Map);
      _reveal(
        card['id'] as String,
        card['attack'] as int,
        card['crit'] as int,
        result['duplicate'] == true,
        card['skillId'] as String,
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Summon unavailable: $error')));
      }
    } finally {
      _summonRequestPending = false;
    }
  }

  void _resumeDuplicate() {
    if (_pendingDuplicate == null || _summonOpen ||
        (widget.requireAuthentication && _cloud?.identity == null)) {
      return;
    }
    final p = _pendingDuplicate!;
    _reveal(
      p['id'] as String,
      p['attack'] as int,
      p['crit'] as int,
      true,
      p['skillId'] as String?,
    );
  }

  void _reveal(
    String id,
    int attack,
    int crit,
    bool duplicate,
    String? skillId,
  ) {
    if (!mounted || _summonOpen) return;
    final parts = id.split(':');
    final stage = int.parse(parts.last);
    final hero = KardRuneCatalog.heroes.firstWhere((h) => h.id == parts.first);
    _summonOpen = true;
    void decide(BuildContext dialogContext, bool replace) {
      if (_pendingDuplicate == null) return;
      final rollId = _pendingDuplicate!['rollId'];
      if (rollId is String) {
        if (_cloud?.identity == null) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                context.tr('Sign in to resolve this saved online summon.'),
              ),
            ),
          );
        } else {
          _decideOnline(dialogContext, rollId, replace);
        }
        return;
      }
      final decision = SummonRules.resolveDuplicate(replace: replace, free: _pendingDuplicate?['free'] == true);
      setState(() {
        if (decision.useNewStats) {
          attacks[id] = attack;
          crits[id] = crit;
          if (skillId != null) skills[id] = skillId;
        } else {
          shards += decision.refund;
        }
        _pendingDuplicate = null;
      });
      _persist();
      Navigator.of(dialogContext).pop();
    }

    _gameAudio.prepareSummon();
    _gameAudio.suspendMusic(true);
    showDialog<void>(
      context: context,
      useSafeArea: false,
      barrierDismissible: false,
      builder: (dialogContext) => SummonResult(
        // The dialog route sits outside the game's MediaQuery override.
        allowVideoWithReducedMotion: motion != MotionPreference.reduced,
        reducedMotion: motion == MotionPreference.reduced,
        onVideoComplete: () {
          _gameAudio.suspendMusic(false);
        },
        onEffect: (name) => _gameAudio.effect(name),
        freeDuplicate: _pendingDuplicate?['free'] == true,
        heroName: hero.name,
        eventHero: KardRuneCatalog.isOlympus(hero.id),
        stage: stage,
        asset: hero.cardAsset(hero.stages[stage - 1]),
        hp: CombatRules.hpForStage(stage),
        oldAttack: duplicate ? attacks[id] : null,
        oldCrit: duplicate ? crits[id] : null,
        newAttack: attack,
        newCrit: crit,
        newSkillId: skillId,
        oldSkillId: skills[id],
        onKeep: () => decide(dialogContext, false),
        onReplace: () => decide(dialogContext, true),
        onContinue: () => Navigator.of(dialogContext).pop(),
      ),
    ).whenComplete(() {
      _gameAudio.suspendMusic(false);
      _summonOpen = false;
      if (mounted && _pendingDuplicate != null) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _resumeDuplicate();
        });
      }
    });
  }

  Future<void> _decideOnline(
    BuildContext dialogContext,
    String rollId,
    bool replace,
  ) async {
    if (_summonRequestPending || _cloud?.state != CloudAccountState.synced) {
      return;
    }
    _summonRequestPending = true;
    final cloud = _cloud!;
    final accountUid = cloud.identity?.uid;
    try {
      if (!await cloud.prepareServerMutation()) {
        throw StateError('Cloud save needs review');
      }
      final response = await cloud.api.post('/api/summon/decision', {
        'rollId': rollId,
        'replace': replace,
        'revision': cloud.revision,
      });
      if (!mounted || cloud.identity?.uid != accountUid) return;
      cloud.applyServerSave(response);
      if (dialogContext.mounted) Navigator.of(dialogContext).pop();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Decision unavailable: $error')));
      }
    } finally {
      _summonRequestPending = false;
    }
  }
}

class _OpponentIntro extends StatelessWidget {
  const _OpponentIntro({required this.name, required this.avatar});
  final String name, avatar;

  @override
  Widget build(BuildContext context) {
    final safeAvatar =
        const ['player', 'guard', 'vassal', 'king'].contains(avatar)
        ? avatar
        : 'player';
    return ColoredBox(
      color: const Color(0xff080e20),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              context.tr('YOUR OPPONENT'),
              style: TextStyle(
                color: Color(0xffffd78c),
                fontSize: 13,
                fontWeight: FontWeight.w900,
                letterSpacing: 2,
              ),
            ),
            const SizedBox(height: 20),
            Container(
              width: 120,
              height: 120,
              padding: const EdgeInsets.all(5),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: const Color(0xffff8075), width: 3),
                boxShadow: const [
                  BoxShadow(color: Color(0xaaff493d), blurRadius: 24),
                ],
              ),
              child: CircleAvatar(
                backgroundImage: AssetImage(
                  'assets/idle/avatars/avatar_$safeAvatar.webp',
                ),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: Color(0xffffe4b3),
                fontFamily: 'Georgia',
                fontSize: 25,
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: 24),
            const SizedBox(
              width: 28,
              height: 28,
              child: CircularProgressIndicator(
                color: Color(0xffffd78c),
                strokeWidth: 2.5,
              ),
            ),
            const SizedBox(height: 10),
            Text(
              context.tr('ENTERING THE ARENA'),
              style: TextStyle(
                color: Color(0xffb7c9df),
                fontSize: 11,
                letterSpacing: 1.4,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.shards,
    required this.name,
    required this.avatar,
    this.power = 0,
    this.transparent = false,
    this.onNotifications,
    this.onTutorial,
    this.tutorialTargets,
  });
  final HomeTutorialTargets? tutorialTargets;
  final int shards;
  final String name, avatar;
  final int power;
  final bool transparent;
  final VoidCallback? onNotifications, onTutorial;

  @override
  Widget build(BuildContext context) {
    final safeAvatar =
        const ['player', 'guard', 'vassal', 'king'].contains(avatar)
        ? avatar
        : 'player';
    return Container(
      height: transparent ? 68 : 76,
      padding: const EdgeInsets.symmetric(horizontal: 14),
      decoration: BoxDecoration(
        color: transparent ? const Color(0x99071120) : const Color(0xdd071226),
        border: const Border(bottom: BorderSide(color: Color(0x65d2b780))),
      ),
      child: Row(
        children: [
          Container(
            width: 55,
            height: 55,
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: const SweepGradient(
                colors: [
                  Color(0xff7b391c),
                  Color(0xffffe7a4),
                  Color(0xffba692b),
                  Color(0xffffe7a4),
                  Color(0xff7b391c),
                ],
              ),
              border: Border.all(color: const Color(0xffffeab3), width: 1.5),
              boxShadow: const [
                BoxShadow(color: Color(0xccd69339), blurRadius: 12),
              ],
            ),
            child: Container(
              padding: const EdgeInsets.all(2),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: const Color(0xff5b2c18), width: 2),
              ),
              child: CircleAvatar(
                backgroundImage: AssetImage(
                  'assets/idle/avatars/avatar_$safeAvatar.webp',
                ),
              ),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(mainAxisAlignment:MainAxisAlignment.center,crossAxisAlignment:CrossAxisAlignment.start,children:[Text(
              name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: Color(0xffffe1a6),
                fontFamily: 'Georgia',
                fontWeight: FontWeight.w800,
                fontSize: 16,
                shadows: [Shadow(color: Colors.black, blurRadius: 6)],
              ),
            ),
            Text('${context.tr('POWER')}: $power',key:tutorialTargets?.anchor('arena.power'),maxLines:1,overflow:TextOverflow.ellipsis,style:const TextStyle(color:Color(0xffffd98a),fontSize:11)),
            ]),
          ),
          if (onTutorial != null)
            IconButton(
              key: const Key('home-tutorial-info'),
              tooltip: context.tr('HOME TUTORIAL'),
              onPressed: onTutorial,
              icon: const Icon(Icons.info_outline, color: Color(0xffffd982)),
            ),
          if (onNotifications != null)
            IconButton(
              tooltip: 'Free Summon notifications',
              onPressed: onNotifications,
              icon: Icon(
                freePullNotificationsGranted
                    ? Icons.notifications_active_outlined
                    : Icons.notifications_outlined,
                color: const Color(0xffffd982),
              ),
            ),
          Container(
            key: tutorialTargets?.anchor('arena.shards'),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
            decoration: BoxDecoration(
              color: const Color(0x99132132),
              border: Border.all(color: const Color(0x99d5b477)),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Image.asset(
                  'assets/idle/arena/shard.webp',
                  width: 22,
                  height: 22,
                  fit: BoxFit.contain,
                  semanticLabel: 'Shards',
                ),
                const SizedBox(width: 5),
                Text(
                  shards.toString().replaceAllMapped(
                    RegExp(r'\B(?=(\d{3})+(?!\d))'),
                    (_) => ',',
                  ),
                  style: const TextStyle(
                    color: Color(0xffffe1a6),
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _RuneNavigation extends StatelessWidget {
  const _RuneNavigation({
    required this.current,
    required this.language,
    required this.arenaOverlay,
    required this.tutorialTargets,
    required this.onTap,
  });
  final int current;
  final KrLanguage language;
  final bool arenaOverlay;
  final HomeTutorialTargets tutorialTargets;
  final ValueChanged<int> onTap;
  @override
  Widget build(BuildContext context) {
    final items = <(IconData, String)>[
      (Icons.shield_outlined, KrTranslations.translate(language, 'ARENA')),
      (Icons.style_outlined, KrTranslations.translate(language, 'CARDS')),
      (
        Icons.auto_awesome_outlined,
        KrTranslations.translate(language, 'SUMMON'),
      ),
      (Icons.person_outline, KrTranslations.translate(language, 'PROFILE')),
      (Icons.hardware, KrTranslations.translate(language, 'FORGE')),
    ];
    return Container(
      key: const Key('idle-navigation-bar'),
      height: 68,
      decoration: BoxDecoration(
        color: arenaOverlay ? const Color(0xc2091426) : const Color(0xf5091426),
        border: const Border(top: BorderSide(color: Color(0x59bca46c))),
        boxShadow: const [BoxShadow(color: Color(0x66000000), blurRadius: 24)],
      ),
      child: SafeArea(
        top: false,
        child: Row(
          children: [
            for (final i in const [0, 1, 4, 2, 3])
              Expanded(
                child: Semantics(
                  button: true,
                  selected: current == i,
                  label: items[i].$2,
                  child: InkWell(
                    key: tutorialTargets.anchor(const [
                      'arena.home','arena.cards','arena.summon','arena.profile','arena.forge',
                    ][i]),
                    onTap: () => onTap(i),
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        if (current == i)
                          const Positioned(
                            top: 0,
                            child: SizedBox(
                              width: 38,
                              child: Divider(
                                color: Color(0xfff9d892),
                                thickness: 2,
                                height: 2,
                              ),
                            ),
                          ),
                        Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(
                              items[i].$1,
                              size: 23,
                              color: current == i
                                  ? const Color(0xfff9d892)
                                  : const Color(0xff91a1b9),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              items[i].$2,
                              style: TextStyle(
                                fontSize: 9,
                                fontWeight: FontWeight.w700,
                                color: current == i
                                    ? const Color(0xfff9d892)
                                    : const Color(0xff91a1b9),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Eyebrow extends StatelessWidget {
  const _Eyebrow({required this.compact});
  final bool compact;
  @override
  Widget build(BuildContext context) => Row(
    mainAxisAlignment: MainAxisAlignment.center,
    children: [
      const SizedBox(width: 27, child: Divider(color: Color(0x5ce8bd66))),
      const SizedBox(width: 10),
      Text(
        context.tr('ARENA OF THE RUNES'),
        style: TextStyle(
          color: const Color(0xffe7bf68),
          fontSize: compact ? 8 : 9,
          letterSpacing: 1.5,
          fontWeight: FontWeight.w800,
        ),
      ),
      const SizedBox(width: 10),
      const SizedBox(width: 27, child: Divider(color: Color(0x5ce8bd66))),
    ],
  );
}

class _RuneButton extends StatelessWidget {
  const _RuneButton({required this.label, required this.onTap});
  final String label;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    enabled: onTap != null,
    child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: AnimatedOpacity(
        opacity: onTap == null ? .45 : 1,
        duration: const Duration(milliseconds: 120),
        child: Container(
          width: double.infinity,
          height: 36,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [Color(0xff1e344f), Color(0xff13213a)],
            ),
            border: Border.all(color: const Color(0x66c4aa66)),
            borderRadius: BorderRadius.circular(9),
          ),
          child: Text(
            label,
            style: TextStyle(
              color: const Color(0xfff7dba5),
              fontSize: 10,
              letterSpacing: .8,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
      ),
    ),
  );
}

class _Cards extends StatefulWidget {
  const _Cards({
    required this.tutorial,
    required this.page,
    required this.language,
    required this.title,
    required this.owned,
    required this.deck,
    required this.deckDirty,
    required this.active,
    required this.attacks,
    required this.crits,
    required this.skills,
    required this.onPage,
    required this.onDeck,
    required this.onOpenDeck,
    required this.onSelect,
  });
  final GuildTutorialController tutorial;
  final int page;
  final KrLanguage language;
  final String title;
  final List<String> owned;
  final List<String> deck;
  final bool deckDirty;
  final String active;
  final Map<String, int> attacks, crits;
  final Map<String, String> skills;
  final ValueChanged<int> onPage;
  final ValueChanged<List<String>> onDeck;
  final Future<void> Function() onOpenDeck;
  final ValueChanged<String> onSelect;
  @override
  State<_Cards> createState() => _CardsState();
}

class _CardsState extends State<_Cards> {
  final TextEditingController query = TextEditingController();
  String ownership = 'owned',
      rarity = 'all',
      stageFilter = 'all',
      skillFilter = 'all',
      sort = 'atk';
  bool expandedFilters = false;
  String get title => widget.title;
  List<String> get owned => widget.owned;
  List<String> get deck => widget.deck;
  String get active => widget.active;
  Map<String, int> get attacks => widget.attacks;
  Map<String, int> get crits => widget.crits;
  Map<String, String> get skills => widget.skills;
  ValueChanged<List<String>> get onDeck => widget.onDeck;
  ValueChanged<String> get onSelect => widget.onSelect;
  @override
  void initState() {
    super.initState();
    query.addListener(_changed);
  }

  void _changed() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    query.removeListener(_changed);
    query.dispose();
    super.dispose();
  }

  void reset() {
    query.clear();
    setState(() {
      ownership = 'owned';
      rarity = 'all';
      stageFilter = 'all';
      skillFilter = 'all';
      sort = 'atk';
      expandedFilters = false;
    });
  }

  String _t(String it, String en) => widget.language == KrLanguage.italian
      ? it
      : KrTranslations.translate(widget.language, en);
  @override
  Widget build(BuildContext context) {
    final all = [
      for (final h in KardRuneCatalog.heroes)
        for (final s in (KardRuneCatalog.isOlympus(h.id) ? const [3] : const [1,2,3])) MapEntry(h, s),
    ];
    final found = all.where((card) {
      final id = '${card.key.id}:${card.value}';
      final isOwned = owned.contains(id);
      final skill = SkillCatalog.byId(skills[id])?.localized(context);
      if (ownership == 'owned' && !isOwned ||
          ownership == 'missing' && isOwned) {
        return false;
      }
      if (stageFilter != 'all' && card.value.toString() != stageFilter) {
        return false;
      }
      if (rarity != 'all' && skill?.rarity != rarity) return false;
      if (skillFilter != 'all' && skill?.id != skillFilter) return false;
      final q = query.text.trim().toLowerCase();
      return q.isEmpty ||
          card.key.name.toLowerCase().contains(q) ||
          (skill?.name.toLowerCase().contains(q) ?? false) ||
          (skill?.description.toLowerCase().contains(q) ?? false);
    }).toList();
    found.sort((a, b) {
      final ai = '${a.key.id}:${a.value}', bi = '${b.key.id}:${b.value}';
      final ao = owned.contains(ai), bo = owned.contains(bi);
      if (ao != bo) return ao ? -1 : 1;
      final result = switch (sort) {
        'atk' => (attacks[bi] ?? -1).compareTo(attacks[ai] ?? -1),
        'crit' => (crits[bi] ?? -1).compareTo(crits[ai] ?? -1),
        'stage' => b.value.compareTo(a.value),
        'rarity' =>
          SkillCatalog.rarities
              .indexOf(SkillCatalog.byId(skills[bi])?.rarity ?? 'common')
              .compareTo(
                SkillCatalog.rarities.indexOf(
                  SkillCatalog.byId(skills[ai])?.rarity ?? 'common',
                ),
              ),
        _ => a.key.name.compareTo(b.key.name),
      };
      return result != 0 ? result : ai.compareTo(bi);
    });
    return Container(
      decoration: const BoxDecoration(
        image: DecorationImage(
          image: AssetImage('assets/idle/arena/background_deck.webp'),
          fit: BoxFit.cover,
        ),
      ),
      child: ClipRect(
        child: BackdropFilter(
          filter: ui.ImageFilter.blur(sigmaX: 3, sigmaY: 3),
          child: Container(
            decoration: const BoxDecoration(color: Color(0x99202c47)),
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 5),
            child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title == 'CARTE' ? 'LE TUE CARTE' : 'YOUR CARDS',
                      style: const TextStyle(
                        fontFamily: 'Georgia',
                        fontSize: 23,
                        fontWeight: FontWeight.w800,
                        color: Color(0xffffd892),
                      ),
                    ),
                    Text(
                      '${owned.length}/33 ${_t('possedute', 'owned')} · ${deck.length}/9 ${_t('nel mazzo', 'in deck')}',
                      style: const TextStyle(
                        color: Color(0xffaabbd2),
                        fontSize: 11,
                      ),
                    ),
                    if (widget.deckDirty)
                      Text(
                        context.tr('Local deck · not synchronized'),
                        style: const TextStyle(
                          color: Color(0xffffc36b),
                          fontSize: 11,
                        ),
                      ),
                  ],
                ),
              ),
              OutlinedButton.icon(
                key: const Key('collection-edit-deck'),
                onPressed: () async {
                  if (widget.tutorial.active) return;
                  await widget.onOpenDeck();
                  if (context.mounted) _openDeck(context);
                },
                icon: const Icon(Icons.style_outlined, size: 16),
                label: Text(_t('MODIFICA MAZZO', 'EDIT DECK')),
                style: OutlinedButton.styleFrom(
                  foregroundColor: const Color(0xffffd892),
                  side: const BorderSide(color: Color(0xffbba069)),
                  textStyle: const TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          TextField(
            key: const Key('collection-search'),
            controller: query,
            style: const TextStyle(color: Colors.white, fontSize: 14),
            decoration: InputDecoration(
              isDense: true,
              filled: true,
              fillColor: const Color(0xff162741),
              prefixIcon: const Icon(Icons.search, color: Color(0xffffd892)),
              suffixIcon: query.text.isNotEmpty
                  ? IconButton(
                      onPressed: query.clear,
                      icon: const Icon(Icons.close, color: Colors.white),
                    )
                  : null,
              hintText: _t(
                'Cerca personaggio o abilità...',
                'Search hero or skill...',
              ),
              hintStyle: const TextStyle(color: Color(0xffb4c4d6)),
              contentPadding: const EdgeInsets.symmetric(vertical: 11),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
              ),
            ),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              for (final item in [
                ('owned', _t('POSSEDUTE', 'OWNED')),
                ('all', _t('TUTTE', 'ALL')),
                ('missing', _t('BLOCCATE', 'LOCKED')),
              ])
                Expanded(child: Padding(
                  padding: const EdgeInsets.only(right: 5),
                  child: FittedBox(fit: BoxFit.scaleDown, child: ChoiceChip(
                    label: Text(item.$2),
                    selected: ownership == item.$1,
                    showCheckmark: false,
                    onSelected: (_) => setState(() => ownership = item.$1),
                    visualDensity: VisualDensity.compact,
                    labelStyle: const TextStyle(
                      fontSize: 9,
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                    ),
                    selectedColor: const Color(0xff795d2c),
                    backgroundColor: const Color(0xff1b2c46),
                  )),
                )),
              IconButton(
                key: const Key('collection-toggle-filters'),
                tooltip: _t('Filtri avanzati', 'Advanced filters'),
                onPressed: () =>
                    setState(() => expandedFilters = !expandedFilters),
                icon: Icon(
                  expandedFilters ? Icons.tune : Icons.filter_list,
                  color: const Color(0xffffd892),
                ),
              ),
            ],
          ),
          if (expandedFilters) ...[
            Row(
              children: [
                Expanded(
                  child: _dropdown(stageFilter, [
                    ('all', _t('TUTTI GLI STAGE', 'ALL STAGES')),
                    ('1', '${context.tr('STAGE')} 1'),
                    ('2', '${context.tr('STAGE')} 2'),
                    ('3', '${context.tr('STAGE')} 3'),
                  ], (v) => setState(() => stageFilter = v)),
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: _dropdown(
                    rarity,
                    [
                      ('all', _t('TUTTE LE RARITÀ', 'ALL RARITIES')),
                      ('common', _t('COMUNE', 'COMMON')),
                      ('uncommon', _t('NON COMUNE', 'UNCOMMON')),
                      ('rare', _t('RARA', 'RARE')),
                      ('epic', _t('EPICA', 'EPIC')),
                      ('legendary', _t('LEGGENDARIA', 'LEGENDARY')),
                      ('ultra', 'ULTRA'),
                    ],
                    (v) => setState(() {
                      rarity = v;
                      skillFilter = 'all';
                    }),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 5),
            _dropdown(skillFilter, [
              ('all', _t('TUTTE LE ABILITÀ', 'ALL SKILLS')),
              for (final skill in SkillCatalog.skills)
                if (rarity == 'all' || skill.rarity == rarity)
                  (skill.id, skill.localized(context).name.toUpperCase()),
            ], (v) => setState(() => skillFilter = v)),
          ],
          Row(
            children: [
              Expanded(
                child: _dropdown(sort, [
                  ('atk', _t('ATK ALTO → BASSO', 'ATK HIGH → LOW')),
                  ('crit', _t('CRIT ALTO → BASSO', 'CRIT HIGH → LOW')),
                  ('rarity', _t('RARITÀ ABILITÀ', 'SKILL RARITY')),
                  ('stage', _t('STAGE ALTO → BASSO', 'STAGE HIGH → LOW')),
                  ('name', _t('NOME A–Z', 'NAME A–Z')),
                ], (v) => setState(() => sort = v)),
              ),
              const SizedBox(width: 6),
              Text(
                '${found.length} ${_t('RISULTATI', 'RESULTS')}',
                style: const TextStyle(fontSize: 10, color: Color(0xffb9cadf)),
              ),
              IconButton(
                onPressed: reset,
                tooltip: _t('Azzera filtri', 'Reset filters'),
                visualDensity: VisualDensity.compact,
                icon: const Icon(
                  Icons.restart_alt,
                  color: Color(0xffffd892),
                  size: 20,
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Expanded(
            child: found.isEmpty
                ? Center(
                    child: TextButton(
                      onPressed: reset,
                      child: Text(
                        _t(
                          'Nessuna carta trovata · AZZERA FILTRI',
                          'No cards found · RESET FILTERS',
                        ),
                      ),
                    ),
                  )
                : KeyedSubtree(
                  key: widget.tutorial.targets.anchor('cards.browse'),
                  child: GridView.builder(
                    key: const Key('collection-scroll-grid'),
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    padding: const EdgeInsets.only(bottom: 14),
                    gridDelegate:
                        const SliverGridDelegateWithFixedCrossAxisCount(
                          crossAxisCount: 2,
                          childAspectRatio: .68,
                          mainAxisSpacing: 9,
                          crossAxisSpacing: 9,
                        ),
                    itemCount: found.length,
                    itemBuilder: (context, index) {
                      final card = found[index];
                      final view = _card(context, card.key, card.value);
                      return index == 0
                          ? KeyedSubtree(key: widget.tutorial.targets.anchor('cards.example'), child: view)
                          : view;
                    },
                  ),
                ),
          ),
        ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _dropdown(
    String value,
    List<(String, String)> options,
    ValueChanged<String> change,
  ) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8),
    decoration: BoxDecoration(
      color: const Color(0xff172a45),
      border: Border.all(color: const Color(0xff586880)),
      borderRadius: BorderRadius.circular(7),
    ),
    child: DropdownButtonHideUnderline(
      child: DropdownButton<String>(
        value: value,
        isExpanded: true,
        isDense: true,
        dropdownColor: const Color(0xff182940),
        style: const TextStyle(
          color: Colors.white,
          fontSize: 10,
          fontWeight: FontWeight.w800,
        ),
        items: [
          for (final item in options)
            DropdownMenuItem<String>(
              value: item.$1,
              child: Text(
                item.$2,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
        ],
        onChanged: (v) {
          if (v != null) change(v);
        },
      ),
    ),
  );

  void _openDeck(BuildContext context) => showDialog<void>(
    context: context,
    useSafeArea: false,
    builder: (dialogContext) => Dialog.fullscreen(
      backgroundColor: const Color(0xff0c1528),
      child: SafeArea(
        child: Column(
          children: [
            Container(
              decoration: const BoxDecoration(
                color: Color(0xff101e37),
                border: Border(bottom: BorderSide(color: Color(0xffb89a61))),
              ),
              child: Row(
                children: [
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      _t('MODIFICA IL MAZZO', 'EDIT MY DECK'),
                      style: const TextStyle(
                        fontFamily: 'Georgia',
                        fontSize: 21,
                        color: Color(0xfff5d28b),
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  IconButton(
                    key: const Key('close-deck-editor'),
                    tooltip: _t('Chiudi', 'Close'),
                    onPressed: () => Navigator.maybePop(dialogContext),
                    icon: const Icon(
                      Icons.close,
                      color: Colors.white,
                      size: 28,
                    ),
                  ),
                  const SizedBox(width: 8),
                ],
              ),
            ),
            Expanded(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 850),
                  child: DeckBuilder(
                    italian: context.krLanguage == KrLanguage.italian,
                    owned: owned,
                    initial: deck,
                    attacks: attacks,
                    crits: crits,
                    skills: skills,
                    onSave: (value) {
                      onDeck(value);
                      Navigator.pop(dialogContext);
                    },
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );

  Widget _card(BuildContext context, dynamic hero, int stage) {
    final id = '${hero.id}:$stage',
        isOwned = owned.contains(id),
        isSelected = active == id;
    return Semantics(
      label: KardRuneCatalog.isOlympus(hero.id) ? '${hero.name} Ultra' : '${hero.name} Stage $stage',
      button: true,
      selected: isSelected,
      child: GestureDetector(
        key: ValueKey('collection-card-$id'),
        behavior: HitTestBehavior.opaque,
        onTap: () {
          final teaching = widget.tutorial.opensCard;
          if (widget.tutorial.active && !teaching) return;
          if (isOwned && !teaching) onSelect(id);
          _openCard(context, hero, stage, isOwned, teaching: teaching);
          if (teaching) widget.tutorial.matched(TrainingAction.openCard);
        },
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 120),
          padding: const EdgeInsets.all(5),
          decoration: BoxDecoration(
            // Frosted glass around the original card artwork. The Cards page
            // already blurs its backdrop, so no costly blur is needed per card.
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0x9a344962), Color(0x55111e35)],
            ),
            border: Border.all(
              color: isSelected
                  ? const Color(0xff7fd7c3)
                  : const Color(0x62c3a669),
              width: isSelected ? 2 : 1,
            ),
            borderRadius: BorderRadius.circular(12),
            boxShadow: isSelected
                ? const [BoxShadow(color: Color(0x557fd7c3), blurRadius: 8)]
                : null,
          ),
          child: Stack(
            fit: StackFit.expand,
            children: [
              CharacterCardArt(
                key: ValueKey('card-frame-$id'),
                asset: hero.cardAsset(hero.stages[stage - 1]),
                artKey: ValueKey('card-art-$id'),
                statsKey: ValueKey('card-stats-$id'),
                hp: CombatRules.hpForStage(stage),
                attack: isOwned ? attacks[id] : null,
                crit: isOwned ? crits[id] : null,
                skillId: isOwned ? skills[id] : null,
                imageOpacity: isOwned ? 1 : .28,
              ),
              if (!isOwned)
                const IgnorePointer(
                  child: Center(
                    child: Text(
                      '?',
                      style: TextStyle(
                        fontSize: 28,
                        color: Color(0xfff5d28b),
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  void _openCard(BuildContext context, dynamic hero, int stage, bool isOwned, {bool teaching = false}) {
    final id = '${hero.id}:$stage';
    final skill = SkillCatalog.byId(skills[id])?.localized(context);
    final availableHeight = MediaQuery.sizeOf(context).height;
    showDialog<void>(
      context: context,
      barrierDismissible: !teaching,
      builder: (dialogContext) => KrLocaleScope(
        language: widget.language,
        child: PopScope(
          canPop: !teaching,
          child: Dialog(
          key: ValueKey('card-details-$id'),
          backgroundColor: Colors.transparent,
          insetPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 18),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(22),
            child: BackdropFilter(
              filter: ui.ImageFilter.blur(sigmaX: 12, sigmaY: 12),
              child: Container(
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [Color(0xd92b405b), Color(0xb509152c)],
                  ),
                  border: Border.all(color: const Color(0xb8d5ad62), width: 1.3),
                  borderRadius: BorderRadius.circular(22),
                ),
                constraints: BoxConstraints(
                  maxWidth: 520,
                  maxHeight: availableHeight * .94,
                ),
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(12, 10, 12, 14),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Row(
                        children: [
                          const SizedBox(width: 42),
                          Expanded(
                            child: Text(
                              KardRuneCatalog.isOlympus(hero.id) ? '${hero.name.toString().toUpperCase()} · ULTRA' : '${hero.name.toString().toUpperCase()} · ${_t('STAGE', 'STAGE')} $stage',
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontFamily: 'Georgia',
                                fontSize: 20,
                                color: Color(0xfff5d28b),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          IconButton(
                            key: ValueKey('card-story-info-$id'),
                            tooltip: CardLore.title(widget.language),
                            icon: const Icon(Icons.info_outline, color: Color(0xffffd892), size: 27),
                            onPressed: () => showDialog<void>(
                              context: dialogContext,
                              builder: (storyContext) => KrLocaleScope(
                                language: widget.language,
                                child: AlertDialog(
                                  key: ValueKey('card-story-dialog-$id'),
                                  backgroundColor: const Color(0xff15243c),
                                  shape: RoundedRectangleBorder(
                                    side: const BorderSide(color: Color(0xffd5ad62)),
                                    borderRadius: BorderRadius.circular(18),
                                  ),
                                  title: Text(
                                    '${hero.name} · ${CardLore.title(widget.language)}',
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(color: Color(0xffffd892), fontSize: 18),
                                  ),
                                  content: ConstrainedBox(
                                    constraints: BoxConstraints(maxWidth: 410, maxHeight: availableHeight * .55),
                                    child: SingleChildScrollView(
                                      child: Text(
                                        CardLore.forStage(widget.language, hero.id as String, stage),
                                        style: const TextStyle(color: Color(0xffe4e7ed), fontSize: 14, height: 1.5),
                                      ),
                                    ),
                                  ),
                                  actions: [
                                    TextButton(
                                      onPressed: () => Navigator.pop(storyContext),
                                      child: Text(KrTranslations.translate(widget.language, 'CLOSE')),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      SizedBox(
                        key: teaching ? widget.tutorial.targets.anchor('cards.detail') : null,
                        height: (availableHeight * .43).clamp(245.0, 360.0).toDouble(),
                        child: CharacterCardArt(
                          key: ValueKey('card-detail-frame-$id'),
                          asset: hero.cardAsset(hero.stages[stage - 1]),
                          hp: CombatRules.hpForStage(stage),
                          attack: isOwned ? attacks[id] : null,
                          crit: isOwned ? crits[id] : null,
                          skillId: isOwned ? skills[id] : null,
                        ),
                      ),
                      const SizedBox(height: 12),
                      if (isOwned && skill != null) ...[
                        Center(child: SkillRarityBadge(skill: skill)),
                        const SizedBox(height: 6),
                        Text(
                          skill.description,
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: Color(0xffd2dced), fontSize: 11),
                        ),
                        Text(
                          '${skill.trigger} · ${skill.limit}',
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: Color(0xffa9bdd4), fontSize: 10),
                        ),
                        Text(
                          KardRuneCatalog.isOlympus(hero.id) ? 'GODS OF OLYMPUS · ULTRA' : '${_t('STAGE', 'STAGE')} $stage: ${(SkillCatalog.weights[stage]![SkillCatalog.rarities.indexOf(skill.rarity)] / 50).toStringAsFixed(2)}% ${_t('PER EVOCAZIONE', 'PER PULL')}',
                          style: const TextStyle(color: Color(0xffa9bdd4), fontSize: 10),
                        ),
                        const SizedBox(height: 8),
                      ],
                      Text(
                        isOwned
                            ? _t('CAMPIONE ATTIVO', 'ACTIVE CHAMPION')
                            : _t('NON COLLEZIONATA', 'NOT COLLECTED'),
                        style: TextStyle(
                          color: isOwned ? const Color(0xff7fd7c3) : const Color(0xffa0b0c8),
                          fontSize: 10,
                          letterSpacing: 1.1,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 12),
                      KeyedSubtree(
                        key: teaching ? widget.tutorial.targets.anchor('cards.close') : null,
                        child: _RuneButton(
                          label: _t('CHIUDI', 'CLOSE'),
                          onTap: () {
                            Navigator.pop(dialogContext);
                            if (teaching) widget.tutorial.matched(TrainingAction.closeCard);
                          },
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
        ),
      ),
    );
  }
}

class _OneTimeNameField extends StatefulWidget {
  const _OneTimeNameField({required this.initialName, required this.onSubmit});
  final String initialName;
  final Future<void> Function(String) onSubmit;
  @override
  State<_OneTimeNameField> createState() => _OneTimeNameFieldState();
}

class _OneTimeNameFieldState extends State<_OneTimeNameField> {
  late final TextEditingController controller = TextEditingController(
    text: widget.initialName == 'Runebearer' ? '' : widget.initialName,
  );
  bool busy = false;
  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: TextField(
          controller: controller,
          maxLength: 20,
          decoration: InputDecoration(
            labelText: context.tr('DISPLAY NAME'),
            counterText: '',
          ),
        ),
      ),
      TextButton(
        key: const Key('confirm-display-name'),
        onPressed: busy
            ? null
            : () async {
                setState(() => busy = true);
                try {
                  await widget.onSubmit(controller.text);
                } finally {
                  if (mounted) setState(() => busy = false);
                }
              },
        child: Text(context.tr('CONFIRM NAME')),
      ),
    ],
  );
}

class _Profile extends StatelessWidget {
  const _Profile({
    required this.name,
    required this.avatar,
    required this.onName,
    required this.onAvatar,
    required this.language,
    required this.onLanguage,
    required this.motion,
    required this.onMotion,
    required this.audio,
    required this.onAudioChanged,
    required this.cloud,
    required this.cloudMessage,
    required this.onCloudRetry,
  });
  final String name, avatar;
  final Future<void> Function(String) onName;
  final ValueChanged<String> onAvatar;
  final KrLanguage language;
  final VoidCallback onLanguage;
  final MotionPreference motion;
  final ValueChanged<MotionPreference> onMotion;
  final GameAudio audio;
  final VoidCallback onAudioChanged;
  final CloudAccountController? cloud;
  final String cloudMessage;
  final VoidCallback onCloudRetry;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final compact = constraints.maxHeight < 500;
      return Padding(
        padding: const EdgeInsets.fromLTRB(19, 10, 19, 7),
        child: Column(
          children: [
            if (!compact) ...[
              const _Eyebrow(compact: true),
              const SizedBox(height: 3),
            ],
            Text.rich(
              TextSpan(
                text: '${context.tr('PLAYER')} ',
                children: [
                  TextSpan(
                    text: context.tr('PROFILE'),
                    style: TextStyle(color: Color(0xfff5d28b)),
                  ),
                ],
              ),
              style: TextStyle(
                fontFamily: 'Georgia',
                fontSize: 25,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 7),
            Expanded(
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  gradient: const RadialGradient(
                    center: Alignment(0, -.5),
                    colors: [Color(0xff365174), Color(0xff111e35)],
                  ),
                  border: Border.all(color: const Color(0x6bc6aa65)),
                  borderRadius: BorderRadius.circular(15),
                ),
                child: Column(
                  children: [
                    Expanded(
                      child: Image.asset(
                        'assets/idle/avatars/avatar_$avatar.webp',
                        fit: BoxFit.contain,
                      ),
                    ),
                    if (!compact) ...[
                      Text(
                        context.tr('RUNE ADVENTURER'),
                        style: const TextStyle(
                          color: Color(0xffe8c77d),
                          fontSize: 8,
                          letterSpacing: 1.3,
                        ),
                      ),
                      Text(
                        name,
                        style: const TextStyle(
                          fontFamily: 'Georgia',
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        context.tr('LOCAL ACCOUNT · LEVEL 1'),
                        style: const TextStyle(
                          color: Color(0xffa6daff),
                          fontSize: 8,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            if (!compact) ...[
              const SizedBox(height: 5),
              Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  context.tr('CHOOSE YOUR AVATAR'),
                  style: const TextStyle(
                    fontFamily: 'Georgia',
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              Wrap(
                children: [
                  for (final id in ['player', 'guard', 'vassal', 'king'])
                    IconButton(
                      onPressed: () => onAvatar(id),
                      padding: const EdgeInsets.all(2),
                      constraints: const BoxConstraints.tightFor(
                        width: 38,
                        height: 38,
                      ),
                      icon: CircleAvatar(
                        backgroundImage: AssetImage(
                          'assets/idle/avatars/avatar_$id.webp',
                        ),
                      ),
                    ),
                ],
              ),
            ],
            if (cloud?.identity != null && (cloud!.nameChosen || cloud!.isGuest))
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Text(
                  '${context.tr('DISPLAY NAME')}: ${cloud!.publicDisplayName ?? name}',
                  style: const TextStyle(
                    fontSize: 12,
                    color: Color(0xffffdfa8),
                  ),
                ),
              )
            else if (cloud?.identity != null)
              _OneTimeNameField(
                initialName: cloud?.guestDisplayName == null ? name : '',
                onSubmit: onName,
              )
            else
              Text(
                context.tr('Sign in to choose your permanent name.'),
                style: const TextStyle(fontSize: 10),
              ),
            /*TextField(
              maxLength: 20,
              style: const TextStyle(fontSize: 12),
              decoration: InputDecoration(
                labelText: context.tr('DISPLAY NAME'),
                counterText: '',
                isDense: true,
                filled: true,
                fillColor: const Color(0xff0e1b35),
                contentPadding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 6,
                ),
                enabledBorder: OutlineInputBorder(
                  borderSide: const BorderSide(color: Color(0x5e7a89a6)),
                  borderRadius: BorderRadius.circular(9),
                ),
              ),
              onSubmitted: onName,
            ),*/
            Container(
              key: const Key('account-section'),
              width: double.infinity,
              margin: const EdgeInsets.only(top: 5, bottom: 5),
              padding: const EdgeInsets.fromLTRB(8, 4, 8, 3),
              decoration: BoxDecoration(
                color: const Color(0xcc0e1b35),
                border: Border.all(color: const Color(0x668ca7c5)),
                borderRadius: BorderRadius.circular(9),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Row(children: [Text(
                      context.tr('ACCOUNT'),
                      style: const TextStyle(
                        color: Color(0xffeac981),
                        fontSize: 8,
                        letterSpacing: 1.1,
                        fontWeight: FontWeight.w800,
                      ),
                    ), const Spacer(), if(cloud?.identity!=null) AdminTestTools(key:ValueKey(cloud!.identity!.uid),cloud:cloud!)]),
                  ),
                  if (cloud == null) ...[
                    Text(
                      context.tr(cloudMessage),
                      maxLines: 2,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 9),
                    ),
                    TextButton(
                      key: const Key('cloud-retry'),
                      onPressed: onCloudRetry,
                      style: TextButton.styleFrom(
                        visualDensity: VisualDensity.compact,
                      ),
                      child: Text(context.tr('RETRY')),
                    ),
                  ] else ...[
                    Text(
                      cloud!.identity?.email ??
                          cloud!.identity?.displayName ??
                          cloud!.message,
                      key: const Key('cloud-identity'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    Text(
                      context.tr(cloud!.message),
                      key: const Key('cloud-status'),
                      maxLines: 2,
                      textAlign: TextAlign.center,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 9),
                    ),
                    if (cloud!.isGuest)
                      Text(context.tr('GUEST · LINK AN ACCOUNT TO SAVE PROGRESS'),
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 9)),
                    if (cloud!.isGuest && cloud!.state == CloudAccountState.review)
                      Row(
                        children: [
                          Expanded(child: TextButton(
                            onPressed: cloud!.uploadLocal,
                            child: Text(context.tr('UPLOAD LOCAL')),
                          )),
                          Expanded(child: TextButton(
                            onPressed: cloud!.loadCloud,
                            child: Text(context.tr('LOAD CLOUD')),
                          )),
                        ],
                      ),
                    if (cloud!.identity == null && cloud!.mobileHandoff)
                      Text(context.tr('Login managed by the KardRune app'))
                    else if (cloud!.identity == null || cloud!.isGuest)
                      Row(
                        children: [
                          if (cloud!.identity == null && cloud!.supportsGuest)
                            Expanded(child: TextButton(
                              key: const Key('profile-play-as-guest'),
                              onPressed: cloud!.state == CloudAccountState.loading
                                  ? null : cloud!.startGuestSession,
                              child: Text(context.tr('PLAY AS GUEST'), textAlign: TextAlign.center),
                            )),
                          Expanded(
                            child: TextButton(
                              key: const Key('cloud-google'),
                              onPressed: cloud!.signInGoogle,
                              style: TextButton.styleFrom(
                                visualDensity: VisualDensity.compact,
                              ),
                              child: Text(context.tr('GOOGLE')),
                            ),
                          ),
                          Expanded(
                            child: TextButton(
                              key: const Key('cloud-email'),
                              onPressed: () => _showCloudEmailDialog(context, cloud!),
                              style: TextButton.styleFrom(
                                visualDensity: VisualDensity.compact,
                              ),
                              child: Text(context.tr('EMAIL')),
                            ),
                          ),
                        ],
                      )
                    else
                      Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if (cloud!.identity?.displayName case final name?)
                            Text(
                              name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 10),
                            ),
                          if (cloud!.state == CloudAccountState.review &&
                              !cloud!.mobileHandoff) ...[
                            Row(
                              children: [
                                Expanded(
                                  child: TextButton(
                                    onPressed: cloud!.uploadLocal,
                                    child: Text(context.tr('UPLOAD LOCAL')),
                                  ),
                                ),
                                Expanded(
                                  child: TextButton(
                                    onPressed: cloud!.loadCloud,
                                    child: Text(context.tr('LOAD CLOUD')),
                                  ),
                                ),
                              ],
                            ),
                          ],
                          if (!cloud!.mobileHandoff)
                            TextButton.icon(
                              key: const Key('cloud-logout'),
                              onPressed: cloud!.signOut,
                              icon: const Icon(Icons.logout, size: 14),
                              label: Text(context.tr('LOGOUT')),
                            ),
                          if (cloud!.hasGuestBackup)
                            TextButton(
                              onPressed: cloud!.restoreGuestBackup,
                              child: Text(context.tr('RESTORE OFFLINE SAVE')),
                            ),
                        ],
                      ),
                  ],
                ],
              ),
            ),
            Align(
              alignment: Alignment.centerLeft,
              child: Text(
                context.tr('GRAPHICS SETTINGS · ANIMATIONS'),
                style: const TextStyle(
                  color: Color(0xffeac981),
                  fontSize: 8,
                  letterSpacing: 1.1,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
            const SizedBox(height: 5),
            Row(
              children: [
                for (final value in MotionPreference.values) ...[
                  Expanded(
                    child: GestureDetector(
                      key: ValueKey(
                        'motion-${value.name}${motion == value ? '-selected' : ''}',
                      ),
                      onTap: () => onMotion(value),
                      child: Container(
                        height: 28,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: motion == value
                              ? const Color(0xff463c30)
                              : const Color(0xff142541),
                          border: Border.all(
                            color: motion == value
                                ? const Color(0x88dabb77)
                                : const Color(0x457484a1),
                          ),
                          borderRadius: BorderRadius.circular(7),
                        ),
                        child: Text(
                          context.tr(switch (value) {
                            MotionPreference.automatic => 'AUTOMATIC',
                            MotionPreference.full => 'FULL ANIMATIONS',
                            MotionPreference.reduced => 'REDUCED',
                          }),
                          style: TextStyle(
                            color: motion == value
                                ? const Color(0xffffe3a4)
                                : const Color(0xffacbfd6),
                            fontSize: 7,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ),
                  if (value != MotionPreference.reduced)
                    const SizedBox(width: 5),
                ],
              ],
            ),
            Row(children: [
              Expanded(child: TextButton(
              style: TextButton.styleFrom(visualDensity: VisualDensity.compact),
              onPressed: onLanguage,
              child: Text(
                '${context.tr('LANGUAGE')} · ${language.flag} ${language.label}',
                style: const TextStyle(color: Color(0xffa6b9d0), fontSize: 9),
              ),
              )),
            IconButton(
              key: const Key('audio-settings'),
              onPressed: () {
                audio.unlock();
                showDialog<void>(context: context, builder: (dialogContext) => StatefulBuilder(
                  builder: (context, update) => AlertDialog(
                    title: Text(context.tr('Audio')),
                    content: Column(mainAxisSize: MainAxisSize.min, children: [
                      SwitchListTile(title: Text(context.tr('Music')), value: audio.musicEnabled,
                        onChanged: (v) { audio.setMusicEnabled(v); update(() {}); onAudioChanged(); }),
                      Slider(value: audio.musicVolume, label: context.tr('Music volume'), onChanged: (v) { audio.setMusicVolume(v); update(() {}); }),
                      SwitchListTile(title: Text(context.tr('Sound effects')), value: audio.sfxEnabled,
                        onChanged: (v) { audio.setSfxEnabled(v); update(() {}); onAudioChanged(); }),
                      Slider(value: audio.sfxVolume, label: context.tr('Effects volume'), onChanged: (v) { audio.setSfxVolume(v); update(() {}); }),
                    ]),
                  ),
                ));
              },
              tooltip: context.tr('Audio settings'),
              icon: const Icon(Icons.volume_up, size: 16),
            ),
            ]),
          ],
        ),
      );
    },
  );

}

Future<void> _showCloudEmailDialog(
  BuildContext context, CloudAccountController cloud,
) async {
    final email = TextEditingController(), password = TextEditingController();
    final linkingGuest = cloud.isGuest;
    var register = linkingGuest;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text(context.tr('KARDRUNE ACCOUNT')),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                key: const Key('cloud-email-field'),
                controller: email,
                keyboardType: TextInputType.emailAddress,
                decoration: InputDecoration(labelText: context.tr('EMAIL')),
              ),
              TextField(
                key: const Key('cloud-password-field'),
                controller: password,
                obscureText: true,
                decoration: InputDecoration(labelText: context.tr('PASSWORD')),
              ),
              if (!linkingGuest) CheckboxListTile(
                key: const Key('cloud-register-mode'),
                value: register,
                onChanged: (value) =>
                    setDialogState(() => register = value ?? false),
                title: Text(context.tr('CREATE ACCOUNT')),
              ),
            ],
          ),
          actions: [
            if (!linkingGuest) TextButton(
              key: const Key('cloud-forgot-password'),
              onPressed: () async {
                final value = email.text.trim();
                if (!value.contains('@')) return;
                await cloud.sendPasswordReset(value);
              },
              child: Text(context.tr('FORGOT PASSWORD')),
            ),
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: Text(context.tr('CANCEL')),
            ),
            FilledButton(
              key: const Key('cloud-email-submit'),
              onPressed: () async {
                if (password.text.length < 6 || !email.text.contains('@')) {
                  return;
                }
                final success = await cloud.signInEmail(
                  email.text.trim(),
                  password.text,
                  register: register,
                );
                if (success && dialogContext.mounted) {
                  Navigator.pop(dialogContext);
                }
              },
              child: Text(context.tr('CONTINUE')),
            ),
          ],
        ),
      ),
    );
    email.dispose();
    password.dispose();
  }
