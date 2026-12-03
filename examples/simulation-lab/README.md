# Simulation Lab — independent-world API example

This small mod demonstrates the new `simulation` capability. It is **not Cubic
Planet**, and does not claim to be a complete alternative voxel engine.

## Build and install

From the repository root (with `jszip` available in Node):

```sh
node tools/package-simulation-lab.cjs
```

In this updated VoxelCraft build, choose **Mods → Import mod ZIPs**, select
`releases/voxelcraft-simulation-lab-1.0.0.zip`, review its source/permissions and
explicitly trust and enable it. Older builds reject the new capability rather
than silently running a reduced version.

Start/continue an ordinary world. The lab panel offers:

- **Split view:** two real, independently ticking rooms rendered side by side.
- **Control A / B:** that room owns foreground input and rendering. A/D or the
  touch stick pushes the cube sideways; Space pushes upward. Click the game to
  capture the mouse/keyboard if necessary.
- **Reverse gravity B:** changes B's physics service without changing A or native
  VoxelCraft gravity.
- **Pause / resume B:** A continues running while B stops.
- **Return to VoxelCraft:** releases foreground presentation and resumes normal
  gameplay with the native player position/inventory/world intact.

A has downward gravity; B initially has sideways gravity. Both rooms continue to
simulate when viewing just one, and both use their own scene, camera and state.
The split-screen driver is a third lightweight simulation that composes the two
scenes. Each room also owns a sparse voxel store with a sample block at Y=1024;
that store is a storage API demonstration, not the rendered room geometry.

Global pause still applies: if the game is paused, use its normal Resume button.
A simulation's own pause is independent of that global pause. The panel reports
tick counts when a control is used.

## Persistence and cleanup

Save/export the world with this mod enabled to preserve both rooms' motion,
gravity, voxel data, tick clocks and foreground selection. Keep the exact mod
version for loading. New worlds create new rooms. Loading uses restored rooms
instead of creating duplicates. Returning to VoxelCraft does not destroy them.

To unload/remove the mod, export a backup, return to VoxelCraft, and explicitly
approve discarding its persistent state when the mod manager requests it. All
owned geometry/materials and simulations are disposed on destruction/unload.
The source does not patch any native method or move the native player.

See `docs/SIMULATIONS.md` in the repository for API contracts, resource budgets,
provider composition, worker jobs, focus semantics and remaining engine limits.
