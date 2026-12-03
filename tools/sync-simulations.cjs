// Keep reviewable source and the standalone HTML distribution identical.
const fs = require("node:fs"),
  path = require("node:path"),
  root = path.resolve(__dirname, "..");
const begin = "/* SIMULATION_RUNTIME_BEGIN */",
  end = "/* SIMULATION_RUNTIME_END */";
const file = path.join(root, "index.html"),
  html = fs.readFileSync(file, "utf8");
const source =
  begin +
  "\n" +
  fs.readFileSync(path.join(root, "runtime/simulations.js"), "utf8") +
  "\n" +
  end +
  "\n";
const start = html.indexOf(begin),
  stop = html.indexOf(end);
const next =
  start < 0
    ? html.replace("class RuntimeHost {", source + "class RuntimeHost {")
    : html.slice(0, start) +
      source +
      html.slice(stop + end.length).replace(/^\n/, "");
if (process.argv.includes("--check")) {
  if (next !== html) throw Error("Simulation runtime out of sync");
  console.log("Simulation runtime parity OK");
} else fs.writeFileSync(file, next);
