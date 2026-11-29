# Pocket Realms — starter ZIP mod

Zip the CONTENTS of this directory (mod.json at root), or download the identical starter from the in-game Mods menu. Import the ZIP, Review & enable, read the trust notice and approve. Start or resume a world. The rotating beacon and purple portal appear near the player. Aim at either and Use / right-click: the beacon changes color; the portal travels to a flat pocket realm. Its return portal brings you back.

Edits, beacons and portals use the existing extension save format. To disable/remove this mod, first return to the overworld, export the world, then explicitly discard its inactive realm snapshot in the Mods manager. That confirmation does not erase an already exported world file. Keep the ZIP alongside modded save backups.

main.js is CommonJS. require resolves relative JS/JSON modules. ctx.package reads packaged assets. Classes/hooks/workers/entities/dimensions/UI use the same unrestricted trusted runtime API as programmatic mods; this isn't Node.js and arbitrary code is not sandboxed. Lifecycle hooks repopulate new worlds without duplicating saved objects.

See docs/MOD-FORMAT.md and APIs.md in the game source for the complete format, lifecycle, browser/security limits and authoring contracts. MIT; see the project's LICENSE.

The in-game starter download also bundles FORMAT.md, mod.schema.json and the project LICENSE. These are embedded from the authoritative project documents by the optional development helper `node tools/sync-mod-starter.cjs`; no sync/build command is required to play or import a ZIP.
