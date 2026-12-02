# Multi-language extension runtime — foundation v1

JavaScript remains the coordinator and owner of gameplay, rendering, DOM and authoritative mutable state. This increment adds managed execution environments, not a second engine. It does **not** promise that WASM is faster than JavaScript, automatically migrate game systems, interpret every language or make arbitrary code safe.

## Automatic core integration follow-up

The previous C++ lab was optional and was not a gameplay optimization. The game now has [automatic built-in CPU backends](CORE-COMPUTE.md) for native mesh normal/bounds preparation and save RLE, running in the existing EngineWorkers pool without mod entries or approvals. `extensions.snapshot().builtInCompute` exposes those native diagnostics; built-in kernels do not incur addon RPC/lifecycle overhead. Per-workload measurements may select JS. This is a real core connection, not a claim that every system is ported or FPS improved.

## Repository audit and integration decisions

Before implementation, the repository's tracked engine, runtime, workers, declarations, all example mods, tests, tooling, schemas and documentation were inventoried. Key existing ownership boundaries:

| Existing owner | Reused by extensions |
| --- | --- |
| `RuntimeModManager` / frozen `ModContext` | Approval, capabilities, versions, dependencies, revocation, activation rollback, cleanup and cascading unload |
| `RuntimeBindings` | Allowlisted class construction/method calls, integer handles, component/model/animation-facing adapters |
| `WorkerManager` / `workerRuntime` | Classic Blob workers, priorities, bounded queues, transferable results, cancellation, deadlines, termination and diagnostics |
| `ctx.resources` / `Resources.disposeTree` | Native resource registration/dependency checks; existing GPU disposal and shared atlas exceptions |
| `World`, dimensions, runtime objects, Physics, Events | Actual engine operations; no duplicate simulation/render/physics implementations |
| `ModPackages` / `ctx.package` | Existing reviewed ZIP loader and packaged binary/glue assets |

The source lives in four focused modules under `runtime/extensions/`: `manager.js`, `wasm.js`, `bridge.js`, `resources.js`. `node tools/sync-extension-runtime.cjs` embeds those exact sources into `index.html`; `--check` detects drift. This is author tooling only. Running the game still needs no build, source-module server, compiler or new runtime library.

### Worker lanes, deliberately separate instances

The game retains its existing terrain/meshing/save pool. Stateful language instances use a **bounded additional lane per worker extension**, implemented with the same `WorkerManager` and protocol, rather than putting a persistent WASM instance into an arbitrarily retired/stateless terrain worker. At most two worker extensions are admitted (one on coarse-pointer/mobile environments), each with concurrency one. Thus total worker capacity is bounded but can be up to two native + two extension workers, or one + one on mobile. Extension lanes stay warm until unload instead of the native pool's 30-second idle retirement. Priorities order work **within** a lane; this is not one global CPU priority queue or OS CPU-time isolation.

## Discovery and a first call

```js
const manager = VoxelRuntime.extensions; // also engine:extensions
manager.capabilities();
manager.snapshot();

const manifest = /* reviewed extension.json */;
const session = await manager.load(manifest, {
  trusted: true,
  grants: manifest.capabilities,           // deliberate host approval, not automatic trust
  assets: { 'compute.wasm': wasmBytes }     // ArrayBuffer / view; source is snapshotted
});
const answer = await session.call('add', [19, 23]);
console.log(answer.value);                 // 42
await session.unload();
```

Alternatively pass `packageAPI: ctx.package` from an explicitly reviewed ZIP mod. The manager does not fetch executable URLs, install native compilers, download interpreters or silently enable extensions. `session.call()` is asynchronous as a host API; a **main-thread** WASM export is still synchronous CPU work unless the supplied runtime/export genuinely yields.

The optional [C++ Worker Lab](../examples/wasm-compute/README.md) has both a developer ES-module example and an existing-importer ZIP wrapper. Import the ZIP with Mods → Import ZIP → Review & enable, start a world, then click **Analyze block snapshot**. It snapshots the current native chunk, counts block IDs in precompiled C++, and displays the result without changing the world. Disable the wrapper to cascade cleanup to its dependent language instance. No compiler is required to use it.

## Manifest and validation

Executable validator: `manager.validate(manifest)` returns a normalized independent copy. Editor schema: [extension.schema.json](extension.schema.json). TypeScript: [types/extensions.d.ts](../types/extensions.d.ts).

```json
{
  "format": "voxelcraft-extension",
  "formatVersion": 1,
  "id": "cpp_compute",
  "version": "1.0.0",
  "api": "^1.0.0",
  "runtime": "wasm",
  "entry": "compute.wasm",
  "modules": [],
  "requiredModules": ["vc"],
  "capabilities": ["resources", "workers", "systems"],
  "resources": {"memoryPages": 256, "bufferBytes": 16777216, "moduleBytes": 8388608},
  "execution": {"thread": "worker", "fallback": "reject", "timeoutMs": 10000},
  "dependencies": {}
}
```

- ID, version, API range and dependencies reuse native runtime conventions. Dependencies may be ordinary JS mods or language extensions and must already be active. There is no automatic dependency downloader. Exact supported range syntax is documented in APIs.md.
- `entry` and `modules` are safe package-relative paths, not URLs. `modules` lists required **files** (up to 32); all must exist before activation and count against the combined module-byte budget. It does not imply automatic dynamic linking of arbitrary WASM shared libraries.
- `requiredModules` declares raw WASM **import namespaces**, e.g. `vc` or `env`. Actual unresolved imports still reject instantiation. Main-thread hosts can supply `options.imports`; workers get only the fixed `vc` imports plus controllable `env.memory` when requested.
- `resources` is a required capability because every instance has an owned ledger. Other capabilities must be declared **and** explicitly granted; `*` is not a language-extension wildcard. Worker mode requires `workers`.
- `execution.thread`: `worker`, `main`, or default `auto`. WASM auto prefers workers and, by default, **rejects** if unavailable. `fallback:"main"` is an explicit author choice suitable only for small bounded exports. Worker-constructor/CSP failures do not silently replay detached data or expensive work on main.
- Timeout defaults to 10 seconds, with a 10–60,000 ms accepted range. Per-call timeouts may reduce, not increase, it. Native activation retains its 10-second activation deadline. Browser compilation/instantiation speed and main-thread blocking are not real-time guarantees.
- `requiredFeatures` may require `wasm`, `workers`, `sharedMemory` or `pthreads`. Unsupported required features fail before execution. `pthreads` is currently always false.
- `runtimeOptions` belongs to the registered adapter. The core manager does not encode future Python/Lua interpreter settings. The WASM adapter validates its own raw/Emscripten options below. Unknown top-level fields reject rather than silently changing behavior.

## WASM formats, imports and memory ABI

### Raw `.wasm`

The adapter compiles and instantiates an existing binary, invokes `_initialize` when exported, and exposes named numeric exports. Buffer computation requires exported `malloc` and `free`. A usable linear memory must be exported as `memory` (or, for glue, exposed by the factory). Scalar-only modules need not export memory. `i64` export results may be JavaScript BigInts; input arguments in this initial ABI are finite numbers, not arbitrary C++ structs or BigInts.

Built-in imports under `vc`:

| Import | Meaning |
| --- | --- |
| `signal(i32 code, f64 value)` | Append a bounded numeric signal to this call's result (up to 256); not a synchronous callback into gameplay |
| `command(i32 utf8Pointer, i32 byteLength) -> i32 ticket` | Queue a JSON bridge request (up to 128, 64 KiB each) while executing an export; main dispatches it after the export returns |

Example C++: `inspect_world()` writes `{"method":"core.world.read","params":{"positions":[[0,63,0]]}}` through `vc.command`. JavaScript receives the command's structured result in `result.bridge[ticket]`. **C++ does not synchronously read live main-thread objects from a worker.** To use an async result in C++, the coordinator explicitly supplies it to a subsequent export. Commands from work spanning a world epoch/dimension change are discarded; there is no automatic application of arbitrary stale CPU results. Hosts must also check their own chunk/entity revisions before committing computed intents. Batches are ordered, not atomic transactions.

### Modular Emscripten glue

Use a bundled, **non-pthread**, modular ES6 factory (`-sMODULARIZE=1 -sEXPORT_ES6=1`, browser/worker target), not a global script that expects `Module` to appear on window:

```json
{
  "entry": "compute.mjs",
  "modules": ["compute.wasm"],
  "runtimeOptions": {"format":"emscripten", "binary":"compute.wasm", "factory":"default"}
}
```

The adapter imports the supplied `.mjs` from an owned Blob URL and awaits its factory with `wasmBinary`, `noInitialRun`, bounded packaged `locateFile`, quiet print callbacks and `vcImports`. `_function` Emscripten naming is recognized. Export `malloc`/`free` and needed functions; expose `wasmMemory` or a current `HEAPU8` view. The example includes an Emscripten JS library and memory postlude plus author build commands. Async factory initialization and Promise-returning exports are awaited; Asyncify/JSPI transformations are **not generated by this manager**.

All referenced data files must be listed; relative ES-module imports inside the glue are not rewritten. Supply bundled glue rather than a module graph. Browser URL/module loading, CSP and toolchain-specific runtime settings still apply. This is not full Node, POSIX, dynamic-library, filesystem, C++ thread or every-Emscripten-build compatibility. `vc_shutdown` / `_vc_shutdown`, if exported, runs on orderly shutdown; abrupt worker cancellation cannot guarantee C++ destructors/shutdown execution.

### Binary workload boundary

```js
const id = session.buffers.create(blockSnapshot); // one owned snapshot, original stays attached
const task = session.submit({
  export: 'histogram',
  args: [{buffer:0}, blockSnapshot.byteLength, {buffer:1}],
  buffers: [{resource:id}, {byteLength:256*4, output:true}]
}, {priority:'low', timeout:5000});
const result = await task.promise;
const counts = new Uint32Array(result.buffers[1].buffer);
```

`{buffer:index}` becomes an allocated pointer **only inside the owned WASM instance**. Inputs are copied into linear memory; requested outputs are copied out before allocations are freed in reverse order. Views are reacquired after memory growth. This unavoidable linear-memory boundary is not described as zero-copy. Temporary allocations are freed even after a trap. Whole-instance unload drops remaining memory references.

A `{resource:id}` input consumes an exclusive ledger handle and transfers that ArrayBuffer to the worker without another input-snapshot copy. A `{data:typedArray}` input is copied to a safe snapshot so a caller cannot accidentally detach a live chunk. Raw caller-supplied transfer lists are not supported. Outputs transfer back using the existing WorkerProtocol. Consumed handles are not restored on failure/cancellation. `{byteLength:n,output:true}` creates a zeroed temporary output buffer. At most 16 buffers and 256 arguments per workload; 32 pending workloads per instance. Batch substantial work rather than crossing the JS/WASM boundary per block.

## Universal Core bridge

`session.bridge.request({method,params})` and `batch([...])` accept finite plain JSON; they do not deserialize executable classes. Single requests/results are bounded to 65,536 JSON characters, batches to 128 commands, world position/edit lists to 256 entries. Native capability and dependency checks are retained.

Built-in endpoints:

- `core.discover`, `core.mod.info`: version, available endpoint/capability descriptions and class metadata.
- `core.world.read`: loaded block snapshots plus world epoch/dimension. Unloaded cells return null.
- `core.world.setBlocks`: requires matching epoch/dimension, ready world, valid loaded positions/native block IDs. Uses the actual `World.setBlock` pipeline (lighting, tiles, height, mesh invalidation and events), not direct array writes.
- `core.dimensions.current/create/transition`: existing context dimension API.
- `core.entities.list/spawn/destroy`: existing owned runtime entity API. IDs are opaque native runtime IDs, not foreign pointers. Foreign entities cannot be destroyed through this bridge.
- `core.physics.move`: native Physics via the owned context, with existing movement validation.
- `core.binding`: the existing `RuntimeBindings` discover/create/call/release/emit protocol. Use owned, explicitly exported class methods for component/model/animation behavior.
- `core.events.subscribe/poll/unsubscribe/emit`: existing events, bounded DTO queues. Up to 32 subscriptions, 128 retained events, eight delivered per poll; oldest events drop on overflow. Event data over 8 KiB is not queued. This is a polled asynchronous callback boundary, not lossless high-rate streaming.
- `core.resources.register/get`: existing context JSON-compatible resources. Binary assets use ledger handles; Three/GPU objects are never JSON-serialized.

Rendering/model/animation objects stay on main. A trusted JS adapter registers actual runtime classes/components and builds meshes/animations using the existing Three/Resources APIs; foreign code calls **explicitly exported** methods or a narrow host endpoint. No glTF loader, animation graph, duplicate renderer, global-reflection RPC or automatic C++/Python inheritance translation is invented.

Hosts can add reusable endpoints with `manager.bridge.register(name, capabilities, (state,params)=>...) -> off`, where `state.ctx` is the real approved context. Return DTOs, validate arguments and use existing APIs. Register host endpoints at startup or `ctx.defer(off)` when an endpoint belongs to a mod. Host registrations are trusted code, not exposed as arbitrary guest registration. JavaScript/compiled TypeScript adapters have the complete existing frozen `ModContext`, including global system discovery, resources, patches, render hooks and mod lifecycle—no reduced duplicate API is substituted.

Runtime-to-runtime communication is coordinated through retained session handles (`await otherSession.call(...)` / `submit(...)`) or explicit host bridge endpoints. Route DTOs and owned snapshots, not live engine objects or foreign pointers. Dependency leases provide shared binary-asset access; this foundation does not create an unrestricted peer-to-peer interpreter RPC network.

## Resource ownership and limits

`session.buffers` supports `create`, `retain`, `copy`, `shared`, `release`, `snapshot`. Resources live in a central ledger registered through each extension's `ctx.resources`; dependency leases require the same native provider dependency checks. An exclusive ArrayBuffer can be moved only by its owner. Leased buffers cannot be moved, and consumers cannot release another owner's lease. Actual `SharedArrayBuffer` access requires cross-origin isolation; shared buffers are not transferable.

Default per-extension reservations: 256 linear-memory pages (16 MiB), 16 MiB workload/ledger buffers, 8 MiB total module assets. Manifest maxima: 4,096 pages, 64 MiB buffers, 32 MiB modules, subject to aggregate admission limits:

| Limit | Normal | Coarse-pointer/mobile |
| --- | --- | --- |
| Instances | 8 | 8 |
| Extension worker instances | 2 | 1 |
| Reserved linear-memory pages | 4,096 (256 MiB) | 1,024 (64 MiB) |
| Ledger + in-flight logical buffer bytes | 128 MiB | 32 MiB |
| Module asset bytes | 32 MiB | 32 MiB |

These are **controllable logical reservations**, not a browser heap meter or hard security boundary. Worker copies, WASM heaps, JS glue, snapshots returned to callers, GPU objects, compiler temporaries and browser bookkeeping can consume additional physical memory. Imported `env.memory` created by the adapter gets an explicit maximum; internally exported/toolchain memory can only be checked after initialization/calls and the instance faulted if over budget. Arbitrary glue/native import side effects, hostile allocations or blocking main-thread loops cannot be safely constrained by these APIs. Custom supplied main-thread imports must respect ownership; raw engine references and intentionally shared foreign memories are the trusted host's responsibility.

Existing shared GPU assets continue using the existing native resource/disposal rules. The new ledger does not traverse/dispose another mod's meshes or the atlas. Binary lease accounting is conservative, including consumer reservations.

## Adapter interface and future languages

```js
const remove = manager.registerAdapter('future-language', {
  detect() { return {supported:true, worker:false, defaultThread:'main'}; },
  validate(manifest) { /* validate/normalize manifest.runtimeOptions */ },
  async create(env) {
    // env: manifest, snapshotted assets, execution, options, ctx, bridge,
    // resources, AbortSignal, own(cleanup). Register cleanup BEFORE awaiting.
    return {
      async execute(request, options) { /* return structured result, or a task handle */ },
      async dispose() { /* interpreter/module-specific orderly shutdown */ }
    };
  }
});
```

Adapters must honor ownership, declared execution modes, deadlines/cancellation and capability boundaries. A runtime cannot be unregistered while instances use it. The built-in `javascript` adapter accepts an explicitly trusted `options.factory(env)` returning this session shape; it does not eval TS or move closures to workers. Existing JS mods need not convert to extensions.

C/C++ and Rust can target the WASM ABI. Lua/Python can later supply deliberately packaged interpreters and implement the same DTO bridge/adapter. No Lua, Python/Pyodide, Rust compiler, native service, native process runtime, interpreter auto-download or all-language implementation is bundled. This foundation does not require those runtimes to be added to VoxelCraft Core.

## Lifecycle, failures and persistence

- Initialization uses native approval/dependency/activation rollback. Adapter `env.own` callbacks register early emergency cleanup, including workers created before instantiation completes. Late-created owned resources are disposed if activation has already ended.
- Export failure, cancellation, timeout or lost worker faults the instance, revokes its bridge and stops its worker. Results are not silently replayed into a fresh heap. **Unload and reload** explicitly to recover. Diagnostic histories are bounded and appear both in manager snapshots and the native diagnostics.
- Orderly unload uses the existing mod manager, dependency preflight and cascades. It revokes contexts/bindings, releases native entities/classes/resources, cancels pending work, attempts bounded runtime shutdown, terminates workers and revokes Blob URLs. Asynchronous cleanup is bounded; synchronous code on main cannot be forcibly interrupted.
- `pagehide` immediately terminates extension workers and faults/revokes sessions. BFCache restore does not silently restart language heaps; unload/reload after restore. Retained host-side buffers remain owned until explicit unload/page destruction. No invisible worker keeps running behind the page.
- This version does **not** persist a WASM heap/interpreter stack or automatically reload executable assets from saves. A stateless computation-only extension with no classes, objects, dimensions, persistent systems or dependents is omitted from required saved-mod IDs, so using the lab does not make a world require its temporary worker after reload. Extensions owning gameplay state/registered types or serving another mod retain native exact-version save requirements. Persist supported DTO state through existing native systems/entities/dimensions, and load the exact extensions before restoring that state. Old JS mod persistence remains unchanged.

## Compatibility and offline distribution

| Capability | Behavior |
| --- | --- |
| Modern browser WASM + classic Blob workers | Preferred worker mode; module compilation inside worker |
| Worker unavailable/denied/CSP failure | Clear rejection; explicit small-work main fallback only, never implicit replay |
| WASM unavailable | Adapter detection fails; JS game/ordinary JS mods remain functional |
| SharedArrayBuffer unavailable / non-isolated page | Ordinary ArrayBuffer transfer continues; shared-buffer allocation rejects |
| Secure context + COOP/COEP isolation | Shared ledger buffers may be used; **does not enable pthreads** |
| Emscripten pthread pools / native C++ threads | Unsupported in this adapter; `pthreads:false` even on isolated pages |
| Local file URL | Raw supplied byte assets can run where browser permits Blob workers; fetching example files/ESM glue may be restricted. Use a small local HTTP server for developer examples |
| Restrictive CSP | Must allow the intended script/Blob worker/module execution and WebAssembly compilation (`wasm-unsafe-eval` where supported). The runtime does not weaken CSP or ask to disable browser security |
| Android/iPhone | Baseline WASM/typed-array/worker feature detection and conservative coarse-pointer budgets; browser/iOS version, memory limits and Blob/ESM restrictions vary |

`node tools/package-offline.cjs` optionally generates **releases/voxelcraft-offline.html** plus third-party license notices from locally installed **three@0.128.0** and **jszip@3.10.1**. It embeds both main libraries **and the save worker's JSZip**, without changing normal `index.html` or shipping npm/toolchains to players. The standard page still uses the existing CDN URLs. An optional resource pack, arbitrary mod downloads and developer example fetches are not magically cached. Generated output stays ignored; include the generated HTML and notices in offline distributions. Imported ZIP assets work without a CDN once the offline game is available.

Three.js is MIT. JSZip is dual licensed; the generated notices include its license file and the MIT option. No third-party resource pack is redistributed. Opening offline HTML at a different URL/origin/file path may use different browser storage: export worlds before changing how you launch the game.

## Verification and honest limits

Final sequential regression: **137/137 passed**, approximately **400 seconds** in software Chromium. The focused extension suite additionally passed **17/17** after formatting/single-file re-embedding (approximately 21 seconds). Source/embedded parity, all three existing downloadable mod templates, strict TypeScript declarations, C++ source/binary SHA-256 provenance, inline JavaScript syntax and whitespace checks passed.

`tests/extensions.test.cjs` uses real browser WebAssembly (compiled from the committed C++ source), classic workers, Blob modules and importer ZIPs with web security enabled. It checks manifest/trust/version/module/capability rejection, initialization, scalar/binary communication, retained input buffers, memory growth/limits, traps, async initialization rollback, activation-timeout/late-factory URL cleanup, hung disposal, deadlines, cancellation, worker-constructor denial, stale-world command rejection, direct native unload, dependency leases, native entities/components/physics/events, main/worker modular factory contracts, coarse-pointer shared buffers under actual COOP/COEP, WASM-denied detection and offline main/worker ZIP dependencies. The lab wrapper analyzes a real chunk and native bridge block edits exercise the existing mutation path.

The glue fixture is explicitly a **modular-factory contract fixture, not compiler-generated Emscripten output**. The shipped binary is real freestanding C++ built with Zig's LLVM toolchain; Emscripten author commands are supplied, but a full emsdk build matrix was not run in this environment. This distinction is intentional: raw C++ WASM and the glue contract are verified without claiming compatibility with every Emscripten version/output.

Mobile tests emulate coarse-pointer Chromium and test actual isolation headers; they are **not physical Safari/iPhone/Android certification**. Software-browser timer opportunities during worker computation are checked, not a WASM-vs-JS speedup or hardware FPS claim. No prolonged memory/thermal soak, hostile-code sandbox certification, interpreter compatibility or cross-browser threading parity is asserted. Existing native gameplay/mod suites remain part of the full regression gate.
