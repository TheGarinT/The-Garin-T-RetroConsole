#!/bin/bash
# Récupère les deux émulateurs aux versions figées, les compile et les relie au frontal -> www/{cpc,zx}.{js,wasm}
# Prérequis : emscripten (testé avec 3.1.6), make, git
set -e
D=$(cd "$(dirname "$0")/.." && pwd); R=${CORES:-$D/build/cores}; mkdir -p "$R"; N=$(nproc)
fetch() { [ -d "$R/$1" ] && return; git init -q "$R/$1"; git -C "$R/$1" fetch -q --depth 1 "https://github.com/libretro/$1" "$2"; git -C "$R/$1" checkout -q FETCH_HEAD; }
fetch libretro-cap32 53ad3c3757fb8a7db1e77188248414be21ae20a0
fetch fuse-libretro 17dc5532aa29448a764a922a1b99f57d5e308dde
C=$R/libretro-cap32; U=$R/fuse-libretro
(cd "$U" && emmake make -j"$N" -f Makefile.libretro platform=emscripten >/dev/null 2>&1)
(cd "$C" && emmake make -j"$N" platform=emscripten STATIC_LINKING=0 PLATFORM_DEFINES="-I$U/zlib" >/dev/null 2>&1)
F="-O2 -s MODULARIZE=1 -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=33554432 -s TOTAL_STACK=1048576 -s ENVIRONMENT=web,node -s FORCE_FILESYSTEM=1 -s EXPORTED_RUNTIME_METHODS=ccall,FS,HEAPU8,HEAP16 -s EXPORTED_FUNCTIONS=_malloc,_free"
emcc $F -DCORE_CAP32 -I"$C/libretro-common/include" -s EXPORT_NAME=CoreCPC "$D/core/frontend.c" $(find "$C" -name '*.o') "$U"/zlib/*.o -o "$D/www/cpc.js"
emcc $F -I"$U/src" -s EXPORT_NAME=CoreZX "$D/core/frontend.c" $(find "$U"/{src,fuse,libspectrum,zlib,bzip2,deps} -name '*.o') -lm -o "$D/www/zx.js"
