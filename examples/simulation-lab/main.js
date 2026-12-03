// Small API example, not a second voxel engine. No patches or native state swaps.
exports.activate = (ctx) => {
  const T = ctx.systems.get("engine:THREE"),
    game = ctx.systems.get("engine:Game");
  ctx.simulations.register("simulation_lab:GravityRoom", (env) => {
    const scene = env.scene,
      camera = env.provide("camera", env.camera),
      side = env.config.side;
    scene.background = new T.Color(side ? 0x14102c : 0x071d29);
    camera.position.set(0, 0, 15);
    // Services are deliberately ordinary replaceable objects, not a hardcoded
    // list of rules imposed by vanilla. Gravity is entirely this world's policy.
    const physics = env.provide("physics", {
      gravity: side ? [3, 0, 0] : [0, -3, 0],
    });
    const state = env.provide("state", {
      position: [0, 0, 0],
      velocity: [1, 2, 0],
      ticks: 0,
    });
    const blocks = env.provide("blocks", env.voxels({ maxChunks: 8 }));
    blocks.set(-1, 1024, 0, side ? 2 : 1);
    const geo = new T.BoxGeometry(0.8, 0.8, 0.8),
      mat = new T.MeshBasicMaterial({ color: side ? 0xb8a5ff : 0x6ef5d1 }),
      cube = new T.Mesh(geo, mat);
    scene.add(cube);
    const outlineGeo = new T.EdgesGeometry(new T.BoxGeometry(10, 8, 2)),
      outlineMat = new T.LineBasicMaterial({
        color: side ? 0x5e4f85 : 0x28586a,
      });
    scene.add(new T.LineSegments(outlineGeo, outlineMat));
    env.defer(() => {
      geo.dispose();
      mat.dispose();
      outlineGeo.dispose();
      outlineMat.dispose();
    });
    return {
      update(dt) {
        const input = env.input();
        if (input.active) {
          const dir =
            (input.keys.KeyD ? 1 : 0) - (input.keys.KeyA ? 1 : 0) + input.moveX;
          state.velocity[0] += dir * dt * 6;
          if (input.keys.Space) state.velocity[1] += dt * 9;
        }
        for (let i = 0; i < 3; i++) {
          state.velocity[i] += physics.gravity[i] * dt;
          state.position[i] += state.velocity[i] * dt;
          const limit = i === 0 ? 4.5 : i === 1 ? 3.5 : 0.5;
          if (Math.abs(state.position[i]) > limit) {
            state.position[i] = Math.sign(state.position[i]) * limit;
            state.velocity[i] *= -0.85;
          }
        }
        cube.position.fromArray(state.position);
        cube.rotation.x += dt * 0.5;
        cube.rotation.y += dt;
      },
      tick() {
        state.ticks++;
      },
      command(data) {
        if (data === "reverse")
          physics.gravity = physics.gravity.map((n) => -n);
      },
      serialize() {
        return { state, gravity: physics.gravity, blocks: blocks.snapshot() };
      },
      restore(data) {
        Object.assign(state, data.state);
        physics.gravity = data.gravity;
        blocks.restore(data.blocks);
        cube.position.fromArray(state.position);
      },
    };
  });
  // A third, lightweight presentation driver combines two real scenes. Both
  // rooms keep simulating when neither owns the input or the foreground.
  ctx.simulations.register("simulation_lab:SplitScreen", (env) => ({
    render({ renderer, target }) {
      const size = renderer.getSize(new T.Vector2()),
        half = Math.floor(size.x / 2);
      for (const [i, id] of ["a", "b"].entries()) {
        const world = ctx.simulations.get("simulation_lab:" + id),
          camera = world.get("camera");
        camera.aspect = half / Math.max(1, size.y);
        camera.updateProjectionMatrix();
        world.render({
          camera,
          target,
          viewport: [i * half, 0, i ? size.x - half : half, size.y],
        });
      }
    },
    serialize() {
      return {};
    },
    restore() {},
  }));
  const panel = document.createElement("section");
  panel.setAttribute("aria-label", "Independent simulation lab");
  panel.innerHTML =
    '<strong>SIMULATION LAB</strong><p>Two worlds · two gravity rules</p><nav><button data-action="split">Split view · J</button><button data-action="a">Control A · K</button><button data-action="b">Control B · L</button><button data-action="reverse">Reverse gravity B · U</button><button data-action="pause">Pause / resume B · I</button><button data-action="return">Return to VoxelCraft · O</button></nav><output aria-live="polite"></output>';
  panel.hidden = true;
  const mount = ctx.ui.mount(
    panel,
    ":host{position:fixed;top:12px;left:12px;z-index:25;max-width:calc(100vw - 24px);font:13px system-ui;color:#d8f9f3}section{background:#09151ee8;padding:14px;border:1px solid #416475;border-radius:12px}p{margin:5px 0 10px}nav{display:flex;gap:6px;flex-wrap:wrap;max-width:560px}button{padding:9px;background:#193646;color:inherit;border:1px solid #476677;border-radius:5px;cursor:pointer}output{display:block;margin-top:8px}",
  );
  // Keep this gameplay panel inside the game container, not as a separate
  // body-level application UI. The runtime still owns and removes the mount.
  document.getElementById("app").appendChild(mount.host);
  const output = panel.querySelector("output");
  // Activation may happen on the title screen. Mounting is not permission to
  // show gameplay UI over the launcher, loading screen, pause or native menus.
  function syncVisibility() {
    const overlays = ["start", "loading", "pause", "mods", "screen", "death"];
    const blocked = overlays.some((id) => {
      const node = document.getElementById(id);
      return node && !node.classList.contains("hidden");
    });
    const visible = game.running && game.ready && !game.paused && !blocked;
    panel.hidden = !visible;
    mount.host.hidden = !visible;
  }
  function hide() {
    panel.hidden = true;
    mount.host.hidden = true;
  }
  hide();
  // Pause/menu changes also happen while focused, when native render hooks and
  // simulation updates may not run. Observe only the engine's overlay elements;
  // never leave an untracked timer polling on the title screen.
  const observer = new MutationObserver(syncVisibility);
  for (const id of ["start", "loading", "pause", "mods", "screen", "death"]) {
    const node = document.getElementById(id);
    if (node)
      observer.observe(node, { attributes: true, attributeFilter: ["class"] });
  }
  ctx.defer(() => observer.disconnect());
  ctx.hook("start", hide);
  ctx.hook("stop", hide);
  ctx.hook("update", syncVisibility);
  function prepare() {
    const ids = new Set(ctx.simulations.list().map((e) => e.id));
    for (const [i, name] of ["a", "b"].entries())
      if (!ids.has("simulation_lab:" + name))
        ctx.simulations.create(
          "simulation_lab:" + name,
          "simulation_lab:GravityRoom",
          { side: i },
        );
    if (!ids.has("simulation_lab:split"))
      ctx.simulations.create(
        "simulation_lab:split",
        "simulation_lab:SplitScreen",
      );
  }
  function action(action) {
    if (!action) return;
    try {
      syncVisibility();
      if (panel.hidden) return;
      prepare();
      const a = ctx.simulations.get("simulation_lab:a"),
        b = ctx.simulations.get("simulation_lab:b"),
        split = ctx.simulations.get("simulation_lab:split");
      if (action === "return") {
        a.release();
        b.release();
        split.release();
      } else if (action === "reverse") b.command("reverse");
      else if (action === "pause")
        b.info().status === "paused" ? b.resume() : b.pause();
      else ctx.simulations.get("simulation_lab:" + action).focus();
      output.textContent =
        "A: " +
        a.info().ticks +
        " ticks · B: " +
        b.info().ticks +
        " ticks. Resume the game if paused. A/D or stick, Space to push the focused cube.";
    } catch (error) {
      output.textContent = error.message;
    }
  }
  panel.addEventListener("click", (event) =>
    action(event.target.dataset.action),
  );
  // Pointer lock sends desktop clicks to the canvas, not DOM buttons. Provide
  // in-game shortcuts instead of requiring users to leave gameplay to operate UI.
  const shortcuts = {
    KeyJ: "split",
    KeyK: "a",
    KeyL: "b",
    KeyU: "reverse",
    KeyI: "pause",
    KeyO: "return",
  };
  ctx.events.onEngine("keypress", (code) => action(shortcuts[code]));
  ctx.hook("ready", () => {
    prepare();
    syncVisibility();
  });
  if (game.running && game.ready) prepare();
  syncVisibility();
};
