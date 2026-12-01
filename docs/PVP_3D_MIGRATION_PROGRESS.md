# PvP 3D online — checkpoint

## Source recovery (2026-12-01)
- Branch: codex/pvp3d-online-integration, base origin/main 269243e.
- Isolated checkout: C:/Users/samib/.codex/worktrees/pvp3d-online/kardrune-website.
- Latest demo recovered from C:/Users/samib/Documents/Codex/2026-11-19/voglio-creare-un-personaggio-3d-per/work/official-arena.
- Reference chat: 01a1f3a8-bbe3-7673-bd87-87cb834bf362.
- Original project checkout and demo checkout untouched. Local changes preserved.
- Source combat3d directory copied and every file SHA256 compared: zero mismatches, 455668942 bytes.
- Recovered realtime 1v1 engine, six-character simultaneous experimental team mode, skill lab, 35 approved skill profiles, all 15 hero models and arena. The user explicitly requires sequential 1v1 rounds, NOT the experimental simultaneous team mode.

## Decisions
- Keep existing matchmaking/deck draw/graveyard/round progression and result persistence.
- Reuse realtime engine and presentation, but move authoritative clock/input/damage into the existing Worker.
- Server-only verified card stats; never demo defaults (700 HP etc.).
- Controlled protocol/feature activation, disabled until full verification; existing engine remains rollback fallback.
- No D1 migrations or production changes performed.

## Outstanding
- Server adapter, complete skill/blessing parity and cooldown/input validation.
- Lobby online protocol, reconnect/snapshot/input sequencing and flood limits.
- Flutter/3D presentation bridge and authoritative rendering.
- CPU strategy per league, simulations and full tests.
- Optimize oversized GLBs (Aria/Lira/Kael/Rhea/Tor exceed Pages per-file limit); visual evolution variants need inventory.
- Two-client and CPU full matches; mobile/WebView checks.
- Backup and controlled deploy only after all gates pass.

## Recovery validation
19 recovered Node suites/tests passed, including 108 complete authoritative legacy duels and all 36 skills. Updated two obsolete test assumptions (Lira is now present; skill-duel path defaults to repository source). No online integration claimed yet.

