// Optional developer example: serve this repository over HTTP, open the game,
// then import this file in the browser console. Nothing executes on import.
export async function installComputeExample(runtime = window.VoxelRuntime) {
  const manifest = await fetch(
    new URL("./extension.json", import.meta.url),
  ).then((r) => {
    if (!r.ok) throw Error("Manifest unavailable");
    return r.json();
  });
  const binary = await fetch(new URL("./compute.wasm", import.meta.url)).then(
    (r) => {
      if (!r.ok) throw Error("WASM unavailable");
      return r.arrayBuffer();
    },
  );
  // Explicit author/host approval. This example intentionally does not fetch or
  // approve arbitrary user-selected code, modify worlds or add UI automatically.
  const extension = await runtime.extensions.load(manifest, {
    trusted: true,
    grants: manifest.capabilities,
    assets: { "compute.wasm": binary },
  });
  return {
    extension,
    async histogram(input) {
      // Ledger makes its own snapshot. A caller's chunk/input buffer is NEVER detached.
      const resource = extension.buffers.create(input);
      const result = await extension.submit(
        {
          export: "histogram",
          args: [{ buffer: 0 }, input.byteLength, { buffer: 1 }],
          buffers: [{ resource }, { byteLength: 256 * 4, output: true }],
        },
        { priority: "low" },
      ).promise;
      return {
        counts: new Uint32Array(result.buffers[1].buffer),
        signals: result.signals,
      };
    },
    checksum(rounds = 10000000) {
      return extension.call("checksum", [rounds], { priority: "background" });
    },
    // C++ sends the same bridge DTO that Lua/Python/future adapters can use.
    inspectWorld() {
      return extension.call("inspect_world");
    },
    unload() {
      return extension.unload();
    },
  };
}
