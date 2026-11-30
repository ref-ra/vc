/* Language-neutral orchestration: adapters own execution, ModManager owns
 * capabilities/dependencies/lifecycle, WorkerManager owns CPU scheduling. */
class ExtensionRuntimeManager {
  constructor(runtime, WorkerManager) {
    const mobile =
      typeof matchMedia === "function" &&
      matchMedia("(pointer: coarse)").matches;
    this.limits = Object.freeze({
      extensions: 8,
      workers: mobile ? 1 : 2,
      memoryPages: mobile ? 1024 : 4096,
      moduleBytes: 33554432,
      bufferBytes: mobile ? 33554432 : 134217728,
    });
    this.runtime = runtime;
    this.adapters = new Map();
    this.records = new Map();
    this.resources = new ExtensionResources(
      this.limits.bufferBytes,
      () => [...this.records.values()].reduce((n, e) => n + e.pendingBytes, 0),
      (owner) => this.records.get(owner)?.pendingBytes || 0,
    );
    this.bridge = new ExtensionBridge(runtime);
    this.diagnostics = [];
    this.registerAdapter("wasm", makeWasmAdapter(WorkerManager));
    this.registerAdapter("javascript", {
      detect: () => ({ supported: true, worker: false, defaultThread: "main" }),
      async create(env) {
        if (typeof env.options.factory !== "function")
          throw Error(
            "JavaScript adapter requires a trusted factory; compile TypeScript first",
          );
        const session = await env.options.factory(env);
        if (
          !session ||
          typeof session.execute !== "function" ||
          typeof session.dispose !== "function"
        )
          throw Error("Invalid JavaScript session");
        return session;
      },
    });
  }
  registerAdapter(id, adapter) {
    if (
      !/^[a-z][a-z0-9.-]{0,47}$/.test(id) ||
      this.adapters.has(id) ||
      typeof adapter?.create !== "function" ||
      typeof adapter?.detect !== "function"
    )
      throw Error("Invalid/duplicate runtime adapter");
    this.adapters.set(id, adapter);
    return () => {
      if ([...this.records.values()].some((e) => e.manifest.runtime === id))
        throw Error("Runtime adapter is in use");
      if (this.adapters.get(id) === adapter) this.adapters.delete(id);
    };
  }
  capabilities() {
    return {
      wasm: typeof WebAssembly === "object",
      workers: typeof Worker === "function",
      sharedMemory:
        globalThis.crossOriginIsolated === true &&
        typeof SharedArrayBuffer === "function",
      crossOriginIsolated: globalThis.crossOriginIsolated === true,
      pthreads: false,
      adapters: [...this.adapters].map(([id, a]) => {
        try {
          return { id, ...a.detect() };
        } catch (e) {
          return { id, supported: false, error: String(e.message) };
        }
      }),
    };
  }
  validate(manifest) {
    const m = RuntimeUtil.json(manifest, 65536),
      keys = [
        "format",
        "formatVersion",
        "id",
        "version",
        "api",
        "runtime",
        "entry",
        "modules",
        "requiredModules",
        "capabilities",
        "resources",
        "execution",
        "dependencies",
        "requiredFeatures",
        "runtimeOptions",
      ];
    if (
      Object.keys(m).some((k) => !keys.includes(k)) ||
      m.format !== "voxelcraft-extension" ||
      m.formatVersion !== 1 ||
      typeof m.id !== "string" ||
      !/^[a-z][a-z0-9_.-]{0,63}$/.test(m.id) ||
      m.id === "engine"
    )
      throw Error("Invalid extension manifest");
    RuntimeUtil.version(m.version);
    if (
      typeof m.api !== "string" ||
      !RuntimeUtil.satisfies(this.runtime.version, m.api)
    )
      throw Error("Incompatible extension API");
    if (typeof m.runtime !== "string" || !this.adapters.has(m.runtime))
      throw Error("Unknown runtime adapter");
    const path = (p) => {
      if (
        typeof p !== "string" ||
        p.length > 200 ||
        !p
          .split("/")
          .every(
            (s) =>
              /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s) &&
              s !== "." &&
              s !== "..",
          )
      )
        throw Error("Invalid extension asset path");
      return p;
    };
    path(m.entry);
    m.modules = m.modules ?? [];
    if (
      !Array.isArray(m.modules) ||
      m.modules.length > 32 ||
      m.modules.some((p) => typeof p !== "string")
    )
      throw Error("Invalid required module list");
    for (const p of m.modules) path(p);
    if (new Set([m.entry, ...m.modules]).size !== m.modules.length + 1)
      throw Error("Duplicate extension assets");
    m.requiredModules = m.requiredModules ?? [];
    if (
      !Array.isArray(m.requiredModules) ||
      m.requiredModules.length > 32 ||
      m.requiredModules.some(
        (s) =>
          typeof s !== "string" || !/^[_a-zA-Z][_a-zA-Z0-9.-]{0,63}$/.test(s),
      )
    )
      throw Error("Invalid import namespaces");
    m.capabilities = m.capabilities ?? [];
    if (
      !Array.isArray(m.capabilities) ||
      new Set(m.capabilities).size !== m.capabilities.length ||
      m.capabilities.some((p) => !this.runtime.capabilities.includes(p)) ||
      !m.capabilities.includes("resources")
    )
      throw Error("Invalid capabilities (resources is required)");
    const bounded = (v, min, max) =>
      Number.isSafeInteger(v) && v >= min && v <= max;
    for (const key of ["resources", "execution", "runtimeOptions"])
      if (
        m[key] !== undefined &&
        (!m[key] || typeof m[key] !== "object" || Array.isArray(m[key]))
      )
        throw Error("Expected " + key + " object");
    m.resources = {
      memoryPages: 256,
      bufferBytes: 16777216,
      moduleBytes: 8388608,
      ...m.resources,
    };
    if (
      Object.keys(m.resources).some(
        (k) => !["memoryPages", "bufferBytes", "moduleBytes"].includes(k),
      ) ||
      !bounded(m.resources.memoryPages, 1, 4096) ||
      !bounded(m.resources.bufferBytes, 0, 67108864) ||
      !bounded(m.resources.moduleBytes, 8, 33554432)
    )
      throw Error("Invalid resource requirements");
    m.execution = {
      thread: "auto",
      fallback: "reject",
      timeoutMs: 10000,
      ...m.execution,
    };
    if (
      Object.keys(m.execution).some(
        (k) => !["thread", "fallback", "timeoutMs"].includes(k),
      ) ||
      !["auto", "worker", "main"].includes(m.execution.thread) ||
      !["reject", "main"].includes(m.execution.fallback) ||
      !bounded(m.execution.timeoutMs, 10, 60000)
    )
      throw Error("Invalid execution preferences");
    m.dependencies = m.dependencies ?? {};
    if (
      !m.dependencies ||
      typeof m.dependencies !== "object" ||
      Array.isArray(m.dependencies) ||
      Object.entries(m.dependencies).some(
        ([id, v]) =>
          !/^[a-z][a-z0-9_.-]{0,63}$/.test(id) ||
          id === m.id ||
          typeof v !== "string",
      )
    )
      throw Error("Invalid extension dependencies");
    if (Object.keys(m.dependencies).length > 64)
      throw Error("Dependency budget exceeded");
    for (const range of Object.values(m.dependencies))
      if (
        range.length > 240 ||
        !/^(\*|(?:\^|~|>=|<=|>|<|=)?\d+\.\d+\.\d+(?:\s+(?:\^|~|>=|<=|>|<|=)?\d+\.\d+\.\d+)*)$/.test(
          range,
        )
      )
        throw Error("Invalid dependency version range");
    m.requiredFeatures = m.requiredFeatures ?? [];
    if (
      !Array.isArray(m.requiredFeatures) ||
      m.requiredFeatures.some(
        (f) => !["wasm", "workers", "sharedMemory", "pthreads"].includes(f),
      )
    )
      throw Error("Invalid feature requirements");
    m.runtimeOptions = m.runtimeOptions ?? {};
    this.adapters.get(m.runtime).validate?.(m);
    return m;
  }
  report(e, phase, error) {
    const item = {
      id: e.manifest.id,
      phase,
      message: String(error.message || error).slice(0, 1024),
      time: Date.now(),
    };
    this.diagnostics.push(item);
    if (this.diagnostics.length > 100) this.diagnostics.shift();
    this.runtime.report(item.id, "extension:" + phase, error);
    e.lastError = item.message;
  }
  async load(manifest, options = {}) {
    const m = this.validate(manifest),
      adapter = this.adapters.get(m.runtime),
      features = this.capabilities(),
      support = adapter.detect();
    if (
      options.trusted !== true ||
      !Array.isArray(options.grants) ||
      m.capabilities.some((c) => !options.grants.includes(c))
    )
      throw Error(
        "Extension execution requires explicit trust and capability grants",
      );
    if (
      !support.supported ||
      m.requiredFeatures.some((f) => features[f] !== true)
    )
      throw Error("Unsupported required runtime capability");
    if (this.records.has(m.id) || this.records.size >= this.limits.extensions)
      throw Error("Duplicate extension or extension budget exceeded");
    let execution = m.execution.thread;
    if (execution === "auto")
      execution =
        support.worker && features.workers
          ? "worker"
          : support.defaultThread === "main" || m.execution.fallback === "main"
            ? "main"
            : "worker";
    if (execution === "worker" && (!support.worker || !features.workers)) {
      if (m.execution.fallback === "main") execution = "main";
      else
        throw Error(
          "Worker execution unavailable; choose explicit main fallback only for bounded work",
        );
    }
    if (execution === "worker" && !m.capabilities.includes("workers"))
      throw Error("Worker capability must be declared");
    if (
      execution === "worker" &&
      [...this.records.values()].filter((e) => e.execution === "worker")
        .length >= this.limits.workers
    )
      throw Error("Extension worker budget exceeded");
    const reserved = [...this.records.values()];
    if (
      reserved.reduce((n, e) => n + e.manifest.resources.memoryPages, 0) +
        m.resources.memoryPages >
      this.limits.memoryPages
    )
      throw Error("Global extension linear memory reservation exceeded");
    const assets = Object.create(null),
      source = options.assets ?? options.packageAPI;
    let total = 0;
    for (const path of [m.entry, ...m.modules]) {
      let value =
        typeof source?.bytes === "function"
          ? source.bytes(path)
          : source?.[path];
      if (typeof value === "string") value = new TextEncoder().encode(value);
      if (!(value instanceof ArrayBuffer) && !ArrayBuffer.isView(value))
        throw Error("Missing binary/module asset: " + path);
      const view =
        value instanceof ArrayBuffer
          ? new Uint8Array(value)
          : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      total += view.byteLength;
      if (total > m.resources.moduleBytes)
        throw Error("Module asset budget exceeded");
      assets[path] = view.slice();
    }
    if (
      reserved.reduce((n, e) => n + (e.moduleBytes || 0), 0) + total >
      this.limits.moduleBytes
    )
      throw Error("Global extension module budget exceeded");
    const e = {
      manifest: m,
      moduleBytes: total,
      execution,
      status: "loading",
      closed: false,
      session: null,
      pending: new Set(),
      owned: [],
      pendingBytes: 0,
      controller: new AbortController(),
      lastError: null,
      memoryBytes: 0,
      completed: 0,
      failed: 0,
    };
    this.records.set(m.id, e);
    const boundedCleanup = async (fn) => {
      let timer;
      try {
        await Promise.race([
          Promise.resolve().then(fn),
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(Error("Extension cleanup timed out")),
              600,
            );
          }),
        ]);
      } catch (error) {
        this.report(e, "cleanup", error);
      } finally {
        clearTimeout(timer);
      }
    };
    const close = async () => {
      if (e.closed) return;
      e.closed = true;
      e.status = "unloading";
      e.controller.abort();
      e.bridge?.close();
      for (const h of e.pending) h.cancel();
      try {
        if (e.session) await boundedCleanup(() => e.session.dispose());
        for (const dispose of e.owned.splice(0).reverse())
          await boundedCleanup(dispose);
      } finally {
        e.session?.pool?.shutdown();
        e.session = null;
        e.assets = null;
        e.status = "unloaded";
        if (this.records.get(m.id) === e) this.records.delete(m.id);
      }
    };
    try {
      await this.runtime.mods.load(
        {
          id: m.id,
          version: m.version,
          engine: m.api,
          permissions: m.capabilities,
          dependencies: m.dependencies,
        },
        async (ctx) => {
          e.ctx = ctx;
          e.assets = assets;
          ctx.defer(close);
          e.resourceScope = this.resources.scope(ctx, m.resources);
          e.bridge = this.bridge.open(ctx, m);
          const own = (cleanup) => {
            if (e.closed) {
              void Promise.resolve()
                .then(cleanup)
                .catch((error) => this.report(e, "late-cleanup", error));
              return;
            }
            e.owned.push(cleanup);
          };
          const session = await adapter.create({
            manifest: m,
            assets,
            ctx,
            bridge: e.bridge,
            resources: e.resourceScope.api,
            execution,
            options,
            signal: e.controller.signal,
            own,
          });
          if (
            !session ||
            typeof session.execute !== "function" ||
            typeof session.dispose !== "function"
          )
            throw Error("Adapter returned an invalid session");
          if (e.closed) {
            await session.dispose();
            throw Error("Extension initialization was cancelled");
          }
          e.session = session;
          e.memoryBytes = session.memoryBytes || 0;
        },
        {
          trusted: true,
          grants: options.grants,
          packageAPI: options.packageAPI || null,
        },
      );
      if (e.closed) throw Error("Extension initialization cancelled");
      e.status = "active";
      const publicSession = Object.freeze({
        id: m.id,
        version: m.version,
        execution,
        exports: [...(e.session.exports || [])],
        submit: (request, opts) => this.submit(e, request, opts),
        call: (name, args = [], opts = {}) =>
          this.submit(e, { export: name, args, buffers: [] }, opts).promise,
        bridge: e.bridge,
        buffers: e.resourceScope.api,
        snapshot: () => this.describe(e),
        unload: () => this.unload(m.id),
      });
      e.publicSession = publicSession;
      return publicSession;
    } catch (error) {
      this.report(e, "load", error);
      await close();
      throw error;
    }
  }
  submit(e, request, options = {}) {
    if (e.closed || e.status !== "active")
      throw Error("Extension session is not active");
    if (e.pending.size >= 32) throw Error("Extension workload queue is full");
    const args = RuntimeUtil.json(request.args ?? [], 65536);
    if (
      !Array.isArray(args) ||
      args.length > 256 ||
      typeof request.export !== "string" ||
      !/^[_a-zA-Z][_a-zA-Z0-9]{0,127}$/.test(request.export)
    )
      throw Error("Invalid workload export/arguments");
    if (
      options.timeout !== undefined &&
      (!Number.isSafeInteger(options.timeout) ||
        options.timeout < 10 ||
        options.timeout > e.manifest.execution.timeoutMs)
    )
      throw Error("Invalid workload timeout");
    if (
      options.priority !== undefined &&
      ![
        "critical",
        "high",
        "normal",
        "low",
        "background",
        0,
        1,
        2,
        3,
        4,
      ].includes(options.priority)
    )
      throw Error("Invalid workload priority");
    const inputs = request.buffers ?? [];
    if (!Array.isArray(inputs) || inputs.length > 16)
      throw Error("Invalid workload buffers");
    let bytes = 0;
    const transfers = [],
      seen = new Set();
    // Validate all handles before detaching anything; foreign/shared/leased buffers
    // cannot accidentally invalidate another extension's resources.
    for (const b of inputs) {
      let n;
      if (b.resource) {
        if (seen.has(b.resource)) throw Error("Duplicate transferred resource");
        seen.add(b.resource);
        const r = e.resourceScope.peek(b.resource);
        if (r.owner !== e.manifest.id || r.shared || r.holders.size !== 1)
          throw Error("Transfer requires exclusive ownership");
        n = r.bytes;
      } else {
        n = b.data?.byteLength ?? b.byteLength;
        if (
          b.data &&
          !(b.data instanceof ArrayBuffer) &&
          !ArrayBuffer.isView(b.data)
        )
          throw Error("Expected binary workload data");
      }
      if (!Number.isSafeInteger(n) || n < 0) throw Error("Invalid buffer size");
      bytes += n;
    }
    const moving = inputs
      .filter((b) => b.resource)
      .reduce((n, b) => n + e.resourceScope.peek(b.resource).bytes, 0);
    if (
      bytes + e.pendingBytes + e.resourceScope.api.snapshot().bytes - moving >
        e.manifest.resources.bufferBytes ||
      bytes +
        this.resources.snapshot().bytes +
        [...this.records.values()].reduce((n, e) => n + e.pendingBytes, 0) -
        moving >
        this.limits.bufferBytes
    )
      throw Error("Workload buffer budget exceeded");
    const buffers = inputs.map((b) => {
      let data;
      if (b.resource) {
        const raw = e.resourceScope.take(b.resource);
        data = new Uint8Array(raw);
        transfers.push(raw);
      } else if (b.data) {
        const a = b.data;
        data = new Uint8Array(
          a instanceof ArrayBuffer ? a : a.buffer,
          a.byteOffset || 0,
          a.byteLength,
        ).slice();
        transfers.push(data.buffer);
      } else {
        data = new Uint8Array(b.byteLength);
        transfers.push(data.buffer);
      }
      return { data, output: !!b.output };
    });
    const worldEpoch = this.runtime.systems["engine:world"].epoch,
      dimension = this.runtime.dimensions.active;
    e.pendingBytes += bytes;
    let native = null,
      cancelled = false,
      timer,
      settled = false,
      rejectCancel;
    const start = performance.now();
    const cancellation = new Promise((_, reject) => {
      rejectCancel = reject;
    });
    cancellation.catch(() => {});
    const handle = {
      promise: null,
      cancel: (
        reason = "Extension workload cancelled; unload and reload before continuing",
      ) => {
        if (settled || cancelled) return false;
        cancelled = true;
        native?.cancel?.();
        e.status = "faulted";
        e.bridge?.close();
        e.controller.abort();
        e.session?.pool?.shutdown();
        rejectCancel(Error(reason));
        return true;
      },
      setPriority: (p, d) => native?.setPriority?.(p, d),
    };
    const run = Promise.resolve().then(async () => {
      if (cancelled || e.closed) throw Error("Extension workload cancelled");
      const value = e.session.execute(
        { op: "call", export: request.export, args, buffers },
        {
          priority: options.priority,
          timeout: options.timeout,
          transfer: transfers,
          signal: e.controller.signal,
        },
      );
      native =
        value && typeof value.cancel === "function" && value.promise
          ? value
          : null;
      const result = await (native ? native.promise : value);
      if (cancelled || e.closed || e.status !== "active")
        throw Error("Stale extension result discarded");
      if (result?.commands?.length) {
        if (
          this.runtime.systems["engine:world"].epoch !== worldEpoch ||
          this.runtime.dimensions.active !== dimension
        )
          throw Error("Stale world bridge commands discarded");
        result.bridge = await e.bridge.batch(result.commands);
        delete result.commands;
      } else if (result?.commands) {
        result.bridge = [];
        delete result.commands;
      }
      if (result?.memoryBytes !== undefined) e.memoryBytes = result.memoryBytes;
      e.completed++;
      e.lastMs = performance.now() - start;
      return result;
    });
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        handle.cancel(
          "Extension workload timed out; unload and reload before continuing",
        );
        reject(Error("Extension workload timed out"));
      }, options.timeout ?? e.manifest.execution.timeoutMs);
    });
    handle.promise = Promise.race([run, cancellation, deadline])
      .catch((error) => {
        e.failed++;
        e.status = e.closed ? "unloaded" : "faulted";
        e.bridge?.close();
        e.session?.pool?.shutdown();
        this.report(e, "execute", error);
        throw error;
      })
      .finally(() => {
        settled = true;
        clearTimeout(timer);
        e.pendingBytes -= bytes;
        e.pending.delete(handle);
      });
    handle.promise.catch(() => {});
    e.pending.add(handle);
    return handle;
  }
  describe(e) {
    return {
      id: e.manifest.id,
      version: e.manifest.version,
      runtime: e.manifest.runtime,
      execution: e.execution,
      status: e.status,
      pending: e.pending.size,
      completed: e.completed,
      failed: e.failed,
      memoryBytes: e.memoryBytes,
      lastMs: e.lastMs ?? null,
      lastError: e.lastError,
      resources:
        e.resourceScope && !e.closed ? e.resourceScope.api.snapshot() : null,
      worker: e.session?.pool?.snapshot() ?? null,
    };
  }
  isSessionOnly(id) {
    return (
      this.records.has(id) &&
      !this.runtime.mods.dependents(id).length &&
      ![...this.runtime.classes.records.values()].some((e) => e.owner === id) &&
      ![...this.runtime.objects.records.values()].some((e) => e.owner === id) &&
      ![...this.runtime.dimensions.records.values()].some(
        (e) => e.owner === id,
      ) &&
      ![...this.runtime.systemRecords.values()].some(
        (e) => e.owner === id && e.save,
      )
    );
  }
  snapshot() {
    return {
      version: 1,
      builtInCompute:
        this.runtime.systems["engine:CoreCompute"]?.snapshot() || null,
      limits: this.limits,
      capabilities: this.capabilities(),
      extensions: [...this.records.values()].map((e) => this.describe(e)),
      resources: this.resources.snapshot(),
      diagnostics: this.diagnostics.slice(),
    };
  }
  unload(id, options = {}) {
    if (!this.records.has(id)) return Promise.resolve(false);
    if (this.records.get(id).status === "loading")
      return Promise.reject(
        Error(
          "Initialization in progress; activation timeout will clean up failed initialization",
        ),
      );
    return this.runtime.mods.unload(id, options);
  }
  // pagehide cannot await asynchronous shutdown. Terminate CPU work immediately;
  // owned normal mod cleanup then revokes bridges/resources. No invisible work.
  suspend() {
    for (const e of this.records.values()) {
      e.controller.abort();
      e.session?.pool?.shutdown();
      e.status = "faulted";
      e.bridge?.close();
      for (const h of e.pending) h.cancel();
    }
  }
}
const ExtensionRuntimes = new ExtensionRuntimeManager(
  VoxelRuntime,
  WorkerManager,
);
Object.defineProperty(VoxelRuntime, "extensions", {
  value: ExtensionRuntimes,
  enumerable: true,
});
VoxelRuntime.registerSystem("engine:extensions", ExtensionRuntimes, {
  metadata: { kind: "multi-language-runtime", apiVersion: 1 },
});
window.addEventListener("pagehide", () => ExtensionRuntimes.suspend());
