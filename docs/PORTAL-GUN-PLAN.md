# New example: live linked portals + guns

Audit: engine has one authoritative active world, coordinated main-thread Three renderer, render-pass hooks, synchronous player/voxel collision, native mob ray/hurt methods, owned custom entities and scoped patches. The earlier ring demo requires Use; it must remain a separate example. Pending player-guide improvements are preserved.

Implement a separate ZIP mod (nexus) using the existing runtime: two same-world freestanding apertures, actual mapped destination-camera render targets with exit-plane clipping, screen-projected aperture sampling, front-to-back swept player crossing with transformed velocity/yaw and safe loaded/unblocked arrival, bounded nonrecursive passes and cleanup. No fabricated inactive-dimension or infinite-recursion claims.

Add a demo weapon mode rather than unsafe dynamic inventory IDs: equip toggle, fire/reload controls on keyboard/touch, owned 3D weapon presentation, ammunition/cooldowns/recoil/tracers/procedural sound, terrain-occluded damage against native mobs and practice targets. One-hop portal bullet mapping where supported. Mask native mining only while armed; restore original Interaction method on unload. Persistent own targets/portals and bounded opt-in weapon state. No forced terrain edits, items, or new worker pools.

Provide a separate in-game download, inert Read guide, source ZIP format docs and true browser tests for portal pixels/clipping/state restoration, traversal/arrival guards, gun hit/cover/reload, source parity and cleanup. Limit preview resolution/update rate; document no inactive-world view, recursion, arbitrary portal placement on block surfaces, third-party actor transit or multiplayer authority.

## Implemented and verified

Separate `examples/nexus-mod` template and Mods download button; cyan/orange owned persistent entities; mapped cameras with oblique near clipping and projected UV sampling; front-face/frustum/distance culling; per-view maximum 640px width. Two-pass maximum, no recursive textures. Try/finally restores visibility and renderer state even if render throws. Owned render targets disposed with entities.

Safe placement searches already loaded dry supported terrain without editing blocks; natural-world playtest caught overly strict 5x5 terrain requirements, reduced to a 3x3 walkable footprint. A seeded real world (`nexus-playtest`) spawned both endpoints successfully with no runtime diagnostics. First endpoint 11 blocks from spawn; second 25 blocks. Screenshot visually inspected locally. Swept crossing preserves yaw/velocity and rejects blocked/unloaded/unsupported destinations.

Weapons: rifle/scattergun equip modes, bounded ammo with timed infinite-reserve reload, native mob damage, resetting practice targets, occluded one-hop portal bullet rays, bounded tracers, recoil, owned camera model and existing procedural audio. Scoped Input.reset patch prevents held touch FIRE from surviving pause/reset; Interaction patch suppresses native mining/placing while armed.

Browser tests verify actual render-target AND aperture pixels, clipping an intervening wrong-side object, live color changes, injected-render-error cleanup, traversal and reverse return, cover/damage/cadence/reload, native mobs, actual keyboard and FIRE pointer input, pause release, mobile fit, entity restore and complete unload. Full suite: 76/76 passed in software Chromium; physical device FPS, mobile Safari and prolonged memory soak remain unverified.
