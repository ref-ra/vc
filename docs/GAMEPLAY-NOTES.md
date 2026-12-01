# Gameplay update — movement, living characters and equipment

This is a base-game update in `index.html`, not another mod. It keeps the original 36-slot inventory, block IDs, world save version 1, shared worker pool, runtime API and independent example ZIPs. No new dependency or game build step.

## Playing

### Traversal and swimming
- Walking into a single-block rise starts a real, swept-collision jump rather than instantly raising the player a block. The raised path is probed first, including runtime/mod colliders, so tall walls and low ceilings do not repeatedly trigger jumps. Sneaking bypasses auto-jump. **Settings → Smooth auto-jump** disables it if you prefer manual Space/Jump. Small collision steps still work and ease the rendered camera/body upward; their presentation offsets are never saved or used to move terrain.
- Ordinary movement, manual jumping, creative flight, ladders, collision and fall damage retain their existing authority. Camera/model smoothing does not overwrite player coordinates or AI collision boxes.
- In water, **Space / Jump** rises smoothly to a breathable surface, **Shift / Down** descends, and holding Jump while moving against a bank lets you climb out. The water surface check uses the same source/flowing-cell heights as the mesh (including full cells with water above), rather than treating every surface block as completely full.
- Sprint forward while submerged to swim faster in the direction you look. Movement and visual swimming poses blend smoothly in/out. The follow-up now shrinks the actual collision height to 0.6 blocks while swimming, allowing one-block-high/wide tunnels. Releasing sprint cannot force standing into a roof; standing returns when there is clearance. Compact stance is saved and restored. Lava remains slower; air, drowning, fire and hunger still apply.

### Living character presentation
- Native mobs smoothly turn their bodies via shortest-angle damping instead of snapping to 20 Hz AI headings. Heads track nearby players independently, with bounded neck yaw/pitch. Idle glances, breathing, distance-driven strides, eased limb transitions and alert zombie/bow-holding skeleton poses add motion without replacing AI. Cow horns follow the head.
- The player also has independent head/body heading, smooth crouch, blended swimming pose, airborne leg motion, hand/arm sway and main-hand action animation. First-person mouse aim remains immediate; smoothing does not add mouse-input latency. F5 / View still toggles the collision-aware third-person camera. Reduced-motion preference removes the existing hand bob and player breathing bob.
- Pause freezes pose time. World changes, respawn and large teleports reset presentation interpolation. Custom mod entities retain their own `animate` methods; the engine does not silently re-rig third-party models.

### Armor
- Open **E / Bag** for labeled **Helmet, Chestplate, Leggings, Boots** slots, a small equipment preview and your normal inventory/crafting grid. These slots are also available when using containers or the creative catalogue.
- Drag/click or tap stacks normally. Armor slots accept only the matching single armor piece. Shift-click armor in the ordinary/creative player inventory to quick-equip an empty matching slot. Right-click/Use a held armor piece to equip it (the old piece returns to that hand).
- Leather, golden, iron and diamond sets are craftable at the crafting table using their normal material. Helmet: `MMM / M M`; chestplate: `M M / MMM / MMM`; leggings: `MMM / M M / M M`; boots: `M M / M M`. Armor is also in Creative → Tools. Original procedural icons do not require a resource pack.
- Worn pieces appear on the third-person character, including an open-face helmet and limb-attached armor. The inventory preview uses the actual equipped material colors; it is a lightweight paper doll, not a second live WebGL renderer.
- Protection is deliberately simple: each armor point reduces eligible damage by 4%, capped at 20 points / 80%. Impacts, combat and heat wear equipped pieces; durability loss is at least one per eligible hit, increasing for stronger hits. Pieces break at their material durability. Fall damage, drowning, starvation and void damage bypass armor. Creative mode does not consume durability. There are no enchantments, armor toughness, shield blocking or exact Minecraft combat-formula claims.
- Armor HUD pips and item durability bars/tooltips show protection and wear.

### Offhand — any item
- The independent **Offhand** inventory slot accepts any normal item/tool, not only torches. **X** swaps the entire selected main-hand/offhand stacks without losing count or durability. Tap/click the small **X offhand HUD slot** for the same action.
- **V / touch Off Use** explicitly uses the offhand: place a block/torch, use a bucket, bow, hoe or shovel, equip armor, or hold to eat food. It follows the same world interaction and inventory-consumption rules as the main hand. Normal right-click retains interactive-block/main-hand priority and falls back to offhand placement/use when the main item has no applicable action. Use V / Off Use for offhand food. No second simultaneous melee/mining channel is added: X swaps a stored tool into the primary hand for that.
- Main-hand mining/attacking always uses the primary tool. An offhand torch remains held and lights the world while mining; it is not consumed just for shining. Both hands have actual first/third-person item meshes and atlas-correct item geometry. To bound shader/light costs, the brighter light-emitting hand supplies the existing single held world/entity light; this is not two unbounded dynamic lights. It follows that hand's actual attachment tip and respects **Held-item lighting**, radius/intensity controls and shader fallback. Potato disables held lighting by default; choose Low/Medium or enable it on supported hardware.
- Pause, inventory, death, world stop and existing cinematic visibility rules still hide/gate hand actions normally.

## Saves and compatibility

Export a backup before upgrading. Replace the base game's files with the updated game; there is no new mod to import. Existing installed example ZIPs are not replaced automatically. Browser saves are per origin: moving to a different preview host/port requires Export JSON from the old origin and Import JSON into the new one.

Armor and offhand stacks are deep-copied into optional `player.equipment` (four entries) and `player.offhand` (one entry) save arrays. Old worlds without those fields load empty equipment slots. New saves validate slot/type/count/wear structure and restore equipment alongside inventory. Native dimension travel carries the current equipped armor/offhand rather than restoring stale equipment from the destination snapshot. Equipment drops once along with normal inventory on survival death, and empty slots do not leak between new worlds. Keep backups if downgrading: an older engine does not know about these new equipment fields/items.

`engine:Motion` and `engine:Equipment` are discoverable systems for trusted mods. `Player.held('main'|'off')`, `Player.setHeld(stack, hand)`, `Player.withHand(hand, fn)` (synchronous, exception-safe) and `Player.swapHands()` share the existing inventory/use machinery. `Items.define` accepts `armor: {slot, points, durability, color}`. As before, approved same-realm mods can conflict with engine patches; this is not a sandbox or a guarantee of compatibility with every third-party mod.

## Verification and limits

`tests/gameplay.test.cjs` runs actual browser/WebGL engine checks for jump arcs, tall-wall/ceiling probes, small-step presentation, sneak bypass, shortest-angle mob/body/head poses, cow horns, pause, player pose blending, source-water buoyancy/bank exit, armor recipes/slot restrictions/protection/durability, every built-in offhand item swap, main-hand mining with offhand light/attachment position, torch placement, buckets, food, exception-safe hand selection, deep-copy/validation/legacy saves, actual save reload, death drops and portrait/landscape equipment layout. Real GPU screenshots cover the equipment UI, both held hands and worn armor. Runtime dimension tests also check equipped armor/offhand surviving travel and worker-encoded saves.

Run the complete regression with:

```sh
LD_LIBRARY_PATH=/tmp/al2023/lib node --test --test-concurrency=1 tests/*.test.cjs
node tools/sync-mod-starter.cjs --check
```

The library path is specific to this test sandbox, not a game runtime requirement. Testing uses software Chromium; physical mobile Safari/Android, hardware frame rates, multiplayer replication and prolonged soak are not certified. This is an implemented and regression-tested gameplay improvement, not a claim of perfection on every device or mod combination.

Final validation: **95/95 checks passed** in the full sequential regression, including all existing engine/environment/mobile/runtime/worker/importer/Nexus/Odyssey suites and the new gameplay suite. Embedded templates, inline JavaScript syntax and whitespace checks passed. An earlier batch encountered a transient Chromium launch SIGSEGV in the worker suite (before its checks ran); its isolated retry passed and both subsequent complete sequential runs passed. The final run also covers the offhand's legacy `Avatar.hand` parent visibility gate, preserving older cinematic/gun-mod hand hiding while cancelling main-hand swing locally for steady offhand lighting. No physical-device or prolonged-soak performance claim is made.


## One-block jump reliability fix

The first smooth-traversal build still lost jump height because it applied gravity and then used only the end-of-frame velocity for the whole displacement. At a 20 Hz simulation step, a player jump rose only about 0.90 blocks (about 0.96 at 30 Hz). Native mobs additionally used a 95% jump impulse and could not clear a full block reliably even at 60/120 Hz. The old regression checked a player jump at 60 Hz but missed those cases.

Player and native-mob airborne movement now integrate displacement over the gravity interval, including a terminal-velocity crossing, while retaining the normal swept collisions. Mobs use the full standard jump impulse. This restores a smooth roughly 1.10-block jump arc rather than adding a teleport or changing gravity. Water, ladders and flying keep their separate movement rules; the scoped lunar gravity still uses the current physics constants.

The new regression requires actual supported landings on a full-block ledge for manual player jumping, automatic climbing, and all seven native mob types at 20, 30, 60 and 120 updates/second (36 scenarios). It reproduced the failures before the fix and passes afterward. Full final sequential regression: **96/96 passed**, including swimming, armor/offhand, native dimensions, and all three existing example mods. This is simulation-rate coverage in software Chromium, not a physical-device FPS guarantee.
