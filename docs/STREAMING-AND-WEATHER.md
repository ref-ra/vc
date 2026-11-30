# Streaming, first-person framing and weather repair

This follow-up addresses slow world preparation, loaded-but-not-visible chunks, oversized first-person arms/items, flat repeated cloud masks and disconnected rain.

## Streaming: remove waiting and wasted work

- **Publish completed mesh results first**, independently of the generation/lighting budget. Publication is nearest-first and bounded; one expensive light flood can no longer leave already-prepared nearby geometry waiting indefinitely. Existing chunk identity, world epoch, atlas and neighbor revision/state checks still reject obsolete geometry.
- **Dispatch eligible mesh jobs before additional lighting.** A small bounded dispatch allowance prevents main-thread decoration/lighting from consuming the entire budget before any visible mesh job can be submitted. First-visible nearby meshes have critical priority; ordinary remesh priority remains distance-aware.
- **Batch initial-light invalidations.** A flood can change thousands of light cells in one chunk. Each affected chunk now gets one revision/cancellation at the end of that synchronous initialization instead of repeated cancellation on each cell. Player-edit lighting and the synchronous urgent-edit correctness barrier are retained.
- **Seed actual lighting frontiers.** Fully lit open-air cells no longer all enter the BFS merely because they are in a border column. The initial flood skips neighbors whose initial lighting has not run yet; those neighbors subsequently seed from already-lit chunks. This avoids spreading light into arrays that will immediately be cleared. The test oracle checks exact final sky/block-light buffers across caves, roofs, water, glass and cross-chunk glowstone.
- **Keep the worker pipeline fed.** Bounded terrain lookahead is four snapshots per native lane (previously two), still committed in the original nearest-first order. No extra workers or chunk-radius reduction is used to manufacture a speedup.
- **Avoid short-job worker restart churn.** Replayable work is not terminated for preemption until it has run for 16 ms for a critical arrival, or 80 ms for other higher-priority arrivals. Genuinely long work remains preemptible; explicit cancellation/timeouts remain in force. Native dispatch uses a coalesced microtask instead of an extra timer at every job boundary; the cooperative fallback still schedules timer turns. Dedicated workers yield with MessageChannel rather than accumulating nested-timer clamps.
- **Don't benchmark before showing the first mesh.** A cold first-visible mesh does not wait for C++/WASM compilation and synthetic/real-size calibration. Already-visible remesh work or a worker save can initialize the automatic backend. Once initialized, eligible work can use it normally. Main/urgent work remains JS. This is deliberately latency-first, not “WASM at any cost.”
- **Loading is not a graphics showcase.** While the loading gate is closed, the game keeps the last backdrop and updates the progress UI without executing full-resolution sky, shadow/reflection and bloom passes every frame. The bar now tracks the actual 3×3 playable spawn gate, not the entire requested view radius. The view continues streaming after entering play. Static paused/menu backdrops refresh on resize/settings/pause and at most once a second otherwise; DOM controls/animations and active gameplay are not throttled. This also prevents a background menu from wasting the GPU while another world/tab loads.

Loaded records and generated blocks are not the same thing as a published visible mesh. The repair prioritizes that last stage without removing collision safety, neighbor lighting requirements, save compatibility or edit guards. It cannot make every large-distance chunk instantaneous on every phone; one initial light flood is still synchronous, GPU uploads still cost time and farther chunks still stream progressively.

### Measurements and reproduction

One isolated software-Chromium comparison, same seed (`stream-speed-regression`), same radius 6, one native worker, 4 ms preparation budget and 8 ms driving interval:

| CPU preparation measurement | Before (`c05d455`) | After |
| --- | ---: | ---: |
| All 169 visible chunks prepared/published (289 terrain records) | 6.11 s | 3.51 s |
| Total main-thread initial lighting | 1.28 s | 0.35 s |
| Playable 3×3 near-ready | 1.75 s | 1.23 s |

The same tool reported first-visible at 0.99 s before vs 0.81 s after. An earlier isolated run measured 0.72 s before vs 0.93 s after, so first-visible latency is not consistently better across runs. The strongest result is reduced total streaming/lighting work and preventing completed-result starvation, not a guarantee that every latency improves. Results vary with JIT/GC and host load.

A separate real-loop, portrait, Worker-unavailable check at radius 2 measured near-ready at approximately **3.46 s before vs 2.04 s after**. These are software-browser experiments, not physical phone benchmarks, whole-game FPS claims, or a guarantee of those timings on other seeds/devices/settings. Save timing was not improved by this follow-up.

An optional author tool prints timings, CPU stage totals, first/near/full completion and worker restart/preemption counters:

```sh
# Uses the same locally installed Playwright/Chromium/Three/JSZip dependencies as tests.
node tools/profile-streaming.cjs --radius 6
node tools/profile-streaming.cjs --radius 2 --render --no-workers
# To compare the same tool against the previous single-file game:
mkdir -p .cache
git show c05d455:index.html > .cache/before-stream.html
node tools/profile-streaming.cjs --radius 6 --html .cache/before-stream.html
```

On the current Linux test sandbox these commands require `LD_LIBRARY_PATH=/tmp/al2023/lib`. `CHROME_PATH` can select an installed browser. CPU-only mode intentionally does not render the world; `--render` drives the normal game loop instead. The author tool is not bundled as a new game dependency or runtime service.

## First-person hands

The previous camera-relative arm was a tall upright box very close to the lens, with a large sprite floating above it. This was particularly intrusive in a wide mobile view with both hands active.

- Narrower, shorter arms are angled away from the camera and sit lower, with small sleeve cuffs.
- Held items/flowers/torches are smaller in first person. Third-person attachment scale is unchanged.
- Camera-relative placement accounts for aspect ratio and user FOV, keeping the right/left arms on their respective sides in landscape and portrait.
- The existing `Avatar.hand` visibility parent remains authoritative for Nexus/Odyssey and other cinematic patches. Offhand compensation still keeps the offhand steady while the main hand swings. The world-space held-light tip continues to come from the actual item attachment matrix.

This remains a stylized voxel arm, not a rigged photoreal human hand. Inventory, armor, unrestricted offhand item use, mining, swapping, third-person animation and item silhouette geometry remain intact.

## Clouds: thickness rather than repeated planes

- **Fast / one layer** retains a cheap density preview.
- **High / two layers** integrates six depth samples per band.
- **Ultra / three layers** integrates eight depth samples per band, up to 24 view steps total (with an additional sunward density probe at occupied samples).

The bands start at world heights **154, 241 and 328**, with thicknesses **42, 33 and 24 blocks**. Each has its own noise seed, scale and drift speed; they do not reuse one mask in the same projected position. Rays intersect real altitude slabs and sample continuous 3D density, with a height envelope, billow detail, sunward density shading, transmittance and a small forward-scattering highlight. Camera altitude/parallax changes the view; bands also render when looking downward from above them.

This is a bounded procedural sky ray marcher, not a fluid/weather simulation or an unlimited cinematic volumetric renderer. Cloud shadows remain an inexpensive projected approximation. Ultra costs more GPU time; lower presets keep the fast/off choices. No cloud textures, network downloads, native modules, new render targets or worker pools are required.

## Weather: cloud front → shower → clearing

- A storm first builds cloud coverage over roughly 45 active seconds. Precipitation begins only after coverage passes approximately 62% (about 28 seconds), then ramps smoothly; drops do not instantly appear under a clear sky.
- Ending a storm eases precipitation off before the overcast slowly breaks up. Time freezes when paused; desert suppresses rain and Nether suppresses both rain and coverage. Storm intent still uses the existing saved `raining` flag; transient fade/particle buffers do not change the save format.
- Rain uses transparent, depth-tested **line-segment streaks**, not square point sprites. Trail orientation follows the same horizontal velocity that moves the drop. Its wind comes from `Environment.wind`, shared with vegetation/cloud motion and the wind direction setting.
- Snow remains slower point flakes with wind drift and flutter. Rain/snow intensity controls opacity and bounded particle counts, with the existing mobile count reduction.
- Drops recycle around the player, collide with the world height/roofs and retain a bounded splash budget. The legacy `Weather.points` visibility parent still hides both rain and snow, including when an already-installed Odyssey mod suppresses precipitation on the Moon. Particle storage is allocated once, uses dynamic attributes, and depth writes are disabled to avoid translucent streaks punching holes into the scene.

## Regression coverage

`tests/stream-weather.test.cjs` exercises exact old/new initial-light parity; publication with **zero** generation budget; cold mesh calibration bypass; seeded initial and moved-camera streaming with no permanent holes; projected arm/item bounds at mobile aspect ratios and FOV 55/70/95; storm onset/clearing/pause/desert; physical wind/trail direction; snow/recycling; and real Ultra WebGL rendering below, inside and above cloud bands. Test screenshots are ignored artifacts, not image-generation mockups.

The core-compute test now explicitly verifies first-visible JS publication followed by automatic backend initialization for a real remesh. Existing engine/environment/mobile/worker/gameplay/importer/Nexus/Odyssey/Nether tests remain the broader compatibility guard.

### Final verification

The final sequential run passed **154/154 checks, 0 failures**, in **260,618 ms** (software Chromium). This includes all existing suites and the new streaming/weather coverage, including installed-mod-compatible precipitation visibility. Strict TypeScript declarations, core-kernel/extension/starter source-to-HTML parity, inline/offline script syntax and whitespace checks also passed. A prior run exposed GPU contention between a continuously re-rendering static menu and another browser context; the static-backdrop scheduling repair resolved the repeated navigation timeout, and the final complete run passed without increasing timeouts or removing assertions.
