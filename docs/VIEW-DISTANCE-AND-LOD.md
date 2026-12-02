# Exploration streaming and a 30-chunk horizon

This native update targets slow/missing exploration scenery and a view-distance control that seemed not to change visibility. No mod import or new browser dependency is required.

## LOD choice and gap coverage

**Settings → Graphics → Distant terrain LOD (recommended)** turns LOD on or off. It defaults to **on**, is saved in browser preferences, survives reloads/new worlds and is not changed by selecting a graphics preset. **Off** removes LOD meshes, cancels their work and loads the selected range with native chunks instead. Fog still follows the selected range. Full-native distance 30 is far more expensive in memory and preparation than LOD: lower distance before turning it off on phones or memory-limited machines. There is no hidden reduction of the selected overworld range in this mode.

With LOD **on**, newly exposed tiles get an **immediate coarse safety surface** on the same scan, even before native spawn readiness or worker completion. Four seeded terrain corner samples interpolate a lightweight grid with shared boundary edges. This safety approximation remains visible while the worker produces the more accurate 4/8/16-block samples, then is atomically replaced. Its height/biome detail can visibly refine; immediate coverage is not a claim of immediately accurate distant terrain. Skirts extend to the surface-world base so a large safety/exact height difference does not expose a vertical crack.

Coverage is re-established after rapid movement, negative-coordinate travel, new world seeds and reloads with the preference enabled. A native chunk masks LOD only when it has actually published visible scene geometry (or intentionally published an empty chunk). Hidden/detached native meshes cannot leave a footprint suppressed. Mesh disposal invalidates the owning LOD mask. New coordinate/seed checks deliberately hold all LOD worker submissions back and still require zero missing polygons across every footprint of the 30-chunk square.

The setting applies to supported **overworld** scenery, including Flat worlds. It does not pretend to supply distant Nether/custom-dimension surface models.

## What changed

- All three distance controls (world setup, pause and Settings) and saved preference validation now support **2–30 chunks**. With LOD enabled, the chosen value is the overworld scenery range, not an instruction to allocate thousands of full simulation chunks. Adaptive distance remains independently optional; it is off by default. F3 shows actual/chosen view range, native detail target and LOD tile count.
- Clear-air distance fog begins at **75%** of the chosen range and reaches full fog at its edge: distance 20 means about **320 blocks**, and 30 about **480 blocks**. Terrain uses a square horizontal distance matching the square chunk footprint, so rotating the camera does not expose an unfogged diagonal edge. Ordinary biome/weather haze scales inversely with the chosen distance instead of retaining a fixed short visibility range. The camera far clip contains the footprint's corners.
- **Local mist is still independent.** A seeded mist pocket, rain, cave adaptation or immersion can reduce visibility; increasing distance does not turn those effects off. Underwater/lava fog keeps eye-depth integration, including when looking vertically, rather than using the surface horizon metric. Real deep-ocean darkness/torch rules remain intact.
- Native generation and mesh jobs within two chunks receive critical priority. Other native jobs use distance-ordered normal priority, ahead of distant LOD. Completed nearby terrain can commit even if an earlier job is delayed/retrying; one blocked head item no longer stops the whole commit queue. Completed meshes still publish before generation budgets, the one-chunk premesh ring and first-visibility watchdog remain, and edits retain their synchronous correctness barrier.
- Pause controls no longer run a transform entrance animation, avoiding a compositor hit-test delay while opening Pause during heavy terrain work.

## LOD implementation and bounds

With LOD enabled, the overworld uses a native detail target of **six chunks**, plus the existing one-chunk premesh and generation/lighting guard rings. All nearby collision, caves, trees, structures, blocks, liquids, lighting, edits and inventories still use ordinary native chunks. At short settings (2–6), the selected setting also limits the native target.

Outside this target, a **visual-only sampled surface** fills the distant horizon. Pending nearby areas may also have a temporary preview until native geometry is published. The LOD samples the same seeded `Terrain.sample` function; it is not a picture, a static backdrop, another saved world or a second block engine. It uses **4-, 8- and 16-block sampling steps** in 64×64-block tiles (4×4 chunk footprints), with skirts to bridge resolution boundaries. Distant water is an opaque textured surface approximation, not a full flowing/refraction simulation. Texture tiles, biome tints, sky brightness, advanced/fallback shader paths and distance/local fog reuse the existing live atlas and terrain material. There are no per-chunk texture downloads.

Native chunk publication masks only its own footprint in the owning LOD tile. A dirty native mesh keeps ownership while an edit remesh is pending; the LOD is not painted over player builds or cave openings. Visibility masks update a reused dynamic index buffer and draw range, rather than leaking a new GPU index allocation on every handoff. Old tile geometry remains visible until a resolution replacement is ready, then its buffers are disposed.

- With LOD on, native scan allocates **361 records** at radius 30 (a 19×19 ring), rather than the **4,489** records a naive radius+3 full-detail square would require. With movement hysteresis, retained native records are bounded by **441** around the current center.
- At radius 30 there are at most **289 LOD tiles**, depending on grid alignment. At most **two LOD jobs** are outstanding; no new worker pool is created. The existing shared worker pool handles sampling, with the normal cancellable/cooperative fallback when workers are unavailable.
- Native commits/uploads have priority. Accurate LOD refinement uploads are capped at **one tile per update**. Immediate coarse coverage is created during the finite view scan (at most 289 tiles); ordinary moves create only newly exposed tiles. A reused mesh builder reduces transient allocations. Sampling/detail still refines progressively in the shared worker pool. This trades bounded scan work for avoiding a bare sky hole while waiting for a worker.
- Scans trim native records and LOD tiles when moving or reducing range. Tile replacement, world reset and atlas changes cancel obsolete jobs and dispose old geometry. Epoch/tile/step checks reject late results. LOD state is not written to world saves, ticks, collision, block lookup or gameplay raycasts.

## Scope and compatibility

LOD represents the natural **surface**, not distant individual trees, structures, player edits or underground tunnels. Those details appear as native chunks load nearby; some silhouette/detail popping is expected. It does not make the whole 30-chunk square simultaneously interactive or run distant mobs/fluids. Previously stored builds remain authoritative on native load; an unloaded edited area can have an approximate natural surface at horizon distances.

Surface LOD is enabled only for the native overworld, including Flat worlds. The Nether and custom dimensions do not receive fake overworld terrain; they use the native pipeline with a bounded detail target of up to eight chunks. Custom dimension-specific distant representations are not introduced by this update. The 30-chunk horizon claim applies to the overworld.

Back up saves before changing launch files. The save format, native negative-Y extension, structures, beds, worker guards and trusted mod interfaces remain. Resource packs continue to use the shared atlas. No new runtime package or game build step is needed. Maintain `runtime/terrain-lod.js` with `node tools/sync-terrain-lod.cjs`; `--check` verifies the embedded standalone copy.

## Verification and measurements

`tests/view-distance-lod.test.cjs` uses real software Chromium/WebGL to check:

- all control limits, saved range 30, actual 20/30 fog distances, scaled atmospheric density and camera clip;
- GPU pixels at the same terrain position with short/long fog ranges;
- real worker/cooperative LOD sampler parity and malformed input/output rejection;
- a deliberately blocked first generation item while another nearby result commits;
- finite textured geometry and strictly decreasing triangle counts at all three resolutions;
- native/LOD ownership during publication, edits and unload, without LOD save fields;
- a fully covered 30-chunk horizon, bounded native allocation/jobs, a move within the prefetch ring and a second move beyond it that must load nine actual lit/native meshes;
- distance reduction, reset/job cleanup and compilation of the low-uniform LOD material path.

Before the immediate safety-surface refinement, one isolated run of the **flat-world CPU streaming fixture** (4 ms update budget, 4 ms driving interval, no continuous GPU loop) reached its actual 3×3 native spawn in **327 ms**, complete 30-chunk visual coverage in **3.06 s**, with 361 native records, 256 tiles and about 55,450 visible LOD triangles. A fresh move beyond the native prefetch area reached nine actual lit/meshed chunks in **349 ms**. These are fixture measurements, not hardware FPS or a guarantee for complex terrain.

A separate **infinite mountain-world visual review** (`range-mapping`, camera near −3250/158, same driving budget, running alongside regression work) reached the native spawn in **1.95 s** and full horizon coverage in **9.67 s**, with 361 native records, 256 tiles, about 55,770 visible LOD triangles, zero worker failures/restarts and zero browser/shader errors. Screenshots at ranges 2, 20 and 30 confirm visible range/fog changes and native-to-distant terrain composition. The complete distant horizon is deliberately not the loading-screen gate.

Existing streaming, worker, lighting, immersion, save/mod and mobile tests remain part of regression. Software Chromium is not physical mobile certification; native light floods, dense forests, GPU uploads, resolution and graphics settings still have real costs. No universal FPS improvement or instant loading claim is made.

### Previous 30-chunk release verification

Final full sequential regression: **234/234 passed**, zero failures, **396.86 seconds** across 24 top-level suites, including all 11 LOD/view-distance checks (ten subtests plus their parent). Seven source/embed sync helpers pass, as does `git diff --check`. The offline ZIP is CRC-checked and its HTML is verified byte-for-byte against the packaged standalone build.

Direct-file offline smoke at **range 30** reached full visual coverage with **225 visible native meshes**, 256 LOD tiles (247 visible), the advanced renderer, **zero external requests and zero browser/shader errors**. A separate short-range smoke also passed. No physical phone FPS certification is implied.

### Toggle and coverage checks

The follow-up adds real checkbox/persistence/preset tests, full-native off-mode checks, zero-hole safety coverage with workers deliberately unavailable at three positive/negative coordinate and world-seed combinations, hidden/detached native ownership checks, and completed worker-refinement/old-geometry replacement checks. The LOD suite now has **15 checks** (14 subtests plus its parent). Initial coarse coverage and completed accurate refinement are distinct stages; a coverage value of 100% can include safety surfaces still refining.

### Current toggle/coverage release verification

Final sequential software-Chromium regression: **238/238 passed**, zero failures, **399.24 seconds** across 24 top-level suites, including all **15** LOD/view-distance checks. Seven source/embed helpers and diff checks pass. An existing stopped-GPU-loop UI test now explicitly commits a compositor paint before its real pause-button click; normal actionability assertions remain enabled.

In this full run's isolated flat fixture, initial visual coverage was present with the actual native spawn at **547 ms** (LOD safety surfaces visible by **110 ms**); this is not a completed accurate-refinement measurement. All-native nearby spawn after fresh travel beyond the prefetch area still passes. An infinite mountain-world review showed initial covered/native spawn at **2.03 s**, then completed accurate refinement with no unfinished tiles, failed worker jobs, browser errors or visible sky holes. Software-rendered screenshots were reviewed at both stages.

The rebuilt direct-file offline release reaches range-30 coverage with the native 3×3 spawn plus 256 LOD tiles, no external requests and no browser/shader errors. Turning LOD off, reaching full native coverage at range 3, and enabling it in another new world all pass in the offline smoke. Archive CRC and embedded HTML byte checks pass. Large full-native off-mode ranges remain an explicit memory/performance tradeoff, not a physical-phone performance guarantee.
