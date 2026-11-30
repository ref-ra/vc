# Automatic core CPU backends — no mod required

## Correction to the first multi-language delivery

The language-runtime manager was built into the game, but the previous C++ Worker Lab was only an optional example. Normal gameplay did **not** use that example. Installing it was not a game-performance upgrade.

This follow-up connects precompiled C++ WebAssembly to actual **native chunk preparation and save encoding**, automatically. No import, mod approval, package installation, console command, browser compiler or external `.wasm` download is required. The JavaScript coordinator, native worker scheduler and GPU renderer retain their responsibilities. The optional lab remains a demonstration, not an acceleration switch.

## What normal gameplay now does

1. Already-visible native `chunk.mesh` remesh tasks lazily initialize built-in kernels **inside the existing EngineWorkers pool**. A cold first-visible mesh skips compilation/calibration so showing terrain is never gated on an optimization probe; see the [streaming repair](STREAMING-AND-WEATHER.md). Once a worker is initialized, eligible first meshes can use its selected backend too.
2. Large mesh batches may use C++ to accumulate/normalize vertex normals and calculate bounds. Axis-aligned voxel normals have an exact fast path; plants/liquids/non-axis geometry retain the general calculation.
3. Worker `storage.encode` tasks may use C++ for the existing run-length encoding of block/metadata snapshots. The legacy plain-number RLE/save format is unchanged.
4. JavaScript still performs terrain/greedy face generation, authoritative edits, publication/revision checks, gameplay and UI; the GPU still renders. This is not an all-at-once rewrite of every system or automatic translation of JavaScript into C++.

Synchronous/urgent main-thread work stays on the existing yielding JS reference implementation. It does not allocate or execute a WASM instance on the input/rendering thread. Before-unload/legacy synchronous save paths remain available. WASM, compilation, allocation or parity failures select JS without preventing the game from running.

## Choose what is actually faster

WASM is a candidate backend, not a mandatory path:

- First eligible remesh or save use in each native worker checks correctness and benchmarks representative normal/RLE workloads, including linear-memory copies, result allocation and conversion back into the legacy RLE array format.
- Startup selection requires at least a **15%** measured kernel advantage. Sparse and dense RLE are measured separately; a small transition-density sample chooses the corresponding policy.
- Normal batches below **4,096 vertices** use JS. Eligible batches refine startup selection with a bounded one-time comparison on actual geometry in each size bucket. C++ needs at least a **20%** advantage in that probe; otherwise that bucket stays JS. Only timings/decisions are retained, not chunk data.
- Kernel probes and JIT/compilation have a startup cost, repeated when the native worker is recreated. They are not counted as steady-state savings. The probes happen off main and do not mutate the world.
- Measured preferences are heuristics for the tested workload/hardware, not a guarantee that every future mesh in a size bucket has the same cost. Browser timer precision, JIT/GC, CPU load and device thermal state affect the decision.

### Example measurements, not an FPS promise

One software-Chromium run of the real core tests reported:

| Operation | JavaScript | C++/WASM including copies | Decision |
| --- | ---: | ---: | --- |
| Actual 24,576-vertex normal/bounds substep | 1.6 ms | 0.4 ms | WASM |
| Sparse 32,768-byte RLE probe | 0.075 ms | 0.05 ms | WASM |
| Dense 32,768-byte RLE probe | 0.25 ms | 1.375 ms | JavaScript |

The **complete** warmed chunk job (snapshot + JS meshing + normal processing + scheduling + result transfer) was approximately **12.3 ms automatic vs 12.1 ms JS-only** in that run: effectively flat/slightly slower, not evidence of a whole-game speedup. Other local runs varied. The tests print both the kernel timings and complete job timings instead of asserting that WASM must win.

This does reduce selected CPU substep costs; it does **not** establish improved whole-game FPS, faster world loading or faster complete ZIP saves. Greedy face generation, geometry allocation, GPU upload/fill cost, lighting and other work remain relevant bottlenecks. Further changes should follow measured full-pipeline costs, not add languages or force WASM everywhere. There is no physical Android/iPhone/desktop hardware performance certification.

## Ownership and lifecycle

- The builtin binary has **no imports**, threads, glue scripts or filesystem dependencies. Its bytes are embedded in `index.html` and copied into native worker bootstrap.
- One lazy instance per existing native worker; **no additional worker pool** is created for these core operations. Existing mobile/desktop pool limits, scheduling, cancellation, idle retirement, world/atlas revision checks and termination apply.
- C++ owns a reusable scratch heap capped at **32 MiB per native worker** (normally well below that; the initial benchmark uses a few hundred KiB). Oversized work falls back to JS. Main owns no core WASM heap. These are scratch limits, not total browser/GPU memory limits.
- Only owned preparation buffers cross the boundary. Heap views are reacquired after growth; output normals are copied out before the worker protocol transfers them. A live chunk or WASM memory buffer is never detached as an output.
- Native worker shutdown/retirement releases the entire machine. No language extension/mod entry or required saved-mod ID is created, and no heap is written to a world save.

The addon runtime remains available for author-supplied language extensions. Built-in trusted CPU kernels bypass per-extension manifests/approval/RPC overhead because they ship as core engine code, just like the existing terrain/mesh kernels. They share native ownership and expose diagnostics through the runtime, rather than impersonating user mods.

## Diagnostics

- **F3** displays cumulative observed `Core WASM normals` and `save RLE` counts. Zero can correctly mean that workloads are small, JS won, no matching work ran, workers are unavailable, or WASM failed.
- `VoxelRuntime.systems['engine:CoreCompute'].snapshot()` shows main/coordinator counters and the most recently observed native worker's policy, real-geometry profiles, timings, memory and fallback error.
- `VoxelRuntime.extensions.snapshot().builtInCompute` includes the same core diagnostics alongside the optional addon runtime manager.
- Calibration calls are not counted as production WASM normal/RLE uses. Counts come from actual native jobs and accumulate across observed worker lifetimes.

## Source and author tooling

- `runtime/core-kernels.cpp`: C++17, no libc/imports; `scratch`, `mesh_normals`, `encode_rle`, exported linear memory.
- `runtime/core-kernels.wasm`: committed ready-to-run binary.
- `runtime/core-kernels.build.json`: source/binary SHA-256 provenance.
- `runtime/core-compute.js`: shared JS reference, backend selection, bounded scratch ownership and diagnostics.
- `tools/sync-core-compute.cjs`: embeds the exact JS/binary into the single-file game; `--check` checks source/binary/HTML drift.
- `ZIG=/path/to/zig sh tools/build-core-kernels.sh`: author-only LLVM C++ rebuild and provenance refresh. Players do not run this.

The normal CDN game and optional offline HTML both contain the same built-in kernels. Offline packaging also continues to embed main/worker JSZip; the new core path does not introduce a network requirement.

## Verification

`tests/core-compute.test.cjs` checks zero-mod native operation, exact binary provenance/import freedom, C++/JS parity for long RLE runs and non-axis/degenerate normals, actual native mesh/save jobs, observed production counts, measured backend decisions, real warmed chunk round trips, WASM-denied/corrupt fallback, bounded nonrecursive diagnostics during main fallback saves, retained input buffers and native worker shutdown.

The existing worker tests check complete geometry/material buffer parity and normal tolerance, cooperative/worker fallback, terrain ordering, atlas/world/edit invalidation and legacy save byte semantics. The full regression retains gameplay, mobile layouts, Nether, extensions, importing, Nexus and Odyssey checks. Software Chromium is a correctness/performance experiment environment, not a substitute for physical-device profiling.

Final sequential regression: **145/145 checks passed, 0 failures**, 402,331 ms in software Chromium. A subsequent focused **8/8** pass added explicit WASM maximum-memory rejection and oversized scratch fallback assertions. Source/binary/embedded parity, extension/starter embedding checks, inline syntax, strict TypeScript declarations and `git diff --check` also passed.
