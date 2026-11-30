// Reproducibly package the actual editor import file; no third-party assets.
const fs = require("node:fs");
const path = require("node:path");
const Data = require("../../runtime/editor/model.js");
const here = __dirname;
const cell = 1.35;
const rules = {
  cell,
  speed: 4.5,
  radius: 0.28,
  seconds: 90,
  hearts: 3,
  invulnerableSeconds: 1.6,
};
const objects = [];
const position = (col, row, y = 0.5) => [(col - 8) * cell, y, (row - 6) * cell];
function add(id, name, type, point, scale, color, extra = {}) {
  const o = Data.object(type, name);
  Object.assign(o, { id, position: point, scale });
  Object.assign(o.properties, { color, ...extra });
  objects.push(o);
  return o;
}
add(
  "relay-floor",
  "Arena floor",
  "Part",
  [0, -0.35, 0],
  [17 * cell, 0.45, 13 * cell],
  "#193d4c",
);
add(
  "relay-plinth",
  "Floating arena foundation",
  "Part",
  [0, -0.72, 0],
  [17 * cell + 0.35, 0.35, 13 * cell + 0.35],
  "#102534",
);
const solid = new Set();
for (let row = 0; row < 13; row++)
  for (let col = 0; col < 17; col++)
    if (row === 0 || row === 12 || col === 0 || col === 16)
      solid.add(col + "," + row);
for (const row of [3, 9])
  for (const col of [4, 5, 6, 10, 11, 12]) solid.add(col + "," + row);
for (const col of [4, 12])
  for (const row of [5, 6, 7]) solid.add(col + "," + row);
for (const value of solid) {
  const [col, row] = value.split(",").map(Number);
  add(
    "relay-wall-" + col + "-" + row,
    "Wall " + col + ", " + row,
    "Part",
    position(col, row, 0.45),
    [cell, 0.9, cell],
    row === 0 || row === 12 || col === 0 || col === 16 ? "#426c7c" : "#315a6a",
    { gameRole: "wall", grid: [col, row] },
  );
}
// Non-solid inset floor tiles and arrows make the perimeter route readable.
for (let row = 1; row <= 11; row++)
  for (let col = 1; col <= 15; col++)
    if (
      !solid.has(col + "," + row) &&
      (row === 1 || row === 11 || col === 1 || col === 15)
    )
      add(
        "relay-path-" + col + "-" + row,
        "Safe outer path " + col + ", " + row,
        "Part",
        position(col, row, -0.105),
        [cell * 0.86, 0.035, cell * 0.86],
        "#275361",
        { solid: false },
      );
add(
  "relay-player",
  "Courier · keyboard or touch",
  "Sphere",
  position(1, 11, 0.38),
  [0.62, 0.72, 0.62],
  "#fff0a6",
  { gameRole: "player", spawn: [1, 11] },
);
const crystalCells = [
  [1, 1],
  [5, 1],
  [11, 1],
  [15, 5],
  [15, 11],
  [7, 11],
];
crystalCells.forEach(([col, row], i) => {
  add(
    "relay-crystal-" + (i + 1),
    "Crystal " + (i + 1),
    "Sphere",
    position(col, row, 0.6),
    [0.7, 0.9, 0.7],
    "#72efef",
    { gameRole: "crystal", grid: [col, row] },
  );
  add(
    "relay-crystal-pad-" + (i + 1),
    "Crystal pedestal " + (i + 1),
    "Part",
    position(col, row, -0.02),
    [0.95, 0.12, 0.95],
    "#467785",
    { solid: false },
  );
});
add(
  "relay-exit",
  "Exit · opens after six crystals",
  "Sphere",
  position(15, 1, 0.65),
  [1.05, 1.05, 1.05],
  "#b891ff",
  { gameRole: "exit", grid: [15, 1], solid: false },
);
for (const [i, row] of [4, 6, 8].entries())
  add(
    "relay-guard-" + (i + 1),
    "Sentinel " + (i + 1) + " · animated hazard",
    "Sphere",
    position(8, row, 0.45),
    [0.85, 0.85, 0.85],
    "#ff8f69",
    {
      gameRole: "guard",
      range: (row === 6 ? 2.5 : 4.5) * cell,
      patrolSpeed: 0.65 + i * 0.12,
      phase: i * 1.5,
    },
  );
const guide = fs.readFileSync(path.join(here, "README.md"), "utf8");
const asset = (id, name, kind, content, mime) => ({
  id,
  name,
  kind,
  folder: "Game",
  mime,
  data: "data:" + mime + "," + encodeURIComponent(content),
});
const scene = {
  id: "relay-arena",
  name: "Crystal Relay · arena",
  settings: { background: "#091d2b", gravity: 0 },
  objects,
};
const project = Data.validate({
  format: "voxelcraft-project",
  version: 1,
  id: "crystal-relay-example",
  name: "Crystal Relay",
  created: 1795996800000,
  updated: 1795996800000,
  config: { startScene: scene.id },
  settings: { snap: 0.25, angleSnap: 15 },
  scenes: [scene],
  assets: [
    asset(
      "relay-rules",
      "Game rules.json",
      "resource",
      JSON.stringify(rules, null, 2),
      "application/json",
    ),
    asset("relay-guide", "HOW-TO-PLAY.md", "resource", guide, "text/plain"),
  ],
  scripts: [
    {
      id: "relay-game-script",
      name: "Crystal Relay.js",
      runtime: "javascript",
      enabled: true,
      source: fs.readFileSync(path.join(here, "game.js"), "utf8"),
    },
  ],
  resources: {
    description:
      "Collect six crystals, avoid sentinels and escape. A standalone editor project, not a voxel world or mod.",
  },
  extensions: [],
});
const output = JSON.stringify(project, null, 2) + "\n";
const target = path.join(here, "crystal-relay.vcproject.json");
if (process.argv.includes("--check")) {
  if (fs.readFileSync(target, "utf8") !== output)
    throw Error(
      "Example project out of sync; run node examples/crystal-relay-editor/build-project.cjs",
    );
  console.log(
    "Crystal Relay import file matches game source, scene, rules and guide",
  );
} else {
  fs.writeFileSync(target, output);
  console.log("Built " + path.relative(process.cwd(), target));
}
module.exports = project;
