# Testing

Run commands from the repository root on macOS with Node.js 24 and Apple Command Line Tools or Xcode. Test databases are isolated from normal application data.

## Service and Swift integration

```sh
node --test implementacija-ios/servis/server.test.mjs implementacija-ios/provere/*.test.mjs
bash implementacija-ios/provere/testovi-jezgra.sh
bash implementacija-ios/provere/tipovi-ui.sh
```

The Node suite includes real HTTP requests, separate processes sharing SQLite, concurrent bookings, restart persistence, authorization, image validation, rollback, billing boundaries and Swift URLSession integration. The Swift core suite verifies business calculations. The Catalyst script type-checks the native SwiftUI/UIKit sources; it does not replace an iOS build.

## Browser validation

Install Playwright in a temporary tooling directory and use an installed Google Chrome:

```sh
test_tools="$(mktemp -d)"
npm install --prefix "$test_tools" --no-save playwright
export PLAYWRIGHT_MODULE="$test_tools/node_modules/playwright/index.mjs"
node implementacija-ios/provere/admin-pregledac.mjs
node --test implementacija-ios/provere/validator-ui.mjs
```

`CHROME_BIN` can specify an existing Chrome executable. `PKI_SWIFT_CACHE` can select a reusable Swift module-cache directory. These are test-only options; normal operation needs no npm packages.

## Native simulator build

On a Mac with full Xcode and an installed iOS SDK:

```sh
xcodebuild \
  -project implementacija-ios/ios/RentalApp.xcodeproj \
  -scheme RentalApp \
  -configuration Debug \
  -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "${TMPDIR:-/tmp}/FacultyRentalDerivedData" \
  CODE_SIGNING_ALLOWED=NO build
```

Use Product → Test in Xcode with an available simulator to run the app's XCTest target. The GitHub workflow performs the unsigned build, service tests and Swift core tests; it does not execute a physical-device test or the optional browser suite.

## Device acceptance

On a physical iPhone, confirm LAN connectivity, camera permission denial and recovery, a new photo capture, photo replacement, successful return and the same saved evidence in the administrator UI. Check Keychain/session behavior after app restart. The published demo login requires a trusted local network.

## Recorded evidence

The original implementation reports record 20 service/integration tests, 11 additional client scenarios and 5 Swift core tests passing. Preserve the distinction between those results and future CI results:

- [Service validation](../implementacija-ios/dokumentacija/ios-sqlite/validacija-servisa.md)
- [Client validation](../implementacija-ios/dokumentacija/ios-sqlite/validacija-klijenata.md)
- [Requirements matrix](../implementacija-ios/dokumentacija/ios-sqlite/matrica.md)

At original delivery, full Xcode and a physical device were unavailable. The subsequent [GitHub run 3](https://github.com/MatejaMitic/faculty-equipment-rental-ios/actions/runs/47715008526) successfully built the unsigned iOS simulator app on Xcode 16.4 and repeated all 20 service/integration and 5 Swift core tests. See the [supplemental CI report](../implementacija-ios/dokumentacija/ios-sqlite/github-ci.md). Physical-device checks remain separate.

The workflow uses the official [checkout](https://github.com/actions/checkout) and [setup-node](https://github.com/actions/setup-node) actions, pinned to commit IDs, and GitHub's [macOS 15 runner image](https://github.com/actions/runner-images/blob/main/images/macos/macos-15-Readme.md).
