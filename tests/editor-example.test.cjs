const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { execFileSync } = require("node:child_process");
const { createServer } = require("node:http");
const Data = require("../runtime/editor/model.js");
const root = join(__dirname, "..");
const file = join(
  root,
  "examples/crystal-relay-editor/crystal-relay.vcproject.json",
);
const project = Data.validate(JSON.parse(readFileSync(file, "utf8")));
test("Crystal Relay import file is complete, reproducible and all objectives are reachable", () => {
  execFileSync(process.execPath, [
    join(root, "examples/crystal-relay-editor/build-project.cjs"),
    "--check",
  ]);
  assert.equal(
    project.scripts[0].source,
    readFileSync(join(root, "examples/crystal-relay-editor/game.js"), "utf8"),
  );
  assert.equal(project.extensions.length, 0);
  const objects = project.scenes[0].objects;
  const walls = new Set(
    objects
      .filter((o) => o.properties.gameRole === "wall")
      .map((o) => o.properties.grid.join(",")),
  );
  const seen = new Set(["1,11"]),
    queue = [[1, 11]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      const next = [x + dx, y + dy],
        key = next.join(",");
      if (
        next[0] >= 0 &&
        next[0] < 17 &&
        next[1] >= 0 &&
        next[1] < 13 &&
        !walls.has(key) &&
        !seen.has(key)
      ) {
        seen.add(key);
        queue.push(next);
      }
    }
  }
  const goals = objects.filter((o) =>
    ["crystal", "exit"].includes(o.properties.gameRole),
  );
  assert.equal(goals.length, 7);
  for (const goal of goals)
    assert.ok(seen.has(goal.properties.grid.join(",")), goal.name);
});
test(
  "Crystal Relay really imports, plays, wins/loses, exports and supports mobile controls",
  { timeout: 180000 },
  async (t) => {
    const { chromium } = require("playwright-core"),
      mod = require("@sparticuz/chromium"),
      binary = mod.default || mod;
    const html = readFileSync(join(root, "index.html"), "utf8");
    const server = createServer((req, res) => {
      if (req.url === "/resourcepack.zip") {
        res.writeHead(404);
        res.end();
        return;
      }
      res.setHeader("Content-Type", "text/html");
      res.end(html);
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    t.after(() => new Promise((r) => server.close(r)));
    const browser = await chromium.launch({
      executablePath:
        process.env.CHROME_PATH || (await binary.executablePath()),
      args: binary.args,
      headless: true,
    });
    t.after(() => browser.close());
    const context = await browser.newContext({
      viewport: { width: 1360, height: 900 },
      hasTouch: true,
    });
    await context.route("https://cdnjs.cloudflare.com/**", (r) =>
      r.fulfill({
        path: require.resolve(
          r.request().url().includes("three.js")
            ? "three/build/three.min.js"
            : "jszip/dist/jszip.min.js",
        ),
        contentType: "application/javascript",
      }),
    );
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const url = `http://127.0.0.1:${server.address().port}`;
    await page.goto(url);
    await page.waitForFunction(() => window.VoxelEditor && Game.renderer);
    await page.locator("#btn-title-editor").click();
    await page.locator("#ed-project-file").setInputFiles(file);
    await page.waitForFunction(
      () =>
        VoxelEditor.doc?.data.name === "Crystal Relay" &&
        !VoxelEditor.doc.dirty,
    );
    const before = await page.evaluate(() =>
      JSON.stringify(VoxelEditor.doc.data),
    );
    await page.locator("#ed-play").click();
    await page.locator(".ed-dialog button[type=submit]").click();
    await page.waitForSelector("#crystal-relay-game[data-mode=ready]");
    await page.locator("[data-relay=start]").click();
    await page.locator("[data-relay=pause]").click();
    assert.equal(await page.evaluate(() => VoxelEditor.state), "paused");
    // Stop automatic frames while deterministically driving the actual managed script.
    // Inputs still use real browser keyboard events; no position/score injection.
    const advance = async (seconds) =>
      page.evaluate(async (seconds) => {
        const session = VoxelEditor.sessions[0].session;
        const count = Math.ceil(seconds / 0.05);
        for (let i = 0; i < count; i++)
          await session.call("update", [seconds / count]);
      }, seconds);
    const move = async (key, seconds) => {
      await page.keyboard.down(key);
      await advance(seconds);
      await page.keyboard.up(key);
    };
    const tileSeconds = 1.35 / 4.5;
    await t.test(
      "wall collision, pause and complete winning keyboard route",
      async () => {
        await page.waitForTimeout(60);
        const clock = await page
          .locator("#crystal-relay-game")
          .getAttribute("data-remaining");
        await page.waitForTimeout(100);
        assert.equal(
          await page
            .locator("#crystal-relay-game")
            .getAttribute("data-remaining"),
          clock,
        );
        await move("ArrowLeft", 0.8);
        assert.ok(
          Number(
            await page
              .locator("#crystal-relay-game")
              .getAttribute("data-player-x"),
          ) > -9.86,
          "boundary wall stops the courier",
        );
        await page.locator("[data-relay=restart]").click();
        await page.locator("[data-relay=pause]").click();
        await move("ArrowRight", 14 * tileSeconds);
        await move("ArrowUp", 10 * tileSeconds);
        await move("ArrowLeft", 14 * tileSeconds);
        await move("ArrowRight", 14 * tileSeconds);
        assert.equal(
          await page.locator("#crystal-relay-game").getAttribute("data-mode"),
          "won",
        );
        assert.equal(
          await page.locator("[data-relay=crystals]").textContent(),
          "6 / 6",
        );
        assert.equal(
          await page.locator("#crystal-relay-game").getAttribute("data-health"),
          "3",
        );
        assert.equal(
          await page.locator("[data-relay=card] h1").textContent(),
          "Relay complete!",
        );
        assert.match(
          await page.locator("[data-relay=card] p").textContent(),
          /Score: \d+/,
        );
      },
    );
    await t.test("retry, moving hazards and a real timeout loss", async () => {
      await page.locator("[data-relay=start]").click();
      await page.locator("[data-relay=pause]").click();
      await move("ArrowUp", 3 * tileSeconds);
      await move("ArrowRight", 3);
      assert.ok(
        Number(
          await page.locator("#crystal-relay-game").getAttribute("data-health"),
        ) < 3,
        "a moving sentinel damages and respawns the courier",
      );
      await page.locator("[data-relay=restart]").click();
      await page.locator("[data-relay=pause]").click();
      assert.equal(
        await page.locator("[data-relay=crystals]").textContent(),
        "0 / 6",
      );
      await advance(90.1);
      assert.equal(
        await page.locator("#crystal-relay-game").getAttribute("data-mode"),
        "lost",
      );
      assert.equal(
        await page.locator("[data-relay=card] h1").textContent(),
        "Time is up!",
      );
      assert.equal(
        await page.evaluate(() => JSON.stringify(VoxelEditor.doc.data)),
        before,
      );
    });
    await t.test(
      "phone portrait and landscape, real touch controls and pointer cancellation",
      async () => {
        await page.setViewportSize({ width: 390, height: 740 });
        await page.locator("[data-relay=start]").tap();
        await page.waitForTimeout(120);
        const x = Number(
          await page
            .locator("#crystal-relay-game")
            .getAttribute("data-player-x"),
        );
        const button = await page
            .locator("[data-direction=right]")
            .boundingBox(),
          session = await context.newCDPSession(page);
        const point = {
          x: button.x + button.width / 2,
          y: button.y + button.height / 2,
          id: 1,
        };
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [point],
        });
        await page.waitForTimeout(350);
        await session.send("Input.dispatchTouchEvent", {
          type: "touchCancel",
          touchPoints: [],
        });
        await page.waitForTimeout(80);
        const after = Number(
          await page
            .locator("#crystal-relay-game")
            .getAttribute("data-player-x"),
        );
        assert.ok(after > x + 0.3, "holding the touch arrow moves the courier");
        await page.waitForTimeout(100);
        assert.equal(
          Number(
            await page
              .locator("#crystal-relay-game")
              .getAttribute("data-player-x"),
          ),
          after,
          "touch cancel releases movement",
        );
        assert.equal(await page.evaluate(() => scrollY), 0);
        await page.setViewportSize({ width: 740, height: 390 });
        assert.equal(
          await page.locator("[data-relay=pause]").isVisible(),
          true,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        await page.setViewportSize({ width: 1360, height: 900 });
      },
    );
    await t.test(
      "Stop restores source, removes UI/overrides and unloads managed code",
      async () => {
        await page.locator("#ed-stop").click();
        await page.waitForFunction(() => VoxelEditor.state === "edit");
        assert.equal(await page.locator("#crystal-relay-game").count(), 0);
        assert.equal(
          await page.evaluate(() => VoxelRuntime.extensions.records.size),
          0,
        );
        assert.equal(
          await page.evaluate(() => JSON.stringify(VoxelEditor.doc.data)),
          before,
        );
        assert.equal(
          await page
            .locator("#ed-viewport")
            .evaluate((e) => e.classList.contains("crystal-relay-active")),
          false,
        );
        assert.equal(
          await page.evaluate(() => VoxelEditor.view.grid.visible),
          true,
        );
      },
    );
    await t.test(
      "the actual game builds and boots standalone without editor panels",
      async () => {
        const pending = page.waitForEvent("download");
        await page.locator("#ed-file-menu").click();
        await page
          .getByRole("button", { name: "Build browser game ZIP", exact: true })
          .click();
        await page.locator(".ed-dialog button[type=submit]").click();
        const download = await pending,
          zip = await require("jszip").loadAsync(
            readFileSync(await download.path()),
          );
        const built = await zip.file("build/index.html").async("string");
        const player = await context.newPage();
        player.on("pageerror", (e) => errors.push(e.message));
        await player.route("**/relay-game.html", (r) =>
          r.fulfill({ body: built, contentType: "text/html" }),
        );
        await player.goto(url + "/relay-game.html");
        await player.locator(".ed-dialog button[type=submit]").click();
        await player.waitForSelector("#crystal-relay-game[data-mode=ready]");
        assert.equal(await player.locator("#ed-tools").isVisible(), false);
        await player.locator("[data-relay=start]").click();
        await player.keyboard.down("ArrowRight");
        await player.waitForFunction(
          () =>
            Number(
              document.querySelector("#crystal-relay-game")?.dataset.playerX,
            ) > -9.3,
          null,
          { timeout: 15000 },
        );
        await player.keyboard.up("ArrowRight");
        assert.ok(
          Number(
            await player
              .locator("#crystal-relay-game")
              .getAttribute("data-player-x"),
          ) > -9.3,
        );
        await player.evaluate(async () => {
          await VoxelEditor.stop();
          EngineWorkers.shutdown();
        });
        await player.close();
      },
    );
    assert.deepEqual(errors, []);
    await page.evaluate(() => EngineWorkers.shutdown());
  },
);
