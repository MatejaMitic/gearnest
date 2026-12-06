#!/bin/bash
# Swift Testing je u CLT distribuciji izdvojen iz podrazumevane putanje za module.
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
dev="$(xcode-select -p)"
if [[ ! -d "$dev/Library/Developer/Frameworks/Testing.framework" ]]; then
  exec swift test --package-path "$root/ios/RentalCore"
fi
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
cache="${PKI_SWIFT_CACHE:-$scratch/modules}"
frameworks="$dev/Library/Developer/Frameworks"
libs="$dev/Library/Developer/usr/lib"
export SWIFTPM_MODULECACHE_OVERRIDE="$cache" CLANG_MODULE_CACHE_PATH="$cache"
export DYLD_LIBRARY_PATH="$libs${DYLD_LIBRARY_PATH:+:$DYLD_LIBRARY_PATH}"
swift test --enable-swift-testing --disable-xctest --disable-sandbox \
  --cache-path "$scratch/cache" --scratch-path "$scratch/build" --package-path "$root/ios/RentalCore" \
  -Xswiftc -F -Xswiftc "$frameworks" \
  -Xswiftc -load-plugin-library -Xswiftc "$dev/usr/lib/swift/host/plugins/testing/libTestingMacros.dylib" \
  -Xlinker -F -Xlinker "$frameworks" -Xlinker -rpath -Xlinker "$frameworks" -Xlinker -rpath -Xlinker "$libs"
