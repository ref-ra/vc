# Nexus — live portals & guns

> **Current launcher:** Import ZIPs in **Packs → Imported**. Select/review them in **Create world → World mods** or **Edit mods** on a saved-world card, then launch/play that world. The older “Mods / Review & enable” wording below describes the legacy runtime inspector, not a global main-menu switch. Imports and remembered approval do not run code on startup. Export map ZIPs for portable worlds; Templates → Create makes copies. Save and leave a world before replacing/deleting its ZIP. Keep providers for saved dimensions/entities; world editing will not silently discard that content.

Read HOW-TO-PLAY.md for installation and controls. Package root files as a ZIP with mod.json at its root, or use Mods → Download Nexus ZIP in the game.

Implementation uses the normal trusted CommonJS ZIP loader, RuntimeEntity persistence/ownership, engine systems, scoped patches, UI and render hooks. lib/portals.js maps camera/player/bullet position and orientation with a half-turn between endpoint bases. Perspective-projected texture sampling and an oblique exit clipping plane work with custom voxel shaders. Portals are hidden during the two offscreen renders to bound recursion. Render state/visibility are restored in finally. Each entity disposes its own render target; the runtime owns mesh resources. lib/weapons.js adds bounded tracers, gun presentation, native mob damage and target props. The engine Interaction and Avatar patches are scoped and restored on unload.

No external assets, network calls, new dependencies, terrain edits, vanilla item registry mutations or custom worker pool. Inspect the discoverable nexus:demo system for authoring/debugging. This is a full-capability trusted example, not a sandbox. Do not approve untrusted ZIP code.
