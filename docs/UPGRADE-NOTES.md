# Voxelcraft upgrade — implemented scope and verification

> Worker follow-up: [WORKER-API.md](WORKER-API.md) and [FOUNDATIONS.md](FOUNDATIONS.md) supersede the earlier statements that all generation/meshing/save preparation remains synchronous. Urgent edits, decoration and lighting still have main-thread work.
This upgrades the existing game, preserving its single HTML entry point, registries, seed generation, survival/creative gameplay, crafting, resource packs and save version. It is not a claim that a small browser game has become a completed AAA production.

> Follow-up: [environmental renderer and correctness upgrade](ENVIRONMENT-NOTES.md) adds wind/wetness, layered clouds/fog, glass/refraction, actual held lighting, bloom and item/edit fixes. Its scope/limits supersede the earlier rendering descriptions below.

## Play

Open `index.html` in a current WebGL-capable browser, or serve the folder:

```sh
python3 -m http.server 8765 --bind 0.0.0.0
```

Visit `http://localhost:8765`. Three.js r128 and JSZip 3.10.1 still load from cdnjs, so an internet connection is needed for those libraries. No new runtime dependencies or build step were introduced. Automatic resource-pack loading requires HTTP; manual zip selection also works from a file URL.

Open **Settings** from the title or pause menu. Use **F5** or the touch **View** button for third person. **F3** shows draw calls, triangles, GPU geometry counts, render scale and actual/requested view distance. Audio unlocks on the first tap/key press; Master 0 mutes it.

## Implemented features

### Graphics and presentation

- Terrain shader enhancements with warm daylight/cool night coloration, retaining existing baked AO, face shading and propagated block/sky light.
- Optional 512² / 1024² packed-depth sun shadow map with alpha-tested voxel casters, four-tap sampling, bounds fade and rain/horizon attenuation. Shadows cover a local 80×80-block region; only terrain casts/receives these shadows, not animated actors. Shadows update at up to approximately 6.7 Hz, including while the sun moves; unchanged paused scenes reuse their shadow map.
- Animated procedural cloud layer integrated into the sky shader. Existing sun/moon/stars, day/night and weather retained; actor directional/hemisphere lights now follow daylight.
- Optional water sky-color reflection, Fresnel response, animated ripple normals and sun highlights. This is not a reflection of nearby objects and does not displace the liquid surface or change fluid physics.
- Optional screen-space color grading (contrast/saturation/vignette), not SSAO/SSR/bloom. Intermediate render targets resize with adaptive resolution and are disposed when disabled.
- GLSL grading-file import with compilation/link checks before replacement. Bad shaders retain the current material. Try the included `docs/warm-grade.glsl`. Imported code is session-only and constrained to 64 KB. Only load shaders you trust: compilation validates syntax, not GPU execution time.
- Modernized title/pause/settings styling, responsive setting groups, native keyboard focus outlines and separately scaled inventory/HUD.

| Preset | Distance | DPR cap | Terrain shader | Water/clouds | Shadows | Grading |
| --- | ---: | ---: | --- | --- | ---: | --- |
| Potato | 2 | 0.75 | Base | Off | Off | Off |
| Low (mobile default) | 3 | 1 | Enhanced | Off | Off | Off |
| Medium (desktop default) | 6 | 1.5 | Enhanced | On | Off | Off |
| High | 7 | 1.5 | Enhanced | On | 512 | On |
| Ultra | 9 | 1.75 | Enhanced | On | 1024 | On |
| Custom | User-controlled | User-controlled | User-controlled | User-controlled | User-controlled | User-controlled |

DPR is capped by actual device DPR. Adaptive resolution multiplies that cap by 0.5–1. Presets are quality choices, not performance guarantees. Mobile should generally stay on Low or Potato. A 30 FPS battery-saver cap, 60 FPS cap (default), or display refresh-rate mode is available. Adaptation thresholds respect the selected cap. Optional adaptive distance reduces toward 2 only after sustained slow windows, then cautiously recovers, never above the chosen distance. It also works when adaptive resolution is disabled.

### Player, controls and sound

- Articulated player body with head aim, walk/run limb cycles, crouch/swim/air poses, attack-arm motion, held items, first-person hand feedback and collision-limited third-person camera. These are procedural joint poses, not a full skeletal animation asset pipeline. Collision snaps the camera inward immediately and smooths recovery outward. Reduced-motion preference suppresses hand bobbing.
- Mouse/touch sensitivity controls, FOV control, touch-cluster size, side inset and vertical offset, with a reset action. These adjust clusters, not arbitrary per-button drag layouts. Settings are validated and persisted independently of worlds. Touch-to-mouse mode switching is supported when clicking the canvas on a hybrid device.
- Procedural Web Audio footsteps, break/place, player damage, mob-hit and UI sounds, plus weather/water ambience. Stereo panning/distance attenuation for positional actions. Twenty-voice bound and cleanup on completion; master/effects/ambience gains, gesture unlock, hidden-tab suspension. No recorded creature vocals, environmental soundtrack or music assets.

## Bugs fixed

- Furnace lit/unlit swaps no longer fire tile-removal behavior or drop/duplicate their contents. Smelting progress marks the chunk modified.
- Editing generated chests/furnaces marks their chunk for persistence.
- Shift-crafting checks full output capacity before transferring, preventing partial-output duplication with a full inventory.
- Save snapshots include transient crafting/cursor stacks without moving them in the live UI.
- Midnight (`time: 0`) survives loading. Invalid positions/items/tiles/RLE data are rejected before resetting the current world.
- Saves have monotonic write revisions so an older asynchronous compression cannot overwrite a newer save request/unload snapshot.
- Entity removal/rebuild/clear releases owned geometry, materials and health-bar textures, retaining shared atlas materials and face caches. Zombie/skeleton leg pivots no longer overlap their torso.
- Door placement cannot write an upper half beyond the height limit or inside a player/mob. Out-of-height metadata writes are ignored.
- Stationary dropped items now relight after nearby lighting changes, instead of relighting only after moving to another block.
- Stack merging no longer repeats every rendered frame while the simulation tick happens to be divisible by ten.
- Menu keyboard navigation is no longer blocked by gameplay Space/Tab handling; Escape can close settings even with an input focused.
- Particle draw ranges are cleared on world transitions so stale particles do not appear in the next world's loading screen.

## Performance changes

- Generation queue uses a read cursor instead of repeated `Array.shift`.
- Modified unloaded chunks are retained as RLE snapshots without resident lighting/mesh arrays; loaded saves deserialize only chunks entering the streaming radius. Snapshot memory still grows with exploration/edits; this is not a bounded disk cache.
- Drop relighting updates light attributes in place; geometry only rebuilds for biome tint changes. Spatial bins replace global pairwise merging and entity-list compaction is in place.
- Particles upload only live ranges; unchanged color buffers and empty systems skip uploads. Weather uploads only active positions.
- Extra shadow/post targets are optional and disposed when disabled. Existing out-of-distance mesh hiding, mobile precipitation reduction, hidden-tab skipping, adaptive pixel scale and low-rate menu rendering remain.
- F3 exposes real renderer counts across passes to support future hardware profiling. No numerical hardware speedup is claimed.

## Validation

Run the regression suites with the optional dependencies documented in README:

```sh
node --test --test-concurrency=1 tests/*.test.cjs
```

On minimal Linux systems requiring the bundled NSS/NSPR libraries, prefix with `LD_LIBRARY_PATH=/tmp/al2023/lib` after extracting those libraries as documented in README.

Automated Chromium/software-WebGL checks cover real seeded-world startup; 320px portrait and short landscape layouts; simultaneous move/look touch pointers; cancellation/pause/focus resets; hotbar and inventory splitting; adaptive scale and distance bounds/recovery; block placement/mining; swept player/mob collision; furnace transitions; crafting capacity; entity resource disposal; 200 drops merging without losing items; packed edit snapshots; all presets; custom shader file success/rejection; camera collision and avatar animation; audio graph/voice cap; save/load edits and midnight; invalid import rejection; settings persistence; and forced WebGL 1 compilation/rendering of terrain, water, cloud, shadow and grading passes. A world screenshot was also inspected.

Not verified: actual Android/iPhone/iPad devices, Safari/Firefox hardware rendering, audible sound quality/listening tests, long-session thermal behavior, unlimited exploration, or a 60 FPS hardware target. Compile validation cannot make arbitrary user GLSL fast or safe from a GPU timeout.

## Remaining limitations / next stages

- No multiplayer/server/chat, mod sandbox or custom skin/entity pipeline. The new event hooks are extension points, not a working networking layer.
- No world-selection library or world-generation parameter editor; seed and game mode remain the creation controls. There is still one localStorage save slot plus JSON exports. Load validation limits modified chunks to 1024 and JSON import to 64 MB; localStorage quota will generally be reached sooner. Export regularly.
- Base terrain, streaming mesh CPU preparation and normal save/load preparation now use the shared worker foundation. Lighting BFS, authoritative decoration and urgent edit barriers remain main-thread; there is no preemptive lighting, hierarchical occlusion culling or IndexedDB streaming cache yet. Individual synchronous work items can exceed their inter-chunk budget.
- Entities and scheduled simulation queues are not persisted; only terrain/tile state/player inventory are. Liquids/fire may need a new neighboring update after a load. Full entity/world-simulation persistence is a future save-schema upgrade.
- No new slab/stair/fence/trapdoor families, equipment/enchanting, dimensions, settlements or full pathfinding. Existing registry/model hooks remain intact; 8-bit block IDs still limit block count to 256.
- No actor shadows, cascaded shadows, SSAO, scene reflections, true volumetrics or recorded music. No claim that the original terrain materials have become physically based.

See [UPGRADE-PLAN.md](UPGRADE-PLAN.md) for the initial architecture audit and staged plan.
