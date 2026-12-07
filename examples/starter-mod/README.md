# Pocket Realms — Pocket Realm demo (NOT the Nether)

> **Current launcher:** Import ZIPs in **Packs → Imported**. Select/review them in **Create world → World mods** or **Edit mods** on a saved-world card, then launch/play that world. The older “Mods / Review & enable” wording below describes the legacy runtime inspector, not a global main-menu switch. Imports and remembered approval do not run code on startup. Export map ZIPs for portable worlds; Templates → Create makes copies. Save and leave a world before replacing/deleting its ZIP. Keep providers for saved dimensions/entities; world editing will not silently discard that content.

**No obsidian frame or flint & steel is needed.** The mod spawns its own purple ring. Aim at it from nearby and **right-click (desktop) / tap Use (phone)**. Walking into it does not activate it. Read HOW-TO-PLAY.md for the step-by-step player guide; you can read it inside the game using **Mods → Pocket Realms → Read guide**.

Zip the CONTENTS of this directory (mod.json at root), or download the identical starter from the in-game Mods menu. Import the ZIP, Review & enable, read the trust notice and approve. Start or resume a world. The rotating beacon and purple portal appear near the player. Aim at either and Use / right-click: the beacon changes color; the portal travels to a flat pocket realm. Its return portal brings you back.

Edits, beacons and portals use the existing extension save format. To disable/remove this mod, first return to the overworld, export the world, then explicitly discard its inactive realm snapshot in the Mods manager. That confirmation does not erase an already exported world file. Keep the ZIP alongside modded save backups.

main.js is CommonJS. require resolves relative JS/JSON modules. ctx.package reads packaged assets. Classes/hooks/workers/entities/dimensions/UI use the same unrestricted trusted runtime API as programmatic mods; this isn't Node.js and arbitrary code is not sandboxed. Lifecycle hooks repopulate new worlds without duplicating saved objects.

See docs/MOD-FORMAT.md and APIs.md in the game source for the complete format, lifecycle, browser/security limits and authoring contracts. MIT; see the project's LICENSE.

The in-game starter download also bundles FORMAT.md, mod.schema.json and the project LICENSE. These are embedded from the authoritative project documents by the optional development helper `node tools/sync-mod-starter.cjs`; no sync/build command is required to play or import a ZIP.
