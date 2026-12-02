# Environmental renderer and correctness upgrade

> Worker follow-up: [WORKER-API.md](WORKER-API.md) and [FOUNDATIONS.md](FOUNDATIONS.md) supersede the earlier statements that all generation/meshing/save preparation remains synchronous. Urgent edits, decoration and lighting still have main-thread work.
This is a second increment on the existing engine. It retains the single HTML distribution, Three.js r128, resource-pack atlas, local saves, game simulation, adaptive resolution/distance, Potato–Ultra/Custom settings and validated custom grading upload. No runtime dependencies were added. [Architecture and sequence](ENVIRONMENT-PLAN.md).

## Implemented rendering

| System | Implementation | Important limits |
| --- | --- | --- |
| Wind | GPU plant/crop bending anchored at y=0; subtler leaf movement; spatial phases, different plant/leaf speeds, smoothed strength/direction and weather response. Shared deformation in terrain and sun-depth shaders. | Visual only: selection, collision and world data do not move. Small leaf displacement is not a branch skeleton. |
| Rain wetness | Approximately 12 s full-rain accumulation / 45 s dry-down; separate stone/wood/soil responses; exposed upward cube surfaces use a height-map roof-exposure bit in the greedy merge key plus sky/AO filtering; darkening, sky sheen, sun highlights, reflective noise patches and expanding rain rings. Bounded 2/4 mobile/desktop ground splashes per frame. | Puddles are reflective surface patches, not pooled/saved fluid geometry. Wetness is transient world-global weather state; small non-cube surfaces use sky exposure approximation. Snow does not wet surfaces. |
| Glass | Dedicated transparent mesh/material; tinted transmission, opacity, roughness-dependent Fresnel sky reflection and optional screen-space refraction. No alpha-cutout holes. Opaque depth is retained; transparent depth writes disabled. | Chunk batches sorted by actual geometry centre. No per-face sorting/OIT; overlapping glass/water within one chunk can still blend imperfectly. Tint is a global appearance control, not new stained-glass block families. |
| Clouds | Fast single-band preview; High/Ultra integrate 3D density through two/three altitude-separated cloud bands with independent patterns, drift and sunward shading. [Follow-up](STREAMING-AND-WEATHER.md). | Bounded sky ray marching (12/24 view samples), not a fluid simulation. Cloud shadows remain analytical projected modulation, not volume shadow maps or actor shadows. Ultra has additional GPU cost. |
| Fog | Existing draw-distance fog retained; optional distance/height, biome, rain and smoothed cave-density contribution. Four-sample world-space noise mode adds density variation; camera-water fog retains short underwater visibility. | Volume mode approximates integrated density; no volumetric lighting, god rays, scattering history or dedicated fog volume texture. Actor fog remains Three.js distance fog with the shared fog color. |
| Held light | Actual first-/third-person item-local tip transformed by its attachment matrix; smoothed intensity/color/radius; terrain fragment lighting and one real Lambert actor point light. Torch, light-emitting block items, lava bucket, glowstone dust and item metadata supported. | Unshadowed local light: it can leak through walls. Not baked into gameplay light/spawning or persisted light propagation. One held slot. No new lantern item is invented; modded lanterns can supply metadata. |
| Emission | Per-material independent visual emission/color; optional one nearest luminous dropped/mod entity illumination slot, separate from the held slot. Registered Lambert entities retain independent visual emissive materials. | Nearest-source budget, not unlimited additive dynamic lights. Switching nearest local sources can change position abruptly. Existing placed-block propagation remains scalar, while visual and dynamic lights can be colored. |
| Water | Basic transparency retained; optional animated normal waves, Fresnel sky reflection/sun highlights, rain rings; high detail adds opaque-scene refraction, depth-based color absorption and underwater full-screen distortion. Camera position, not player head, controls underwater fog. | Waves affect shading, not surface vertices or collision. Depth absorption is a screen-space approximation; no caustics, foam simulation, SSR or reflected nearby objects. |
| Bloom | Thresholded two-pass separable blur at quarter width/height, combined before the existing grade function. | LDR bright-pass bloom, not an HDR selective-emission buffer; other bright surfaces can bloom. |

## Correctness: destroyed blocks

The world arrays already were the authority for physics/raycasting; the problem was presentation scheduling and invalidation, not a separate collision cache. Generation could spend the entire chunk budget before dirty meshes, and remeshing required all eight neighbours to be lit even for an already-visible edited chunk.

- `World.setBlock` and `setMeta` invalidate the edited chunk, relevant edge/corner neighbours and target/crack selection. Incremental edit-light propagation also invalidates all affected visible chunks.
- `ChunkManager.urgent` coalesces edits. `flushEdits()` runs before ordinary generation and immediately before rendering, independently of streaming readiness gates. It rebuilds each changed previously-meshed chunk once from current authoritative data.
- `Mesher.buildChunk` produces opaque, water and glass geometries before replacing any old mesh. `Mesher.publish` validates chunk revision, world epoch and chunk identity; rejected geometries are disposed without replacing the visible mesh. Successful publication sets `meshRevision` and clears dirty state.
- Empty final buffers remove the old mesh too. All three buffers are disposed on remesh/unload/reset and hidden outside view distance. World reset clears urgent references.
- Creative mining clears stale crack state while retaining a 150 ms mining cadence. The old cropped item geometry does not mask terrain edits.

The subsequent [worker foundation](WORKER-API.md) now prepares streaming meshes asynchronously and tests real worker snapshot invalidation in addition to these simulated stale results. Urgent edits retain the immediate synchronous publication barrier. Immediate edit correctness takes priority over the generation budget: a large edit/explosion burst can cause a synchronous frame spike. No universal “zero ghosts under all future modifications” guarantee is possible; the concrete starvation paths and buffer synchronization above are covered by regressions.

## Every item uses one model path

`ItemModels.geometry` is used by drops and both held views. All 155 built-in item registry entries are checked, including five tiers of pickaxe/axe/shovel/hoe/sword, bow, arrows, shears, igniter, buckets, food/materials, plants, doors, cubes, thin snow and torches.

- Flat items now have full-tile front/back UVs, separate winding/normals and thin silhouette side walls instead of a quad sampling only 40% of a tile. Cube geometry is scaled **after** full-size UV generation; layer/box dimensions are preserved. Torches use their actual model.
- Side silhouettes are sampled on a bounded 16×16 alpha mask, even with higher-resolution resource packs. The front/back still use the pack's full texture. This intentionally trades perfect high-resolution edges for bounded mobile geometry.
- Central attachment rules distinguish diagonal handled tools, bows, small shears/igniters, cubes, torches and generic items. Inventory still uses the same full atlas art; the shared procedural pickaxe sprite was corrected.
- Held baked-light attributes update in place when crossing a lighting boundary. Atlas rebuilds invalidate silhouette masks, dropped geometry and held geometry. Glass items retain the shared transparent material without accidentally disposing it on entity removal.

This fixes the shared geometry/UV/attachment faults across categories; it does not add hand-authored animated assets for every item or a bow draw animation system.

## Settings, presets and mobile costs

All controls use the existing `data-setting` handlers, validation, `voxelcraft_settings_v1` storage and Custom-preset transition. Old named presets migrate missing new environmental fields without overwriting explicit saved values. Existing saves and resource packs are unchanged.

- Vegetation: Off / plants / plants+leaves; wind strength and direction.
- Wet surfaces/splashes, shared environment reflections, glass reflections, opacity/roughness/tint.
- Cloud enable, 0–3 layers, cloud shadows; distance / atmospheric / four-sample fog.
- Held lighting, intensity and radius; visual emission and strength; nearest dropped/mod entity light.
- Water master, basic / normal waves / depth+underwater detail; separate opaque-scene refraction switch.
- Independent bloom, grading, 0/512/1024 sun shadows. Enhanced terrain coloration is no longer a hidden master switch for these independent effects.

| Preset | New environmental defaults | Added offscreen targets |
| --- | --- | --- |
| Potato | No wind/weather shading/dynamic light; visual emission retained | None |
| Low (mobile) | Plants, one held light, visual emission | None |
| Medium (desktop) | Wetness, sky reflections, one cloud layer, atmospheric fog, normal-wave water, nearest emissive light | None |
| High | Leaves, two cloud layers/shadows, refraction/depth water, bloom .18; existing 512 shadow + grading | Half-size color/depth capture, two quarter-size blur buffers; reuse full-size grading target |
| Ultra | Three layers, four-sample fog, bloom .30; existing 1024 shadow + grading | Same target count as High |

At width W / height H, capture uses W/2 × H/2 and each bloom buffer uses W/4 × H/4. Dynamic lights require no shadow targets. Changing targets' dimensions follows adaptive resolution. Lower presets dispose capture, bloom, shadow and full-size post targets. Underwater distortion alone can request the existing full-size post target even with grading/bloom disabled; disabling water releases it when unused. The custom mode can be expensive; High/Ultra are not phone performance promises.

Surface metadata uses normalized byte attributes: **7 additional bytes/vertex**, not 28 float bytes; eight vertex attributes/eight varying vectors fit WebGL1's minimum attribute/varying counts. No vertex texture fetches or derivatives are required. GPUs reporting fewer than 64 fragment-uniform vectors use a conservative atlas/emission/fog fragment fallback; unsupported advanced controls are disabled, capture/held/local lights/sun-shadow targets are suppressed. Plants/emission and the existing sky/grade rendering remain available. Without depth textures, refraction still uses opaque color and a fixed water thickness.

## Extension APIs

```js
// Existing Blocks.define accepts these optional fields before atlas/mesher init:
// wind: 0 none / 1 anchored plant / 2 leaf
// wetness: 0..1 response, glass: boolean
// emission: 0..2 visual brightness, emissionColor: '#rrggbb'
// light: 0..15 remains separate propagated gameplay illumination.

Items.define('mod_lantern', {
  tex: 'torch',                 // use an already-registered atlas texture here
  emission: 0.8,
  emissionColor: '#80c8ff',
  light: { color: '#80c8ff', intensity: 0.9, radius: 6 }
});
// Item light metadata works in both hands and the nearest luminous-drop slot.
// Items.define is a trusted engine extension, not a sandbox or mod-file loader.

const material = new THREE.MeshLambertMaterial({
  color: '#303030', emissive: '#80c8ff', emissiveIntensity: 0.7
});
const entityMesh = new THREE.Mesh(new THREE.BoxGeometry(.3, .3, .3), material);
Game.scene.add(entityMesh);
const unregister = Environment.registerEmitter(entityMesh, {
  color: '#80c8ff', intensity: 0.6, radius: 5
});
// At most 64 registered roots; just the nearest eligible source illuminates.
// Visual emissiveness follows the separate visual-emission controls.
// Unregister on custom entity teardown; Resources.disposeTree also unregisters.
unregister();
```

The grade upload contract is still `vec4 shade(vec2 uv, vec4 color)` with `uTime` and `uScene`, 64 KB limit, compile/link validation, session-only lifetime and last-working rollback. Engine composition applies optional bloom/distortion around that function; it does not replace it. `uScene` remains the original ungraded scene texture.

For engine geometry extensions, `MeshBuilder.setBlock(def, anchorY)` supplies surface metadata, `environment` enables terrain-only wind/wetness, and `toGeometry` emits normalized surface/emission attributes. Surface components encode wind/2, vertical anchor, wetness×exposure, emission/2; emission color is normalized RGB. World edits must go through normal `setBlock`/`setMeta`; `SET_SILENT` is intentionally generation-only and bypasses notifications/invalidation.

## Verification and remaining work

Run from the repository using the optional test dependencies in README:

```sh
LD_LIBRARY_PATH=/tmp/al2023/lib node --test --test-concurrency=1 tests/*.test.cjs
```

The combined suite passes **25 tests, zero failures**, including parent tests. New focused coverage: rapid 20-cycle edits, adjacent/corner opaque+glass+water destruction, disposed buffers, collision/raycast/selection synchronization under blocked generation/readiness, stale revisions/epochs/chunk identity, all built-in item geometries/UVs/transforms, packed anchored wind, roof exposure, held attachment matrices and fades, independent emission, wet/dry behavior, cloud/fog/glass settings, mod entity illumination, depth-disabled refraction fallback, grading replacement/rollback, underwater fog/distortion, persisted UI, atlas invalidation and forced low-uniform WebGL1 fallback. Previous engine/mobile tests retain all-preset WebGL1/shadow/upload/gameplay/save/touch coverage.

Five High→Low cycles returned to the same test-scene GPU counts: **3 textures / 7 geometries**, with no GL errors. This is a bounded-resource regression check, not a device-memory or FPS benchmark. The mobile suite now closes its completed mobile context before opening the independent desktop context, avoiding two competing software-GPU renderers. A deterministic glass/water/vegetation scene screenshot was inspected; set `SCREENSHOT_DIR` to an existing directory to reproduce it in the environmental suite.

Not verified: physical phones/tablets, Safari/Firefox GPUs, long-session memory/thermal/battery behavior, subjective appearance across every biome/resource pack or a fixed hardware FPS target. Still incomplete relative to an unrestricted advanced renderer: scene-object reflections, order-independent/per-face transparency, multi-layer transparent refraction, real pooled puddles, geometrically displaced water, light shafts/scattering, colored propagated block light and shadowed held lights. These are documented limits, not hidden nonfunctional toggles.

## Streaming / hands / volumetric weather follow-up

See [STREAMING-AND-WEATHER.md](STREAMING-AND-WEATHER.md) for the budget-independent mesh publication and reduced initial-light flood work, compact camera-relative hands, separate altitude/noise cloud volumes at High/Ultra, gradual storm cloud-front onset and wind-driven rain streaks. These reuse the existing native engine and buffers, keep lower-quality choices, and do not claim physical-device FPS or cinematic fluid simulation.
