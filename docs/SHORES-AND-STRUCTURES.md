# Shoreline swimming, fast clouds, Delay block and expanded structures

This is a native game update, not an installable mod. World-owned mod selection, reusable map templates, native Life factions, inventory/crafting/combat, existing saves and the Expedition ocean fixes remain in place. Back up important worlds and matching mod ZIPs before upgrading.

## Land animals and townsfolk can actually leave the water

Land mobs, Life villagers/guards/golems and Ragers previously bobbed at the surface but could not get out: they swam toward the bank, hit the side, and stayed there. All three now share one bounded shoreline swimmer:

- A capped local search (at most 192 water columns, radius 10) finds the nearest verified dry footing and routes the actor toward it. No teleporting, no global pathfinder, no second physics world.
- Buoyancy keeps the actor at the surface while it swims; a timed kick toward the verified bank lifts it over the edge. The kick continues until the actor actually lands on dry ground — switching to dry physics mid-kick (when the feet leave the water sample but are still below the bank top) was the original stuck-in-place bug and is fixed.
- Once dry, the actor returns to its normal gravity, walking and pathing. Sealed cliffs, unloaded water and paused games remain safe: the swimmer never climbs what it cannot verify, and pause freezes it.

Aquatic animals are unchanged: fish, turtles and jellyfish still navigate freely up/down and sideways with the Expedition swept-body system. Crabs still crawl.

**Limits:** this is bounded local steering, not global water-maze pathfinding. A shore farther than the search radius, or a bank higher than the kick can clear, still stops the actor. Saved animals stranded by edits are not relocated.

## Cheaper clouds for phones

Cloud layers were the main phone lag source. Two changes:

- **Volumetric clouds** (Settings) is a new toggle, on by default on desktop. Turning it off uses fast shaded 2D cloud layers: two noise reads per layer instead of multi-sample 3D density plus lighting. Coarse-pointer (phone/tablet) devices start with it off.
- Even with volumetric clouds on, the raymarch budget is smaller (at most 8 steps on High, 15 on Ultra, with an early transmittance exit) and the fast path works at any layer count.

Cloud layer options are now **Two layers / Three layers** (the old single-layer option is gone; phones that struggled should use Volumetric clouds **off** with Two layers). The fast path is independent of layer count, so three fast layers cost far less than one volumetric layer.

**Limits:** software-Chromium tests verify the shader compiles, both paths render above/inside/below the layers with no GL errors, and the layout fits phone viewports. Real-device frame rates were **not** measured; no FPS guarantee is claimed.

## Delay block (Creative)

Settings gains a **Delay block** toggle, off by default and persistent across sessions. When enabled **and** you are in Creative, destroying a block requires holding Mine for a short delay (0.25 seconds) instead of breaking on the first click. Each new target needs its own fresh hold; switching targets resets progress, and pausing clears it. With the toggle off, Creative breaking is instant as before. Survival breaking is unaffected. Liquids still cannot be mined.

## More structures, four variants each

Twelve new structure kinds join the existing twenty-two, for **34 kinds** total:

- **Windmill** — tower with rotating-style blade cross and wheat field.
- **Watermill** — riverside house with a water channel and wheel frame.
- **Hunting lodge** — timber room with annex and porch.
- **Desert temple** — stepped sandstone pyramid with glowstone core.
- **Forest ruins** — broken mossy walls and a gold/fern centerpiece.
- **Quarry** — open stone pit with scaffolding and ore veins.
- **Orchard** — tree rows with carrot/wheat beds or a gravel path.
- **Caravanserai** — walled courtyard with stalls and a well or canopy.
- **Signal tower** — tall timber platform with fire beacon or banner.
- **Herbalist hut** — small hut with crop beds and glass canopy.
- **Ruined keep** — mossy curtain walls with a broken tower.
- **Monastery** — long stone hall with bookshelves and cloister posts.

Every new kind has **four seeded variants** (0–3): dimensions, annex side, extra features and materials change per variant, on top of the existing seeded orientation. Variants are saved with the discovery, so a found structure keeps its layout. Each region now gets a second, separated discovery opportunity (55% chance), so structures appear more often without overlapping. All structures use native blocks, native chest loot and the existing atomic bounded validation; `/locate` and `/tp structure` work for the new kinds.

**Limits:** variants change dimensions/annex/feature geometry, not the core identity of each building. Existing saved chunks are not regenerated; new structures appear in newly generated chunks. Structure search remains bounded and can refuse edited/unsafe sites.

## Maintenance, verification and distribution

Maintained sources:

- `runtime/land-water.js` / `runtime/structures.js` → `node tools/sync-shores-structures.cjs`
- `runtime/life-actors.js` → `node tools/sync-life-towns.cjs`
- `runtime/waterways.js` → `node tools/sync-waterways.cjs`

Each helper supports `--check`. Modules are embedded in the same standalone `index.html`; no new runtime dependency or separate simulation/render engine.

Focused browser checks: `node --test tests/shores-structures.test.cjs`. The suite checks every native land species swimming to and climbing an ordinary dry bank under the real tick/update loop, Life villagers/guards/golems/Ragers recovering from water, stable open-water movement with pause/unloaded/cliff safety, four distinct block layouts plus valid loot and saved variants for all 12 new kinds, two separated seeded discovery opportunities with deterministic candidates, Creative Delay block hold/retarget/pause/instant-off/liquid protection, fast and volumetric cloud rendering at one/two/three layers above/inside/below with bounded samples and no GL errors, desktop/phone rendering without overflow, and settings persistence through reload.

Build: `node tools/package-shores.cjs` creates `releases/voxelcraft-shores.zip`. Extract and open **voxelcraft-offline.html**. Do not import this distribution through Packs. It bundles Three.js, JSZip and worker dependencies. `SHORES_OFFLINE=1 node --test tests/shores-structures.test.cjs` runs the same feature checks against the actual **file://** offline page with all HTTP(S) requests blocked.

Verification record: the full regression sweep passed **409/409** checks (one Chromium launch SIGSEGV flake in `runtime.test.cjs` passed 17/17 on rerun). The packaged file:// Shores run passed with no HTTP(S) requests or browser/shader errors.

Full regression command: `node --test --test-concurrency=1 tests/*.test.cjs`. The sandbox Chromium requires `LD_LIBRARY_PATH=/tmp/al2023/lib`; this is a test-environment requirement, not a player installation step. Physical iOS/Safari, real phone GPU performance, extended human playtesting and prolonged memory soak have **not** been verified. No AAA/production-tier or across-device FPS guarantee is claimed.
