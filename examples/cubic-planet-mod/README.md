# Cubic Planet — native VoxelCraft example

Standalone trusted ZIP extension, source under `examples/cubic-planet-mod/`. **Version 0.1.0 is a playable six-face foundation, not full Cubism 0.2.0 parity.** Read [HOW-TO-PLAY.md](HOW-TO-PLAY.md) for installation/controls/safety and [COMPATIBILITY.md](COMPATIBILITY.md) for the exact scope and remaining mechanics.

No engine changes, Java dependencies, downloaded textures or build runtime. The source directory's contents form the ZIP root (`mod.json`, `main.js`, `lib/`, CSS and guides). From the repository with existing development dependencies installed:

```sh
node tools/package-cubic-planet.cjs
# outputs releases/voxelcraft-cubic-planet-0.1.0.zip
node --test tests/cubic-planet.test.cjs
```

Some Linux software-Chromium environments require the same library path as the repository's other browser tests. Packaging is optional development tooling; users simply import the ZIP.

Tests exercise real trusted ZIP import/enable, six-face grounding, all twelve edge crossings/eight corner contacts, shared edits/chests, below-zero interaction, jumping/local fluid direction, supplemental gravity effects, worker/fallback parity and rendering, cancellable persistent mesh pre-generation, saves, real RAF bottom-face loading, return/unload and ordinary-world method restoration. They do not establish full native mechanics, physical mobile performance, arbitrary-mod coexistence or multiplayer parity.

MIT licensed. This is an independent concept adaptation, not endorsed by or shipped with the original Cubism project.

## Validation for this increment

- Planet-specific Node + real trusted-ZIP/software-Chromium suite: **15/15 checks passed** (including phone-sized configuration pause/resume).
- Full sequential repository regression run: **252/252 passed**, 413.58 seconds. This ran the preceding 14-check planet suite; the final 15-check suite was rerun separately after the UI/capacity fixes.
- All seven existing `tools/sync-*.cjs --check` helpers pass; embedded game/runtime templates are unchanged.
- Additional real, unmodified RAF-loop ZIP smoke: reaches planet-ready, grounds at Y 32.0001, streams 27 sections and reports no runtime diagnostics. The tests' deterministic fast stepping is not the only gameplay check.

No physical-device FPS, memory-soak, arbitrary shader-pack or multiplayer testing is claimed.
