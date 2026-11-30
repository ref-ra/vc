# Global runtime/class increment: audit and plan

> Follow-up: the [multi-language extension foundation](EXTENSION-RUNTIME.md) now manages adapters, raw/modular WASM, stateful bounded worker lanes and owned buffers on these existing APIs. This file preserves the earlier increment audit.

## Existing architecture inspected

The application is still one HTML file, with inline UI/CSS and global lexical engine objects; Three.js r128/JSZip are runtime dependencies. Existing Events has no unsubscribe/error boundary. World is one authoritative singleton, while base generation/meshes/storage preparation use the bounded worker pool. Entities and mobs are procedural objects managed separately. Physics reads voxel boxes synchronously; renderer owns multiple optional passes; audio/input/DOM remain main-thread. Save version 1 contains one world's edited chunks/player/tiles and no extension section. There is no networking backend, imported skeletal model pipeline, dimension service, mod lifecycle or native-language object ABI. Existing worker APIs explicitly accept trusted preparation functions, not sandboxed mods.

## Chosen integration (not a renderer/world rewrite)

1. One global VoxelRuntime with live engine references and automatically discoverable system/class registries. Initial lexical references need one bootstrap catalog; newly registered systems/classes need no custom wrappers. Descriptor-based inspection does not evaluate getters.
2. Owner/version-aware dynamic classes, ordinary JS inheritance, supported class definition/composition, abstract/interface contracts, tracked instances, dependency checks and explicit duplicate/unregistration rules. No hot replacement of classes with live consumers.
3. Explicit trusted mod activation with host-granted capabilities, namespaced ownership, rollback/revocation, error-isolated callbacks and deterministic cleanup. Same-realm JavaScript remains trusted and can bypass cooperative permissions; do not call it sandboxed.
4. Real custom-object frame/tick/render/animation/interaction/collision hooks and scoped supported method patches. Preserve native entity/player/renderer behavior. Worker tasks use the existing central pool, adding task unregistration/lifecycle ownership rather than another pool.
5. Dimension descriptors/classes select actual terrain worker tasks; transitions reuse the authoritative world and loading path, cancel old work, preserve inactive edited-world snapshots and restore custom object/system state. Validate versioned extension save sections before mutation. Portal validation is an ordinary custom object, not a hardcoded gameplay feature or claimed recursive portal renderer.
6. Capability-checked data/opaque-handle bindings and explicit foreign-class adapters (including a tiny real WebAssembly test), plus DOM/resource/network-transport hooks where the browser/host provides them. No automatic C++/Rust/Python/WGSL runtime or multiplayer server claim.
7. Browser tests prove classes are instantiated and used in real simulation/render/physics/storage/worker paths, mod dependencies/unload and denied bindings. Retain all prior suites. Update APIs.md with actual contracts and limitations.

## Implemented result

All seven stages above now have working code in the existing single-file engine, an executable `examples/runtime-mod.mjs`, public TypeScript declarations, and root `APIs.md`. The runtime bootstrap catalog contains real native objects/constructors; newly registered systems/classes need no manually added wrapper. Context permissions/ownership are cooperative for trusted same-realm code, not security isolation.

Integration tests exercise real custom entities (including a SkinnedMesh), native collision and ray/use paths, custom render targets in both direct/composite paths, worker-generated dimensions and fallback, portal traversal with old work cancellation, edited-world/object/system compressed persistence and failed-load rollback, owned data transports, WASM exports, and a sandboxed iframe using the explicit MessagePort/handle boundary. Additional cases cover components/contracts, missing versions/grants, activation rollback, dependency-tree preflight, cleanup, and non-resurrection of stale contexts/removers after reload.

The implementation deliberately does not claim a multiplayer server, recursive destination portal renderer, background inactive-world simulation, asset-format/skeleton importer, Python interpreter, WebGPU/WGSL backend, arbitrary native object ABI, sandbox for same-realm JS, or hardware-device performance validation. Networking is a real bounded data-transport adapter; entity replication is an explicit mod DTO application, not automatic native-world synchronization. Remaining ownership/performance limits and API contracts are in `APIs.md`.

Final verification: 58/58 combined Node-reported browser checks passed (0 failures), strict TypeScript declarations and syntax checks passed, and whitespace validation is clean. See APIs.md for the run instructions and exact scope.
