// Crystal Relay: a complete scene-script example, not an engine modification.
// This exact source is embedded in crystal-relay.vcproject.json by build-project.cjs.
// Only the simulation's nodes are changed. Stop releases this UI and all listeners.
const editor = VoxelRuntime.systems["engine:editor"];
const viewport = editor.el("ed-viewport");
const resource = api.resource("relay-rules");
const rules = JSON.parse(
  decodeURIComponent(resource.data.split(",").slice(1).join(",")),
);
const objects = api.scene.objects;
const find = (role) => objects.filter((o) => o.properties.gameRole === role);
const playerObject = find("player")[0];
const player = api.nodes.get(playerObject.id);
const exitObject = find("exit")[0];
const exit = api.nodes.get(exitObject.id);
const walls = find("wall");
const gems = find("crystal").map((o) => ({
  object: o,
  node: api.nodes.get(o.id),
  collected: false,
}));
const guards = find("guard").map((o) => ({
  object: o,
  node: api.nodes.get(o.id),
}));
const start = playerObject.position.slice();
const pressed = new Set();
const activePointers = new Map();
const listeners = [];
let ui,
  time = 0,
  remaining = rules.seconds,
  health = rules.hearts;
let mode = "ready",
  score = 0,
  invulnerable = 0,
  stopped = false;
const oldCamera = {
  target: editor.view.target.clone(),
  yaw: editor.view.yaw,
  pitch: editor.view.pitch,
  distance: editor.view.distance,
  grid: editor.view.grid.visible,
};

function on(target, event, fn, options) {
  target.addEventListener(event, fn, options);
  listeners.push(() => target.removeEventListener(event, fn, options));
}
function held(direction) {
  return (
    pressed.has(direction) || [...activePointers.values()].includes(direction)
  );
}
function renderStats() {
  const collected = gems.filter((g) => g.collected).length;
  ui.querySelector("[data-relay=crystals]").textContent =
    collected + " / " + gems.length;
  ui.querySelector("[data-relay=timer]").textContent =
    Math.ceil(remaining) + "s";
  ui.querySelector("[data-relay=health]").textContent =
    "♥".repeat(health) + "♡".repeat(rules.hearts - health);
  ui.querySelector("[data-relay=hint]").textContent =
    collected === gems.length
      ? "Gate open! Reach the green exit."
      : "Collect every crystal. Avoid the orange sentinels.";
  ui.dataset.mode = mode;
  ui.dataset.collected = collected;
  ui.dataset.health = health;
  ui.dataset.playerX = player.position.x.toFixed(4);
  ui.dataset.playerZ = player.position.z.toFixed(4);
  ui.dataset.remaining = remaining.toFixed(4);
  ui.querySelector("[data-relay=pause]").textContent =
    editor.state === "paused" ? "Resume" : "Pause";
  exit.material.color.set(collected === gems.length ? "#63f5a1" : "#b891ff");
}
function showCard(title, text, action) {
  const card = ui.querySelector("[data-relay=card]");
  card.hidden = false;
  card.querySelector("h1").textContent = title;
  card.querySelector("p").textContent = text;
  const button = card.querySelector("button");
  button.textContent = action;
}
function restart() {
  time = 0;
  remaining = rules.seconds;
  health = rules.hearts;
  score = 0;
  invulnerable = 0;
  player.position.set(...start);
  player.visible = true;
  for (const g of gems) {
    g.collected = false;
    g.node.visible = true;
  }
  for (const guard of guards)
    guard.node.position.fromArray(guard.object.position);
  pressed.clear();
  activePointers.clear();
  mode = "running";
  ui.querySelector("[data-relay=card]").hidden = true;
  if (editor.state === "paused") {
    editor.state = "play";
    editor.renderTools();
  }
  renderStats();
  api.log("Crystal Relay: new run. Collect six crystals and reach the gate.");
}
function finish(won) {
  mode = won ? "won" : "lost";
  pressed.clear();
  activePointers.clear();
  score =
    gems.filter((g) => g.collected).length * 100 +
    (won ? Math.ceil(remaining) * 10 + health * 50 : 0);
  showCard(
    won
      ? "Relay complete!"
      : health === 0
        ? "Caught by the sentinels!"
        : "Time is up!",
    (won
      ? "All six crystals delivered. "
      : "Try the outer paths or time your run past a sentinel. ") +
      "Score: " +
      score +
      ". " +
      (won
        ? Math.ceil(remaining) + " seconds to spare."
        : "Your next run starts fresh."),
    "Play again",
  );
  renderStats();
  api.log("Crystal Relay: " + mode + ", score " + score);
}
function blocked(x, z) {
  const radius = rules.radius;
  return walls.some((wall) => {
    const dx = Math.max(Math.abs(x - wall.position[0]) - wall.scale[0] / 2, 0);
    const dz = Math.max(Math.abs(z - wall.position[2]) - wall.scale[2] / 2, 0);
    return dx * dx + dz * dz < radius * radius;
  });
}
function move(dx, dz) {
  // Game-specific circle/wall collision, substepped to avoid passing through walls.
  // Native voxel Physics is deliberately not rebound to arbitrary scene meshes.
  const steps = Math.max(
    1,
    Math.ceil(Math.hypot(dx, dz) / (rules.radius * 0.5)),
  );
  for (let i = 0; i < steps; i++) {
    if (!blocked(player.position.x + dx / steps, player.position.z))
      player.position.x += dx / steps;
    if (!blocked(player.position.x, player.position.z + dz / steps))
      player.position.z += dz / steps;
  }
}
function minimap() {
  const canvas = ui.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  const width = 17,
    height = 13,
    unit = canvas.width / width;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#102b38";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const cell = (x, z) => [
    (x / rules.cell + 8) * unit,
    (z / rules.cell + 6) * unit,
  ];
  ctx.fillStyle = "#507783";
  for (const w of walls) {
    const [x, z] = cell(w.position[0], w.position[2]);
    ctx.fillRect(x - unit / 2, z - unit / 2, unit, unit);
  }
  const dot = (node, color, radius) => {
    const [x, z] = cell(node.position.x, node.position.z);
    ctx.beginPath();
    ctx.arc(x, z, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  for (const g of gems) if (!g.collected) dot(g.node, "#76f1ed", 2.5);
  for (const guard of guards) dot(guard.node, "#ff9670", 2.5);
  dot(exit, gems.every((g) => g.collected) ? "#63f5a1" : "#b891ff", 3);
  dot(player, "#fff6bd", 3);
}
function camera(dt) {
  const small = viewport.clientWidth < 700;
  const target = new THREE.Vector3(
    small ? player.position.x : 0,
    0,
    small ? player.position.z : 0,
  );
  editor.view.target.lerp(target, Math.min(1, dt * 9));
  editor.view.yaw = 0;
  editor.view.pitch = 1.35;
  editor.view.distance = small
    ? 12
    : Math.max(
        25,
        24 / (2 * Math.tan((55 * Math.PI) / 360) * editor.view.camera.aspect) +
          2,
      );
}
exports.start = () => {
  ui = document.createElement("section");
  ui.id = "crystal-relay-game";
  ui.setAttribute("aria-label", "Crystal Relay game");
  ui.innerHTML = `<style>
    #crystal-relay-game{position:absolute;inset:0;z-index:2;touch-action:none;overflow:hidden;color:#eef9fc;font:14px/1.4 system-ui,sans-serif;user-select:none}
    #crystal-relay-game *{box-sizing:border-box}
    #crystal-relay-game [hidden]{display:none!important}
    #crystal-relay-game .relay-top{position:absolute;top:10px;left:10px;right:10px;display:flex;gap:8px;align-items:flex-start;justify-content:space-between;pointer-events:none}
    #crystal-relay-game .relay-stats{background:#0a202dee;border:1px solid #487682;border-radius:12px;padding:10px 14px;box-shadow:0 4px 16px #0004}
    #crystal-relay-game .relay-title{color:#8be8d9;font-size:10px;font-weight:800;letter-spacing:2px;margin-bottom:5px}
    #crystal-relay-game .relay-values{display:flex;align-items:center;gap:15px;font-size:17px;font-weight:750}
    #crystal-relay-game [data-relay=health]{color:#ffa17f;letter-spacing:2px}
    #crystal-relay-game [data-relay=hint]{font-size:11px;color:#bed1d9;margin-top:5px;max-width:280px}
    #crystal-relay-game canvas{width:102px;height:78px;image-rendering:pixelated;border-radius:8px;border:1px solid #487682;background:#102b38}
    #crystal-relay-game .relay-card-wrap{position:absolute;inset:0;display:grid;place-items:center;padding:16px;pointer-events:none}
    #crystal-relay-game .relay-card{pointer-events:auto;max-width:410px;padding:24px;border:1px solid #538c92;border-radius:16px;background:#102c39f5;box-shadow:0 16px 80px #0009;text-align:center;max-height:100%;overflow:auto}
    #crystal-relay-game h1{font-size:clamp(23px,4vw,36px);line-height:1.1;letter-spacing:-1px;margin:8px 0 16px}
    #crystal-relay-game p{color:#c6dce4;margin:0 0 14px;font-size:14px}
    #crystal-relay-game .relay-card small{display:block;color:#91afb9;margin:10px 0;font-size:12px}
    #crystal-relay-game button{pointer-events:auto;min-width:48px;min-height:48px;border:1px solid #7197a0;border-radius:10px;color:#effaff;background:#183b4be8;font:700 15px system-ui,sans-serif;touch-action:none;padding:10px 16px;cursor:pointer}
    #crystal-relay-game button:focus-visible{outline:3px solid #fff1a6;outline-offset:2px}
    #crystal-relay-game .relay-primary{background:#83e5cb;color:#113b36;border-color:#83e5cb;width:100%}
    #crystal-relay-game .relay-pad{position:absolute;bottom:12px;left:12px;display:grid;grid-template-columns:repeat(3,48px);grid-template-rows:repeat(2,48px);gap:4px}
    #crystal-relay-game .relay-pad button{padding:0;font-size:21px;box-shadow:0 3px 14px #0004}
    #crystal-relay-game [data-direction=up]{grid-column:2}
    #crystal-relay-game [data-direction=left]{grid-column:1;grid-row:2}
    #crystal-relay-game [data-direction=down]{grid-column:2;grid-row:2}
    #crystal-relay-game [data-direction=right]{grid-column:3;grid-row:2}
    #crystal-relay-game .relay-actions{position:absolute;bottom:12px;right:12px;display:flex;gap:6px}
    #ed-viewport.crystal-relay-active>.ed-view-label,#ed-viewport.crystal-relay-active>.ed-view-controls{display:none!important}
    @media(max-width:600px){#crystal-relay-game .relay-stats{padding:8px 10px}#crystal-relay-game .relay-values{font-size:14px;gap:10px}#crystal-relay-game canvas{width:85px;height:65px}#crystal-relay-game [data-relay=hint]{max-width:200px;font-size:10px}#crystal-relay-game .relay-actions{flex-direction:column}#crystal-relay-game .relay-card{padding:18px}#crystal-relay-game .relay-title{font-size:9px}}
    @media(max-height:350px){#crystal-relay-game .relay-card{padding:12px;max-width:450px}#crystal-relay-game .relay-card h1{margin:2px 0 8px;font-size:23px}#crystal-relay-game .relay-card small{display:none}#crystal-relay-game .relay-card p{font-size:12px;margin:0 0 8px}}
  </style>
  <div class="relay-top"><div class="relay-stats"><div class="relay-title">CRYSTAL RELAY</div><div class="relay-values"><span>◆ <span data-relay="crystals">0 / 6</span></span><span data-relay="timer"></span><span data-relay="health" aria-label="Health"></span></div><div data-relay="hint"></div></div><canvas width="119" height="91" aria-label="Arena minimap"></canvas></div>
  <div class="relay-card-wrap"><div class="relay-card" data-relay="card"><div class="relay-title">A VOXELCRAFT EDITOR GAME</div><h1>Crystal Relay</h1><p>Collect all six cyan crystals, dodge the orange sentinels, and reach the exit before time runs out. Three hearts. One relay.</p><small>WASD / arrow keys or hold the on-screen arrows.<br>R to retry · Enter to start · The minimap shows the whole arena.<br>On a phone, the camera follows your courier.</small><button class="relay-primary" data-relay="start">Start relay</button></div></div>
  <div class="relay-pad" aria-label="Movement controls"><button data-direction="up" aria-label="Move up">↑</button><button data-direction="left" aria-label="Move left">←</button><button data-direction="down" aria-label="Move down">↓</button><button data-direction="right" aria-label="Move right">→</button></div>
  <div class="relay-actions"><button data-relay="pause">Pause</button><button data-relay="restart">Retry</button></div>`;
  viewport.append(ui);
  viewport.classList.add("crystal-relay-active");
  editor.view.grid.visible = false;
  editor.view.target.set(0, 0, 0);
  const keyDirection = {
    KeyW: "up",
    ArrowUp: "up",
    KeyS: "down",
    ArrowDown: "down",
    KeyA: "left",
    ArrowLeft: "left",
    KeyD: "right",
    ArrowRight: "right",
  };
  on(
    window,
    "keydown",
    (event) => {
      if (
        /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        !["play", "paused"].includes(editor.state)
      )
        return;
      const direction = keyDirection[event.code];
      if (direction) {
        event.preventDefault();
        event.stopImmediatePropagation();
        pressed.add(direction);
      } else if (event.code === "Enter" && mode !== "running") {
        event.preventDefault();
        restart();
      } else if (event.code === "KeyR" && !event.repeat) {
        event.preventDefault();
        restart();
      }
    },
    true,
  );
  on(
    window,
    "keyup",
    (event) => {
      const direction = keyDirection[event.code];
      if (direction) {
        pressed.delete(direction);
        if (["play", "paused"].includes(editor.state)) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      }
    },
    true,
  );
  on(window, "blur", () => {
    pressed.clear();
    activePointers.clear();
  });
  on(document, "visibilitychange", () => {
    if (document.hidden) {
      pressed.clear();
      activePointers.clear();
    }
  });
  for (const button of ui.querySelectorAll("[data-direction]")) {
    on(button, "pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      activePointers.set(event.pointerId, button.dataset.direction);
    });
    const release = (event) => activePointers.delete(event.pointerId);
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
      on(button, event, release);
  }
  on(ui.querySelector("[data-relay=start]"), "click", restart);
  on(ui.querySelector("[data-relay=restart]"), "click", restart);
  on(ui.querySelector("[data-relay=pause]"), "click", () => {
    editor.state = editor.state === "paused" ? "play" : "paused";
    pressed.clear();
    activePointers.clear();
    editor.renderTools();
    renderStats();
  });
  // All meshes are editor-owned preview nodes; disposal remains the engine's job.
  for (const g of gems) {
    g.node.geometry.dispose();
    g.node.geometry = new THREE.OctahedronGeometry(0.5);
  }
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.8, 0.08, 8, 32),
    new THREE.MeshLambertMaterial({ color: "#b891ff" }),
  );
  exit.add(ring);
  renderStats();
  minimap();
  camera(1);
  api.log("Crystal Relay ready. Press Start relay or Enter.");
};
exports.update = (dt) => {
  if (stopped) return;
  dt = Math.max(0, Math.min(0.1, dt));
  if (mode === "running") {
    time += dt;
    remaining = Math.max(0, remaining - dt);
    invulnerable = Math.max(0, invulnerable - dt);
    let dx = Number(held("right")) - Number(held("left")),
      dz = Number(held("down")) - Number(held("up"));
    const length = Math.hypot(dx, dz) || 1;
    move((dx / length) * rules.speed * dt, (dz / length) * rules.speed * dt);
    for (const guard of guards) {
      const p = guard.object.properties;
      guard.node.position.x =
        guard.object.position[0] +
        Math.sin(time * p.patrolSpeed + p.phase) * p.range;
      guard.node.rotation.y += dt * 2;
      if (
        invulnerable === 0 &&
        Math.hypot(
          player.position.x - guard.node.position.x,
          player.position.z - guard.node.position.z,
        ) < 0.7
      ) {
        health--;
        invulnerable = rules.invulnerableSeconds;
        player.position.set(...start);
        api.log("Sentinel hit. " + health + " hearts left.");
      }
    }
    for (const g of gems)
      if (
        !g.collected &&
        Math.hypot(
          player.position.x - g.node.position.x,
          player.position.z - g.node.position.z,
        ) < 0.6
      ) {
        g.collected = true;
        g.node.visible = false;
        api.log(
          "Crystal collected (" +
            gems.filter((x) => x.collected).length +
            "/" +
            gems.length +
            ").",
        );
      }
    if (health === 0 || remaining === 0) finish(false);
    else if (
      gems.every((g) => g.collected) &&
      Math.hypot(
        player.position.x - exit.position.x,
        player.position.z - exit.position.z,
      ) < 0.8
    )
      finish(true);
  }
  player.visible =
    mode !== "running" ||
    invulnerable <= 0 ||
    Math.floor(invulnerable * 12) % 2 === 0;
  for (const g of gems) {
    g.node.rotation.y += dt;
    g.node.position.y =
      g.object.position[1] + Math.sin(time * 3 + g.object.position[0]) * 0.12;
  }
  exit.rotation.y += dt * 0.4;
  renderStats();
  minimap();
  camera(dt);
};
exports.stop = () => {
  stopped = true;
  pressed.clear();
  activePointers.clear();
  listeners
    .splice(0)
    .reverse()
    .forEach((off) => off());
  ui?.remove();
  viewport.classList.remove("crystal-relay-active");
  editor.view.target.copy(oldCamera.target);
  editor.view.yaw = oldCamera.yaw;
  editor.view.pitch = oldCamera.pitch;
  editor.view.distance = oldCamera.distance;
  editor.view.grid.visible = oldCamera.grid;
  api.log("Crystal Relay stopped. Source scene unchanged.");
};
