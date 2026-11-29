# ZIP mod importer: audit and integration plan

## Audit (before implementation)
- The existing title/pause menus have only resource-pack ZIP inputs; runtime mods currently require console/import code.
- JSZip is already available. Reuse it, but preflight the ZIP directory before inflation rather than trusting uncompressed size claims or using eager checkCRC32 inflation.
- RuntimeModManager already supplies ownership, capability approval, versions/dependencies, rollback and unload preflight. Imported mods must use that lifecycle, not a second gameplay runtime.
- Input/Escape, whole-window resource-pack drops, responsive overlay fitting, title/start/world reset and worker initialization all need integration. Importing a mod must not also run the resource-pack loader or resume movement under its dialog.
- IndexedDB is not currently used. ZIP code must remain inert until explicit trust approval; persistent startup execution must be separately opted into for exact package content. Storage denial needs an explicit session-only path.

## Chosen implementation
1. Accessible, responsive Mods manager on title and pause menus; dedicated drag/drop/file picker, installed list, metadata/dependencies/permissions, trust review, enable/disable/remove/export, return-to-overworld and world backup controls.
2. Document versioned `mod.json` plus CommonJS `main.js` format, multi-file relative require/JSON modules, packaged data/HTML/CSS/shaders/WASM URLs and the full existing runtime context. CommonJS avoids fragile source rewriting/import-map requirements; bundled ESM can be dynamically imported explicitly. This is a browser package, not Node/npm emulation.
3. Bound ZIP structural preflight (paths, duplicates, encryption/symlinks/ZIP64, counts/sizes/local ranges), streamed inflation with actual-size/CRC checks, strict manifest and runtime compatibility validation. No mod JS is evaluated at import, metadata rendering or listing.
4. Owned package module cache/assets/blob-URL lifecycle. All declared runtime capabilities (or explicit `*`) are available after review; safety budgets and browser API/security limits remain, with no claim of unrestricted native execution or safe arbitrary JS.
5. Persist original compressed ZIPs and exact-content trust preferences in IndexedDB; SHA-256 where WebCrypto is available. No implicit trust on updates. Dependency-aware activation plans review every new package and roll back newly activated packages on failure, never unload preexisting providers. Per-package auto-start is explicit and hash-checked; emergency safe mode via URL.
6. Downloadable self-contained starter ZIP, authoring guide/schema/types, real browser tests including UI/touch/drop, code inertness, module/assets/runtime use, dependencies, cleanup, persistence/reload, errors/malformed ZIPs, and resource-pack noninterference. Preserve prior suites and single-file game/no-build behavior.

## Implemented and verified

The title and pause menus now have a Mods button and responsive keyboard/touch manager. ZIP imports remain inert; reviewed dependency plans activate through the existing RuntimeModManager with the full context and owned package assets. Imports, CRC/size/path checks, source previews, wildcard permissions, CommonJS/JSON/circular modules, self-contained native ESM/WASM assets, IndexedDB persistence, explicit remembered startup, safe mode, session fallback, updates, exports, dependency cleanup and dimension-state protections are implemented.

Pocket Realms is a complete downloadable starter (not automatically installed). Its checked-in modules exercise actual class/entity/interaction/worker/dimension/UI/save lifecycle paths. The inline starter additionally carries the full guide/schema/license, synchronized with a zero-dependency optional development tool.

Final combined verification: **69 passed, 0 failed** in software Chromium (approximately 136.5 seconds), including all 58 prior checks plus 10 importer cases and their suite. Strict TypeScript declarations, schema/inline/module syntax, template synchronization and whitespace checks passed. A 390px touch screenshot was inspected. Physical Safari/iOS/Android hardware and malicious-code security certification are not claimed. One focus-wrap regression discovered during full-suite testing was fixed by excluding collapsed-details content and retaining modal focus. Stale activation plans and startup/manual-operation races are guarded.

Full format/contracts/browser/security/resource limits: docs/MOD-FORMAT.md and APIs.md. No additional runtime library/build step; imported same-realm JS is trusted, not sandboxed. All runtime capabilities remain available after approval, subject to existing browser and engine resource/lifecycle constraints.

## Player-guide usability follow-up

Audit found that the starter README was packaged but only accessible via developer/source previews; the short HUD label did not explain that an obsidian/flint Nether portal is unsupported. Add built-in starter instructions, a no-execution Read guide action for installed ZIPs, a dedicated HOW-TO-PLAY.md and persistent direction/distance/coordinate hints in the updated starter. Preserve the actual demo mechanics; do not misrepresent it as Nether gameplay or silently implement an unrelated portal system.
