# Unity Web / Three.js comparison

Isolated performance fixture. It does not authenticate, access player saves, award
currency, call matchmaking, or replace the official arena.

## Entry points

- `/benchmarks/`: selector, Low / Medium / High, automatic or playable.
- `/benchmarks/test.html?engine=unity`: Unity Web URP renderer.
- `/benchmarks/test.html?engine=three`: existing Three.js renderer, benchmark flag.
- `/idle/benchmarks/`: wrapper inside the existing PWA scope.

Both adapters use the same local `TeamBattle`, six fixed Stage 3 cards, RNG seed
684, original skill catalog, original retargeted clips and shared interface/audio.
Automatic mode runs 120 simulation seconds, starting another fixture battle after
a team is eliminated. The export records the event hash. Playable mode uses the
same CPU with manual allied skill buttons. No account data is involved.

## Assets and rendering

`scripts/benchmark/optimize_assets.py` creates separate copies with Blender:
approximately 15,000 triangles per hero and 20,000 for the arena, 1024px textures.
Decimation precedes the armature modifier. Original assets remain untouched.
`bake-motions.mjs` then embeds the original retargeted clips for Unity and Three.js.
Run the optimizer before the baking step; do not repeatedly bake an already baked
file. The fixture uses Sam, Lira, Dren, Tor, Zeus and Athena, not goblins.

The current package uses standard GLB textures, not KTX2, Draco or Meshopt. It
therefore does not measure those codecs or claim their load-time benefits. The
same GLBs are downloaded by both engines. Unity runtime code is gzip-compressed
in content-addressed opaque files. `unity-transport.mjs` uses the browser's native
DecompressionStream and temporary blob URLs to avoid Pages double compression.
Blob URLs are released after runtime initialization. A modern browser supporting
DecompressionStream is required for Unity; no phone installation is needed.

Presets use render scales 0.75 / 1 / 1.5, capped by device pixel ratio. Optional
adaptive resolution is off by default and explicitly recorded in JSON. Camera
orbit and zoom use the same controls. Renderer shading is not pixel-identical.

## Measurement limits

Frame times use browser wall-clock timestamps, including stalls. Background-tab
samples are excluded. Mean FPS, 1% lows, mean/p95 frame time, >50ms stutters and
>250ms freezes are derived from those samples. This is not a GPU timer.

Resource Timing includes the Three.js iframe. Zero transfer with a nonzero body
is a cache hint, not proof of a completely warm or cold start. `repeatVisit` only
records a previous ready state in that tab. Use a fresh private window for a cold
comparison; do not clear PWA storage or uninstall the game.

JS heap is browser-exposed heap, not total process/GPU memory. WASM capacity is
allocated address-space capacity, not live Unity heap usage. Unsupported counters
are null. Unity GPU counters are unavailable; Three.js exposes calls/triangles.
Desktop headless results must not be interpreted as iPhone/Android performance.

## Reproduce

1. Blender background: `--python scripts/benchmark/optimize_assets.py`.
2. Set `KR_BROWSER_PACKAGES` to a package.json with `playwright-core` and
   `KR_CHROME` to Chrome; run `node scripts/benchmark/bake-motions.mjs`.
3. Unity 6000.3.30f1: `-batchmode -nographics -quit -projectPath <unity-benchmark>
   -executeMethod BuildBenchmark.Build -logFile <external-log>`.
4. `node scripts/benchmark/package-unity.mjs` packages the completed build.
5. `node --test scripts/benchmark/*.test.mjs scripts/team-engine.test.mjs
   scripts/realtime-engine.test.mjs scripts/online-replica.test.mjs`.
6. `node scripts/benchmark/smoke.mjs unity three` runs both 120-second sessions,
   checks errors and event hashes, and writes JSON/screenshots to ignored
   `benchmark-work/`.

Do not serve or upload Unity's build output while a build is writing it: mixing
old WASM/framework files with new data produces invalid runtime results. Serve
the opaque package without Content-Encoding overrides for its `.bin` files.

Checkpoint before this work: `checkpoint/pre-unity-web-comparison-20261206`.
Backend/Worker/D1 release operations are unnecessary for these isolated pages.

## Validation (2026-12-07)

- Unity release build completed with exit code 0.
- 26 Node assertions passed (metrics/assets and existing combat/replica suites).
- Both browser adapters completed 120.0167 simulation seconds, six fixture
  battles, event hash `79688759`, with no uncaught JavaScript errors.
- Screenshots inspected for both renderers. Physical iPhone/Android tests have
  not been performed. These results do not establish which engine is faster on
  those devices. KTX2/Draco/Meshopt and goblin LOD are not part of this fixture.
