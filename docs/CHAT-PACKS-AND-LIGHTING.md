# Darkness, local chat, built-in Packs and first-visibility follow-up

## Player controls

- **Chat**: tap the mobile Chat button, click the desktop HUD button when the mouse is free, press **T / Enter**, or press **/** to start a command. With the desktop mouse captured, T is the easiest route; **Escape → Chat & commands** also works.
- Enter or Send posts a message; Escape / Back to game closes the dialog. Opening from gameplay pauses the world and resumes it on close. Opening from Pause returns to Pause. Typing does not move, mine, change items, toggle mode/weather or trigger ordinary gameplay shortcuts. Up/Down browses the last 50 submissions.
- This is **local single-player chat**, not multiplayer and not an AI assistant. Messages are plain text, limited to 256 characters, retained in a bounded session log and cleared on world/dimension reset. Nothing is sent to a server. Existing trusted mods can explicitly observe the native `chat` event with `{text, local:true}`.
- The mobile Chat button participates in the existing movable/resizable control editor and separate portrait/landscape profiles. The dialog uses the existing viewport/keyboard fitting and preserves editable text exceptions to browser-shell protections.

### Commands

| Command | Effect |
| --- | --- |
| `/help` | List supported commands |
| `/time set day`, `/day` | Set time to 6000 (bright daylight) |
| `/time set night`, `/night` | Set time to 18000 |
| `/time set noon`, `/time set sunrise` | 6000 / 0 |
| `/time set 0` … `/time set 23999` | Set an explicit native time; `/time day` also works |
| `/weather rain`, `/rain` | Begin gathering storm cover in the Overworld |
| `/weather clear`, `/clear` | Gradually clear the Overworld storm |
| `/seed` | Show the world seed |
| `/gamemode creative`, `/gamemode survival` | Use the existing native game modes |
| `/shader default\|retro\|nostalgic\|graphite` | Select a built-in visual style |
| `/waypoint set`, `/waypoint clear` | Mark/clear your current position with Trail compass enabled |
| `/ruler a`, `/ruler b`, `/ruler clear` | Mark the aimed block or clear measurements with Builder ruler enabled |

Commands validate arguments rather than evaluating JavaScript. Time uses the engine's existing 24000-tick day and sun path. Rain is not instantaneous: the existing roughly 45-second coverage transition still drives the first drops and clearing. The world is paused while Chat is open; close Chat to watch weather evolve. Weather commands reject dimensions without native Overworld weather. State changes use existing world state, so time, game mode and rain intent participate in ordinary saves.

## Packs is ready-to-use; Mods imports files

**Packs → Shader styles**:

1. **Original**: the unchanged baseline; existing Post effects and quality settings remain yours.
2. **Retro dusk**: a 240-line virtual world image, desaturated violet shadows, static grain and a limited palette. World detail is deliberately softened; DOM menus/HUD remain sharp.
3. **Nostalgic light**: warm highlights and ivory whites, lavender/cool shade and a small four-neighbor highlight-softening kernel.
4. **Graphite**: monochrome with screen-space contour accents, for an unmistakably different additional option.

These are compiled GLSL treatments inspired by the supplied images, **not exact copies of another game's shader**. They cannot generate purple trees, buildings or directional shadows that are not present in the scene. Native shadows, vegetation, clouds, lighting and bloom keep their existing quality controls. Each style uses the existing single compositing pass, with no extra targets beyond that pass. Nostalgic and Graphite use additional texture samples within it, so they still cost GPU time. Retro grain is static, not a flashing noise animation. Retro/Nostalgic tune existing native-overworld moonlight for readable outdoor nights; stored skylight still occludes it in sealed caves. Daylight and custom dimensions are unchanged, and Original restores native night brightness. No crop/spawn light rules change.

Selection is exclusive, persisted locally and reversible without altering quality settings. Non-original styles request the existing pass even if Post effects is off. Original releases that requirement; an independently enabled bloom/underwater/post setting may still need it. Custom GLSL uploads remain in Settings; Reset restores Original.

The old **Natural / Amber film / Silver skies** entries and **Trail compass / Builder ruler** pack cards are retired from the shelf. Stored or command style IDs migrate: `natural` → `default`, `amber` → `nostalgic`, `slate` → `graphite`. The old Retro ID now selects Retro dusk. No imported ZIP is removed, enabled or executed by this migration, and no world save changes.

### Small utilities now belong to Chat, not pack cards

**Mark waypoint**, **Mark A**, **Mark B** and **Clear ruler** in Chat enable their utility on first use. **Hide tools** turns both overlays off without deleting stored waypoints. Existing `/waypoint` and `/ruler` commands and stored preferences remain compatible. Waypoints are local to up to eight worlds and are not in exported JSON; ruler marks are transient, read-only and reset with the world. Existing `BuiltinPacks.toggle` remains for trusted integrations; there are no replacement dummy engineering controls.

**Life Towns update:** Packs also has a real saved **Coordinates** enable/disable card and Copy action; XYZ appears below the gameplay day/time. It is independent of both Chat utilities. The old TRAIL waypoint-compass HUD label now reads WAYPOINT; it was not a trial challenge.

Engineering has its own [implementation blueprint](ENGINEERING-BLUEPRINT.md). Cars, planes and automated farms are **not shipped by the shader update**. They require shared mechanical networks, transactional assemblies and tested moving-body collision, not another cosmetic pack card.

**Packs → Imported → Import / manage mod ZIPs & textures** now contains the Minecraft Java resource ZIP picker, drag/drop target, match/error status and Restore procedural textures. It is separate from **Import mod ZIPs**, which expects `mod.json` and executable JavaScript. Dropping a resource ZIP onto its target stops propagation, so it cannot also enter the mod importer. Pause links to the same texture controls. Native resource-pack loading/atlas rebuilding remains unchanged; no third-party pack is bundled.

## Lighting correction

**Follow-up:** the original attenuation below was superseded by explicit voxel irradiance using the same brightness curve as terrain; night sky intensity also follows actual weather/daylight brightness. [Radius, swimming and lighting follow-up](RADIUS-SWIMMING-AND-LIGHTING.md) documents the current behavior and pixel tests.

Native mobs previously multiplied their base colors by `.15 + .85 * light` with a minimum light value, while Lambert materials still received unoccluded scene hemisphere/directional light. Player body, armor, hands, sleeves and arrows had the same scene-sky occlusion problem. This was not an observed mob emissive assignment.

`ActorLighting` attaches a shared-per-actor voxel light uniform to native Lambert materials. Its Three r128 shader integration attenuates ambient/probe/hemisphere/directional **sky** terms using sampled voxel sky and day factor. Block light contributes a separate local term with a small darkness floor. Real scene point/spot lights keep their existing normal response and distance falloff, including held torches and registered local emitters. Existing material compile callbacks/cache keys are preserved, and mob base color/hurt tint no longer applies a second world-light floor. Sampling happens before all normal scene passes, including refraction capture.

Held items and drops continue using the existing voxel atlas shader/attributes. Primed TNT also had hard-coded full sky/block attributes: it now starts with local values and refreshes those attributes as it moves or nearby lighting changes. Health bars remain UI sprites; explicitly emissive objects remain intentionally emissive.

This is voxel-sampled group lighting, not per-pixel entity shadow mapping: one sample represents an actor, and local scene lights retain their existing occlusion limitations. It does not impose a new shader policy on arbitrary custom mod materials.

## Remaining chunk visibility latency

The atlas is shared and loaded once; an empty-looking loaded chunk is generally waiting for terrain/light/geometry stages, not downloading its own textures. Existing near-first publication and stale world/neighbor/atlas guards remain intact.

This follow-up:

- Preserves **critical** priority for nearby first-visible mesh tasks when a movement scan reprioritizes the queue (rather than demoting them to ordinary high priority).
- Leaves part of an active-play frame's chunk budget for lighting, rather than always letting ready terrain decoration consume it all.
- Tracks the first eligible nearby mesh wait. If a fully lit, neighbor-ready chunk within one chunk of the player remains unmeshed for **300 ms**, uses the existing synchronous native edit mesher to recover **at most one chunk per update**. Publication cancels its obsolete queued job; late worker results still fail snapshot guards. Already-visible chunks are not rebuilt by this watchdog, and cold world creation retains the asynchronous path.

The bound is a mesh count, not a hard millisecond deadline: an individual synchronous mesh/light flood can exceed a frame budget. The recovery does not bypass terrain or neighbor-light readiness, so it is not a promise that unexplored chunks appear instantly during arbitrary flight/teleports. It reuses the existing pipeline and worker pool, not a duplicate renderer/worker farm.

## Maintenance and verification

`runtime/game-features.js` is embedded into the single-file page under `GAME_FEATURES_BEGIN`. Run `node tools/sync-game-features.cjs` after editing it, or `--check` to verify parity. Normal players still need no build step. Existing core/extension/mod embeddings and offline packaging remain independent.

`tests/chat-packs-lighting.test.cjs` checks real WebGL occlusion and retained point/block lighting, native material/TNT integration, all five style compilation paths and reload persistence, safe message rendering, command validation/history, modal focus and shortcut isolation, pause-menu/mobile chat, three mobile viewport shapes, waypoint persistence, ruler cleanup/read-only behavior and a deliberately stalled mesh lane. The launcher test now requires functional Packs cards and the texture importer in Mods. Existing suites continue exercising gameplay, streaming, weather, mobile layouts, native Nether and imported Nexus/Odyssey mods.

In an isolated white Lambert cube test under the same sky/directional scene lights, center-pixel luminance (0–255) was **3 enclosed/unlit**, **255 daylight**, **15 exposed night**, **222 full local block light**, and **186 a nearby point light**. These are regression fixture pixels, not a physical lighting calibration or hardware performance measurement. Tests run in software Chromium; physical phone FPS, touch keyboards on iOS/Android, thermals and prolonged sessions remain unmeasured.

Final sequential verification: **161/161 checks passed, zero failures**, including the updated chat/packs/lighting suite. Source/HTML embeddings, kernel provenance, strict TypeScript declarations, inline/standalone JavaScript syntax and whitespace checks also passed.
