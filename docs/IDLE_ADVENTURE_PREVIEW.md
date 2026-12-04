# Adventure 1-1 — Goblin Lootrunner (draft preview)

This isolated PvE vertical slice shares the PvP realtime rules, renderer, RoyalArena and character assets. The existing active card provides HP, ATK, CRIT and skill. No PvP endpoints or wallet writes are invoked. The player has automatic attacks plus a single skill button, matching the team UI concept. Auto damage multiplier is 1, skill effects and crits are still applied by the shared engine.

## Preview
After building the Flutter web source, open Adventure on the arena landing screen. Alternatively serve the website locally and navigate to /idle/combat3d/adventure.html?hero=sam&hp=240&attack=70&crit=8&skill=C1.
The attached Meshy FBX and texture are not included in this branch. Unzip the export, select the FBX and PNG in the file input; FBX import uses the pinned r187 CDN loader. Alternatively import a textured GLB locally or place GoblinLootrunner.glb alongside adventure.html in idle_flutter/web/combat3d. A GLB is preferable for release. Running is the supplied animation; additional combat motions are attempted using the existing retarget library, not bespoke goblin clips.
The stage uses the existing arena as temporary scenery. Base enemy HP 180, ATK 12, CRIT 5, preview reward 25 Shards, 90 second limit. No reward on timeout without KO or defeat. These values are tuning defaults, not production balance.

## Checks
Run node --test scripts/adventure-engine.test.mjs and flutter analyze/test from the normal project workflow. Browser smoke test is required with the actual goblin and on Android/iOS before release. Verify FBX import, texture orientation, rig, attack and KO animations and actual card selection.
Production Shards require a separate authenticated server-authoritative PvE session with idempotent settlement, owned-card validation, replay protection, rate limits and balance policy. Never credit client preview results. No migration or deployment in this branch.
