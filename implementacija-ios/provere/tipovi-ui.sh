#!/bin/bash
# Proverava originalni SwiftUI i UIKit kod Mac Catalyst SDK-om iz macOS CLT.
# iOS SDK, instalaciju na uređaj i pokretanje simulatora treba proveriti u Xcode-u.
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
sdk="$(xcrun --sdk macosx --show-sdk-path)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
target="$(uname -m)-apple-ios17.0-macabi"
catalyst="$sdk/System/iOSSupport"
cache="${PKI_SWIFT_CACHE:-$work/modules}"
common=(-swift-version 5 -target "$target" -sdk "$sdk"
        -F "$catalyst/System/Library/Frameworks" -I "$catalyst/usr/include"
        -I "$catalyst/usr/lib/swift" -module-cache-path "$cache")
/usr/bin/swiftc "${common[@]}" -parse-as-library -emit-module -module-name RentalCore \
  "$root"/ios/RentalCore/Sources/RentalCore/*.swift -emit-module-path "$work/RentalCore.swiftmodule"
/usr/bin/swiftc "${common[@]}" -parse-as-library -typecheck -I "$work" "$root"/ios/RentalApp/*.swift
echo "SwiftUI i UIKit tipovi su provereni za Mac Catalyst."
