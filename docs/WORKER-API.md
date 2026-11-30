# Worker Manager API and protocol

The worker foundation is implemented inside `index.html`, preserving the single-file/file-URL distribution. No build step or new runtime dependency is required. The main entry points are `WorkerManager`, `WorkerProtocol`, `WorkerIntegration`, and the developer-accessible **`window.EngineWorkers`** pool. Architecture audit and next work: [WORKER-PLAN.md](WORKER-PLAN.md), [FOUNDATIONS.md](FOUNDATIONS.md).

## What actually migrated

- **`world.generate`**: deterministic base columns, caves, ores and height/biome preparation. The main thread applies pending neighbouring features and decorates in queue order, not worker completion order.
- **`chunk.mesh`**: greedy/cutout/liquid geometry, UV/light/material attributes, triangle normals and bounding sphere preparation. Main creates/uploads Three.js geometry and atomically publishes all opaque/water/glass buffers.
- **`storage.encode`**: RLE, chunk JSON preparation and existing ZIP/DEFLATE save preparation.
- **`storage.decode`**: old ZIP or raw JSON decoding and chunk-wise parse preparation, including manual JSON import. Existing save schema/ZIP format remain unchanged.

Entity, physics, environment and asset **categories** are ready for registration, but no idle placeholder workers or unrelated new simulations were added. There are four production task types sharing one pool, not seven permanently running workers. Nearby AI/physics remain synchronous; GPU wind/cloud animation has no heavy CPU wind simulation to offload. Rendering never uses OffscreenCanvas here.

### Authority and correctness

Workers receive owned snapshots, not `world`, live chunk arrays, Three.js objects, DOM, camera, input or audio. A returned result does **not** modify the world automatically.

- Generation publication checks world epoch, chunk identity, revision and empty state. Parallel base preparation commits/decorates in nearest-first queue order, preserving pending feature and tile semantics.
- Mesh snapshots include the padded one-voxel halo, light/meta arrays and biome/height data. Publication checks the owner **and all nine captured chunk identities/revisions/states**, world epoch and atlas revision before creating GPU resources. `Mesher.publish` then performs its existing final revision/identity check.
- Block/metadata/light invalidation cancels obsolete mesh work. Urgent edits keep the existing synchronous correctness barrier immediately before rendering; they never wait for a worker or neighbouring lighting readiness.
- Movement/view scans reprioritize useful work and drop obsolete preparation. World reset cancels world/save scopes and advances save write revisions; stale saves cannot overwrite a new world. Atlas changes cancel mesh tasks and retire old worker bootstrap versions.
- Save snapshot capture copies authoritative arrays and tiles synchronously for a consistent point in time. RLE/stringification/ZIP run later; localStorage writes remain main-thread and revision/epoch guarded. Load requests also have request-revision/epoch guards.

The CPU kernels are **shared implementations**: iterable `Terrain.generateBaseSteps` / `carveCavesSteps`, `Mesher.greedySteps` / `buildDataSteps`, `prepareMeshData`, and storage functions. Selected pure methods are serialized into a classic Blob Worker bootstrap using their own source; there is no second hand-maintained meshing or terrain algorithm. Synchronous reference wrappers remain available for urgent work/tests and existing engine callers.

## Pool policy and lifecycle

- Lazy start on submission; idle workers retire after **30 seconds**. Page hide shuts the manager down; persisted page restoration initializes a new pool. World changes cancel scopes but allow the warm pool to serve the next world.
- Coarse-pointer devices / reported memory ≤2 GB: at most **one** worker. Other devices: at most **two**, also capped by reported cores minus two, minimum one. Missing hardware hints conservatively choose one. More categories do not create more workers.
- A sustained frame-time heuristic lowers concurrency after four slow one-second observations and restores the hardware cap after eight fast observations. `setLimit` is also available. Busy workers finish before an excess slot retires.
- At most **128 pending tasks**. Higher-priority submissions may evict lower-priority queued tasks at capacity; otherwise `QUEUE_FULL` is thrown. Engine streaming handles backpressure and retries, rather than crashing its frame loop.
- Streaming holds at most `max(2, 2 × worker limit)` generation preparations and the same number of mesh preparations. Snapshots are prepared lazily at dispatch, not for the entire world queue.
- Priority order: `critical` (0), `high` (1), `normal` (2), `low` (3), `background` (4). Within a class: proximity, then submission time. Priorities can change while queued/running.
- Higher-priority work can preempt a **replayable `payloadFactory` task**, up to twice per task for ordinary priorities to prevent starvation; critical work may always preempt a lower-priority replayable task. Native preemption terminates/replaces the worker and restarts the pure task later. Cooperative fallback preemption occurs at a context check/yield. Non-replayable transferred tasks are not silently restarted with detached data.
- Queued cancellation settles immediately; busy workers receive cancellation and check it at yield boundaries. A worker still busy after **150 ms** is terminated/replaced. No result from a cancelled task is applied. Cancellation is not rollback for side effects: handlers must be pure preparation work.
- Initialization timeout: **8 s**. Default execution timeout: **30 s**; save/load use **60 s**. A crash/message failure/timeout fails the active task and replaces the slot; initialization failure or three crashes selects cooperative mode. `retryWorkers()` explicitly retries native workers. Repeated engine-kernel errors back off and select cooperative execution for that chunk rather than spin every frame.
- Blob URLs, listeners, task payload references and timers are released on completion/retirement/shutdown. Diagnostics retain only 64 recent task records and eight worker-failure records.

## Register and submit on the central pool

Register trusted engine task code; **this is not a mod loader or security sandbox**. Handler source runs in the worker, so it must be self-contained (or use explicitly bootstrapped helpers), not close over main-thread variables. Validation stays on main and should be inexpensive. A fallback defaults to the same handler and must yield during expensive loops.

```js
EngineWorkers.register('physics.bounds.v1', {
  category: 'physics',
  validate: p => p && p.points instanceof Float32Array && p.points.length % 3 === 0,
  validateResult: r => r instanceof Float32Array && r.length === 6,
  handler: async function bounds(p, ctx) {
    const out = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    for (let i = 0; i < p.points.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        out[j] = Math.min(out[j], p.points[i + j]);
        out[j + 3] = Math.max(out[j + 3], p.points[i + j]);
      }
      if (i % 3072 === 0) await ctx.cooperate();
    }
    return out;
  }
});

// Treat originalPoints as an immutable snapshot while the task exists.
const handle = EngineWorkers.submit('physics.bounds.v1', {
  scope: WorkerIntegration.scope(),
  key: 'region-12:revision-7',
  priority: 'low',
  distance: 32,
  payloadFactory: () => {
    const owned = originalPoints.slice();
    return { payload: { points: owned }, transfer: [owned.buffer] };
  },
  onProgress: fraction => { /* optional lightweight UI/diagnostic update */ }
});
const result = await handle.promise; // check your region/entity revision before applying
```

Do not pass live chunk buffers in a transfer list: native transfer **detaches** the sender's ArrayBuffer. Mesh integration copies a halo snapshot and transfers that owned snapshot. Generated chunk/mesh output buffers transfer back automatically. Storage keeps an immutable replayable snapshot and uses structured cloning into the worker so preemption/recovery can reuse it; its legacy base64 result is a string for localStorage compatibility. Plain objects/arrays/typed arrays are the intended payload representation, not application class instances/functions/GPU handles.

| API | Meaning |
| --- | --- |
| `register(type, {category, handler, fallback?, validate?, validateResult?})` | Register a unique namespaced task type. Categories: `world`, `chunk`, `entity`, `physics`, `environment`, `storage`, `asset`. New registrations roll idle worker versions; busy old-version tasks finish before retirement. |
| `submit(type, options)` | Returns `{id, requestId, promise, cancel(), setPriority(priority, distance)}`. Options: `payload` + `transfer`, or replayable `payloadFactory`; also `scope`, `key`, `replace`, `priority`, `distance`, `onProgress`, `timeout`, `requestId`, `forceFallback`. |
| `key` / `replace` | Within scope+type, duplicate keys return the same handle. `replace:true` cancels the previous task first. Different task IDs cannot consume each other's responses even if a caller uses the same request ID. |
| `cancel(id, reason?)` / `cancelScope(scope)` | Cancel pending/active tasks; promises reject with `code: 'CANCELLED'`. Cancellation does not publish partial data. |
| `reprioritize(id, priority, distance)` | Update scheduling priority/proximity. Handle `setPriority` calls this. |
| `setLimit(n)` | Adjust pool width within the hardware cap; it is not a request for unlimited threads. |
| `snapshot()` / `requestStatus()` | Inspect detailed counters/queues/timings/category distribution, or explicitly ask native workers for status. |
| `disable(reason)` / `retryWorkers()` | Use cooperative mode / retry native workers. In-flight native tasks fail on disable; callers may resubmit owned snapshots. |
| `sharedBuffer(bytes)` | Returns an optional ≤16 MB SharedArrayBuffer **only** when `crossOriginIsolated === true` and the constructor exists, else null. No engine task requires it. Synchronization of custom shared data remains the caller's responsibility. |
| `shutdown()` | Cancel everything, terminate all workers, revoke URLs and release resources. Further submission is rejected; initialize a new manager to resume. |

Framework constructor: `new WorkerManager({bootstrap?, limit?, workerFactory?, urlAPI?, initTimeout?, taskTimeout?, idleTimeout?})`. The running game uses **EngineWorkers**; do not make a separate pool per subsystem. Factory/time overrides are useful for deterministic lifecycle tests. Context methods are `ctx.check()`, `await ctx.cooperate()`, and `ctx.progress(0..1)`.

Promises should be awaited/caught by consumers. The manager also attaches an internal rejection observer so lifecycle cancellation never creates a stray unhandled rejection before a consumer attaches. Do not interpret a cancelled promise as an empty successful result.

## Version 1 wire protocol

All envelopes contain `v:1`, `kind`, and a string `requestId`. Task messages also have a string `taskId`. The manager validates version/kind/IDs before dispatching responses and runs each task's payload/result validators. Invalid or mismatched worker envelopes retire that slot instead of publishing data.

| Kind | Direction | Fields / meaning |
| --- | --- | --- |
| `init` | main→worker | `requestId` is this slot's initialization ID. |
| `ready` | worker→main | Matching init ID, `status:'idle'`; tasks do not start before this. |
| `task` | main→worker | `taskId`, `requestId`, registered `type`, validated `payload`; optional transfer list is supplied to postMessage separately. |
| `result` | worker→main | Matching IDs, `result`, elapsed `ms`; output ArrayBuffers are collected/deduplicated and transferred. |
| `error` | worker→main | Matching IDs, `{error:{code,message}, ms}`. Messages are capped; no entire world/payload is logged. |
| `cancel` | main→worker | Matching task/request IDs; marks the running context cancelled. |
| `cancelled` | worker→main | Acknowledges cancellation when the handler observes it. Late results are ignored by settled-task and engine revision checks. |
| `progress` | worker→main | Matching IDs, finite `value` in [0,1], at most ten updates/second per handler context. No geometry is streamed in progress messages. |
| `status` | either direction | Explicit status query using the slot request ID, reply `status:'idle'|'busy'`. Not a per-frame heartbeat. |
| `shutdown` | main→worker | Close worker; manager additionally terminates it for deterministic cleanup. |

Task errors: `TASK_ERROR`, `CANCELLED`, `WORKER_FAILURE`, `QUEUE_FULL`, `TASK_TIMEOUT` (cooperative timeout), `ZIP_UNAVAILABLE`, or a handler's own short code. Generic worker failure/timeout deliberately does not replay detached payloads. Engine generation/meshing retry fresh snapshots; storage can replay its immutable snapshot or select its cooperative ZIP fallback.

## Browser/mobile compatibility and fallback limits

Uses **classic Blob Web Workers**, structured clone, typed arrays and transferable ArrayBuffers. There is no module-worker, SharedWorker, OffscreenCanvas, Atomics or cross-origin-isolation requirement. Existing application syntax/WebGL requirements still apply. Modern iOS Safari/Android browsers support these baseline mechanisms, but physical Safari/Android hardware was **not** tested; touch emulation and Chromium WebGL1 are not Safari tests.

- `worker-src blob:` must be allowed by deployment CSP. Denied/unavailable workers, initialization failure and file-URL restrictions select cooperative mode. No attempt is made to bypass CSP.
- ZIP workers import the **same pinned JSZip 3.10.1 CDN dependency** already used by the page, only when needed. If worker-side import fails (CSP/network), storage retries on the cooperative path using the loaded page library. Existing CDN/offline requirements are unchanged.
- Without workers, there is one cooperative CPU lane. Shared iterators check for cancellation and yield using ordinary timers, with an approximately **2 ms soft slice** (4 ms in workers). A kernel step/typed-array copy is not preemptible mid-statement; this is not a hard real-time guarantee. ZIP streams yield between DEFLATE blocks; JSON saves are prepared/parsing per chunk, not one giant fallback parse. ZIP declared expansion and JSON size retain a 64 MB bound.
- Immediate interaction/collision, lighting BFS, authoritative decoration, urgent mesh barriers, snapshot copying, GPU uploads, localStorage writes and final import validation still have synchronous work. Best-effort unload save and the existing user-gesture JSON export remain synchronous exceptions. Very large edits, individual chunks or exports can still stall; the pool does not pretend to solve every old bottleneck.
- Handlers must cooperate and avoid external side effects. A stalled async fallback is released on cancellation/timeout, but a non-cooperative custom synchronous fallback can still block main; JavaScript cannot forcibly preempt main-thread code. Native workers can be terminated safely, but pure replay is necessary to restart their work.
- No numerical device FPS, thermal/battery or unlimited-world-memory claim is made.

## Diagnostics and verification

**F3** extends the existing debug overlay with active/limit/mode, pending/queued tasks, completed/failed/cancelled counts, stale results, initialization failures, last job elapsed time and per-priority queue counts. `EngineWorkers.snapshot()` additionally exposes each worker's status/current type/completions/elapsed time, per-category counts/elapsed totals, bytes transferred, recent wait/execution times and failure history. Times include async waits/yields; they are not CPU profiler samples. `WorkerIntegration.lastError/errors` expose integration retries. No duplicate dashboard or recurring status-message flood was added.

The combined suite passes **41 tests, zero failures** (including parent tests). `tests/workers.test.cjs` runs actual Blob Workers and covers registration/init, priority/proximity, dedupe/replacement, queued/running/scope cancellation, preemption, task error/crash recovery, malformed responses, ownership transfer, init/constructor/task timeouts, idle cleanup, cooperative priority/cancellation, terrain/mesh/normal parity, ordered decoration/pending neighbours, edit/atlas/world/movement invalidation, save format/write guards and Worker/SAB-unavailable phone startup/gameplay/save/load. Existing engine/environment/mobile suites continue to cover player/mob behavior, physics, uploads, presets, save validation and transparent boundary destruction.

The responsiveness comparison reports **both** elapsed preparation time and main timer gaps. The final software-Chromium run for 20 base chunks was 98.4 ms synchronous / 85.3 ms maximum timer gap versus 162.6 ms through the pool / 14.4 ms maximum timer gap. Transfer/scheduling/yield overhead can reduce total throughput while improving input opportunities. This is not a full-game FPS benchmark or a mobile hardware result; rerun on target devices.

## Language-extension lanes

The [multi-language foundation](EXTENSION-RUNTIME.md) reuses this WorkerManager/protocol for bounded, stateful WASM lanes (at most two extra workers, one on coarse-pointer devices), distinct from the native stateless kernel pool. They keep instances warm until unload, do not silently select a synchronous WASM fallback, and fault/terminate on cancellation or timeout instead of replaying a lost heap. The normal engine pool policy above is unchanged. Optional offline packaging embeds the same JSZip in save-worker bootstrap as on main.

## Automatic built-in C++ CPU kernels

Native `chunk.mesh` and `storage.encode` now lazily initialize embedded C++/WASM helpers inside this same native pool. Normals/bounds and save RLE use measured JS/WASM selection, preserve JS fallbacks and existing publication guards, and create no addon/mod or additional worker. See [CORE-COMPUTE.md](CORE-COMPUTE.md) for scratch caps, lifecycle, source/provenance and honest kernel-versus-end-to-end measurements. Main/urgent work stays cooperative JS.
