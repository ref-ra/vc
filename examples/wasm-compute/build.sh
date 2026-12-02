#!/bin/sh
# Author-only build; end users execute the committed compute.wasm without this.
set -eu
cd "$(dirname "$0")"
if [ "${1:-}" = emscripten ]; then
  emcc compute.cpp -O2 -std=c++17 --no-entry --js-library emscripten-library.js --post-js emscripten-post.js \
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker -sALLOW_MEMORY_GROWTH=1 \
    -sINITIAL_MEMORY=16777216 -sMAXIMUM_MEMORY=16777216 \
    '-sEXPORTED_FUNCTIONS=["_malloc","_free","_add","_histogram","_checksum","_inspect_world","_grow","_trap","_vc_shutdown"]' \
    -o compute.mjs
else
  "${ZIG:-zig}" c++ --target=wasm32-freestanding -std=c++17 -O2 -nostdlib \
    -fno-exceptions -fno-rtti compute.cpp -Wl,--no-entry -Wl,-z,stack-size=65536 \
    -Wl,--export=malloc -Wl,--export=free -Wl,--export=add -Wl,--export=histogram \
    -Wl,--export=checksum -Wl,--export=inspect_world -Wl,--export=vc_shutdown \
    -Wl,--export=grow -Wl,--export=trap -Wl,--export-memory \
    -Wl,--initial-memory=131072 -Wl,--max-memory=16777216 -o compute.wasm
fi
