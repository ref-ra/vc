# World mods, Packs library and reusable map templates

Native launcher/save integration; no mod import or new runtime dependency is needed to use it.

## Three shelves in Packs

**Packs remains in the launcher**, with a local shop-style library (no purchases, accounts, remote catalogue or automatic downloads):

1. **Built-in mods** — the existing Original, Retro dusk, Nostalgic light and Graphite styles, plus Coordinates. Existing waypoint/ruler Chat utilities remain available too. These are native features, not executable ZIPs. Coordinates still toggles below day/time, not in Settings.
2. **Imported** — import, inspect/read guides, export, replace inactive versions and delete executable mod ZIPs; the separate resource-texture importer is here too. Import does not execute code. Packages can be shared by multiple world selections without installing duplicate copies.
3. **Templates** — import world JSON or a map ZIP. A template has **Create**, not Play. Every Create makes a new saved-world copy; the original template is never played, edited by gameplay or consumed. Delete removes only the template, never worlds already created from it.

The former main-menu Mods button is removed. There is no mod activation setting in Settings. Pause has **Edit world mods** (save/leave before editing) and **Packs library**. A mod panel still serves import/source-review/guide tasks, rather than acting as the global launcher activation switch.

## Create or edit a world's mods

1. Import desired ZIPs in **Packs → Imported → Import / manage mod ZIPs & textures**.
2. Choose **New world → World mods**. Pick its native visual style, Coordinates, waypoint and ruler defaults. New worlds start with native gameplay and no imported mods, independently of the last world.
3. **Choose imported mods → Review & add to world** shows the exact packages, required dependencies, declared capabilities, manifests and readable source. Confirm trust and Add. **Adding does not run the code**.
4. Close the selector and **Launch world**. Only the selected packages and required dependencies activate. Each launch verifies installed version/hash and ZIP integrity before execution. Optional dependencies are included only when selected for this world, not simply because an unrelated ZIP is installed.
5. On a saved world's card, **Edit mods** changes only that world's selection. **Remove from world** does not delete its library ZIP; dependent selections are removed together. **Save world mods**, then Play. Previously unknown code still needs review before Play.

Editing a running world saves it and leaves gameplay first. Switching worlds saves the old world, clears native runtime instances and unloads tracked mod hooks/classes/resources before activating the next selection. It does not reuse the previous world's registered systems as if they were selected for the next world. A failed launch does not overwrite the map's disk save; fix/reinstall the requirement and retry. Choosing Play on the already-running world resumes its live state rather than reloading an older snapshot. The explicit Pause → Load World action intentionally restores the last disk snapshot instead of overwriting it with unsaved changes first.

Native style/overlay choices are stored in each world's `modProfile`. Changes in Packs while playing are captured on the next save. Custom GLSL source can accompany a custom style (up to 64 KiB); this is still GLSL, not a JavaScript importer. Resource-texture uploads, graphics quality, input settings and device-level preferences are **not** independently packaged per world by this update. Waypoint locations remain local/world-ID keyed; ruler marks remain transient.

## Trust and safe deletion

Remembering exact ZIP approval stores **trust, not global activation**. No imported mod runs when the page merely opens. Required dependencies are also reviewed. Importing a modded map or creating a template copy does not inherit another person's code approval. `?mods-off` blocks modded world launches for that visit without deleting data. **Forget saved code approvals** clears persistent/session approval but does not undo code already running.

Deleting an installed ZIP preserves world profiles and map data. Affected worlds report the missing exact mod instead of silently dropping content. Save/leave before deleting/replacing an active ZIP. Templates may contain their own inert embedded ZIP copies; deleting a library package does not mutate those templates. Creating from a bundled template can reinstall an **absent** package inertly. It never silently replaces a different installed version/hash; resolve such a conflict explicitly in Imported.

A mod owning saved custom entities, persistent systems or dimensions cannot simply be unchecked and discarded through the world editor. The editor explains which provider must stay. Remove that content using the mod's own supported migration/removal tools, or preserve the matching ZIP and map backup. Stateless mods can be removed normally. There is no automatic destructive “repair” or universal conversion of arbitrary mod data to vanilla blocks.

Imported mods are trusted same-realm JavaScript, **not sandboxed**. Native ownership cleanup isolates tracked hooks/entities/resources, not arbitrary untracked browser/global/network side effects. A malicious or broken mod can still freeze the page or ignore cleanup. Do not approve unknown code. The low-level trusted runtime/ModPackageManager APIs remain available for integrations and tests; they do not represent another player-facing global activation switch.

## World import/export and map ZIP format

**Export map ZIP** in Pause or Export on a world card creates `voxelcraft-map.zip`:

```text
world.json           native complete world save, including runtime/dimensions
mods/example.zip     available exact required mod packages (inert bytes)
```

`worldInfo.modProfile` records version 1, exact `{id, version, hash?}` requirements and native style/overlay settings. Existing runtime class IDs, saved systems, custom objects, active dimension and inactive dimension terrain snapshots remain on the native save paths. Legacy JSON saves without profiles derive requirements from `runtime.mods`; they do not have to be played first to become templates.

Missing matching ZIPs are reported during export; the world save still records its requirements. Supply missing packages separately before play. Neither author signatures nor compatibility with another ZIP that happens to reuse a version number is assumed. SHA-256 is pinned when WebCrypto is available. A mod bypassing the supported runtime to reorder native numeric block registries cannot be made portable automatically; no universal third-party block-ID remapper is promised.

Import accepts native JSON/compressed native backups and the map ZIP format above, **not Minecraft Bedrock/Java maps or arbitrary third-party archives**. Import stages data as a reusable template and never replaces the currently running world. Structural/native validation happens at import; extension-dependent validation happens again after approved providers load at Play. Requirements may be missing while a template/copy is stored, but such a world cannot silently launch without its providers.

ZIP import reuses the existing hardened central-directory and streaming CRC/length validator. Paths outside `world.json` and `mods/<id>.zip`, traversal/duplicates, symlinks, encryption, ZIP64, unsupported compression, corrupt data and mismatched bundled requirements reject before installation/execution. Limits: 64 MiB compressed map file, 128 MiB expanded map archive, 64 MiB per entry, 130 entries, at most 64 requirements/templates, and the existing native/runtime/chunk limits. A bundled mod also passes the ordinary mod ZIP limits (32 MiB compressed, 96 MiB expanded, 16 MiB entry, etc.). Exports must fit the same format; very large saves need manual/source-level handling rather than a promise of unlimited portable maps.

## Storage and compatibility

World storage upgrades `voxelcraft_worlds_v1` to IndexedDB schema 2, adding a `templates` store without deleting the existing index/data. The separately managed package database is retained. Import does not silently replace installed ZIPs or grant code approval. The source template snapshot, embedded packages and each created world's terrain/runtime data are separate records; edits in one copy do not change another.

If IndexedDB is denied, templates and world copies work in session memory with a visible warning; export before closing. Quota/write errors preserve existing records and report failure. Keep valuable map/ZIP exports before switching HTML files, browser origins, versions or devices. An older client may not understand profiles/templates/new entity classes and may use the old global startup model: do not rely on downgrades for isolation.

Physical mobile Safari/Android/iOS, long-session memory soak and hardware frame rates are not validated by headless touch emulation. Import parsing/inflation and archive budgets are bounded, but JSON parsing/copying large maps still costs main-thread time and memory; no zero-latency large-map claim is made. Only one installed ZIP per mod ID is supported at a time; exact conflicting versions must be exported/replaced explicitly.

## Maintenance and verification

- Maintained launcher/profile/template module: `runtime/world-packs.js`.
- `node tools/sync-world-packs.cjs` embeds it; `--check` verifies exact source parity.
- Core save/world/UI/ZIP-directory hooks remain in `index.html`. Existing mod runtime, workers, renderer, inventory, terrain and dimension architecture are reused.
- `node tools/sync-mod-starter.cjs` updates downloadable example guides/format docs after editing their maintained sources.
- `node tools/package-world-packs.cjs` builds the standalone offline distribution (not an importable mod ZIP).
- `node tools/smoke-world-packs.cjs` verifies the generated `file://` bundle with HTTP(S) blocked, using actual import/review/create controls, scoped mod code, bundled map export/import, template copies, persistent mod-state restore and unloading into a native world.
- `tests/world-packs.test.cjs` exercises actual category/import/review/creation/edit UI, inert imports/approvals, world switching and profile isolation, dependency/version/hash/missing checks, activation rollback, protected saved providers, ZIP contents, template copies/deletion/reloads, native and custom-dimension/entity map round trips, malformed/path/CRC/size/quota failures, session fallback and portrait/landscape fit. Existing extension/mod example suites retain direct low-level inspector coverage; launcher/world tests cover the new player-facing paths.

Final verification: **399/399 checks passed** in the complete serial `node --test --test-concurrency=1 tests/*.test.cjs` run, with zero failures, cancellations or skips. The expanded world-packs UI suite then passed **15/15** including real shelf Delete, safe-mode launch refusal and populated category screenshots at desktop/phone widths. Offline smoke passed every assertion with **zero HTTP(S) attempts, page/shader errors or WebGL errors**. Type declarations passed strict TypeScript checking; embedded sources, downloadable example/source guides, ZIP CRC and packaged source/document parity passed. Screenshots were inspected for the three shelves and mobile editor. These software-browser checks do not establish physical-device performance.
