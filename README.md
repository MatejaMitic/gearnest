# Faculty Equipment Rental · iOS

[![macOS checks and iOS build](https://github.com/MatejaMitic/faculty-equipment-rental-ios/actions/workflows/ci.yml/badge.svg)](https://github.com/MatejaMitic/faculty-equipment-rental-ios/actions/workflows/ci.yml)

A university equipment rental system with a **native SwiftUI iPhone app**, a **web administration interface**, and a shared **Node.js 24 + SQLite service**. Built for the User Interface Programming course (PKI), School of Electrical Engineering, University of Belgrade, 2026/2027.

Maintained by **Mateja Mitić**. The application and original course documentation use Serbian Latin script. This repository contains the native iOS implementation of project task 3.

[Serbian setup guide](implementacija-ios/README.md) · [Technical overview (PDF)](output/pdf/zadatak_3_tehnicki_pregled.pdf) · [Architecture](docs/ARCHITECTURE.md) · [Testing](docs/TESTING.md)

## Features

| Student on iPhone | Administrator in a browser |
| --- | --- |
| Sign in, update contact details and change password | Sign in and manage their own profile and password |
| Browse equipment photos, details, hourly prices and availability | Add equipment, edit details, photos and hourly prices |
| Reserve an available interval and confirm pickup | View all reservations and active/completed rentals |
| See live duration and proportional rental cost | Review users, rental totals and return photographs |
| Capture a new return photo and receive a final bill | Review problems and record a maintenance decision |
| View rental history and persistent in-app notifications | Preview affected reservations before changing equipment status |
| Report problems with a description and photo | See reservation calendars and equipment availability |

The [requirements matrix](implementacija-ios/dokumentacija/ios-sqlite/matrica.md) maps every F01–F19 requirement to implementation and evidence. The system calculates charges; it does not process payments. Accounts are seeded rather than registered through a public signup form.

## Prerequisites

- **macOS** with Apple Command Line Tools or full Xcode. The service validates images through a small Swift/ImageIO helper, so the current server is macOS-specific.
- **Node.js 24** with built-in SQLite support. No npm installation, MongoDB server or Docker is needed for normal operation.
- **Full Xcode with an iOS SDK** to build and run the native application; the application targets **iOS 17 or later**.
- A physical iPhone to exercise real return photography and camera permissions.

## Quick start

```sh
git clone https://github.com/MatejaMitic/faculty-equipment-rental-ios.git
cd faculty-equipment-rental-ios
node implementacija-ios/servis/server.mjs
```

The first launch prepares the image decoder and seeds the local database. Wait for the service address to appear, then open [the administrator interface](http://127.0.0.1:8766/).

| Interface | Username | Demo password |
| --- | --- | --- |
| iOS student | `ana` or `marko` | `Demo1234!` |
| Web administrator | `admin` | `Admin1234!` |

These are fictional, deliberately published demonstration accounts. Use the application on a trusted local network; see [deployment and security notes](SECURITY.md).

### Run the iOS app

```sh
open implementacija-ios/ios/RentalApp.xcodeproj
```

Select the shared **RentalApp** scheme and an iPhone simulator. Set the app's service URL to `http://127.0.0.1:8766`.

For a real iPhone, select your signing team in Xcode, connect the device and start the server on the LAN:

```sh
HOST=0.0.0.0 PORT=8766 node implementacija-ios/servis/server.mjs
```

Set the app's service URL to your Mac's actual LAN address, such as `http://192.168.1.20:8766`. Both devices must be on the same network. Allow local-network access and camera access when prompted. The [Serbian walkthrough](implementacija-ios/README.md) covers the complete demonstration.

## Architecture and rules

```mermaid
flowchart LR
    I[SwiftUI iPhone app] -->|HTTP / JSON| A[Node.js API]
    W[Web administrator] -->|HTTP / JSON| A
    A --> D[(SQLite records and photographs)]
    A --> P[Swift / ImageIO validation]
```

The API owns authorization, time, pricing and state transitions. Both clients share the same database. SQLite transactions prevent conflicting reservations and keep a return, its photographs, final charge and notification together. Session tokens on iOS are stored in Keychain.

- Reservation intervals include their start and exclude their end; adjacent bookings are allowed.
- Pickup is available from one hour before the reservation until its end, subject to physical availability and other bookings.
- A reservation retains its agreed hourly rate. Billing uses actual elapsed seconds and half-up rounding to two decimal places in RSD.
- A late return continues billing and blocks new reservations/pickups for that item.
- Maintenance cancels uncollected reservations but still allows an active rental to be returned.
- Return evidence comes from a new camera capture; a problem report may also use the photo library.
- Idempotent requests and operation recovery prevent duplicate rentals, reports and notifications.

Read the [API contract](implementacija-ios/dokumentacija/ios-sqlite/ugovor.md) for request and response details.

## Tests and current verification boundary

```sh
node --test implementacija-ios/servis/server.test.mjs implementacija-ios/provere/*.test.mjs
bash implementacija-ios/provere/testovi-jezgra.sh
bash implementacija-ios/provere/tipovi-ui.sh
```

The implementation validation recorded **20 service/integration tests**, **11 additional client scenarios**, and **5 Swift core tests** passing. The client scenarios include browser interactions, Swift URLSession traffic and a rendered SwiftUI calendar. See the separate [service report](implementacija-ios/dokumentacija/ios-sqlite/validacija-servisa.md) and [client report](implementacija-ios/dokumentacija/ios-sqlite/validacija-klijenata.md).

The original reports were written without full Xcode. A subsequent [GitHub CI run](https://github.com/MatejaMitic/faculty-equipment-rental-ios/actions/runs/47715008526) passed all 20 service/integration tests, all 5 Swift core tests and an **unsigned iOS simulator build with Xcode 16.4**. See the [CI verification note](implementacija-ios/dokumentacija/ios-sqlite/github-ci.md) and the [latest workflow result](https://github.com/MatejaMitic/faculty-equipment-rental-ios/actions/workflows/ci.yml). Real camera capture, system permissions and device Keychain/LAN behavior still require a physical-device check.

## Repository layout

```text
implementacija-ios/
  ios/                 SwiftUI app, Xcode project and reusable RentalCore package
  servis/              HTTP API, business rules, SQLite and image validation
  admin/               Browser administration UI and local fonts
  resursi/             Seed equipment photographs and their credits
  provere/             Service, browser and Swift integration checks
  dokumentacija/       API contract, requirements matrix and validation reports
dokumentacija/         Requirements analysis and implementation plan
izvorni_materijal/     Original course assignment
output/pdf/            Three-page technical overview
docs/                  English architecture and testing guides
.github/workflows/     macOS CI and unsigned simulator build
```

The database, credentials created during use, build products and generated test files are excluded from Git. The service preserves data across restarts; `PKI_DB` selects a different database path for a separate demonstration.

## Contributing and licensing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development checks. No open-source license has been selected for the original project code. Third-party photographs, fonts and the course assignment retain their respective rights; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
