# Expedition polish: oceans, equipment and Nether regions

This is a native game update, not an installable mod. World-owned mod selection, reusable map templates, native Life factions, inventory/crafting/combat and existing saves remain in place. Back up important worlds and matching mod ZIPs before upgrading.

## Ocean navigation — the priority fix

Fish, turtles and jellyfish now select **swept, clear-water routes in three dimensions**. A reachable endpoint alone is insufficient: the entire body is sampled along the route. Dive and ascent excursions alternate, with extra downward preference near the surface. Slower species have enough goal time to complete a meaningful depth change rather than resetting halfway through. Pure vertical escape candidates work in narrow shafts; probe steering can slide along an obstructed axis without discarding vertical travel. Stalled actors reconsider their route. Solid terrain, unloaded columns and actual flowing/source-water surface heights bound their occupied volumes.

Spawning reads the actual water column instead of assuming a seabed twelve blocks below the surface. Submerged players attract new swimmers around their depth; existing saved wildlife is not silently relocated to the player. Scanning is bounded to 128 blocks, and crabs only spawn when a real supporting floor is found. The existing population cap (18), loaded-chunk restrictions, persistence and despawning remain. Negative-Y deep-ocean swimming uses the existing sparse ocean extension, not a floor-at-zero clamp.

Fish have pivoted tail strokes and bank through turns; turtles have four independently phased flippers; jellyfish pulse their bells and sway separate tentacles; crabs articulate their legs. Pitch follows vertical motion. Reduced-motion preferences damp animation and disable drifting motes.

**Limits:** this is bounded local steering, not global water-maze pathfinding, schooling, breeding, a food chain or guaranteed exploration of every ocean depth. Crabs deliberately crawl/settle instead of swimming like fish. Saved animals stranded by edits receive a small bounded recovery nudge, not a world-wide relocation. Terrain/population caps still apply.

## Craftable expedition equipment

Use the native crafting table/recipe guide and inventory. All three items also appear in the native creative catalog.

### Air canister

Craft **two iron ingots and two glass**:

```text
 I 
G G
 I 
```

- Starts with **three emergency breaths**. Hold in either hand and press **Use / right-click** while submerged and at ten seconds of air or less.
- Each breath restores **five seconds** (100 native air ticks), up to the ordinary fifteen-second capacity. Two-second use cooldown prevents accidental rapid consumption.
- Empty canisters remain items. Use with your head in an **air block in the overworld** to refill all three charges. The Nether and underwater refills are rejected. This is a game mechanic, not a realistic compressed-air simulation.
- Inventory bar/tooltip reflects remaining capacity. Native `dur` stores **spent charges** (`0` full, `3` empty); save/load, splitting/moving, dropping and pickup preserve it. Ordinary mining/attacking does not wear or refill this rechargeable item. Creative use does not spend charges.

### Cinder lantern

Craft **two iron ingots, two glass and one glowstone dust**:

```text
 I 
GOG
 I 
```

`O` is glowstone dust. The open metal cage exposes its glowstone core from every direction. Hold in main hand or offhand to use the existing held-world/entity lighting path (intensity .85, base radius 9). Quality settings, held-light toggles, intensity/radius preferences and the stronger-hand selection still apply. It is a handheld item, **not a placeable lantern block**. Dropped items do not become independent world lights.

### Mariner ration

Shapeless **cooked fish + bread + carrot** restores nine hunger units (4½ icons) and ten native saturation units. Uses existing eating time, inventory consumption and hunger rules; it does not cure drowning or grant permanent buffs.

## HUD, VFX and actors

- Survival diving gets a compact **air / depth** readout with actual remaining seconds, low-air warning and desktop/touch ascent/descent controls. The native bubble meter remains.
- Nether entry/region crossings show a brief **Obsidian Reaches / Glowstone Vaults / Ember Wastes** banner. These names share the terrain's seed/noise classification.
- One reusable, depth-tested point batch renders at most **72 ambient motes** (32 with touch controls), only in loaded appropriate blocks. No additional render pass, through-wall glow, gameplay RNG consumption or growing particle allocation. Pause, inventory UI, death, world reset and reduced motion hide them.
- Life actors blend gait amplitude/speed, quadruped diagonal stepping, body/head motion and attack swings. Injury bars correctly cancel parent yaw before facing the camera.
- Native aquatic and Life actors now have contextual interaction hints. Custom mod prompts are left to their owners. Save-failure wording points to the actual **Export map ZIP** action.

## Nether terrain and save compatibility

Newly generated Nether chunks retain existing native blocks/storage/workers but vary by region:

- **Obsidian Reaches:** mineable surface crust and irregular spires.
- **Glowstone Vaults:** hanging roof formations with glowstone tips.
- **Ember Wastes:** the original netherrack/lava terrain between regions.
- Mineable gold seams occur below the terrain surface outside the arrival area.

The original flat arrival pocket remains; added features avoid a 24-block radius around it. Bedrock boundaries, native portal frames, return travel, mining/building, persistent edits and emergency return are preserved.

**Existing saved chunks are not regenerated.** New formations appear in newly generated chunks; old/new terrain boundaries can differ. There is no new Nether boss, custom enemy roster, fortresses or unlimited procedural biome system in this increment. The base engine's local saves and world-specific provider requirements still apply. New-item saves should not be opened in older clients without backups.

## Maintenance, verification and distribution

Maintained sources:

- `runtime/waterways.js` / `runtime/waterway-content.js` → `node tools/sync-waterways.cjs`
- `runtime/life-actors.js` → `node tools/sync-life-towns.cjs`
- `runtime/player-experience.js` → `node tools/sync-player-experience.cjs`
- `runtime/nether-terrain.js` / `runtime/expedition-polish.js` → `node tools/sync-expedition.cjs`

Each helper supports `--check`. Modules are embedded in the same standalone `index.html`; no new runtime dependency or separate simulation/render engine.

Focused browser checks: `node --test tests/expedition.test.cjs`. The suite checks all six signed movement directions for all three swimmers, autonomous depth changes including narrow shafts and negative-Y water, swept wall/unloaded-water rejection, fluid surface containment, depth-aware spawns, articulation, finite geometry/native recipes/held lighting, finite air charges/cooldown/refill/save/drop/pickup behavior, worker/main terrain parity and arrival safety, pause/reduced-motion/RNG behavior, context hints and desktop/portrait/landscape rendering. Screenshots are local `.cache/` artifacts, not hand-authored mockups.

Build: `node tools/package-expedition.cjs` creates `releases/voxelcraft-expedition.zip`. Extract and open **voxelcraft-offline.html**. Do not import this distribution through Packs. It bundles Three.js, JSZip and worker dependencies. `EXPEDITION_OFFLINE=1 node --test tests/expedition.test.cjs` runs the same feature checks against the actual **file://** offline page with all HTTP(S) requests blocked. `node tools/smoke-world-packs.cjs` additionally checks world-scoped trusted mods, templates and independent saved copies offline.

Verification record: the full regression sweep passed **414/414** checks. After adding the explicit deep-diver spawn-window regression, the final Expedition + Waterways run passed **44/44**, and the packaged file:// Expedition run passed **16/16** with no HTTP(S) requests or browser/shader errors. The independent World Packs offline smoke also confirmed scoped code, imported maps, independent template copies, saved-state reload and WebGL error zero. The extra depth assertion raises a future full-suite count to 415; it is not counted as part of the completed 414-check sweep.

Full regression command: `node --test --test-concurrency=1 tests/*.test.cjs`. The sandbox Chromium requires `LD_LIBRARY_PATH=/tmp/al2023/lib`; this is a test-environment requirement, not a player installation step. Physical iOS/Safari, real phone GPU performance, extended human playtesting and prolonged memory soak have **not** been verified. No AAA/production-tier or across-device FPS guarantee is claimed.
