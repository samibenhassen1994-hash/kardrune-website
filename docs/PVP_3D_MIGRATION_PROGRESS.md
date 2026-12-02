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


## Server and replica checkpoint (2026-12-01)
- Added feature-gated protocol 2 lobby path (PVP_COMBAT3D_ENABLED must explicitly equal true; absent/false preserves legacy protocol).
- OnlineDuel uses verified card stats, cryptographic server RNG, wall-clock progression, sequenced/rate-limited intents and inherited blessings scoped per round.
- Existing three-round draw/graveyard/result persistence reused. Tests complete both human/human and human/CPU matches.
- Added combat_prepare/combat_ready handshake: no combat clock before both renderers report ready; 90-second asset timeout yields void result without rewards.
- Added presentation-only OnlineReplica with self/opponent mapping, stale-round rejection, event deduplication and intent-only commands.
- Existing realtime renderer now accepts an optional authoritative replica context; demo settings cannot override it and local combat stepping is disabled in this mode.
- Validation: 90 Node tests passed before loading handshake; 23 targeted tests passed after handshake. Full final count recorded in commit validation below.

### Exact remaining work — NOT production ready
1. Wire combat_prepare/state/ack into Flutter socket events, coordinator, iframe bridge and viewer online mode (optional renderer context is not yet invoked).
2. Server-approved animation timings and D20 starter behavior: current online engine still uses simultaneous automatic cadence and default impact timings.
3. Reconnect grace/snapshot restore and Durable Object lifecycle recovery.
4. Populate round summary from realtime events (current experimental round log empty).
5. Verify all demo skill adaptations against requested live semantics; renderer alias mapping and mobile asset optimization.
6. Oversized GLBs still exceed Pages file limit. Do not deploy this checkpoint.
7. Flutter analyze/build, live two-client/CPU and mobile tests remain outstanding.

No production deployment, database mutation, main merge or push performed. Original source checkouts untouched.
- Final checkpoint validation: 91 Node tests passed, zero failures; node syntax check of realtime-controller passed; git diff --check passed.
## 2026-12-02 — asset e dado ufficiale
Il kit Zaffiro mantiene modello originale, mappa e codice delle facce. La variante mobile usa texture da 1024 px e pesa 546432 byte. I quaternioni e le traiettorie visualizzano ogni coppia trasmessa dal Worker, inclusi i pareggi. Due client Chrome distinti e una CPU hanno completato partite locali attraverso il renderer reale; i test usano dati sintetici. Il flag di produzione resta disattivato.
