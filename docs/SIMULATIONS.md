# Independent simulations and custom game drivers

This document describes **engine changes**, not a ZIP that can be imported into
an older VoxelCraft game. Open this branch's updated game first. In its Mods
screen, use **Download Simulation Lab ZIP**, then import that downloaded file.
Do not import the repository/source ZIP. `mods/cubic-planet` remains an unfinished
draft and is not an installable mod.

VoxelCraft's trusted extension API now has a `simulation` capability. A mod can
own several **live, independently scheduled simulations** rather than swap the
engine's singleton world between saved dimension snapshots. Each instance can
supply its own world representation, physics, entities, rules, navigation,
environment and renderer through ordinary JavaScript services.

This is an **additive foundation**, not a claim that every vanilla subsystem is
now instance-based. Existing ZIP mods, native dimensions and ordinary worlds keep
their existing paths unless a mod explicitly takes foreground control.

## What is implemented

- Provider factories and instance-local service containers. There is no fixed
  list of allowed service names or required game rules.
- Independent update state, fixed-tick rates, pause/resume, clocks and fault state.
- Multiple simultaneously running instances, not just two snapshot dimensions.
- Separate lazy Three scenes and cameras. Explicit rendering to the screen,
  scissored viewports or render targets using the existing renderer.
- Optional foreground ownership: replace the native gameplay simulation and
  terrain presentation without patching Player, Physics, Game or Graphics.
- Focused desktop/touch input sampling. Nonfocused worlds still simulate.
- Optional sparse 3-D Uint32 voxel storage, including negative Y and Y above 128.
- Central-pool worker submission with per-instance scopes, invalidation epochs,
  cancellation and backpressure.
- World-save integration, exact provider version checking, independent clocks,
  focus restoration and staged instance restoration.
- Namespaces, dependency checks, permissions, lifecycle cleanup and stale-handle
  revocation. One failing simulation does not stop its peers.

## Minimal example

Request `simulation` in `mod.json` (`systems` too for the lifecycle hooks
in the example below). Also request `render`, `input`, `workers`, etc.
only if used. ZIP approval remains explicit. The complete runnable example is
[`examples/simulation-lab`](../examples/simulation-lab/README.md).

```js
exports.activate = ctx => {
  ctx.simulations.register('my_mod:World', env => {
    const state = env.provide('state', {position: [0, 0, 0], velocity: [0, 0, 0]});
    const physics = env.provide('physics', {gravity: [0, -12, 0]});
    const blocks = env.provide('blocks', env.voxels({maxChunks: 128}));
    blocks.set(0, 1024, 0, 1); // not constrained by native CHUNK_H
    return {
      update(dt) {
        for (let i = 0; i < 3; i++) {
          state.velocity[i] += physics.gravity[i] * dt;
          state.position[i] += state.velocity[i] * dt;
        }
      },
      command(data) { physics.gravity = data.gravity; },
      serialize() { return {state, gravity: physics.gravity, blocks: blocks.snapshot()}; },
      restore(data) {
        Object.assign(state, data.state);
        physics.gravity = data.gravity;
        blocks.restore(data.blocks);
      }
    };
  });
  // Registration survives world reloads; instances do not. Create world content
  // in ready/start hooks, checking list() to avoid duplicating restored instances.
  ctx.hook('ready', () => {
    if (ctx.simulations.list().length) return;
    ctx.simulations.create('my_mod:earth', 'my_mod:World');
    const side = ctx.simulations.create('my_mod:side', 'my_mod:World');
    side.command({gravity: [12, 0, 0]});
  });
};
```

The integrator above is illustrative, not a collision engine. A planet mod can
provide its own local gravity field, capsule controller, density sampler and
mesher under `physics`, `terrain`, `controller`, etc. These run independently of
vanilla's downward-gravity, height-column assumptions. Services can be ordinary
objects, modules, registered class instances or adapters to a declared dependency.
The host does not serialize raw service objects automatically.

## API and lifecycle

`ctx.simulations.register(providerId, factory, {version?})` returns an owned
unregister function. A factory runs synchronously for each instance and returns
an adapter with optional `update(dt)`, `tick(dt)`, `render(frame)`, `command(data)`,
`serialize()`, `restore(data)` and `dispose()` methods. Persistent instances
require both serialization methods. Async callbacks are rejected; do CPU work in
workers and apply results from resolved promises with appropriate revision checks.

`create(instanceId, providerId, config={}, options={})` returns a frozen handle.
Options: `persistent` (default true), `paused` (false), `tickRate` (20, range 1–240).
Config is copied bounded JSON. Provider and instance IDs use owner namespaces.
Providers from other mods require a declared active dependency. Both provider
and consumer must approve additional render/input/worker capabilities; borrowing
a provider cannot silently borrow its permissions.

Handles expose `info()`, `get(service)`, `command(json)`, `pause()`, `resume()`,
`focus()`, `release()`, `render(options)` and `destroy()`. Context `get(id)` returns
only that mod's instance; `list()` returns owned diagnostics. Hosts can discover
all instances/providers through `VoxelRuntime.discover()` and inspect instances.

An environment supplies:

- `provide(name, value, disposer?)` and `get(name)` for local services.
- `scene` / `camera`: lazy independent Three objects; require `render`.
- `defer(fn)`: synchronous reverse-order instance cleanup. Capture raw resource
  references in cleanup; environment operations are revoked during destruction.
- `voxels({maxChunks?})`: optional independent store, not a vanilla World.
- `input()`: copied keys/buttons, mouse delta and touch stick axes for the
  foreground instance. Requires `input`; inactive/menu-paused input is empty.
- `submit(type, options)` and `invalidate()`: scoped worker work (see below).

Register providers at activation. Instances are world-local: new/load resets
instances, restores saved instances, then runs the usual lifecycle hooks. Native
dimension transitions preserve these independent instances (they are not attached
to the current vanilla dimension). Game stop disposes them. Provider registration
survives starts/stops until mod unload. Unloading a persistent instance's owner or
provider requires explicit `discardState:true`; export a world backup first.

## Custom game / foreground presentation

With `render` and `input` permissions:

```js
const world = ctx.simulations.get('my_mod:earth');
world.focus(); // requires a running, ready VoxelCraft game
// Native player/terrain/mob/weather simulation is not stepped in this mode.
// This instance and other running simulations continue to update.
world.release(); // native gameplay resumes with its original state
```

The default foreground renderer draws `env.scene` with `env.camera`; an adapter's
`render({renderer, scene, camera, target, dt})` may replace that behavior. The
foreground camera aspect is updated for the browser size. Native rendering and
its before/after render hooks are bypassed while focused. Global pause/menu
behavior remains in place, and autosaving continues. Native gameplay hotkeys are suppressed (Escape still pauses/resumes).
Native HUD/menu DOM remains;
a custom-game mod can mount its own UI through `ctx.ui` and explicitly manage any
HUD it chooses to hide. A foreground driver currently needs a ready native world
as its launcher/save container, not a standalone title-screen boot mode.

Only one instance owns foreground input/presentation at a time, but this does
**not** stop other instances. A compositor can present multiple worlds at once by
calling their handles' `render({camera, target?, viewport?, clear?, dt?})`. The lab
example provides an actual split-screen compositor, not screenshots or inactive
world snapshots. Render requests use the shared renderer, save/restore its target
(including cube face/mipmap), viewport/scissor, autoClear, clear color/alpha and XR
flag even on errors. They do not undo arbitrary raw GL/renderer mutations: advanced
passes must restore any extra state they change. Reentrant same-instance callbacks
are refused; a compositor should render separate instances, not itself.

Instance pause stops its simulation, not its presentation. Global game pause
stops automatic simulation scheduling. Scheduling happens on the browser main
thread; “concurrent worlds” means independently interleaved simulation, **not** a
separate JavaScript thread per world. Workers supply CPU parallelism as available.

## Storage, workers and saves

The optional voxel store uses lazy 16×16×16 chunks, signed 24-bit integer
coordinates on every axis, and unsigned 32-bit values. Zero is empty by convention;
block meanings, shapes, metadata, lighting and meshes belong to the mod. Default
chunk budget is 256 per store; configurable 1–4096. `compact()` frees all-zero
chunks; `snapshot()` produces RLE JSON; `restore()` validates the entire snapshot
before replacing data. It does not route native block placement, liquids, redstone,
AI or meshing into this new store. Mods can instead supply a completely different
storage implementation through `provide`.

`env.submit()` uses the existing bounded WorkerManager, not an extra thread pool.
Register tasks through `ctx.workers.register`. Payloads/handlers use the existing
worker protocol. Instance destruction/invalidation cancels its own jobs without
cancelling peers. Results from an obsolete epoch or destroyed world reject; already
resolved results still require the mod's own edit/revision check before publication.
Submission and later priority changes are revoked with the instance. There are at
most 32 pending jobs per instance, in addition to the central pool's queue limits.

Saves include the provider ID/version, config/options, adapter JSON state, elapsed
time, fixed-tick accumulator, dropped-time accounting and focus. Providers explicitly
serialize their stores/entities/components. Provider validation occurs before game
state is reset. Adapter restoration stages all independent instances before
replacing an existing set; a failed staged instance is disposed. The existing
full-world load rollback remains responsible for native world rollback. Old saves
without a `simulations` field load as before.

Default host policy: 16 live instances, 128 provider registrations, 4 MiB JSON state
per instance, and the existing 16 MiB total runtime-save limit. Per-frame input dt
is capped at .25 seconds, with at most four catch-up ticks per instance; discarded
time is exposed rather than silently producing runaway work. `VoxelRuntime.simulations.limits`
is host policy, not a geometry restriction. These safeguards do not make arbitrary
same-realm JavaScript safe or preempt a blocking callback. Raw references can
outlive API handles, just as with the existing trusted mod API.

## Scope: what this does NOT promise

Native `RuntimeDimension` still uses one active vanilla world with 128-high chunks
and upright native physics. The new independent instances avoid those assumptions;
they do not magically reparameterize every native singleton. There is no automatic
transfer of vanilla mobs, vehicles, inventory interactions, fluids, world lightmaps,
networks or chunk meshes into a custom simulation. A mod supplies those providers,
or future engine work can extract reusable instance-aware adapters. Existing raw
system access and scoped patches remain available for integration, but are no longer
needed simply to run a custom simulation or draw a different game.

This release is a broader extension architecture foundation, not completed arbitrary
gravity gameplay, an enormous planet implementation, unlimited browser resources,
or automatic compatibility between unrelated total-conversion mods.

## Validation

`node --test tests/simulations.test.cjs` exercises signed-height storage, RLE
validation, capability rejection, two distinct gravity integrations, independent
ticks/pause, real separate WebGL scenes, foreground takeover without native player
mutation, central-pool jobs/invalidation, save/load, old-save compatibility, stale
handles, isolated failures, staged restore failure, unload and cleanup. Native
runtime/package regression tests remain applicable. Source parity:
`node tools/sync-simulations.cjs --check`.
