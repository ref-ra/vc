# VoxelCraft Editor — foundation v1

A built-in **project development workspace**, separate from creative gameplay and world saves. Open **VoxelCraft Editor** beside the main menu's world controls. No game build step is required. The normal game, mods, worker pool and world formats are unchanged.

This is an incremental foundation, **not full Roblox Studio parity**. The workflows below are implemented. Remaining advanced systems are listed explicitly rather than represented by inactive toolbar buttons.

## Architecture audit and decisions

Before implementation, the following existing owners were inspected:

| Existing system | Editor integration |
| --- | --- |
| `Game`, `Viewport`, Three.js r128, `Graphics` | Borrow the **same WebGL renderer and canvas** while Editor is active. Route the existing animation loop to editor frames. Restore the canvas and renderer size on exit. No second engine or WebGL context. The editor has its own Three scene/camera, not another terrain renderer. |
| `Resources.disposeTree`, atlas/shared mesher materials | Dispose editor-owned geometries/materials using the native tree disposer; track imported textures separately. Do not dispose shared voxel materials. |
| `VoxelRuntime.classes` | Discover actual registered `RuntimeEntity` subclasses and behavior components. Construct/release tracked entity instances, use their meshes, expose metadata-driven properties. |
| `VoxelRuntime.resources` / `ctx.resources` | Publish project asset descriptors as owned engine resource records, discoverable through the existing runtime. Remove records on close/replacement; reconstruct them on undo/redo. Script execution also uses the native managed resource scopes. |
| `VoxelRuntime.extensions` | Use installed language adapters and managed session lifecycle, validation, budgets, diagnostics and unload. No parallel scripting engine. |
| `RuntimeObjects`, native world and `Physics` | Do **not** attach project previews to the live voxel world's object list, run world ticks, redirect global `Game.scene`, or rewrite native voxel collision. The world is not the editor's document. |
| `Worlds`, `Save`, `ModPackages` | Keep their formats/databases/approval behavior intact. Editor projects use their own versioned IndexedDB database and source format. No automatic mod approval or extension downloading. |
| Existing source-embedding/offline tooling | Follow the same independently reviewable source → embedded single-HTML pattern. Existing offline packaging includes the editor automatically. |

Sources:

- `runtime/editor/model.js`: validated plain-data documents, transactions, hierarchy, scenes, bounded snapshot history and IndexedDB repository; independently testable in Node.
- `runtime/editor/viewport.js`: renderer borrowing, scene construction, selection, gizmos, pointer navigation, disposal.
- `runtime/editor/editor.js`: project library, workspace, metadata inspector, assets, scripting tooling, managed play lifecycle, browser builds.
- `runtime/editor/editor.css`: scoped desktop layout and mobile drawers/touch targets.
- `tools/sync-editor.cjs`: embed these exact sources into `index.html`; `--check` verifies parity.

## Project workflow

Create from **Baseplate**, **Platform course**, or **Empty scene**. Name, open, rename, copy and delete local projects. The recent list is ordered by most recent opening/saving. Explicit **Save** commits the complete project in one IndexedDB transaction. Saving failure does not clear dirty state. A best-effort visibility-change save and unsaved-exit warnings supplement, not replace, explicit saves/backups.

**Project → Export source project** downloads `.vcproject.json`. Import always creates a new project identity, never silently overwrites an existing local project, and never runs imported scripts. Assets are embedded data URLs; scripts and scene/settings data travel in the same source file. If IndexedDB is unavailable, creation and file export still work, and local save reports an error rather than claiming persistence. Clearing site data deletes local projects: export backups regularly.

Format 1 contains `id`, `name`, timestamps, `config.startScene`, `settings`, `scenes`, `assets`, `scripts`, `resources` and `extensions`. Scenes own object arrays and settings. Objects use stable IDs, parent IDs, local XYZ position, degree Euler rotation, scale, visibility, serializable properties and component values keyed by registered class ID. Unavailable custom type/component data is preserved; unresolved object types display a fallback box. Engine constructors that fail display a pink wireframe with a console error.

Validation rejects unsupported versions, reserved prototype keys, duplicate IDs, nonfinite/invalid transforms, missing/cyclic parents and missing start scenes. Limits: 32 MiB JSON document, 64 scenes, 2,000 objects per scene, 1,024 assets/scripts each, 1 MiB source per script, 8 MiB per imported asset. Native runtime limits still apply (e.g. extension count, GPU memory, tracked instances). Undo retains up to 60 snapshots with a 16 MiB history target; one latest oversized snapshot is retained so a large edit remains undoable. Large embedded assets still make snapshots expensive; an incremental/blob store is follow-up work.

## Scene editing

- Create Part, Sphere, Group, Light, imported Three.js JSON Model, or registered engine/mod entities.
- Tap/click to select; Shift on desktop or **Multi** on touch toggles multi-selection.
- Select **Move**, **Rotate**, or **Scale** and drag a colored axis. One completed drag is one undo operation. Numeric XYZ fields provide precise touch-accessible edits; position/scale and angular snaps are configured in Explorer settings.
- Duplicate, delete recursively, group, rename, parent/unparent. Drag hierarchy rows on desktop or use the parent selector on touch. Group/reparent preserve world transforms where expressible by the engine's position/Euler/scale representation; arbitrary shear from rotated nonuniform parent scales is not representable.
- Search/expand/collapse the hierarchy. **Focus** or desktop double-click a row locates an object. Toolbar ellipsis and long-press/right-click expose object actions without requiring hover.
- Scene selector and Scene menu create, rename, duplicate, delete and choose a start scene. At least one scene must remain. Source scene data never comes from playtest mutations.
- Visibility, color/opacity, textures, point-light parameters, model asset references, component settings and custom JSON properties are real document edits.

Desktop shortcuts: Q/W/E/R select/move/rotate/scale, F focus, Delete/Backspace delete, Ctrl/Cmd D duplicate, Ctrl/Cmd Z undo, Ctrl/Cmd Shift Z or Y redo, Ctrl/Cmd S save. Shortcuts do not consume text-field editing.

## Mobile and viewport navigation

The desktop layout has Explorer, viewport, Properties and a tabbed Assets/Scripts/Console area. Narrow screens and short landscape screens use **mutually switchable drawers**, not miniature desktop panels. Bottom navigation exposes every panel. Each drawer has Done, independently scrolls and preserves the viewport beneath it. Explorer workspace settings adjust panel sizes; panels are collapsible through mobile tabs, and desktop bottom tabs switch content.

- One finger drag: orbit. **Pan** toggle: one-finger camera translation.
- Two fingers: pan plus pinch zoom. Wheel or ＋/− buttons also zoom.
- Tap: select; long-press: object context menu; **Multi**: touch multi-selection.
- All transforms, undo/redo, grouping, parenting, scene and asset operations have touch-accessible controls.
- Play mode: WASD/arrow keys or touch arrows explore; drag/pinch controls remain available.

Pointer capture, pointer cancellation, scoped `touch-action:none`, no page scroll, 44px mobile actions, 16px form text, scrollable panels and safe-area padding target mobile Safari/Chromium. A second finger cancels an unfinished object drag, so it cannot become an untracked edit. These are browser-compatible implementation choices, **not physical Safari/iPhone validation**. Test keyboard opening, orientation changes, backgrounding, downloads, memory pressure and WebGL loss on actual iOS hardware before a production claim.

## Assets and resource ownership

Import, search, preview, rename, organize by folder path, download and delete assets. Images preview and apply as textures; audio previews through native media controls; material JSON with `color`/`opacity` applies to selection; Three.js `Object.toJSON()` objects load using the existing Three.js `ObjectLoader`. Model JSON should use embedded resources. This does not add unsupported GLTF/FBX parsers. JavaScript and WASM assets become executable scripts only after choosing **Use** and approving play.

Other resource files (including animation/UI data) are stored and exposed through the resource manager, with text/binary preview/download. Dedicated animation authoring, UI design, audio emitters, model rigging, automatic external-file dependency resolution and additional format importers are **not implemented**. Resource storage is functional, not a promise of a visual authoring tool for every format.

Each descriptor appears under:

```text
engine:editor.<projectId>.<assetId>
```

It is an engine-owned `VoxelRuntime.resources` record with a frozen descriptor (`id`, `name`, `kind`, `folder`, `mime`, `data`, `resourceId`). Existing approved extensions with resources access can use `ctx.resources.get(resourceId)`. Editor sessions access descriptors through `api.resource(assetId)`. Descriptors are project resources, not global voxel atlas replacements.

## Extension inspector and component contract

Use the **existing class registry** with `metadata.editor.properties`. Supported fields: `type` (`number`, `boolean`, `color`, or text), `default`, `label`, `min`, `max`, `options`. Registration events refresh the editor; no object-type-specific inspector UI is necessary.

```js
ctx.classes.component('my_mod:Spin', {
  editorUpdate(dt, {object, node, scene, input, log}) {
    node.rotation.y += this.speed * dt;
  }
}, {
  metadata: { editor: { properties: {
    speed: {type:'number', default:1, min:-10, max:10, label:'Radians / second'}
  } } }
});
```

`editorStart(context)`, `editorUpdate(dt, context)`, and `editorStop(context)` are optional component hooks. Each attached behavior receives its own values and isolated scene/node context. Existing engine registry component identity and prototype methods are reused; editor lifecycle hooks are an additional opt-in convention, not replacements for world entity hooks. `engine:EditorSpin` is a built-in working example.

Concrete `RuntimeEntity` classes appear automatically in Add. Their constructors receive serialized properties and local x/y/z; meshes are constructed using tracked registry instances in both edit previews and play. During play, existing `update(dt)`/`animate(dt)` execute through native owner error reporting, with x/y/z synchronized to their meshes. Previews are released through the existing registry and resource disposer. Voxel-world `onSpawn`, dimension transitions, tick scheduling and global physics are **not redirected** to the project scene. Extensions must explicitly implement scene-appropriate behavior; existing world-specific entities are not automatically portable. Constructors/disposers are trusted code and should avoid side effects when used as previews.

## Scripting and play isolation

Create/edit/rename/delete scripts with highlighted source, adapter selection, explicit syntax/compiled-module validation, runtime errors/logs and API help. JavaScript source highlighting is basic lexical highlighting, not a full language server. Console output is bounded; performance reports use actual render calls/object counts and frame rate. Breakpoints, step debugging and language-server completion are follow-up work.

Built-ins:

- JavaScript uses the installed extension manager's **trusted factory adapter**, not a separate script engine. Source defines `exports.start()`, `exports.update(dt)`, `exports.stop()`. `api` exposes cloned `scene`, Three.js `nodes` by object ID, key `input` Set, `log(...)`, and `resource(assetId)`.
- WASM uses the existing compiled-module adapter. Import `.wasm` and choose Use. Optional `start()` and `update(dt)` numeric exports run through managed calls. No compiler, interpreter, automatic imports, or Emscripten glue resolver is bundled.
- Other installed adapters appear by discovery. They can expose an `adapter.editor` integration with `help`, optional `highlight(source, escape)`, optional `validate(script, editor)`, and async `options({script,api,editor,manifest,assets})`. The last returns native extension load options, such as a trusted factory. It may adjust the provided manifest/assets for its required modules/capabilities/thread mode. Unsupported source integrations fail clearly; no language is silently treated as JavaScript.

Play copies the current scene, constructs new preview objects and starts managed extension sessions. Edit transactions and scene switching reject while playing/paused. Pause stops submitting updates; an already in-flight asynchronous call may finish. Stop unloads sessions, runs component cleanup, disposes temporary objects, restores the editor camera and reconstructs source scene data. Restart does Stop then a fresh Play, including approval for executable code. Project scripts currently run for the selected scene as a project-wide list; per-object script attachments and scripted scene transitions need a richer lifecycle in a later increment.

**Isolation is a document/lifecycle boundary, not a security sandbox.** JavaScript, native mod constructors, adapter hooks and main-thread WASM can block the page or deliberately mutate globals/storage. Explicit approval is required before project scripts run, including in published games. Existing mod capabilities are declarations, not a browser sandbox. Follow the same trust rules as Mods. Infinite-loop interruption requires isolated worker/iframe execution, not a main-thread timeout promise.

Scene gravity and solid flags are serializable inputs for behaviors. This foundation does **not** implement a second rigid-body/character physics solver. Native `Physics` continues to operate against the voxel world; it is not falsely presented as colliding with arbitrary scene meshes. Games currently supply their own scene-appropriate behavior through scripts/components. Multiplayer/client-server testing, a character controller, voxel terrain authoring inside projects, replication/transport inspection and rigid-body integration remain follow-up work. There are no fake controls for these systems.

## Browser builds

Project → **Build browser game ZIP** creates:

```text
build/index.html                  # engine + embedded project, game-only startup UI
source/project.vcproject.json     # editable source
README.txt
```

Serve `build/` from a static HTTP server. The published game launches its start scene with the same play lifecycle, without the editor panels or dependence on the creator's local project database. Scripts require approval. No preinstalled extension dependencies are silently assumed: custom mod object/component types or declared extensions cause build to reject, with source export still available. Explicit dependency bundling/version review is follow-up work.

Normal builds retain the existing Three.js/JSZip CDN dependencies. Build from the existing offline engine to inline those libraries too. A browser ZIP is not a native app/package/compiler. Generated outputs are downloads, never written back to project source or Git. Build retrieval requires the current engine shell to be fetchable from the same origin; storage/file/CSP/browser restrictions are reported.

## Development and validation

```sh
npm install --no-save --no-package-lock three@0.128.0 jszip@3.10.1 playwright-core @sparticuz/chromium
node tools/sync-editor.cjs --check
node --test tests/editor-model.test.cjs tests/editor.test.cjs
node tools/preview-editor.cjs          # 0.0.0.0:3000; in-memory offline shell
```

The sandbox's Sparticuz binary needed its packaged `al2023.tar.br` libraries extracted and supplied via `LD_LIBRARY_PATH`; this is a host dependency, not an app change. Use a working local Chromium via `CHROME_PATH` where needed. Model tests need no browser/dependencies.

Automated coverage includes document transactions/validation/history, hierarchy cycles/grouping, scene operations, real move/rotate/scale pointer drags, UI property commits, IndexedDB reloads with assets/scripts, resource registration, dynamic extension discovery, component execution, managed session cleanup and document edit locking, published ZIP boot, mobile drawer switching, touch orbit/pinch and portrait/landscape overflow. Existing browser-shell, launcher, engine, mobile, runtime and extension regressions were also run. Chromium touch emulation is not physical Safari testing.

### Validation record (2026-11-30)

The full serial `tests/*.test.cjs` run passed 171 checks, with one suite failing before page creation because the headless Chromium process exited with `SIGSEGV` during launch. Re-running that unchanged environment suite passed all 11 checks. Thus all 23 suites (182 checks including suite wrappers) passed across the full run plus that retry; a single uninterrupted all-green run is not claimed. The editor-specific model/browser tests passed, including actual compiled WASM execution and exported-game startup. Source embedding checks and `git diff --check` passed. No physical Safari/device run was available.
