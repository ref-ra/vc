# View radius, swimming, snow and coherent darkness

These are native engine corrections; no performance or gameplay mod is required. Existing texture/mod ZIP imports, built-in Packs, mobile layouts, Nether and independent example mods keep their existing interfaces.

## Chunk visibility

The previous pipeline generated neighbors but only meshed the visible radius. A newly entered column therefore still needed lighting, worker meshing and GPU publication after crossing a chunk boundary.

- Geometry now warms one chunk beyond the selected square view radius. Its solid, glass and water meshes remain hidden until a position/distance scan puts them inside the selected radius. A crossing reveals already-published meshes in that same update; changing camera direction does not require moving or touching blocks.
- Lighting extends to radius + 2; base generation to radius + 3; retention to radius + 4. This supplies the neighbor data required by each stage rather than building incorrect boundary faces.
- Visible mesh candidates outrank prefetch work, and new speculative meshes wait while first-visible meshes are pending. Core generation/lighting dependencies rank before the additional warm ring. Prefetch uses the existing pool, cancellation, revision/neighbor tokens and native mesher, not a second engine.
- Completed geometry still publishes before generation/lighting budgets. At least one eligible lighting job can advance even if another stage used the frame budget.
- The stale first-visibility watchdog covers **all visible chunks**, not only the nearest 3×3. An eligible, unmeshed chunk waiting 100 ms nearby / 350 ms farther away can use the native edit mesher. At most one such repair runs per update. It never accepts a stale worker snapshot or synchronously rebuilds the entire radius.

A warm ring is not an instantaneous cold-world generator. Teleporting beyond it, increasing distance, first starting a world, or outpacing preparation still needs generation/lighting/meshing. Extra border records and meshes cost memory; initial lighting floods and emergency mesh repair are still synchronous and can exceed the nominal budget on difficult chunks. GPU upload time and physical-phone FPS are not guaranteed.

## Swimming and snow

Sprint forward in water using the existing controls. Swimming now sets the **actual swept collision AABB** to 0.6 blocks high (standing remains 1.8), with a matching low camera target and lowered horizontal avatar pose. The eye/fluid test uses the compact pose rather than requiring the former standing head to be underwater. The player can traverse a one-block-high, one-block-wide tunnel. A standing-clearance collision query prevents expansion into a roof after sprint stops, including when leaving water into a low dry passage. Once clear, normal height returns. A validated optional `player.lowPose` boolean survives save/load; old saves still default to standing.

Snow layers participate in the existing scheduled gravity path. Removing their support schedules a fall, just as placing an unsupported layer does. Falls retain layer metadata and do not delete another snow layer below. Initially lit surface snow is checked as well, so old/generated unsupported top layers do not depend on a new placement event. Supported snow remains in place. This is the existing one-cell-per-two-ticks block fall, not a new animated falling-entity simulation.

## Shadows and lighting

- Greedy faces merge only along axes whose sky/block/AO corners are constant in that direction; a repeating nonuniform gradient cannot be stretched over a long quad. Flat lighting still merges, and a gradient across the other axis can remain merged safely.
- Terrain shadow receivers use normal-dependent slope/texel-scale depth bias, including low sun angles. The light-space world origin is snapped to shadow texels to limit movement shimmer. Bias matches the current 80-block orthographic span and 219.5-block depth range. Shadows remain the bounded existing voxel-only map, not ray tracing or cascaded shadows.
- Native Lambert player/body/armor/hands/sleeves/mobs/arrows no longer receive global unoccluded ambient/probe/hemisphere/directional sky plus voxel light. Explicit voxel sky irradiance uses the terrain brightness curve, actual night/weather intensity, a restrained directional component and local block light. Unknown/unlit chunk data is treated as dark rather than open sky. Real point/spot lights retain native falloff; held torches still work.
- Overworld terrain ambient floor is 0.002; night skylight is 0.025 before the existing brightness curve. The Nether retains a distinct floor. Emissive blocks and explicitly luminous mod effects are not disabled.
- Clouds' white highlights, volumetric scattering and silver edges now scale with daylight. Storm atmosphere colors also darken at night; otherwise gray storm horizons would light clouds even after fixing their highlights.

## Reproducible checks

Run with the repository's existing Playwright/Three r128/JSZip dependencies:

```sh
node --test --test-concurrency=1 tests/*.test.cjs
node tools/profile-streaming.cjs --radius 6 --walk
# Optional: --render, --no-workers, or --html /path/to/older/index.html
```

The new browser regressions verify:

- a genuinely premeshed hidden leading edge becomes visible in the crossing update, retaining the same GPU mesh objects;
- stale-worker rejection, zero-budget publication, automatic movement refill and bounded native repair at the far view edge;
- physical tunnel traversal, collision-free low stance after releasing sprint, standing restoration, stance save migration/validation;
- supported snow remaining and unsupported/placed snow falling with metadata;
- actual native body, first-person arms, cow and arrow WebGL pixels in darkness/daylight, plus independent block/point-light checks;
- all three cloud qualities in clear/storm daylight and midnight, checking rendered pixels rather than uniform values alone;
- a flat unoccluded receiver at five sun angles showing no shadow-on/off stripe difference, a texel-snapped origin, and a raised pillar still casting a real shadow;
- existing mobile controls, gameplay, worker/fallback and independent mod regressions.

Software Chromium is not physical Android/iOS certification. Timing is specific to the driver interval, seed, idle warm-up and software renderer. `--walk` measures a single boundary crossing after two seconds of idle preparation, separately from cold-start time; it is not an average FPS benchmark.

### Verification results

Full sequential suite: **178/178 passed**, no failures, 342.84 seconds in software Chromium. Embedded kernel/extension/game-feature/mod-template parity checks also pass.

One sequential matched-seed comparison against `06ea0d1`, with two seconds of idle preparation before a one-chunk crossing:

| Mode | Before | After |
| --- | ---: | ---: |
| Isolated CPU preparation, radius 6: cold full visible area | 4.27 s | 3.91 s |
| Same run: leading edge premeshed before crossing | 0 / 13 | 13 / 13 |
| Same run: leading edge visible in crossing update | 0 / 13 | 13 / 13 |
| Same run: entire entering edge visible | 321 ms | 1 ms |
| Rendered software WebGL, radius 3: cold full visible area | 8.51 s | 7.73 s |
| Same rendered run: leading edge premeshed before crossing | 0 / 7 | 2 / 7 |
| Same rendered run: leading edge visible in crossing update | 0 / 7 | 3 / 7 |
| Same rendered run: entire entering edge visible | 1,352 ms | 909 ms |

The rendered case demonstrates the limit honestly: two seconds is not always enough to prepare the entire hidden ring while software-rendering the world. Missing chunks still progress automatically. A no-Worker radius-3 run warmed and revealed all 7 entering chunks in the crossing update (0.6 ms measured), with a 3.68 s cold visible-area preparation. Cold-start results vary between runs; these single-run numbers do **not** establish a universal startup speedup or hardware FPS improvement.

Pixel checks measured native body/arm/cow/arrow darkest samples at 0–1 / 255 without light; the same geometry was visibly lit with sky. Clear midnight clouds averaged about 12.4–12.6 / 255, storm midnight clouds 3.6–3.9, versus 90.6–205.4 for corresponding daylight renders. The shadow receiver test had zero difference between shadow-on/off flat ground at all five sampled sun angles, while the raised pillar retained a measurable cast shadow.
