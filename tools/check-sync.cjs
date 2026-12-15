// Run every source-to-standalone sync helper in verification mode.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const scripts = fs.readdirSync(path.join(root, "tools"))
  .filter((name) => /^sync-.*\.cjs$/.test(name))
  .sort();
for (const script of scripts) {
  const result = spawnSync(process.execPath, [path.join(root, "tools", script), "--check"], {
    cwd: root,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    console.error(`Sync verification failed: ${script}`);
    break;
  }
}
if (!process.exitCode) console.log(`All ${scripts.length} sync checks passed.`);
