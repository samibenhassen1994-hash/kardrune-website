# Official PvP asset conversion

Original production GLBs and benchmarks/assets are never changed by these scripts.

1. Run Blender 5.3 with `--background --python scripts/pvp-optimization/inspect_rigs.py` for supplied FBX skeleton/rest inspection.
2. Run `--background --python scripts/pvp-optimization/convert_assets.py` to generate `idle_flutter/web/combat3d/optimized`. Inputs default to `C:/Users/samib/Desktop/ottimizazzione`; change INPUT for another machine.
3. Run the animation-transfer phase before using the twelve new hero assets: supplied FBXs contain only a static rest action and exported GLBs intentionally omit that empty clip. See the accompanying animation script/report.
4. Run `--background --python scripts/pvp-optimization/validate_assets.py` before geometry compression to verify finite vertex positions, normalized skin weights, valid channel targets and monotonic keyframe times. Run the animation-specific validation after baking.
5. Texture/geometry compression is a separate final phase. Keep conversion-report.json (source measurements) and the final compression report together.

The twelve supplied hero meshes retain authored geometry (~14,279–16,702 triangles), without further destructive simplification. SamCombat, Dren and Nyra use their original rest meshes decimated to approximately 15,000 triangles, retaining UVs, weights and all animation clips. Hero textures cap at 1024; arena textures cap at 2048. All embedded textures were exported with the Blender glTF exporter.

The new arena retains authored geometry and instancing (30,212 triangles across scene instances; 25,319 unique mesh triangles). Its moving gate node is `Grata_Mobile`; `grata_abbassa` and `grata_alza` animate its translation. `Ingresso_Spawn` and `Ingresso_Uscita` are authored entry markers. Mesh coordinates are small and should use the existing viewer environment scale/normalization.

Reports distinguish original production GLB, supplied input, and converted output. Blender bounds are scene-world bounds in Blender's Z-up coordinates; glTF viewer coordinates are Y-up. FBX bone metadata captures rest head/tail in armature space, not normalized viewer coordinates.

Limitations: structural validation does not certify appearance. Reduced hero meshes require visual comparison of silhouettes, skin deformation and materials; missing finger/auxiliary bones in new rigs cannot reproduce those original channels exactly. An animation-transfer report must expose missing channels. Never label unreviewed output as visually identical.

Animation review: `node scripts/pvp-optimization/animation-review.mjs` reads existing baked files and produces one contact sheet and clip inventory per hero in `animation-review/`. It samples every embedded clip at 20%, 50%, and 80%; it does not rewrite GLBs. Existing numeric checks sampled nine frames per clip. `model-animation-manifest.json` records all fifteen decisions and native Walking availability. This is sampled visual validation, not continuous playback or pixel-identical certification.

Two replacements are rejected: Apollo loses the ornate bow visible in the original Attack comparison; Poseidon has incompatible animated facing. Use original production meshes/rigs for these two (lossless packaging/compression is a separate phase). The Poseidon contact sheet intentionally records an unsuccessful global-pi-yaw trial, not an approved runtime offset. The other thirteen replacements show coherent sampled deformation. Some SamCombat and Nyra authored root-motion clips leave the fixed contact camera frame. Original-versus-new contacts are in `animation-contact.png`.


## Release 2026-12-08
Poseidon now uses the user-supplied poseidon-optimized-fixed.glb, compressed directly with all eight embedded clips. No runtime retargeting for this model; native clip aliases provide idle, attack, skill, hit and death. Apollo retains its original model to preserve the ornate bow. Previous rejection reports refer to the superseded Poseidon conversion.

Official online team mode uses hashed Meshopt/KTX2 assets, bounded CacheStorage, PBR/ACES, procedural IBL (not photographic HDRI), contact shadows and High-only character shadow maps. Lower presets disable secondary magical layers and dynamic effect lighting. Resolution adapts with hysteresis. The optimized mesh is shared across presets; additional geometric LOD tiers and bloom are not enabled without performance evidence. No claim of Unity parity or mobile FPS is made.

Gate entry plays before combat_ready; reconnect/hidden-page cancellation restores battle positions. Source originals and Unity comparison are retained. Technical verification: five focused Node tests, Flutter analyzer, Web release build and brief Chrome loading/preset smoke check. No new long benchmark or device gameplay certification per user instruction. Runtime diagnostics: /idle/?pvpDiagnostics=1, then start a PvP battle.

Rollback source: checkpoint/pre-official-three-optimization-20261207 (7ecb22f). Redeploy that frontend without database/Worker changes. Current change requires no migration or Worker deployment.
