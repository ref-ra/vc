// Source modules remain independently reviewable; shipping still needs one HTML.
const fs = require("node:fs"),
  path = require("node:path"),
  root = path.resolve(__dirname, "..");
const files = ["resources.js", "bridge.js", "wasm.js", "manager.js"];
const begin = "/* EXTENSION_RUNTIME_BEGIN */",
  end = "/* EXTENSION_RUNTIME_END */";
const source =
  begin +
  '\n(function(){\n"use strict";\n' +
  files
    .map(
      (f) =>
        "// Source: runtime/extensions/" +
        f +
        "\n" +
        fs.readFileSync(path.join(root, "runtime/extensions", f), "utf8"),
    )
    .join("\n") +
  "\n})();\n" +
  end;
const target = path.join(root, "index.html"),
  html = fs.readFileSync(target, "utf8");
const i = html.indexOf(begin),
  j = html.indexOf(end);
if (i < 0 || j < i) throw Error("Missing extension runtime markers");
const next = html.slice(0, i) + source + html.slice(j + end.length);
if (process.argv.includes("--check")) {
  if (next !== html) throw Error("Extension runtime out of sync");
  console.log("Extension runtime source/embedded parity OK");
} else {
  fs.writeFileSync(target, next);
  console.log("Embedded extension runtime sources");
}
