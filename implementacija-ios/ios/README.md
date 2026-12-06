# Oprema ETF — iOS

Nativna iOS aplikacija na SwiftUI/URLSession sa prenosivim `RentalCore` Swift jezgrom. Mobilni klijent pokriva F01–F13 iz `implementacija-ios/dokumentacija/ios-sqlite/ugovor.md`.

## Projekat

- Xcode projekat: `implementacija-ios/ios/RentalApp.xcodeproj`
- Deljena šema: `RentalApp`
- iOS unit-test target: `RentalAppTests` (XCTest)
- SwiftPM core paket: `implementacija-ios/ios/RentalCore/Package.swift`
- Minimalni iOS: 17.0
- Podrazumevani servis: `http://127.0.0.1:8766`
- Na iPhone-u unesite LAN URL računara na kome radi servis. Info.plist traži lokalno-mrežnu dozvolu i dozvoljava HTTP za localhost i privatne IPv4 CIDR opsege u razvojnoj postavci.

## Provere

SwiftPM core testovi:

```sh
cd implementacija-ios/ios/RentalCore
swift test
```

Pokretna core provera preko instaliranog CLT Mac Catalyst SDK-a:

```sh
PKI_SWIFT_CACHE="${TMPDIR:-/private/tmp}/pki-swift-catalyst" bash implementacija-ios/ios/RentalCore/Scripts/run-core-catalyst-tests.sh
```

SwiftUI/UIKit tip-provera na Catalyst-u:

```sh
PKI_SWIFT_CACHE="${TMPDIR:-/private/tmp}/pki-swift-catalyst" bash implementacija-ios/provere/tipovi-ui.sh
```

Xcode projekat otvorite ovako:

```sh
open implementacija-ios/ios/RentalApp.xcodeproj
```

## Uređaj

U Xcode-u izaberite simulator ili uređaj i pokrenite šemu `RentalApp`. Fizičko fotografisanje zahteva iPhone/iPad kameru i odobrenu dozvolu. Vraćanje prihvata samo nov snimak kamerom; galerija je dostupna za prijavu problema.

Sesija je u Keychain-u i vezana za origin (scheme, host i port), ulogu i korisničko ime. Katalog i lični podaci se ne čuvaju u trajnom kešu. Poslovne izmene koriste UUID idempotency key. Tokom istog zahteva, nakon izgubljenog odgovora, klijent proverava `/operations/:key` i može ponoviti identično telo sa istim UUID-om ako dobije 404. Pri oporavku ranije sačuvanog ključa posle ponovnog pokretanja klijent šalje samo GET: potvrđen zapis uklanja ključ, a 404 ga zadržava zbog mogućeg zakašnjelog POST-a. Potvrđene/nepronađene radnje su vidljive u aplikaciji; za 404 se query prigušuje do prekida veze ili ponovnog pokretanja.

## Ograničenja okruženja

Na Mac-u sa Command Line Tools provere jezgra prošle su kroz Swift Testing i zasebnu Catalyst CLI proveru. Skripta za SwiftPM navodi putanje do lokalnog Testing.framework i makroa koje CLT drži izvan podrazumevanih putanja. Pokrenite iz korena projekta:

```sh
bash implementacija-ios/provere/testovi-jezgra.sh
bash implementacija-ios/provere/tipovi-ui.sh
node --test implementacija-ios/provere/swift-http.test.mjs
```

Poslednja komanda izvršava isti RentalAPI i URLSession kao mobilni klijent prema lokalnom servisu. Xcode projekat ima zaseban iOS XCTest target. Build za iOS, izvršenje u simulatoru i dozvole kamere na telefonu ostaju za proveru u punom Xcode-u i na uređaju.
