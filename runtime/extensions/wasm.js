/* This function is also serialized into WorkerManager's Blob bootstrap.
 * It must stay closure-free. Heavy synchronous WASM is only interruptible in a
 * worker, where cancellation/timeout terminates the entire owned instance. */
async function createWasmMachine(
  config,
  customImports = {},
  onDispose = () => {},
) {
  const m = config.manifest,
    limit = m.resources.memoryPages * 65536,
    urls = [],
    decoder = new TextDecoder();
  let instance = null,
    memory = null,
    closingInstance = null,
    closed = false,
    signals = [],
    commands = [],
    active = false;
  const bytes = (value) =>
    value instanceof Uint8Array ? value : new Uint8Array(value);
  const memoryNow = () => {
    memory = instance?.exports?.memory || instance?.wasmMemory || memory;
    if (!(memory instanceof WebAssembly.Memory))
      throw Error("Module has no accessible linear memory");
    if (memory.buffer.byteLength > limit)
      throw Error("Linear memory budget exceeded");
    return memory;
  };
  const check = () => {
    if (closed) throw Error("WASM instance disposed");
    if (memory && memory.buffer.byteLength > limit)
      throw Error("Linear memory budget exceeded");
  };
  const range = (ptr, n) => {
    const mem = instance?.HEAPU8
      ? { buffer: instance.HEAPU8.buffer }
      : memoryNow();
    if (mem.buffer.byteLength > limit)
      throw Error("Linear memory budget exceeded");
    if (
      !Number.isSafeInteger(ptr) ||
      !Number.isSafeInteger(n) ||
      ptr < 0 ||
      n < 0 ||
      ptr + n > mem.buffer.byteLength
    )
      throw Error("Invalid linear memory range");
    return new Uint8Array(mem.buffer, ptr, n);
  };
  const imports = {
    ...customImports,
    vc: {
      ...customImports.vc,
      signal(code, value) {
        if (
          !active ||
          !Number.isFinite(code) ||
          !Number.isFinite(value) ||
          signals.length >= 256
        )
          throw Error("Invalid/overflow WASM signal");
        signals.push({ code, value });
      },
      command(ptr, n) {
        if (!active || n > 65536 || commands.length >= 128)
          throw Error("WASM command budget exceeded");
        const data = JSON.parse(decoder.decode(range(ptr, n)));
        commands.push(data);
        return commands.length - 1;
      },
    },
  };
  const dispose = async () => {
    const target = instance;
    if (closed && (!target || target === closingInstance) && !urls.length)
      return;
    closed = true;
    closingInstance = target;
    // Revoke URLs before awaiting user shutdown: a hung asynchronous destructor
    // must not retain controlled URLs or be invoked twice by emergency cleanup.
    for (const url of urls.splice(0)) URL.revokeObjectURL(url);
    try {
      const shutdown =
        target?.exports?.vc_shutdown ||
        target?.vc_shutdown ||
        target?._vc_shutdown;
      if (typeof shutdown === "function") await shutdown();
    } finally {
      if (instance === target) {
        instance = null;
        memory = null;
      }
    }
  };
  onDispose(dispose); // Register revocation before any glue import/factory await.
  const asset = (path) => {
    const b = config.assets[path];
    if (!b) throw Error("Missing module asset: " + path);
    return bytes(b);
  };
  const fn = (name) => {
    if (
      typeof name !== "string" ||
      !/^[_A-Za-z][_A-Za-z0-9]{0,127}$/.test(name)
    )
      throw Error("Invalid export name");
    const own = (o, k) =>
      o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
    const f =
      own(instance.exports, name) ||
      own(instance, name) ||
      own(instance, "_" + name);
    if (typeof f !== "function") throw Error("Unknown WASM function: " + name);
    return f;
  };
  try {
    check();
    if (m.runtimeOptions.format === "emscripten") {
      const wasmBinary = asset(m.runtimeOptions.binary),
        glue = asset(m.entry),
        source = URL.createObjectURL(
          new Blob([glue], { type: "text/javascript" }),
        );
      urls.push(source);
      const locations = Object.create(null);
      for (const [path, data] of Object.entries(config.assets)) {
        const url = URL.createObjectURL(new Blob([data]));
        urls.push(url);
        locations[path] = url;
      }
      const factory = (await import(source))[m.runtimeOptions.factory];
      if (typeof factory !== "function")
        throw Error("Emscripten glue must export a modular factory");
      instance = await factory({
        wasmBinary,
        noInitialRun: true,
        locateFile: (path) => {
          if (!locations[path])
            throw Error("Unlisted Emscripten asset: " + path);
          return locations[path];
        },
        instantiateWasm: undefined,
        print: () => {},
        printErr: () => {},
        vcImports: imports.vc,
      });
      if (closed) {
        await dispose();
        throw Error("WASM initialization cancelled");
      }
      memory = instance.wasmMemory || instance.exports?.memory;
      // Emscripten normally exports HEAPU8, not wasmMemory. Reacquire after growth.
      if (!memory && instance.HEAPU8)
        memory = {
          get buffer() {
            return instance.HEAPU8.buffer;
          },
        };
    } else {
      const module = await WebAssembly.compile(asset(m.entry));
      for (const imp of WebAssembly.Module.imports(module)) {
        if (!m.requiredModules.includes(imp.module))
          throw Error("Undeclared WASM import namespace: " + imp.module);
        if (imp.kind === "memory" && !imports[imp.module]?.[imp.name]) {
          if (imp.module !== "env" || imp.name !== "memory")
            throw Error("Supply custom memory import explicitly");
          memory = new WebAssembly.Memory({
            initial: m.runtimeOptions.initialPages,
            maximum: m.resources.memoryPages,
          });
          imports.env = { ...imports.env, memory };
        }
      }
      instance = await WebAssembly.instantiate(module, imports);
      if (closed) {
        await dispose();
        throw Error("WASM initialization cancelled");
      }
      memory = instance.exports.memory || memory;
      if (instance.exports._initialize) instance.exports._initialize();
    }
    // Emscripten may expose only a HEAP view. It is still budget/range checked.
    const getBuffer = () => {
      if (memory instanceof WebAssembly.Memory) return memory.buffer;
      if (instance?.HEAPU8) return instance.HEAPU8.buffer;
      return null;
    };
    const view = (ptr, n) => {
      const b = getBuffer();
      if (
        !b ||
        b.byteLength > limit ||
        !Number.isSafeInteger(ptr) ||
        !Number.isSafeInteger(n) ||
        ptr < 0 ||
        n < 0 ||
        ptr + n > b.byteLength
      )
        throw Error("Invalid linear memory range or memory budget");
      return new Uint8Array(b, ptr, n);
    };
    const exports = Object.keys(instance.exports || instance)
      .filter((k) => typeof (instance.exports || instance)[k] === "function")
      .slice(0, 256);
    const initial = getBuffer()?.byteLength || 0;
    if (initial > limit) throw Error("Initial linear memory exceeds budget");
    return {
      exports,
      async execute(request) {
        check();
        if (active)
          throw Error("Concurrent execution on a WASM instance is forbidden");
        active = true;
        signals = [];
        commands = [];
        const allocations = [];
        try {
          if (request.op === "info")
            return { exports, memoryBytes: getBuffer()?.byteLength || 0 };
          if (
            request.op !== "call" ||
            !Array.isArray(request.args) ||
            !Array.isArray(request.buffers) ||
            request.buffers.length > 16
          )
            throw Error("Invalid WASM workload");
          const total = request.buffers.reduce(
            (n, b) => n + b.data.byteLength,
            0,
          );
          if (total > m.resources.bufferBytes)
            throw Error("Workload exceeds buffer budget");
          const ptrs = [];
          if (request.buffers.length) {
            const alloc = fn("malloc"),
              free = fn("free");
            for (const b of request.buffers) {
              const p = alloc(Math.max(1, b.data.byteLength));
              if (!Number.isSafeInteger(p) || p <= 0)
                throw Error("WASM allocation failed");
              allocations.push({ p, free });
              view(p, b.data.byteLength).set(b.data);
              ptrs.push(p);
            }
          }
          const args = request.args.map((v) => {
            if (
              v &&
              typeof v === "object" &&
              Object.keys(v).length === 1 &&
              Number.isInteger(v.buffer) &&
              ptrs[v.buffer] !== undefined
            )
              return ptrs[v.buffer];
            if (typeof v === "number" && Number.isFinite(v)) return v;
            throw Error(
              "Arguments must be finite numbers or owned buffer references",
            );
          });
          const value = await fn(request.export)(...args),
            buffer = getBuffer();
          if (buffer && buffer.byteLength > limit)
            throw Error("Linear memory budget exceeded");
          if (
            value !== undefined &&
            typeof value !== "number" &&
            typeof value !== "bigint"
          )
            throw Error("Export returned an unsupported value");
          const output = request.buffers.map((b, i) =>
            b.output ? view(ptrs[i], b.data.byteLength).slice() : null,
          );
          return {
            value: value === undefined ? null : value,
            buffers: output,
            signals,
            commands,
            memoryBytes: buffer?.byteLength || 0,
          };
        } finally {
          try {
            for (const a of allocations.reverse()) a.free(a.p);
          } finally {
            active = false;
          }
        }
      },
      dispose,
    };
  } catch (e) {
    await dispose();
    throw e;
  }
}

function wasmWorkerTask(payload, job) {
  job.check();
  if (payload.op === "init")
    return createWasmMachine(payload.config).then((m) => {
      extensionMachine = m;
      return m.execute({ op: "info" });
    });
  if (!extensionMachine)
    throw Error("WASM worker instance lost; unload and reload the extension");
  if (payload.op === "dispose")
    return extensionMachine.dispose().then(() => {
      extensionMachine = null;
      return null;
    });
  return extensionMachine.execute(payload.request).then((value) => {
    job.check();
    return value;
  });
}

function makeWasmAdapter(WorkerManager) {
  return {
    validate(m) {
      const w = (m.runtimeOptions = {
        format: "raw",
        initialPages: Math.min(16, m.resources.memoryPages),
        factory: "default",
        ...m.runtimeOptions,
      });
      if (
        Object.keys(w).some(
          (k) => !["format", "initialPages", "factory", "binary"].includes(k),
        ) ||
        !["raw", "emscripten"].includes(w.format) ||
        !Number.isInteger(w.initialPages) ||
        w.initialPages < 1 ||
        w.initialPages > m.resources.memoryPages ||
        !/^[_A-Za-z][_A-Za-z0-9]*$/.test(w.factory)
      )
        throw Error("Invalid WASM options");
      if (
        w.format === "emscripten" &&
        (!m.modules.includes(w.binary) || !m.entry.endsWith(".mjs"))
      )
        throw Error(
          "Emscripten requires a modular ES6 .mjs factory and a listed binary",
        );
    },
    detect() {
      return {
        supported: typeof WebAssembly === "object",
        worker: typeof Worker === "function",
        sharedMemory:
          globalThis.crossOriginIsolated === true &&
          typeof SharedArrayBuffer === "function",
        pthreads: false,
      };
    },
    async create(env) {
      const config = { manifest: env.manifest, assets: env.assets },
        mode = env.execution;
      if (mode === "main") {
        const machine = await createWasmMachine(
          config,
          env.options.imports,
          env.own,
        );
        const info = await machine.execute({ op: "info" });
        let tail = Promise.resolve();
        return {
          execute(request) {
            const result = tail.then(() => machine.execute(request));
            tail = result.catch(() => {});
            return result;
          },
          dispose: () => machine.dispose(),
          exports: machine.exports,
          memoryBytes: info.memoryBytes,
        };
      }
      const bootstrap =
        "let extensionMachine=null;\n" + createWasmMachine.toString() + "\n";
      const pool = new WorkerManager({
        bootstrap,
        limit: 1,
        idleTimeout: 2147483647,
        initTimeout: 8000,
        taskTimeout: env.manifest.execution.timeoutMs,
      });
      env.own(() => pool.shutdown());
      pool.register("extension.wasm", {
        category: "entity",
        handler: wasmWorkerTask,
        fallback: () => {
          throw Error(
            "Extension workers unavailable; no implicit main-thread replay",
          );
        },
      });
      const info = await pool.submit("extension.wasm", {
        payload: { op: "init", config },
      }).promise;
      return {
        exports: info.exports,
        memoryBytes: info.memoryBytes,
        pool,
        execute(request, options) {
          return pool.submit("extension.wasm", {
            payload: { op: "run", request },
            priority: options.priority ?? "normal",
            timeout: options.timeout,
            transfer: options.transfer || [],
          });
        },
        async dispose() {
          try {
            if (!pool.closed && pool.enabled && pool.slots.length)
              await pool.submit("extension.wasm", {
                payload: { op: "dispose" },
                timeout: 500,
              }).promise;
          } finally {
            pool.shutdown();
          }
        },
      };
    },
  };
}
