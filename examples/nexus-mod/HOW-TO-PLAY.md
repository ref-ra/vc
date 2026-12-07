# NEXUS — live portals & guns

> **Current launcher:** Import ZIPs in **Packs → Imported**. Select/review them in **Create world → World mods** or **Edit mods** on a saved-world card, then launch/play that world. The older “Mods / Review & enable” wording below describes the legacy runtime inspector, not a global main-menu switch. Imports and remembered approval do not run code on startup. Export map ZIPs for portable worlds; Templates → Create makes copies. Save and leave a world before replacing/deleting its ZIP. Keep providers for saved dimensions/entities; world editing will not silently discard that content.

A separate example from Pocket Realms. No obsidian, flint & steel, recipes or inventory items are required.

## Install and start
1. In Mods choose Download Nexus ZIP, then Import mod ZIP and select that downloaded ZIP.
2. Choose Review & enable and approve trusted code. The card must say Active.
3. Close Mods; start a world, or Back to Game if already playing. Closing Mods does NOT resume the game.
4. Two rectangular CYAN / ORANGE portals appear on nearby flat, open land. HUD shows their distances and X, Y, Z coordinates. They stay there, including when you save/load with this exact mod enabled.
5. If there is no suitable flat patch, walk into an open plains area and press P or tap Move portals. This replaces the pair in the current world only and does not change blocks. It never moves you or overwrites terrain to make space.

## Live windows and walking through
- Look at a portal's BRIGHT framed front. It shows the actual other location in the same world, including live terrain and mobs. Walk sideways to see the perspective move.
- Walk straight through the bright side of the opening. Travel is automatic: do NOT press Use or click. The opening is 3 blocks wide and 3.5 blocks tall.
- You emerge facing away from the other portal. Turn around to see its bright front and walk back through.
- The dark rear is NOT an entrance. Portals are one-sided. Walk around to the bright side.
- Keep the exit and its ground clear. If blocked, unsupported or unloaded, travel is refused with a message instead of putting you inside blocks. Clear the obstruction or Move portals.
- Do not build a Minecraft Nether frame: this is a same-world spatial connection, NOT the Nether or a view of an inactive dimension.

## Guns — desktop
- V: equip / holster. Holstered means normal mining and placing. Equipped means left-click is shooting instead of mining or punching.
- Hold LEFT CLICK to fire a pulse rifle. Capture the mouse by clicking the game first if necessary.
- B: switch between pulse rifle (24 rounds) and scattergun (6 shells, seven pellets).
- X: reload, with infinite reserve ammo. R remains the game's rain shortcut, NOT reload.
- P: move both portals to safe open ground nearby. Find flat terrain if placement fails.
- Aim with the normal center crosshair. A HIT marker confirms damage. Shots stop at solid terrain. Mobs can be hurt; nearby red practice targets reset three seconds after destruction.
- Bullets can pass through one bright portal to hit something beyond the exit. Shots do not recursively bounce through portals.

## Phone / tablet
Use the normal movement stick and drag-to-look. Tap Equip, Switch and Reload in the NEXUS panel. Hold Mine or the panel's FIRE button to shoot. Release to stop; no auto-fire continues through pause menus. Tap Move portals to place a fresh pair. Walk into the bright aperture with the stick to travel.

## Scope, saves and cleanup
This example operates in the overworld; it does not replace Pocket Realms. For a less crowded HUD, try examples one at a time. Both portal endpoints are in the active world, so you see real loaded scenery, not a screenshot or fabricated world preview. Portal rendering is bounded to two views, maximum width 640 pixels each. No infinite recursive views, cross-dimension previews, portal-surface placement gun, mob transit, third-person weapon model, multiplayer replication, or full collision-slicing while straddling the plane is claimed. Geometry can pop at the crossing plane. The back of a portal is deliberately dark.

Portals and practice targets persist through world saves. Weapon ammo is session/demo state, reset on world start, with infinite reserve. No gun items are injected into your inventory. Targets are non-solid practice props. Weapons do not destroy blocks. Existing targets stay where first spawned when moving the portal pair. Disable the mod to remove its owned props, HUD, render targets, weapon model and interaction patches. Back up a modded world before disabling/removing mods and keep this exact ZIP to load saves that refer to its classes. Browser audio is optional and follows game volume controls.
