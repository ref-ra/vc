// Optional author profiling: existing Playwright/Chromium test dependencies only.
// No FPS claim; defaults to isolated CPU preparation without rendering the world.
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright-core");
const mod = require("@sparticuz/chromium"),
  binary = mod.default || mod;
const args = process.argv.slice(2);
const option = (name, fallback) =>
  args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const radius = Math.max(2, Math.min(12, Number(option("--radius", 6)) || 6));
const rendered = args.includes("--render"),
  fallback = args.includes("--no-workers");
const htmlPath = path.resolve(
  option("--html", path.join(__dirname, "../index.html")),
);
(async () => {
  const html = fs.readFileSync(htmlPath, "utf8");
  const server = http.createServer((q, r) => {
    r.setHeader("Content-Type", "text/html");
    r.end(q.url === "/" ? html : "");
  });
  let browser;
  try {
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    browser = await chromium.launch({
      executablePath:
        process.env.CHROME_PATH || (await binary.executablePath()),
      args: binary.args,
      headless: true,
    });
    const page = await browser.newPage({
      viewport: { width: 640, height: 360 },
      hasTouch: true,
    });
    if (fallback)
      await page.addInitScript(() => {
        window.Worker = undefined;
      });
    await page.route("https://cdnjs.cloudflare.com/**", (r) =>
      r.fulfill({
        path: require.resolve(
          r.request().url().includes("three.js")
            ? "three/build/three.min.js"
            : "jszip/dist/jszip.min.js",
        ),
        contentType: "application/javascript",
      }),
    );
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.waitForFunction(() => Avatar.root && EngineWorkers);
    const result = await page.evaluate(
      async ({ radius, rendered }) => {
        if (!rendered) Game.loop = () => {};
        Settings.value.distance = radius;
        ChunkManager.setRenderDistance(radius);
        Game.mode = "creative";
        const stages = {},
          slow = [];
        for (const [object, key] of [
          [Lighting, "initChunk"],
          [Terrain, "finishGeneration"],
          [WorkerIntegration, "meshPayload"],
        ]) {
          const fn = object[key];
          object[key] = function (...values) {
            const t = performance.now(),
              result = fn.apply(this, values),
              ms = performance.now() - t;
            stages[key] = (stages[key] || 0) + ms;
            if (ms > 12 && slow.length < 20) slow.push({ stage: key, ms });
            return result;
          };
        }
        const start = performance.now();
        Game.start("stream-speed-regression", null, {
          rules: { structures: false, hostiles: false },
        });
        let firstMs = 0,
          nearReadyMs = 0;
        while (performance.now() - start < 60000) {
          if (!rendered) ChunkManager.update(player.x, player.z, 4);
          if (!firstMs && ChunkManager.stats.meshed)
            firstMs = performance.now() - start;
          if (!nearReadyMs && ChunkManager.isReady(player.x, player.z))
            nearReadyMs = performance.now() - start;
          if (ChunkManager.progress() === 1) break;
          await new Promise((r) => setTimeout(r, 8));
        }
        return {
          fullMs: performance.now() - start,
          firstMs,
          nearReadyMs,
          progress: ChunkManager.progress(),
          stats: ChunkManager.stats,
          mainStageMs: stages,
          slowMainStages: slow,
          stale: WorkerIntegration.staleResults,
          workers: EngineWorkers.snapshot(),
        };
      },
      { radius, rendered },
    );
    console.log(
      JSON.stringify(
        {
          html: htmlPath,
          radius,
          rendered,
          fallback,
          note: "Software Chromium, not physical-device FPS. CPU-only mode includes snapshots, scheduling and publication but no world GPU render.",
          ...result,
        },
        null,
        2,
      ),
    );
    if (result.progress !== 1) process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
