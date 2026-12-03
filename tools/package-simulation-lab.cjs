// Packages the example only; does not modify the standalone engine.
const fs = require("node:fs"),
  path = require("node:path"),
  JSZip = require("jszip");
const root = path.resolve(__dirname, ".."),
  directory = path.join(root, "examples/simulation-lab");
function files() {
  const result = {};
  for (const name of fs.readdirSync(directory).sort())
    result[name] = fs.readFileSync(path.join(directory, name), "utf8");
  result["LICENSE"] = fs.readFileSync(path.join(root, "LICENSE"), "utf8");
  result["FORMAT.md"] = fs.readFileSync(
    path.join(root, "docs/MOD-FORMAT.md"),
    "utf8",
  );
  result["mod.schema.json"] = fs.readFileSync(
    path.join(root, "docs/mod.schema.json"),
    "utf8",
  );
  const manifest = JSON.parse(result["mod.json"]);
  if (!result[manifest.main || "main.js"])
    throw Error(
      "Refusing to package an incomplete mod: missing activation entrypoint",
    );
  return result;
}
async function build() {
  const zip = new JSZip();
  for (const [name, text] of Object.entries(files())) zip.file(name, text);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
if (require.main === module)
  build()
    .then((bytes) => {
      const output = path.join(
        root,
        "releases/voxelcraft-simulation-lab-1.0.0.zip",
      );
      fs.mkdirSync(path.dirname(output), { recursive: true });
      fs.writeFileSync(output, bytes);
      console.log(
        path.relative(root, output) + " (" + bytes.length + " bytes)",
      );
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
module.exports = { build, files };
