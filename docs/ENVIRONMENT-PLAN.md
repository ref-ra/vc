# Environmental upgrade: architecture and implementation sequence

This extends the audited single-file application; no second renderer, build pipeline or upload format. Audit anchors: block/item registries, Atlas tool generators and icons, MeshBuilder/greedy Mesher, synchronous Lighting, World mutations, ChunkManager budget/readiness gates, Interaction selection/mining, Entities, Avatar attachment matrices, Settings presets/persistence, Graphics shadow/post/upload passes, Sky and Weather.

## Correctness first
- Dirty edited chunks can wait indefinitely behind generation or eight lit neighbours. Add a coalesced urgent edit barrier before presentation, retaining normal streaming budgets. World data is already the collision/raycast authority.
- Invalidate selection/cracks on mutations, including creative mining. Atomically publish all terrain buffers with chunk revision, world epoch and chunk identity validation; reject/dispose stale results. There are no mesh workers today.
- Glass cubes currently use the opaque cutout buffer. Separate transparent glass, disable transparent depth writes, retain opaque depth, sort transparent chunks by geometry centre. Document remaining intra-chunk transparency limits.
- All flat items use a cropped sub-tile quad. Replace with full UV front/back plus bounded alpha-silhouette extrusion; use the same path for every item and hand/drop context; centralize grips. Fix cube item UVs and torch geometry too.

## Existing shader/settings extensions
- Surface attributes carry wind class/anchor, wetness response and independent visual emission. Preserve greedy merge material identity and use exactly the same wind function in sun depth.
- Smooth weather-driven wind, rain accumulation/drying, exposed-sky wetness and reflective patches; bounded rain splashes. No collision changes or persistent fluid puddle simulation.
- Shared evolving cloud field with optional layers and projected shadows; height/weather/biome/cave fog and optional four-sample density approximation.
- One bounded held light attached using actual item world matrices, terrain shader lighting plus existing Lambert actor point light. Extensible block/item emission metadata; no screen overlay. No dynamic held-light shadows.
- Transparent water/glass Fresnel sky reflection; optional half-resolution opaque color/depth capture for refraction/absorption, conservative depth fallback. Quarter-resolution two-pass bloom integrates before existing grade function. No SSR, planar scene reflection, OIT or multiple transparent-layer refraction.
- Independent persisted controls in the existing Settings machinery. Low/Potato avoid capture/bloom/shadow targets. Expensive modes are opt-in. Preserve shader upload validation and last-working rollback.

## Validation gates
Run original engine/mobile regressions, WebGL1 compilation, all presets and custom uploads. Add focused tests for rapid/adjacent/transparent/corner edits, stale result disposal, all item registry geometries/UVs, attachment lighting, wind/wetness/cloud/fog toggles, capture/depth fallback and GPU target cleanup. Record software-WebGL limitations rather than claiming physical-device FPS/thermal validation.

## Delivered increment

Correctness, shared item geometry, environmental shaders, settings/preset migration and focused browser regressions are implemented. Final combined run: 25 tests passed, zero failed. Five High/Low target allocation cycles returned to their starting renderer-resource counts. Software-WebGL screenshots were inspected. See ENVIRONMENT-NOTES.md for precise approximations, incomplete advanced-renderer features, extension contracts and hardware validation still required.
