#!/bin/bash
# Izvršava originalnu SwiftUI komponentu na Catalyst-u i po izboru čuva PNG.
set -eu
project="$(cd "$(dirname "$0")/.." && pwd)"
work=$(mktemp -d)
output="${1:-$work/calendar.png}"
trap 'rm -rf "$work"' EXIT
sdk=$(xcrun --sdk macosx --show-sdk-path)
common=(-swift-version 5 -target "$(uname -m)-apple-ios17.0-macabi" -sdk "$sdk" -F "$sdk/System/iOSSupport/System/Library/Frameworks" -I "$sdk/System/iOSSupport/usr/lib/swift" -I "$sdk/System/iOSSupport/usr/include" -module-cache-path "${PKI_SWIFT_CACHE:-$work/modules}" -parse-as-library)
swiftc "${common[@]}" -emit-module -emit-library -static -module-name RentalCore "$project"/ios/RentalCore/Sources/RentalCore/*.swift -emit-module-path "$work/RentalCore.swiftmodule" -o "$work/libRentalCore.a"
sed '/^@main$/d' "$project/ios/RentalApp/RentalApp.swift" > "$work/Views.swift"
cat > "$work/Probe.swift" <<'SWIFT'
import Foundation
import SwiftUI
import RentalCore

@main struct CheckRender {
    @MainActor static func main() throws {
        let start = 1796626800
        let schedule = try JSONDecoder().decode(EquipmentCalendar.self, from: Data("""
        {"status":"ready","overdue":false,"slots":[{"start":1796630400,"end":1796634000,"kind":"reserved"}]}
        """.utf8))
        let view = AvailabilityTimeline(calendar: schedule, from: start, to: start + 10800)
        guard view.free.map({$0.0}) == [start,1796634000], view.free.map({$0.1}) == [1796630400,start + 10800] else { fatalError("Netačni intervali") }
        let renderer = ImageRenderer(content: view.padding().frame(width:390).background(Color.white).environment(\.locale, SerbianFormat.locale).environment(\.timeZone, SerbianFormat.zone).environment(\.colorScheme, .light))
        guard let png = renderer.uiImage?.pngData() else { fatalError("SwiftUI nije iscrtala kalendar") }
        try png.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
        print("Dva očekivana slobodna intervala. PNG ima \(png.count) bajtova.")
    }
}
SWIFT
swiftc "${common[@]}" -I "$work" "$work/Views.swift" "$project/ios/RentalApp/RentalStore.swift" "$work/Probe.swift" -L "$work" -lRentalCore -o "$work/proba"
"$work/proba" "$output"
