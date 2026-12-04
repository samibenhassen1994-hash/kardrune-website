# PvP 3D online — checkpoint

## Stato attuale — 2026-12-03

Le sezioni successive sono il diario storico: gli elenchi di lavoro aperto del 1 dicembre non rappresentano più lo stato corrente. Collegamento Flutter, D20 autorevole, riconnessione, journal, round e ottimizzazione dei 15 personaggi sono implementati; ultimo fix applicativo `867549c`.

Verifiche ripetute dopo la ripresa: 172 test Node superati, analyzer Flutter senza problemi e 6 test mirati del coordinatore superati. Il collaudo Chrome con Flutter compilato contro CPU ha concluso due round dopo una disconnessione forzata: un risultato persistito, nessuna violazione foreign key, journal temporaneo vuoto. Caricamento iniziale loopback 2499 ms, riconnessione meno di 1 ms e round successivo 550 ms. Il successivo collaudo fra due contesti Chrome distinti ha concluso tre round (1–2 / 2–1), con riconnessione, input accettati, un solo risultato persistito, foreign key valide e journal vuoto. In questo collaudo i caricamenti dei round successivi sono stati 2311–2350 ms e 1647–1669 ms. Questi tempi non misurano il caricamento su Internet.

Restano obbligatori prima del rilascio: verifica su iPhone PWA e Android WebView reali (inclusi audio, D20 e memoria), verifica del percorso Firebase/ticket con account autorizzati nell'ambiente di rilascio e backup previsto. Il test Chrome usa autoplay consentito: non dimostra lo sblocco audio di Safari. Nessun deploy, modifica D1 o attivazione del flag `PVP_COMBAT3D_ENABLED` eseguiti. La configurazione assente/false mantiene il PvP esistente.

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

## 2026-12-02 — integrazione Flutter, ripresa e caricamento

Il coordinatore Flutter negozia il protocollo 2. La lobby condivisa mantiene la priorità umana e sceglie il protocollo 1 se uno dei client è precedente. Il risultato del D20 e tutti i rilanci arrivano dal Worker. Il vincitore dell’iniziativa apre il duello e il primo attaccante alterna nei round successivi. La presentazione invia solo intenzioni e applica eventi autorevoli.

La perdita di rete apre una finestra di 30 secondi. Un ticket fresco dello stesso utente e il match ID ripristinano selezione, stato, comandi accettati e risultato. Il journal nello storage esistente del Durable Object conserva le fasi e gli eventi del duello. Un riavvio concede una finestra di rientro e annulla l’incontro senza vincitore se entrambi rimangono assenti. I record temporanei vengono rimossi dopo la persistenza del risultato. Nessuna migrazione D1 richiesta.

Il client anticipa il download dell’arena durante la selezione. I modelli confermati vengono scaricati in parallelo e decodificati uno per volta. Lo stesso GLB viene trasferito una sola volta quando entrambi scelgono lo stesso eroe. Cataloghi, effetti, audio e ritratti vengono caricati in parallelo dove indipendenti. Il percorso online evita il precaricamento dell’audio del vecchio duello. I 15 GLB sono passati da 318879856 a 190896068 byte. Verificati byte dei buffer di geometria/animazione, rig, accessori e materiali. Il GLB più grande pesa 25825540 byte.

Verifiche locali: 172 test Node superati, comprese 216 simulazioni di match su sei leghe. Sul client Flutter 194 test deterministici superati; cinque golden differiscono dai riferimenti, con immagini prodotte identiche byte per byte a 575f16a. Partite su due contesti Chrome separati e contro CPU, con input reali dal renderer, interruzione WebSocket forzata e ripresa. I fixture usano solo identità sintetiche e traffico loopback. Asset di collaudo, dipendenze browser e database di test restano locali.

Rilascio ancora disattivato. Per la verifica fisica sono necessari iPhone PWA e Android WebView; la macchina di collaudo espone Windows, Chrome ed Edge. Nessuna modifica remota. Il rollback seleziona il percorso esistente impostando PVP_COMBAT3D_ENABLED=false sul Worker. Acquisire il backup previsto prima di qualsiasi rilascio.

## 2026-12-03 — riuso del renderer alla riconnessione
Flutter conserva lo stesso iframe quando il server ripropone il medesimo match e round. Se la scena è pronta, invia subito combat_ready per ottenere lo snapshot corrente. Un nuovo round crea invece la scena corretta. Test mirato aggiunto e sei test del coordinatore superati. Misura loopback Chrome: primo caricamento 2590 ms, conferma al rientro 1 ms. Questi tempi escludono una rete mobile reale.

## True simultaneous 3vs3 integration
Alternating six-pick draft, server 5-second deadlines, public chosen teams and private three-card hands. All drawn cards consumed. Six verified characters use TeamBattle on server, participant-scoped commands and existing result writer. Draft and six-player snapshots preserved by journal. Two Chrome clients and CPU completed matches with reconnect and database integrity checks. 86 targeted Node tests and 6 Flutter coordinator tests pass; analyzer clean. The opening draft currently uses the existing Flutter dice animation, not the sapphire 3D presentation; selection UI shows chosen hero names and selectable card artwork. Physical device checks pending.

## 2026-12-04 � correction specification, first verified checkpoint
Request: attachments/ad8c2027-90ac-4602-b40c-d6043a53dd9d/Testo incollato.txt. Main synchronized to a648753.
Phase 1: removed the nine extra attack/guard/dodge buttons; removed TeamBattle.request override; team server and replica reject non-skill commands; CPU only requests skills. Original three skill circles retained.
Phase 2, base damage: official team autoDamage=1, legacy duel unchanged. Deterministic regression proved 70 ATK => 70 normal / 140 critical, 15% threshold (0.149 succeeds, 0.15 fails), and damage events equal HP removed. Red/green observed.
Validation: 87 targeted Node tests pass. No deployment: cadence needs recalibration before enabling full ATK in production.
Remaining: full 36-skill audit and realtime adaptation report; balance simulations; measured rendering optimization; sapphire initiative before draft; complete fantasy draft UI; fix and test PWA UPDATE packaging/activation; browser two-client/CPU checks with skill-only controls, Flutter/build, publish Pages and Worker. Existing browser fixture still targets removed guard/attack buttons and must be adapted before browser validation.

## Continuation after 1aa2c6a
Fixed manual packaging leaving __KARDRUNE_PACKAGED_RELEASE__ in HTML/bootstrap/service worker; red/green test demonstrates consistent stamping. Team renderer now uses presentationTime for animation clips and VFX instead of the 10 Hz authoritative clock; HP and command authority unchanged. Seven targeted tests pass. No FPS improvement claimed until browser measurements. Changes not deployed; all remaining gates from prior checkpoint still apply.

## 2026-12-04 final correction verification
Skill-only client/server/CPU; full card ATK; official Zeus/Ares passive values and 12% lifesteal. DoT attribution preserved across retargeting; lethal DoT cancels its owner's hit without breaking simultaneous double-KO. Automatic interval 4s and initial skill charge 2s; 120s match limit, existing attack clips and individual cooldowns retained. All 36 skills exercised in 432 reproducible mixed-stage/stat matches (PVP_3VS3_BALANCE_RESULTS.json). Fixed-roster mean duration 14.17s before timing calibration vs 22.66s after, deaths before first charge 169 vs 0. Mixed-stage sample mean 23.38s; no deaths before first charge. Sampling does not prove absence of every dominant combination. Adaptations compared with catalog in PVP_3VS3_SKILL_ADAPTATIONS.md.
Sapphire D20 uses existing GLB/mobile, face mapping, rerolls and audio. Server waits for both initiative renderers before 5s alternating draft. Original art/stats for both formations and current hand, skill information and animated slot arrival. Widget tests at 320x568,390x844,430x932 pass including selection. Confirmed heroes preload progressively.
UPDATE: manual packaging stamps HTML/bootstrap/worker consistently; failed worker activation can navigate to a verified online release without deleting local storage. Regression test passes.
Validation: 181 Node tests; 195 non-golden Flutter tests plus 3 responsive tests; analyzer clean. Browser CPU and two independent Chrome clients completed Sapphire/draft/combat/reconnect with single result and foreign-key validation. Loopback human measurements: D20 4.35/4.79s, arena 1.53/1.62s, reconnect 2ms. 446 snapshots,1849506 bytes, mean 4147 bytes; local Node tick mean 1.82ms. Not production network latency or Cloudflare CPU measurements.
Rendering: visual clock advances between snapshots. SwiftShader CPU renderer is hardware-unrepresentative: older CPU scene sampled 394ms/frame (~2.5FPS), updated CPU scene 495ms (~2FPS); rosters differed, so no claimed FPS improvement. Fixed-human final scene 468/502ms,1.37M triangles,9-11 calls,27 textures,~177-183MB JS heap. Physical iPhone/Android FPS and GPU load unavailable, no 30/60FPS guarantee. Original 15 optimized models retained. Existing goldens excluded, not regenerated.
Focused final review found no release blockers; initiative attempts now retained for recreated iframe after reconnect. No database migration or account mutations required. Rollback reverts frontend+Worker together; PVP_TEAM_REVISION gates old clients.


## 2026-12-04 - automatic initiative and presentation polish
- Automatic Sapphire D20, original server results/rerolls; supplied table optimized to 333 KB WebP, aspect preserved, gold/purple lighting and shadows.
- Centralized 10-second draft deadline for humans/CPU, automatic expiry, countdown bar and localized opponent wait indicator.
- Authoritative per-character damage, received damage, effective healing, absorption, criticals, skill activations, kills and remaining HP; checkpointed counters and complete final snapshot/finished payload for reconnect.
- MVP score = damage + effective healing + absorption + 10 per actual skill activation + 25 per elimination. Healing and protection count equally with damage. Presentation score only, never used for ranking/rewards.
- Final screen reuses loaded rigs: victory animation, illuminated pedestal, gold particles, cinematic framing, portraits and six comparative stat panels. Ranking delta read from existing ledger; pending reward remains distinct from confirmed credit.
- Combat music at 25% of user volume, restored with 350 ms ramp. User SFX mute/volume, bounded voices/compressor and skill priority preserved.
- Validation: 183 Node tests, 32 relevant Flutter tests, clean analyzer and release build. Complete Chrome CPU/two-client matches including automatic dice, reconnect, six final panels and SQLite integrity/idempotence. No live player accounts used.
- Visual check at 390x844 corrected an overly close MVP camera. SwiftShader is not a physical mobile FPS benchmark. Mobile sound autoplay remains browser-controlled; dice animation never requires audio unlock.
- No database migrations or economy/ranking rule changes. Publish frontend and Worker; rollback via previous deployments without data changes.
- Release integration: preserved concurrent Adventure PRs #93-95 from main; rebuilt combined frontend. Final Node suite: 188 passing; analyzer clean.
