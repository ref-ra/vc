# C++ Worker Lab

A working JavaScript ↔ precompiled C++ WebAssembly example for VoxelCraft's language-neutral extension runtime. **Players do not need Zig, Emscripten, Node or a native compiler.** The small committed `compute.wasm` is ready to execute.

## Play through the existing Mods screen

Use the supplied `voxelcraft-cpp-worker-lab.zip` (author packaging: `node tools/package-extension-example.cjs`). Import it with **Mods → Import ZIP → Review & enable**. Start a world, then click **Analyze block snapshot** on the lab panel. It counts the block IDs in your current native chunk in a C++ worker and shows the result. It never changes world blocks. Disable the demo in Mods to unload both the UI wrapper and its dependent `cpp_compute` runtime. See [HOW-TO-PLAY.md](HOW-TO-PLAY.md).

The wrapper starts the WASM instance only after the analysis button is clicked. Approval covers the included JS wrapper and WASM asset; this is deliberately trusted code, not a sandbox. Platforms without suitable workers receive a clear error rather than putting unbounded computation on the game thread.

## Developer example

Serve the repository, open the normal game, then explicitly run in the browser console:

```js
const demo = await import('./examples/wasm-compute/demo.mjs');
const lab = await demo.installComputeExample();
const {counts,signals} = await lab.histogram(new Uint8Array([1,2,2,3]));
console.log(counts[2]);                         // 2
console.log((await lab.extension.call('add',[19,23])).value); // 42
console.log((await lab.checksum(10000000)).value);
console.log((await lab.inspectWorld()).bridge); // C++ command -> same Core API bridge
await lab.unload();
```

No work runs just by importing `demo.mjs`. `histogram` owns a copy of its input, transfers that owned snapshot, allocates temporary WASM input/output memory, invokes C++, copies out the 256 counts, frees allocations and transfers the output back. The caller's original array stays attached. `checksum` is an isolated CPU workload, not a replacement game mechanic or a proof that WASM always beats JS. Use task cancellation/deadlines for long computations.

`inspect_world` emits an explicit bridge DTO from C++ memory. The coordinator receives async results after C++ returns; it can pass them into a later export. There is no synchronous worker access to the live world, DOM or Three.js.

## Source and reproducible author build

`compute.cpp` is freestanding C++17 with scalar functions, a histogram, an intentionally CPU-heavy checksum, a bridge command, memory growth/trap test exports and an orderly-shutdown export. Its tiny example allocator handles reverse-order temporary frees; production extensions should use their toolchain's allocator.

The committed binary was built with **Zig 0.17.1** using its LLVM C++ compiler/linker, no libc or extra runtime files:

```sh
ZIG=/path/to/zig sh examples/wasm-compute/build.sh
```

`build-info.json` records source/binary SHA-256 checksums. Toolchain installation is author-only and is not bundled in the game. Rebuilding after source changes should update that record.

### Emscripten factory path

The same source includes an Emscripten build branch (author toolchain required):

```sh
sh examples/wasm-compute/build.sh emscripten
```

This **replaces `compute.wasm`** and produces `compute.mjs`. Keep a separate copy/output directory if you also need the committed raw binary: the two formats have different imports/initial memory. `emscripten-library.js` connects `vc_signal` / `vc_command` to the factory's explicit `vcImports`. `emscripten-post.js` exposes the actual memory for budget/growth checks. Change the manifest to:

```js
manifest.entry = 'compute.mjs';
manifest.modules = ['compute.wasm'];
manifest.requiredModules = [];
manifest.runtimeOptions = {format:'emscripten',binary:'compute.wasm',factory:'default'};
// Supply both files in assets or packageAPI.
```

The ES-module demo fetches only the committed raw binary; use `manager.load` with both files for the factory path. The wrapper ZIP uses whatever manifest/assets you deliberately package. This environment verified the raw C++ binary and modular-factory contract fixtures, **not a complete emsdk/version/platform build matrix**. Non-modular global scripts, pthread builds, relative JS import graphs and native OS/POSIX assumptions are unsupported. Do not advertise compiler-generated glue as tested just because the fixture passed.

Full contract, budgets, lifecycle, compatibility and limitations: [EXTENSION-RUNTIME.md](../../docs/EXTENSION-RUNTIME.md).
