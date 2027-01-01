#!/bin/sh
set -eu
: "${ZIG:=zig}"
export ZIG_GLOBAL_CACHE_DIR="${TMPDIR:-/tmp}/ck-zig-cache"
"$ZIG" c++ -target wasm32-freestanding -std=c++17 -fno-exceptions -fno-rtti -ffast-math -mbulk-memory -nostdlib -O3 -Wl,--no-entry -Wl,--export-dynamic -Wl,--strip-all chengkan.cpp -o dist/town.wasm
node -e "const fs=require('fs');fs.writeFileSync('dist/engine.js','const WASM=\''+fs.readFileSync('dist/town.wasm').toString('base64')+'\';')"
node standalone.cjs
