# Crystal Relay — playable VoxelCraft Editor project

**Import this file: [`crystal-relay.vcproject.json`](crystal-relay.vcproject.json).**

This is an actual game project for **VoxelCraft Editor → Import project**, not a mod ZIP and not a voxel-world save. It needs no mods, external assets, downloads or compiler beyond VoxelCraft's existing browser engine. All arena objects, game code, rules and this guide are embedded in that single JSON file.

## Import and play

1. Download `crystal-relay.vcproject.json` (use GitHub's **Download raw file**, not Save page on GitHub's HTML viewer).
2. Open VoxelCraft, then **VoxelCraft Editor** from the main menu.
3. Choose **Import project** and select that JSON file. The importer opens it and attempts to save a local copy; if storage is unavailable, you can still play/export it.
4. Press **▶ Play** in the editor toolbar (on a narrow phone, swipe the toolbar sideways to reach Play).
5. Review the script permission prompt and choose **Confirm** if you trust this example's code. Imported code never starts just from uploading it.
6. Press **Start relay** on the game card, or press Enter.

### Goal

Collect **all six cyan crystals**, avoid the **three orange moving sentinels**, then reach the **purple exit in the northeast corner**. It turns green when you have every crystal. You have **90 seconds** and **three hearts**. Being caught returns you to the southwest spawn with one less heart; collected crystals stay collected. Three hits or running out of time loses the run.

A win scores 100 per crystal + 10 per remaining whole second + 50 per remaining heart. The result screen shows your score and **Play again** starts a clean run. The quieter outer path is safer than cutting through the sentinels' patrols.

### Controls

| Action | Desktop | Phone / tablet |
| --- | --- | --- |
| Move | WASD or arrow keys | Hold the on-screen directional buttons |
| Start / play again | Enter or button | Start relay / Play again |
| Retry from scratch | R or Retry | Retry |
| Pause / resume | Game's Pause / Resume button, or editor toolbar | Game's Pause / Resume button |
| Stop and edit | Editor's Stop button | Swipe editor toolbar to Stop |

The minimap shows the entire arena, remaining crystals, sentinels, exit and courier. On smaller viewports the camera follows the courier; on a wide viewport it shows the arena. Touch controls support two simultaneous directions and release on cancellation, focus loss or backgrounding. There is no jumping and no need to capture the mouse. Portrait and landscape are supported; very short editor viewports can scroll the start/result card.

## Change the game in the editor

Stop play first. Explorer exposes every floor tile, wall, crystal, sentinel, courier and exit as real scene objects.

- Move crystals or add/rearrange walls with the transform gizmos/properties.
- Sentinel custom properties: `range` (world units), `patrolSpeed`, `phase`. `gameRole` identifies the behavior's objects.
- Edit **Scripts → Crystal Relay.js** to change gameplay.
- **Assets → Game rules.json → Preview** shows speed, player radius, time limit, hearts and cell size. To replace these values through the current asset tools, import a modified JSON and adjust the resource ID referenced at the top of the script. For source-controlled changes, edit `rules` in `build-project.cjs` and regenerate the import file.
- Imported project/source scene data is not overwritten by collecting gems or being caught. Stop restores the source arena; Retry resets only this run.

The collision and patrol rules are deliberately local to this example's script. They do not introduce a second engine-wide physics system or change the existing voxel game.

## Export a standalone browser game

Use **Project → Build browser game ZIP**, confirm, then serve the ZIP's `build/` directory from a static HTTP server. For example, in the extracted directory run `python3 -m http.server 8000 --directory build` and visit `http://localhost:8000`. The game opens without the editor panels. Scripts still require approval. A build from the normal engine retains VoxelCraft's existing CDN dependencies; a build from the offline engine includes those libraries. No preinstalled mods or creator's local project database are needed.

## Source and reproducibility

- `game.js`: exact readable source embedded as the project's script.
- `build-project.cjs`: deterministic scene and embedded-resource packager.
- `crystal-relay.vcproject.json`: ready-to-import deliverable, committed so no build step is needed to try it.

```sh
node examples/crystal-relay-editor/build-project.cjs
node examples/crystal-relay-editor/build-project.cjs --check
node --test tests/editor-example.test.cjs
```

The example uses the current editor's published trusted scripting integration (`api.scene`, `api.nodes`, `api.resource`, `api.log`) and the discoverable `engine:editor` system for camera, UI mounting and pause state. It owns and removes its HUD, keyboard/pointer listeners and camera/grid overrides when stopped. It never writes saves, installs extensions, fetches remote resources or accesses credentials. As with any JavaScript project, review its code before approving execution.

All art is procedural scene geometry. Repository MIT license applies. Tested using Chromium with touch emulation, not a physical Safari/iOS device.

### Optional instant local preview

With the existing author dependencies `three@0.128.0` and `jszip@3.10.1` installed, run `node examples/crystal-relay-editor/preview.cjs` and open port **3002**. It serves the same project through the engine's published-game startup using an in-memory offline shell. Approve scripts and choose Start relay. `/crystal-relay.vcproject.json` downloads the same ready-to-import source file. This preview helper writes no build output and is not required for importing or exporting the game.
