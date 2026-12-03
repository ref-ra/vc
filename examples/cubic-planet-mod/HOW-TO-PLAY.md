# Cubic Planet 0.1.0 — playable six-face foundation

**This is an independent native VoxelCraft extension inspired by the supplied Cubism concept, not a complete or source-faithful port of Cubism 0.2.0.** There is no Java/Fabric/Minecraft dependency. The six faces are parts of one editable Cartesian voxel volume in one saved planet dimension, not six maps or a decorative world shell. The Overworld remains your return destination.

## Install and start

1. Export a backup of your ordinary world. Keep this mod ZIP with any planet save.
2. In VoxelCraft choose **Mods → Import ZIP**, select `voxelcraft-cubic-planet-0.1.0.zip`, then **Review & enable**, review the source and explicitly approve trusted code. Import alone does not run it.
3. Close Mods. Click **◈ Cubic Planet · P** at the upper right (or P). You can do this from the title or an existing world.
4. Choose a seed, size, rounding and starting face; filters and presets affect the first creation only. **64 blocks, rounding 6–8, low relief, detail 1, no pre-generation** is the lightest trial. Default is 128. 256/512 are experimental and slower to explore/pre-generate.
5. Click **Create / enter planet**. From the title this first creates a flat source world. From an existing world the normal world is captured without replacing its terrain. Inventory travels with you.
6. Walk, jump, mine and place blocks on the real surface. Keep walking toward an edge: gravity and heading turn with the rounded surface. There is no edge portal, face load screen or coordinate teleport.
7. Open the Planet panel and choose **Return to source world** to return from anywhere. Re-entering the same world's planet restores it, not a newly configured replacement.

## Controls

- WASD / native touch stick: tangent-plane movement. Mouse / native touch drag: look.
- Space / Jump: jump; hold to swim upward in local gravity. Shift / Sneak: slower movement. Ctrl+forward: sprint. One-block voxel steps may require jumping.
- Left click / Mine: native timed mining, mod-owned Cartesian block removal. Right click / Use: build, open chest, equip armor or use supported buckets/bow.
- E / Bag: native inventory and 2×2 recipes. Numbers / wheel: hotbar. Q: drop held item. F: creative pick block.
- Creative mode is the game's ordinary mode switch. Double-tap Jump enables native creative flight; the mod flies in the local frame. This is useful for inspecting the entire cube from space. No separate six-map skybox is substituted for the planet.
- **P / Planet**: coordinates (face, U/V), generation settings, progress/error status, Return and rain toggle. The six-face net is a coordinate preview, **not** a live 3D terrain preview.

## Terrain and content in this version

Seeded continuous 3D noise drives relief, climate, biome materials and caves. Biomes are meadow, forest, desert and snow **material/climate regions**, not the full native ecosystem (no generated trees, ores or native villages). Oceans fill terrain depressions; cold surface water can freeze during generation. Bedrock makes the deep core solid. Cabins or watchtowers can generate at deterministic sites on each face. If both structure types are selected, the cabin currently takes precedence at their shared site.

Cabin chests contain bread and ordinary **iron boots**. Equipping iron boots adapts them as Heavy Boots (stronger gravity); this is not a new item/recipe. Using a glowstone block grants 30 seconds of **Steadfast** (the same stronger gravity); there is no enchantment registry or full potion system. Budding Bedrock/growth/loot parity is **not implemented**.

Simple mod-owned grazers inhabit the faces; a sentinel can spawn if the source world's hostile rule is enabled. Drops and bow projectiles use local gravity too. These are demonstration entities, not rotated native animals, vehicles or boats. Bows consume arrows in survival. Basic food, drowning, hunger, regeneration and fall damage run; this is not native survival-system parity.

## Building limits

Supported placement: ordinary cube/liquid blocks and chests. Doors, beds, ladders, plants, slabs/stairs, fences and other shaped/oriented blocks are rejected. Furnaces, crafting tables and pistons are rejected. Redstone, TNT, farms, portals and native support updates are not simulated. Some cube blocks render but do not perform their ordinary special behavior. Mining currently drops the block's own item where one exists, not all native tool/drop/ore rules. Use 2×2 inventory crafting; this is **not a complete survival progression**.

Water/lava and sand/gravel placed/changed nearby receive bounded neighbour ticks along the nearest local cardinal down direction. Water/lava contact makes obsidian. Liquid propagation is deliberately shallow (source plus terminal neighbouring cells), not a complete source-level fluid solver. Frozen generated oceans/caves are deterministic terrain, not a globally ticking fluid ocean. A cave/edge has one coordinate and one edited block, but that alone does not make native mechanics orientation-independent. See `COMPATIBILITY.md`.

## Pre-generation, performance and saving

- None streams real 16³ voxel section meshes on demand. Starting face / Whole planet asynchronously cache sampled surface-band sections in optional IndexedDB, with progress/cancel controls. They do **not** materialize every interior cell or finish full native world simulation.
- Pre-generated data is a disposable, derived mesh cache, not the authoritative save. Edits always win. Clearing browser caches removes only this acceleration; worlds still reconstruct from seed + saved edits.
- The active radius is 1 (mobile) or 2 (desktop), with one section retention ring and at most two interactive mesh jobs. The entire planet has an approximate coarse terrain safety mesh while nearby real voxel meshes arrive. That mesh has no collision authority and does not show distant edits/caves. Mod-owned voxel queries and collision remain real even while a mesh is pending.
- Pre-generation stops on unavailable storage/quota or the 32 MiB write budget per instance. Large planets can hit this before completion. Canceling is safe. Cached sections from earlier work can be reused; browser storage may evict them. There is no unlimited all-planet RAM allocation.
- Maximum **32,768 edited cells** (including fluid/sand updates), **2,048 serialized chests**, 65,536 cached block queries; edit status is shown in the panel. Back up well before reaching limits. Build coordinates are bounded to half the planet width plus 64 in every axis.
- Native save/export includes seed/configuration, position/frame, edited cells, chest contents, entities, time/weather and the source dimension snapshot. Respawn returns to your configured starting face.
- Save files require this exact mod version enabled before loading. **Return to the source world and export before disabling.** VoxelCraft refuses to unload a provider while its planet is active. Explicitly discarding an inactive dimension deletes that planet snapshot; never do that without a backup. Updates do not rewrite already imported ZIPs.

Only software Chromium has been exercised. Mobile-shaped viewports are not a physical iOS/Android performance certification. Native shader/atlas reuse does not guarantee arbitrary third-party shader, far-terrain or other gravity-mod compatibility. Try this mod by itself: managed method-patch conflicts deliberately fail instead of silently taking another mod's methods. No multiplayer transport/authoritative world server is supplied.
