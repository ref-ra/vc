# Voxelcraft runtime APIs — version 1.0.0

Implemented in `index.html`; no bundler, extra runtime library, native extension, or server is required. This is an extension of the existing engine, not a replacement engine. The ownership audit and implementation plan are in [docs/RUNTIME-PLAN.md](docs/RUNTIME-PLAN.md). TypeScript declarations: [types/runtime.d.ts](types/runtime.d.ts). Executable architectural example: [examples/runtime-mod.mjs](examples/runtime-mod.mjs).

**Language-runtime foundation:** `VoxelRuntime.extensions` now manages runtime adapters, reviewed manifests, C/C++ WebAssembly (raw and modular ES6 glue), bounded worker lanes, binary ownership and a shared DTO bridge into these existing APIs. [Full contract / audit / compatibility](docs/EXTENSION-RUNTIME.md), [manifest schema](docs/extension.schema.json), [declarations](types/extensions.d.ts), [working C++ example](examples/wasm-compute/README.md). The standard JS game/mod APIs below are retained.

**Automatic core compute:** normal gameplay now uses built-in C++/WASM candidates for native chunk normals/bounds and save RLE, independent of addon activation. `engine:CoreCompute` and `VoxelRuntime.extensions.snapshot().builtInCompute` expose policy/counter/timing diagnostics. See [CORE-COMPUTE.md](docs/CORE-COMPUTE.md); this is selected CPU offload, not an FPS guarantee.

## 1. Host entry point and discovery

`window.VoxelRuntime` is a non-replaceable global reference. The runtime exists before `Game.init`; renderer/scene/camera/workers are initially null, then their live providers resolve the real initialized objects.

```js
const rt = window.VoxelRuntime;
rt.version;                         // '1.0.0'
rt.discover();                      // systems/classes/mods/dimensions/objects/resources/hooks
rt.inspect('engine:Physics');        // member descriptors; ordinary getters are not invoked
Object.keys(rt.systems);             // registered system IDs, including new mod systems
rt.systems['engine:world'];           // actual authoritative World, not a copied snapshot
rt.systems['engine:renderer'];        // actual current Three renderer
rt.classes.list({extends:'engine:RuntimeEntity'});
rt.classes.describe('engine:RuntimeEntity');
rt.diagnostics;                      // last 100 owned errors, phase/message/time
```

The bootstrap catalog connects the existing lexical engine objects once: Game, world, player, Player, Entities, Mobs, Physics, Interaction, Graphics, Environment, Avatar, CoreCompute, Input, AudioSystem, Save, Resources, ChunkManager, Terrain, Mesher, Atlas, Blocks, Items, Settings, Scheduler, Events, WorkerIntegration, Sky, Weather, Particles, Inventory, RenderQuality, Viewport, TouchControls, THREE, HUD, Menus, Screens, ResourcePack, plus live renderer/scene/camera/workers providers. The class catalog includes the actual Rand, Noise, GrowBuf, Chunk, World, MeshBuilder and WorkerManager constructors and the three extension base classes.

**New registrations automatically appear in discovery and live system lookup.** They do not require a new host wrapper or a hardcoded name list. System registration is not automatic scheduling: a system explicitly subscribes to a phase with `ctx.hook`. Registered native classes are their real constructors; creating another World or extending Player's internals does not magically replace the active engine singleton. Use the supported dimension/entity paths below, or an explicit scoped patch.

IDs are bounded `owner:Name` strings. Mod IDs use lower-case letters, digits, `_`, `.`, `-`, start with a letter, and have at most 64 characters. `engine` is reserved. Worker task IDs use `owner.task` instead, matching the existing worker protocol. Registries are separate; avoid reusing an ID across object/system/resource/class categories. `inspect` resolves class, system, resource, object, then dimension. Proxy traps and explicitly registered dynamic system providers are executable code; inspection is not a sandbox.

## 2. Trusted mod loading, permissions and dependencies

**In-game ZIP importing:** use **Packs → Imported**, then select/review packages separately in **Create world → World mods** or a saved world's **Edit mods**. Only the launched world's selected code runs; remembered approval never enables global startup. The manager uses this same runtime—not a reduced mod API—and never executes an imported map/mod just by importing it. See [ZIP format, authoring and safety guide](docs/MOD-FORMAT.md), [manifest schema](docs/mod.schema.json), and [working starter package source](examples/starter-mod/README.md). The Mods screen can generate/download that starter ZIP without console commands or a server.

ZIP mods receive `ctx.package` for packaged files, JS/JSON modules, HTML/CSS/GLSL/WASM assets and owned Blob URLs. Standard programmatic mods receive null unless their trusted host supplies `packageAPI`. Both use the same classes/systems/hooks and capability declarations; `permissions:["*"]` is expanded to all known capabilities by the package importer before runtime approval. IndexedDB/WebCrypto are optional for session-only use. The importer is discoverable as `VoxelRuntime.systems['engine:modPackages']`; its native methods can be inspected using the normal runtime tools.

There is no unsolicited mod download or implicit trust. Host code may still import/review JavaScript and explicitly approve programmatic activation:

```js
const permissions = ['classes','systems','events','entities','physics','render'];
const ctx = await VoxelRuntime.mods.load({
  id:'my_mod', version:'1.0.0', engine:'^1.0.0', permissions,
  dependencies:{}, optionalDependencies:{}
}, context => {
  // Register classes, systems, hooks and owned resources here.
  // Optionally return a cleanup function, or resolve one asynchronously.
}, {trusted:true, grants:permissions});
```

- Every requested capability must be known and explicitly granted. An undeclared capability is denied through the context API. The context and its API groups are frozen; calls are revoked on unload and stay revoked if the same mod ID is later loaded again. Old unregister/patch-removal closures cannot remove newer registrations.
- Capabilities: `classes`, `systems`, `events`, `entities`, `physics`, `render`, `dimensions`, `workers`, `resources`, `audio`, `input`, `ui`, `network`, `bindings`, `patch`.
- Required dependencies must already be active and version-compatible. An optional dependency may be absent, but if installed must be compatible. Cross-owner class inheritance/composition/interface use, system/resource lookup and worker-task use require a declared dependency. Instantiate a local subclass/adapter rather than owning another mod's instances.
- Versions are numeric `major.minor.patch`. Ranges support `*`, exact versions, `=`, `>`, `>=`, `<`, `<=`, `^`, `~`, and whitespace-separated AND comparisons. Correct zero-major caret bounds are enforced. No prereleases, wildcards like `1.x`, `||` or hyphen ranges.
- Duplicate mod/system/class/resource/task IDs and concurrent patches to the same method are rejected. There is no implicit replacement or hot-reload migration. Unload/remove the old registration only when it has no consumers, then register again.
- Activation exceptions roll back owned registrations, instances, listeners, hooks and cleanup registrations. Async activation has a 10-second timeout; cleanup callbacks have a 2-second timeout. These timers cannot interrupt a blocking main-thread loop. World transitions through the context are allowed only **after activation**, avoiding partially activated dimension switches.

**Trust boundary:** same-realm JavaScript can access window/DOM/fetch/storage, mutate raw engine objects, retain references or ignore this API. Permissions are cooperative lifecycle/approval checks, **not** a security sandbox. Shadow DOM is style encapsulation, not isolation. Workers and WASM do not make arbitrary code trustworthy. Infinite loops, hostile allocation, untracked timers/listeners and arbitrary mod side effects cannot be safely revoked or undone. Use `ctx.defer` for anything not managed by the runtime. Do not give untrusted scripts this context or load them into the main realm.

## 3. Dynamic classes, inheritance, contracts, composition and events

```js
ctx.classes.interface('my_mod:Usable', ['use']);
ctx.classes.component('my_mod:Charge', {
  charge(n) { this.energy += n; this.emit('charged',this.energy); }
});
ctx.classes.define('my_mod:Battery', {
  extends:'engine:RuntimeValue',
  interfaces:['my_mod:Usable'], components:['my_mod:Charge'],
  properties:{energy:0, labels:[]}, // fresh plain-JSON defaults per instance
  initialize(data={}) { this.energy = data.energy || 0; },
  methods:{ use() { this.charge(1); return this.energy; } },
  metadata:{purpose:'New gameplay concept, not a built-in item type'},
  bindings:{create:true, methods:['use']} // optional explicit foreign exports
});
const battery = ctx.classes.create('my_mod:Battery',{energy:2});
const off = battery.on('charged', console.log);
battery.use();
ctx.classes.isA(battery,'my_mod:Usable'); // true
ctx.classes.isA(battery,'my_mod:Charge'); // true
ctx.classes.release(battery);           // tracked disposal, removes object listeners
```

`ctx.classes.register(id, Constructor, options)` accepts ordinary JS/compiled-TS classes. Use real `extends`/`super` to override inherited behaviors or extend another mod's class. Base ancestry is detected from registered prototypes; `options.base`, if supplied, must actually be inherited. Class options include version, abstract, kind, interfaces, components, metadata and binding exports. `get(id,range='*')` requires a compatible class. Host `rt.classes.get(id)` instead returns undefined for a missing class; `require(id,range)` throws.

`define` supports an initializer, prototype method/accessor descriptors, independent JSON default properties, statics and behavior components. Component members are copied by descriptors, without invoking getters. Own methods explicitly override components. Conflicting component members require an explicit own-method resolution. Components do not run constructors or initialize private fields; initialize state in the consuming class. Use ordinary inheritance for private-field classes. Abstract classes, interfaces and components cannot be instantiated through the registry; JS itself does not enforce registry abstractness when a caller directly invokes a constructor. Interfaces check named prototype methods at registration, not full TypeScript signatures.

`list({owner,kind,extends})`, `describe(id)` and `isA(instanceOrClassId,id)` expose ownership, version, ancestry, interfaces, components, metadata, member descriptors and tracked instance count. `unregister(id)` refuses live instances or dependent subclasses/interfaces/components; engine classes cannot be removed. Registry-created instances are tracked. Raw `new Constructor()` instances are not tracked, attached, persisted or automatically disposed.

`RuntimeValue` supplies `on(name,fn) -> off`, `emit(name,...args)` and `dispose()`. Listener exceptions are diagnosed and that listener is removed. Call `super.dispose()` from overriding disposal methods. Normal JS properties and methods remain extensible; metadata is descriptive, not an automatically generated editor/schema/migration system.

## 4. Shared systems, events, resources and supported overrides

```js
ctx.systems.register('my_mod:power',{watts:5},{
  metadata:{kind:'power-grid'},
  save:grid=>({watts:grid.watts}),
  load:(data,grid)=>{ grid.watts=data.watts; }
});
ctx.systems.get('other_mod:power','^1.0.0'); // declared dependency required
ctx.events.on('other_mod:changed', data=>{});
ctx.events.emit('my_mod:changed',{value:1});
ctx.events.onEngine('blockBroken',(x,y,z,definition)=>{});
ctx.resources.register('my_mod:target',renderTarget,target=>target.dispose());
ctx.defer(()=>clearInterval(myTimer));
```

Shared systems are live objects. System registration returns an unregister function; system disposal is explicit via `defer`. System `save`/`load` callbacks are opt-in and synchronous. Resource registration returns the resource and tracks an explicit disposer; texture/material/render-target ownership is not guessed, and this is not a reference-counted asset cache.

Runtime notifications: `system:registered/unregistered`, `class:registered/unregistered`, `object:created`, `entity:spawned/destroyed`, `dimension:created/entered`, `mod:loaded/unloaded`, `runtime:start/stop`. Context event emission must use its own namespace; subscriptions may listen across mods. Runtime notifications use their documented host names, not mod namespaces. `onEngine` bridges actual legacy events and unsubscribes on unload. The legacy bus now returns unsubscribe functions without changing existing built-in listener behavior. Context listener errors cannot escape into built-in simulation.

`ctx.patch(systemId, method, function(next,...args){...})` wraps an existing own writable function. `next` calls the original with the original receiver, at most once. One patch per system/member is permitted. Errors restore the original and fall back to its result (without invoking it twice); an exception from the original still propagates rather than being hidden; unload restores the original if the slot is still owned by this patch. Patches are a trusted advanced tool, not arbitrary virtual replacement of every engine subsystem. Prefer hooks and subclasses; do not patch engine lifecycle/renderer internals unless you understand their invariants.

## 5. Actual engine lifecycle hooks

`ctx.hook(phase, callback, {priority:0}) -> off`. Lower priority values execute first. Except activation, cleanup and queued dimension transitions, hooks are **synchronous**; returning a Promise is diagnosed and disables the callback.

| Phase | Real invocation / required capability |
|---|---|
| `update(dt)` | Unpaused, ready game frame; `systems` |
| `tick(dt)` | Existing 20-Hz simulation step, after built-in tick; `systems` |
| `input({keys,buttons,player})` | Actual input state on each simulation frame; `input` |
| `beforeRender(frame)` | Before the coordinated main/shadow/environment render; `render` |
| `afterRender(frame)` | After final direct OR composited render; `render` |
| `start({seed,dimension})` | World start/load/transition; `systems` |
| `ready({dimension})` | Chunk loading/spawn correction has completed; `systems` |
| `stop()` | Game stops; `systems` |

`frame` contains `{dt,renderer,scene,camera,runtime}` with actual Three objects. Render passes can render their own scene/camera/target, or draw an overlay after the engine. Each callback restores render target, viewport, scissor/test, autoClear, clear color/alpha, scene fog/override material even on error. It does **not** undo arbitrary scene mutations, camera changes, raw GL state or asset changes. Restore those with your own try/finally. Set `renderer.autoClear=false` inside an overlay pass to preserve existing color. Explicitly dispose pass targets/materials with owned resources. No renderer-state snapshots are allocated when no custom render hooks exist.

A failing regular hook is disabled; a failing entity callback destroys that custom entity, not the built-in engine. Dimension update/tick errors suspend those dimension callbacks while retaining edits. Errors are bounded in diagnostics. Serialization failures fail the save rather than silently discarding the entity or replacing the disk save. Code already running cannot be preempted.

### Real custom entities

Extend `engine:RuntimeEntity`, then use `ctx.entities.spawn(classId,data)`, `list()` or `destroy(instance)`. Merely registering or `classes.create`-ing an entity does not attach it to the world.

- Feet-centered `{x,y,z,w,h}`, velocity, stepHeight and onGround use the existing synchronous AABB physics. `ctx.physics.move(ownedEntity,dx,dy,dz)` runs the same sweep/step logic as native actors. Context moves are limited to 16 blocks per axis per call; entity positions use the engine coordinate range, half-width is at most 16 and height at most 128. Use teleports for larger discontinuous moves. Custom solid entities contribute `bounds()` boxes to **actual** Physics.collectBoxes/move/intersects, excluding their own collider. `solid` requires `physics` approval; rotating shapes still use declared axis-aligned bounds.
- Supply a Three Object3D `mesh` with `render` approval. It is attached to Game.scene, positioned after updates, and participates in the real renderer. Put model offsets under a group because root position follows feet. Use `animate(dt)` with bones, Skeleton, SkinnedMesh or AnimationMixer as appropriate. There is no new GLTF/FBX parser, retargeter or built-in character asset importer.
- Lifecycle: constructor → onSpawn(runtime) → update(dt)/animate(dt), tick(dt), interact(event) → onDestroy() → dispose(). Ray targeting chooses the nearest block/native mob/custom box, and the real use/attack input path calls `interact({action,player,runtime,hit})`. Native block placement/mining is not substituted while a custom target is selected.
- Default persistence is true. `serialize()` must return finite plain JSON; `restore(data)` restores it. The constructor receives saved data before attachment. The base constructor copies only declared scalar body fields, and base restore copies only x/y/z, never methods/mesh/disposal ownership. Override these with validation of your own DTO fields for new state; arbitrary instance/GPU objects/functions are never serialized automatically. `persistent=false` creates a transient object.
- `ownMesh=true` disposes per-object geometry/materials on destruction, preserving existing shared terrain materials. Use `ownMesh=false` and resource-owned disposal for shared assets; ordinary textures, mixers and external allocations need explicit cleanup when applicable. Owned mesh skeletons are disposed once per skeleton on destruction.

### Actual dimensions and portal primitives

Extend `engine:RuntimeDimension`. Its configurable fields are `seed`, `spawn`, `terrainTask`, `terrainPayload`, `decorate` (default false); lifecycle is `onEnter(previous)`, `onLeave(next)`, `update(dt)`, `tick()`, `serialize()`, `restore(data)`, `dispose()`.

```js
ctx.dimensions.create('my_mod:moon','my_mod:MoonDimension',{seed:'moon-1'});
await ctx.dimensions.transition('my_mod:moon');
await ctx.dimensions.transition('engine:overworld',[.5,80,.5]);
```

Creation instantiates a real registered dimension and verifies its spawn/task/dependencies. Transition is queued to a microtask so interaction/update iteration is not re-entered. It resolves after the world switch, **not** after terrain has finished loading; use `ready` for that. Rejected transitions must be caught. Only one authoritative dimension is active/simulated/rendered at a time. Transition preserves edited chunk snapshots, custom objects, per-dimension time/weather/state, and carries the current player inventory/survival/mode between dimensions. Without an explicit position, a visited dimension resumes its saved position; a new one uses its spawn. New/loading worlds cancel the old epoch's terrain/mesh/save work. Built-in procedural entities/mobs/particles reset exactly as on a normal world reload; they are not newly made persistent. Scheduler/pending procedural work also resets. Inactive dimensions are snapshots, not background worlds.

`terrainTask` selects a real task from the shared pool; default is `world.generate`. Result must satisfy the built-in terrain schema: CHUNK_VOL=32768 Uint8 blocks/meta, 256 Uint8 biomes/height, and 256 cols. Index: `(localX<<11)|(localZ<<7)|y`. Blocks/biomes are checked against engine definitions; cols must contain the native column data if built-in decoration is enabled. A custom terrain task receives `{...terrainPayload,seed,cx,cz}`. Only validated, current-epoch results are published, then existing lighting/meshing/streaming runs. No custom dimension renderer, collision implementation or worker pool is required.

The shipped example demonstrates a visible animated beacon, a ray-interactable portal and worker-generated flat dimension with return portals and saved edits. A portal can instead test bounds in `update`, contribute collision, render to its own target in a custom pass, and queue traversal. **Recursive destination-view rendering, simultaneous inactive-dimension scenes, swept player/camera orientation mapping and complete Nether/End gameplay are not implemented.** A custom render-target pass is supported, but not falsely presented as a renderer of an inactive world.

## 6. Worker integration

`ctx.workers.register('my_mod.task',spec)`, `submit(type,options)` and `snapshot()` use the existing bounded pool. See [docs/WORKER-API.md](docs/WORKER-API.md) for the production scheduler/protocol. Those ordinary context tasks do not create extra per-mod threads. Optional stateful language extensions use separately bounded WorkerManager lanes described in [EXTENSION-RUNTIME.md](docs/EXTENSION-RUNTIME.md). Handlers must be source-visible and closure-free; validators/fallbacks run in their documented realm. Supply cooperative work/yields for fallback latency. Transfer only explicitly serializable CPU data; no Three/native objects.

Context submissions have forced scope `mod:<id>`. Unload cancels that scope and unregisters owned task types. Host `EngineWorkers.unregister(type)` also cancels queued/running tasks of that type, increments the worker-code version and retires outdated idle workers. Custom registrations survive pool recreation on BFCache return. Terrain tasks are dimension-scoped by the engine and epoch-guarded. Built-in worker APIs remain compatible. No Worker/SAB/OffscreenCanvas feature is newly mandatory.

## 7. Save/load and unloading

Legacy version-1 worlds remain valid. With no extensions, output retains its previous shape/order. When needed, optional `runtime` version 1 stores:

- Exact active mod versions (code is never embedded or auto-executed).
- Active dimension, dimension class/owner/options/state and inactive edited-world/custom-object snapshots.
- Active custom object IDs/class IDs/data.
- Opt-in system IDs/versions/JSON state.

Load the matching trusted mods **before** importing a modded save. Missing versions/classes, duplicate/invalid owners, missing persistent systems, malformed chunk data, nested runtime saves, nonfinite/non-JSON/prototype-reserved values and oversized sections reject before reset. `Save.apply(data)` validates, captures a rollback snapshot, and restores the previous world if extension restoration throws. If that rollback also fails because arbitrary mod code misbehaves, it stops and reports the failure; it does not overwrite the prior disk save. This is not a transaction over arbitrary DOM/network/disk side effects executed by trusted mods. `Game.start` is the lower-level lifecycle path; use `Save.apply` for transactional import.

Safeguards: 64 mods, 2,048 registered classes, 1,024 systems, 4,096 tracked instances, 256 attached custom entities, 8 dimensions, 256 handles per binding session. State is normalized with JSON semantics (undefined object fields are omitted); cyclic or aliased object graphs, functions and non-plain instances are rejected. Plain JSON state defaults to 4 MiB per value; complete extension save section is at most 16 MiB (JSON character count). Inactive edited-world data must fit that section; ordinary per-world import remains limited to 1,024 modified chunks. A transition clones bounded snapshots on main; very large edited worlds can pause. The runtime does not claim chunk-database streaming, auto-migration or unlimited mod memory. localStorage quotas often fail well below those validation limits; use export, keep backups and moderate world sizes.

```js
await rt.mods.unload('my_mod');
await rt.mods.unload('dependency',{cascade:true,discardState:true});
```

Unload preflights the dependency tree, blocks live host-pinned subclasses, blocks the active mod dimension, and requires explicit `discardState:true` for stored inactive mod dimensions. Leave such a dimension first. It then revokes contexts, unloads dependents before providers, closes bindings, destroys owned entities/instances/dimensions, runs LIFO cleanup, unsubscribes events/hooks, unregisters systems/classes/tasks, disposes owned resources and restores owned patches. Export before unloading if you need mod state: destroying live objects is intentional and unloading is not a migration. Raw JS references can survive; their methods cannot be magically revoked. An unregister closure/cleanup callback should be idempotent. Async cleanup timeouts do not forcibly terminate its code.

## 8. Explicit language/UI/shader/network boundaries

### Data/handle ABI

A trusted adapter with `bindings` opens `ctx.bindings.open()` or `connect(MessagePort) -> close`. No arbitrary object/reflection/method access crosses this boundary. Requests/results are finite plain JSON (65,536 JSON characters per request/value), session-local integer handles and named allowlisted methods:

```js
const abi = ctx.bindings.open();
const handle = abi.request({op:'create',classId:'my_mod:Battery',args:[{energy:2}]});
abi.request({op:'call',handle,method:'use',args:[]});
abi.request({op:'release',handle});
abi.close();
```

Operations: `discover` (class descriptions without member descriptors), `create` (only owned classes with `bindings.create` plus `classes` permission), `call` (only that class's `bindings.methods`), `release`, `emit` (owned event name plus events permission). Calls are synchronous; Promise results/non-JSON values reject. Handles expire on release/close/unload and are not pointers or save IDs. Limit exported method side effects in the trusted adapter.

MessagePort envelope: request `{id,message:<operation>}`, response `{id,ok:true,value}` or `{id,ok:false,error}`. The port is a delegated capability, not authentication. A host may place untrusted HTML in a sandboxed iframe **without allow-same-origin**, pin the expected source during port transfer and grant only a narrow adapter. The browser test verifies such a guest cannot read parent runtime objects but can invoke a deliberately exported counter via its port. The runtime does not automatically create a secure origin/CSP/iframe host or impose CPU/message-rate isolation; do not combine allow-scripts + same-origin for same-origin untrusted frames.

### JavaScript / TypeScript / WASM C++ / Rust / Python

JS and compiled TypeScript use live objects/classes directly in the trusted main realm. `types/runtime.d.ts` describes the public context and discovery contracts; native engine objects retain engine-specific types. TypeScript source is not executed by the browser: compile it to JS using your chosen tooling.

WASM now has a first-class managed path, rather than requiring every mod to write its own loader:

```js
const session = await VoxelRuntime.extensions.load(manifest, {
  trusted:true, grants:manifest.capabilities,
  assets:{'compute.wasm':wasmBytes}
});
const answer = await session.call('add',[19,23]); // result.value === 42
await session.unload();
```

The generic adapter contract separates manager lifecycle, runtime-specific initialization/execution, owned resources and the versioned Core DTO bridge. Raw precompiled WASM and modular ES6 Emscripten-style factories are supported; C++ source is not compiled in the browser. The working example includes committed C++ source/binary, JS coordinator, binary histogram computation, async C++-originated world requests and an optional ZIP wrapper using the existing importer. Appropriate work defaults to a bounded `WorkerManager` lane; main-thread execution/fallback must be explicit for WASM without suitable workers. Threads/pthread pools are not enabled. See [the full extension contract](docs/EXTENSION-RUNTIME.md) for buffer/allocator ABI, supported glue, cancellation, resource budgets, capability detection, save behavior, CSP/mobile limits and test scope.

Legacy manual WASM adaptation through registered classes and `RuntimeBindings` remains available. Constructors, inheritance, JS closures, Three objects and arbitrary native pointers are **not automatically interoperable**. Model/render/animation operations stay in approved main-thread adapters and explicitly exported class methods rather than crossing a raw object-reflection RPC boundary.

Python is optional **future adapter work**: no Python interpreter/Pyodide is installed. A deliberately supplied interpreter can register a language adapter and reuse the same bridge protocol; code loading, startup/memory cost and browser/network permissions remain its host's responsibility.

### HTML/CSS, GLSL/WGSL and audio

`ctx.ui.mount(HTMLElement,css) -> ShadowRoot` adds an owned root/style and removes it on unload. This is real DOM/CSS, not a sandbox or automatically persisted HTML state. CSS is bounded to 64 KiB; host DOM input must still be trusted/sanitized. `ctx.audio.play(kind,position,definition)` uses the existing procedural audio system; actual playback still needs the browser's user-gesture unlock.

Custom Three materials, GLSL ShaderMaterial/RawShaderMaterial, uniforms and render targets can be owned resources on entity meshes or render passes. Existing grading uploads/presets still use `Graphics.loadGrade`, with no parallel settings/shader-upload system. WGSL requires a separately supplied WebGPU adapter/backend; this WebGL renderer cannot execute WGSL. No WebGPU/OffscreenCanvas requirement is introduced.

### Actual data transports, not an invented multiplayer backend

`ctx.network.register(id,{send(data),subscribe(handler)->off,close(),bufferedAmount?})` returns `{send(data)}` and registers a discoverable data-transport system. Sends invoke the real transport; incoming JSON is validated and emitted as `'<owner>:network.message'` with `{transport:id,data}`. Payloads are bounded to 65,536 JSON characters; outgoing bufferedAmount above 256 KiB refuses more work. Unload unsubscribes/closes the transport. A test sends selected entity position data through real MessagePorts and updates its rendered custom entity through a validated receiver callback.

A supplied WebSocket/WebRTC adapter can implement that transport, but endpoint setup, CORS/CSP, secure context, authentication, authority, sequencing, reconciliation, reconnects and server storage are not implemented by this API. There is **no built-in multiplayer service or automatic replication of native world/player state**. Explicit mod-defined DTOs/state adapters are required; never apply arbitrary incoming classes/methods directly to the host.

## 9. Running and verification

Run the unchanged single-file game normally. For the optional ES-module example:

```sh
python3 -m http.server 8765 --bind 0.0.0.0
# open http://localhost:8765/index.html, start a world, then browser console:
```

```js
const sample = await import('./examples/runtime-mod.mjs');
const ctx = await sample.installRuntimeExample();
await ctx.dimensions.transition('sample:flat');
// Use the return portal, or:
await ctx.dimensions.transition('engine:overworld');
await VoxelRuntime.mods.unload('sample',{discardState:true});
```

Development browser dependencies (not game dependencies): playwright-core, @sparticuz/chromium, three@0.128.0, jszip@3.10.1. Run `node --test --test-concurrency=1 tests/*.test.cjs` with Chromium's required system libraries/CHROME_PATH. This sandbox additionally uses `LD_LIBRARY_PATH=/tmp/al2023/lib`. Runtime tests keep browser web security **enabled**, removing the packaged Chromium default disable-web-security flag for the iframe test. Type-check declarations with `tsc --noEmit --strict --lib ES2020,DOM types/runtime.d.ts`.

Verified in software Chromium: real discovery/ownership/dependency/version checks; inheritance/interfaces/components; live entity frame/tick/physics/raycast/render/SkinnedMesh animation; both custom render paths and state/error recovery; actual terrain worker/fallback; dimension/portal traversal; edited-world/entity/system compressed persistence; invalid/failed-load rejection and rollback; real WASM export; sandboxed iframe/MessagePort handles; data transport state application; BFCache-style worker recreation; activation rollback; unload cleanup/revocation; the shipped example. Prior gameplay, mobile, environment and worker suites remain included. Hardware Safari/iOS/Android/Firefox, network servers, thermal behavior and frame-rate improvements are **not** claimed from these tests. Browser gesture, origin/CSP, localStorage quota and optional API limits still apply.

### Runtime-increment validation — 2026-11-28

Final combined run: **58 passed, 0 failed**, approximately 64.7 seconds in this sandbox. This includes 16 runtime integration cases plus their suite and all 41 prior reported checks. Inline-script/example syntax checks, strict TypeScript declaration checking and `git diff --check` also passed. These are software-browser correctness checks, not hardware FPS or security certification.

### ZIP importer follow-up — 2026-11-28

The combined run now includes `tests/mods.test.cjs`: real mod file inputs, review/enable/disable/remove/export controls, inert code before consent, multi-file CommonJS/circular/JSON modules, packaged GLSL/Blob assets, native ESM/WASM asset loading, dependency order and rollback, corrupt/unsafe ZIP rejection, starter/source parity, actual starter portal/dimension/worker lifecycle, IndexedDB and remembered non-startup approval/reloads/safe mode, storage-denied session fallback and touch layout/drop isolation. See docs/MOD-FORMAT.md for importer-specific limits and host CSP requirements. The former 58-check run above is retained as historical validation of the runtime increment.

Final ZIP-importer combined verification: **69 passed, 0 failed**, approximately 136.5 seconds; strict TypeScript declarations and starter/source synchronization also passed. This includes every previous suite plus the 10 new importer integration cases and their suite.

## 10. Managed language extensions and optional offline packaging

`VoxelRuntime.extensions` (also `engine:extensions`) exposes `registerAdapter`, `capabilities`, `validate`, `load`, `unload`, `snapshot`, a reusable bridge endpoint registry and owned binary-resource accounting. Language instances reuse native mod permissions, dependencies, revocation and cleanup; they do not replace JS/TS mods or introduce another simulation API. Extension bridge methods cover bounded world reads/guarded writes, dimensions, owned entities, native movement, events, resources and existing allowlisted bindings. Main adapters retain the full approved Core context for rendering, components, models and animation.

Default limits: eight language instances, two additional worker lanes (one with coarse pointers), logical aggregate reservations plus per-instance module/buffer/linear-memory budgets. `pthreads:false` is intentional even under cross-origin isolation. Shared buffers require real isolation; ordinary transfers do not. Export failure/cancellation faults a session; explicitly unload/reload instead of replaying into a different heap. Stateless compute-only sessions are omitted from required saved-mod IDs; gameplay-owning extensions retain native save requirements. This does not serialize executable assets or heap/interpreter stacks.

`node tools/sync-extension-runtime.cjs --check` verifies maintainable source/embedded single-file parity. `node tools/package-extension-example.cjs` packages the C++ demo through the existing ZIP format. `node tools/package-offline.cjs` optionally embeds locally installed exact Three.js/JSZip versions into an offline HTML, including **save-worker JSZip**, and writes third-party license notices; it does not change the normal CDN page. Players need no build or native compiler.

Tests and honest unsupported cases are documented in [EXTENSION-RUNTIME.md](docs/EXTENSION-RUNTIME.md). The precompiled example is real C++/WASM; glue tests exercise a labeled modular-factory contract fixture, not an emsdk build matrix. No Python/Lua interpreter, automatic TypeScript compiler, native process host, pthread support or physical Safari/Android certification is claimed.

Language-runtime release verification: **137 passed, 0 failed** in the full sequential software-Chromium run (~400s), plus **17/17** focused extension checks after formatting/re-embedding. Strict declarations, source/embedded/template synchronization, C++ provenance, syntax and whitespace checks passed. This is not physical-browser/device certification.


### Native Fieldcraft presentation (additive)

`engine:PlayerExperience` and `engine:CraftingGuide` are discoverable using the existing systems permission. They own native contextual hints, bounded transient receipts/save status and a read-only view of native recipes; they do not alter inventory transactions or world serialization. Native `Inventory.addToPlayer` emits `playerItemsAdded(name, acceptedCount)` only for amounts accepted, and successful result-slot crafting emits `itemsCrafted(name, actualCount)`. Subscribe through the existing `ctx.events.onEngine` grant; notification events do not grant inventory mutation permissions. Direct `Inventory.add` calls do not emit pickup events. Native hints yield to custom dimensions/runtime-entity targets rather than guessing mod rules. [Behavior, controls and limits](docs/FIELDCRAFT-UPDATE.md).


### Held bow action

`engine:BowDraw` owns the transient native draw/release state. `cancel()` abandons a draw without firing or spending ammunition; managed input reset and world reset cancel it too. `Items.get('bow').onUse` now **begins a held action**, rather than spawning an immediate projectile. Successful release emits additive `bowReleased(charge)` (0–1). Subscribe through the existing event grants; this is not a new permission or persistent provider. Custom held-weapon mods should cancel a native draw when taking exclusive control. See [draw/update boundaries](docs/DRAW-AND-LIGHT.md).


### Render-pipeline demand and diagnostics

`engine:RenderPipeline.snapshot()` reports the actual WebGL backend/Three revision, drawing-buffer size, latest native pass submissions, draw/triangle/memory counters and bounded median/p95 CPU wall times for completed `Graphics.render` calls. It is not a GPU timer or a WebGPU implementation. Native automatic refraction is now visibility-driven; visible scene nodes can set `userData.requiresSceneCapture=true` for custom scene-color/depth consumers not using native water/glass materials. Hide/remove the lifecycle-owned node or delete the flag to release demand. Player quality settings still take precedence. Direct `Environment.capture()` remains eager and restores the caller's target/layer mask; its optional boolean is used by the native planner. Existing render permissions/hook state isolation remain unchanged. See [scope and measurement caveats](docs/RENDERING-MODERNIZATION.md).

### Native survival/combat additions

`engine:ShieldGuard.hand()` reports the currently valid guard hand, or null. Guard is computed from current controls, inventory and input lifecycle rather than persisted as a latched flag. `Player.damage(amount,cause,knock,impact=null)` preserves existing calls; an optional world-space `{x,z}` impact explicitly makes directional shield blocking possible. Native melee/arrows supply it; old mod damage, environment damage and explosions do not implicitly become blockable. `shieldBlocked` emits `(incomingAmount, hand)` through the existing event bus. `engine:CombatFeedback.recover(seconds)` sets the native cooldown and its UI denominator together; the existing Interaction fields remain accessible. `engine:CarrotCrop` supports native planting checks; no new world authority or worker pool is introduced.

`engine:RendererChoice` owns the boot-time context preference, persisted separately as `voxelcraft_renderer_v1` with values `auto`, `webgl2`, `webgl1`. It does not replace the live renderer. UI restart is blocked for any running world. Actual backend/fallback is reported separately from the saved request. New native blocks append to the old registry and use the same worker mesh/save contracts; new mob types are `boar`, `rabbit`, `cave_spider`. See [survival scope and compatibility](docs/SURVIVAL-AND-COMBAT.md).

### Native dungeon encounters and equipment geometry

The existing registry exposes `engine:DungeonWorld`, `engine:DungeonActors`,
`engine:DungeonTraps` and `engine:SolidTools` alongside the existing native
systems. These are built-in implementation systems, **not a new mod permission
or alternate runtime**. Maintain their embedded source with
`node tools/sync-dungeons.cjs` (`--check` verifies parity).

Native `Mobs.spawnMob(type, x, y, z, options)` continues accepting the stable
`zombie`, `skeleton` and `creeper` IDs. Optional native appearance fields are
`variant` (`whole`, `headless`, `one_arm`, `crawler`, `miner`, `ragged`) and, for
skeletons, `role` (`sword`, `archer`). Save snapshots include these plus optional
validated TNT ignition fields. Display names are Walking Dead, Curse Bone and
TNT Miner; old IDs must not be renamed in saves. Custom entities, dimensions and
mod-item model paths remain unchanged.

`worldInfo.rules.hostiles` still means **enabled** on disk. The **Disable
hostiles** checkbox is its UI inverse. Ordinary darkness/night/Nether hostile
spawn paths are removed; native encounter spawning requires an intact overworld
spawner tile. New tiles optionally carry `encounter: 'dungeon' | 'mineshaft'`
and finite `charges`. Old untagged tiles remain supported. Setting the current
world toggle removes native hostiles but does not revoke trusted entity APIs or
remove primed TNT/environmental traps. See
[Dungeons & hostiles](docs/DUNGEONS-AND-HOSTILES.md) for generation ownership,
cache bounds, save behavior and actual scope.

### Native waterways and navigation

The existing system registry exposes `engine:Survey`, `engine:Watercraft`,
`engine:Fishing`, `engine:AquaticLife` and `engine:WaterModels`. Native classes
`engine:Boat` and `engine:Aquatic` extend `RuntimeEntity` and use the existing
object manager for interaction, rendering, disposal, saves and dimension ownership.
These implementation systems add no new permission or worker/render pipeline.
Boat snapshots include `wood` (`oak`, `birch`, `spruce`), finite position/yaw
and health; aquatic snapshots include `species` (`fish`, `turtle`, `crab`,
`jellyfish`), `variant` (0–7), position/yaw and health. Import validation checks
these fields in active and stored dimensions. Riding, fishing charge/flight and aquatic wander goals/velocities are transient.

`Survey.parse(tokens)` validates three numeric/relative coordinates.
`Survey.teleport(destination, structure=false)` starts guarded asynchronous travel,
returns a preparation message and exposes its completion promise as `Survey.pending`.
Do not mutate world state around that promise; native epoch/serial guards cancel
travel on a world change. Structure lookup is bounded and not guaranteed to find
a site; custom dimensions cannot implicitly generate overworld terrain.

The existing event bus emits `fishingCatch` with `{item, treasure}` only on
a successful resolved minigame. `Fishing.use()` begins a held charge; `Fishing.update(dt)` advances charge,
releases the ballistic float when the initiating control is released, and runs
the bite/minigame state. `Fishing.draw`/`Fishing.charge` are transient aiming state;
`Fishing.state.phase` is `flight`, `wait`, `bite` or `reel` while cast.
`Fishing.cancel()` removes transient cast/charge resources and restores aim FOV
without generating rewards or accidentally launching the float. Clock faces use existing actor-light sampling.
Maintain the embedded modules with `node tools/sync-waterways.cjs` / `--check`;
chat command maintenance also uses `tools/sync-game-features.cjs`. See
[waterways controls and scope](docs/WATERWAYS-AND-NAVIGATION.md).

### Native Life Towns and personalities

The existing trusted system registry exposes `engine:LifeSites`,
`engine:LifeTowns`, `engine:WorldEventDirector`, `engine:Personality`,
`engine:LifeCombat` and `engine:RagerMount`. `engine:LifeActor` extends the
native `RuntimeEntity`. These are implementation systems, not new permissions,
a second AI loop or a multiplayer service. Types for the stable data surface
are in `types/runtime.d.ts`.

```js
const traits = ctx.systems.get('engine:Personality');
traits.register('my-mod:watchful', [0.2, 0.8, 0.7, 0.9, 1]);
const personality = traits.create('stable-entity-key', 'my-mod:watchful');
// Values: aggression, courage, social, caution, loyalty; each is in [0, 1].
// Persist the resulting DTO with your own entity; label alone is not enough.
```

Profiles are shared across native actor types. Register profiles on every mod
activation; registration itself is not serialized and has no unregister helper.
Avoid overwriting base profiles. Concrete trait values and their label are saved
on each actor, so already-saved actors retain their traits without the profile.
Custom labels do not implicitly add a Rager behavior branch or make one tameable:
only naturally friendly native Ragers qualify. Custom actors can consume these
same traits using their existing update/combat/interaction hooks.

`LifeTowns.title()` returns Traveler / Heroic Knight / Black Knight.
`LifeTowns.change(townId, delta, reason)` adjusts global and local reputation,
records a bounded incident and emits feedback. `LifeTowns.hostile(townId)` uses
local memory, global reputation, alarms and town strictness. `LifeTowns.actors(id)`
returns live runtime actors (possibly frozen when distant).
`LifeSites.locate('life_town' | 'bandit_outpost')` performs bounded seeded lookup;
it does not guarantee construction or a result. Use native Survey travel for
verified landings rather than mutating player coordinates around generation.

`WorldEventDirector.start(townId, type)` returns false for unsupported/ineligible,
busy or disabled-hostile events. Types: `bandit_raid`, `merchant_arrival`,
`celebration`, `creature_threat`, `guard_patrol`, `special_trading_day`.
`cancel(town)` explicitly clears an event without raid-loss/reward side effects.
Do not bypass its major-event lock or treat event labels as proof of an enemy kill.
Distant event actors and timers freeze; event resolution is only local.

Engine events, observed with `ctx.events.onEngine`:

- `townDiscovered`: `{id, site}`.
- `townReputation`: `{town, delta, reason, title, global, local}`.
- `townTrade`: `{town, item, cost}` after a successful paid exchange.
- `townEvent`: `{town, type, phase, success?}`; phases include `cancelled` and
  `aftermath`. Not every internal timer phase emits a separate event.
- `ragerTamed`: the runtime actor instance, not a portable JSON snapshot.

Actor snapshots include position, key, kind, town/home, concrete personality,
health, optional equipment/event, Rager natural friendliness/trust/cooldowns,
taming/owner ID and follow/stay. Paths, targets, mesh animation and riding are
transient. `LifeTowns` version-1 save data also persists `playerId`, reputation,
town histories/rosters/stores and events; this is saved once per world outside
individual dimensions. Missing legacy owner IDs on already-tamed actors migrate
to the world's single-player identity. Ownership is local recognition, not
cryptographic identity. Never change `playerId` to commandeer a mount.

No arbitrary block reconstruction, unlimited settlement history, cross-dimension
companion teleport or full distant economy is provided. See
[Life Towns scope and verification](docs/LIFE-TOWNS.md). Sync maintained sources
with `node tools/sync-life-towns.cjs` and verify with `--check`.


### Native world profiles and map templates

`engine:WorldPacks` coordinates the existing Worlds/Save/ModPackageManager APIs.
`worldInfo.modProfile` is `{version:1, mods:[{id,version,hash?}], builtins:{style,
coordinates,explorer,ruler,shader?}}`. SHA-256 hashes pin known exact ZIPs;
required dependencies are materialized into each launched world's profile.
It is selection data, **never an imported grant of code trust**.

- `profile(data)` reads/validates a profile or derives legacy `runtime.mods`.
- `launch(data?, options?)` returns `Promise<boolean>`; verifies packages,
  requests review when needed, saves/leaves the current world, unloads tracked
  providers, loads the selected dependency graph, fully validates and restores.
  Missing requirements return false with feedback, not a stripped world.
- `importFile(file)` stages JSON/map ZIP as an inert template, returning
  `Promise<boolean>`. `Save.importFile` delegates here; it no longer plays an
  imported world immediately.
- `createTemplate(id)` returns a new saved-world ID or false; it never launches
  gameplay. Template IDs come from `WorldPacks.templates`, not guessed values.
- `bundle(data)` returns `Promise<{blob,missing}>`; `exportData(data)` downloads
  a map ZIP. `Save.exportFile`/`Worlds.export` now use this asynchronous path.
- `edit(worldId)` opens the world's selection UI after saving/leaving gameplay;
  `saveEdit()` preserves the world ID/data while changing only its profile.

`Save.validate(data,true)` is **staging-only** validation: it bounds/validates
native data while deferring unknown item/block/runtime-provider lookup. Never
use it as permission to call Game.start or execute map code. Launch always runs
full `Save.validate(data)` after exact approved providers are active. Existing
runtime object/class/system/dimension save contracts are unchanged.

Map archives have `world.json` and optional `mods/<id>.zip` only. Directory and
streaming CRC/length checks reuse `ModArchive`; map-specific caps do not weaken
ordinary executable ZIP checks. World IndexedDB schema 2 adds `templates` in
place, retaining the existing index/data and separate package store. Template
JSON and each created copy are independent; deletion is referentially safe.
The low-level trusted runtime inspector/manager remains for integrations (not a
player-facing global enable switch). Same-realm code is still not sandboxed.
See [format, controls and explicit limits](docs/WORLD-PACKS.md).
