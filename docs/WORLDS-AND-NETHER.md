# World library, interface & native Nether

This is a **base-game upgrade**. No mod ZIP is needed. Existing worlds, equipment, resource packs and explicitly approved mods keep their existing formats.

## Your worlds

The title screen is now a responsive world library with search and **Play / Rename / Export / Delete** on each saved world. Deleting requires confirmation; **Escape** cancels and keyboard focus stays within the confirmation. Names are displayed as text, never interpreted as HTML. Continue playing opens the most recently updated save. Pause → **Save & return to worlds** saves before leaving; a failed save keeps you in the game so you can export instead.

Choose the single **+ New world** action above the library to open a separate setup screen, then set:
- **World name** (up to 80 characters).
- **Seed**, or leave blank for a random seed.
- **Survival / Creative**.
- **Infinite / Flat**. Both stream additional chunks as you explore. Infinite keeps the existing biomes, caves and decoration. Flat is grass at Y 63, dirt underneath, stone and a bedrock floor, without generated caves, trees or structures. It is a building canvas rather than a balanced survival resource challenge.
- View distance; higher values cost more memory and rendering time.

**Launch world →** starts the configured world. **Cancel**, **Back to worlds**, the Play navigation item or Escape returns to the library without creating anything; unfinished settings remain available for this page session. The setup form is not displayed on the home screen. **Packs** has its own view for resource-pack uploads; Mods and Settings retain their dedicated panels. The desktop navigation rail becomes a compact top navigation on phones.

Worlds are saved independently in this browser's IndexedDB. A metadata entry and its compressed world payload are written in one transaction. The latest save is also mirrored to the old localStorage recovery key when space allows. Browser unload uses a best-effort synchronous recovery snapshot; next startup reconciles a newer recovery snapshot into the library. The old single-world save migrates to **Recovered world** without being deleted. Legacy worlds without terrain metadata remain Infinite.

**Import world** accepts the existing world JSON exports, assigning a fresh identity so importing a backup does not overwrite its original. Library Export includes all saved dimensions. Export is a snapshot of the saved world; while playing, Pause → Export JSON includes current unsaved changes. Keep matching mod ZIPs with modded saves: importing a world never approves executable code.

These are **local browser saves, not cloud storage**. Changing browsers, clearing site data or losing browser storage can remove worlds. Export backups regularly. When IndexedDB is denied, the UI explicitly warns that the library is session-only; gameplay and exports still work, and localStorage can retain the latest recovery save if permitted. Do not assume multiple session-only worlds will survive closing the page. Quota/transaction failures do not silently count as successful durable saves.

## Build an actual Nether portal

1. Build an upright **obsidian frame**, at least **4 blocks wide × 5 blocks high outside**. Leave **2 × 3 empty blocks inside**. The four outer corners are optional. Frames can face either horizontal axis.
2. Hold **flint and steel**. Aim at the top of the bottom frame block inside the opening and **right-click / Use**. The violet animated portal appears and the tool takes durability damage. Missing edges, filled interiors and non-obsidian frames do not activate.
3. Walk into the opening and remain there for about a second in Survival (a quarter-second in Creative). Step out first if you have just arrived; this prevents automatic bouncing between dimensions.
4. A native, editable Nether loads: deterministic netherrack caverns, bedrock floor/ceiling, lava below Y 39, ceiling glowstone, red fog, dim ambient light, no sun/rain and native zombie/skeleton spawning. The entry clearing and return frame are above lava.
5. Step into the violet frame there to return to the overworld. If the frame is destroyed or you get lost, **Pause → Return to Overworld** is available from anywhere in the Nether.

Mining, building, current inventory, equipment and survival state travel with you. Nether terrain edits, dimension-local native mobs, active dimension and portal records are saved. Saving/reloading in the Nether resumes there. Breaking an edge or obstructing an opening deactivates that portal; repair and ignite it again. Removing a distant frame is checked once its chunks are loaded. Portal visuals are disposed/recreated on world transitions rather than leaking meshes.

This is a playable first Nether, **not full Minecraft dimension parity**: entries share one supported Nether arrival area and a recorded overworld return location, rather than implementing 8:1 coordinate linking. Portal interiors are animated violet surfaces, not live views of another dimension (Nexus remains the separate same-world see-through portal mod). Nether-specific species, fortresses, bosses and the End are not implemented. Only the active dimension is simulated.

## Interface and sound

The world library, pause/settings/inventory panels, hotbar, tooltips and touch buttons share a charcoal/grass-green game palette, compact beveled controls and responsive spacing. The launcher adds local inline voxel-landscape art, clear navigation, a Continue action and a focused world library; it does not download artwork or change saved worlds. Panels enter gently and buttons give brief interaction feedback. OS **reduced-motion** preference disables UI transitions/animations. No downloaded fonts, images, audio or new runtime dependencies are required.

Hover/focus/click feedback uses the existing procedural audio graph and browser gesture permission, bounded by the existing voice budget. **Settings → Interface sounds** disables UI sounds independently; master/effects volume still apply. Full-screen backdrop blur was deliberately avoided after multi-context software-WebGL regression testing showed it could stall navigation.

### Game-like browser controls

The game suppresses page text selection/copy/cut outside editable fields, native image/link dragging, context/long-press callouts, double-click text selection and common page-zoom shortcuts/gestures. Viewport hints, touch-action rules, Safari gesture guards, Ctrl/Command-wheel and keyboard handlers cover browser-provided defaults without blocking gameplay multi-touch. Touch text fields use at least 16px type to avoid automatic iOS focus zoom. World-name/seed fields still support editing and keyboard select/copy/paste, menu panels still scroll with one finger, and ZIP/file inputs and file drops remain functional. Mod source/guide panels follow the same non-selectable game UI convention.

Browser toolbar zoom, OS accessibility magnification and browser settings which override zoom restrictions cannot be controlled reliably by a webpage; this is not a kiosk/browser lockdown. `tests/browser-shell.test.cjs` checks cancelled browser defaults, editable-field exceptions, native touch menu scrolling and a fixed visual-viewport scale during a real two-finger gesture. Physical iOS Safari remains unverified.

## Native entity improvements

- Living native mobs persist with species, position, health, heading and sheep color/shearing/regrowth state (up to 128 saved mobs).
- Cows/sheep follow wheat, pigs follow carrots and chickens follow wheat seeds held in either hand. They stop nearby and lose interest after food is put away; fleeing still takes priority.
- Hostile targeting requires line of sight, including melee attacks; walls block attacks.
- Grounded mobs use bounded lateral steering when a blocked route cannot be auto-jumped. This complements the tested full-block jump arcs and existing swimming/turning animation; it is **not** a global pathfinder or a promise of perfect navigation around every structure.
- The Nether suppresses ordinary sunlight burn and uses its own native spawning branch. No extra species or imported AI code is implied.

## Verification

`tests/launcher.test.cjs` checks a single home-screen creation entry, mutually exclusive library/setup/Packs views, cancellation/back/Escape without creating worlds, mode/type hints, keyboard file-picker access, Mods/Settings return and desktop/portrait/landscape fits.

`tests/worlds.test.cjs` exercises real browser UI creation, two independent saves, rename/search/HTML-safe names/export/delete, reload, import-as-copy, old-save migration and IndexedDB/Worker denial. It checks actual flat worker terrain, both portal orientations through flint-and-steel use, invalid/broken frames, dwell-triggered travel, Nether terrain/return-frame validity, save/load while inside, equipment/world identity retention, overworld edits on return, food following and wall-blocked melee. Shared flat/Nether terrain outputs are compared with direct cooperative execution; malformed metadata/portals/mobs/null saves are rejected. Mobile portrait/landscape panels, reduced-motion CSS, disabled UI audio and shader/page errors are covered.

The full suite also retains the previous equipment/jump/swimming, runtime, worker, resource-pack, ZIP-importer, Pocket Realm, live Nexus portal/gun and Odyssey Moon landing/EVA regressions. Headless software Chromium checks behavior and pixels, not real-device FPS, physical mobile Safari or prolonged storage/memory soak. Back up saves before upgrading.

## Mobile layout / world-feature / living-pose update

See [Controls and living worlds](CONTROLS-AND-LIVING-WORLDS.md) for the independent drag/resize editor, persistent per-world creation switches, fourteen rare structure types and native animation/AI follow-up. Full sequential regression after this update: **120/120 passed** in software Chromium.
