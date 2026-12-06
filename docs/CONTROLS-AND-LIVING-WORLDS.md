# Mobile controls and living worlds

This is a base-game update. No mod import or build step is required. Back up worlds before upgrading.

## Edit your touch controls

1. Open **Settings → Controls & camera → Edit mobile control layout**.
2. Drag the joystick or any individual button to move it. Select a control directly or from the **Control** list, then adjust **Size**. This includes Mine, Use, Jump, Down, Sprint, Drop, Off Use, Bag, View and Menu.
3. Choose **Save layout** to apply and keep the changes. **Cancel** (or Escape) discards the entire editing session. **Reset** restores the current orientation's draft defaults; Save commits that reset.

Portrait and landscape are separate profiles. Rotate while editing to adjust both before saving. Layout positions use normalized viewport coordinates and are clamped to an 8px inset; control hit areas are at least 44px and sizes are bounded to the screen. Controls may intentionally overlap if you place them that way. The central editor toolbar stays available; use the control list to select an obscured control. Keyboard users can focus a preview control and use arrows to move it (Shift for larger steps).

Saved layouts belong to this browser/site, not to a world export. Storage key: `voxelcraft_touch_layout_v1`. A storage failure stays visible without claiming the layout was saved. Settings' **Reset touch layout & sensitivity** clears both custom profiles and restores the default cluster settings. The older size/inset/offset sliders affect default layouts, not individually customized profiles.

Editing pauses gameplay and uses preview controls, not live mining/movement buttons. The actual customized controls still feed the original multitouch movement, look and interaction paths. The launcher and editable-field/browser-shell protections are retained.

## Choose world rules

The existing **New world → setup → Launch world** flow now includes:

- **Generate structures**: enables rare seeded overworld discoveries in newly generated chunks.
- **Disable hostiles**: checked disables native dungeon/mineshaft encounters and removes existing native hostile mobs. Passive animals are unaffected. Ambient night/dark-cave and Nether hostile spawning have been removed. Explicit trusted mod/entity APIs remain available; traps and primed TNT are environmental hazards. See [the current dungeon guide](DUNGEONS-AND-HOSTILES.md).

Structures default on; **Disable hostiles** defaults unchecked (encounters enabled). Rules are stored in `worldInfo.rules` as boolean `structures` and `hostiles` fields and survive library save/load, export/import and dimension travel. Old saves without rules retain enabled defaults. Existing generated chunks are not regenerated or stripped of old structures; there is no retroactive migration and modified chunks are protected. Settings now has the current-world hostile toggle. This is a spawning switch, not a complete difficulty-mode system.

## Rare discoveries

Fourteen types are available:

- Dungeon with spawner and loot
- Ruined portal
- Cabin with utility blocks
- Wooden watchtower
- Well
- Wool shelter camp
- Mossy standing-stone circle
- Stone shrine
- Sandstone obelisk
- Roadside-style waystation
- Buried stone cellar
- Small abandoned mine gallery
- Ruined arch
- Overgrown loot cache

The regional selector considers one site per **12 × 12 chunk** region, with a **72% regional chance**: about one candidate per 200 chunks before terrain rejection. Sites avoid the immediate origin clearing. Surface builds reject submerged, very high or steep ground; underground builds remain below the surface. New builds use bounded footprints inside their owning chunks, deterministic loot and validated native blocks. Natural decoration and existing dungeon/portal builders remain native; these are compact discoveries, not full villages, fortresses, strongholds or a large connected mineshaft network. Flat worlds can also contain enabled discoveries away from the origin.

The seed and chunk coordinates determine the candidate and build. No extra random per-frame work or new runtime libraries are introduced. Worker/cooperative base terrain still completes through the same main-thread native decoration path, where world rules apply.

## Poses and attention

- Zombie reach and skeleton bow poses point forward instead of behind the character. Player reach/offhand and swim motion use the same forward convention; backward walking reverses stride phase.
- Heads pivot from the neck rather than the middle of the skull, with local offsets for attached head armor/horns. Body/head turning, gait speed, limb transitions and breathing remain blended.
- Passive animals have short curiosity glances with cooldowns instead of permanent close-range tracking, plus wandering, pausing and grazing. Food following still takes priority when appropriate; frightened animals still flee.
- Hostiles remember the last visible target briefly and investigate that position when sight is lost instead of tracking continuously through walls. Attacks still require line of sight.
- Steering adds bounded look-ahead collision/steep-drop/lava avoidance and occasional loose herd rejoining. It is local steering, **not** a global pathfinder, a navigation mesh or human-level intelligence. No new species are added.

`engine:ControlLayout` and `engine:Structures` are discoverable through the existing trusted runtime system registry. Existing mods, equipment, portals and dimension behavior are preserved; trusted same-realm mods may deliberately override engine behavior.

## Verification

Full sequential run: **120/120 passed** (about 348 seconds in the development environment), including the existing gameplay, mobile, launcher, worlds/Nether, worker/fallback, importer, Nexus and Odyssey suites.

`tests/controls-worlds-ai.test.cjs` adds real pointer drag/resize, independent control scales, save/reload, orientation profiles, cancel/reset, actual customized joystick/Mine touch input, world-creation checkboxes, disabled/enabled spawners, disabled Nether spawning, saved rules, malformed/legacy rules, all fourteen builders' block/loot validity, deterministic site/build checks and rarity sampling. It also checks forward reach/neck pivots, grazing/finite curiosity and hostile last-seen memory without wall attacks. Screenshot artifacts stay in ignored `.cache/`.

These tests use headless Chromium/software WebGL. Physical iOS/Android ergonomics, hardware frame rates, long play sessions and every possible third-party mod combination have not been certified.
