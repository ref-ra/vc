# Looking Glass — Portal Gun & Full-body Mirrors

## Install

1. Export your world as a backup. Use the latest Voxelcraft build with Mods.
2. Disable **Nexus** or other mods that patch the same interaction/item methods. Looking Glass is a separate mod, not an update to Nexus. It checks conflicts before registering anything.
3. Open **Mods → Import mod ZIPs** and choose `voxelcraft-portal-gun-mirrors-1.0.0.zip`.
4. Select **Review & enable**, check the code-trust checkbox, approve, then close Mods. If you were playing, **Back to Game** resumes it.
5. Start/resume a world. One **Portal Gun** and four **Full-body Mirror Blocks** are added to empty inventory slots, without replacing your existing items. If full, clear space and use **Get inventory items** on the mod's panel. It only supplies missing item types.

This ZIP runs trusted JavaScript, just like the other Voxelcraft mods. There is no remote downloader or external asset dependency. It works with the existing offline edition; you do not need to replace the base game just to import this mod.

## Find them in inventory

- Press **E / Bag**. The gun is a real named stack, with its own icon and 3D held model. Move it to your hotbar and select that slot.
- Creative catalogue: **Tools → Portal Gun · Blue / Orange**; **Blocks → Full-body Mirror Block**. Click a catalogue slot, then a hotbar slot, as with native items.
- Survival: use the supplied inventory kit. No recipe/grinding requirement is imposed. **Get inventory items** is also available if you lose the items.
- Normal inventory moves, chests, dropping, pickup, offhand swaps and save/load use native named-stack behavior. Mirror stacks hold up to 16; guns do not stack. A gun is not a damage-dealing rifle.

## Shoot and walk through live portals

With the gun selected:

| Control | Action |
| --- | --- |
| Left click / Mine / **B** / blue panel button | Shoot blue portal |
| Right click / Use / **N** / orange panel button | Shoot orange portal |
| Clear portals panel button | Remove the pair; mirrors are kept |

Aim at **flat supported ground** or a **vertical wall** within 48 blocks. Ground shots deploy upright freestanding portal doorways; they do not create a horizontal hole in the floor. Wall shots find a supported base up to three blocks below the hit. Leave a clear three-block-wide, four-block-high supported approach in front. Ceiling and horizontal floor/ceiling apertures are not implemented. A rejected shot keeps your existing portal.

Shoot one of each color at least 3.5 blocks apart. The bright face shows the **live scene at the other end**, with perspective changing as you move. Walk into that bright face to travel; no Use click, obsidian or flint is needed. Wall portals activate just before normal wall collision, so no voxel wall needs to be carved away. The exit must still be loaded, supported and clear of solid blocks, water/lava or solid custom entities. Blocked exits push you back instead of putting you inside blocks. Back faces are dark, not reversed destinations.

Both ends are in the **same currently active dimension**. Portals do not load or simulate a remote world. Unloaded destinations cannot be used. Selecting another item restores normal mining/building immediately. Gun input does not mine a hole or damage a mob while shooting.

## Place a full-body mirror

1. Put a Mirror Block in your hotbar and select it.
2. Aim at the top of the ground, step back, then **right click / Use**. It can also stand beside a wall if there is enough space.
3. It occupies a thin, solid framed slab roughly **two blocks wide and three blocks tall**, facing toward you. It needs three supported clear columns and three blocks of headroom. It will not overwrite terrain or place inside you.
4. Stand in front and back up a few blocks. You will see your actual **face, torso, legs, armor and held item** in a live planar reflection—even in first person. Look around or move to watch perspective and pose change. In darkness, light yourself with a torch to see details.
5. **Mine / left click** the mirror to pick it up (survival needs an empty slot). In Creative it removes normally; more are in the catalogue. The back is opaque. Up to **four** mirror blocks can be placed in one active dimension.

Mirrors are saved mod-owned block-shaped entities, not numeric vanilla terrain IDs. Their thin slab has real collision and native targeting/pickup. They do not use a screenshot of the current screen or a prerecorded face picture.

## Saves, disabling and performance

- Normal world saves store your inventory items, mirror placements and portal pair. **Keep this exact ZIP enabled before loading those saves.** Remember startup approval only if you trust the code. Keep the ZIP next to exported world JSON.
- Export before disabling. Disable disposes live views/targets, restores input/icon/model patches and removes the mod's placed objects. In the currently loaded world, owned inventory/chest/drop stacks are converted to vanilla iron ingots (gun) or glass (mirror) so the live world can still be saved. Inactive dimension placements are removed too. Disk/exported backups are not rewritten or migrated automatically; they still need the matching mod when loaded.
- Reflection/portal views are **one bounce**, not recursive. Mirrors do not reflect other mirrors/portals, and portal views omit mirrors and the local avatar. Reflected full-body rendering is specifically enabled for mirrors. No infinite halls of mirrors.
- Render targets are capped at 512 pixels wide on desktop / 320 on touch. Only front-facing nearby on-screen portals and the two nearest visible mirrors update. Extra views cost GPU time; remove mirrors or reduce native graphics quality if needed. No frame-rate promise is made for physical phones.
- There is no multiplayer synchronization, arbitrary floor/ceiling portals, cross-dimension live view, ray tracing or physical optical simulation. Other trusted render/input mods can conflict. Physical mobile Safari/Android keyboards and prolonged GPU soak are not certified by browser tests.
