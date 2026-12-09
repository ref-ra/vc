# Voxelcraft

A single-player voxel sandbox for exploring, crafting and building, running in the browser from **one HTML file**. No build step, no bundler, no server required: open `index.html` and play.

![Voxelcraft forest with procedural textures](docs/screenshot.png)

Built with [Three.js](https://threejs.org/) (r128) and [JSZip](https://stuk.github.io/jszip/), both loaded from cdnjs. The engine, including noise, meshing, lighting, physics, textures and UI, ships inside `index.html`; maintained runtime modules are embedded in that standalone page.

## Latest upgrade

**Expedition polish — ocean movement first:** fish, turtles and jellyfish now choose swept three-dimensional routes, complete meaningful dives/ascents, escape vertically in narrow shafts and spawn around a diver's depth using actual water columns. Articulated wildlife, craftable rechargeable air canisters, held cinder lanterns and mariner rations accompany a survival diving HUD, bounded underwater/Nether motes, smoother Life actors and new Nether obsidian/glowstone/gold regions. Existing saved chunks stay intact; local navigation and device-testing limits are explicit. [Recipes, controls, compatibility and verification](docs/EXPEDITION-POLISH.md). Full regression sweep **414/414**, final affected checks **44/44**, packaged offline feature checks **16/16**. Build the full offline game: `node tools/package-expedition.cjs` (not a mod ZIP).

**World-owned mods & Packs library:** select/review mods during world creation or **Edit mods** on each saved world; imported code no longer starts globally. Packs stays and now has **Built-in mods**, **Imported**, and **Templates** shelves. Import/delete ZIPs in the local library; map ZIP export includes available matching mods. Imported maps become reusable templates: **Create** makes independent saved-world copies, including native custom entities/dimensions. Missing providers are reported, never silently stripped. [Controls, data safety, map format and limits](docs/WORLD-PACKS.md). **399/399 full regression checks passed**, plus the network-blocked offline smoke. Offline distribution: `node tools/package-world-packs.cjs` (not a mod ZIP).

**Life Towns & living factions:** twelve seeded town layouts and twelve independent bandit outposts, persistent global/local reputation and Heroic/Black Knight reactions, six real events with staged raids, physical guards/traders/Rocky Golems, and rare friendly Ragers with timed taming, saved ownership, follow/stay and desktop/touch riding. **Packs → Coordinates** now enables X/Y/Z under the day/time (not in Settings); the old TRAIL waypoint label is clarified as WAYPOINT. Local collision/pathfinding and frozen distant events reuse native saves/dimensions/combat. [Controls, consequences, API, verification and explicit limits](docs/LIFE-TOWNS.md). **384 regression checks covered**, with one Chromium-startup-only retry in the final sweep. Build the standalone offline game with `node tools/package-life-towns.cjs`; this is **not a mod ZIP**.

**Waterways & navigation:** live Packs coordinates with Copy, `/tp` numeric/relative travel and direct structure teleporting; a craftable live day/night clock; oak/birch/spruce boats; a solid 3D fishing rod with bow-style hold/zoom/release casting, a touch-ready skill game and rare treasure; eight fish variants plus turtles, crabs and jellyfish with volumetric swimming. Liquids can no longer be mined (buckets still work). Native saves, dimensions and lighting are reused. [Controls, recipes, compatibility and verification](docs/WATERWAYS-AND-NAVIGATION.md). Follow-up regression: **360 checks covered**, with one browser-startup retry in the final sweep. Offline distribution: `node tools/package-waterways.cjs` (extract and open the HTML; not a mod ZIP).

**Dungeons & redesigned hostiles:** **Disable hostiles** replaces the old spawning checkbox; native enemies now spawn only at dungeon/mineshaft encounter anchors, not at night, in caves or in the Nether. Large connected themed dungeons and two-level mines add navigable return stairs, loot and warning spike plates. Walking Dead and Curse Bone have body/weapon variants; TNT Miners carry real 3D charges with animated ignition and a committed escape window. Native tools/shields are solid geometry, and crouching bends forward. [Controls, behavior, saves and limits](docs/DUNGEONS-AND-HOSTILES.md). Build the standalone offline native game with `node tools/package-dungeons.cjs`; this is **not a mod ZIP**.

**Fieldcraft — clarity, feedback and save confidence:** the first increment of a code-audited quality programme, not a completed AAA rewrite. Bag/inventory now includes a searchable **Field guide · recipes** backed by the real crafting/smelting tables, with station requirements and accurate ingredient ownership. Native block/tool hints explain silent no-drop cases; bounded pickup/craft receipts and soft cues confirm actual transactions. Keyboard inventory works alongside touch/mouse, tooltips stay on screen, debug-off hides telemetry, and save serialization failures are contained with honest persistent status. No mod, new dependency, progression gates or save migration required. [Player guide and technical limits](docs/FIELDCRAFT-UPDATE.md) · [Full audit, creative direction and ranked roadmap](docs/QUALITY-AUDIT.md). Initial full regression: **275/275**; final affected suites: **31/31**. See the update notes for the later full-run reload timeout and verification limits.


**Exploration streaming + 30-chunk horizon:** all view-distance controls now support **2–30**, fog follows the selected terrain edge, nearby generation cannot be blocked behind one delayed job, and bounded **4/8/16-block surface LOD** fills the distant overworld without allocating full simulation chunks everywhere. Nearby blocks retain native detail, lighting, collisions and saves. **Settings → Graphics → Distant terrain LOD** is a saved on/off choice; enabled LOD now places an immediate coarse safety surface in newly exposed areas while accurate terrain refines. Disabling it uses full-native terrain at the selected range and costs more memory. [Implementation, measurements and limits](docs/VIEW-DISTANCE-AND-LOD.md). Verified by **238/238** sequential regression checks.

**Landscape and combat refinement:** spam-resistant melee recovery, local fog extending down shafts (including empty-space sky), broader tapered mountain ranges/valleys, full-footprint biome/support/clearance checks for natural structures, supported seabed rocks and generated/runtime water–lava cooling. Mountains stay within the native 128-block upper terrain model. [Behavior, compatibility and limits](docs/WORLD-ATMOSPHERE-UPDATE.md#landscape-and-combat-refinement). Verified by **223/223** sequential regression checks.

**Wilder worlds:** corrected mob body/travel alignment; redesigned sun and eight moon phases; thunder fronts with delayed rumble; curved wind trails; localized biome-colored mist; darker deep oceans and submerged caves; four new biome variants with branched trees/ground variation; **22 rare discovery types**, including wrecks, abandoned hamlets and towers; craftable two-block beds with a cancellable sleep/wake sequence; surface rain ripples, procedural ambience and cause-dependent death/spawn effects. No mod required. [Controls, implementation, save behavior and honest scope](docs/WORLD-ATMOSPHERE-UPDATE.md). The ocean/rest refinement adds smaller square celestials, sky-safe underwater streaming, moderate shelf seas plus rare real negative-Y Mariana trenches, gradual darkness after 1,000 blocks without fading torch contribution, **Lay down / Sleep** (night or rain), softer slow snow, occasional long wind trails and independent rare floor mist. [Depth/storage limits and backup advice](docs/WORLD-ATMOSPHERE-UPDATE.md#compatibility-limits-and-maintenance). The earlier ocean/rest release passed **209/209** sequential regression checks.

**View-radius visibility, compact swimming and coherent darkness:** terrain is now premeshed in a hidden one-chunk ring and revealed automatically when it enters view. A bounded first-visibility recovery path covers the whole visible radius. Swimming changes the real collision height to 0.6 blocks, fits one-block passages, and restores standing only with clearance; compact stance survives saves. Unsupported snow layers fall. Slope-aware, texel-stabilized shadows and corrected voxel-driven actor/cloud lighting address stripes and glowing in darkness. [Implementation, checks and performance limits](docs/RADIUS-SWIMMING-AND-LIGHTING.md). Verified by **178/178** sequential regression checks.

**Darkness, chat and built-in Packs:** actor/player/hand sky lighting is now occluded by voxel lighting, with local block and held-torch light preserved. **Chat** (touch button, `T`, `Enter`, `/`, or pause menu) supports local messages and time/weather commands. **Packs** offers five real GLSL styles and two ready-to-use tools: a saved waypoint compass and a block ruler. Texture ZIP uploads now live in **Mods**, separately from executable mod ZIPs. Nearby first-visibility streaming has a bounded native-mesher recovery path. [Controls, implementation and limits](docs/CHAT-PACKS-AND-LIGHTING.md). Verified by **161/161** sequential regression checks.

**Streaming, hands and weather repair:** completed chunks publish without waiting behind lighting, initial-light work is reduced, first-visible meshes skip compute calibration, and loading no longer runs expensive graphics passes. Smaller first-person hands/items; High/Ultra have shaded cloud thickness at distinct altitudes; storms gather before wind-slanted rain begins. [Changes, measurements and limits](docs/STREAMING-AND-WEATHER.md). Verified by 154/154 sequential regression checks.

**Core performance integration — no mod required:** native chunk normal/bounds preparation and save RLE now have built-in C++/WASM backends in the existing worker pool, with measured per-workload selection and JS fallback. This is automatic; the optional Worker Lab is not required. Selected kernels are faster in local measurements, but complete chunk timing is roughly unchanged: no FPS gain is claimed. [Implementation, measurements and limits](docs/CORE-COMPUTE.md). Verified with 145/145 sequential regression checks plus an 8/8 focused memory-cap/core pass.

**Multi-language runtime foundation:** managed adapters, precompiled **C/C++ WebAssembly**, optional modular ES6 glue, bounded worker execution, owned binary resources and one DTO bridge into the existing Core APIs. JavaScript still coordinates the game. [Architecture, usage and compatibility](docs/EXTENSION-RUNTIME.md) · [C++ Worker Lab example](examples/wasm-compute/README.md). No compiler is needed to execute the supplied binary; Python/Lua and pthreads are not bundled.

**Mobile layout editor:** Settings → Controls & camera → Edit mobile control layout. Move and resize the joystick and individual buttons; save separate portrait/landscape profiles, cancel, or reset. **World features:** choose rare structure generation and **Disable hostiles** when creating a world; the same hostile toggle is available for the current world in Settings. Fourteen seeded discovery types and smoother forward-facing player/mob poses, neck pivots, brief curiosity, grazing and lost-target investigation are now built in. See [layout, world rules and living-world notes](docs/CONTROLS-AND-LIVING-WORLDS.md).

The base game now includes a **launcher-style home screen** with charcoal/grass-green game UI, one **New world → setup → Launch world** flow, separate Packs view and a searchable world library, optional interface sounds, named multiple saves, **Flat / Infinite** creation, native **obsidian + flint-and-steel Nether portals**, saved Nether terrain/return travel and richer persistent mob behavior. Create, search, rename, export and delete worlds from the title screen. Build a 4 × 5 obsidian frame with a 2 × 3 empty opening, ignite its inside base, then step in. Pause offers an emergency Nether return.

See **[worlds, Nether, UI, entity improvements, storage/backups and limitations](docs/WORLDS-AND-NETHER.md)**. No mod import is required. Saves remain local to your browser; export backups before clearing site data. This first Nether uses native existing hostile species and a shared safe arrival area, not full Minecraft feature parity.


The base game now has **smooth block-climbing jump arcs, independent smoothly turning heads/bodies, blended player animations and improved swimming**, plus **four armor slots and an unrestricted offhand**. Equip craftable leather/golden/iron/diamond armor, see it on your character and inventory preview, and use **X** to swap hands or **V / Off Use** to use your offhand. An offhand torch lights the world while your main-hand pickaxe mines. Equipment has protection/durability, save/load, dimension travel and death drops; legacy saves load empty equipment slots. Smooth auto-jump can be disabled in Settings or bypassed by sneaking. No new mod import is required.

See **[gameplay controls, equipment, save migration, implementation and verification](docs/GAMEPLAY-NOTES.md)**. Back up worlds before upgrading; lighting respects the existing quality settings. This is a base-game update, not a promise of exact Minecraft combat formulas or perfect performance on every device.

### Runtime and earlier foundations

The latest increment adds a live **`window.VoxelRuntime`**: discoverable systems/resources/classes, dynamic inheritance/interfaces/behavior components, explicitly approved trusted-mod lifecycle, real custom-entity physics/render/animation/interaction hooks, worker-backed dimensions and versioned extension persistence. It also supplies explicit data/handle bindings, owned UI/resources and transport adapters—without replacing the existing engine or requiring a new runtime dependency.

Start with **[APIs.md](APIs.md)** for actual contracts, approval/security limits, supported integrations and remaining gaps. [TypeScript declarations](types/runtime.d.ts) and an [executable beacon/portal/dimension example](examples/runtime-mod.mjs) are included. Same-realm mods are trusted code, not a sandbox; recursive portal views, simultaneous dimension simulation, automatic native-language sharing and a multiplayer backend are not claimed.

The preceding **bounded shared Web Worker pool** handles base terrain, chunk geometry/normals and save/load preparation, with priority/proximity scheduling, cancellation, revision checks, recovery and a cooperative no-worker fallback. Player controls, immediate collision, rendering and urgent edits stay on main.

See [worker architecture/API and browser limits](docs/WORKER-API.md), the [audit/plan](docs/WORKER-PLAN.md), and [next foundation improvements](docs/FOUNDATIONS.md). **F3** includes worker diagnostics; `EngineWorkers.snapshot()` exposes details.

The existing engine now includes anchored vegetation wind, rain wetness, transparent reflective/refractive glass, layered clouds, atmospheric fog, actual held-item lighting, independent emission, enhanced water and optional bloom. The follow-up also fixes edit-remesh starvation/ghost-block paths and shared item UV/geometry/attachment errors across the original 155 built-in items. Existing presets, grading uploads, gameplay and saves remain intact. No additional runtime libraries or build step.

See **[environmental features, correctness fixes, APIs, verification and limitations](docs/ENVIRONMENT-NOTES.md)**, the [environment implementation plan](docs/ENVIRONMENT-PLAN.md), and [earlier upgrade notes](docs/UPGRADE-NOTES.md) and the [initial engine audit / plan](docs/UPGRADE-PLAN.md).

## Run it

- **Simplest:** double-click `index.html`. Chrome, Edge and Firefox all work.
- **With a resource pack that loads automatically:** serve the folder over HTTP and drop a pack next to the page as `resourcepack.zip`:

  ```bash
  python3 -m http.server 8765
  # then open http://127.0.0.1:8765/index.html
  ```

  Texture ZIPs can also be loaded from **Mods → Texture packs** at any time, including when the file is opened directly from disk. The pause menu links there; **Packs** contains Original, Retro dusk, Nostalgic light and Graphite visual styles; small measuring/waypoint utilities now live in Chat.

### Optional offline edition

The normal page retains its Three.js/JSZip CDN dependencies. Distributors can run `node tools/package-offline.cjs` with exact local `three@0.128.0` and `jszip@3.10.1` packages to generate `releases/voxelcraft-offline.html` and license notices. Both main libraries and **worker save compression** are embedded, so that edition does not need a CDN. Players simply open the generated HTML. Optional resource packs/mod URLs are not automatically cached; export saves before changing launch URLs/origins. See [offline limitations](docs/EXTENSION-RUNTIME.md#compatibility-and-offline-distribution).

## Mods — import a ZIP, no console needed

Open **Packs → Imported** to import/manage mod ZIPs. Choose them separately in **Create world → World mods** or **Edit mods** on a saved-world card, then **Review & add to world** and launch/play. Import/approval alone never runs code. **Download starter ZIP** provides an animated beacon/portal/pocket-realm example. Packs → Templates imports map JSON/ZIPs; Create makes an independent world copy.

Packages contain `mod.json` plus CommonJS JavaScript and optional local modules/assets. The full runtime API is available, including `permissions:["*"]`; the importer does not replace it with a limited scripting language. Installed ZIPs persist in IndexedDB when available; session-only importing still works without storage/WebCrypto. Remembered exact-ZIP approval stores trust only, never global startup; `?mods-off` blocks modded world launches. Same-realm JavaScript remains explicitly trusted, not sandboxed.

See **[the ZIP format and complete authoring/safety guide](docs/MOD-FORMAT.md)**, [manifest schema](docs/mod.schema.json), [starter source](examples/starter-mod/README.md), and [runtime APIs](APIs.md). Mods and Minecraft texture/resource packs have separate importers. Keep matching mod ZIPs with world backups; disabling active dimensions requires returning to the overworld and explicitly handling saved realm data.

## Looking Glass — inventory portal gun & full-body mirrors

A separate, importable mod: **`voxelcraft-portal-gun-mirrors-1.0.0.zip`**. Import it through **Mods → Import mod ZIPs → Review & enable**, then start/resume your world. No replacement game build is required. Disable Nexus or another conflicting interaction mod first.

The starter kit adds a real **Portal Gun** and four **Mirror Blocks** to empty inventory slots. Creative also lists the gun under **Tools**, and mirrors under **Blocks**. Select the gun: **Mine / left click / B = blue**, **Use / right click / N = orange**. Both portals show live destination views; walk into their bright faces to travel. Select a mirror: **Use** places a solid full-body planar mirror, **Mine** picks it up. It reflects your actual face, body, armor and held item even in first person. Touch buttons included.

[Player/install/save guide](examples/looking-glass-mod/HOW-TO-PLAY.md) · [Source and rendering architecture](examples/looking-glass-mod/README.md). Build the standalone ZIP with `node tools/package-looking-glass.cjs`. Portals are upright, same-active-dimension and nonrecursive; mirrors are capped at four placed/two visible reflection updates per frame. Keep the matching enabled mod with your world backups. This does not replace Nexus's rifles/targets or add multiplayer.

## Nexus — live portals & guns

Choose **Mods → Download Nexus ZIP · Portals & Guns**, import that ZIP, then **Review & enable**. Close Mods and start/resume the game. **Walk through the bright side** of cyan/orange windows—no interaction click. The windows show the actual other location in the same overworld, not an inactive dimension. **V** equips/holsters, hold left-click / Mine to fire, **B** switches rifle/scattergun, **X** reloads, **P** moves the pair to safe nearby flat ground. Touch buttons, practice targets, terrain-occluded shots and one-hop portal bullets are included.

See the [Nexus player guide](examples/nexus-mod/HOW-TO-PLAY.md) for controls, placement, save and rendering limitations. This is separate from the original [Pocket Realm guide](examples/starter-mod/HOW-TO-PLAY.md): Pocket Realms still uses right-click / Use on its purple ring. Installed cards have **Read guide**, which never enables code. Neither example needs obsidian or flint & steel.

## Cubic Planet — six-face playable foundation

A separate native mod in **[examples/cubic-planet-mod/](examples/cubic-planet-mod/README.md)**. Build its importable ZIP with `node tools/package-cubic-planet.cjs`, then import/review/enable in Mods and use **◈ Cubic Planet · P**. One connected editable voxel cube has six traversable faces, rounded-edge gravity/camera transport, 3D section streaming, gravity-oriented block textures, a blue sky/sun/clouds with a gradual high-altitude fade to space, readable face lighting, one-block-clearing jumps, custom terrain/climate, configuration/presets, surface-band pre-generation, save/load and return to the untouched source world. No engine replacement or Java dependencies.

**Version 0.1.0 is not complete Cubism 0.2.0 parity.** Shaped blocks, native machines/redstone, full fluid/light simulation, vehicles, Budding Bedrock and multiplayer remain unsupported. Read the [player guide](examples/cubic-planet-mod/HOW-TO-PLAY.md) and [feature/limitation matrix](examples/cubic-planet-mod/COMPATIBILITY.md) before using a valuable world. This ZIP is packaged separately, not embedded in the launcher's bundled example downloads.

## Odyssey — Moon landing & EVA

The third independent example: **Mods → Download Odyssey ZIP · Rocket to Moon**. Import, review & enable, then start/resume the overworld. **J** spawns a rocket, **K** boards nearby, **L** starts a ten-second countdown and **C** cycles cameras. Ride accelerating lift-off, the Earth reveal, staging and powered lunar descent. At TOUCHDOWN, **K / Step onto Moon** enters an actual explorable, editable, saved lunar dimension. **O / Return to Earth** brings you home from anywhere on the Moon. Touch buttons, low-gravity jumps, a return lander/flag and four collectible survey samples are included.

The glazed first-person cockpit now hides the opaque exterior hull and shows outside scenery, with drag-to-look. Vibration builds during the final countdown seconds; Calm motion disables it. The roughly 130-second guided flight is stylized, not exact orbital physics or a spherical reconstruction of your world. Flight saves stay safely at the pad; EVA saves preserve the actual Moon, edits, samples, player position and Earth snapshot. To update an already installed Odyssey, back up and disable it, select Replace, import the NEW ZIP, and approve it again. See the [full player/update guide](examples/odyssey-mod/HOW-TO-PLAY.md) and [source overview](examples/odyssey-mod/README.md).

## Features

**World**
- Chunked voxel world (16x128x16 chunks), streamed around the player, configurable render distance.
- Greedy meshing with per-face culling, ambient occlusion and smooth lighting, drawn with a custom atlas shader.
- Procedural terrain from inline simplex noise: ten biomes (plains, forest, birch forest, desert, mountains, snowy tundra, taiga, beach, ocean, deep ocean), rolling hills and ridged mountains, 3D-noise caves, ravines, depth-banded ore veins, bedrock, lava pools, oak/birch/spruce trees, flowers, tall grass, cacti, pumpkins.
- Rare seeded structures: dungeons, ruined portals, cabins, watchtowers, wells, camps, stone circles, shrines, obelisks, waystations, buried cellars, small abandoned mine galleries, arches and caches, plus large themed underworks and two-level mineshafts in fresh terrain.

**Lighting and environment**
- Separate sky-light and block-light propagation with incremental updates.
- Day/night cycle with sun, moon and stars; rain and snow by biome.
- Flowing water and lava (source/flow levels, infinite water, obsidian and cobblestone generation), fire spread, falling sand and gravel.

**Gameplay**
- Survival and creative modes (`G` to switch). Health, hunger, drowning, fire, lava and fall damage, respawn.
- Mining with break-progress cracks, tool tiers and durability, block drops that bob and are picked up on contact.
- Full inventory with 2x2 crafting, crafting table (3x3, 60+ recipes), furnace (fuel, smelting, cooking), chests, doors, ladders, torches, buckets, hoes and farming with crop growth stages.
- Redstone basics: wire with signal falloff, redstone torches, levers, redstone lamps, doors, TNT.
- Passive mobs (pig, cow, sheep, chicken; sheep can be sheared) and hostile mobs (zombie, skeleton, creeper) that spawn in darkness, chase, shoot or explode, and burn in daylight. Melee and bow combat with knockback.
- Autosave to localStorage (deflated), plus JSON export and import. Worlds are reproducible from their seed.

**Mobile and adaptive performance**
- Touch controls: analog movement stick, swipe-to-look, hold-to-mine/use, jump, sneak/descend, sprint, drop, inventory and pause buttons. Multiple fingers can move, look and act together; pointer cancellation, pause and focus loss clear held inputs.
- Tap hotbar slots to select items. Tap inventory slots to move stacks; enable **Split / place one** for right-click-style actions. Use **Close** to return to play.
- Menus and inventory automatically fit portrait/landscape screens. The HUD scales separately from rendering; browser toolbar/keyboard changes and safe-area insets are handled.
- Phones/tablets with a coarse primary pointer start at render distance 3 and a maximum 1× device pixel ratio (desktop defaults remain distance 6 and up to 1.5×).
- **Auto render scale**, enabled by default in the pause menu, adjusts world resolution between 50–100% of that device cap based on sustained frame times, with slower recovery to avoid oscillation. UI stays sharp. Disable it to keep native capped resolution. Chunk work also receives a smaller budget on slow frames.
- Out-of-range chunk meshes are hidden, mobile precipitation uses fewer particles, static menu backgrounds refresh at up to 1 FPS, and hidden tabs skip simulation/rendering. These reduce work; actual FPS depends on device, world and resource pack.

**Resource packs**
- Loads standard Minecraft Java resource packs (`.zip`). Block and item textures are matched by vanilla file name; 16x, 32x and 64x packs are handled; animated textures use their first frame; OptiFine/MCPatcher assets and `.mcmeta` files are ignored; legacy (1.12) names are aliased.
- Anything a pack does not provide falls back to procedurally generated 16x16 pixel art, so the game is fully playable with zero external files.

## Controls

| Key | Action |
| --- | --- |
| `W A S D` / mouse | Move / look |
| `Space`, `Shift`, `Ctrl` | Jump or swim, sneak, sprint |
| Double-tap `Space` | Toggle flying (creative) |
| Left / right click | Mine or attack / place, use, eat |
| `1`-`9`, scroll | Select hotbar slot |
| `X`, `V` / touch offhand HUD, `Off Use` | Swap hands / use offhand |
| `E`, `Q`, `F` | Inventory, drop item, pick block (creative) |
| `F5` / touch `View` | First-person / third-person camera |
| `G`, `R`, `F3` | Toggle mode, toggle weather, debug overlay |
| `T`, `Enter`, `/` / touch `Chat` | Local chat / commands (`/time set day`, `/time set night`, `/weather rain`, `/weather clear`) |
| `Esc` | Pause menu, release the mouse |

### Touch controls

Use the **left stick** to move and **swipe the world** to aim the crosshair. Hold **Mine** to mine/attack or **Use** to place/interact/eat. **Jump** also swims upward; double-tap it to toggle creative flight. **Down** sneaks, swims down or flies downward. **Off Use** uses the offhand; tap its small **X HUD slot** to swap hands. Hold **Sprint** while moving forward. **Bag** opens inventory/crafting; **Chat** opens local messages/commands; **Menu** pauses. Landscape provides more room for the world, but portrait is supported too.

Right-click crafting tables, furnaces, chests, doors and levers to use them. Flint and steel ignites TNT.

## Code layout

`index.html` is organised as numbered systems, each under a `====` banner, so it can be read top to bottom:

1. Utilities (constants, seeded PRNG, simplex noise)
2. Block and item registries
3. Recipes
4. Procedural textures
5. Texture atlas and resource-pack loader
6. World storage and the block-change pipeline
7. Terrain generation
8. Lighting engine
9. Meshing (shader, greedy mesher, block models)
10. Chunk manager
11. Physics, input, player
12. Interaction (raycast, mining, placing, using)
13. Inventory and container screens
14. Entities (drops, arrows, TNT, particles, explosions)
15. Mobs
16. Simulation (fluids, fire, random ticks, redstone)
17. Sky and weather
18. HUD, persistence, menus
19. Bootstrap and main loop

The language-neutral extension runtime is maintained separately in `runtime/extensions/` and embedded under `EXTENSION_RUNTIME_BEGIN`; see `tools/sync-extension-runtime.cjs`. Runtime and ZIP-mod APIs remain alongside the native bootstrap.

Unfinished or simplified features are marked in the code with `// STUB:`; the full list is at the bottom of the script. Highlights of what is not there yet: the End, Nether fortresses/bosses/unique species, full villages and connected mineshaft networks (small galleries exist), villager trading, enchanting and brewing, redstone repeaters and pistons, mob textures from resource packs, recorded creature voices and music assets.

## Optional regression tests

The game still needs no build step. To run the browser suite on a Linux machine with Node 22+:

```bash
npm install --no-save --package-lock=false playwright-core@1.65.1 @sparticuz/chromium@158.0.0 three@0.128.0 jszip@3.10.1
node --test --test-concurrency=1 tests/*.test.cjs
```

The extension suite additionally covers managed C++/WASM worker calls, binary ownership, raw/modular factories, bridge operations, lifecycle failures/timeouts, isolated shared buffers, native ZIP wrapper cleanup and optional offline main/worker dependencies. The suites use headless Chromium with software WebGL and serve the existing CDN library versions from local npm packages during tests. They cover seeded world startup, touch/desktop controls, layouts, adaptive quality, block edits, physics, crafting, furnaces, saves, resource disposal, graphics/shader passes (including WebGL 1 fallback), camera collision and the audio graph. The worker suite uses real Blob Workers to check scheduling/cancellation/recovery/transfer ownership, shared-kernel parity, world/atlas/movement guards, legacy saves and Worker/SAB-unavailable phone fallback. The environmental suite additionally checks all item categories, boundary destruction, stale mesh rejection, attachment lighting, transparency/depth fallbacks and repeated GPU-target cleanup. The runtime suite exercises live class/system discovery, components/inheritance, custom entity collision/interaction/SkinnedMesh animation, dimension/portal persistence, trusted-mod cleanup, WASM/isolated-frame bindings, real transport data and failed-load recovery. The latest combined run passed **171 checks** in software Chromium, including the ZIP importer’s file-input/module/storage/archive/UI coverage, guide safety, and the Nexus example’s real GPU portal pixels/clipping, live updates, automatic traversal/blocked exits, native mob/target damage, bullet cover/portal mapping, reload/input/touch controls, persistence and cleanup. Odyssey adds deterministic acceleration/phase boundaries, real GPU launch/planet/camera frames, boarding/countdown, paused flight/survival/save safety, touch layouts, touchdown, forced-render-failure recovery and active-unload cleanup. The landing update additionally tests transparent-cockpit look/shake controls, real lunar terrain workers, EVA gravity, samples, active-dimension unload protection, Moon save/reload and Earth return. Gameplay checks additionally cover smooth traversal, body/head poses, swimming/bank exit, armor/equipment rules, torch-lit main-hand mining, offhand actions, migration, death drops and actual input bindings. The worlds/Nether suite additionally checks real world-library CRUD/import/migration, flat terrain and worker/fallback parity, physical obsidian-frame ignition, saved dimension travel and return, native mob persistence/food/line-of-sight, responsive panels and reduced-motion/audio settings. See [APIs.md](APIs.md) and the upgrade notes for the full verification scope. Set `CHROME_PATH` to use an existing compatible Chromium installation. On minimal Linux environments missing NSS/NSPR libraries, extract the package's bundled libraries first:

```bash
node -e "require('@sparticuz/chromium').inflate(require('path').resolve('node_modules/@sparticuz/chromium/bin/al2023.tar.br')).then(console.log)"
LD_LIBRARY_PATH=/tmp/al2023/lib node --test --test-concurrency=1 tests/*.test.cjs
```

## Third-party content

- Resource packs are **not** included. Most packs, including [New Default+](https://modrinth.com/resourcepack/new-default-plus), carry their own licenses; download them yourself and place the zip next to `index.html` as `resourcepack.zip` (it is git-ignored).
- Voxelcraft is an independent project. "Minecraft" is a trademark of Mojang Studios / Microsoft; this project is not affiliated with or endorsed by them.

## License

[MIT](LICENSE)

### Draw-and-release bow, visual styles and engineering design

Hold right-click / touch **Use** to draw a bow; release to shoot. Charge controls power, movement slows while drawing, and the FOV eases inward then returns. Item changes, menus, blur and cancelled touch gestures cancel safely. See [controls and exact scope](docs/DRAW-AND-LIGHT.md).

The old built-in Packs shelf has been replaced with reference-inspired **Retro dusk**, **Nostalgic light**, and **Graphite**, plus Original. Imported mods and texture ZIPs are preserved. **Workshop Engineering** is [designed here](docs/ENGINEERING-BLUEPRINT.md), not yet advertised as a working car/plane/farm pack.

### Rendering work reduction and backend direction

High/Ultra now request the existing scene-color/depth refraction pass only when the current view has a consumer. Dry views avoid an unnecessary scene render without lowering quality. F3 adds actual WebGL backend, resolution, native pass counts and bounded CPU render-call timings (not GPU timings). The existing Three.js/WebGL/mod pipeline is preserved; **this is not a WebGPU or library-version upgrade**. See [measured A/B result and modernization plan](docs/RENDERING-MODERNIZATION.md).

### Survival & combat

The native game now includes an attack-readiness HUD, a craftable directional shield, four building materials, carrot farming, six new foods, boars/rabbits/cave spiders and chicken egg laying. Recipes are discoverable through the inventory Field guide. Settings → **Rendering engine** offers actual Three.js Auto / WebGL2 / WebGL1 context selection with safe title-only restart; these are **not** different engine libraries or a WebGPU implementation. See [controls, recipes, behavior and compatibility](docs/SURVIVAL-AND-COMBAT.md). `node tools/package-survival.cjs` creates the optional standalone offline release.
