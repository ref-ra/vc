# Wilder worlds: exploration, weather, rest and living motion

A native base-game update. No mod import, new runtime dependency, external art download, new worker pool or game build is required. This is a stylized voxel-world expansion within the existing browser engine, not a claim of AAA production scope or phone performance.

## Play

- **Mob facing:** bodies now follow actual movement after collision/steering rather than stale AI look direction. Fleeing animals, strafing skeletons and knocked-back mobs no longer travel backward while their entire bodies look the other way. Heads retain bounded independent attention. Large reversals correct immediately; small turns remain smoothed.
- **Sun and moon:** rounded procedural sun with a hot center, limb color and soft corona; pitted shaded moon with an eight-day phase cycle. The night HUD names the phase. The saved world day determines the phase, including after sleeping. The sun keeps its normal daily path; it does not have lunar phases.
- **Weather:** rain fronts still gather gradually. Sustained heavy overcast can produce thunder; **`/weather thunder`** requests a thunder front explicitly. Clouds/rain still take time to build. **`/weather rain`**, **`/weather clear`** and **R** retain their previous roles. Lightning is a distant segmented sky bolt with a restrained sky brightening and distance-delayed low thunder. It does not silently destroy builds or start fires.
- **Wind:** pale curved, animated streaks follow the same wind direction as vegetation/clouds/rain. Strength rises with storms and varies in gusts. They are suppressed under roofs and underwater, dim at night and use a smaller mobile budget. Existing wind direction/intensity settings apply.
- **Regional mist:** bounded world-anchored pockets independently occupy parts of the landscape, rather than only increasing with camera distance. Moist forests/marshes are greener and denser; cold regions are blue-gray; dry regions are ochre. Existing distance/haze fog remains. Enable environmental fog detail in Settings (Medium/High/Ultra presets); Low keeps the lighter path.
- **Oceans:** submerged channels/caves and scattered seabed rock gardens supplement the existing coast/deep ocean. Depth progressively absorbs light, shifts biome-tinted underwater fog darker, and shortens visibility. Digging into these ocean caves exposes water, not guaranteed breathable air pockets.
- **Ground and trees:** four appended biome variants—**Mistwood Marsh, Alpine Meadow, Ochre Badlands and Rainforest**—reuse seeded climate/height selection with separate grass/foliage/water palettes and decoration densities. Forest-floor dirt patches, meadow stone patches, marsh clay and banded badlands add surface variation. New tree forms have branches and clustered canopies; rainforests are taller. Existing oak, birch and conifer forms remain.
- **Particles/audio:** rain impacts now use a bounded pool of small spreading surface rings instead of large bouncing blue block particles. Water ripples expand farther than land impacts. Ground spawn/respawn/wake effects, cause-colored death particles, quiet forest chirps, a rest tone, muffled sheltered/underwater ambience and delayed procedural thunder reuse the gesture-unlocked sound system and volume controls. No recorded soundtrack is bundled.
- **Deaths:** mobs topple for combat, tumble for falls, contract/dissolve for fire, or sink in water. Player death camera/particles distinguish combat, falls, burning and drowning without moving the authoritative saved player into cinematic space. OS reduced-motion preference suppresses lightning flashes and the extra sleep/death camera roll. Existing drops/death/respawn rules remain; repeated `kill` calls cannot duplicate loot.

## Rare discoveries

There are now **22** seeded discovery types. The original 14 remain, with improved pitched-roof cabins/waystations and intersecting mineshaft galleries. Eight additions:

| Discovery | Design |
| --- | --- |
| Shipwreck | Tapered keel, exposed ribs, broken deck, split mast, sail fragments, submerged loot hold |
| Abandoned house | Timber posts, incomplete pitched roof, broken opening, furnishing and weathered foundation |
| Abandoned hamlet | Three small ruined dwellings around a path and dry well |
| Bell tower | Stone shaft, climbable block stair, timber canopy and hanging gold bell |
| Aqueduct | Stone piers, arches, raised trough and broken water channel |
| Crypt | Mossy masonry, tombs, torchlight and a loot chamber |
| Greenhouse | Framed glazing, overgrown planted beds and an irrigation trench |
| Survey camp | Raised canopy, workbench/furnace, supplies and a usable bed |

Rarity remains the previous **at most one candidate per 12×12-chunk region with 72% region occupancy**, followed by terrain checks; this is not one structure per chunk. Origin clearing and the world-creation **Generate structures** switch remain respected. Suitable submerged candidates become wrecks; a land candidate never places an intact dry ship by accident. Sites remain bounded to their owning chunk's compact footprint. The hamlet is abandoned: there are no new villagers, quests or trading. These are handcrafted small discoveries, not large inhabited city generation.

## Beds and the sleep/wake sequence

1. Craft **Crimson Bed** from **three white wool over three planks** on a crafting table, or select it from the creative block catalogue.
2. Place on two clear supported blocks. The head extends in your viewing direction. Placement is atomic and consumes only one bed item. The visible model includes timber feet/frame, red mattress and a white pillow.
3. **Use** either half. In daylight this sets a safe adjacent spawn position. At night, if nearby space is safe and monsters are not too close, it begins a roughly **5.2-second** rest sequence: lean down, night fade/title, dawn transition, then wake beside the bed with a small spawn effect. Four health points recover; normal food/survival rules otherwise remain.
4. **Escape / Leave bed** cancels. The button is available on touch screens. Pause freezes the sequence. Damage, bed removal and world/dimension changes interrupt it. It is allowed only in the Overworld; other dimensions do not explode your bed.
5. Waking rechecks solid ground, collision, water/fire and nearby mob occupancy. The exit/spawn is saved through the existing world format. Breaking either half removes the partner and produces one bed drop. The two IDs were appended, so old block IDs do not shift.

A mid-sleep save stores the actual player/world state, not the rolled camera or a partially completed cinematic. Reopening such a save does not replay or double-advance the sleep timeline. Beds are not a fully modeled lying-down third-person player state and do not add a multiplayer sleep vote.

## Compatibility, limits and maintenance

- Export backups before upgrading. Existing stored/modified chunks remain unchanged; new biome/decor/structure generation appears in newly generated terrain. Untouched terrain was never stored in full, so revisiting regenerated terrain can show the new decoration/palettes. No automatic conversion rewrites your builds.
- Existing quality presets, texture ZIPs, trusted mod ZIP import, offhand/equipment, native Nether, mobile control profiles and the worker/cooperative fallback architecture remain. Weather state adds an optional validated `thunder` boolean; old saves default to ordinary weather.
- Main terrain, water/glass and native Lambert actors share the regional-fog/absorption math on the advanced renderer. Four analytic ellipsoids are active near the camera; this is bounded local fog integration, not unbounded ray-marched atmosphere or physical weather simulation. Low-uniform fallback omits these extra volume uniforms and retains basic distance/underwater fog. Custom mod shaders are not forcibly rewritten.
- Streaks are at most 32 curves on desktop / 16 on touch, eight segments each. Ripple meshes are preallocated (48 shared-geometry entries). One bolt and one pending rumble are reused. World reset clears transient effects. Sky objects replace and dispose their original map/material rather than accumulating replacements.
- Audio stays procedural and user-gesture gated, respecting the existing FX/ambient/master buses. Thunder is not multiplayer positional audio or recorded field sound. OS reduced motion does not remove ordinary rain.
- New native systems are discoverable as `engine:WorldAtmosphere` and `engine:Beds` through the existing trusted runtime. No mod capability was removed. Custom dimension/render mods can coordinate with these systems as with existing engine systems.
- Maintain `runtime/world-atmosphere.js` using **`node tools/sync-world-atmosphere.cjs`**; `--check` verifies exact standalone-page parity. Actor lighting/chat edits still use `sync-game-features.cjs`. The normal game remains a single HTML page with no required build step.

## Verification

`tests/world-atmosphere.test.cjs` exercises all seven mob types in four movement directions with deliberately opposing AI yaw; GPU-rendered sun/eight moon phases; actual localized fog ray integration; biome-specific region seeding; depth darkening; finite moving wind and ripple expiry; thunder timing/pause/dimension suppression; all new biome IDs/trees/ocean cave water; flooded wreck generation; structure-off behavior; two-half bed crafting/placement/interaction/drops; all bed orientations; safe spawn/wake/cancellation; the touch Leave bed button; reduced-motion and save-weather validation; death variants and actual shader compilation. Existing tests continue to exercise all 22 structure builders, rarity, worker terrain/mesh parity, GPU fallbacks, saves and independent mods.

Run `node --test --test-concurrency=1 tests/*.test.cjs` with the repository's existing browser-test dependencies. Software Chromium is not physical iOS/Android certification; dense forests, large distance and High/Ultra graphics still have real CPU/GPU costs. No universal FPS or AAA-quality claim is made.

### Shipping verification

Full sequential software-Chromium regression: **193/193 passed**, zero failures, **325.24 seconds**. The final suite includes 15 checks in the new world-atmosphere test file (14 subtests plus the parent suite). Exact source/HTML parity passes for core compute, extension runtime, game features, world atmosphere and all embedded example templates. The optional offline archive is CRC-checked and its game HTML is verified byte-for-byte against the built standalone edition.
