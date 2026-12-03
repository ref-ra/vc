# Voxelcraft ZIP mods — package format 1

## Install and play (no console required)

1. Click **Mods** on the title screen or pause menu.
2. Choose **Import mod ZIPs**, or drop ZIPs into the mod manager. This is separate from the Minecraft texture/resource-pack importer.
3. Imports are installed **disabled**. Nothing in a ZIP runs during archive inspection, listing, source preview or installation.
4. Choose **Review & enable**. The manager resolves installed dependencies, verifies every ZIP again, and lists every package that will be activated, its requested capabilities, manifest, file list and readable source preview.
5. Check **I trust the code in every package listed above**, then **Trust & enable**. You are approving real same-realm JavaScript, not sandboxed scripts.
6. Start/continue a world, or resume your paused world. What the mod adds is determined by its code.

Use **Download starter ZIP** to obtain the complete Pocket Realms example. Import and approve it, then start a world. A rotating beacon and purple portal appear nearby. Aim and Use/right-click: the beacon changes color; the portal travels to a flat pocket realm with a return portal. The source is `examples/starter-mod/`. The download also contains this full guide as `FORMAT.md`, the manifest schema and the project license; the manager can download the guide/schema separately from its authoring section. The downloadable ZIP and checked-in source are compared by browser tests.

**Playing the example:** it is not a Nether mod. No obsidian frame or flint & steel is used. Aim at the freestanding purple ring and right-click / tap Use; walking through it does nothing. The Mods screen includes an always-available starter play guide, and each installed package has a **Read guide** action that reads its documentation without enabling its code. The updated example also shows ring direction/distance/coordinates in the HUD.

The manager supports ZIP export, dependency-aware disabling, removal, explicit replacement of **disabled** versions, world JSON backup, return to overworld and forgetting startup approvals. Removing a ZIP does not erase an exported world or the normal disk save. Match mod ZIP versions with world backups.

## Package layout

```text
my-mod.zip
├── mod.json
├── main.js
├── lib/
│   └── machines.js
├── config.json
├── style.css
├── shaders/material.glsl
├── wasm/logic.wasm
└── README.md
```

Put `mod.json` at root. One enclosing folder is also supported (`my-mod/mod.json`, `my-mod/main.js`, …). Do not put multiple mods into one ZIP; import multiple ZIPs together instead. Apart from macOS metadata, files in a wrapped ZIP must be inside its package folder. Paths are UTF-8, NFC-normalized, case-sensitive, forward-slash relative paths. Absolute paths, backslashes, dot/traversal segments, duplicate entries, symlinks, encrypted ZIPs, ZIP64, multi-disk ZIPs and unsupported compression methods reject. Ordinary STORE and DEFLATE ZIPs from common ZIP tools are supported.

### mod.json

```json
{
  "format": "voxelcraft-mod",
  "formatVersion": 1,
  "id": "my_mod",
  "name": "My Mod",
  "version": "1.0.0",
  "engine": "^1.0.0",
  "main": "main.js",
  "description": "A new kind of machine, creature, world or game rule.",
  "author": "Your name",
  "license": "MIT",
  "permissions": ["classes", "systems", "events", "entities", "physics", "render"],
  "dependencies": {"power": "^1.2.0"},
  "optionalDependencies": {},
  "imports": {"tools": "lib/tools.js"}
}
```

`$schema` is optional metadata and is **never fetched** by the importer. For editor validation point your tooling at the local `docs/mod.schema.json` in this repository. You may omit `$schema` entirely.

Required: `format`, `formatVersion`, `id`, `name`, `version`, `engine`, `permissions`. `main` defaults to `main.js`; it must name an included `.js` or `.cjs` file. IDs follow the runtime owner rules (`[a-z][a-z0-9_.-]{0,63}`, excluding `engine`). Names are at most 80 characters; description 1,200; author/license 160 each. Version and dependency range syntax is defined in [APIs.md](../APIs.md). Required dependencies must be installed in compatible versions or already active through the runtime. Installed optional dependencies are included in the activation plan; missing optional dependencies are skipped. Cycles or incompatible active providers reject before executing the plan. Bare `imports` aliases resolve to included package files, not URLs or npm packages. Unknown JSON metadata fields are retained but do not automatically implement new behavior.

**All existing runtime capabilities can be requested**, including the full system objects and advanced patch/worker/dimension/binding/UI/network APIs:

```json
"permissions": ["*"]
```

`*` must appear alone and expands to the runtime's complete known capability list. It is not a limited scripting tier. Prefer explicit capability lists so reviewers can understand intent. An added capability after an engine update invalidates remembered wildcard approval and requires review again. Unknown capability names reject; browser-impossible features cannot be enabled by inventing a permission.

## JavaScript modules and lifecycle

Format 1 uses **CommonJS source** to support multi-file browser packages without source rewriting, an extra bundler dependency or import-map requirements:

```js
const machines = require('./lib/machines'); // .js/.cjs/.json/index.js resolution
const config = require('./config.json');
const tools = require('tools');            // explicit manifest imports alias

exports.activate = async function(ctx) {
  machines.register(ctx,config);
  ctx.systems.register('my_mod:power',{watts:0});
  const timer = setInterval(()=>{},1000);
  ctx.defer(()=>clearInterval(timer));
  // May return an additional synchronous/async cleanup function.
};

exports.deactivate = function(ctx) {
  // Optional cleanup. Context operations are revoked during unload; capture
  // raw owned cleanup handles during activation instead of registering here.
};
```

Alternatively `module.exports = function activate(ctx) { … }`. Local require supports module caching, circular references and JSON. Each module receives `module`, `exports`, `require`, `__filename`, `__dirname`. Paths cannot escape the virtual package root. There is no browser filesystem mount and no Node process, fs, npm install, native addon or Node module-resolution emulation. Compile TypeScript to CommonJS, bundle third-party dependencies, or use explicit `imports` aliases to vendored modules.

`ctx` is the **same full runtime context** as programmatic trusted mods, with `ctx.package` added; it is not a reduced game API. The mod runs through RuntimeModManager, including owner namespaces, permissions, dependency checks, tracked cleanup and diagnostics. See [APIs.md](../APIs.md) and [types/runtime.d.ts](../types/runtime.d.ts) for classes, inheritance/components, systems/events, entities/collision/animation/render passes, workers, dimensions, saving, patches, UI/audio, bindings and transports.

### Add gameplay when a world exists

Registration happens when a mod is enabled—even on the title screen. Register class/task/system definitions once in `activate`. New worlds reset live custom entities and dimension instances, so use lifecycle hooks for world content:

```js
exports.activate = ctx => {
  // Register classes, terrain workers and other reusable capabilities here.
  function prepareWorld() {
    if(!ctx.discover().dimensions.some(d=>d.id==='my_mod:realm'))
      ctx.dimensions.create('my_mod:realm','my_mod:Realm',{seed:'realm-1'});
  }
  function onReady() {
    prepareWorld();
    // Spawn missing owned entities, checking ctx.entities.list() first so that
    // restored saves/transitions do not duplicate persisted objects.
  }
  ctx.hook('start',prepareWorld);
  ctx.hook('ready',onReady);
  const game=ctx.systems.get('engine:Game');
  if(game.running){prepareWorld();if(game.ready)onReady();}
};
```

Hooks/frame/tick/render callbacks remain synchronous; async activation and queued dimension transitions are supported. The importer pauses gameplay while its dialog is open and does not resume merely because you close it. Opening a file picker may also trigger the engine's normal pause-on-blur behavior.

## Packaged assets

Only activated mods receive this immutable API object (its manifest is a descriptive JSON copy):

```js
ctx.package.manifest;
ctx.package.list();                    // all included package paths
ctx.package.bytes('wasm/logic.wasm');   // independent Uint8Array copy
ctx.package.text('style.css');         // UTF-8 text
ctx.package.json('config.json');        // fresh parsed JSON value
ctx.package.blob('images/skin.png');    // Blob with extension-derived MIME
ctx.package.url('images/skin.png');     // stable per-package Blob URL
ctx.package.url('file.bin','image/png'); // optional explicit MIME
```

At module top level, `require('@voxelcraft/package')` returns that same asset API. Asset reads are synchronous because import validation already inflated and verified the files. URLs are tracked and revoked on unload/activation failure; the package API stops working after release. Dispose your own Three textures/materials/mixers, audio nodes, timers and untracked objects using normal runtime resource ownership/defer mechanisms. Blob URLs are page-session resources, not persistent world-save values.

Examples:

```js
const wasm=await WebAssembly.instantiate(ctx.package.bytes('wasm/logic.wasm'),imports);
const material=new THREE.ShaderMaterial({
  vertexShader:ctx.package.text('shaders/vertex.glsl'),
  fragmentShader:ctx.package.text('shaders/fragment.glsl')
});
const element=document.createElement('section');
element.textContent='My mod';
ctx.ui.mount(element,ctx.package.text('style.css'));
const module=await import(ctx.package.url('vendor/bundled.mjs'));
```

The last example supports an actual **self-contained ESM bundle** through native dynamic import; relative imports inside Blob-URL ESM are not rewritten. CommonJS is the supported multi-file relative module graph. HTML/CSS referring to other packaged images/fonts must explicitly use the corresponding package URLs; relative paths in a Blob asset are not magically mounted to a ZIP filesystem. Same-realm trusted mods may use normal browser dynamic imports/network APIs where CORS/CSP permits; the importer does not disable those capabilities.

WASM C++/Rust code must use explicit exported functions/memory/handles or data adapters. A WASM export and a self-contained ESM bundle loaded from package assets are exercised in the tests. No automatic native class sharing, Python interpreter or WGSL renderer is added by the importer. GLSL uses the existing WebGL/Three integration; WGSL needs a separately supplied compatible backend. You cannot package arbitrary native executables and make the browser execute them.

## Persistence, updates and recovery

- Original compressed ZIPs and descriptive metadata are stored in IndexedDB on this origin/device, not uploaded. World JSON remains in the existing save system. Package and world storage are separate.
- Import is inert. **Remember approval and enable these exact ZIPs on startup** is a separate, unchecked-by-default approval. Every dependency in that plan is visible and receives the same explicit choice.
- Startup re-reads and structurally validates each ZIP, verifies its SHA-256 and compares its declared capabilities with the saved approval before running it. WebCrypto plus persistent storage is required to remember trust. Fingerprints are integrity checks, **not author signatures or malware detection**, and do not authenticate network code that a trusted mod chooses to fetch.
- A failed startup disables its remembered approval and reports the error where storage allows. Open the game with **`?mods-off`** to skip all remembered startup mods for that visit, especially if trusted code blocks the main thread. This does not delete ZIPs or world saves. Use **Forget startup approvals** to permanently stop future auto-start; it does not unload currently running code.
- If IndexedDB is unavailable, the manager clearly labels **Session only**. You can still import, approve and run full mods, and export ZIPs before closing. No WebCrypto is required for session approval. Quota/write failures do not silently overwrite an existing installation; choose Session only or free space.
- Updates never inherit trust. Disable the old runtime mod, check **Replace an installed, disabled version**, then import the replacement. Replacements clear startup approval. Keep old ZIPs if saved worlds need those exact versions. No implicit hot replacement or save migration is claimed.
- Enabling a plan rolls back newly activated owned mods on failure and does not cascade-unload preexisting mods. If a preexisting consumer/host pin prevents provider cleanup, the error explicitly identifies retained providers for manual cleanup. Arbitrary side effects of trusted JavaScript cannot be transactionally undone.
- Disabling lists dependent mods and uses runtime unload preflight. Leave an active mod dimension first using its portal or **Return to overworld**. To discard owned inactive dimension snapshots, explicitly confirm the discard checkbox after exporting the world. Approval preferences for an affected group are cleared before unloading it. All mod lifecycle/class/save limitations in APIs.md still apply.
- Multiple tabs share origin storage; there is no multiplayer/cross-tab runtime lock. Do not make simultaneous mod edits in several tabs. Database version changes close the old connection and ask for reload.

## Stability and browser limits

Archive budgets are resource-safety limits, not reduced gameplay capabilities: 32 MiB compressed, 96 MiB total declared expansion, 16 MiB per entry, 1,024 entries including directories, 64 KiB manifest, 2 MiB per JavaScript source file and 8 MiB combined `.js/.cjs/.mjs` source. At most 16 files per UI import batch and 64 installed packages. Split or compile oversized code/assets appropriately; avoid shipping development node_modules in a mod ZIP. Browser storage/memory quotas can be lower than these limits.

The importer preflights central and local ZIP records, file ranges, names and sizes **before** JSZip inflation. Inflation yields between chunks, verifies actual output length and CRC-32, and supports cancelling ZIP reading. This limits ordinary corrupt/archive-bomb cases but is not a formal parser/security audit. Ignored macOS metadata is never executed. Installing and previewing code do not use new Function; **approved CommonJS execution does**. A host CSP must permit the existing inline game scripts and trusted dynamic compilation (`unsafe-eval`); Blob-module/asset use must also be permitted. The importer reports browser execution errors rather than claiming it can bypass CSP. Author-defined arbitrary JavaScript can still block forever, allocate too much memory, ignore cleanup or use sensitive browser APIs. No main-realm API can make that safe.

No new dependency or game build step is introduced: this reuses the existing JSZip, renderer, worker pool, runtime and save system. IndexedDB and WebCrypto are optional for session play; modern Blob/typed-array/TextDecoder/AbortController/File APIs are used. User gesture, audio unlock, file download, CSP/CORS, sandbox-origin, WebGL and storage quota restrictions remain. Physical Safari/iOS/Android, long-session memory and hardware FPS have not been validated by software Chromium tests.

## Validation

`tests/mods.test.cjs` uses actual file inputs/buttons, JSZip archives, browser module execution, IndexedDB/reloads, native Blob-URL ESM and WASM, world/entity/dimension hooks, MessagePort-compatible existing runtime features and touch viewport layout. It tests inert imports, review/approval, dependencies/cycles/versions/rollback, assets/URL cleanup, malformed ZIP paths/duplicates/encryption/symlinks/sizes/CRC, wrapped packages, safe text rendering, replacement policy, exact starter/source parity, dimension unload guards, remembered startup, safe mode, export/removal and real storage-denial fallback. The previous engine/mobile/environment/runtime/worker suites remain in the combined run.

Maintainers editing the shipped starter/docs can run `node tools/sync-mod-starter.cjs` to refresh the inline template, then `node tools/sync-mod-starter.cjs --check` to verify it. This optional development helper introduces no game build/runtime requirement.

### Include a player guide

Ship `HOW-TO-PLAY.md` (preferred), `README.md`, `README.txt`, `GUIDE.md` or `GUIDE.txt` at package root, case-insensitive. **Read guide** in the installed card safely displays that text even while the mod is disabled; it does not execute scripts or render arbitrary HTML. ZIP structural checks and the selected guide CRC/length are validated, but unrelated assets are not inflated just to read instructions. The guide reader accepts at most 1 MiB and previews up to 131,072 text characters; export larger documents. Keep player instructions separate from mod-author API docs and explicitly state how custom mechanics differ from vanilla Minecraft. Existing imported ZIPs are immutable snapshots; updating the game does not automatically update their code or documentation.

### Separate live-portals and guns example

**Mods → Download Nexus ZIP · Portals & Guns** packages `examples/nexus-mod/` independently from Pocket Realms. It includes a player guide, two same-overworld live camera apertures, automatic front-to-back walk travel with collision/load guards, and equip-mode rifle/scattergun controls for desktop/touch. Shots respect terrain and can traverse one portal. This uses existing render hooks, owned entities and scoped Interaction/Avatar/Input patches; no new restricted scripting API or item-registry mutations. Rendering is nonrecursive and limited to loaded scenery in the current world. `node tools/sync-mod-starter.cjs` / `--check` now synchronize both downloadable templates. See its HOW-TO-PLAY.md for exact controls, saves and limitations.

### Third example: Odyssey Moon landing & EVA

**Mods → Download Odyssey ZIP · Rocket to Moon** packages `examples/odyssey-mod/` independently. J spawns a saved overworld rocket, K boards nearby, L begins a ten-second countdown and roughly 130-second guided flight ending in powered descent/touchdown, and K / Step onto Moon transitions to a worker-generated playable lunar dimension. O / Return to Earth works globally during EVA. The clear glazed cockpit hides the opaque hull and supports drag look, with a prelaunch shake ramp and Calm motion. The Moon has gray crater terrain, low-gravity player movement, a return lander/flag, four saved sample props, black sky and Earth overhead; native mining, building, inventory and save/load work. No Earth terrain is overwritten to place rockets. The cinematic freezes native simulation only while seated; lunar exploration resumes real player control. The engine preserves both dimension snapshots and blocks active-Moon unload. Return/export before explicitly discarding an inactive saved Moon. This updated ZIP retains runtime version 1.0.0 / original rocket serialization for old overworld save compatibility; installed ZIPs still require explicit disabled replacement and fresh code approval. Planet geography, travel timing and the landing diorama remain stylized, not exact orbital simulation or a single spherical voxel world. No hardware/AAA production guarantee. See the included HOW-TO-PLAY.md. The sync helper updates all three templates.

## Optional language-runtime assets

Reviewed JS ZIP entrypoints may explicitly load a managed language extension using `VoxelRuntime.extensions.load(manifest,{trusted:true,grants,packageAPI:ctx.package})`. The same importer supplies packaged `.wasm`, `.mjs` and associated files; there is no second automatic executable downloader. Use a distinct extension ID and declare dependencies/ownership for cascading unload. The [C++ Worker Lab](../examples/wasm-compute/README.md) demonstrates a bundled binary, user-triggered analysis and wrapper cleanup. See the separate [extension manifest/adapter/bridge contract](EXTENSION-RUNTIME.md); `extension.json` is not a replacement for the ZIP root `mod.json`.


## Independent simulations / total-conversion foundation

This build additionally accepts the **`simulation`** capability. Mods can register
simulation providers, run several independent worlds at once, supply their own
physics/world/rule services and take foreground control without patching native
player or renderer internals. Use `render`, `input` and `workers` capabilities for
those optional services. The older native dimension path remains unchanged.

See [SIMULATIONS.md](SIMULATIONS.md) for contracts and limits. The separate
`examples/simulation-lab/` package demonstrates two independently ticking rooms
with different gravity, per-world stores/scenes/cameras and a split-screen game
driver. In this updated build use **Mods → Download Simulation Lab ZIP**,
then import that ZIP normally. Alternatively build it with
`node tools/package-simulation-lab.cjs`. Importing the package into an older
game cannot install the engine changes; open the updated game first. Do not
import the repository/source ZIP or the unfinished `mods/cubic-planet` draft. This is not automatic reuse of vanilla mobs, fluids or chunk meshes in
custom worlds, nor a finished cube-planet mod. The capability is additive; older
builds reject it during manifest validation.
