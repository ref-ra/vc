# Exploration streaming and a 30-chunk horizon

This native update targets slow/missing exploration scenery and a view-distance control that seemed not to change visibility. No mod import or new browser dependency is required.

## What changed

- All three distance controls (world setup, pause and Settings) and saved preference validation now support **2–30 chunks**. The chosen value is the overworld scenery range, not an instruction to allocate thousands of full simulation chunks. Adaptive distance remains independently optional; it is off by default. F3 shows actual/chosen view range, native detail target and LOD tile count.
- Clear-air distance fog begins at **75%** of the chosen range and reaches full fog at its edge: distance 20 means about **320 blocks**, and 30 about **480 blocks**. Terrain uses a square horizontal distance matching the square chunk footprint, so rotating the camera does not expose an unfogged diagonal edge. Ordinary biome/weather haze scales inversely with the chosen distance instead of retaining a fixed short visibility range. The camera far clip contains the footprint's corners.
- **Local mist is still independent.** A seeded mist pocket, rain, cave adaptation or immersion can reduce visibility; increasing distance does not turn those effects off. Underwater/lava fog keeps eye-depth integration, including when looking vertically, rather than using the surface horizon metric. Real deep-ocean darkness/torch rules remain intact.
- Native generation and mesh jobs within two chunks receive critical priority. Other native jobs use distance-ordered normal priority, ahead of distant LOD. Completed nearby terrain can commit even if an earlier job is delayed/retrying; one blocked head item no longer stops the whole commit queue. Completed meshes still publish before generation budgets, the one-chunk premesh ring and first-visibility watchdog remain, and edits retain their synchronous correctness barrier.
- Pause controls no longer run a transform entrance animation, avoiding a compositor hit-test delay while opening Pause during heavy terrain work.

## LOD implementation and bounds

The overworld uses a native detail target of **six chunks**, plus the existing one-chunk premesh and generation/lighting guard rings. All nearby collision, caves, trees, structures, blocks, liquids, lighting, edits and inventories still use ordinary native chunks. At short settings (2–6), the selected setting also limits the native target.

Outside this target, a **visual-only sampled surface** fills the distant horizon. Pending nearby areas may also have a temporary preview until native geometry is published. The LOD samples the same seeded `Terrain.sample` function; it is not a picture, a static backdrop, another saved world or a second block engine. It uses **4-, 8- and 16-block sampling steps** in 64×64-block tiles (4×4 chunk footprints), with skirts to bridge resolution boundaries. Distant water is an opaque textured surface approximation, not a full flowing/refraction simulation. Texture tiles, biome tints, sky brightness, advanced/fallback shader paths and distance/local fog reuse the existing live atlas and terrain material. There are no per-chunk texture downloads.

Native chunk publication masks only its own footprint in the owning LOD tile. A dirty native mesh keeps ownership while an edit remesh is pending; the LOD is not painted over player builds or cave openings. Visibility masks update a reused dynamic index buffer and draw range, rather than leaking a new GPU index allocation on every handoff. Old tile geometry remains visible until a resolution replacement is ready, then its buffers are disposed.

- Native scan allocates **361 records** at radius 30 (a 19×19 ring), rather than the **4,489** records a naive radius+3 full-detail square would require. With movement hysteresis, retained native records are bounded by **441** around the current center.
- At radius 30 there are at most **289 LOD tiles**, depending on grid alignment. At most **two LOD jobs** are outstanding; no new worker pool is created. The existing shared worker pool handles sampling, with the normal cancellable/cooperative fallback when workers are unavailable.
- Native commits/uploads have priority. LOD uploads are capped at **one tile per active frame**, so the complete horizon streams progressively rather than freezing the game to build it all at once.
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

One isolated run of the **flat-world CPU streaming fixture** (4 ms update budget, 4 ms driving interval, no continuous GPU loop) reached its actual 3×3 native spawn in **327 ms**, complete 30-chunk visual coverage in **3.06 s**, with 361 native records, 256 tiles and about 55,450 visible LOD triangles. A fresh move beyond the native prefetch area reached nine actual lit/meshed chunks in **349 ms**. These are fixture measurements, not hardware FPS or a guarantee for complex terrain.

A separate **infinite mountain-world visual review** (`range-mapping`, camera near −3250/158, same driving budget, running alongside regression work) reached the native spawn in **1.95 s** and full horizon coverage in **9.67 s**, with 361 native records, 256 tiles, about 55,770 visible LOD triangles, zero worker failures/restarts and zero browser/shader errors. Screenshots at ranges 2, 20 and 30 confirm visible range/fog changes and native-to-distant terrain composition. The complete distant horizon is deliberately not the loading-screen gate.

Existing streaming, worker, lighting, immersion, save/mod and mobile tests remain part of regression. Software Chromium is not physical mobile certification; native light floods, dense forests, GPU uploads, resolution and graphics settings still have real costs. No universal FPS improvement or instant loading claim is made.

### Release verification

Final full sequential regression: **234/234 passed**, zero failures, **396.86 seconds** across 24 top-level suites, including all 11 LOD/view-distance checks (ten subtests plus their parent). Seven source/embed sync helpers pass, as does `git diff --check`. The offline ZIP is CRC-checked and its HTML is verified byte-for-byte against the packaged standalone build.

Direct-file offline smoke at **range 30** reached full visual coverage with **225 visible native meshes**, 256 LOD tiles (247 visible), the advanced renderer, **zero external requests and zero browser/shader errors**. A separate short-range smoke also passed. No physical phone FPS certification is implied.
