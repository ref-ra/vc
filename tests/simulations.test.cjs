const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const { createServer } = require("node:http");
const source = fs.readFileSync(
  path.join(__dirname, "../runtime/simulations.js"),
  "utf8",
);

test("independent signed-XYZ voxel storage: bounds, budgets and transactional RLE", () => {
  const Store = vm.runInNewContext(source + "\nRuntimeVoxelStore");
  const s = new Store({ maxChunks: 2 });
  s.set(-1, -2048, 16, 0xffffffff);
  s.set(0, 4096, 0, 777);
  assert.equal(s.get(-1, -2048, 16), 0xffffffff);
  assert.equal(s.get(0, 4096, 0), 777);
  assert.equal(s.get(0, 127, 0), 0);
  assert.throws(() => s.set(100, 100, 100, 1), /budget/);
  assert.throws(() => s.set(0, 0.5, 0, 1), /coordinates/);
  assert.throws(() => s.set(0, 0, 0, -1), /value/);
  const snapshot = JSON.parse(JSON.stringify(s.snapshot()));
  const b = new Store({ maxChunks: 2 });
  b.restore(snapshot);
  assert.equal(b.get(-1, -2048, 16), 0xffffffff);
  assert.throws(() => b.restore([{ key: "0,0,0", rle: [1, 4097] }]), /RLE/);
  assert.equal(b.get(0, 4096, 0), 777);
  assert.throws(() => b.restore([snapshot[0], snapshot[0]]), /chunk/);
  s.set(0, 4096, 0, 0);
  s.compact();
  s.set(100, 100, 100, 1);
  assert.equal(s.chunks.size, 2);
  const edge = new Store();
  edge.set(-0x800000, -0x800000, -0x800000, 9);
  edge.set(0x7fffff, 0x7fffff, 0x7fffff, 10);
  const restored = new Store();
  restored.restore(JSON.parse(JSON.stringify(edge.snapshot())));
  assert.equal(restored.get(-0x800000, -0x800000, -0x800000), 9);
  assert.equal(restored.get(0x7fffff, 0x7fffff, 0x7fffff), 10);
});

test("simulation source and standalone HTML stay in parity", () => {
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  assert.ok(
    html.includes(
      "/* SIMULATION_RUNTIME_BEGIN */\n" +
        source +
        "\n/* SIMULATION_RUNTIME_END */",
    ),
  );
});

test(
  "real browser: independent worlds, custom rules, presentation, workers, saves and cleanup",
  { timeout: 240000 },
  async (t) => {
    const { chromium } = require("playwright-core"),
      mod = require("@sparticuz/chromium"),
      binary = mod.default || mod;
    const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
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
    const page = await browser.newPage({
        viewport: { width: 900, height: 650 },
      }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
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
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.waitForFunction(() => window.VoxelRuntime && Avatar.root);
    t.after(async () => {
      await page
        .evaluate(() => {
          Game.running = false;
          EngineWorkers.shutdown();
          AudioSystem.ctx?.suspend();
        })
        .catch(() => {});
    });
    await t.test(
      "capability approval and isolated provider composition",
      async () => {
        const result = await page.evaluate(async () => {
          let denied = false;
          try {
            await VoxelRuntime.mods.load(
              { id: "sim_denied", version: "1.0.0", permissions: [] },
              (ctx) => ctx.simulations.register("sim_denied:World", () => ({})),
              { trusted: true },
            );
          } catch (e) {
            denied = /denied/.test(e.message);
          }
          Settings.value.distance = 2;
          Game.start("simulation-test");
          Game.paused = true;
          Game.ready = true;
          document.getElementById("loading").classList.add("hidden");
          window.cleanupCount = 0;
          window.simctx = await VoxelRuntime.mods.load(
            {
              id: "sim_test",
              version: "1.0.0",
              permissions: ["simulation", "render", "input", "workers"],
            },
            (ctx) => {
              ctx.workers.register("sim_test.job", {
                category: "world",
                handler: async function (p, job) {
                  for (let i = 0; i < 4; i++) await job.cooperate();
                  return { value: p.value };
                },
              });
              ctx.simulations.register("sim_test:World", (env) => {
                const state = {
                    position: [0, 0, 0],
                    velocity: [0, 0, 0],
                    ticks: 0,
                  },
                  store = env.voxels();
                store.set(0, 1024, 0, 42);
                env.provide("state", state);
                env.provide("voxels", store);
                env.provide("jobs", {
                  submit: env.submit,
                  invalidate: env.invalidate,
                });
                env.provide("gravity", env.config.gravity);
                const geometry = new THREE.BoxGeometry(1, 1, 1),
                  material = new THREE.MeshBasicMaterial({
                    color: env.config.color,
                  }),
                  cube = new THREE.Mesh(geometry, material);
                env.scene.add(cube);
                env.scene.background = new THREE.Color(env.config.color);
                env.camera.position.z = 4;
                env.defer(() => {
                  geometry.dispose();
                  material.dispose();
                  cleanupCount++;
                });
                return {
                  update(dt) {
                    const gravity = env.get("gravity");
                    for (let i = 0; i < 3; i++) {
                      state.velocity[i] += gravity[i] * dt;
                      state.position[i] += state.velocity[i] * dt;
                    }
                    cube.rotation.y += dt;
                  },
                  tick() {
                    state.ticks++;
                  },
                  command(data) {
                    if (data.action === "gravity")
                      for (let i = 0; i < 3; i++)
                        env.get("gravity")[i] = data.value[i];
                    return state.ticks;
                  },
                  serialize() {
                    return {
                      state,
                      voxels: store.snapshot(),
                      gravity: env.get("gravity"),
                    };
                  },
                  restore(data) {
                    Object.assign(state, data.state);
                    store.restore(data.voxels);
                    for (let i = 0; i < 3; i++)
                      env.get("gravity")[i] = data.gravity[i];
                  },
                };
              });
            },
            {
              trusted: true,
              grants: ["simulation", "render", "input", "workers"],
            },
          );
          window.a = simctx.simulations.create(
            "sim_test:a",
            "sim_test:World",
            { gravity: [0, -10, 0], color: 0xff0000 },
            { tickRate: 10 },
          );
          window.b = simctx.simulations.create(
            "sim_test:b",
            "sim_test:World",
            { gravity: [10, 0, 0], color: 0x0000ff },
            { tickRate: 20 },
          );
          VoxelRuntime.simulations.advance(0.1);
          const p1 = a.get("state").position.slice(),
            p2 = b.get("state").position.slice();
          a.pause();
          VoxelRuntime.simulations.advance(0.1);
          const frozen = a.get("state").position[1] === p1[1];
          a.resume();
          b.command({ action: "gravity", value: [0, 0, -20] });
          return {
            denied,
            p1,
            p2,
            frozen,
            ticks: [a.info().ticks, b.info().ticks],
            nativeGravity: Physics.GRAVITY,
            high: a.get("voxels").get(0, 1024, 0),
            worlds: VoxelRuntime.discover().simulations.length,
          };
        });
        assert.equal(result.denied, true);
        assert.deepEqual(result.p1, [0, -0.1, 0]);
        assert.deepEqual(result.p2, [0.1, 0, 0]);
        assert.equal(result.frozen, true);
        assert.deepEqual(result.ticks, [1, 4]);
        assert.equal(result.nativeGravity, 32);
        assert.equal(result.high, 42);
        assert.equal(result.worlds, 2);
      },
    );
    await t.test(
      "independent actual WebGL scenes and render-state recovery",
      async () => {
        const r = await page.evaluate(() => {
          const renderer = Game.renderer,
            target = new THREE.WebGLRenderTarget(32, 32),
            old = new THREE.WebGLRenderTarget(16, 16),
            camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
          camera.position.z = 4;
          renderer.setRenderTarget(old);
          renderer.setViewport(1, 2, 8, 9);
          renderer.setScissor(2, 3, 5, 6);
          renderer.setScissorTest(true);
          renderer.autoClear = false;
          const pixels = [];
          for (const world of [a, b]) {
            world.render({ camera, target });
            const bytes = new Uint8Array(32 * 32 * 4);
            renderer.readRenderTargetPixels(target, 0, 0, 32, 32, bytes);
            pixels.push(Array.from(bytes.slice(0, 4)));
          }
          const restored =
            renderer.getRenderTarget() === old &&
            renderer
              .getViewport(new THREE.Vector4())
              .equals(new THREE.Vector4(1, 2, 8, 9)) &&
            renderer.getScissorTest() &&
            !renderer.autoClear;
          renderer.setRenderTarget(null);
          renderer.setScissorTest(false);
          renderer.autoClear = true;
          target.dispose();
          old.dispose();
          return { pixels, restored };
        });
        assert.equal(r.restored, true);
        assert.ok(r.pixels[0][0] > 200 && r.pixels[0][2] < 30);
        assert.ok(r.pixels[1][2] > 200 && r.pixels[1][0] < 30);
      },
    );
    await t.test(
      "foreground replaces vanilla simulation without replacing its state",
      async () => {
        const r = await page.evaluate(() => {
          a.focus();
          const native = [
              player.x,
              player.y,
              player.z,
              Scheduler.tick,
              Game.mode,
            ],
            prev = a.get("state").position.slice();
          Player.handleKey("KeyG");
          Game.paused = false;
          Events.emit("keypress", "KeyE");
          if (Screens.isOpen())
            throw Error("Native inventory stole custom-game input");
          Game.loop(performance.now() + 100);
          Game.paused = true;
          const untouched =
            JSON.stringify(native) ===
            JSON.stringify([
              player.x,
              player.y,
              player.z,
              Scheduler.tick,
              Game.mode,
            ]);
          const advanced = a.get("state").position[1] < prev[1],
            focused = VoxelRuntime.simulations.exclusive();
          a.release();
          return {
            untouched,
            advanced,
            focused,
            released: !VoxelRuntime.simulations.exclusive(),
          };
        });
        assert.deepEqual(r, {
          untouched: true,
          advanced: true,
          focused: true,
          released: true,
        });
      },
    );
    await t.test(
      "central-pool jobs have per-instance invalidation and owner guards",
      async () => {
        const r = await page.evaluate(async () => {
          const jobs = a.get("jobs"),
            good = await jobs.submit("sim_test.job", {
              payload: { value: 17 },
              forceFallback: true,
            }).promise;
          const bad = jobs.submit("sim_test.job", {
            payload: { value: 99 },
            forceFallback: true,
          });
          jobs.invalidate();
          let cancelled = false;
          try {
            await bad.promise;
          } catch (e) {
            cancelled = true;
          }
          let denied = false;
          await VoxelRuntime.mods.load(
            { id: "sim_other", version: "1.0.0", permissions: ["simulation"] },
            (ctx) => {
              try {
                ctx.simulations.get("sim_test:a");
              } catch (e) {
                denied = true;
              }
            },
            { trusted: true, grants: ["simulation"] },
          );
          await VoxelRuntime.mods.unload("sim_other");
          return { value: good.value, cancelled, denied };
        });
        assert.deepEqual(r, { value: 17, cancelled: true, denied: true });
      },
    );
    await t.test(
      "real save/load restores both worlds and revokes old handles",
      async () => {
        const r = await page.evaluate(() => {
          a.focus();
          window.saved = Save.serialize();
          Save.validate(saved);
          const before = JSON.stringify(a.get("state")),
            old = a;
          Game.start(saved.seed, saved);
          Game.paused = true;
          Game.ready = true;
          window.a = simctx.simulations.get("sim_test:a");
          window.b = simctx.simulations.get("sim_test:b");
          let revoked = false;
          try {
            old.info();
          } catch (e) {
            revoked = true;
          }
          const roundtrip = JSON.stringify(a.get("state")) === before,
            focused = a.info().focused;
          a.release();
          const legacy = JSON.parse(JSON.stringify(saved));
          delete legacy.runtime.simulations;
          Save.validate(legacy);
          const malformed = JSON.parse(JSON.stringify(saved));
          malformed.runtime.simulations[0].version = "99.0.0";
          let rejected = false;
          try {
            Save.validate(malformed);
          } catch (e) {
            rejected = true;
          }
          return {
            roundtrip,
            revoked,
            focused,
            rejected,
            high: a.get("voxels").get(0, 1024, 0),
            count: simctx.simulations.list().length,
          };
        });
        assert.deepEqual(r, {
          roundtrip: true,
          revoked: true,
          focused: true,
          rejected: true,
          high: 42,
          count: 2,
        });
      },
    );
    await t.test(
      "fault isolation, bounded catch-up, disposal, rollback and unload",
      async () => {
        const r = await page.evaluate(async () => {
          simctx.simulations.register("sim_test:Bad", () => ({
            update() {
              throw Error("deliberate isolated fault");
            },
          }));
          const bad = simctx.simulations.create(
            "sim_test:bad",
            "sim_test:Bad",
            {},
            { persistent: false },
          );
          const before = b.info().elapsed;
          VoxelRuntime.simulations.advance(5);
          const isolated =
            bad.info().status === "faulted" &&
            b.info().elapsed > before &&
            b.info().droppedTime > 4;
          const target = new THREE.WebGLRenderTarget(8, 8),
            camera = new THREE.PerspectiveCamera();
          simctx.simulations.register("sim_test:BadRender", (env) => {
            env.scene;
            return {
              render() {
                Game.renderer.setClearColor(0xff00ff);
                throw Error("deliberate GPU callback fault");
              },
            };
          });
          const broken = simctx.simulations.create(
            "sim_test:broken",
            "sim_test:BadRender",
            {},
            { persistent: false },
          );
          const old = Game.renderer.getClearColor(new THREE.Color()).getHex();
          let threw = false;
          try {
            broken.render({ camera, target });
          } catch (e) {
            threw = true;
          }
          const restored =
            Game.renderer.getClearColor(new THREE.Color()).getHex() === old;
          target.dispose();
          a.focus();
          const count = simctx.simulations.list().length;
          let rollback = false;
          try {
            VoxelRuntime.simulations.restore([
              { ...saved.runtime.simulations[0], state: {} },
            ]);
          } catch (e) {
            rollback =
              simctx.simulations.list().length === count && a.info().focused;
          }
          let protectedState = false;
          try {
            await VoxelRuntime.mods.unload("sim_test");
          } catch (e) {
            protectedState = /discardState/.test(e.message);
          }
          const oldHandle = a;
          await VoxelRuntime.mods.unload("sim_test", { discardState: true });
          let revoked = false;
          try {
            oldHandle.info();
          } catch (e) {
            revoked = true;
          }
          return {
            isolated,
            threw,
            restored,
            rollback,
            protectedState,
            revoked,
            empty:
              VoxelRuntime.simulations.records.size === 0 &&
              VoxelRuntime.simulations.providers.size === 0,
            cleanup: cleanupCount >= 5,
          };
        });
        for (const [k, v] of Object.entries(r)) assert.equal(v, true, k);
      },
    );
    await t.test(
      "packaged Simulation Lab uses the real importer and renders two live worlds",
      async () => {
        const bytes =
          await require("../tools/package-simulation-lab.cjs").build();
        const r = await page.evaluate(async (base64) => {
          const data = Uint8Array.from(atob(base64), (v) => v.charCodeAt(0));
          await ModPackages.ready;
          await ModPackages.install(new File([data], "simulation-lab.zip"), {
            session: true,
          });
          const inert = !VoxelRuntime.mods.records.has("simulation_lab");
          await ModPackages.enable(
            await ModPackages.prepare("simulation_lab"),
            { trusted: true },
          );
          const ctx = VoxelRuntime.mods.records.get("simulation_lab").context;
          const a = ctx.simulations.get("simulation_lab:a"),
            b = ctx.simulations.get("simulation_lab:b"),
            split = ctx.simulations.get("simulation_lab:split");
          VoxelRuntime.simulations.advance(0.2);
          const before = a.info().ticks;
          b.pause();
          VoxelRuntime.simulations.advance(0.1);
          const independent = a.info().ticks > before && b.info().ticks === 4;
          const size = Game.renderer.getSize(new THREE.Vector2()),
            target = new THREE.WebGLRenderTarget(size.x, size.y),
            camera = new THREE.PerspectiveCamera();
          split.render({ camera, target });
          const pixel = [];
          for (const x of [0.25, 0.75]) {
            const out = new Uint8Array(4);
            Game.renderer.readRenderTargetPixels(
              target,
              Math.floor(size.x * x),
              Math.floor(size.y * 0.15),
              1,
              1,
              out,
            );
            pixel.push(Array.from(out));
          }
          target.dispose();
          const save = Save.serialize();
          Save.validate(save);
          const clocks = [a.info().ticks, b.info().ticks];
          Game.start(save.seed, save);
          Game.paused = true;
          Game.ready = true;
          const restored =
            ctx.simulations.list().length === 3 &&
            ctx.simulations.get("simulation_lab:a").info().ticks ===
              clocks[0] &&
            ctx.simulations.get("simulation_lab:b").info().ticks === clocks[1];
          await ModPackages.disable("simulation_lab", { discardState: true });
          return {
            inert,
            independent,
            restored,
            distinct: JSON.stringify(pixel[0]) !== JSON.stringify(pixel[1]),
            removed: !document.querySelector(
              '[data-runtime-owner="simulation_lab"]',
            ),
          };
        }, bytes.toString("base64"));
        assert.deepEqual(r, {
          inert: true,
          independent: true,
          restored: true,
          distinct: true,
          removed: true,
        });
      },
    );
    await t.test(
      "downloaded ZIP imports and enables through real Mods controls",
      async () => {
        await page.evaluate(async () => {
          await ModPackages.store.remove("simulation_lab");
          document.getElementById("loading").classList.add("hidden");
          Game.pause();
        });
        await page.locator("#btn-mods").click();
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          page.locator("#mods-simulation-lab").click(),
        ]);
        assert.equal(
          download.suggestedFilename(),
          "voxelcraft-simulation-lab-1.0.1.zip",
        );
        const filename = await download.path();
        const zip = await require("jszip").loadAsync(fs.readFileSync(filename));
        const expected = require("../tools/package-simulation-lab.cjs").files();
        for (const [name, text] of Object.entries(expected))
          assert.equal(await zip.file(name).async("string"), text, name);
        assert.equal(
          await page.evaluate(() =>
            VoxelRuntime.mods.records.has("simulation_lab"),
          ),
          false,
        );
        await page.locator("#mods-file").setInputFiles(filename);
        await page.waitForFunction(() => !ModUI.busy);
        assert.equal(
          await page.evaluate(() =>
            VoxelRuntime.mods.records.has("simulation_lab"),
          ),
          false,
        );
        const card = page.locator('[data-mod-id="simulation_lab"]');
        await card.getByRole("button", { name: "Review & enable" }).click();
        await page.waitForFunction(() => !ModUI.busy);
        await page.locator("#mods-confirm-trust").check();
        await page.locator("#mods-approve").click();
        await page.waitForFunction(() => !ModUI.busy);
        assert.equal(
          await page.evaluate(
            () => VoxelRuntime.mods.records.get("simulation_lab")?.status,
          ),
          "active",
        );
        assert.equal(
          await page.evaluate(
            () =>
              VoxelRuntime.mods.records
                .get("simulation_lab")
                .context.simulations.list().length,
          ),
          3,
        );
        // Unlike the previous import-only test, exercise the actual gameplay
        // lifecycle. The mod must never cover the launcher or native menus.
        const hud = page.locator(
          '[data-runtime-owner="simulation_lab"] section',
        );
        assert.equal(
          await page.evaluate(
            () =>
              document.querySelector('[data-runtime-owner="simulation_lab"]')
                .parentElement.id,
          ),
          "app",
        );
        assert.equal(await hud.isVisible(), false, "hidden while Mods is open");
        await page.locator("#mods-close").click();
        await page.evaluate(() => Game.resume());
        await hud.waitFor({ state: "visible" });
        await page.keyboard.press("KeyJ");
        assert.equal(
          await page.evaluate(() => VoxelRuntime.simulations.exclusive()),
          true,
        );
        await page.keyboard.press("KeyO");
        assert.equal(
          await page.evaluate(() => VoxelRuntime.simulations.exclusive()),
          false,
        );
        await page.keyboard.press("KeyJ");
        await page.evaluate(() => Game.pause());
        await hud.waitFor({ state: "hidden" });
        await page.evaluate(() => Game.resume());
        await hud.waitFor({ state: "visible" });
        await page.evaluate(() => Game.stop());
        await hud.waitFor({ state: "hidden" });
        assert.equal(
          await page.evaluate(() => VoxelRuntime.simulations.records.size),
          0,
        );
        await page.locator("#btn-title-mods").click();
        await card
          .getByRole("button", { name: "Disable", exact: true })
          .click();
        await page.waitForFunction(() => !ModUI.busy);
        await page.locator("#mods-discard").check();
        await page.locator("#mods-approve").click();
        await page.waitForFunction(() => !ModUI.busy);
        assert.equal(
          await page.evaluate(() =>
            VoxelRuntime.mods.records.has("simulation_lab"),
          ),
          false,
        );
        await card.getByRole("button", { name: "Review & enable" }).click();
        await page.waitForFunction(() => !ModUI.busy);
        await page.locator("#mods-confirm-trust").check();
        await page.locator("#mods-approve").click();
        await page.waitForFunction(() => !ModUI.busy);
        await page.locator("#mods-close").click();
        assert.equal(
          await hud.isVisible(),
          false,
          "enabling at title does not show gameplay UI",
        );
        assert.equal(
          await page.evaluate(() => VoxelRuntime.simulations.records.size),
          0,
        );
        await page.evaluate(async () =>
          ModPackages.disable("simulation_lab", { discardState: true }),
        );
        assert.equal(
          await hud.count(),
          0,
          "unload removes scoped UI and observer",
        );
      },
    );
    await t.test(
      "incomplete packages and unavailable capabilities have actionable import errors",
      async () => {
        const errors = await page.evaluate(() => {
          const base = {
            format: "voxelcraft-mod",
            formatVersion: 1,
            id: "bad_import",
            name: "Incomplete",
            version: "1.0.0",
            engine: "^1.0.0",
            permissions: [],
          };
          const messages = [];
          try {
            ModArchive.manifest(
              { ...base, main: "main.js" },
              new Map([["mod.json", new Uint8Array()]]),
            );
          } catch (e) {
            messages.push(e.message);
          }
          try {
            ModArchive.manifest(
              { ...base, permissions: ["future_simulation"] },
              new Map([["main.js", new Uint8Array()]]),
            );
          } catch (e) {
            messages.push(e.message);
          }
          return messages;
        });
        assert.match(errors[0], /main.js.*ZIP is incomplete/);
        assert.match(
          errors[1],
          /future_simulation.*newer VoxelCraft game build/,
        );
        assert.equal(
          fs.existsSync(path.join(__dirname, "../mods/cubic-planet/mod.json")),
          false,
        );
        assert.equal(
          fs.existsSync(
            path.join(__dirname, "../mods/cubic-planet/mod.draft.json"),
          ),
          true,
        );
      },
    );
    assert.deepEqual(errors, []);
  },
);
