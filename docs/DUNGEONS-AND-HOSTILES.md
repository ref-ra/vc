# Dungeons, hostile redesign and solid equipment

This is a native Voxelcraft update, **not an importable mod**. The Three.js renderer, VoxelRuntime lifecycle/permissions, workers, ordinary controls and one-file launch are retained. No dependencies were added.

## Peaceful outdoors; deliberate encounters

- New world → World features now says **Disable hostiles**. Unchecked means dungeon encounters are enabled. The saved contract remains `worldInfo.rules.hostiles = true` for enabled encounters, so existing rule booleans are not inverted on disk.
- Settings → **Disable hostiles (current world)** changes the current world's saved rule and removes its existing native hostile mobs. Passive animals are unaffected. Environmental hazards and already-primed TNT are not removed.
- Ambient nighttime, dark-cave and Nether hostile spawning are removed. The four native hostile types are Walking Dead, Curse Bone, TNT Miner and Cave Spider. Their natural spawn source is now an intact dungeon/mineshaft spawner near the player, not darkness.
- Encounter enemies can pursue you out of a dungeon. Existing saved enemies are restored when hostiles are enabled; this is not a magical surface barrier. Trusted mods and explicit native API calls retain their ability to create entities.
- Each newly generated anchor has three spawn charges, a delay between attempts and a local population limit. Break the anchor to stop it. Untagged spawners from older saves remain supported. Native encounter spawning is bounded to 24 living hostiles globally and three within an anchor's local area.

## Large seeded underworks

New generation adds **25-room dungeon networks** and **27-room, two-level mineshafts**, extending roughly 50 blocks across the main rooms, with a larger footprint for the surface access stair and service galleries. They are built from editable, collidable native blocks—not a backdrop, instanced shell or separate dimension.

Five dungeon themes have different palettes, room distributions and/or circulation:

- **Ossuary:** branching crypts, sandstone masonry, shrines and occasional vaults.
- **Archive:** parallel stack galleries connected by a central spine, bookshelves and stores.
- **Cistern:** mossy masonry, water pockets, stores and a larger central chamber.
- **Bastion:** a perimeter patrol route and cross-court, armories, forges and a taller central chamber.
- **Labyrinth:** a sparse-loop branching maze, varied room sizes and mixed contents.
- **Mineshaft:** long parallel timber-supported galleries on an edge service spine, ore faces, furnaces, storage and a second level reached by an internal stair.

A seeded connected graph establishes routes before furnishing. Corridors retain clear centerlines, with shelves, loot, support posts, traps and small pit branches set around the routes. Full-block return stairs connect the underground rooms to a dry surface ruin. Normal jumping/auto-jump applies; bring light and building blocks. There are no keys, quests, levels or artificial entry gates. Ordinary older small discoveries still coexist outside the large encounter footprints.

Use **Chat → `/locate dungeon`** or **`/locate mineshaft`** to report a nearby dry surface entrance. This searches a bounded region, does not teleport or load/generate those chunks, and may report no suitable site for a particular seed/location. Structures must be enabled for new underworks to generate. Flat worlds can generate them too.

### Spike plates

A metallic floor plate clicks and changes to an amber warning state before striking. Move away during the warning to avoid its five damage. After striking it has a crossed, spent texture. Use a spent plate to reset it; traps remain dangerous with hostiles disabled. Plates can be mined with an appropriate pickaxe.

Craft **two** in a 3×3 crafting table (I = iron ingot, S = stone, R = redstone):

```text
I I I
S R S
S S S
```

The Field guide lists the real recipe. No poison or invisible tripwire system is implied.

## Redesigned enemies

Old internal IDs are intentionally kept for save/API compatibility:

| Visible enemy | Internal ID | Behavior/design |
| --- | --- | --- |
| Walking Dead | `zombie` | Torn coat, belt and boots; whole, headless, one-armed, crawling, ragged and helmeted miner appearances. Crawlers use a lower collision height. |
| Curse Bone | `skeleton` | Rib details and pale eyes; missing-body-part variants. Archers actually shoot arrows with a bow; sword carriers close for melee with a solid sword. |
| TNT Miner | `creeper` | Humanoid miner with helmet, suspenders, an igniter and an actual six-faced 3D TNT charge. No old four-legged green body or whole-body inflation. |

The additional **miner** is implemented as a pickaxe-carrying Walking Dead Miner, particularly in mineshafts—not an unstated friendly trading/mining NPC system.

### TNT warning and escape

Within three blocks and line of sight, the miner stops and performs a 14-tick ignition gesture (about 0.7 seconds). Leaving that range or breaking sight before ignition completes cancels the windup. Once lit, its spark flickers, its held charge pulses subtly and a message warns you. The **46-tick fuse (about 2.3 seconds at normal simulation speed)** is committed: leaving its sight does not reset it. It stays still while the fuse burns, giving you room to run. The explosion uses the existing terrain/damage system with radius three.

Killing an unlit miner is safe from its TNT. Killing a lit one drops primed TNT with the remaining fuse (minimum eight ticks); it does not silently disarm the charge. Pause stops ordinary simulation. This is not a guarantee that every confined position is escapable—terrain and your route still matter.

## Solid equipment and forward crouch

Native swords, pickaxes, axes, shovels and hoes in every existing tier now use batched, multi-depth cuboid geometry. The shield has a wooden body, metal rim/cross-straps, raised boss and rear handle. Held, dropped and third-person native equipment use the same atlas/material path; mod items keep their existing models. Icons are still pixel-art UI icons. Native tool framing adapts after rotating a phone so the heads fit the portrait frustum.

Crouching now bends the torso toward the model's actual forward direction (−Z), shifts the head/arms appropriately and compensates the feet. Desktop sneak and touch sneak use the same pose; swimming, third-person camera collision and normal input remain in place.

## Saves, generation and implementation limits

- Export valuable worlds before updating. Launch-file/origin changes may require importing the exported JSON; browser storage is origin-scoped.
- Existing numeric block IDs are not reordered. `spike_trap` appends after `carrot_crop`. Mob IDs and version-1 saves remain valid; actor variant, role and ignition fields are optional and validated.
- Spent plate state and encounter charges are saved in the ordinary chunk metadata/tile data. A warning plate restored without its transient timer gives a fresh warning if stepped on, rather than dealing an unseen immediate hit.
- New plans publish only to the chunk being generated. They never mutate a neighboring loaded chunk or queue cross-chunk edits. Modified saved chunks are not overwritten. Already-stored chunks are not forcibly regenerated. Consequently an old explored/edited frontier can truncate a newly generated underwork: explore fresh terrain for complete layouts. No destructive retro-generation/migration is performed.
- Site and plan caches are bounded (32 sites / four plans); encounter population and active trap timers are capped. Only the existing native simulation/render pipeline is used. This does **not** establish hardware FPS or Safari memory guarantees.
- Native hostile spawning is disabled in custom dimensions; trusted custom dimension/entity implementations retain their own behavior. The Cubic Planet example is not silently given overworld underworks.
- This is a finite family of seeded architectural patterns, not an unlimited catalogue of handcrafted dungeons. No boss system, NPC economy, rails/minecarts or engineering machinery is claimed.

Maintained sources: `runtime/{dungeon-world,dungeon-actors,solid-tools}.js`; run `node tools/sync-dungeons.cjs` after editing, or `--check` for source/HTML parity. The `/locate` command is maintained in `runtime/game-features.js` and its existing sync tool.

## Verification

`tests/dungeons.test.cjs` covers physical entrance-to-room connectivity for all six types across three seed/depth combinations (18 layouts), deterministic varied plans, owning-chunk publication, modified-chunk protection, absent ambient/Nether hostiles, finite encounter charges/caps, current-world disabling, models/roles, real melee/arrows, TNT windup/fuse/death/explosion, trap escape/strike/reset, every solid tool tier, portrait tool bounds/orientation changes, forward crouch in four directions, save validation and legacy restoration, and locate behavior.

The full regression includes runtime/mods, worker parity, dimensions, mobile controls and previous survival/rendering features. Rendered software-Chromium inspection also checks a naturally selected generated entrance/interior, furnished rooms, actor silhouettes, TNT/ignition, solid shield/sword and side-on crouch. Physical iOS/Safari/Android, hardware performance, multi-hour play, and subjective long-term variety remain unverified; browser screenshots are not a substitute for those tests.

## Distribution

`node tools/package-dungeons.cjs` creates `releases/voxelcraft-dungeons-and-hostiles.zip`, with the standalone offline game, this guide, prior survival/rendering notes and dependency license notices. **Extract and open the HTML. Do not import this native game ZIP in Mods.**

Final regression result for this update: **330/332 checks passed in the sequential sweep**. The two reported failures were one chat click timeout plus its parent suite: software Chromium retained an overlay hit-test region while the test deliberately stopped the render loop. The unchanged chat suite passed **9/9** on isolated retry. All **332 unique checks** therefore have passing results, but this was not a single fully green sweep. An earlier sweep also encountered a Chromium process SIGSEGV before a suite could start; that suite passed **16/16** on retry. Both infrastructure/test-harness issues are recorded rather than hidden.

Offline package smoke tests launched a real flat world with **all HTTP/HTTPS requests blocked**. The dungeon check located/generated a 25-room archive, preserved actor variants/roles/fuse through serialization and restoration, saved spent trap metadata, rendered solid equipment, applied Disable hostiles and completed a real save. The retained survival check exercised directional shield blocking, food, carrots, recipes and mob persistence. Both reported zero external requests, script/shader errors or WebGL errors.
