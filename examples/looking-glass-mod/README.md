# Looking Glass — Portal Gun & Mirrors

An independent importable mod for Voxelcraft's existing trusted ZIP runtime. No engine fork, item-ID reindexing, external assets or extra worker pool. See **HOW-TO-PLAY.md** for installation, inventory controls, placement, saves and limits.

## Architecture

- `main.js`: safe aimed portal placement, main-hand gun input masking, touch/keyboard controls and lifecycle hooks.
- `lib/items.js`: two native named item definitions, catalogue/inventory icons and voxel-shaded 3D item geometry. Uses the existing Atlas and Entities geometry entry points without mutating the atlas layout or allocating terrain IDs. Registers rollback-safe cleanup before patching.
- `lib/portals.js`: mapping, oblique near-plane clipping and state-restoring one-hop live render derived from the existing tested Nexus implementation; gun-driven replacement instead of automatic two-end placement. Wall approach activates before solid-wall collision and uses the existing safe exit probe.
- `lib/mirrors.js`: persistent solid block-shaped runtime entity; reflected camera position/direction/up, oblique clipping and projective sampling. Native full-body avatar visibility is enabled only inside the reflection pass, and first-person hands are hidden there. Renderer targets/viewport/scissor/visibility restore in `finally`, including render failures. At most two visible mirrors render per frame.

Cleanup converts only owned live item stacks to vanilla equivalents, removes owned inactive-dimension object snapshots, unregisters item definitions, restores scoped patches and disposes GPU targets/meshes. Modded disk saves remain immutable and need this exact enabled mod version. No public item API is being falsely claimed: named item registration uses the trusted engine `Items` system, and the mod owns its append/remove bookkeeping explicitly.

Build: `node tools/package-looking-glass.cjs`. Outputs the user-importable `releases/voxelcraft-portal-gun-mirrors-1.0.0.zip`. The current base game is unchanged and already accepts this ZIP. This package is independent of Nexus; input patch conflicts are rejected before items are registered.

Tests: `node --test --test-concurrency=1 tests/looking-glass.test.cjs` with the same local Chromium/Three/JSZip dependencies used by the existing browser suites. Software WebGL tests exercise actual portal/mirror pixels, not only texture allocation. See the repository README for Linux library setup.

## Verified release

- **10/10 focused mod checks passed**, including actual ZIP import/approval, native catalogue retrieval, inventory/full-inventory safety, named geometry/icons, aimed portal shots, GPU destination/surface pixels, wall approach/travel, blocked/liquid exits, solid mirror placement/pickup, actual reflected face/legs/armor pixels, mobile layouts, persistence, conflict rejection and unload cleanup.
- **171/171 full sequential regression checks passed**, zero failures, in software Chromium/WebGL (306238.410832 ms). A final focused recheck also passed after packaging. Core game/worker/extension/starter source parity, strict declarations, source syntax and whitespace checks passed.
- Visually inspected a real flat-world render with the gun held, a live blue doorway and the complete player reflected in the placed mirror. No hardware phone FPS or prolonged memory/thermal guarantee.

The base `index.html` is unchanged by this mod delivery.
