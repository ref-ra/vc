// Optional local preview using the existing offline packager. No files generated.
// npm install --no-save three@0.128.0 jszip@3.10.1
const { createServer } = require("node:http");
const { buildOffline } = require("./package-offline.cjs");
const html = buildOffline();
createServer((req, res) => {
  if (req.url !== "/" && req.url !== "/index.html") {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(html);
}).listen(Number(process.env.PORT) || 3000, "0.0.0.0", () =>
  console.log(
    "VoxelCraft + Editor at http://0.0.0.0:" + (process.env.PORT || 3000),
  ),
);
