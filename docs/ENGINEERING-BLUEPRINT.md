# Workshop Engineering — implementation blueprint

**Status: design, not a shipped vehicle/farm pack.** The bow and visual-style changes accompanying this document do not implement machinery. No nonfunctional engineering buttons are added to Packs.

## 1. Product direction

Build a machine out of understandable parts, inspect why it works, then reuse the same parts in something different. A water-powered harvester, a small cart and eventually an aircraft should share a power/control vocabulary. They must not be three unrelated spawn buttons or cinematic vehicle models. Take inspiration from constructive engineering games, not their artwork, item names or implementation.

The first satisfying moment is a player-built mechanism doing useful work: turning a water wheel, seeing a shaft drive a harvesting arm, finding produce in a real chest. A car comes after reliable moving assemblies; a plane comes after collision and force stability. A nice-looking rotating mesh is not an engineering system.

### Design principles

- Build in the ordinary world with real parts and inventories. No separate puzzle map or mandatory quests.
- Parts show connection faces and motion direction; power failure explains **why** (disconnected, overloaded, blocked, no input, output full).
- Engineering is optional. No new restrictions on normal mining, crafting, travel or saves.
- Energy, items and blocks cannot duplicate during assembly, sleep, reload, collision or deactivation.
- Existing ZIP permissions, ownership, world providers, renderer and worker architecture remain authoritative.
- Desktop and touch have equivalent operations. No compulsory keyboard-only vehicle controls.

## 2. What the current engine supports—and does not

Inspected: native `World` block/tile storage; `Physics.move` voxel/AABB sweeps and `rayBox`; `Entities`; `VoxelRuntime` systems/classes/owned objects, render/update hooks, dimension persistence and trusted package lifecycle; `Inventory`, `Screens`, `Recipes`, crop growth/furnace ticks and revision/epoch-aware saving.

Useful foundations: runtime-owned entity transforms and serialization, native block edits with dirty-neighbor rebuilding, exact stack transactions, bounded worker jobs, explicit mod permissions and safe unload guards for saved providers.

**Missing foundations:** general rotating rigid-body collision, mechanical graph solving, transactional block-to-body conversion, persistent engineering part definitions, moving container/block interactions and stable rider contact. The native player AABB solver is not a general six-degree-of-freedom physics engine. Do not monkey-patch it per vehicle or pretend the current transform API supplies these features.

Implementation needs a small, maintained native engineering service plus an optional Workshop content pack. A pack can register parts and recipes through a reviewed additive registry; it should not mutate native global tables through arbitrary patches. Prototype a bounded registry contract before exposing it to third-party mods. This document proposes contracts; they are **not existing APIs**.

## 3. Shared architecture

```text
World parts + ports → Connection graph → Mechanical network solver
                             │                   │
                             │             speed / torque / load
                             ▼                   ▼
                      Assembly transaction → Work devices
                             │               (harvest / plant / transfer)
                             ▼
                      Assembly body + collision
                             │
                      actuators + controller
                      ├─ wheel traction → cart
                      ├─ bearing rotation → farm arm
                      └─ thrust + wing lift → later aircraft

Inspect tool → same graph/body state → explanation overlay
Save provider → versioned networks / assemblies / inventories / transaction state
```

### Proposed module boundaries

| Module | Owns | Must not own |
|---|---|---|
| PartRegistry | namespaced immutable definitions, ports, mass, recipes, render adapters | unrestricted writes to native item IDs |
| NetworkService | dirty-connected components, signed speed ratios, torque budget | world scans every frame |
| AssemblyService | explicit bonds, validated capture/release, local block records | removing arbitrary neighboring terrain |
| BodyService | bounded fixed-step transforms, collision proxies, sleeping | native player movement replacement |
| WorkService | device cycles and atomic inventory/crop transactions | unconditional crop removal or item spawning |
| ControllerService | occupancy, input leases, emergency stop | global key interception while typing |
| Workshop pack | part content, model/audio recipes, player guide | alternate save loader or physics singleton |

All ownership is per dimension and per provider. Unknown/custom dimensions opt in to world collision and material rules; never assume the overworld's ground direction or gravity. Cubic Planet support requires its own adapter and is not a free consequence of vehicle support.

## 4. Parts and mechanical rules

### Initial stationary kit

- **Hand crank:** short, explicit player effort; makes testing possible without fuel or an unlock tree.
- **Water wheel:** finite torque from validated adjacent flowing-water samples, not arbitrary decorative water.
- **Shaft:** axial mechanical connection on opposite faces.
- **Gear pair / gearbox:** explicit signed ratios; changes direction or speed at a reciprocal torque cost.
- **Clutch:** connects/disconnects a network without deleting its state.
- **Bearing:** one constrained rotating assembly relative to a fixed anchor.
- **Harvester and planter heads:** use the same device cycle/inventory rules as other work devices.
- **Storage interface:** transfers to an attached real chest only when aligned and connected.
- **Inspection wrench:** inspect, rotate unassembled parts, preview bonds, assemble/park/disassemble with validation.

No arbitrary stress meter currency. Define torque in consistent game units and explain it with available torque, required torque and speed. A source supplies a bounded torque-versus-speed curve. Gearing conserves power up to explicit friction loss; it does not multiply free power. Loads sum after ratio conversion. Too much demand stalls the component rather than oscillating violently or destroying builds without warning.

Network topology rebuilds only when a part/port/clutch changes. Contradictory gear cycles are rejected and highlighted. Redundant valid cycles cannot double-count power. Disconnected sources sleep. Visual shaft angle interpolates solver phase; it is not the simulation authority.

## 5. Assemblies: explicit connections and safe conversion

Players explicitly bond a selection of parts/blocks. A bearing/controller previews the resulting connected component and excluded neighbors. No automatic flood-fill that accidentally captures the ground, a house or somebody's chest.

Initial limits are **proposed acceptance budgets**, not measured performance claims: 128 blocks per mobile assembly, 16 active bodies per nearby simulation region, 512 total active moving blocks on the default profile, 16-block assembly extent. Measure and lower these if necessary. Allow only known, non-fluid, non-fire, non-growing blocks at first. Reject beds, portals, multiblock containers and unknown tile entities with a clear explanation. A later adapter can explicitly support a tile type without silently discarding its data.

### Capture transaction

1. Validate permission, dimension, selection bounds, all loaded chunks, block/metadata/tile snapshots and source revisions; reserve an assembly ID.
2. Prepare the local block snapshot, collision proxies and serialized inventory payload. Do not alter the world yet.
3. In one simulation boundary, recheck revisions, write the provider's prepared transaction record, remove the exact source blocks, publish the body, then mark the transaction committed.
4. Saving observes only the pre-capture state or the committed post-capture state. A failed publication restores the exact source snapshot before the boundary returns.
5. Reload recovery uses transaction ID and source-cell hashes. Never blindly respawn both body and blocks. Corrupt/conflicting records remain quarantined for export/recovery, not silently deleted.

World persistence and provider data must be saved in the same validated save snapshot. Do not advertise transactional durability if a separate localStorage key can get ahead of the world save.

### Park/disassemble transaction

Require a stopped body, grid-aligned rotation and a fully loaded destination. Preview every occupied cell. If even one destination is blocked, **do nothing** and highlight the conflict. Never replace terrain to make parking convenient. Recheck destination revisions and publish the exact inverse transaction. Returned containers preserve their contents. Disassembly, breaking and unload have one authority for drops; no second item payout path.

## 6. Three build blueprints

### A. First complete release: compact crop harvester

```text
Stream → Water wheel ─ Shaft ─ Clutch ─ Gearbox ─ Vertical bearing
                                                     │
                                        bonded rotating arm
                                        [harvester][planter]
                                                     │
                                          shared buffer chest
                                                     │
                                           aligned output port
```

The bearing moves an actual bonded arm through a bounded swept region. Harvester acts only on mature native crops within its physical head footprint. A successful cycle reserves output space, validates crop state/revision, removes/updates it once and commits actual yields. Full buffer: stop harvesting and show "Output full". Planter reserves one real seed, validates replaceability/farmland and commits the placed crop plus consumption together. No free seeds, remote chest access, infinite duplicated drops or harvesting through walls.

If crop API adapters are not ready, ship the crank/shaft/clutch/bearing test rig first, **not** a fake harvester. Native crop randomness/lighting remains unchanged. Sleeping/unloaded farms do not simulate offline growth or production in release one.

### B. Second release: player-built utility cart

```text
    steering axle                    fixed driven axle
  [wheel]──[frame]────────────────[frame]──[wheel]
              [seat / controller]
              [engine]──[gearbox]──[differential]
                  [fuel store]       [cargo chest]
```

Four wheel contacts, grounded traction, mass from assembled parts/cargo and explicit engine power. Braking is separate from reverse; no instant velocity inversion. WASD: throttle/brake/steer; Use: board; dedicated Exit and Stop available on touch. Stop invalidates the controller lease immediately. Exit searches for safe unloaded/collision-free space and explains failure rather than placing the player inside terrain. Controller input is suppressed in chat, menus, background tabs and on disconnect/blur.

First cart is one constrained rigid assembly with suspension ray contacts, not four independent rigid-wheel bodies. Limit speed and sweep its collision proxy through the complete displacement. If a path reaches unloaded terrain, brake at the loaded boundary and show "Waiting for terrain"; never fall through or generate distant chunks without a budget. No arbitrary script coordinates hidden behind steering animation.

### C. Later release: fixed-wing aircraft

```text
                    propeller ← engine / fuel
                             │
             left wing ─ fuselage / seat ─ right wing
                             │
                    tail + control surfaces
                    landing wheels / brakes
```

Requires proven 6-DOF body contact, angular inertia and rider transforms. Thrust acts along the propeller axis. Lift depends on relative airspeed, effective wing area and angle of attack; drag and stall are explicit. No speed means no free hover. Offset forces create torque. Controls command bounded control-surface authority, not direct teleport/rotation. Cargo changes center of mass. Explain insufficient wing area, unbalanced thrust and stall using inspection, not hidden failure rules.

Aircraft are not included in the first car release. Unknown gravity, vertical world boundaries, water contact, high-speed collision, camera motion sickness and chunk readiness must be tested before enabling them. No promise of aeronautical realism.

## 7. Simulation and rendering budgets

- Reuse the fixed 20 Hz gameplay boundary for mechanical networks and work devices; body contacts use a bounded fixed substep (proposed 60 Hz, maximum four steps per frame). Interpolate rendering; do not integrate a vehicle with raw variable frame dt.
- Clamp backlog after suspension/backgrounding and resume safely; never simulate a minute of machinery in one frame.
- Spatial hash/broad phase first; swept AABB/OBB proxies for a small bounded collection of hull pieces. No per-block triangle collision against the whole world.
- Moving assemblies batch opaque/glass geometry separately and rebuild only on assembly edits. Use shared part materials/instancing where compatible; never one permanent draw call per decorative bolt.
- Sleep at rest. No background/offscreen processing until persistence/resource correctness is demonstrated. Audio uses the existing mixer with bounded machine loops/voices and distance attenuation.
- Worker jobs may build meshes/connectivity proposals, but main-thread revisions/epochs validate publication. Workers do not write world state.
- Profile physical mid-range mobile hardware, memory plateau, long traversals, 30/60/120 Hz rendering and a 20-minute farm session. Initial part limits are caps, not evidence of target FPS.

## 8. Save, mod and failure contract

Proposed provider payload: schema version, dimension ID, source package/version, stable part names, assembly IDs, block local coordinates/metadata, pose/quaternion, velocities, inventories, bonds, network topology version and pending capture/release transaction IDs. Check all counts, lengths, numeric bounds, duplicate cells, IDs, inventory stacks and cross-references before applying. No native save-version bump solely for an optional provider payload.

Missing pack/version: preserve unknown provider bytes, show required package, refuse destructive load/discard by default. Export remains available. Unloading an active/saved machine provider is guarded like custom dimensions; offer park/export/return instructions, not silent deletion. Replacing a pack requires version migration or explicit safe refusal. Keep imported package execution review and permission grants unchanged.

## 9. Delivery gates—in dependency order

| Gate | Playable evidence required before moving on |
|---|---|
| E0: parts/transactions | place/rotate/bond/inspect; capture + rollback + blocked parking; reload round-trip; no duplicate blocks/items under injected failures |
| E1: mechanical test bench | crank → shaft → gearbox → clutch → bearing; ratio/cycle/stall checks; real direction/angle and explanatory inspection |
| E2: useful farm | mature-only harvest + seed-consuming replant + finite buffer; full inventory, pause, unload and reload conserve crops/items |
| E3: cart | assemble own frame, add engine/seat/wheels, drive/collide/brake/park; safe boarding/exit; touch parity; loaded-boundary guard |
| E4: aircraft | force/inertia/stall and landing validated at multiple rates; safe loading boundaries; no clip-through under bounded speed |

### Required regression matrix

Capture source changes during preview; destination blocked during park; save during capture; simulated storage failure; duplicated/invalid IDs; missing provider; old provider payload; dimension change while seated; reload with cargo; two output devices targeting one inventory; output full; seed depleted; crop changed mid-cycle; contradictory gears; zero torque; 30/60/120 Hz frame schedules; blur/pause/touch cancel; high-speed thin-wall collision; world reset with worker jobs in flight; repeated assembly destruction with stable geometry/texture counts.

**Definition of ready:** a new player can build the documented machine from parts, understand a failure and fix it, save/reload it without loss, and operate it on desktop/touch within measured limits. A spawn button, a rendered concept image or a passing API-existence check does not meet this gate.
