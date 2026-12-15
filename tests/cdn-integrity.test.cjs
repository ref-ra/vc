const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

test("CDN scripts pin the exact checked-in npm dependency builds", () => {
  const libraries = [
    [
      "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
      require.resolve("three/build/three.min.js"),
      "0.128.0",
      "three",
    ],
    [
      "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
      require.resolve("jszip/dist/jszip.min.js"),
      "3.10.1",
      "jszip",
    ],
  ];
  for (const [url, file, version, packageName] of libraries) {
    const manifest = require(packageName + "/package.json");
    assert.equal(manifest.version, version, `${packageName} package version`);
    const expected = "sha384-" + crypto.createHash("sha384").update(fs.readFileSync(file)).digest("base64");
    const start = html.indexOf(`<script src="${url}"`);
    assert.notEqual(start, -1, `script tag for ${url}`);
    const tag = html.slice(start, html.indexOf(">", start) + 1);
    assert.ok(tag.includes(`integrity="${expected}"`), `${packageName} SRI hash`);
    assert.ok(tag.includes('crossorigin="anonymous"'), `${packageName} cross-origin mode`);
  }
});

test("offline bundler accepts SRI-tagged CDN scripts and embeds the matching pinned dependencies", () => {
  const { buildOffline } = require("../tools/package-offline.cjs");
  const offline = buildOffline();
  assert.ok(offline.includes("THREE.REVISION"));
  assert.ok(offline.includes("JSZip"));
  assert.ok(!offline.includes('<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"'));
  assert.ok(!offline.includes('<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"'));
});
