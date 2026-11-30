const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const root = path.resolve(__dirname, ".."),
  read = (p) => fs.readFileSync(path.join(root, p)),
  hash = (b) => crypto.createHash("sha256").update(b).digest("hex");
const binary = read("runtime/core-kernels.wasm"),
  cpp = read("runtime/core-kernels.cpp");
if (WebAssembly.Module.imports(new WebAssembly.Module(binary)).length)
  throw Error("Built-in kernels must have no imports");
const record = {
  source: "core-kernels.cpp",
  binary: "core-kernels.wasm",
  sourceSHA256: hash(cpp),
  binarySHA256: hash(binary),
  toolchain: "Zig LLVM wasm32-freestanding",
  build: "ZIG=/path/to/zig sh tools/build-core-kernels.sh",
};
const info = path.join(root, "runtime/core-kernels.build.json");
if (process.argv.includes("--update-provenance"))
  fs.writeFileSync(info, JSON.stringify(record, null, 2) + "\n");
if (
  JSON.stringify(JSON.parse(fs.readFileSync(info, "utf8"))) !==
  JSON.stringify(record)
)
  throw Error("Core WASM/source provenance mismatch; rebuild kernels");
const begin = "/* CORE_COMPUTE_BEGIN */",
  end = "/* CORE_COMPUTE_END */";
const source =
  begin +
  "\nconst CORE_KERNEL_BASE64=" +
  JSON.stringify(binary.toString("base64")) +
  ";\n" +
  read("runtime/core-compute.js").toString() +
  "\nconst CoreCompute=createCoreCompute(CORE_KERNEL_BASE64,false);\n" +
  end;
const target = path.join(root, "index.html"),
  html = fs.readFileSync(target, "utf8"),
  i = html.indexOf(begin),
  j = html.indexOf(end);
if (i < 0 || j < i) throw Error("Missing core compute markers");
const next = html.slice(0, i) + source + html.slice(j + end.length);
if (process.argv.includes("--check")) {
  if (next !== html) throw Error("Core compute embedding out of sync");
  console.log("Built-in kernel source/binary/HTML parity OK");
} else {
  fs.writeFileSync(target, next);
  console.log("Embedded automatic core compute backends");
}
