# Life Towns, reputation and living factions

Native gameplay in the existing single-file game, not a mod or simulated UI. Existing chunks, block collisions, inventory, damage, entity registry, rendering, dimensions and save storage are reused.

## Getting started

- **Packs → Coordinates → Enable coordinates** shows floored X/Y/Z immediately below the day/time during gameplay. Disable it in Packs; Copy is on that card too. It is a local preference, not a world rule or Settings checkbox. Chat `/coords` still works without the overlay.
- The old **TRAIL** label meant the exploration pack's saved waypoint compass—not a trial or timed challenge. It now reads **WAYPOINT**. Coordinates do not enable the waypoint or ruler.
- `/town` reports title, global reputation and the nearby town's local reputation, supplies and event.
- `/locate life_town` and `/locate bandit_outpost` search a bounded surrounding region. `/tp structure life_town` and `/tp structure bandit_outpost` travel to verified generated sites. Search can honestly report no suitable site. These commands require the overworld and enabled structures.
- Approach civilians with bread and **Use** to support their town. Approach traders with emeralds and Use; **Sneak + Use** selects iron instead of bread.
- **Use** a friendly Rager while sneaking and holding apples to gain trust. Only naturally friendly Ragers are tameable. Four offerings, at least twenty gameplay seconds apart, establish ownership. Use a tamed Rager to ride; Sneak/Down dismounts onto safe ground. Sneak + Use while unmounted toggles Follow/Stay.

## Settlements and native construction

There are twelve seeded town arrangements: Market Cross, Twin Courts, Long Green, Citadel Ward, Orchard Ring, Riverside Row, Three Commons, Crescent Yard, Four Gates, Craft Quarter, Watch Hill and Garden Borough. Each has multiple houses, an open square, connected roads through real doorways, two to four defensive towers/posts, variable palisades/gates, lamps, furnishings and native workstations. Civilians, equipped guards, a trader and a Rocky Golem occupy real collision-checked positions.

Twelve independently arranged bandit camps use their own building footprints, rather than town subsets or rotations: Axe Camp, Split Stockade, Ranger Yard, Broken Keep, Twin Bastions, Long Barracks, Quarry Fort, Watch Ring, Caravan Trap, Three Towers, Timber Redoubt and Leader Stronghold. They vary building count, lodge/barracks dimensions, spatial organization, defenses and tower placement. Native loot chests contain ordinary inventory stacks. Bandits patrol their camp; leaders carry iron axes, melee fighters stone axes, and ranged fighters bows.

Sites are rare candidates, not guaranteed villages per biome. Each 768-block region has at most one candidate, with a 62% candidate roll (65% town / 35% outpost), **before** terrain and collision rejection. The full sampled footprint must be dry, low-slope, within build height and outside oceans, trenches, marshes and mountains. Nearby dungeon/discovery candidates veto construction. Regional placement provides minimum spacing. Foundations and graded gate approaches are native blocks; structure writes belong to their owning chunk. Disabling structures prevents new construction.

Existing saved/edited chunks are not regenerated. An ordinary native chest tile carries a generated-site marker; seed correspondence alone never creates phantom residents in an old unbuilt chunk. Previously discovered towns retain their memory even if the player later removes that chest.

## Reputation, trust and consequences

Both global reputation and each town's local score persist. **Heroic Knight** starts at +40 global; **Black Knight** at −40. Scores are bounded to ±200 and never automatically decay. Every town retains its most recent sixteen incident descriptions alongside its persistent score; descriptions are a bounded log, not an unlimited crime ledger.

- Supplying bread once per town per 1,200 gameplay seconds earns +4 and restores four supply units.
- Effective participation in a successful raid earns +20; a creature-threat defense earns +10. At least three damage contribution is required. Defeating an actual town attacker also earns +2.
- Attacking residents/guards/traders costs −8, attacking a Golem −12, and killing a protected resident costs another −25. Player arrows and player-ignited TNT/chain reactions carry blame. Environmental or enemy damage does not falsely accuse the player.
- A recent attack raises an alarm. Local score ≤−20 is hostile; an unfamiliar town also considers global reputation against its seeded strictness (threshold −35 to −65, with local influence). Thus some unfamiliar towns immediately attack a Black Knight while others initially tolerate one.
- Civilians shelter during alarms/raids. Guards and Golems attack actual hostile targets, not neutral residents or a peaceful player. Hostile towns refuse aid/trade. Friendly towns acknowledge heroic status.

A trader normally exchanges two emeralds for four bread, or three emeralds for three iron with Sneak. Heroic status, a merchant or Special Trading Day reduces the cost to one/two respectively. Particularly social traders also discount established local friends. Supply units are spent by trades; merchant arrivals, celebrations, defense and food aid restore them. Celebration gives one two-loaf gift per town/event. Empty stores really refuse trades.

Positive actions can earn redemption; simply waiting, restarting, leaving a town or changing dimensions does not erase serious negative scores. Reputation is per saved single-player world, not an online account service.

## Event director and raids

The director checks nearby activity every ten gameplay seconds, after the town's initial ninety-second settling period and event cooldown. An eligible check has a 15% event roll. Weighted events are Bandit Raid, Merchant Arrival, Celebration, Hostile Creature Threat, Guard Patrol and Special Trading Day. Disabled hostiles suppress hostile events. Only one major hostile event owns the world slot at a time; leaving it does not permit a second raid elsewhere.

Raids progress through detection (3 s), warning (5 s), preparation (10 s), attack (up to 180 s), resolution and aftermath (15 s). Residents seek homes; guards take posts. Four to ten bandits spawn around sixty blocks from the center, outside the defenses, using collision/terrain checks. Town size and player equipment influence count. Melee units rally on a defender, ranged units advance on a flank and fire ballistic, terrain-occluded arrows, and timid depleted survivors can retreat. Guards/Golems and raiders exchange real health damage without requiring player participation. Creature threats use two dangerous creatures through the same warning/defense lifecycle.

Victory removes remaining event actors, replenishes supplies and conditionally rewards actual player help. Failure removes eight supply units; casualties reduce stores further. Dead permanent residents recover after 900 gameplay seconds when their site can safely activate. A five-minute cooldown follows resolution. Turning off hostiles explicitly cancels hostile events without a loss penalty or reward.

Merchant Arrival adds a visiting physical trader and stock. Celebration heals residents, restocks and gathers them near the square. Guard Patrol moves actual guards around the perimeter; Special Trading Day changes real prices. These are finite events, not decorative labels.

**Non-destructive scope:** raiders attack actors, not blocks. Buildings are not scripted to collapse, and no structural reconstruction/repair AI is shipped. Recovery means residents and supplies; player edits/explosion damage are never overwritten by a cosmetic repair. There are no siege engines, faction conquest, inter-town trade caravans, reinforcement waves or long-distance economy simulation.

## Rocky Golems, personalities and Ragers

Rocky Golems have native collision, 100 health, slower heavy movement, twelve-damage melee swings, attack/walk animations and threat selection biased toward protecting civilians. Valid hostility includes raiders, hostile native creatures and a player who earned hostility or attacked them. Walls block attacks and arrows.

The shared personality data contains aggression, courage, social tendency, caution and loyalty. Seeded traits affect detection, fear/retreat, social greetings/discounts, navigation timing, defensive priorities and Rager following. Trusted mods can register profiles through the existing system registry; see [APIs](../APIs.md#native-life-towns-and-personalities).

Natural nearby Rager personality rolls are friendly **1.5%**, aggressive 45%, territorial 35%, timid 12%, protective 4.5% and loyal 2%. Most are dangerous: aggressive ones pursue nearby survival players, territorial ones defend a smaller radius, timid ones flee, protective ones challenge raiders, and loyal wild ones may follow another Rager. Friendly wild Ragers flee sprinting approaches. Other profiles cannot become tame merely by feeding.

Taming consumes four apples over time, retains personality and saves an explicit owner ID. Only that owner can mount or command Follow/Stay. Follow uses local pathfinding (within 55 blocks), not teleportation; Stay does not disable self-defense. Riding uses ordinary desktop/touch movement and Jump, collision/headroom checks and safe dismount. Mounted Ragers still take environmental/fall/drowning damage. Mount input and riding state are transient: save/load, death, teleport and dimension changes dismount. A Rager belongs to its native dimension and does **not** automatically accompany a portal crossing. This is single-player ownership recognition, not multiplayer authentication, breeding, armor or pack cargo.

## Persistence, bounds and compatibility

`lifeTowns` version 1 stores global/local scores, player identity, incident histories, supplies, strictness, cooldowns, rosters, traits and events. Native `engine:LifeActor` snapshots carry actor health, equipment, trust, owner, follow/stay and personality. Runtime actors and stored dimensions are validated before world mutation. Old saves without society data start neutral; native saves/mod entities/inventory remain on their existing paths. Export valuable worlds before changing versions or launch files; old clients cannot safely understand new actors.

Nearby sites activate within 100 horizontal blocks. Permanent distant rosters become snapshots; event actors may retain bounded runtime records, but are hidden and freeze AI, damage and lifetime outside the town activity radius. Their timers also freeze, preventing offscreen massacres/rewards or expiry-based false victories. Tamed companions are retained but only simulate while nearby/loaded. Society time advances only during active overworld play, not while paused/in other dimensions.

Town history is capped at 96 discovered sites, with a visible warning rather than silent eviction of old crimes. There is no unbounded all-world simulation. Actor safety caps use the shared object count (180 ordinary activation / 195 event spawn); up to four natural nearby Ragers, two path searches per frame and 500 expanded nodes per search bound local work. Site cache: 64; expensive construction-plan cache: 2. Navigation is local, one-block-step and collision-aware; arbitrary player-built mazes or destroyed access routes can prevent an actor reaching its goal. The bounded stuck recovery looks for a safe home-adjacent position; it is not a global path solver.

## Maintenance and verification

- Maintained modules: `runtime/life-sites.js`, `runtime/life-actors.js`, `runtime/life-towns.js`.
- Embed/check: `node tools/sync-life-towns.cjs` / `--check`. Coordinate/chat changes also use `sync-game-features.cjs`; travel changes use `sync-waterways.cjs`.
- Package: `node tools/package-life-towns.cjs` produces `releases/voxelcraft-life-towns.zip`. Extract and open `voxelcraft-offline.html`; **do not import this native distribution through Mods**.
- Offline smoke: `node tools/smoke-life-towns.cjs` launches the generated HTML through `file://` with HTTP(S) blocked and verifies settlement travel/activation, coordinates, reputation, owner identity, events, native storage/restoration and zero browser/shader/WebGL/network errors.
- Full serial regression: `node --test --test-concurrency=1 tests/*.test.cjs` (the sandbox Chromium additionally needs its local library path).

Life tests exercise all 24 arrangements for unique footprints, bounds and traversable interiors; actual seeded settlement travel/markers/loot/activation; both reputation titles and unfamiliar-town hostility; real aid/trade, event effects, raid phases/resolution and autonomous fighting; shelter/path collision, golem/ranged combat and player arrows/TNT blame; all Rager profiles, timed taming, ownership, riding/follow/stay; stored saves/dimensions/validation/deduplication; distant actor/timer freeze and resume; hostile-toggle cancellation; real CDP touch mount/joystick/dismount; and rendered desktop/portrait/landscape HUD fit with no browser, shader or WebGL errors.

Physical Safari/iOS/Android devices, real GPU/mobile performance, statistical whole-world generation density and multihour emergent behavior have not been verified. Automated touch emulation is not a hardware benchmark. No guarantee of unlimited settlement memories, instant maze navigation or complete society simulation is made.

Final regression coverage: **384 checks passed across the full serial sweep and one startup-only retry**. The sweep passed 372 checks, but the streaming/weather suite's Chromium process crashed with SIGSEGV during browser launch before test logic. That suite immediately passed all 12 checks on retry. No gameplay assertion failed in that final sweep/retry. The preceding clean full run passed 382 checks before the two additional ownership/distant-freeze cases were added. A later expanded threat-movement assertion exposed an exterior path-range bug; it was corrected with bounded partial-path progress and passed in the final sweep. Offline bundle smoke, ZIP CRC/source parity and embedded-source parity also passed.
