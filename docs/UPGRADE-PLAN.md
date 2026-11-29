# Engine audit and upgrade plan

> Worker follow-up: [WORKER-API.md](WORKER-API.md) and [FOUNDATIONS.md](FOUNDATIONS.md) supersede the earlier statements that all generation/meshing/save preparation remains synchronous. Urgent edits, decoration and lighting still have main-thread work.
> The subsequent environmental audit/sequence is in [ENVIRONMENT-PLAN.md](ENVIRONMENT-PLAN.md); implemented follow-up scope is in [ENVIRONMENT-NOTES.md](ENVIRONMENT-NOTES.md). This file records the initial upgrade.

## Existing project

The runnable application is `index.html`: CSS, menu markup and 19 numbered JavaScript systems in one file. There are no separate game JS/CSS modules or build pipeline. `tests/mobile.test.cjs` exercises the browser; README describes runtime and limitations. Keep single-file distribution and existing Three.js r128 / JSZip dependencies.

- Registries: 8-bit block IDs, declarative textures, hardness, drops, collision models, support and interaction hooks. Cube/box/door/liquid/cross/crop models exist. Slabs/stairs/fences/trapdoors are not complete.
- World: 16×128×16 typed-array chunks, deterministic noise, ten biomes, caves, trees, dungeons, portals, RLE persistence. Modified unloaded chunks remain in memory; exploration is not unbounded disk streaming. Chunk coordinate keys have a finite range. Generation/lighting/meshing run synchronously with inter-chunk time budgets, not workers.
- Rendering: reusable growable mesh buffers, greedy face merging, baked per-corner AO and two-channel light, atlas shaders, frustum culling, transparent water pass. Existing meshes outside view distance are hidden. No scene reflections, screen-space AO, or shadow maps existed.
- Simulation: swept AABB physics, stepping, sneaking, fluids/fire/falling blocks, farming, redstone subset, fixed 20 Hz ticks. Ray/AABB block selection and tool-dependent mining exist. Chunk work is budgeted, but an individual generation/lighting operation cannot be preempted.
- Player/UI: survival/creative, hunger/health/air/durability, inventory/crafting/furnace/chest, mouse capture and multi-touch controls, adaptive render scale, portrait/landscape fitting. No player body or third-person camera existed.
- Entities: drops/arrows/TNT and articulated primitive mobs with tick AI, pursuit/obstacle jumping, combat and procedural faces. No full navigation mesh/A* or custom skin pipeline. Mob population is capped. Entity geometry/material/health-texture disposal was incomplete. Stack merging was accidentally repeated on every rendered frame during a matching simulation tick.
- Persistence: one compressed localStorage save plus JSON import/export. No structural validation before replacing the current world; furnace light-state swaps triggered container removal; generated-container edits and ongoing furnace progress could fail to mark their chunk modified. Transient inventory/crafting cursor contents need inclusion when saving.
- Audio: no sound implementation. Browser autoplay requires a user gesture.

## Ordered implementation

1. Stability: preserve furnace tiles across lit-state swaps; persist container mutations; make output transfer atomic; validate imports before clearing the world; dispose owned entity resources; merge items once per interval; validate coordinate/meta mutations.
2. Graphics: Potato/Low/Medium/High/Ultra/Custom settings; independently switchable shader enhancement, clouds, water, shadows and grading. Optional local terrain shadow map, procedural cloud layer, analytical sky-colored water reflection, screen-space color grading. No claim of SSR, SSAO or volumetric raymarching. Keep fallback shader path and mobile defaults inexpensive.
3. Player: articulated body, walk/run/crouch/swim/fall poses, first/third-person view, collision-limited follow camera and first-person hand feedback.
4. Immersion/controls: gesture-unlocked Web Audio synthesis for steps, break/place/hurt/UI and environmental weather/water sound; master/effects/ambience controls. Persist sensitivity, camera mode, control size and offsets; keep both mouse and touch usable on hybrid devices.
5. Validation/docs: test world startup, shaders/presets, shadow render targets, camera collision, player/mob physics, block edits, crafting, furnace state transitions, container persistence, save/import validation, audio graph and mobile layouts. Retain the original regression suite.

## Deliberately deferred

Multiplayer/dedicated server and authority/rollback protocol; full worker terrain/lighting pipeline (shared global world/neighbor generation needs extraction first); IndexedDB multi-world library and bounded modified-chunk disk cache; custom entity skins; full pathfinding; new block families; equipment/enchanting/dimensions/villages; music assets; scene-reflecting water, SSAO and true volumetrics. Do not expose fake controls for these. Desktop/mobile physical-device profiling and Safari/Firefox hardware testing remain necessary; automated software WebGL is not an FPS benchmark.

## Execution status

All five stages above have an implemented increment and regression coverage. Additional optimizations pack unloaded edits as RLE snapshots, reuse dropped-item geometry for light changes, spatially bin item merges, upload only live particle ranges and provide a cap-aware 30/60 FPS battery setting. The original mobile suite remains intact. Full scope, constraints and reproduction instructions are in [UPGRADE-NOTES.md](UPGRADE-NOTES.md); deferred features above remain deferred, not hidden behind placeholder buttons.
