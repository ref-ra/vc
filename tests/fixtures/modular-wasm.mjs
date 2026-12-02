// Contract fixture, NOT compiler-generated Emscripten output. Exercises the
// documented MODULARIZE/EXPORT_ES6 factory shape and supplied wasmBinary/imports.
export default async function factory(options) {
  if (!options.noInitialRun || !(options.wasmBinary instanceof Uint8Array))
    throw Error("Invalid factory options");
  const { instance } = await WebAssembly.instantiate(options.wasmBinary, {
    vc: options.vcImports,
  });
  const module = {
    get HEAPU8() {
      return new Uint8Array(instance.exports.memory.buffer);
    },
  };
  for (const [name, fn] of Object.entries(instance.exports))
    if (typeof fn === "function") module["_" + name] = fn;
  module._async_add = async (a, b) => {
    await new Promise((r) => setTimeout(r, 5));
    return instance.exports.add(a, b);
  };
  module.vc_shutdown = () => {
    globalThis.fixtureShutdown = (globalThis.fixtureShutdown || 0) + 1;
  };
  return module;
}
