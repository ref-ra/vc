// ZIP entrypoint. The child language extension starts only after a user click,
// once this wrapper mod is active; dependency ownership makes Disable cascade.
exports.activate = function (ctx) {
  const manager = ctx.systems.get("engine:extensions"),
    game = ctx.systems.get("engine:Game");
  const panel = document.createElement("div");
  panel.className = "lab";
  const title = document.createElement("strong");
  title.textContent = "C++ WORKER LAB";
  const button = document.createElement("button");
  button.textContent = "Analyze block snapshot";
  const output = document.createElement("p");
  output.textContent = "Start a world, then analyze. No blocks will change.";
  panel.append(title, button, output);
  const shadow = ctx.ui.mount(
    panel,
    ".lab{position:fixed;left:12px;top:70px;max-width:260px;background:#18241e;color:#e6f4da;padding:12px;border:1px solid #8aa965;font:12px sans-serif;z-index:35}button{display:block;padding:10px;margin-top:10px;background:#85b748;border:0;color:#12200b}p{line-height:1.5}",
  );
  let extension = null,
    closed = false;
  ctx.defer(() => {
    closed = true;
  });
  button.onclick = async () => {
    if (!game.running || !game.ready) {
      output.textContent = "Start a world first, then close the menus.";
      return;
    }
    button.disabled = true;
    try {
      if (!extension) {
        const manifest = ctx.package.json("extension.json");
        manifest.dependencies = { compute_demo: "^1.0.0" };
        extension = await manager.load(manifest, {
          trusted: true,
          grants: ["resources", "workers", "systems"],
          packageAPI: ctx.package,
        });
      }
      if (closed) return;
      const world = ctx.systems.get("engine:world"),
        player = ctx.systems.get("engine:player"),
        chunk = world.chunkAt(Math.floor(player.x), Math.floor(player.z));
      if (!chunk) throw Error("Wait for your current chunk to load");
      // create() copies the authoritative chunk, never transfers live world data.
      const resource = extension.buffers.create(chunk.blocks),
        start = performance.now();
      const result = await extension.submit(
        {
          export: "histogram",
          args: [{ buffer: 0 }, chunk.blocks.length, { buffer: 1 }],
          buffers: [{ resource }, { byteLength: 1024, output: true }],
        },
        { priority: "low" },
      ).promise;
      if (closed) return;
      const counts = new Uint32Array(result.buffers[1].buffer),
        kinds = counts.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);
      output.textContent =
        "C++ counted " +
        result.value +
        " blocks / " +
        kinds +
        " block IDs in " +
        (performance.now() - start).toFixed(1) +
        " ms including messaging. World unchanged.";
    } catch (e) {
      if (!closed)
        output.textContent =
          e.message +
          " (Disable/re-enable this demo to reset a faulted extension.)";
    } finally {
      button.disabled = false;
    }
  };
  // Hide the optional panel when not playing; no per-frame computation is run.
  ctx.hook("ready", () => {
    shadow.host.hidden = false;
  });
  ctx.hook("stop", () => {
    shadow.host.hidden = true;
  });
  shadow.host.hidden = !game.running;
};
