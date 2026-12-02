# Worker foundation: audit and staged plan

## Audit (before migration)

The application remains one `index.html` (inline CSS/UI plus nineteen JS systems), with optional Node/Chromium tests, technical docs and an ignored release ZIP. No APIs.md, build system, separate renderer or worker infrastructure exists. Three.js r128 and JSZip 3.10.1 are the only runtime dependencies.

- Terrain: deterministic seeded noise, column filling, interpolated caves and ore walks run synchronously. Decoration/structures write through global `world`, spill across chunks, create tile entities and depend on application order. Split pure base generation from authoritative decoration; preserve ordered publication and pending-feature handling.
- Chunks: 16x128x16 typed arrays; main-thread propagated lighting and a padded 18x130x18 snapshot drive greedy/cutout/liquid meshes. Mesher owns reusable global scratch buffers; Three.BufferGeometry creation/normal computation currently runs on main. Extract shared iterable CPU kernels and transfer isolated snapshots/results, never live world buffers. Retain synchronous urgent edit barrier; worker results must match owner/neighbour revisions, epoch, identity and atlas revision.
- Rendering: main-thread WebGL, atlas shaders, shadow/capture/bloom/grading passes and actor attachments. Do not move renderer, upload, DOM, audio or camera to workers. Existing GPU wind/cloud effects have no expensive CPU simulation worth migrating.
- Entities/physics: capped mobs with synchronous nearby AI, swept AABB collision, immediate input/combat; no existing pathfinding. Keep these authoritative and responsive. Provide category registration without inventing unused AI/physics workers.
- Storage: RLE scans, JSON stringify/parse and ZIP preparation can block. localStorage/DOM download must remain main-thread. Preserve save version and older ZIP/JSON support; use existing JSZip in workers when available, cooperative shared fallback otherwise. Unload synchronous best-effort save remains a documented browser-lifecycle exception.
- Assets: pack ZIP extraction, browser image decode, Canvas atlas and GPU uploads. No model parser/animation asset pipeline exists. Do not spawn a placeholder asset worker or require OffscreenCanvas/ImageBitmap/SAB.
- Main hotspots left after safe migration: full lighting BFS, authoritative decoration, urgent edit meshing, GPU upload, import validation, localStorage and unbounded modified-world snapshots.

## Implementation gates

1. Reusable bounded lazy pool: structured versioned protocol, categories, priorities/proximity, dedupe/replacement, cancellation, scopes, timeouts, restart/fallback, transfer ownership and bounded diagnostics. Main fallback yields rather than draining large kernels synchronously.
2. One shared CPU implementation for terrain base and mesh preparation. Generators expose yield boundaries to both worker execution and cooperative fallback. Main retains authoritative commits and all browser/GPU APIs.
3. Integrate streaming generation/meshing, revision checks and world/atlas/unload lifecycle cancellation. Keep urgent edit correctness independent of worker latency. Migrate background save/load preparation, retaining last-write/epoch checks.
4. Real-browser tests: parity vs shared synchronous references, transferable detachment, priority/dedupe/cancel, malformed protocol, crash/init timeout/recovery, movement/world/atlas changes, existing environment/mobile/gameplay/save regressions and Worker/SAB-unavailable fallback.
5. Document protocol/API, ownership, iOS Safari/security/fallback limits, benchmark methodology and next foundation improvements. Do not claim physical iOS/Android validation from emulation.

## Execution status

The shared manager/protocol, base-terrain and geometry kernels, storage preparation and lifecycle integration are implemented; worker-specific browser regressions supplement all previous suites. CPU kernels are shared with cooperative and urgent/reference execution, not duplicated. Full API/ownership/compatibility contracts are in WORKER-API.md; prioritized remaining foundation work is in FOUNDATIONS.md. Final combined run: **41 passed, 0 failed** (including parent tests), approximately 59 seconds in software Chromium. The final 20-base-chunk comparison reported 98.4 ms synchronous / 85.3 ms max timer gap versus 162.6 ms worker / 14.4 ms max timer gap; total throughput was lower but the main-thread gap was substantially shorter in this one run. This is not a device FPS claim.
