# Scope, implementation and remaining Cubism requirements

Version **0.1.0**, revision **atmosphere-traversal-2**, retains the original terrain/save schema while improving presentation and traversal. It does **not** satisfy the complete requested Cubism 0.2.0 feature set. No original Java source was used; the supplied concept is the reference. This matrix is intentionally more precise than the feature names in the configuration UI.

| Area | Implemented | Limit / remaining work |
|---|---|---|
| Top, Bottom, Front, Back, Left, Right | Right-handed frames, face/local projection, continuous rounded-cube SDF in one Cartesian world | Sharp rounding=0 lacks the gradual geometric turn of rounded edges |
| 12 edges / 8 corners | Shared density, coordinates, voxel adjacency; continuous movement/normal transport; substepped capsule collision | Approximate capsule made of three samples; no general swept oriented body solver or sneak ledge guard |
| Gravity/camera | Local outward normal, tangent heading transport, jump/fall/water/creative flight, quaternion camera smoothing, buffered 1-block-clearing jumps (also with Heavy Boots) | Camera is first-person; native third-person/avatar animation is hidden; no configurable gravity field |
| Terrain/climate | Seeded global 3D noise, continuous relief/material biomes/caves/ocean density | Small custom generator, no native trees/ores/biome catalog, realistic hydrology or exact Cubism generation |
| Structures | Seeded face-oriented cabins/towers with loot chests | Fixed per-face sites; not seam-crossing structures; cabin takes precedence if both are selected |
| Mining/building | Unbounded-Y DDA, native mining timing, shared edited cells, cube/liquid placement, chest UI and contents; cube top/side/bottom tiles and UVs follow local face frames | No orientation-aware shaped blocks, general tool/loot behavior or complete native block events |
| Neighbours/fluids | Six Cartesian neighbours with nearest-cardinal local-down sand/fluid/contact reactions | Finite terminal liquid propagation; no source regeneration, buckets' native solver, global ticking ocean or seamless full fluid parity |
| Lighting | Native atlas/chunk shader clone, normal/depth-based approximate vertex illumination, held torch, synchronized local face day/night with readable ambient fill | Not propagated voxel skylight/blocklight, coloured emission transport, native shadows or full water/glass render pass support |
| Entities | Mod-owned grazer/sentinel, pickups and arrows using local gravity | No native mobs' AI adaptation, riders, vehicles, boats or arbitrary extension-entity orientation |
| Mechanics | Basic 2×2 recipes/inventory, chests, food/armor | Beds/doors/furnace/table/pistons rejected; redstone/farms/TNT/portals unsupported; complete survival progression unfinished |
| Configuration | Size 64–512, rounding, start face, filters, climate/relief/caves/oceans/weather, presets/local custom presets | Preview is a colored six-face net, not live 3D generated terrain; existing planets are immutable configurations |
| Pre-generation | None/face/planet sampled surface-band mesh caching, shared worker pool, progress/cancel, cache-independent saves | Not all volume cells/structures/simulation; cap/quota can stop large runs; no automatic background resume |
| Space environment | Gravity-aligned blue sky, sun disc/glow, procedural clouds, stars, a smooth 2,400-block atmosphere-to-space fade, local rain and altitude fog, saved time/weather | Stylized synchronized local sun (not single global orbital lighting); no physical volumetric scattering; weather is manually toggled, not a full climate/weather simulation; no sky refraction |
| Renderer integration | Existing Three renderer/native shader and resource-pack atlas; mod-owned coarse far mesh | No formal arbitrary shader-pack support; native Wilder Worlds LOD is not this dimension's terrain provider |
| Save/load/respawn | Native dimension snapshots + validated edits, frame, containers, mod entities, spawn face, untouched source world | Exact enabled mod version required; no save migration across future schemas yet |
| Heavy Boots / Steadfast | Native iron boots increase gravity; use glowstone for temporary buff | No new registered items, enchanting/potions or Budding Bedrock |
| Multiplayer | None | Engine exposes optional message transports, not a built-in authoritative replicated planetary world; custom sync/protocol/server still required |

## Why a separate dimension and voxel provider?

Native VoxelCraft chunks, meshing, collision, support rules, random/scheduled block ticks, AI and native DDA assume fixed Y and 128-cell vertical columns. Simply turning the camera, gluing six flat dimensions together, or drawing a cube around ordinary terrain would not implement a planet. This extension instead uses **one** mod dimension as a save/lifecycle boundary, a shared deterministic 3D block provider and real 16³ section meshes. Native host terrain jobs for that dimension are empty and native column streaming is bypassed there. No engine source is changed.

Player/interaction/world/render patches are registered through the runtime and delegate unchanged outside the planet. Inherited World methods get reversible own descriptors because the managed patch API requires them; unload restores the original descriptor topology. Native fixed-Y simulation is suppressed inside the planet; a small explicit local-gravity simulation takes its place. This is why unsupported native mechanics are not advertised as functioning just because a block looks correct.

The coarse whole-planet mesh is only immediate distant/safety coverage. Accurate nearby exposed voxel faces replace covered coarse patches. Physics, targeting, edits and saved data always use the same 3D density+edit provider, not that coarse mesh. Worker jobs contain only package-owned code; no save string is compiled. The engine's cooperative main-thread worker fallback uses the same deterministic mesher.

## Extension API and files

`ctx.systems.get('cubic_planet:planet')` exposes `enter(config)`, `leave()`, `active`, `current`, `math`, `config`, `actors`. `current.W` is the current block/section provider and `current.G` is the player frame/controller. This is a development surface, **not** a versioned public compatibility promise. Do not overwrite internal Maps from untrusted data.

- `lib/math.js`: frames, local/project/fold and rounded face coordinates.
- `lib/kernel.js`: dependency-free deterministic density/climate/structures, also compiled into the worker.
- `lib/orientation.js`: shared canonical-to-local tile/UV frame, also embedded in workers.
- `lib/atmosphere.js`: continuous altitude profile, solar cycle and readable light floors.
- `lib/worker.js`: bounded 16³ exposed-face atlas mesher, shared-pool task factory.
- `lib/world.js`: authoritative edits, voxel queries, section streaming, bounded neighbour ticks, snapshots and surface-cache pre-generation.
- `lib/cache.js`: optional IndexedDB derived data; no player/save secrets or network calls.
- `lib/gravity.js`: capsule samples, collision substeps, heading transport and first-person camera.
- `lib/raycast.js`: shared-volume DDA without native Y clamps.
- `lib/entities.js`: demonstration local-gravity entities.
- `lib/environment.js`, `lib/ui.js`, `style.css`: scoped render state and configuration panel.
- `main.js`: dimension lifecycle, owned runtime patches and native inventory/container integration.

## Next increments, in dependency order

1. Stronger swept collision/step/sneak behavior, continuous seam/corner and long-session hardware testing, save migrations and cache eviction.
2. Extend cube texture frames to per-placement directional state and shaped block geometry/collision, support graphs and actual propagated light.
3. Correct cross-face fluid/source solver and durable scheduling; trees/ores and seam-crossing structure placement.
4. Native survival drop rules, machines/furnaces/doors/beds/redstone/pistons with shared support/update transforms.
5. General entity/rider/vehicle adaptation, genuine Budding Bedrock and configurable item/effect content.
6. Renderer adapters and 3D configuration preview; authoritative server/network protocol if a suitable host is added.

Do not use the completed geometry tests as evidence that these later increments are implemented.
