# Cubic Planet — paused foundation draft

Work on this requested mod was paused to expand the engine's modding architecture
first. The files here are **incomplete and not an installable/playable mod**:
there is no activation entrypoint yet. Do not ZIP/import this draft.
The planning manifest is named `mod.draft.json`, not `mod.json`, so this folder
is no longer presented as an installable package.

The initial density/math/movement experiments have not been integrated or validated
against gameplay. They are not a complete Cubism recreation. In particular, the
initial 32–80-block planet config belongs to that early experiment, not a limit
of the new independent simulation API. Revisit this implementation after choosing
instance-aware planet storage, rendering and physics providers.

The engine expansion is documented separately in `docs/SIMULATIONS.md`. Its
working example is `examples/simulation-lab`, not this draft.
