// Keep the standalone browser entry point and reviewable editor sources identical.
const fs = require("node:fs"),
  path = require("node:path"),
  root = path.resolve(__dirname, "..");
const begin = "/* VOXEL_EDITOR_BEGIN */",
  end = "/* VOXEL_EDITOR_END */";
const css = fs.readFileSync(
  path.join(root, "runtime/editor/editor.css"),
  "utf8",
);
const source =
  begin +
  '\n(function(){\n"use strict";\nconst style=document.createElement("style");style.textContent=' +
  JSON.stringify(css) +
  ";document.head.append(style);\n" +
  ["model.js", "viewport.js", "editor.js"]
    .map(
      (f) =>
        "// Source: runtime/editor/" +
        f +
        "\n" +
        fs.readFileSync(path.join(root, "runtime/editor", f), "utf8"),
    )
    .join("\n") +
  "\n})();\n" +
  end;
const target = path.join(root, "index.html"),
  html = fs.readFileSync(target, "utf8"),
  i = html.indexOf(begin),
  j = html.indexOf(end);
if (i < 0 || j < i) throw Error("Missing editor embedding markers");
const next =
  html.slice(0, i) +
  source.replace(/<\/script/gi, "<\\/script") +
  html.slice(j + end.length);
if (process.argv.includes("--check")) {
  if (next !== html) throw Error("Editor sources out of sync");
  console.log("Editor embedding parity OK");
} else fs.writeFileSync(target, next);
