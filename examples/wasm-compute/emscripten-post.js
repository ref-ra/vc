// Author-side postlude. Keep the actual memory observable even when Emscripten
// changes its default runtime exports; memory.buffer is reacquired after growth.
Object.defineProperty(Module, "wasmMemory", {
  get: function () {
    return wasmMemory;
  },
});
