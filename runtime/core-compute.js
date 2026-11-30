/* Built-in CPU backends, independent of mods. One lazy WASM instance per
 * existing native worker; main keeps the yielding JavaScript implementation.
 * Calibration includes copies/allocation, and may correctly prefer JavaScript. */
function* coreNormalSteps(position, index, normal) {
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3,
      c = index[i + 1] * 3,
      d = index[i + 2] * 3;
    const ax = position[d] - position[c],
      ay = position[d + 1] - position[c + 1],
      az = position[d + 2] - position[c + 2];
    const bx = position[a] - position[c],
      by = position[a + 1] - position[c + 1],
      bz = position[a + 2] - position[c + 2];
    const nx = ay * bz - az * by,
      ny = az * bx - ax * bz,
      nz = ax * by - ay * bx;
    for (const k of [a, c, d]) {
      normal[k] += nx;
      normal[k + 1] += ny;
      normal[k + 2] += nz;
    }
    if (i % 6144 === 0) yield;
  }
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i += 3) {
    const length = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
    for (let j = 0; j < 3; j++) {
      normal[i + j] /= length;
      min[j] = Math.min(min[j], position[i + j]);
      max[j] = Math.max(max[j], position[i + j]);
    }
    if (i % 12288 === 0) yield;
  }
  return { normal, min, max };
}
function coreRleJS(arr) {
  const out = [];
  let value = arr[0],
    count = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === value && count < 65535) count++;
    else {
      out.push(value, count);
      value = arr[i];
      count = 1;
    }
  }
  out.push(value, count);
  return out;
}
function createCoreCompute(encoded, worker) {
  const counters = {
    wasmNormals: 0,
    jsNormals: 0,
    wasmRle: 0,
    jsRle: 0,
    oversized: 0,
  };
  const policy = { normals: false, rleSparse: false, rleDense: false };
  const normalProfiles = {};
  const benchmarks = {},
    observed = new Map(),
    totals = { wasmNormals: 0, wasmRle: 0, jsNormals: 0, jsRle: 0 };
  const id = Math.random().toString(36).slice(2);
  let api = null,
    promise = null,
    status = worker ? "waiting-for-work" : "coordinator",
    error = null,
    scratch = 0,
    lastWorker = null;
  const limit = 32 * 1024 * 1024;
  const drain = (iterator) => {
    let n;
    do {
      n = iterator.next();
    } while (!n.done);
    return n.value;
  };
  const reserve = (bytes) => {
    if (bytes > limit - scratch) {
      counters.oversized++;
      return false;
    }
    const needed = scratch + bytes,
      available = api.memory.buffer.byteLength;
    if (needed > available)
      api.memory.grow(Math.ceil((needed - available) / 65536));
    return true;
  };
  const rawNormals = (p, idx) => {
    const pp = scratch,
      ip = pp + p.byteLength,
      np = ip + idx.byteLength,
      bp = (np + p.byteLength + 7) & ~7;
    if (!reserve(bp + 48 - scratch)) return null;
    new Float32Array(api.memory.buffer, pp, p.length).set(p);
    new Uint32Array(api.memory.buffer, ip, idx.length).set(idx);
    if (!api.mesh_normals(pp, p.length / 3, ip, idx.length, np, bp))
      return null;
    const bounds = new Float64Array(api.memory.buffer, bp, 6);
    return {
      normal: new Float32Array(api.memory.buffer, np, p.length).slice(),
      min: [bounds[0], bounds[1], bounds[2]],
      max: [bounds[3], bounds[4], bounds[5]],
    };
  };
  const rawRle = (arr) => {
    const output = (scratch + arr.length + 3) & ~3;
    if (!reserve(output + arr.length * 8 - scratch)) return null;
    new Uint8Array(api.memory.buffer, scratch, arr.length).set(arr);
    const count = api.encode_rle(scratch, arr.length, output);
    if (count > arr.length * 2) throw Error("Invalid built-in RLE result");
    return Array.from(new Uint32Array(api.memory.buffer, output, count));
  };
  const fail = (e) => {
    status = "javascript-fallback";
    error = String(e.message || e).slice(0, 256);
    api = null;
    for (const key in policy) policy[key] = false;
  };
  const measure = (fn) => {
    const values = [];
    for (let sample = 0; sample < 3; sample++) {
      const start = performance.now();
      for (let r = 0; r < 4; r++) fn();
      values.push((performance.now() - start) / 4);
    }
    return values.sort((a, b) => a - b)[1];
  };
  const compare = (name, js, wasm) => {
    for (let i = 0; i < 3; i++) {
      js();
      wasm();
    }
    const jsMs = measure(js),
      wasmMs = measure(wasm);
    benchmarks[name] = {
      jsMs,
      wasmMs,
      speedup: wasmMs > 0 ? jsMs / wasmMs : 0,
    };
    policy[name] = jsMs > 0 && wasmMs > 0 && wasmMs < jsMs * 0.85;
  };
  async function initialize() {
    if (!worker) return;
    try {
      if (typeof WebAssembly !== "object")
        throw Error("WebAssembly unavailable");
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      const { instance } = await WebAssembly.instantiate(bytes, {});
      api = instance.exports;
      scratch = api.scratch();
      const p = new Float32Array(4096 * 3),
        idx = new Uint32Array(1024 * 6);
      for (let q = 0; q < 1024; q++) {
        const k = q * 12,
          x = q % 32,
          y = Math.floor(q / 32);
        p.set([x, y, 0.1, x + 1, y, 0.2, x + 1, y + 1, 0.3, x, y + 1, 0.1], k);
        idx.set(
          [q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3],
          q * 6,
        );
      }
      const jsNormals = () =>
          drain(coreNormalSteps(p, idx, new Float32Array(p.length))),
        wasmNormals = () => rawNormals(p, idx);
      const expected = jsNormals(),
        actual = wasmNormals();
      if (
        !actual ||
        !expected.normal.every(
          (n, i) => Math.abs(n - actual.normal[i]) < 1e-6,
        ) ||
        expected.min.some((n, i) => n !== actual.min[i]) ||
        expected.max.some((n, i) => n !== actual.max[i])
      )
        throw Error("Built-in normal parity check failed");
      compare("normals", jsNormals, wasmNormals);
      // Give the existing scheduler/cancellation protocol a turn between probes.
      await new Promise((resolve) => setTimeout(resolve, 0));
      for (const [name, sparse] of [
        ["rleSparse", true],
        ["rleDense", false],
      ]) {
        const data = Uint8Array.from({ length: 32768 }, (_, i) =>
          sparse ? (i >> 7) % 8 : (i * 17) % 251,
        );
        const expectedRle = coreRleJS(data),
          actualRle = rawRle(data);
        if (
          !actualRle ||
          expectedRle.length !== actualRle.length ||
          expectedRle.some((v, i) => v !== actualRle[i])
        )
          throw Error("Built-in RLE parity check failed");
        compare(
          name,
          () => coreRleJS(data),
          () => rawRle(data),
        );
      }
      status = "ready";
    } catch (e) {
      fail(e);
    }
  }
  return {
    get ready() {
      return promise || (promise = initialize());
    },
    normals(position, index) {
      if (
        api &&
        status === "ready" &&
        policy.normals &&
        position instanceof Float32Array &&
        index instanceof Uint32Array &&
        position.length >= 12288 &&
        position.length % 3 === 0 &&
        index.length % 3 === 0
      ) {
        try {
          // Refine the synthetic startup probe against real geometry sizes.
          // Cache only timings, never chunk buffers. A JS win stays JS.
          const key = String(
            Math.min(8, Math.floor(Math.log2(position.length / 12288))),
          );
          let decision = normalProfiles[key];
          if (!decision) {
            const jsTimes = [],
              wasmTimes = [];
            let jsResult, wasmResult;
            const js = () => {
              const start = performance.now();
              jsResult = drain(
                coreNormalSteps(
                  position,
                  index,
                  new Float32Array(position.length),
                ),
              );
              jsTimes.push(performance.now() - start);
            };
            const wasm = () => {
              const start = performance.now();
              wasmResult = rawNormals(position, index);
              wasmTimes.push(performance.now() - start);
            };
            for (let i = 0; i < 3; i++) {
              if (i % 2) {
                wasm();
                js();
              } else {
                js();
                wasm();
              }
            }
            const jsMs = jsTimes.sort((a, b) => a - b)[1],
              wasmMs = wasmTimes.sort((a, b) => a - b)[1];
            const valid =
              wasmResult &&
              jsResult.normal.every(
                (v, i) => Math.abs(v - wasmResult.normal[i]) < 1e-6,
              ) &&
              jsResult.min.every((v, i) => v === wasmResult.min[i]) &&
              jsResult.max.every((v, i) => v === wasmResult.max[i]);
            decision = normalProfiles[key] = {
              jsMs,
              wasmMs,
              wasm: !!valid && wasmMs > 0 && wasmMs < jsMs * 0.8,
              vertices: position.length / 3,
            };
            if (decision.wasm) {
              counters.wasmNormals++;
              return wasmResult;
            }
            counters.jsNormals++;
            return jsResult;
          }
          if (decision.wasm) {
            const result = rawNormals(position, index);
            if (result) {
              counters.wasmNormals++;
              return result;
            }
          }
        } catch (e) {
          fail(e);
        }
      }
      counters.jsNormals++;
      return null;
    },
    rle(arr) {
      if (
        api &&
        status === "ready" &&
        arr instanceof Uint8Array &&
        arr.length >= 4096
      ) {
        let changes = 0;
        const sample = Math.min(1024, arr.length);
        for (let i = 1; i < sample; i++) if (arr[i] !== arr[i - 1]) changes++;
        if (policy[changes < sample * 0.2 ? "rleSparse" : "rleDense"]) {
          try {
            const result = rawRle(arr);
            if (result) {
              counters.wasmRle++;
              return result;
            }
          } catch (e) {
            fail(e);
          }
        }
      }
      counters.jsRle++;
      return null;
    },
    observe(info) {
      if (
        !info ||
        info.id === id ||
        info.status === "coordinator" ||
        typeof info.id !== "string" ||
        !info.counters
      )
        return;
      const prior = observed.get(info.id) || {};
      for (const key of Object.keys(totals)) {
        const value = info.counters[key];
        if (Number.isSafeInteger(value) && value >= 0)
          totals[key] += Math.max(0, value - (prior[key] || 0));
      }
      observed.set(info.id, { ...info.counters });
      if (observed.size > 32) observed.delete(observed.keys().next().value);
      lastWorker = info;
    },
    snapshot() {
      return {
        id,
        status,
        error,
        policy: { ...policy },
        benchmarks: JSON.parse(JSON.stringify(benchmarks)),
        normalProfiles: JSON.parse(JSON.stringify(normalProfiles)),
        counters: { ...counters },
        memoryBytes: api?.memory.buffer.byteLength || 0,
        limit,
        totals: { ...totals },
        lastWorker,
      };
    },
  };
}
