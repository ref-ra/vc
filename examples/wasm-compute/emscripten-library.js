// Author-side Emscripten JS library; the factory receives these explicit imports.
addToLibrary({
  vc_signal: function (code, value) {
    Module.vcImports.signal(code, value);
  },
  vc_command: function (ptr, length) {
    return Module.vcImports.command(ptr, length);
  },
});
