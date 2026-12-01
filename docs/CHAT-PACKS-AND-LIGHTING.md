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
| `/shader default\|natural\|amber\|slate\|retro` | Select a built-in visual style |
| `/waypoint set`, `/waypoint clear` | Mark/clear your current position with Trail compass enabled |
| `/ruler a`, `/ruler b`, `/ruler clear` | Mark the aimed block or clear measurements with Builder ruler enabled |

Commands validate arguments rather than evaluating JavaScript. Time uses the engine's existing 24000-tick day and sun path. Rain is not instantaneous: the existing roughly 45-second coverage transition still drives the first drops and clearing. The world is paused while Chat is open; close Chat to watch weather evolve. Weather commands reject dimensions without native Overworld weather. State changes use existing world state, so time, game mode and rain intent participate in ordinary saves.

## Packs is ready-to-use; Mods imports files

**Packs → Shader styles**:

1. **Original**: restores the existing default grading and respects the Post effects setting.
2. **Natural**: clean, near-neutral color with gentle saturation and no vignette.
3. **Amber film**: warm highlights, restrained cool shadows, a soft shoulder and vignette.
4. **Silver skies**: a cooler, reduced-saturation style.
5. **Pocket retro**: quantized 24-step colors with subtle ordered dithering.

These are actual compiled GLSL full-screen color treatments, not preview-only cards. Selection is exclusive, persisted locally, and reversible without changing quality settings. Non-original styles request the existing compositing pass even if Post effects is off; returning to Original releases that requirement. A custom GLSL upload in Settings replaces the selected built-in; Reset restores Original. Custom source is still session-only as before.

These are deliberately lightweight **color shader styles**, not new real-time shadow engines, ray tracing or downloaded executable shader packs. They retain darkness rather than adding fullbright. They use the existing renderer and one composite pass, but that pass still costs GPU time.

**Packs → Useful built-in tools**:

- **Trail compass**: a live heading/coordinate HUD and one waypoint per world, including the dimension ID. Enable it before entering the world; use **Chat → Mark waypoint** or `/waypoint set`. Waypoints persist locally for up to eight worlds. They are navigation aids, not teleporters, and are not included in exported world JSON.
- **Builder ruler**: aim at a block, open Chat and **Mark A**, then aim at another block and **Mark B**. The HUD shows Euclidean block-center distance, inclusive box dimensions and volume; a depth-tested outline visualizes the box. It never changes terrain. Disabling it disposes the line geometry/material; marks reset on world/dimension changes and are not persisted. The tool enable preference is persisted.

These tools are native functional add-ons, with no ZIP import or executable-code approval needed. They do not replace or restrict the general mod runtime. Nexus, Odyssey, starter packages and arbitrary trusted mod ZIPs remain available in **Mods** with their existing review/enable flows.

**Mods → Texture packs** now contains the Minecraft Java resource ZIP picker, drag/drop target, match/error status and Restore procedural textures. It is separate from **Import mod ZIPs**, which expects `mod.json` and executable JavaScript. Dropping a resource ZIP onto its target stops propagation, so it cannot also enter the mod importer. Pause links to the same texture controls. Native resource-pack loading/atlas rebuilding remains unchanged; no third-party pack is bundled.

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
