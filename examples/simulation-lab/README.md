# Simulation Lab — independent-world API example

This small mod demonstrates the new `simulation` capability. It is **not Cubic
Planet**, and does not claim to be a complete alternative voxel engine.

## Download and install (no developer tools needed)

1. Open the **updated VoxelCraft game from this branch**. An older published
   game is not updated by importing a mod. If there is no **Download Simulation
   Lab ZIP** button in Mods, you are using an older build.
2. Choose **Mods → Download Simulation Lab ZIP**. Then choose **Import mod ZIPs**
   and select `voxelcraft-simulation-lab-1.0.1.zip`.
3. Choose **Review & enable**, review the source, check the trust confirmation,
   and choose **Trust & enable**. Start/resume a world; importing alone does not
   enable the mod.

Do **not** import the GitHub repository/source ZIP or `mods/cubic-planet`.
Cubic Planet is an unfinished draft, not this working architecture example.

## Build from source (optional)

From the repository root (with `jszip` available in Node):

```sh
node tools/package-simulation-lab.cjs
```

In this updated VoxelCraft build, choose **Mods → Import mod ZIPs**, select
`releases/voxelcraft-simulation-lab-1.0.1.zip`, review its source/permissions and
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

Desktop controls are also available while the mouse is captured: **J** split
view, **K** control A, **L** control B, **U** reverse B gravity, **I** pause/resume
B, **O** return to native VoxelCraft. Touch users can use the panel buttons.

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


## If import fails

- **Unknown mod capability (`simulation`)**: you opened an older game build.
  Open the updated `index.html` (or the matching offline game), then import the
  mod. The engine expansion itself is not an importable mod.
- **Include exactly one mod.json**: you likely selected the repository/source ZIP
  or a draft. Use the ZIP downloaded by the game's Simulation Lab button.
- **Missing main.js / incomplete ZIP**: the package is missing its entrypoint.
  The Cubic Planet draft intentionally has no entrypoint and cannot be played.
- **Already installed**: disable the old package, check **Replace an installed,
  disabled version**, and import the newly downloaded ZIP. Review/enable again.


## UI lifecycle fix in 1.0.1

The 1.0.0 example incorrectly displayed its panel immediately when enabled,
including over the title screen. Version 1.0.1 keeps it hidden until a world is
ready and gameplay is unpaused, hides it during native menus/loading, and hides
it again on world exit. The menu observer is disposed on unload. Already-installed
ZIPs are immutable: changing the game does not change an enabled 1.0.0 package.
Disable the old example before explicitly replacing it if you want this fix.
This fixes only the example's UI; it does not implement Cubic Planet/Cubism.
