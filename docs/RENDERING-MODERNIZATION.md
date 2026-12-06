# Rendering modernization: reduce work before replacing the backend

## What changed now

The native game still uses **Three.js r128 / WebGL**, with WebGL1 fallback. This increment does **not** claim to be a WebGPU backend, a Three.js version upgrade or a Babylon port. It improves the actual rendering pipeline without replacing the world, worker scheduler, mesh format, shaders, input or runtime objects.

### Demand-driven scene capture

Previously `Graphics.render` asked for a half-resolution scene-color/depth capture every rendered frame whenever refraction was enabled—normally High/Ultra—even when the current view contained no water or glass. That meant submitting another scene traversal/render and allocating a color/depth target that no fragment would sample.

Now `RenderPipeline.needsRefraction()` checks the current scene/camera **after beforeRender hooks and native edit publication**. It respects visible ancestors, camera layers, material visibility, empty draw ranges and current world-space bounding spheres. Native water/glass in chunks, dropped/held glass items and external/mod meshes using the same materials all participate; it is not a chunks-only shortcut or last-frame visibility cache. Returning to a surface requests capture immediately, not one frame later.

The planner deliberately errs toward rendering:

- Bounds intersecting the view, uncullable objects, instanced meshes and skinned meshes are conservative consumers.
- This is **not occlusion culling**. Glass hidden behind a wall can still request capture. A large chunk's bounding sphere can also be a false positive. No depth readback/query stalls are introduced to avoid those extra captures.
- Unknown custom shaders can explicitly keep capture using a visible scene node with `userData.requiresSceneCapture = true`.
- Direct `Environment.capture()` calls retain their eager behavior. The optional boolean controls the automatic engine call, not an additional permission.

When skipped, native scene-color/depth readiness is reset to zero and texture bindings point to the atlas fallback. Old capture contents cannot leak into the next view. The capture target allocates lazily on first demand, is reused across visibility changes and resizes on renewed demand. Disabling refraction or the advanced shader path releases it through the existing settings lifecycle. At most the existing single capture target is retained; no target pool, scene-sized cache or timer loop is added. Direct capture now restores the caller's render target and camera layer mask even on failure.

### Honest diagnostics

F3 now includes actual WebGL version, Three revision, drawing-buffer dimensions, native scene/refraction/shadow/bloom/composite submission counts, and recent median/p95 **CPU wall time for Graphics.render calls**. `engine:RenderPipeline.snapshot()` exposes the same bounded diagnostic data. The timing window is 120 completed render calls, including menu calls if rendered; collection uses one reusable typed array. Percentiles are calculated on request, not sorted each frame.

These timings include engine render-call work, edit flushing and managed hooks. They do **not** measure GPU completion, display latency, pure driver time or overall gameplay FPS. Renderer draw counters follow the existing reset point after beforeRender; those hooks' own earlier draws are not included, while afterRender draws can be. Native pass counts describe engine submissions, not arbitrary extra passes inside mod hooks. `navigator.gpu` exposure is reported separately and never misrepresented as an active WebGPU renderer.

No quality setting is silently reduced. Shaders, shadows, bloom, water quality, render distance, resolution, terrain, mobs, saves and mod permission/lifecycle semantics remain unchanged.

## Measured A/B result

Reproducible command (same optional browser-test dependencies as the repository):

```sh
LD_LIBRARY_PATH=/tmp/al2023/lib node --test tests/render-pipeline.test.cjs
```

The first fixture uses real native terrain/lighting meshes, 640 × 360 WebGL2, High settings with shadow/clouds disabled to isolate capture, unchanged bloom and a fixed camera. The baseline forces the previous eager-capture policy; the optimized run uses demand planning. Final framebuffer bytes are read immediately in the same render task.

| Measure | Eager baseline | Demand-driven |
| --- | ---: | ---: |
| Refraction scene submissions | 1 | 0 |
| Main scene submissions | 1 | 1 |
| Bloom submissions | 2 | 2 |
| Composite submissions | 1 | 1 |
| Renderer draw calls | 43 | 23 |
| Changed output bytes | — | **0** |

That is **20 fewer draw calls in this fixture**, not a promise of a corresponding FPS percentage. With visible water/glass the capture is retained and the A/B pixels are also identical. CPU planning has a cost; tiny CPU-bound scenes or permanently watery views may not get faster. Software Chromium is not representative mobile GPU timing. No comparison against a Babylon/WebGPU implementation was performed.

The regression writes its machine-readable result to `.cache/render-pipeline-comparison.json`. It also checks current-camera/ancestor transforms, hidden/material/layer cases, explicit consumers, direct capture, mod hook ordering, target reuse, depth fallback, exception recovery, quality disable, portrait-sized rendering, diagnostic bounds and real WebGL1 rendering.

## Why not just switch libraries?

Three.js is already open-source. Replacing it with another open-source library does not remove geometry, fill-rate, bandwidth, shader compilation, garbage collection or chunk-generation costs.

Registry metadata inspected during this work reported `three` 0.187.0 / MIT, `@babylonjs/core` 9.38.1 / Apache-2.0 and `pixi.js` 8.23.0 / MIT. These are observations, not pins added to this project or promises about future package versions. No new dependency was installed for the game.

| Candidate | Fit | Migration issues in this repository |
| --- | --- | --- |
| Modern Three.js WebGL | Closest object-model path | Pin/upgrade intentionally; audit removed APIs, color-space behavior, shader chunks, WebGL support, GLTF/typed geometry contracts, offline packaging and all example mods. Updating a CDN string is not enough. |
| Three.js WebGPU | A plausible future optional modern backend | Existing raw GLSL, custom material uniforms, scene-color/depth sampling, Lambert shader injection, mirror/portal targets and grade uploads need compatible material/pass adapters. Probe a real adapter/device, including failure/device loss; retain a genuinely working fallback. |
| Babylon.js | A capable alternative 3D engine | Existing public `THREE.Object3D`, Mesh/Material/Camera/render-target objects and mod render hooks would need substantial adapters or a breaking API. Benchmark a representative prototype before a rewrite. |
| PixiJS | A 2D renderer, useful for some UI applications | Not a direct replacement for this 3D voxel/depth/shadow/material pipeline. Adding a second UI renderer would add complexity without evidence of a UI rendering bottleneck. |

There is no honest "no performance issues" option. A new backend can improve some bottlenecks and leave others unchanged or regress specific devices.

## Recommended next backend increment—not yet implemented

1. **Record representative scenes:** decorated forest, view-distance boundary, water/glass-heavy coast, storms, night/held lights, dense builds, mirrors/portals and moving runtime entities. Separate chunk-generation stalls from steady-state rendering. Record framebuffer size/settings, CPU frame percentiles, draw/triangle/target counts and hardware GPU timing where available.
2. **Make a compatibility inventory:** native material features, GLSL uploads, resource-pack atlas updates, render hooks, entity models/skins, dimensions, worker mesh publication and all distributed example ZIPs. State which contracts a backend must preserve; do not advertise unsupported GLSL controls as working.
3. **Prototype an optional current-Three backend in isolation:** identical mesh buffers and camera/settings; compare color/lighting/depth/transparency and CPU/GPU costs. Avoid requiring a new build pipeline merely for the existing one-file/WebGL edition.
4. **Gate WebGPU on evidence:** actual adapter/device request and material/pass parity, robust startup failure and device-loss recovery, no texture/target leaks. A capability label is not implementation. Keep WebGL selectable until the new backend can cover the supported runtime contract, including user shaders, or explicitly provide a separate experimental edition with honest limitations.
5. **Ship only after parity and performance review:** desktop plus physical iOS/Android, integrated GPUs, 20-minute traversal/build/save sessions, pause/background/restore, portrait/landscape and old save/mod compatibility. A faster empty scene is insufficient.

This task ships the demand-driven optimization and diagnostics, **not** steps 3–5. Hardware performance, a version migration and WebGPU remain follow-up work.

## Maintained source and extension use

`runtime/render-pipeline.js` is embedded in the standalone HTML by:

```sh
node tools/sync-render-pipeline.cjs
node tools/sync-render-pipeline.cjs --check
```

For trusted custom scene-color/depth consumers, put the following on a visible, lifecycle-owned scene node while needed:

```js
mesh.userData.requiresSceneCapture = true;
// Delete the flag or hide/remove the owned node when no longer needed.
```

This opts into the existing capture only when refraction and the advanced shader path are enabled; it does not override the player's quality settings. Native meshes using native glass/water materials are detected automatically. Custom dimensions/providers remain free to own their rendering and may use the same opt-in; no overworld assumptions or save format changes are introduced.

## Validation and offline distribution

- Final full sequential browser/kernel regression: **299/299 passed** across 31 top-level tests (~335 seconds). An earlier run hit a Chromium startup SIGSEGV before the worlds suite; that suite passed separately, then the entire unchanged suite passed on the final run.
- Focused rendering/environment/runtime run: **39/39 passed**. Rendered dry-terrain and visible-glass views were inspected, including the F3 overlay.
- Rebuilt standalone offline edition: launched from `file:`, with HTTP/HTTPS requests blocked. Bow hold/release, zoom restoration, all four shader styles and saving passed; zero script/shader errors and zero attempted network requests were recorded.
- These are software-browser checks, not physical mobile-device certification, GPU timing or a long-duration traversal soak.

Create the optional distribution with `node tools/package-rendering.cjs`. It produces `releases/voxelcraft-rendering.zip`, including the self-contained game, license notices, these rendering notes and the prior bow/style and design-only engineering guides. Extract/open the HTML directly; this is **not a mod ZIP**. Export/back up worlds from the previous launch URL first, then import as needed because browser storage follows the launch origin/URL. Generated release files remain outside Git under the existing ignore policy.
