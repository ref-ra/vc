// Optional author/distributor packaging. Uses locally installed exact library
// versions, never fetches from the browser and never changes the normal game.
const fs = require("node:fs"),
  path = require("node:path"),
  root = path.resolve(__dirname, "..");
function buildOffline() {
  if (
    require("three/package.json").version !== "0.128.0" ||
    require("jszip/package.json").version !== "3.10.1"
  )
    throw Error("Offline bundle requires three@0.128.0 and jszip@3.10.1");
  const three = fs.readFileSync(
      require.resolve("three/build/three.min.js"),
      "utf8",
    ),
    zip = fs.readFileSync(require.resolve("jszip/dist/jszip.min.js"), "utf8");
  let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const inline = (s) =>
    "<script>\n" + s.replace(/<\/script/gi, "<\\/script") + "\n</script>";
  for (const [url, source] of [
    [
      "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
      three,
    ],
    ["https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js", zip],
  ]) {
    const tag = /<script\s+src="([^"]+)"[^>]*>\s*<\/script>/g;
    let found = false;
    html = html.replace(tag, (match, src) => {
      if (src !== url) return match;
      found = true;
      return inline(source);
    });
    if (!found) throw Error("CDN script marker changed: " + url);
  }
  const worker =
    "importScripts('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');";
  if (!html.includes(worker)) throw Error("Worker ZIP marker changed");
  // This expression lives inside the existing WorkerIntegration template literal.
  // It injects the very same ZIP source into worker bootstrap, including offline.
  html = html.replace(
    worker,
    () => "${" + JSON.stringify(zip).replace(/</g, "\\u003c") + "}",
  );
  return html;
}
if (require.main === module) {
  const out = path.join(root, "releases");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "voxelcraft-offline.html"), buildOffline());
  const notices = [
    "Voxelcraft: see repository LICENSE.",
    "Three.js r128 (MIT):\n" +
      fs.readFileSync(
        path.join(
          path.dirname(require.resolve("three/package.json")),
          "LICENSE",
        ),
      ),
    "JSZip 3.10.1 (MIT license option):\n" +
      fs.readFileSync(
        path.join(
          path.dirname(require.resolve("jszip/package.json")),
          "LICENSE.markdown",
        ),
      ),
  ].join("\n\n");
  fs.writeFileSync(path.join(out, "voxelcraft-offline-LICENSES.txt"), notices);
  console.log(
    "Built releases/voxelcraft-offline.html and third-party license notices",
  );
}
module.exports = { buildOffline };
