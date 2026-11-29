# TACZ v17 — Three Gun Port

## Install
Import `tacz-voxelcraft-1.0.1.zip` via **Mods → Import mod ZIPs**, then **Review & enable** and approve the code. Start a world or resume it after closing Mods. The original `.mcaddon` is not itself a Voxelcraft mod.

If version 1.0.0 is already installed, disable it first, check **Replace an installed, disabled version** in the Mods import screen, import the new ZIP, then review and enable it again. Alternatively remove the old mod before importing.

## Controls
- **V / Equip** toggles the gun; holster to mine and build normally.
- **B / Switch** cycles M1911, M16A1 and M870. Wait for the draw animation before shooting.
- Hold **left-click / Mine / FIRE** to shoot; **X / Reload** reloads with unlimited reserve ammunition. R remains the game's rain control.
- Aim at mobs with the crosshair. Terrain stops shots; the M870 fires multiple pellets. HUD shows ammunition and hit feedback.
- Touch: use the armory buttons and normal movement/look controls. Pause or release to stop firing.

## What is ported
These are the TACZ v17 Bedrock models and textures, default configurations, gunshot sounds, and numeric gun-bone draw, firing, reloading and M870 pump keyframes adapted to Voxelcraft. Bedrock controllers, Molang expressions, animated player arms, attachment choices, inspect/aim/sprint animations, per-shell reload mechanics and exact Bedrock gameplay are not implemented. Keyframes are linearly interpolated; Catmull-Rom and Molang are approximated. M870 reload fills the magazine when its animation completes. Gunplay is first-person only; no inventory items, crafting or multiplayer. Ammo resets on world start and is not saved. Holstering cancels a reload without refilling. Do not enable alongside other weapon mods that patch the same controls.

## Credits
Gun assets are extracted from the supplied `TACZ_v17_public.mcaddon`; they belong to their original creators, not the Voxelcraft project. No asset license was found in that archive: check the original add-on's terms before redistributing this port. Voxelcraft port code uses the project's MIT license.
