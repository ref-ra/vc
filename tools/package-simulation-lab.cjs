// Packages the example only; does not modify the standalone engine.
const fs = require("node:fs"),
  path = require("node:path"),
  JSZip = require("jszip");
const root = path.resolve(__dirname, ".."),
  directory = path.join(root, "examples/simulation-lab");
async function build() {
  const zip = new JSZip();
  for (const name of fs.readdirSync(directory).sort())
    zip.file(name, fs.readFileSync(path.join(directory, name)));
  zip.file("LICENSE", fs.readFileSync(path.join(root, "LICENSE")));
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
module.exports = { build };
