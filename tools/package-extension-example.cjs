// Optional ZIP distribution using the existing mod importer, not a second loader.
const fs = require("node:fs"),
  path = require("node:path"),
  JSZip = require("jszip"),
  root = path.resolve(__dirname, "..");
async function packageExample() {
  const dir = path.join(root, "examples/wasm-compute"),
    zip = new JSZip();
  for (const name of fs.readdirSync(dir).sort())
    if (fs.statSync(path.join(dir, name)).isFile())
      zip.file(name, fs.readFileSync(path.join(dir, name)));
  zip.file("LICENSE", fs.readFileSync(path.join(root, "LICENSE")));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
if (require.main === module)
  packageExample()
    .then((data) => {
      fs.mkdirSync(path.join(root, "releases"), { recursive: true });
      fs.writeFileSync(
        path.join(root, "releases/voxelcraft-cpp-worker-lab.zip"),
        data,
      );
      console.log("Built C++ Worker Lab ZIP");
    })
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
module.exports = { packageExample };
