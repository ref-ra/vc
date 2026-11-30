// Optional local demo server. The project still imports normally without this.
const { createServer } = require("node:http");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { buildOffline } = require("../../tools/package-offline.cjs");
const project = readFileSync(
  join(__dirname, "crystal-relay.vcproject.json"),
  "utf8",
);
const shell = buildOffline();
const end = shell.lastIndexOf("</body>");
const html =
  shell.slice(0, end) +
  '<script id="vc-published-project" type="application/json">' +
  project.replace(/</g, "\\u003c") +
  "</script>\n" +
  shell.slice(end);
const port = Number(process.env.PORT) || 3002;
createServer((req, res) => {
  if (req.url === "/crystal-relay.vcproject.json") {
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Content-Disposition":
        'attachment; filename="crystal-relay.vcproject.json"',
    });
    res.end(project);
    return;
  }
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
}).listen(port, "0.0.0.0", () =>
  console.log("Crystal Relay demo at http://0.0.0.0:" + port),
);
