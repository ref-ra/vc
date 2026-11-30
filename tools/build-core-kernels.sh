#!/bin/sh
# Author-only. Players execute embedded precompiled bytes automatically.
set -eu
cd "$(dirname "$0")/.."
"${ZIG:-zig}" c++ --target=wasm32-freestanding -std=c++17 -O3 -nostdlib \
  -fno-exceptions -fno-rtti runtime/core-kernels.cpp -Wl,--no-entry \
  -Wl,-z,stack-size=65536 -Wl,--export=scratch -Wl,--export=encode_rle \
  -Wl,--export=mesh_normals -Wl,--export-memory -Wl,--initial-memory=131072 \
  -Wl,--max-memory=33554432 -o runtime/core-kernels.wasm
chmod 644 runtime/core-kernels.wasm
node tools/sync-core-compute.cjs --update-provenance
