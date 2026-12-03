/* Independent mod-owned simulations. No swapping of vanilla world/player/scene.
 * Factories supply policy (terrain, physics, rules, rendering); the host supplies
 * scheduling, ownership, revocation, workers and persistence. */
class RuntimeVoxelStore {
  constructor({ maxChunks = 256 } = {}) {
    if (!Number.isInteger(maxChunks) || maxChunks < 1 || maxChunks > 4096)
      throw Error("Invalid voxel chunk budget");
    this.maxChunks = maxChunks;
    this.chunks = new Map();
  }
  address(x, y, z) {
    if (
      ![x, y, z].every(
        (v) => Number.isInteger(v) && v >= -0x800000 && v <= 0x7fffff,
      )
    )
      throw Error("Voxel coordinates must be signed 24-bit integers");
    return {
      key: [Math.floor(x / 16), Math.floor(y / 16), Math.floor(z / 16)].join(
        ",",
      ),
      index: ((x & 15) << 8) | ((y & 15) << 4) | (z & 15),
    };
  }
  get(x, y, z) {
    const a = this.address(x, y, z);
    return this.chunks.get(a.key)?.[a.index] || 0;
  }
  set(x, y, z, value) {
    if (!Number.isInteger(value) || value < 0 || value > 0xffffffff)
      throw Error("Invalid voxel value");
    const a = this.address(x, y, z);
    let c = this.chunks.get(a.key);
    if (!c && value) {
      if (this.chunks.size >= this.maxChunks)
        throw Error("Voxel chunk budget exceeded");
      this.chunks.set(a.key, (c = new Uint32Array(4096)));
    }
    if (c) c[a.index] = value;
  }
  compact() {
    for (const [k, c] of this.chunks)
      if (!c.some(Boolean)) this.chunks.delete(k);
  }
  clear() {
    this.chunks.clear();
  }
  snapshot() {
    this.compact();
    return [...this.chunks].map(([key, c]) => {
      const rle = [];
      let value = c[0],
        count = 0;
      for (const v of c) {
        if (v === value) count++;
        else {
          rle.push(value, count);
          value = v;
          count = 1;
        }
      }
      rle.push(value, count);
      return { key, rle };
    });
  }
  restore(data) {
    if (!Array.isArray(data) || data.length > this.maxChunks)
      throw Error("Invalid voxel snapshot");
    const next = new Map();
    for (const e of data) {
      const coords =
        typeof e?.key === "string" ? e.key.split(",").map(Number) : [];
      if (
        coords.length !== 3 ||
        coords.some((v) => !Number.isInteger(v) || v < -524288 || v > 524287) ||
        coords.join(",") !== e.key ||
        next.has(e.key) ||
        !Array.isArray(e.rle) ||
        !e.rle.length ||
        e.rle.length > 8192 ||
        e.rle.length % 2
      )
        throw Error("Invalid voxel chunk");
      const c = new Uint32Array(4096);
      let offset = 0;
      for (let i = 0; i < e.rle.length; i += 2) {
        const v = e.rle[i],
          n = e.rle[i + 1];
        if (
          !Number.isInteger(v) ||
          v < 0 ||
          v > 0xffffffff ||
          !Number.isInteger(n) ||
          n < 1 ||
          offset + n > 4096
        )
          throw Error("Invalid voxel RLE");
        c.fill(v, offset, offset + n);
        offset += n;
      }
      if (offset !== 4096) throw Error("Incomplete voxel RLE");
      next.set(e.key, c);
    }
    this.chunks = next;
  }
}
class RuntimeSimulations {
  constructor(runtime) {
    this.runtime = runtime;
    this.providers = new Map();
    this.records = new Map();
    this.serial = 0;
    this.focused = null;
    this.constructing = new Set();
    // Host policy, not a world-format constraint. Trusted hosts may replace it.
    this.limits = Object.freeze({
      instances: 16,
      providers: 128,
      stateBytes: 4 * 1024 * 1024,
      maxCatchUp: 4,
    });
  }
  register(owner, id, factory, options = {}) {
    const r = this.runtime;
    r.need(owner, "simulation");
    r.checkOwner(owner, id);
    RuntimeUtil.id(id);
    if (
      typeof factory !== "function" ||
      this.providers.has(id) ||
      this.providers.size >= this.limits.providers
    )
      throw Error("Invalid/duplicate simulation provider");
    const version =
      options.version || r.mods.records.get(owner)?.version || r.version;
    RuntimeUtil.version(version);
    const p = { id, owner, factory, version };
    this.providers.set(id, p);
    return () => {
      if (this.providers.get(id) !== p) return false;
      if ([...this.records.values()].some((e) => e.provider === p))
        throw Error("Simulation provider is in use");
      return this.providers.delete(id);
    };
  }
  permission(e, capability) {
    this.runtime.need(e.owner, capability);
    this.runtime.need(e.provider.owner, capability);
  }
  live(e) {
    if (
      e.disposed ||
      !this.runtime.available(e.owner, true) ||
      !this.runtime.available(e.provider.owner, true)
    )
      throw Error("Simulation handle revoked");
  }
  options(options = {}) {
    const o = RuntimeUtil.json(options, 65536),
      rate = o.tickRate ?? 20;
    if (
      !Number.isFinite(rate) ||
      rate < 1 ||
      rate > 240 ||
      (o.persistent !== undefined && typeof o.persistent !== "boolean") ||
      (o.paused !== undefined && typeof o.paused !== "boolean")
    )
      throw Error("Invalid simulation options");
    return {
      tickRate: rate,
      persistent: o.persistent !== false,
      paused: !!o.paused,
    };
  }
  make(owner, id, providerId, config, options) {
    const r = this.runtime;
    r.need(owner, "simulation");
    r.checkOwner(owner, id);
    RuntimeUtil.id(id);
    const p = this.providers.get(providerId);
    if (!p) throw Error("Missing simulation provider " + providerId);
    r.useOwner(owner, p.owner);
    const e = {
      id,
      owner,
      provider: p,
      config: RuntimeUtil.json(config ?? {}, 65536),
      options: this.options(options),
      status: "paused",
      elapsed: 0,
      ticks: 0,
      accumulator: 0,
      droppedTime: 0,
      epoch: 0,
      scope: "simulation:" + ++this.serial,
      jobs: new Set(),
      cleanups: [],
      services: new Map(),
      scene: null,
      disposed: false,
      callback: false,
    };
    const alive = () => this.live(e),
      scoped =
        (fn) =>
        (...a) => {
          alive();
          return fn(...a);
        };
    const cancel = () => {
      e.epoch++;
      for (const h of e.jobs) h.cancel();
      e.jobs.clear();
      EngineWorkers.cancelScope(e.scope);
    };
    e.cancel = cancel;
    const env = {
      id,
      config: RuntimeUtil.json(e.config),
      provide: scoped((name, value, dispose) => {
        if (
          typeof name !== "string" ||
          !name.length ||
          name.length > 128 ||
          e.services.has(name) ||
          e.services.size >= 128 ||
          (dispose !== undefined && typeof dispose !== "function")
        )
          throw Error("Invalid/duplicate simulation service");
        e.services.set(name, value);
        if (dispose) e.cleanups.push(() => dispose(value));
        return value;
      }),
      get: scoped((name) => {
        if (!e.services.has(name))
          throw Error("Missing simulation service " + name);
        return e.services.get(name);
      }),
      defer: scoped((fn) => {
        if (typeof fn !== "function")
          throw Error("Expected simulation cleanup");
        e.cleanups.push(fn);
      }),
      voxels: scoped((o) => {
        const store = new RuntimeVoxelStore(o);
        e.cleanups.push(() => store.clear());
        return store;
      }),
      invalidate: scoped(cancel),
      input: scoped(() => {
        this.permission(e, "input");
        const active =
          this.focused === e.id &&
          Game.running &&
          Game.ready &&
          !Game.paused &&
          Input.active();
        const mouse = active ? Input.consumeMouse() : [0, 0];
        return {
          active,
          mouse,
          keys: active ? { ...Input.keys } : {},
          buttons: active ? { ...Input.buttons } : {},
          moveX: active ? TouchControls.moveX : 0,
          moveZ: active ? TouchControls.moveZ : 0,
        };
      }),
      submit: scoped((type, options = {}) => {
        this.permission(e, "workers");
        r.useOwner(owner, r.workerOwners.get(type) || "engine");
        r.useOwner(p.owner, r.workerOwners.get(type) || "engine");
        if (e.jobs.size >= 32)
          throw Error("Simulation worker queue budget exceeded");
        const epoch = e.epoch;
        const h = EngineWorkers.submit(type, { ...options, scope: e.scope });
        e.jobs.add(h);
        const promise = h.promise.then((data) => {
          alive();
          if (epoch !== e.epoch) throw Error("Stale simulation job");
          return data;
        });
        promise.catch(() => {});
        h.promise.then(
          () => e.jobs.delete(h),
          () => e.jobs.delete(h),
        );
        return Object.freeze({
          id: h.id,
          requestId: h.requestId,
          promise,
          cancel: () => h.cancel(),
          setPriority: (...args) => {
            alive();
            return h.setPriority(...args);
          },
        });
      }),
    };
    Object.defineProperty(env, "scene", {
      enumerable: true,
      get: () => {
        alive();
        this.permission(e, "render");
        return e.scene || (e.scene = new THREE.Scene());
      },
    });
    Object.defineProperty(env, "camera", {
      enumerable: true,
      get: () => {
        alive();
        this.permission(e, "render");
        return (
          e.camera ||
          (e.camera = new THREE.PerspectiveCamera(70, 1, 0.05, 2000))
        );
      },
    });
    e.env = Object.freeze(env);
    try {
      const result = r.call(p.owner, "simulation:create:" + id, () =>
        p.factory(e.env),
      );
      if (!result.ok) throw result.error;
      e.adapter = result.value;
      if (!e.adapter || typeof e.adapter !== "object")
        throw Error("Simulation factory must return an adapter");
      for (const key of [
        "update",
        "tick",
        "render",
        "command",
        "serialize",
        "restore",
        "dispose",
      ])
        if (
          e.adapter[key] !== undefined &&
          typeof e.adapter[key] !== "function"
        )
          throw Error("Invalid simulation callback " + key);
      if (e.options.persistent && (!e.adapter.serialize || !e.adapter.restore))
        throw Error("Persistent simulations need serialize and restore");
      e.status = e.options.paused ? "paused" : "running";
      e.handle = this.handle(e);
      return e;
    } catch (error) {
      this.dispose(e);
      throw error;
    }
  }
  create(owner, id, type, config = {}, options = {}) {
    if (
      this.records.has(id) ||
      this.constructing.has(id) ||
      this.records.size + this.constructing.size >= this.limits.instances
    )
      throw Error("Duplicate simulation or instance budget exceeded");
    this.constructing.add(id);
    try {
      const e = this.make(owner, id, type, config, options);
      this.records.set(id, e);
      return e.handle;
    } finally {
      this.constructing.delete(id);
    }
  }
  invoke(e, method, ...args) {
    if (!e.adapter?.[method]) return { ok: true };
    if (e.callback) throw Error("Reentrant simulation callback");
    e.callback = true;
    try {
      const result = this.runtime.call(
        e.provider.owner,
        "simulation:" + method + ":" + e.id,
        () => e.adapter[method](...args),
      );
      if (!result.ok) {
        if (this.records.get(e.id) === e && this.focused === e.id)
          this.focused = null;
        e.status = "faulted";
        e.cancel();
      }
      return result;
    } finally {
      e.callback = false;
    }
  }
  handle(e) {
    const guard =
      (fn) =>
      (...args) => {
        this.live(e);
        if (this.records.get(e.id) !== e)
          throw Error("Simulation handle revoked");
        return fn(...args);
      };
    return Object.freeze({
      id: e.id,
      info: guard(() => this.describe(e)),
      get: guard((name) => e.env.get(name)),
      focus: guard(() => {
        this.permission(e, "input");
        this.permission(e, "render");
        if (!Game.running || !Game.ready || e.status === "faulted")
          throw Error("Focus requires a ready game and healthy simulation");
        this.focused = e.id;
      }),
      release: guard(() => {
        if (this.focused === e.id) this.focused = null;
      }),
      pause: guard(() => {
        if (e.status === "running") e.status = "paused";
      }),
      resume: guard(() => {
        if (e.status === "faulted") throw Error("Recreate faulted simulation");
        e.status = "running";
      }),
      command: guard((data) => {
        if (e.status === "faulted") throw Error("Simulation faulted");
        const r = this.invoke(e, "command", RuntimeUtil.json(data, 65536));
        if (!r.ok) throw r.error;
        return RuntimeUtil.json(r.value ?? null, 65536);
      }),
      render: guard((options) => this.render(e, options)),
      destroy: guard(() => {
        if (e.callback)
          throw Error("Cannot destroy simulation inside its callback");
        this.records.delete(e.id);
        this.dispose(e);
        return true;
      }),
    });
  }
  describe(e) {
    return {
      id: e.id,
      owner: e.owner,
      provider: e.provider.id,
      version: e.provider.version,
      status: e.status,
      focused: this.focused === e.id,
      persistent: e.options.persistent,
      tickRate: e.options.tickRate,
      elapsed: e.elapsed,
      ticks: e.ticks,
      droppedTime: e.droppedTime,
      pending: e.jobs.size,
    };
  }
  list() {
    return [...this.records.values()].map((e) => this.describe(e));
  }
  advance(dt) {
    if (!Number.isFinite(dt) || dt < 0) return;
    for (const e of [...this.records.values()]) {
      if (
        e.status !== "running" ||
        !this.runtime.available(e.owner) ||
        !this.runtime.available(e.provider.owner)
      )
        continue;
      const step = Math.min(dt, 0.25);
      e.droppedTime += dt - step;
      e.elapsed += step;
      if (
        !this.invoke(e, "update", step).ok ||
        this.records.get(e.id) !== e ||
        e.status !== "running"
      )
        continue;
      e.accumulator += step;
      const interval = 1 / e.options.tickRate;
      let count = 0;
      while (
        e.accumulator + 1e-10 >= interval &&
        count++ < this.limits.maxCatchUp &&
        e.status === "running" &&
        this.records.get(e.id) === e
      ) {
        e.accumulator = Math.max(0, e.accumulator - interval);
        e.ticks++;
        if (!this.invoke(e, "tick", interval).ok) break;
      }
      if (e.accumulator >= interval) {
        const dropped = Math.floor(e.accumulator / interval) * interval;
        e.accumulator -= dropped;
        e.droppedTime += dropped;
      }
    }
  }
  exclusive() {
    const e = this.records.get(this.focused);
    return !!(
      Game.running &&
      Game.ready &&
      e &&
      !e.disposed &&
      e.status !== "faulted" &&
      this.runtime.available(e.owner) &&
      this.runtime.available(e.provider.owner)
    );
  }
  present(dt) {
    if (!this.exclusive()) return false;
    const e = this.records.get(this.focused),
      camera = e.env.camera;
    camera.aspect =
      Game.renderer.domElement.width /
      Math.max(1, Game.renderer.domElement.height);
    camera.updateProjectionMatrix();
    try {
      this.render(e, { camera, dt });
    } catch (error) {
      e.status = "faulted";
      this.focused = null;
      this.runtime.report(e.owner, "simulation:presentation", error);
    }
    return true;
  }
  render(
    e,
    { camera, target = null, dt = 0, viewport = null, clear = true } = {},
  ) {
    this.permission(e, "render");
    if (e.status === "faulted") throw Error("Simulation faulted");
    if (
      !camera?.isCamera ||
      !Number.isFinite(dt) ||
      dt < 0 ||
      (viewport &&
        (!Array.isArray(viewport) ||
          viewport.length !== 4 ||
          !viewport.every(Number.isFinite) ||
          viewport[2] <= 0 ||
          viewport[3] <= 0)) ||
      (target !== null && !target.isWebGLRenderTarget)
    )
      throw Error("Invalid simulation render request");
    const r = Game.renderer;
    if (!r) throw Error("Renderer not initialized");
    const oldTarget = r.getRenderTarget(),
      oldFace = r.getActiveCubeFace(),
      oldMip = r.getActiveMipmapLevel(),
      oldViewport = r.getViewport(new THREE.Vector4()),
      oldScissor = r.getScissor(new THREE.Vector4()),
      scissorTest = r.getScissorTest(),
      autoClear = r.autoClear,
      color = r.getClearColor(new THREE.Color()).clone(),
      alpha = r.getClearAlpha(),
      xr = r.xr.enabled;
    try {
      r.xr.enabled = false;
      r.setRenderTarget(target);
      if (viewport) {
        r.setViewport(...viewport);
        r.setScissor(...viewport);
        r.setScissorTest(true);
      } else r.setScissorTest(false);
      r.autoClear = !!clear;
      const scene = e.env.scene;
      const result = e.adapter.render
        ? this.invoke(e, "render", { renderer: r, scene, camera, target, dt })
        : this.runtime.call(e.provider.owner, "simulation:render:" + e.id, () =>
            r.render(scene, camera),
          );
      if (!result.ok) {
        e.status = "faulted";
        e.cancel();
        throw result.error;
      }
    } finally {
      r.setRenderTarget(oldTarget, oldFace, oldMip);
      r.setViewport(oldViewport);
      r.setScissor(oldScissor);
      r.setScissorTest(scissorTest);
      r.autoClear = autoClear;
      r.setClearColor(color, alpha);
      r.xr.enabled = xr;
    }
  }
  snapshot() {
    return [...this.records.values()]
      .filter((e) => e.options.persistent)
      .map((e) => {
        if (e.status === "faulted")
          throw Error("Cannot save faulted simulation " + e.id);
        const result = this.invoke(e, "serialize");
        if (!result.ok) throw Error("Simulation serialization failed " + e.id);
        return {
          id: e.id,
          owner: e.owner,
          provider: e.provider.id,
          version: e.provider.version,
          config: e.config,
          focused: this.focused === e.id,
          options: { ...e.options, paused: e.status !== "running" },
          elapsed: e.elapsed,
          ticks: e.ticks,
          accumulator: e.accumulator,
          droppedTime: e.droppedTime,
          state: RuntimeUtil.json(result.value, this.limits.stateBytes),
        };
      });
  }
  validate(data, owners) {
    if (!Array.isArray(data) || data.length > this.limits.instances)
      throw Error("Invalid saved simulation budget");
    const ids = new Set();
    let focused = 0;
    for (const s of data) {
      RuntimeUtil.id(s.id);
      const p = this.providers.get(s.provider);
      if (
        ids.has(s.id) ||
        !owners.has(s.owner) ||
        !p ||
        !owners.has(p.owner) ||
        p.version !== s.version ||
        !s.id.startsWith(s.owner + ":")
      )
        throw Error("Missing/incompatible simulation provider or owner");
      ids.add(s.id);
      if (
        (s.focused !== undefined && typeof s.focused !== "boolean") ||
        (s.focused && ++focused > 1)
      )
        throw Error("Invalid saved simulation focus");
      if (s.focused) {
        this.permission({ owner: s.owner, provider: p }, "render");
        this.permission({ owner: s.owner, provider: p }, "input");
      }
      this.runtime.need(s.owner, "simulation");
      this.runtime.useOwner(s.owner, p.owner);
      this.options(s.options);
      if (s.options?.persistent === false)
        throw Error("Session-only simulation in save");
      RuntimeUtil.json(s.config, 65536);
      RuntimeUtil.json(s.state, this.limits.stateBytes);
      if (
        ![s.elapsed, s.accumulator, s.droppedTime].every(
          (v) => Number.isFinite(v) && v >= 0,
        ) ||
        s.accumulator >= 1 / (s.options?.tickRate ?? 20) ||
        !Number.isSafeInteger(s.ticks) ||
        s.ticks < 0
      )
        throw Error("Invalid saved simulation clock");
    }
  }
  restore(data) {
    // Stage all instances before replacing live ones. A bad provider cannot leave
    // half the independent worlds restored. Caller validates versions first.
    const staged = [];
    try {
      for (const s of data) {
        const e = this.make(s.owner, s.id, s.provider, s.config, s.options);
        staged.push(e);
        const result = this.invoke(
          e,
          "restore",
          RuntimeUtil.json(s.state, this.limits.stateBytes),
        );
        if (!result.ok) throw result.error;
        Object.assign(e, {
          elapsed: s.elapsed,
          ticks: s.ticks,
          accumulator: s.accumulator,
          droppedTime: s.droppedTime,
        });
      }
    } catch (error) {
      for (const e of staged) this.dispose(e);
      throw error;
    }
    this.reset();
    for (const e of staged) this.records.set(e.id, e);
    this.focused = data.find((s) => s.focused)?.id || null;
  }
  dispose(e) {
    if (e.disposed) return;
    if (
      this.focused === e.id &&
      (!this.records.has(e.id) || this.records.get(e.id) === e)
    )
      this.focused = null;
    e.disposed = true;
    e.cancel();
    if (e.adapter?.dispose)
      this.runtime.call(e.provider.owner, "simulation:dispose:" + e.id, () =>
        e.adapter.dispose(),
      );
    for (const fn of e.cleanups.reverse())
      this.runtime.call(e.owner, "simulation:cleanup:" + e.id, fn);
    e.cleanups.length = 0;
    e.services.clear();
    e.scene?.clear();
  }
  reset() {
    this.focused = null;
    const records = [...this.records.values()];
    this.records.clear();
    for (const e of records) this.dispose(e);
  }
  canRemove(owner, discard) {
    if (
      !discard &&
      [...this.records.values()].some(
        (e) =>
          (e.owner === owner || e.provider.owner === owner) &&
          e.options.persistent,
      )
    )
      throw Error(
        "Export persistent simulations and explicitly discardState before unloading",
      );
  }
  removeOwner(owner) {
    for (const [id, e] of [...this.records])
      if (e.owner === owner || e.provider.owner === owner) {
        this.records.delete(id);
        this.dispose(e);
      }
  }
  context(owner, check, track) {
    return Object.freeze({
      register: (id, factory, options) => {
        check("simulation");
        return track(this.register(owner, id, factory, options));
      },
      create: (id, type, config, options) => {
        check("simulation");
        return this.create(owner, id, type, config, options);
      },
      get: (id) => {
        check("simulation");
        const e = this.records.get(id);
        if (!e || e.owner !== owner)
          throw Error("Simulation ownership violation");
        return e.handle;
      },
      list: () => {
        check("simulation");
        return this.list().filter((e) => e.owner === owner);
      },
    });
  }
}
