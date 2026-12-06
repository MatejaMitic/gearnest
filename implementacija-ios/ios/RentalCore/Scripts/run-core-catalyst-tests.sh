#!/bin/bash
# Execute the portable rules on the installed macOS CLT Catalyst runtime.
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
sdk="$(xcrun --sdk macosx --show-sdk-path)"
work="$(mktemp -d "${TMPDIR:-/private/tmp}/rentalcore-catalyst.XXXXXX")"
trap 'rm -rf "$work"' EXIT
cache="${PKI_SWIFT_CACHE:-$work/modules}"
mkdir -p "$cache"
target="$(uname -m)-apple-ios17.0-macabi"
/usr/bin/swiftc -swift-version 5 -target "$target" -sdk "$sdk" \
  -F "$sdk/System/iOSSupport/System/Library/Frameworks" \
  -I "$sdk/System/iOSSupport/usr/lib/swift" -module-cache-path "$cache" \
  -parse-as-library \
  "$root/Sources/RentalCore/Models.swift" \
  "$root/Sources/RentalCore/Rules.swift" \
  "$root/CLITests/CoreRulesProbe.swift" \
  -o "$work/CoreRulesProbe"
"$work/CoreRulesProbe"
