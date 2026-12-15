const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { chromium } = require("playwright-core");
const mod = require("@sparticuz/chromium"),
  binary = mod.default || mod;

test(
  "built-in native compute automatically serves the game, not a mod",
  { timeout: 120000 },
  async (t) => {
    const html = readFileSync(join(__dirname, "../index.html"), "utf8");
    const server = createServer((req, res) => {
      if (req.url !== "/") {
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
      viewport: { width: 640, height: 360 },
    });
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
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => Avatar.root && EngineWorkers);
    await page.evaluate(() => {
      Game.loop = () => {};
    });
    await t.test(
      "the shipping module has no imports; source/binary/embedded bytes agree",
      async () => {
        const fs = require("node:fs"),
          crypto = require("node:crypto");
        const bytes = fs.readFileSync(
            join(__dirname, "../runtime/core-kernels.wasm"),
          ),
          build = JSON.parse(
            fs.readFileSync(
              join(__dirname, "../runtime/core-kernels.build.json"),
            ),
          );
        const hash = (data) =>
          crypto.createHash("sha256").update(data).digest("hex");
        assert.equal(hash(bytes), build.binarySHA256);
        assert.equal(
          hash(fs.readFileSync(join(__dirname, "../runtime/core-kernels.cpp"))),
          build.sourceSHA256,
        );
        assert.deepEqual(
          WebAssembly.Module.imports(new WebAssembly.Module(bytes)),
          [],
        );
        assert.equal(
          await page.evaluate(() => CORE_KERNEL_BASE64),
          bytes.toString("base64"),
        );
      },
    );
    await t.test(
      "C++ kernels match JS for long RLE runs and non-axis/degenerate geometry",
      async () => {
        const source = readFileSync(
          join(__dirname, "../runtime/core-compute.js"),
          "utf8",
        );
        const ref = new Function(
          source + ";return {coreRleJS,coreNormalSteps,createCoreCompute};",
        )();
        const { instance } = await WebAssembly.instantiate(
            readFileSync(join(__dirname, "../runtime/core-kernels.wasm")),
            {},
          ),
          e = instance.exports,
          base = e.scratch();
        assert.throws(() => e.memory.grow(512), RangeError);
        const core = ref.createCoreCompute(
          readFileSync(
            join(__dirname, "../runtime/core-kernels.wasm"),
          ).toString("base64"),
          true,
        );
        await core.ready;
        const before = core.snapshot(),
          oversized = new Uint8Array(4 * 1024 * 1024);
        assert.equal(core.rle(oversized), null);
        const after = core.snapshot();
        assert.equal(after.memoryBytes, before.memoryBytes);
        assert.equal(oversized.byteLength, 4 * 1024 * 1024);
        if (before.policy.rleSparse) assert.equal(after.counters.oversized, 1);
        const ensure = (n) => {
          if (base + n > e.memory.buffer.byteLength)
            e.memory.grow(
              Math.ceil((base + n - e.memory.buffer.byteLength) / 65536),
            );
        };
        for (const input of [
          new Uint8Array([255]),
          new Uint8Array(140000).fill(7),
          Uint8Array.from({ length: 32768 }, (_, i) => i % 251),
        ]) {
          const output = (base + input.length + 3) & ~3;
          ensure(output - base + input.length * 8);
          new Uint8Array(e.memory.buffer, base, input.length).set(input);
          const n = e.encode_rle(base, input.length, output);
          assert.deepEqual(
            Array.from(new Uint32Array(e.memory.buffer, output, n)),
            ref.coreRleJS(input),
          );
        }
        const p = Float32Array.from(
            { length: 384 },
            (_, i) => Math.sin(i * 11.75) * 16,
          ),
          index = Uint32Array.from({ length: 768 }, (_, i) => i % 128),
          ip = base + p.byteLength,
          np = ip + index.byteLength,
          bp = (np + p.byteLength + 7) & ~7;
        ensure(bp - base + 48);
        new Float32Array(e.memory.buffer, base, p.length).set(p);
        new Uint32Array(e.memory.buffer, ip, index.length).set(index);
        assert.equal(
          e.mesh_normals(base, p.length / 3, ip, index.length, np, bp),
          1,
        );
        const it = ref.coreNormalSteps(p, index, new Float32Array(p.length));
        let n;
        do {
          n = it.next();
        } while (!n.done);
        const normal = new Float32Array(e.memory.buffer, np, p.length);
        assert.ok(
          normal.every((v, i) => Math.abs(v - n.value.normal[i]) < 1e-6),
        );
        assert.deepEqual(Array.from(new Float64Array(e.memory.buffer, bp, 6)), [
          ...n.value.min,
          ...n.value.max,
        ]);
      },
    );
    await t.test(
      "normal gameplay mesh jobs initialize built-in WASM in the existing pool, with parity and measured selection",
      async () => {
        const r = await page.evaluate(async () => {
          world.reset("core-cpu");
          Game.running = Game.ready = Game.paused = true;
          for (let x = -1; x <= 1; x++)
            for (let z = -1; z <= 1; z++) {
              const c = new Chunk(x, z);
              c.state = CH_LIT;
              c.sky.fill(15);
              world.chunks.set(c.key, c);
            }
          for (let x = 0; x < 16; x++)
            for (let z = 0; z < 16; z++)
              for (let y = 60; y < 68; y++)
                if ((x + y + z) % 2 === 0)
                  world.setBlock(x, y, z, B.stone, 0, SET_SILENT);
          for (const c of world.chunks.values()) c.recomputeHeights();
          const c = world.getChunk(0, 0);
          window.coreReference = drainSteps(Mesher.buildDataSteps(c));
          WorkerIntegration.mesh(c, 1);
          await c.meshTask.promise;
          const assertCold =
            c.meshReady.data.compute.status === "waiting-for-work";
          if (!assertCold)
            throw Error(
              "Cold visible mesh unexpectedly waited for calibration",
            );
          if (!WorkerIntegration.publish(c))
            throw Error("Cold mesh did not publish");
          ChunkManager.invalidate(c);
          WorkerIntegration.mesh(c, 1);
          await c.meshTask.promise;
          const result = c.meshReady.data;
          let same = true;
          for (const part of ["opaque", "water", "glass"]) {
            const a = coreReference[part],
              b = result[part];
            if (!a || !b) {
              same = same && a === b;
              continue;
            }
            for (const key of [
              "position",
              "normal",
              "uv",
              "tile",
              "light",
              "tint",
              "surface",
              "emissionColor",
              "index",
            ])
              same =
                same &&
                a[key].length === b[key].length &&
                a[key].every((v, i) => Math.abs(v - b[key][i]) < 1e-6);
            same =
              same &&
              JSON.stringify(a.center) === JSON.stringify(b.center) &&
              a.radius === b.radius;
          }
          return {
            same,
            native: CoreCompute === VoxelRuntime.systems["engine:CoreCompute"],
            mods: VoxelRuntime.mods.records.size,
            extensions: VoxelRuntime.extensions.records.size,
            pool: EngineWorkers.snapshot().active,
            info: result.compute,
            observed: CoreCompute.snapshot().totals,
            vertices: result.opaque.position.length / 3,
          };
        });
        assert.equal(r.same, true);
        assert.equal(r.native, true);
        assert.equal(r.mods, 0);
        assert.equal(r.extensions, 0);
        assert.ok(r.pool <= 2);
        assert.ok(r.vertices >= 2048);
        assert.equal(r.info.status, "ready");
        assert.ok(r.info.memoryBytes <= r.info.limit);
        assert.equal(
          r.info.policy.normals,
          r.info.benchmarks.normals.wasmMs > 0 &&
            r.info.benchmarks.normals.wasmMs <
              r.info.benchmarks.normals.jsMs * 0.85,
        );
        assert.ok(
          Object.values(r.info.normalProfiles).some((p) => p.wasm)
            ? r.info.counters.wasmNormals > 0
            : r.info.counters.jsNormals > 0,
        );
        assert.equal(r.observed.wasmNormals, r.info.counters.wasmNormals);
        console.log(
          "# Native worker calibrated kernels (includes memory copies): " +
            JSON.stringify({
              startup: r.info.benchmarks,
              realGeometry: r.info.normalProfiles,
            }),
        );
      },
    );
    await t.test(
      "warmed real chunk jobs report end-to-end timing, not just a synthetic speedup",
      async () => {
        const r = await page.evaluate(async () => {
          const referencePool = new WorkerManager({
            bootstrap:
              "globalThis.WebAssembly=undefined;\n" +
              WorkerIntegration.bootstrap(),
            limit: 1,
          });
          referencePool.register(
            "chunk.mesh",
            EngineWorkers.registry.get("chunk.mesh"),
          );
          const chunk = world.getChunk(0, 0),
            times = { automatic: [], javascript: [] };
          const execute = async (pool, name) => {
            const started = performance.now();
            await pool.submit(
              "chunk.mesh",
              WorkerIntegration.meshPayload(chunk),
            ).promise;
            times[name].push(performance.now() - started);
          };
          try {
            await execute(referencePool, "javascript");
            for (let warm = 0; warm < 6; warm++) {
              await execute(EngineWorkers, "automatic");
              await execute(referencePool, "javascript");
            }
            times.javascript = [];
            times.automatic = [];
            for (let i = 0; i < 9; i++) {
              if (i % 2) {
                await execute(referencePool, "javascript");
                await execute(EngineWorkers, "automatic");
              } else {
                await execute(EngineWorkers, "automatic");
                await execute(referencePool, "javascript");
              }
            }
          } finally {
            referencePool.shutdown();
          }
          for (const key in times) times[key].sort((a, b) => a - b);
          return {
            automaticMs: times.automatic[4],
            javascriptMs: times.javascript[4],
            samples: times,
            vertices: coreReference.opaque.position.length / 3,
          };
        });
        assert.ok(r.automaticMs > 0 && r.javascriptMs > 0);
        console.log(
          "# Warm actual chunk mesh round trip (snapshot/copies/transfer included; no FPS claim): " +
            JSON.stringify(r),
        );
      },
    );
    await t.test(
      "real save encoding uses the built-in RLE selection with the exact old format; no addon is active",
      async () => {
        const r = await page.evaluate(async () => {
          const blocks = new Uint8Array(32768);
          blocks.fill(B.stone, 0, 16000);
          const meta = new Uint8Array(32768),
            biomes = new Uint8Array(256);
          const input = {
            meta: { version: 1, seed: "native" },
            chunks: [{ cx: 0, cz: 0, blocks, meta, tiles: [], biomes }],
          };
          const result = await WorkerIntegration.storage(
            "storage.encode",
            input,
          );
          const zip = await JSZip.loadAsync(result.b64, { base64: true }),
            data = JSON.parse(await zip.file("world.json").async("string"));
          for (let i = 0; i < 3; i++)
            await WorkerIntegration.storage("storage.encode", input, {
              forceFallback: true,
            });
          const root = CoreCompute.snapshot();
          if (
            root.lastWorker?.id === root.id ||
            JSON.stringify(root).length > 10000
          )
            throw Error("Recursive diagnostics");
          return {
            same:
              JSON.stringify(data.chunks[0].b) ===
                JSON.stringify(coreRleJS(blocks)) &&
              JSON.stringify(data.chunks[0].m) ===
                JSON.stringify(coreRleJS(meta)),
            info: result.compute,
            observed: CoreCompute.snapshot().totals,
            mods: VoxelRuntime.mods.records.size,
            unchanged: blocks.byteLength === 32768,
          };
        });
        assert.equal(r.same, true);
        assert.equal(r.unchanged, true);
        assert.equal(r.mods, 0);
        assert.ok(r.info.counters.wasmRle + r.info.counters.jsRle >= 2);
        assert.ok(
          r.info.policy.rleSparse
            ? r.info.counters.wasmRle > 0
            : r.info.counters.jsRle > 0,
        );
        assert.ok(r.observed.wasmRle + r.observed.jsRle >= 2);
      },
    );
    await t.test(
      "WASM-denied and corrupt built-in binary fall back inside native workers without breaking geometry or saves",
      async () => {
        const r = await page.evaluate(async () => {
          const denied = new WorkerManager({
            bootstrap:
              "globalThis.WebAssembly=undefined;\n" +
              WorkerIntegration.bootstrap(),
            limit: 1,
          });
          denied.register(
            "chunk.mesh",
            EngineWorkers.registry.get("chunk.mesh"),
          );
          let same, info;
          try {
            const c = world.getChunk(0, 0),
              result = await denied.submit(
                "chunk.mesh",
                WorkerIntegration.meshPayload(c),
              ).promise;
            same = result.opaque.normal.every(
              (v, i) => Math.abs(v - coreReference.opaque.normal[i]) < 1e-6,
            );
            info = result.compute;
          } finally {
            denied.shutdown();
          }
          const broken = createCoreCompute("AAAA", true);
          await broken.ready;
          return {
            same,
            info,
            corrupt: broken.snapshot(),
            mods: VoxelRuntime.mods.records.size,
          };
        });
        assert.equal(r.same, true);
        assert.equal(r.info.status, "javascript-fallback");
        assert.match(r.info.error, /unavailable/);
        assert.equal(r.info.memoryBytes, 0);
        assert.equal(r.corrupt.status, "javascript-fallback");
        assert.equal(r.mods, 0);
      },
    );
    await t.test(
      "small/urgent work stays cooperative JS and native worker shutdown releases owned machines",
      async () => {
        const r = await page.evaluate(() => {
          const state = CoreCompute.snapshot();
          const small = rleArray(new Uint8Array([2, 2, 3]));
          EngineWorkers.shutdown();
          return {
            state,
            small,
            active: EngineWorkers.snapshot().active,
            mods: VoxelRuntime.mods.records.size,
          };
        });
        assert.equal(r.state.status, "coordinator");
        assert.equal(r.state.memoryBytes, 0);
        assert.deepEqual(r.small, [2, 2, 3, 1]);
        assert.equal(r.active, 0);
        assert.equal(r.mods, 0);
        assert.deepEqual(errors, []);
      },
    );
  },
);
