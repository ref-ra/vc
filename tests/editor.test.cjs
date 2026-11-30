const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  { createServer } = require("node:http"),
  { readFileSync } = require("node:fs"),
  { join } = require("node:path");
const { chromium } = require("playwright-core"),
  mod = require("@sparticuz/chromium"),
  binary = mod.default || mod;
test(
  "editor browser workflow, persistence, resources, isolation and mobile controls",
  { timeout: 180000 },
  async (t) => {
    const html = readFileSync(join(__dirname, "../index.html"), "utf8");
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
      viewport: { width: 1280, height: 800 },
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
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.waitForFunction(() => window.VoxelEditor && Game.renderer);
    assert.equal(await page.locator("#vc-editor").isVisible(), false);
    await page.locator("#btn-title-editor").click();
    await page.locator("[data-template=baseplate]").click();
    await page.locator(".ed-dialog input").fill("Browser game");
    await page.locator(".ed-dialog button[type=submit]").click();
    await page.waitForFunction(() => VoxelEditor.doc && VoxelEditor.view);
    await t.test(
      "real creation, manipulation, history and scene data",
      async () => {
        await page.locator("#ed-add").click();
        await page
          .locator("#ed-properties label")
          .filter({ hasText: /^Name$/ })
          .locator("input")
          .fill("My part");
        await page
          .locator("#ed-properties label")
          .filter({ hasText: /^Name$/ })
          .locator("input")
          .press("Tab");
        await page
          .locator("#ed-properties .ed-vector")
          .first()
          .locator("input")
          .first()
          .fill("3");
        await page
          .locator("#ed-properties .ed-vector")
          .first()
          .locator("input")
          .first()
          .press("Tab");
        assert.equal(
          await page.evaluate(
            () =>
              VoxelEditor.doc.scene.objects.find((o) => o.name === "My part")
                .position[0],
          ),
          3,
        );
        await page.locator("#ed-duplicate").click();
        assert.equal(
          await page.evaluate(() => VoxelEditor.doc.scene.objects.length),
          3,
        );
        await page.locator("#ed-undo").click();
        assert.equal(
          await page.evaluate(() => VoxelEditor.doc.scene.objects.length),
          2,
        );
        await page.locator("#ed-redo").click();
        assert.equal(
          await page.evaluate(() => VoxelEditor.doc.scene.objects.length),
          3,
        );
        await page.locator("#ed-new-scene").click();
        assert.equal(
          await page.evaluate(() => VoxelEditor.doc.data.scenes.length),
          2,
        );
        await page
          .locator("#ed-scenes")
          .selectOption(
            await page.evaluate(() => VoxelEditor.doc.data.config.startScene),
          );
      },
    );
    await t.test(
      "move, rotate and scale gizmos commit actual data with one undo per drag",
      async () => {
        await page.evaluate(() => {
          const o = VoxelEditor.doc.scene.objects.find(
            (o) => o.name === "My part",
          );
          VoxelEditor.select(o.id);
          VoxelEditor.view.focus();
        });
        for (const [tool, field] of [
          ["move", "position"],
          ["rotate", "rotation"],
          ["scale", "scale"],
        ]) {
          await page.locator("[data-tool=" + tool + "]").click();
          await page.waitForTimeout(80);
          const handle = await page.evaluate((field) => {
            const v = VoxelEditor.view,
              rect = v.host.getBoundingClientRect(),
              start = v.gizmo.position.clone(),
              end = start.clone().add(new THREE.Vector3(1.8, 0, 0)),
              p = start.project(v.camera),
              q = end.project(v.camera),
              length = Math.hypot(
                (q.x - p.x) * rect.width,
                (q.y - p.y) * rect.height,
              ),
              o = VoxelEditor.doc.roots()[0];
            return {
              x: rect.x + ((q.x + 1) * rect.width) / 2,
              y: rect.y + ((1 - q.y) * rect.height) / 2,
              dx: (((q.x - p.x) * rect.width) / length) * 80,
              dy: ((-(q.y - p.y) * rect.height) / length) * 80,
              before: o[field][0],
              history: VoxelEditor.doc.past.length,
            };
          }, field);
          await page.mouse.move(handle.x, handle.y);
          await page.mouse.down();
          await page.mouse.move(handle.x + handle.dx, handle.y + handle.dy, {
            steps: 5,
          });
          await page.mouse.up();
          const after = await page.evaluate(
            (field) => ({
              value: VoxelEditor.doc.roots()[0][field][0],
              history: VoxelEditor.doc.past.length,
            }),
            field,
          );
          assert.notEqual(after.value, handle.before, tool);
          assert.equal(after.history, handle.history + 1);
          await page.locator("#ed-undo").click();
          assert.equal(
            await page.evaluate(
              (field) => VoxelEditor.doc.roots()[0][field][0],
              field,
            ),
            handle.before,
          );
        }
        await page.locator("[data-tool=select]").click();
      },
    );
    await t.test(
      "managed resources, scripts, components and isolated play lifecycle",
      async () => {
        await page.evaluate(async () => {
          await VoxelEditor.importAssets([
            new File(['{"color":"#ff0000"}'], "red.json", {
              type: "application/json",
            }),
          ]);
          VoxelEditor.doc.change("test scripts", (p) =>
            p.scripts.push({
              id: "testscript",
              name: "test.js",
              enabled: true,
              runtime: "javascript",
              source:
                'exports.start=()=>{api.scene.objects[0].name="Temporary";api.log("hello editor");}; exports.update=dt=>{};',
            }),
          );
          window.editSnapshot = JSON.stringify(VoxelEditor.doc.data);
          await VoxelEditor.play(true);
        });
        assert.equal(await page.evaluate(() => VoxelEditor.state), "play");
        assert.equal(
          await page.evaluate(() => VoxelEditor.simulation.objects[0].name),
          "Temporary",
        );
        assert.equal(
          await page.evaluate(
            () => JSON.stringify(VoxelEditor.doc.data) === editSnapshot,
          ),
          true,
        );
        assert.equal(
          await page.evaluate(() => VoxelRuntime.extensions.records.size),
          1,
        );
        assert.ok((await page.evaluate(() => VoxelRuntime.resources.size)) > 0);
        await page.locator("#ed-pause").click();
        assert.equal(await page.evaluate(() => VoxelEditor.state), "paused");
        await page.locator("#ed-pause").click();
        await page.locator("#ed-stop").click();
        assert.equal(
          await page.evaluate(() => VoxelRuntime.extensions.records.size),
          0,
        );
        assert.equal(
          await page.evaluate(
            () => JSON.stringify(VoxelEditor.doc.data) === editSnapshot,
          ),
          true,
        );
      },
    );
    let id;
    await t.test(
      "local save survives reload with assets and scripts intact",
      async () => {
        await page.locator("#ed-save").click();
        await page.waitForFunction(() => !VoxelEditor.doc.dirty);
        id = await page.evaluate(() => VoxelEditor.doc.data.id);
        await page.reload();
        await page.waitForFunction(() => window.VoxelEditor && Game.renderer);
        await page.locator("#btn-title-editor").click();
        await page
          .locator(".ed-card")
          .filter({ hasText: "Browser game" })
          .getByRole("button", { name: "Open", exact: true })
          .click();
        await page.waitForFunction(() => VoxelEditor.doc && VoxelEditor.view);
        assert.equal(await page.evaluate(() => VoxelEditor.doc.data.id), id);
        assert.equal(
          await page.evaluate(() => VoxelEditor.doc.data.assets.length),
          1,
        );
        assert.equal(
          await page.evaluate(() => VoxelEditor.doc.data.scripts.length),
          1,
        );
      },
    );
    await t.test(
      "extension discovery, components, reparent transforms and edit locking",
      async () => {
        const result = await page.evaluate(async () => {
          VoxelRuntime.classes.register(
            "engine:EditorTestEntity",
            class extends RuntimeEntity {
              constructor(data) {
                super(data);
                this.mesh = new THREE.Mesh(
                  new THREE.BoxGeometry(),
                  new THREE.MeshBasicMaterial({ color: "#ee77aa" }),
                );
              }
              animate(dt) {
                this.mesh.rotation.y += dt;
              }
            },
            {
              metadata: {
                editor: {
                  properties: { health: { type: "number", default: 10 } },
                },
              },
            },
          );
          const a = VoxelEditor.doc.add(),
            b = VoxelEditor.doc.add();
          VoxelEditor.doc.change("setup", (_, s) => {
            s.objects.find((o) => o.id === a.id).position = [4, 2, 0];
            s.objects.find((o) => o.id === b.id).position = [-2, 1, 0];
          });
          VoxelEditor.reparent(b.id, a.id);
          VoxelEditor.view.content.updateMatrixWorld(true);
          const before = VoxelEditor.view.nodes
            .get(b.id)
            .getWorldPosition(new THREE.Vector3())
            .toArray();
          VoxelEditor.doc.selection = new Set([b.id]);
          VoxelEditor.groupSelected();
          VoxelEditor.view.content.updateMatrixWorld(true);
          const after = VoxelEditor.view.nodes
            .get(b.id)
            .getWorldPosition(new THREE.Vector3())
            .toArray();
          VoxelEditor.doc.change(
            "Spin",
            (_, s) =>
              (s.objects.find((o) => o.id === b.id).components[
                "engine:EditorSpin"
              ] = { speed: 90 }),
          );
          await VoxelEditor.play(true);
          let locked = false;
          try {
            VoxelEditor.doc.add();
          } catch {
            locked = true;
          }
          const node = VoxelEditor.view.nodes.get(b.id),
            angle = node.rotation.y;
          VoxelEditor.updateSimulation(0.1);
          const spun = node.rotation.y !== angle;
          await VoxelEditor.stop();
          return {
            before,
            after,
            locked,
            spun,
            discovered: [...VoxelEditor.el("ed-create").options].some(
              (o) => o.value === "engine:EditorTestEntity",
            ),
          };
        });
        assert.deepEqual(result.before, result.after);
        assert.equal(result.locked, true);
        assert.equal(result.spun, true);
        assert.equal(result.discovered, true);
      },
    );
    await t.test(
      "compiled WASM project scripts use the existing adapter",
      async () => {
        const result = await page.evaluate(async () => {
          const bytes = Uint8Array.from(
            "0061736d010000000105016000017f0302010007090105737461727400000a06010400412a0b".match(
              /../g,
            ),
            (x) => parseInt(x, 16),
          );
          await VoxelEditor.importAssets([
            new File([bytes], "start.wasm", { type: "application/wasm" }),
          ]);
          const asset = VoxelEditor.doc.data.assets.find(
            (a) => a.name === "start.wasm",
          );
          VoxelEditor.useAsset(asset);
          await VoxelEditor.play(true);
          const session = VoxelEditor.sessions.find(
            (r) => r.name === "start.wasm",
          ).session;
          const answer = await session.call("start");
          await VoxelEditor.stop();
          VoxelEditor.doc.change("Remove test module", (p) => {
            p.assets = p.assets.filter((a) => a.id !== asset.id);
            p.scripts = p.scripts.filter((s) => s.asset !== asset.id);
          });
          return {
            value: answer.value,
            owners: VoxelRuntime.extensions.records.size,
          };
        });
        assert.equal(result.value, 42);
        assert.equal(result.owners, 0);
      },
    );
    await t.test(
      "browser ZIP contains separated source and a bootable published game",
      async () => {
        // No custom object instances: the registered test class itself need not be bundled.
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
        assert.ok(zip.file("source/project.vcproject.json"));
        const built = await zip.file("build/index.html").async("string");
        assert.ok(built.includes('id="vc-published-project"'));
        const player = await context.newPage();
        await player.route("**/published.html", (r) =>
          r.fulfill({ body: built, contentType: "text/html" }),
        );
        const buildErrors = [];
        player.on("pageerror", (e) => buildErrors.push(e.message));
        await player.goto(
          `http://127.0.0.1:${server.address().port}/published.html`,
        );
        await player.waitForSelector(".ed-dialog");
        await player.locator(".ed-dialog button[type=submit]").click();
        await player.waitForFunction(() => VoxelEditor.state === "play");
        assert.equal(await player.locator("#ed-tools").isVisible(), false);
        assert.equal(await player.locator("#ed-viewport").isVisible(), true);
        assert.deepEqual(buildErrors, []);
        await player.evaluate(async () => {
          await VoxelEditor.stop();
          EngineWorkers.shutdown();
        });
        await player.close();
      },
    );
    await t.test(
      "phone portrait/landscape panels, touch viewport and accessible controls",
      async () => {
        await page.setViewportSize({ width: 390, height: 740 });
        await page.locator("[data-panel=explorer]").tap();
        await page.locator("#ed-add").tap();
        await page.locator("#ed-explorer .ed-mobile-close").tap();
        await page.locator("[data-panel=inspector]").tap();
        assert.equal(await page.locator("#ed-inspector").isVisible(), true);
        const font = await page
          .locator("#ed-properties input")
          .first()
          .evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
        assert.ok(font >= 16);
        await page.locator("#ed-inspector .ed-mobile-close").tap();
        const box = await page.locator("#ed-viewport").boundingBox();
        assert.ok(box.width <= 390 && box.height > 200);
        const before = await page.evaluate(() => VoxelEditor.view.yaw),
          session = await context.newCDPSession(page);
        const x = 200,
          y = box.y + 100;
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y, id: 1 }],
        });
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: x + 50, y: y + 10, id: 1 }],
        });
        await session.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        assert.notEqual(
          await page.evaluate(() => VoxelEditor.view.yaw),
          before,
        );
        const distance = await page.evaluate(() => VoxelEditor.view.distance);
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [
            { x: 130, y: y + 50, id: 2 },
            { x: 230, y: y + 50, id: 3 },
          ],
        });
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            { x: 100, y: y + 60, id: 2 },
            { x: 260, y: y + 60, id: 3 },
          ],
        });
        await session.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        assert.ok(
          (await page.evaluate(() => VoxelEditor.view.distance)) < distance,
        );
        assert.equal(await page.evaluate(() => scrollY), 0);
        await page.setViewportSize({ width: 740, height: 390 });
        assert.equal(
          await page.locator("[data-panel=assets]").isVisible(),
          true,
        );
        await page.locator("[data-panel=scripts]").tap();
        assert.equal(await page.locator("#ed-scripts").isVisible(), true);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
      },
    );
    assert.deepEqual(errors, []);
    await page.evaluate(() => EngineWorkers.shutdown());
  },
);
