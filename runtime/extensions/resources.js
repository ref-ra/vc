/* Extension resource ledger. Shared with (not a replacement for) ctx.resources.
 * Raw engine arrays are never accepted in transfer lists. Only ledger-owned,
 * exclusive ArrayBuffers can be moved; dependency leases pin shared assets. */
class ExtensionResources {
  constructor(maxBytes, externalBytes, ownerExternalBytes) {
    this.maxBytes = maxBytes;
    this.externalBytes = externalBytes;
    this.ownerExternalBytes = ownerExternalBytes;
    this.records = new Map();
    this.serial = 0;
    this.owners = new Map();
  }
  scope(ctx, limits) {
    const owner = ctx.id,
      ledger = this,
      state = { bytes: 0, peak: 0, closed: false, ids: new Set() };
    if (this.owners.has(owner)) throw Error("Resource scope already exists");
    this.owners.set(owner, state);
    const check = () => {
      if (state.closed) throw Error("Resource scope revoked");
    };
    const release = (id) => {
      const e = ledger.records.get(id);
      if (!e || !state.ids.has(id)) throw Error("Resource ownership violation");
      state.ids.delete(id);
      e.holders.delete(owner);
      state.bytes -= e.bytes;
      if (!e.holders.size) ledger.records.delete(id);
    };
    const account = (n) => {
      check();
      if (
        !Number.isSafeInteger(n) ||
        n < 0 ||
        state.bytes + ledger.ownerExternalBytes(owner) + n >
          limits.bufferBytes ||
        ledger.snapshot().bytes + ledger.externalBytes() + n > ledger.maxBytes
      )
        throw Error("Extension buffer budget exceeded");
    };
    const find = (id) => {
      check();
      const e = ledger.records.get(id);
      if (!e || !state.ids.has(id)) throw Error("Unknown or foreign resource");
      return e;
    };
    const api = Object.freeze({
      create(value, { shared = false } = {}) {
        const n = typeof value === "number" ? value : value?.byteLength;
        account(n);
        if (
          shared &&
          !(
            globalThis.crossOriginIsolated === true &&
            typeof SharedArrayBuffer === "function"
          )
        )
          throw Error("Shared memory requires cross-origin isolation");
        const b = shared ? new SharedArrayBuffer(n) : new ArrayBuffer(n);
        if (typeof value !== "number") {
          if (!(value instanceof ArrayBuffer) && !ArrayBuffer.isView(value))
            throw Error("Expected binary data");
          new Uint8Array(b).set(
            value instanceof ArrayBuffer
              ? new Uint8Array(value)
              : new Uint8Array(
                  value.buffer,
                  value.byteOffset,
                  value.byteLength,
                ),
          );
        }
        const id = owner + ":buffer." + ++ledger.serial,
          e = { owner, bytes: n, buffer: b, shared, holders: new Set([owner]) };
        ledger.records.set(id, e);
        state.ids.add(id);
        state.bytes += n;
        state.peak = Math.max(state.peak, state.bytes);
        return id;
      },
      retain(id) {
        check();
        if (state.ids.has(id)) throw Error("Resource already retained");
        const e = ledger.records.get(id);
        if (!e) throw Error("Missing shared asset");
        ctx.resources.get(e.owner + ":extension-resources");
        account(e.bytes);
        e.holders.add(owner);
        state.ids.add(id);
        state.bytes += e.bytes;
        state.peak = Math.max(state.peak, state.bytes);
        return id;
      },
      copy(id) {
        return new Uint8Array(find(id).buffer).slice();
      },
      shared(id) {
        const e = find(id);
        if (!e.shared) throw Error("Resource is not shared memory");
        return e.buffer;
      },
      // Internal move is intentionally not exposed by the public session.
      release,
      snapshot() {
        check();
        return { bytes: state.bytes, peak: state.peak, count: state.ids.size };
      },
    });
    ctx.resources.register(
      owner + ":extension-resources",
      Object.freeze({ owner, kind: "extension-ledger" }),
      () => {
        if (state.closed) return;
        for (const id of [...state.ids]) release(id);
        state.closed = true;
        ledger.owners.delete(owner);
      },
    );
    return {
      api,
      take(id) {
        const e = find(id);
        if (e.owner !== owner || e.shared || e.holders.size !== 1)
          throw Error("Transfer requires an exclusively owned ArrayBuffer");
        const b = e.buffer;
        release(id);
        return b;
      },
      peek: find,
    };
  }
  snapshot() {
    return {
      owners: this.owners.size,
      resources: this.records.size,
      bytes: [...this.records.values()].reduce((n, e) => n + e.bytes, 0),
    };
  }
}
