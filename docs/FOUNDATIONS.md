# Engine foundations after the worker increment

> Follow-up: [managed language extensions](EXTENSION-RUNTIME.md) now add WASM/raw and modular factories, bounded stateful worker lanes, a DTO bridge and owned binary-resource leases using the native runtime. The historical audit below is not a claim that these additions are still absent. GPU assets still use native disposal; it is not a universal asset/model loader or browser heap limiter.

> Historical worker-increment audit. The subsequent runtime/class/mod integration is implemented; see [the current runtime APIs](../APIs.md) and [runtime audit/plan](RUNTIME-PLAN.md). Networking, native-language ABI and asset-loader limits called out below should be read with those updates.

## Current ownership map

```
Main: input/DOM/audio/camera → immediate gameplay + collision
       authoritative world + pending features + lighting
       renderer/materials/atlas + GPU resource ownership
       localStorage / import validation / download gesture
                    |
       immutable revision-tagged snapshots
                    v
        EngineWorkers: one bounded shared pool
     priorities / proximity / keys / scopes / lifetimes
         | terrain base | mesh data | save/load |
                    |
           validated owned results / transfers
                    v
       main revision checks → commit / GPU upload
```

All seven task categories exist as scheduling/registration metadata. Only beneficial existing CPU kernels moved; no pathfinding, distant AI, asset-model parser, worker physics, modding or gameplay feature was invented. The task protocol separates CPU preparation from authoritative side effects, so future systems can adopt it without creating their own threads/message infrastructure. [Worker API/protocol](WORKER-API.md).

## Resource and asset management

**Current:** Atlas caches procedural canvases/pack images, CanvasTexture, item silhouette masks and resolved block texture indices. ResourcePack uses JSZip, Promise.all image extraction/decode and browser image APIs. Geometry/material cleanup uses Resources.disposeTree, with exceptions for shared atlas materials. Mob face textures and some scratch buffers are long-lived caches. There is no general reference-counted asset handle, model cache or asset memory budget.

**Bottlenecks/dependencies:** Large resource packs can decode many images simultaneously; Canvas atlas rebuilding/resizing and GPU upload remain main-thread work. Atlas changes affect mesh UV/material tables and worker bootstrap versions. Textures may be shared across actors/UI; disposing by traversal alone is not a complete ownership model. New GPU backends must preserve custom grading and material fallbacks.

**Next:** Introduce ownership/byte accounting and explicit retain/release handles first. Bound parallel image decoding and pack resolution/memory, then add cancellable asset-category parsing/preparation where Safari APIs support it. Maintain an Image/Canvas fallback rather than requiring OffscreenCanvas. Avoid moving raw browser/GPU handles through the CPU protocol without an explicit ownership adapter.

## Rendering architecture

**Current:** Main-thread Three.js/WebGL; per-chunk opaque/water/glass buffers; local terrain shadow pass, optional half-size opaque refraction capture, full-size grading/distortion and quarter-size bloom. GPU wind/cloud/fog/light shaders extend existing materials. CPU mesh generation/normals/bounds now prepare off-thread; urgent edits still use the same kernel synchronously. Custom GLSL upload is validated before replacing the previous material.

**Bottlenecks/dependencies:** GPU upload/pipeline compilation and complete urgent chunk rebuilds can spike frames. Transparent sorting is per chunk, not per face/OIT. Material registry and atlas are global; upload work is not scheduled by byte/time budget. Off-thread CPU work does not make GPU-heavy High/Ultra cheap.

**Next:** Record upload/mesh bytes and frame phase timings; add a bounded upload/publication budget with a separate immediate-edit policy, then investigate smaller mesh sections/incremental edits and versioned immutable material tables. Any future OffscreenCanvas renderer should be a distinct browser ownership adapter, not an excuse to move DOM or player input into workers now.

## Model loading and animation

**Current:** Procedural voxel item meshes share full atlas UVs/extruded silhouettes/category grips. Mobs/avatar are groups of primitive boxes with joint rotations, not imported skinned assets. There is no glTF/model parser, skeleton asset library, animation graph or model worker to migrate.

**Next:** Define model/texture/skeleton resource handles and coordinate/scale/attachment conventions before selecting a model format. Asset-category tasks can later parse CPU data and return typed geometry; main owns materials, GPU handles and animation presentation. Add animation data/version/lifetime checks before considering off-thread distant pose preparation. Do not build a second item pipeline beside the working one.

## Physics and simulation

**Current:** Immediate swept AABB player/mob movement, collision box collection from world arrays, block interaction/raycast and a 20 Hz scheduler for fluids/fire/redstone/falling blocks. Nearby mobs have capped population and simple pursuit/avoidance; no pathfinder. Entities, scheduled queues and general AI state are not persisted.

**Bottlenecks/dependencies:** Mutable world reads, entity side effects and interaction timing make whole-system asynchronous migration unsafe. Physics reuses scratch arrays; AI mutates actors/meshes; random gameplay state differs from deterministic terrain RNG. Large simulation/lighting queues remain main-thread pressure.

**Next:** Establish spatial snapshot formats and versioned **intent/results**, with main-thread authority and cancellation on entity despawn/world change. Pilot distant low-frequency AI/path preparation only after measuring costs. Spatial broad-phase/collision-data preparation may use physics tasks; never put the next player sweep behind an asynchronous reply. Preserve deterministic tick ordering where required.

## World, chunks and storage

**Current:** 16×128×16 arrays, halo snapshots, deterministic base worker kernel, ordered main decoration, scalar sky/block-light BFS and revision-checked mesh publication. Streaming bounds resident chunks; modified unloaded chunks are RLE snapshots in RAM. localStorage remains one save slot. Worker preparation preserves legacy JSON/ZIP, last-write revisions and tile/inventory consistency. Immediate edit barrier prevents visual starvation.

**Bottlenecks/dependencies:** Lighting's global mutable BFS/ring queues and decoration cross-chunk writes are the next expensive non-isolated CPU systems. Whole-chunk rebuild/upload remains the correctness fallback. Modified-world RAM and localStorage quota are not solved by workers. Snapshot copies, final save validation and browser storage APIs still block for large inputs. Unload cannot reliably await an async save.

**Next order:**
1. Add per-phase main-frame and worker-byte/queue telemetry on real phones; preserve correctness fixtures and baseline seeds.
2. Define immutable registry/material versions and resource ownership budgets, plus lifecycle cancellation tests.
3. Extract **lighting transactions** with bounded chunk/halo read/write sets and atomic multi-chunk publication. Do not blindly copy the global light queues into a worker.
4. Introduce chunk sections/dirty-region meshing and bounded GPU publication, retaining an explicit immediate-edit path.
5. Add a bounded persistent chunk store (e.g. IndexedDB), incremental snapshots/validation/export and recovery schema. Keep localStorage/save import compatibility and unload semantics explicit.
6. Add measured distant entity/physics preparation using reusable task categories and revisioned intents.
7. Add model/animation asset ownership and format parsing only when actual assets/formats are selected; no unused worker or parser stubs now.

## Performance monitoring and compatibility

F3 now includes real pool/queue/task counters and last elapsed time; EngineWorkers.snapshot supplies bounded per-category/worker/time/transfer diagnostics. Existing renderer counters, render-scale and view-distance adaptation remain. Worker concurrency reacts conservatively to sustained frame pressure and never exceeds the hardware/mobile cap. These are lightweight operational diagnostics, not a full profiler or device-specific optimizer.

Continue next with main-frame long-task/phase marks, task payload/output byte budgets, device memory measurements and repeatable hardware scenarios. Compare total throughput **and** input/frame latency; asynchronous preparation can take longer overall but reduce main-thread gaps. Do not label software-WebGL or touch emulation as actual Safari/iPhone testing. Test Safari suspension/bfcache, CSP-denied workers, memory-pressure termination, background tabs and battery/thermal behavior on devices before claiming production mobile performance.

No modding API, networking, new gameplay, new renderer or asset dependencies were introduced in this increment.
