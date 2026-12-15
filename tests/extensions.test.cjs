const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { createServer } = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const { chromium } = require("playwright-core"),
  mod = require("@sparticuz/chromium"),
  binary = mod.default || mod;
const root = path.resolve(__dirname, "..");
test("multi-language extension foundation", { timeout: 180000 }, async (t) => {
  const server = createServer((req, res) => {
    if (req.url.includes("isolated=1")) {
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
      res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    }
    const p = path.join(root, decodeURIComponent(req.url.split("?")[0]));
    if (
      !p.startsWith(root + path.sep) ||
      !fs.existsSync(p) ||
      !fs.statSync(p).isFile()
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader(
      "Content-Type",
      p.endsWith(".wasm")
        ? "application/wasm"
        : p.endsWith(".mjs")
          ? "text/javascript"
          : p.endsWith(".json")
            ? "application/json"
            : "text/html",
    );
    res.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => server.close(r)));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || (await binary.executablePath()),
    args: binary.args.filter((a) => a !== "--disable-web-security"),
    headless: true,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.route("https://cdnjs.cloudflare.com/**", (r) =>
    r.fulfill({
      path: require.resolve(
        r.request().url().includes("three.js")
          ? "three/build/three.min.js"
          : "jszip/dist/jszip.min.js",
      ),
      contentType: "application/javascript", headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  );
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  await page.waitForFunction(
    () => window.VoxelRuntime?.extensions && Avatar.root,
  );
  await page.evaluate(async () => {
    window.extManifest = await fetch(
      "/examples/wasm-compute/extension.json",
    ).then((r) => r.json());
    window.extBinary = await fetch("/examples/wasm-compute/compute.wasm").then(
      (r) => r.arrayBuffer(),
    );
    window.extAssets = { "compute.wasm": extBinary };
  });
  await t.test(
    "manifest, trust, modules, capabilities and versions reject before execution",
    async () => {
      const r = await page.evaluate(async () => {
        const m = VoxelRuntime.extensions;
        let count = 0;
        for (const patch of [
          { formatVersion: 2 },
          { api: "^9.0.0" },
          { entry: "../bad.wasm" },
          { runtime: "python" },
          { resources: { memoryPages: 999999 } },
          { capabilities: ["*"] },
          { execution: { thread: "bad" } },
          { modules: ["compute.wasm"] },
          { requiredFeatures: ["pthreads"] },
        ]) {
          try {
            await m.load(
              { ...extManifest, ...patch },
              {
                trusted: true,
                grants: extManifest.capabilities,
                assets: extAssets,
              },
            );
          } catch {
            count++;
          }
        }
        let untrusted = false,
          missing = false;
        try {
          await m.load(extManifest, { assets: extAssets });
        } catch {
          untrusted = true;
        }
        try {
          await m.load(extManifest, {
            trusted: true,
            grants: [],
            assets: extAssets,
          });
        } catch {
          missing = true;
        }
        return {
          count,
          untrusted,
          missing,
          records: m.records.size,
          mods: VoxelRuntime.mods.records.size,
        };
      });
      assert.deepEqual(r, {
        count: 9,
        untrusted: true,
        missing: true,
        records: 0,
        mods: 0,
      });
    },
  );
  await t.test(
    "real precompiled C++ initializes in a worker; scalar and binary compute, transfers and memory work",
    async () => {
      const r = await page.evaluate(async () => {
        window.example = await (
          await import("/examples/wasm-compute/demo.mjs")
        ).installComputeExample();
        const input = new Uint8Array([0, 1, 1, 2, 2, 2, 255]);
        const { counts, signals } = await example.histogram(input),
          answer = await example.extension.call("add", [19, 23]);
        const meta = example.extension.snapshot();
        return {
          answer: answer.value,
          counts: [counts[0], counts[1], counts[2], counts[255]],
          signals,
          inputBytes: input.byteLength,
          execution: meta.execution,
          worker: meta.worker.active,
          memory: meta.memoryBytes,
          resources: meta.resources.count,
        };
      });
      assert.equal(r.answer, 42);
      assert.deepEqual(r.counts, [1, 2, 3, 1]);
      assert.deepEqual(r.signals, [{ code: 1, value: 7 }]);
      assert.equal(r.inputBytes, 7);
      assert.equal(r.execution, "worker");
      assert.equal(r.worker, 1);
      assert.ok(r.memory > 0);
      assert.equal(r.resources, 0);
    },
  );
  await t.test(
    "C++ command uses existing world API; generic bridge bounds/capabilities and batching",
    async () => {
      const r = await page.evaluate(async () => {
        const result = await example.inspectWorld(),
          d = await example.extension.bridge.request({
            method: "core.discover",
          });
        const batch = await example.extension.bridge.batch([
          { method: "core.mod.info" },
          { method: "core.entities.list" },
          { method: "core.nope" },
        ]);
        let oversized = false;
        try {
          await example.extension.bridge.batch(
            Array(129).fill({ method: "core.mod.info" }),
          );
        } catch {
          oversized = true;
        }
        return {
          world: result.bridge,
          hasWorld: d.endpoints.some((e) => e.name === "core.world.read"),
          batch,
          oversized,
        };
      });
      assert.equal(r.world[0].ok, true);
      assert.deepEqual(r.world[0].value.blocks, [null]);
      assert.equal(r.hasWorld, true);
      assert.equal(r.batch[0].value.id, "cpp_compute");
      assert.equal(r.batch[1].ok, false);
      assert.equal(r.batch[2].ok, false);
      assert.equal(r.oversized, true);
    },
  );
  await t.test(
    "worker computation gives main event loop opportunities; cancellation revokes work and permits reload",
    async () => {
      const r = await page.evaluate(async () => {
        let ticks = 0;
        const timer = setInterval(() => ticks++, 1),
          job = example.extension.submit({
            export: "checksum",
            args: [1000000000],
          });
        await new Promise((r) => setTimeout(r, 35));
        const cancelled = job.cancel();
        let rejected = false;
        try {
          await job.promise;
        } catch {
          rejected = true;
        }
        clearInterval(timer);
        const state = example.extension.snapshot().status;
        await example.unload();
        return {
          ticks,
          cancelled,
          rejected,
          state,
          records: VoxelRuntime.extensions.records.size,
          resources: VoxelRuntime.extensions.resources.snapshot(),
          mods: VoxelRuntime.mods.records.size,
        };
      });
      assert.ok(r.ticks >= 2, JSON.stringify(r));
      assert.equal(r.cancelled, true);
      assert.equal(r.rejected, true);
      assert.equal(r.state, "faulted");
      assert.equal(r.records, 0);
      assert.equal(r.resources.bytes, 0);
      assert.equal(r.mods, 0);
    },
  );
  await t.test(
    "raw imports, main explicit execution, traps, malformed modules and rollback",
    async () => {
      const r = await page.evaluate(async () => {
        const manager = VoxelRuntime.extensions,
          manifest = {
            ...extManifest,
            id: "main_math",
            execution: { thread: "main" },
          };
        const session = await manager.load(manifest, {
          trusted: true,
          grants: manifest.capabilities,
          assets: extAssets,
        });
        const value = (await session.call("add", [8, 9])).value;
        let failed = false;
        try {
          await session.call("missing_export");
        } catch {
          failed = true;
        }
        const faulted = session.snapshot().status === "faulted";
        await session.unload();
        let corrupt = false;
        try {
          await manager.load(
            { ...extManifest, id: "corrupt" },
            {
              trusted: true,
              grants: extManifest.capabilities,
              assets: { "compute.wasm": new Uint8Array([1, 2, 3, 4]) },
            },
          );
        } catch {
          corrupt = true;
        }
        return {
          value,
          failed,
          faulted,
          corrupt,
          records: manager.records.size,
          resources: manager.resources.snapshot().bytes,
        };
      });
      assert.deepEqual(r, {
        value: 17,
        failed: true,
        faulted: true,
        corrupt: true,
        records: 0,
        resources: 0,
      });
    },
  );
  await t.test(
    "resource leases prevent cross-owner transfer, dependencies pin providers, unload revokes retained APIs",
    async () => {
      const r = await page.evaluate(async () => {
        const manager = VoxelRuntime.extensions;
        const load = (id, dependencies = {}) =>
          manager.load(
            { ...extManifest, id, dependencies, execution: { thread: "main" } },
            {
              trusted: true,
              grants: extManifest.capabilities,
              assets: extAssets,
            },
          );
        const a = await load("provider"),
          b = await load("consumer", { provider: "^1.0.0" });
        const id = a.buffers.create(new Uint8Array([4, 5, 6]));
        b.buffers.retain(id);
        let foreign = false,
          pinned = false;
        try {
          b.submit({
            export: "add",
            args: [1, 2],
            buffers: [{ resource: id }],
          });
        } catch {
          foreign = true;
        }
        try {
          await a.unload();
        } catch {
          pinned = true;
        }
        const copy = b.buffers.copy(id);
        a.buffers.release(id);
        const survives = b.buffers.copy(id).length === 3;
        b.buffers.release(id);
        await b.unload();
        await a.unload();
        let revoked = false;
        try {
          a.buffers.copy(id);
        } catch {
          revoked = true;
        }
        let bridgeRevoked = false;
        try {
          await a.bridge.request({ method: "core.mod.info" });
        } catch {
          bridgeRevoked = true;
        }
        return {
          foreign,
          pinned,
          survives,
          copy: [...copy],
          revoked,
          bridgeRevoked,
          ledger: manager.resources.snapshot(),
        };
      });
      assert.equal(r.foreign, true);
      assert.equal(r.pinned, true);
      assert.equal(r.survives, true);
      assert.deepEqual(r.copy, [4, 5, 6]);
      assert.equal(r.revoked, true);
      assert.equal(r.bridgeRevoked, true);
      assert.deepEqual(r.ledger, { owners: 0, resources: 0, bytes: 0 });
    },
  );
  await t.test(
    "generic adapter registration and JavaScript coordinator reuse existing entities/components/render/physics/events",
    async () => {
      const r = await page.evaluate(async () => {
        const rt = VoxelRuntime,
          manager = rt.extensions;
        let disposed = 0;
        const off = manager.registerAdapter("test-language", {
          detect: () => ({ supported: true, worker: false }),
          async create(env) {
            env.ctx.classes.component(env.ctx.id + ":Motion", {
              advance() {
                this.x++;
                return this.x;
              },
            });
            const Entity = env.ctx.classes.get("engine:RuntimeEntity");
            env.ctx.classes.register(
              env.ctx.id + ":Actor",
              class extends Entity {
                constructor(data) {
                  super(data);
                  this.mesh = new THREE.Mesh(
                    new THREE.BoxGeometry(0.5, 0.5, 0.5),
                    new THREE.MeshBasicMaterial(),
                  );
                }
              },
              { components: [env.ctx.id + ":Motion"] },
            );
            return {
              execute: (r) => ({ value: r.args[0] * 2 }),
              dispose() {
                disposed++;
              },
            };
          },
        });
        const caps = [
          "resources",
          "entities",
          "classes",
          "render",
          "physics",
          "events",
          "bindings",
          "systems",
          "dimensions",
        ];
        const session = await manager.load(
          {
            ...extManifest,
            id: "generic",
            runtime: "test-language",
            execution: { thread: "main" },
            entry: "factory.js",
            requiredModules: [],
            capabilities: caps,
          },
          {
            trusted: true,
            grants: caps,
            assets: { "factory.js": "// host-supplied adapter" },
          },
        );
        const result = (await session.call("double", [21])).value;
        const actor = await session.bridge.request({
          method: "core.entities.spawn",
          params: { classId: "generic:Actor", data: { x: 0, y: 80, z: 0 } },
        });
        const count = (
          await session.bridge.request({ method: "core.entities.list" })
        ).length;
        await session.bridge.request({
          method: "core.physics.move",
          params: { id: actor.id, dx: 1, dy: 0, dz: 0 },
        });
        await session.bridge.request({
          method: "core.events.subscribe",
          params: { name: "generic:ping" },
        });
        await session.bridge.request({
          method: "core.events.emit",
          params: { name: "generic:ping", data: { answer: 42 } },
        });
        const events = await session.bridge.request({
          method: "core.events.poll",
        });
        let inUse = false;
        try {
          off();
        } catch {
          inUse = true;
        }
        await session.unload();
        off();
        return {
          result,
          count,
          events,
          inUse,
          disposed,
          objects: rt.objects.records.size,
          component: !!rt.classes.get("generic:Motion"),
        };
      });
      assert.equal(r.result, 42);
      assert.equal(r.count, 1);
      assert.equal(r.events[0].name, "generic:ping");
      assert.equal(r.inUse, true);
      assert.equal(r.disposed, 1);
      assert.equal(r.objects, 0);
      assert.equal(r.component, false);
    },
  );
  await t.test(
    "worker-denied fallback is explicit; threading detection is conservative",
    async () => {
      const r = await page.evaluate(async () => {
        const WorkerOriginal = window.Worker;
        let rejected = false,
          value;
        window.Worker = undefined;
        try {
          try {
            await VoxelRuntime.extensions.load(
              { ...extManifest, id: "no_worker" },
              {
                trusted: true,
                grants: extManifest.capabilities,
                assets: extAssets,
              },
            );
          } catch {
            rejected = true;
          }
          const s = await VoxelRuntime.extensions.load(
            {
              ...extManifest,
              id: "fallback",
              execution: { thread: "auto", fallback: "main" },
            },
            {
              trusted: true,
              grants: extManifest.capabilities,
              assets: extAssets,
            },
          );
          value = (await s.call("add", [20, 22])).value;
          await s.unload();
        } finally {
          window.Worker = WorkerOriginal;
        }
        return {
          rejected,
          value,
          pthreads: VoxelRuntime.extensions.capabilities().pthreads,
          shared: VoxelRuntime.extensions.capabilities().sharedMemory,
        };
      });
      assert.equal(r.rejected, true);
      assert.equal(r.value, 42);
      assert.equal(r.pthreads, false);
      assert.equal(r.shared, false);
    },
  );
  await t.test(
    "modular ES6 glue, async exports, growing heap and shutdown run on main and worker",
    async () => {
      const fixture = fs.readFileSync(
        path.join(__dirname, "fixtures/modular-wasm.mjs"),
        "utf8",
      );
      const r = await page.evaluate(async (fixture) => {
        const out = [];
        for (const thread of ["main", "worker"]) {
          const m = {
            ...extManifest,
            id: "glue_" + thread,
            entry: "factory.mjs",
            modules: ["compute.wasm"],
            runtimeOptions: { format: "emscripten", binary: "compute.wasm" },
            execution: { thread },
          };
          const s = await VoxelRuntime.extensions.load(m, {
            trusted: true,
            grants: m.capabilities,
            assets: { ...extAssets, "factory.mjs": fixture },
          });
          const answer = (await s.call("async_add", [40, 2])).value;
          const memory = (await s.call("grow", [2])).memoryBytes;
          const world = (await s.call("inspect_world")).bridge[0].ok;
          await s.unload();
          out.push({ answer, memory, world });
        }
        return { out, shutdown: globalThis.fixtureShutdown };
      }, fixture);
      assert.equal(r.shutdown, 1);
      for (const row of r.out) {
        assert.equal(row.answer, 42);
        assert.ok(row.memory >= 262144);
        assert.equal(row.world, true);
      }
    },
  );
  await t.test(
    "traps, memory limits, worker-constructor denial, async init failure and hung disposal leave no owners",
    async () => {
      const r = await page.evaluate(async () => {
        const manager = VoxelRuntime.extensions;
        let trapped = false,
          memory = false,
          denied = false,
          cleaned = 0;
        for (const [id, name, args] of [
          ["trap_test", "trap", []],
          ["memory_test", "grow", [2]],
        ]) {
          const m = {
            ...extManifest,
            id,
            resources: { ...extManifest.resources, memoryPages: 3 },
            runtimeOptions: { initialPages: 2 },
          };
          const s = await manager.load(m, {
            trusted: true,
            grants: m.capabilities,
            assets: extAssets,
          });
          try {
            await s.call(name, args);
          } catch {
            if (id === "trap_test") trapped = true;
            else memory = true;
          }
          await s.unload();
        }
        const Native = window.Worker;
        window.Worker = function () {
          throw Error("Workers blocked by host policy");
        };
        try {
          await manager.load(
            { ...extManifest, id: "blocked_constructor" },
            {
              trusted: true,
              grants: extManifest.capabilities,
              assets: extAssets,
            },
          );
        } catch {
          denied = true;
        } finally {
          window.Worker = Native;
        }
        const remove = manager.registerAdapter("failure-test", {
          detect: () => ({ supported: true, worker: false }),
          async create(env) {
            env.own(() => cleaned++);
            await new Promise((r) => setTimeout(r, 5));
            throw Error("Expected initialization failure");
          },
        });
        let failed = false;
        try {
          await manager.load(
            {
              ...extManifest,
              id: "init_failure",
              runtime: "failure-test",
              execution: { thread: "main" },
            },
            {
              trusted: true,
              grants: extManifest.capabilities,
              assets: extAssets,
            },
          );
        } catch {
          failed = true;
        }
        remove();
        const hang = await manager.load(
          {
            ...extManifest,
            id: "hung_dispose",
            runtime: "javascript",
            execution: { thread: "main" },
          },
          {
            trusted: true,
            grants: extManifest.capabilities,
            assets: extAssets,
            factory: async () => ({
              execute: () => ({ value: 42 }),
              dispose: () => new Promise(() => {}),
            }),
          },
        );
        await hang.unload();
        return {
          trapped,
          memory,
          denied,
          failed,
          cleaned,
          owners: manager.resources.snapshot().owners,
          records: manager.records.size,
          mods: VoxelRuntime.mods.records.size,
        };
      });
      assert.deepEqual(r, {
        trapped: true,
        memory: true,
        denied: true,
        failed: true,
        cleaned: 1,
        owners: 0,
        records: 0,
        mods: 0,
      });
    },
  );
  await t.test(
    "deadlines, stale-world commands, direct mod unloading and pagehide suspend revoke sessions",
    async () => {
      const r = await page.evaluate(async () => {
        const manager = VoxelRuntime.extensions;
        let timed = false,
          stale = false;
        const s = await manager.load(
          { ...extManifest, id: "deadline" },
          {
            trusted: true,
            grants: extManifest.capabilities,
            assets: extAssets,
          },
        );
        try {
          await s.call("checksum", [4000000000], { timeout: 10 });
        } catch {
          timed = true;
        }
        await s.unload();
        const lazy = await manager.load(
          {
            ...extManifest,
            id: "stale",
            runtime: "javascript",
            execution: { thread: "main" },
          },
          {
            trusted: true,
            grants: extManifest.capabilities,
            assets: extAssets,
            factory: async () => ({
              execute: async () => {
                await new Promise((r) => setTimeout(r, 20));
                return { commands: [{ method: "core.mod.info" }] };
              },
              dispose() {},
            }),
          },
        );
        const job = lazy.call("work");
        await new Promise((r) => setTimeout(r, 5));
        world.epoch = (world.epoch || 0) + 1;
        try {
          await job;
        } catch {
          stale = true;
        }
        await VoxelRuntime.mods.unload("stale");
        const suspend = await manager.load(
          { ...extManifest, id: "suspend" },
          {
            trusted: true,
            grants: extManifest.capabilities,
            assets: extAssets,
          },
        );
        manager.suspend();
        const stopped = suspend.snapshot().worker.mode === "stopped";
        await suspend.unload();
        return { timed, stale, stopped, records: manager.records.size };
      });
      assert.deepEqual(r, {
        timed: true,
        stale: true,
        stopped: true,
        records: 0,
      });
    },
  );
  await t.test(
    "mobile feature denial and isolated shared buffer leases are handled without enabling pthreads",
    async () => {
      const mobile = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      const p = await mobile.newPage();
      await p.route("https://cdnjs.cloudflare.com/**", (r) =>
        r.fulfill({
          path: require.resolve(
            r.request().url().includes("three.js")
              ? "three/build/three.min.js"
              : "jszip/dist/jszip.min.js",
          ),
          contentType: "application/javascript",
          headers: { 'Access-Control-Allow-Origin': '*', "Cross-Origin-Resource-Policy": "cross-origin" },
        }),
      );
      await p.goto(
        `http://127.0.0.1:${server.address().port}/index.html?isolated=1`,
        { waitUntil: "domcontentloaded", timeout: 60000 },
      );
      await p.bringToFront();
      await p.waitForFunction(
        () => Avatar.root && VoxelRuntime.extensions,
        null,
        { polling: 100, timeout: 60000 },
      );
      const r = await p.evaluate(async () => {
        const manager = VoxelRuntime.extensions,
          m = await fetch("/examples/wasm-compute/extension.json").then((r) =>
            r.json(),
          ),
          wasm = await fetch("/examples/wasm-compute/compute.wasm").then((r) =>
            r.arrayBuffer(),
          );
        const s = await manager.load(m, {
          trusted: true,
          grants: m.capabilities,
          assets: { "compute.wasm": wasm },
        });
        const isolated = crossOriginIsolated,
          id = s.buffers.create(64, { shared: true }),
          shared = s.buffers.shared(id) instanceof SharedArrayBuffer;
        let cannotMove = false;
        try {
          s.submit({
            export: "add",
            args: [1, 2],
            buffers: [{ resource: id }],
          });
        } catch {
          cannotMove = true;
        }
        const value = (await s.call("add", [1, 2])).value;
        s.buffers.release(id);
        await s.unload();
        const native = globalThis.WebAssembly;
        globalThis.WebAssembly = undefined;
        let missing = false;
        try {
          await manager.load(m, {
            trusted: true,
            grants: m.capabilities,
            assets: { "compute.wasm": wasm },
          });
        } catch {
          missing = true;
        } finally {
          globalThis.WebAssembly = native;
        }
        EngineWorkers.shutdown();
        return {
          isolated,
          shared,
          cannotMove,
          value,
          missing,
          workers: manager.limits.workers,
          pthreads: manager.capabilities().pthreads,
        };
      });
      await mobile.close();
      assert.deepEqual(r, {
        isolated: true,
        shared: true,
        cannotMove: true,
        value: 3,
        missing: true,
        workers: 1,
        pthreads: false,
      });
    },
  );
  await t.test(
    "ZIP example uses existing importer, actual chunk snapshot and cascading native cleanup",
    async () => {
      const {
        packageExample,
      } = require("../tools/package-extension-example.cjs");
      fs.mkdirSync(path.join(root, "releases"), { recursive: true });
      fs.writeFileSync(
        path.join(root, "releases/voxelcraft-cpp-worker-lab.zip"),
        await packageExample(),
      );
      await page.evaluate(async () => {
        await ModPackages.ready;
        const bytes = await fetch(
          "/releases/voxelcraft-cpp-worker-lab.zip",
        ).then((r) => r.blob());
        await ModPackages.install(bytes, { session: true });
        await ModPackages.enable(await ModPackages.prepare("compute_demo"), {
          trusted: true,
        });
        Settings.setDistance(2);
        Game.mode = "creative";
        Game.start("cpp-lab", null, { type: "flat" });
      });
      await page.waitForFunction(() => Game.ready, null, { timeout: 90000 });
      const r = await page.evaluate(async () => {
        Game.pause();
        const button = document
          .querySelector("[data-runtime-owner=compute_demo]")
          .shadowRoot.querySelector("button");
        button.click();
        while (button.disabled) await new Promise((r) => setTimeout(r, 10));
        const output = button.nextSibling.textContent;
        const running = VoxelRuntime.extensions.records.has("cpp_compute");
        const savedMods = Save.serialize().runtime.mods.map((m) => m.id);
        const bridge =
            VoxelRuntime.extensions.records.get("cpp_compute").publicSession
              .bridge,
          w = await bridge.request({
            method: "core.world.read",
            params: { positions: [[0, 63, 0]] },
          });
        let stale = false;
        try {
          await bridge.request({
            method: "core.world.setBlocks",
            params: {
              epoch: -1,
              dimension: w.dimension,
              blocks: [[0, 64, 0, B.stone]],
            },
          });
        } catch {
          stale = true;
        }
        const old = world.getBlock(0, 64, 0);
        const changed = await bridge.request({
          method: "core.world.setBlocks",
          params: {
            epoch: w.epoch,
            dimension: w.dimension,
            blocks: [[0, 64, 0, B.gold_block]],
          },
        });
        const actual = world.getBlock(0, 64, 0) === B.gold_block;
        world.setBlock(0, 64, 0, old);
        await ModPackages.disable("compute_demo");
        Game.stop();
        return {
          output,
          running,
          savedMods,
          stale,
          changed,
          actual,
          child: VoxelRuntime.mods.records.has("cpp_compute"),
          ui: !!document.querySelector("[data-runtime-owner=compute_demo]"),
          resources: VoxelRuntime.extensions.resources.snapshot().bytes,
        };
      });
      assert.match(r.output, /C\+\+ counted 32768 blocks/);
      assert.equal(r.running, true);
      assert.ok(r.savedMods.includes("compute_demo"));
      assert.ok(!r.savedMods.includes("cpp_compute"));
      assert.equal(r.stale, true);
      assert.deepEqual(r.changed, [true]);
      assert.equal(r.actual, true);
      assert.equal(r.child, false);
      assert.equal(r.ui, false);
      assert.equal(r.resources, 0);
    },
  );
  await t.test(
    "in-flight buffer budgets and owned URL cleanup cover successful and failed glue initialization",
    async () => {
      const fixture = fs.readFileSync(
        path.join(__dirname, "fixtures/modular-wasm.mjs"),
        "utf8",
      );
      const r = await page.evaluate(async (fixture) => {
        const manager = VoxelRuntime.extensions,
          m = {
            ...extManifest,
            id: "budget",
            resources: { ...extManifest.resources, bufferBytes: 64 },
          };
        const s = await manager.load(m, {
          trusted: true,
          grants: m.capabilities,
          assets: extAssets,
        });
        const id = s.buffers.create(32),
          job = s.submit({
            export: "checksum",
            args: [10000000],
            buffers: [{ resource: id }],
          });
        let budget = false;
        try {
          s.buffers.create(33);
        } catch {
          budget = true;
        }
        await job.promise;
        const missing = (() => {
          try {
            s.buffers.copy(id);
            return false;
          } catch {
            return true;
          }
        })();
        await s.unload();
        const create = URL.createObjectURL,
          revoke = URL.revokeObjectURL,
          urls = new Set();
        URL.createObjectURL = function (blob) {
          const u = create.call(URL, blob);
          urls.add(u);
          return u;
        };
        URL.revokeObjectURL = function (url) {
          urls.delete(url);
          return revoke.call(URL, url);
        };
        let failed = false;
        try {
          for (const [id, source] of [
            ["url_good", fixture],
            ["url_bad", 'throw Error("expected glue initialization failure");'],
          ]) {
            const manifest = {
              ...extManifest,
              id,
              entry: "factory.mjs",
              modules: ["compute.wasm"],
              runtimeOptions: { format: "emscripten", binary: "compute.wasm" },
              execution: { thread: "main" },
            };
            try {
              const module = await manager.load(manifest, {
                trusted: true,
                grants: manifest.capabilities,
                assets: { ...extAssets, "factory.mjs": source },
              });
              await module.unload();
            } catch {
              failed = true;
            }
          }
          return {
            budget,
            missing,
            failed,
            urls: urls.size,
            resources: manager.resources.snapshot().bytes,
          };
        } finally {
          URL.createObjectURL = create;
          URL.revokeObjectURL = revoke;
        }
      }, fixture);
      assert.deepEqual(r, {
        budget: true,
        missing: true,
        failed: true,
        urls: 0,
        resources: 0,
      });
    },
  );
  await t.test(
    "activation timeout revokes main-thread glue URLs before its factory settles",
    async () => {
      const r = await page.evaluate(async () => {
        const manager = VoxelRuntime.extensions,
          create = URL.createObjectURL,
          revoke = URL.revokeObjectURL,
          urls = new Set();
        URL.createObjectURL = function (blob) {
          const u = create.call(URL, blob);
          urls.add(u);
          return u;
        };
        URL.revokeObjectURL = function (url) {
          urls.delete(url);
          return revoke.call(URL, url);
        };
        let failed = false;
        try {
          const manifest = {
            ...extManifest,
            id: "hanging_factory",
            entry: "factory.mjs",
            modules: ["compute.wasm"],
            runtimeOptions: { format: "emscripten", binary: "compute.wasm" },
            execution: { thread: "main" },
          };
          try {
            await manager.load(manifest, {
              trusted: true,
              grants: manifest.capabilities,
              assets: {
                ...extAssets,
                "factory.mjs":
                  "export default async function(){await new Promise(resolve=>{globalThis.finishHangingFactory=resolve;});return {vc_shutdown(){globalThis.lateFactoryDisposed=true;}};}",
              },
            });
          } catch {
            failed = true;
          }
          const remaining = urls.size;
          globalThis.finishHangingFactory();
          await new Promise((r) => setTimeout(r, 20));
          return {
            failed,
            remaining,
            late: globalThis.lateFactoryDisposed,
            records: manager.records.size,
            owners: manager.resources.snapshot().owners,
          };
        } finally {
          URL.createObjectURL = create;
          URL.revokeObjectURL = revoke;
          delete globalThis.finishHangingFactory;
          delete globalThis.lateFactoryDisposed;
        }
      });
      assert.deepEqual(r, {
        failed: true,
        remaining: 0,
        late: true,
        records: 0,
        owners: 0,
      });
    },
  );
  await t.test(
    "offline packaging includes main and worker dependencies; no CDN request is needed",
    async () => {
      const { buildOffline } = require("../tools/package-offline.cjs");
      fs.mkdirSync(path.join(root, "releases"), { recursive: true });
      fs.writeFileSync(
        path.join(root, "releases/voxelcraft-offline.html"),
        buildOffline(),
      );
      const offline = await browser.newPage({
          viewport: { width: 640, height: 360 },
        }),
        external = [];
      await offline.route("https://**", (r) => {
        external.push(r.request().url());
        return r.abort();
      });
      const failures = [];
      offline.on("pageerror", (e) => failures.push(e.message));
      await offline.goto(
        `http://127.0.0.1:${server.address().port}/releases/voxelcraft-offline.html`,
        { waitUntil: "domcontentloaded", timeout: 60000 },
      );
      await offline.bringToFront();
      await offline.waitForFunction(() => Avatar.root && EngineWorkers, null, {
        polling: 100,
        timeout: 60000,
      });
      await offline.context().setOffline(true);
      const r = await offline.evaluate(async () => {
        const h = EngineWorkers.submit("storage.encode", {
          payload: { meta: { version: 1 }, chunks: [] },
          timeout: 10000,
        });
        const value = await h.promise;
        const mode = EngineWorkers.snapshot().mode;
        EngineWorkers.shutdown();
        return {
          zip: typeof JSZip,
          three: THREE.REVISION,
          mode,
          value: typeof value,
        };
      });
      await offline.close();
      assert.deepEqual(external, []);
      assert.deepEqual(failures, []);
      assert.equal(r.zip, "function");
      assert.equal(r.three, "128");
      assert.equal(r.mode, "workers");
    },
  );
  assert.deepEqual(errors, []);
  await page.evaluate(() => EngineWorkers.shutdown());
});
