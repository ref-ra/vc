# Waterways & navigation

Native base-game features: no mod import or new runtime dependency. Existing terrain, inventory, physics, runtime entities, dimensions, lighting, saves and controls are reused.

## Coordinates and travel

Open **Packs → Coordinates** to enable floored X/Y/Z beneath the day/time while playing, or disable it there. **Copy current coordinates** is on the same card. Clipboard-denied/file launches fall back to selected text and browser Copy. This replaces the earlier Settings coordinates control. See [Life Towns](LIFE-TOWNS.md) for settlements and `/town`.

Open Chat with `T`, `Enter`, `/`, or the touch **Chat** button:

| Command | Behavior |
| --- | --- |
| `/coords` (or `/coordinates`) | Show current coordinates/dimension. |
| `/tp 120 70 -200` | Teleport to numeric X/Y/Z. |
| `/tp ~10 ~ ~-20` | Relative offsets from current position. |
| `/structures` | List the actual supported structure names. |
| `/locate dungeon` | Report an entrance/site without moving. |
| `/tp structure dungeon` | Find and travel to a verified safe entrance. |
| `/tp structure mineshaft` | Travel to a large mine entrance. |
| `/tp structure cabin` | Travel to a native discovery of this type. |

`/teleport` aliases `/tp`; `/tp cabin` also works. Use `/structures` for all names rather than guessing. This is local single-player travel, not a server command or cross-dimension portal. Inventory, health and spawn are retained. Numeric Y is the player's feet; X/Z must be within ±523900 and Y within 1–125. Numbers and `~` offsets are accepted, not exponent/hex syntax. Blocked/fire/lava/cactus destinations are rejected. Numeric travel does not require a supporting floor: do not intentionally teleport high above the ground in survival.

Native structure search requires the overworld and enabled structure generation. It is bounded, so a rare kind can be absent nearby. Discovery lookup samples seeded regions without generating all their chunks. Teleport warms a 3×3 neighborhood, verifies discovery metadata and searches a clear landing; old edited/saved terrain may legitimately cause refusal. Failed/remote searches release resident chunks while preserving edits. World changes cancel pending travel; simultaneous teleports are rejected. Custom dimensions only allow destinations whose required neighborhood has already been loaded or saved; no overworld terrain is generated into them.

## Clock

Craft four **gold ingots** around one **redstone** in a cross. The clock has a live 32-frame day/night icon in inventory/hotbar and a live face on the held solid model. Hold it in either hand for the numeric day/time, native ticks and Day/Night readout; Use also reports time. The gameplay day/time readout remains visible without requiring a clock. The icon reflects the existing world cycle, not real wall time (native tick 0 is 06:00).

## Boats

Craft five matching **oak, birch or spruce planks** in a U. Aim at clear open water and **Use** to launch; the item is consumed. Aim at the boat and Use to board. Movement controls paddle and steer, with animated oars, collision and a seated third-person pose. **Sneak** dismounts; on touch the default Sneak button is labeled **Down**. Move away from obstructions if no safe exit is available.

Sneak + Use an unoccupied boat to recover it, or attack it three times. The matching wood item drops. Boats have six health and a placement limit of twelve per active dimension. They float/beach/fall through native physics; this is a simple single-rider watercraft, not a vehicle engineering or passenger/cargo system. Boats persist through saves and belong to their dimension. Riding state is transient and is cleared on world/dimension travel, death and teleport.

## Fishing

Craft a rod with three sticks diagonally (top-right to bottom-left) and two string down the right side. The native rod has a solid 3D shaft, reel and line detail, plus a world-space float/line while casting.

1. Aim toward open water. The landing area must contain at least six cells of two-block-deep water in a 3×3 pool.
2. **Hold Use to charge** (up to 1.1 seconds). The view gradually zooms, movement slows and the rod draws back. **Release Use to cast** the float along a gravity-driven arc. More charge gives more range; adjust your aim to clear the bank. Holding alone never launches a float, recasts or hooks. Accidental taps spend nothing. The line has a 32-block tether; flight is limited to four seconds. Swept collision stops casts at banks/walls instead of passing through them.
3. Wait 4–10 seconds for **BITE**, then tap Use within 1.6 seconds.
4. Keep the white marker inside the moving green zone: **hold Use to pull upward, release to ease downward**. Build catch progress while managing tension. Too much tension or the 18-second limit loses the catch.

Desktop uses the ordinary Use control; touch uses **Use** (or **Off Use** for an offhand rod). Reeling in early or missing a bite resolves the cast. A resolved cast costs one of the rod's 96 durability; changing item, moving too far, opening screens or changing worlds cancels it and removes temporary resources. Pointer cancellation also cancels without launching. Hitting land or losing a valid fishing pool resolves as a failed cast. Charge/zoom, active casts and minigames do not survive saves.

Successful catches yield **raw fish 95%**, **diamond 1%**, **emerald 1%**, **gold ingot 1.5%**, or **book 1.5%**. Rare treasure requires winning the skill game; it is not granted on a timer or cancellation. Catch outcome is fixed at cast creation. Raw fish restores two food points; furnace-smelt it into cooked fish for six. The minigame represents a catch and does not remove a particular ambient fish entity.

## Aquatic life

Eight fish variants combine different colors, body depths/lengths and markings. Turtles, seabed crabs and jellyfish add distinct animated silhouettes. Fish, turtles and jellyfish choose three-dimensional water targets and smoothly swim up/down as well as in both horizontal directions. Axis-separated collision lets them slide along banks, the surface and seabed instead of freezing all movement when one axis is blocked. Full occupied-volume water checks retain them inside loaded water. Ambient spawns require clearance for the whole body; a bounded recovery nudge also frees creatures from old saves or edits that left them straddling a bank/surface. Crabs descend toward the seabed and crawl along it. All take damage and suffocate out of water. Fish/crabs drop raw fish. They are passive; breeding, schooling, jellyfish stings and a full ecosystem are not implemented.

Ambient spawning only uses lit, loaded overworld water near the player. It is bounded to eighteen nearby aquatic entities with a 200-runtime-object safety cap, checks at two-second intervals, and despawns ambient aquatics beyond 100 horizontal blocks. Individual boats/aquatics use native runtime save/dimension ownership; spawning is not enabled in custom dimensions or the Nether. Disabling hostiles does not remove passive aquatic life.

## Liquid interactions

Mining/attacking cannot destroy water or lava, in survival or creative—even when a rod, boat or bucket deliberately targets the liquid surface. Liquids produce no mining cracks, drops or mining tool wear. Buckets still collect/place fluids normally; native fluid simulation and block placement are unchanged.

## Maintenance, compatibility and verification

- `runtime/waterway-content.js`: append-only native item definitions, recipes and procedural textures.
- `runtime/waterways.js`: navigation, models, boats, fishing, aquatic life, validation and lifecycle.
- `node tools/sync-waterways.cjs` embeds both modules in `index.html`; `--check` verifies exact parity. Chat changes also require `node tools/sync-game-features.cjs`.
- `node tools/package-waterways.cjs` creates `releases/voxelcraft-waterways-and-navigation.zip`. Extract and open `voxelcraft-offline.html`; **do not import it as a mod ZIP**.
- Export valuable saves before changing launch files. Browser saves follow the file/URL origin. Keep matching mods with modded worlds; older clients may not understand the new items/entities. Old terrain is not regenerated to insert discoveries.

`tests/waterways.test.cjs` passes **28/28** checks covering coordinates/copy fallback, strict command parsing, cancelled/busy/blocked teleports, actual cabin/dungeon landings, custom-dimension ownership, clock resources, recipes/models, boat collisions/recovery/saves, fishing skill/treasure/lifecycle, real CDP touch charge/release/hooking/cancellation, desktop charge/zoom/slowdown/release, cast strength and swept wall collision, autonomous volumetric swimming, ascent/dive and surface/bank sliding, liquid mining protection and bucket collection, aquatic habitat/variants/combat/caps, mobile fit and rendered desktop/portrait views without browser/shader errors.

The initial follow-up serial regression run passed **360/360** checks in one run. After adding whole-body spawn clearance and bank recovery, the final sweep passed **348** checks; the bow suite encountered a Chromium startup SIGSEGV before any test logic, then passed **12/12** immediately on retry. No gameplay assertion failed in that final sweep/retry. The generated offline HTML also passed a real `file://` launch with HTTP(S) requests blocked: teleport, Settings coordinates, live held clock, charge/zoom/release and float landing, three-axis swimming, protected water, native save validation/storage and restoration of three boats/eight fish, with zero network attempts, browser/shader errors or WebGL errors. ZIP CRC and exact packaged source/document parity are verified during packaging. Physical Safari/iOS/Android devices, hardware performance and multihour play have not been verified.
