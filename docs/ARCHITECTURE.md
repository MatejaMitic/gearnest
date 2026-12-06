# Architecture

The student uses a native SwiftUI application and the administrator uses a static HTML/CSS/JavaScript application. Both talk to the same HTTP/JSON service. The Node.js 24 service owns the server clock, access checks, input validation and SQLite transactions. A small Swift/ImageIO helper validates photographs on macOS.

## Storage and consistency

SQLite stores users, sessions, physical equipment items, reservations, rentals, notifications, problem reports, decisions, image bytes and operation results. Each equipment code identifies one physical item. Both clients see the same authoritative state; there is no second client-side reservation database.

Reservation checks and writes occur together. Intervals are half-open, and the extended interval of an early pickup is checked against existing bookings. A late rental remains active until a successful return. Maintenance affects pending reservations atomically while retaining history and permitting active returns.

A reservation copies the accepted hourly rate. Amounts use integer minor units and elapsed seconds, with half-up rounding at the total. The display timezone is Europe/Belgrade; changing the device clock does not change the server's recorded start or finish.

## Clients and recovery

`RentalCore` contains Swift models, URLSession requests, session storage and operation-key handling. SwiftUI provides the catalog, availability, reservations, rentals, return camera, history, notifications, problems and profile screens. The web interface provides equipment management, consequences review, rentals, calendars and problem decisions.

Mutations use stable operation keys. An uncertain response is resolved through the saved operation result rather than blindly creating another action. Failure states distinguish stale data from confirmed current state. Photographs, final rental state and notifications are committed together.

## Implementation references

- [API contract](../implementacija-ios/dokumentacija/ios-sqlite/ugovor.md)
- [Requirements analysis](../dokumentacija/analiza_korisnickih_zahteva.md)
- [Implementation plan](../dokumentacija/plan_implementacije_zadatak_3.md)
- [Coverage matrix](../implementacija-ios/dokumentacija/ios-sqlite/matrica.md)
- [Deployment boundaries](../SECURITY.md)

SQLite was chosen to keep this coursework system self-contained: one transactional file, no cloud account and no separate database daemon. The image decoder makes the current service macOS-specific.
