# C++ Worker Lab — how to use

This is a small optional computation demo, not a new world or a gameplay content pack.

1. Open **Mods**, import `voxelcraft-cpp-worker-lab.zip`, then **Review & enable** its included trusted JS/WASM code.
2. Start or continue a world. The C++ WORKER LAB panel appears near the upper left.
3. Click/tap **Analyze block snapshot**. It copies your current chunk and sends the copy to precompiled C++ WebAssembly in a worker. It counts all 32,768 block entries, including air, then displays the number of distinct block IDs and elapsed time including messaging.
4. Your blocks and original chunk buffer are unchanged. Click again for a fresh snapshot.
5. Disable C++ Worker Lab in Mods to remove its panel and unload its worker/resources. No compiler installation is needed to use the included binary.

If workers/WebAssembly are blocked or unavailable, the panel shows an error rather than running expensive analysis on the rendering thread. After a trap, timeout, cancellation or page-cache suspension, disable/re-enable the demo to reset its faulted instance. Do not keep retrying a broken/unreviewed binary.

Using this stateless lab does not make your saved world require its temporary computation worker after reload. The ordinary UI wrapper follows the existing mod save/version rules: enable required saved mods before continuing a modded world. Always export backups before changing mods.

This is not a physical-device FPS benchmark, a speedup guarantee, a Python/Lua interpreter or a hostile-code sandbox. The normal game and your other mods do not need this demo.
