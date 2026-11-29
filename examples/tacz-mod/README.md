# TACZ three-gun Voxelcraft port

This is an independent trusted ZIP mod. From the repository root, run
`node tools/build-tacz-mod.cjs` to produce `tacz-voxelcraft-1.0.1.zip`. The builder
requires `zip`, `unzip`, and the supplied `TACZ_v17_public.mcaddon` at the
repository root. It bundles only the three guns' assets into one generated CommonJS module in a
temporary directory; the third-party files are not duplicated in the source tree. See
[HOW-TO-PLAY.md](HOW-TO-PLAY.md) for installation, controls, attribution and
implementation limits.

`model.js` translates Bedrock bone pivots, cube geometry, per-face UVs and
numeric animation tracks into Three.js. Default configurations exclude optional
attachments and loose ammunition. Only a subset of Bedrock animation semantics
is supported; no Molang evaluation or Bedrock controller is executed. The
animations are adaptations, not a complete Bedrock animation runtime.

Run `node --test tests/tacz-model.test.cjs` with Three.js r128 installed for
model/keyframe checks. `tests/tacz.test.cjs` exercises ZIP import, shooting,
animations and unload in software Chromium when Playwright, JSZip, Three.js r128,
@sparticuz/chromium and its OS dependencies are available.
