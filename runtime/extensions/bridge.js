/* Versioned DTO bridge. All authority stays in the existing ModContext/Core.
 * No arbitrary system method invocation, reflection, eval or Three object RPC. */
class ExtensionBridge {
  constructor(runtime) {
    this.runtime = runtime;
    this.endpoints = new Map();
    this.installCore();
  }
  register(name, permissions, handler) {
    if (
      !/^[a-z][a-zA-Z0-9_.:-]{0,95}$/.test(name) ||
      this.endpoints.has(name) ||
      typeof handler !== "function" ||
      !Array.isArray(permissions) ||
      permissions.some((p) => !this.runtime.capabilities.includes(p))
    )
      throw Error("Invalid/duplicate bridge endpoint");
    const e = { permissions: [...permissions], handler };
    this.endpoints.set(name, e);
    return () => {
      if (this.endpoints.get(name) === e) this.endpoints.delete(name);
    };
  }
  open(ctx, manifest) {
    let closed = false,
      binding = null;
    const subscriptions = new Map(),
      events = [];
    const clean = () => {
      if (closed) return;
      closed = true;
      binding?.close();
      for (const off of subscriptions.values()) off();
      subscriptions.clear();
      events.length = 0;
    };
    ctx.defer(clean);
    const state = {
      ctx,
      manifest,
      subscriptions,
      events,
      binding: () => binding || (binding = ctx.bindings.open()),
    };
    const request = async (message) => {
      if (closed) throw Error("Bridge revoked");
      const m = RuntimeUtil.json(message, 65536),
        e = this.endpoints.get(m.method);
      if (!e) throw Error("Unknown bridge endpoint");
      if (e.permissions.some((p) => !manifest.capabilities.includes(p)))
        throw Error("Bridge capability denied");
      const result = await e.handler(state, m.params ?? null);
      if (closed) throw Error("Bridge revoked");
      return RuntimeUtil.json(result === undefined ? null : result, 65536);
    };
    return Object.freeze({
      version: 1,
      request,
      async batch(messages) {
        if (!Array.isArray(messages) || messages.length > 128)
          throw Error("Bridge batch limit exceeded");
        const out = [];
        for (const m of messages) {
          try {
            out.push({ ok: true, value: await request(m) });
          } catch (e) {
            out.push({ ok: false, error: String(e.message).slice(0, 512) });
          }
        }
        return out;
      },
      close: clean,
    });
  }
  installCore() {
    const reg = (n, p, f) => this.register("core." + n, p, f),
      owned = (s, id) => {
        const o = s.ctx.entities.list().find((o) => o.runtimeId === id);
        if (!o) throw Error("Unknown owned entity");
        return o;
      };
    reg("discover", [], (s) => ({
      version: 1,
      api: s.ctx.version,
      endpoints: [...this.endpoints]
        .filter(([, e]) =>
          e.permissions.every((p) => s.manifest.capabilities.includes(p)),
        )
        .map(([name, e]) => ({ name, capabilities: e.permissions })),
      classes: s.ctx
        .discover()
        .classes.map((c) => ({ id: c.id, owner: c.owner, kind: c.kind })),
    }));
    reg("mod.info", [], (s) => ({
      id: s.ctx.id,
      version: s.ctx.version,
      runtime: s.manifest.runtime,
    }));
    reg("binding", ["bindings"], (s, p) => s.binding().request(p));
    reg("world.read", ["systems"], (s, p) => {
      if (!Array.isArray(p?.positions) || p.positions.length > 256)
        throw Error("Expected at most 256 block positions");
      const w = s.ctx.systems.get("engine:world"),
        game = s.ctx.systems.get("engine:Game"),
        dimensions = s.ctx.discover().dimensions,
        active = dimensions.find((d) => d.active)?.id;
      return {
        epoch: w.epoch || 0,
        dimension: active,
        ready: game.ready,
        blocks: p.positions.map((v) => {
          if (
            !Array.isArray(v) ||
            v.length !== 3 ||
            !v.every(Number.isSafeInteger) ||
            Math.abs(v[0]) > 1000000 ||
            Math.abs(v[2]) > 1000000 ||
            v[1] < 0 ||
            v[1] >= 128
          )
            throw Error("Invalid block position");
          return w.isLoaded(v[0], v[2]) ? w.getBlock(...v) : null;
        }),
      };
    });
    reg("world.setBlocks", ["systems"], (s, p) => {
      const w = s.ctx.systems.get("engine:world"),
        blocks = s.ctx.systems.get("engine:Blocks"),
        game = s.ctx.systems.get("engine:Game"),
        active = s.ctx.discover().dimensions.find((d) => d.active)?.id;
      if (!game.ready || p?.epoch !== (w.epoch || 0) || p?.dimension !== active)
        throw Error("Stale/unready world edit");
      if (!Array.isArray(p.blocks) || p.blocks.length > 256)
        throw Error("Expected at most 256 block edits");
      for (const b of p.blocks)
        if (
          !Array.isArray(b) ||
          b.length < 4 ||
          b.length > 5 ||
          !b.every(Number.isSafeInteger) ||
          Math.abs(b[0]) > 1000000 ||
          Math.abs(b[2]) > 1000000 ||
          b[1] < 0 ||
          b[1] >= 128 ||
          !blocks.byId[b[3]] ||
          (b[4] ?? 0) < 0 ||
          (b[4] ?? 0) > 15 ||
          !w.isLoaded(b[0], b[2])
        )
          throw Error("Invalid/unloaded block edit");
      // Native edit path handles lighting, tiles, height, mesh revisions and events.
      return p.blocks.map((b) => w.setBlock(b[0], b[1], b[2], b[3], b[4] ?? 0));
    });
    reg("dimensions.current", ["dimensions"], (s) =>
      s.ctx.dimensions.current(),
    );
    reg("dimensions.create", ["dimensions"], (s, p) => {
      const d = s.ctx.dimensions.create(p.id, p.classId, p.options);
      return { id: d.runtimeId || p.id };
    });
    reg("dimensions.transition", ["dimensions"], (s, p) =>
      s.ctx.dimensions.transition(p.id, p.position),
    );
    reg("entities.list", ["entities"], (s) =>
      s.ctx.entities
        .list()
        .map((o) => ({
          id: o.runtimeId,
          x: o.x,
          y: o.y,
          z: o.z,
          vx: o.vx,
          vy: o.vy,
          vz: o.vz,
        })),
    );
    reg("entities.spawn", ["entities"], (s, p) => ({
      id: s.ctx.entities.spawn(p.classId, p.data).runtimeId,
    }));
    reg("entities.destroy", ["entities"], (s, p) =>
      s.ctx.entities.destroy(owned(s, p.id)),
    );
    reg("physics.move", ["entities", "physics"], (s, p) => {
      const o = owned(s, p.id);
      s.ctx.physics.move(o, p.dx, p.dy, p.dz);
      return { x: o.x, y: o.y, z: o.z, onGround: o.onGround };
    });
    reg("events.emit", ["events"], (s, p) => {
      s.ctx.events.emit(p.name, p.data);
      return null;
    });
    reg("events.subscribe", ["events"], (s, p) => {
      if (
        typeof p?.name !== "string" ||
        p.name.length > 128 ||
        s.subscriptions.size >= 32 ||
        s.subscriptions.has(p.name)
      )
        throw Error("Invalid/duplicate event subscription");
      const off = s.ctx.events.on(p.name, (...args) => {
        try {
          const data = RuntimeUtil.json(args, 8192);
          if (s.events.length === 128) s.events.shift();
          s.events.push({ name: p.name, data });
        } catch {}
      });
      s.subscriptions.set(p.name, off);
      return true;
    });
    reg("events.poll", ["events"], (s) => s.events.splice(0, 8));
    reg("events.unsubscribe", ["events"], (s, p) => {
      s.subscriptions.get(p.name)?.();
      return s.subscriptions.delete(p.name);
    });
    reg("resources.register", ["resources"], (s, p) => {
      s.ctx.resources.register(p.id, RuntimeUtil.json(p.data), () => {});
      return p.id;
    });
    reg("resources.get", ["resources"], (s, p) => s.ctx.resources.get(p.id));
  }
}
