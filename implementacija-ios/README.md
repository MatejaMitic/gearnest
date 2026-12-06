# Fakultetski inventar za iOS i veb

Student koristi aplikaciju RentalApp na iPhone-u, a administrator otvara veb aplikaciju na Mac-u. Oba klijenta šalju zahteve istom servisu. SQLite datoteka na računaru čuva naloge, termine, iznajmljivanja, dokaze i odluke.

## Prvo pokretanje na Mac-u

Potreban je Node.js 24 sa modulom node:sqlite. Apple Command Line Tools obezbeđuju swiftc i ImageIO za proveru fotografija. Pun Xcode sa iOS SDK-om potreban je za pokretanje mobilne aplikacije. Servis i veb aplikacija koriste lokalne resurse.

Iz korena projekta ili raspakovanog paketa pokrenite sledeće komande. Ako je radni direktorijum već implementacija-ios, počnite drugom komandom.

```sh
cd implementacija-ios
node servis/server.mjs
```

Otvorite http://127.0.0.1:8766/ u pregledaču. Na prvom pokretanju nastaju početni nalozi i inventar. Podaci ostaju sačuvani nakon zaustavljanja sa Ctrl-C i sledećeg pokretanja. Putanju baze možete odabrati promenljivom PKI_DB. Za novu demonstraciju pokrenite servis sa drugom putanjom do nove baze. Pri pokretanju servis priprema mali ImageIO program. Prva kompilacija može potrajati nekoliko desetina sekundi. Sačekajte da terminal ispiše adresu servisa.

| Aplikacija | Nalog | Početna lozinka |
| --- | --- | --- |
| iPhone | ana ili marko | Demo1234! |
| Veb | admin | Admin1234! |

U iOS simulatoru otvorite ios/RentalApp.xcodeproj u Xcode-u, izaberite deljenu šemu RentalApp i iPhone simulator, pa pokrenite Run. Adresa servisa je http://127.0.0.1:8766. Na uređaju sa kamerom izaberite cilj projekta, podesite svoj Signing Team i dozvolite razvojno pokretanje uređaja u Xcode-u.

Za rad na fizičkom iPhone-u vežite servis za lokalnu mrežu. Mac i telefon treba da budu na istoj mreži. Na telefonu na ekranu prijave podesite adresu Mac-a, na primer http://192.168.1.20:8766. Upotrebite stvarnu lokalnu adresu iz mrežnih podešavanja Mac-a. Dozvolite lokalnu mrežu, a pri prvom snimanju i pristup kameri. Lokalni HTTP i javno navedeni demo nalozi predviđeni su za izolovanu, pouzdanu mrežu pri demonstraciji.

```sh
HOST=0.0.0.0 PORT=8766 node servis/server.mjs
```

## Demonstracija od rezervacije do vraćanja

1. Prijavite se kao ana. U katalogu izaberite ispravan primerak i otvorite raspoloživ period. Za neposrednu probu izaberite početak između narednog celog minuta i 59 minuta unapred. Zabeležite prikazanu satnicu i potvrdite rezervaciju.
2. Kao admin otvorite kalendar za isti dan. Pronađite termin i proverite primerak i kontakt vlasnika. Drugi korisnik, marko, vidi zauzet interval u katalogu.
3. Kao ana otvorite rezervaciju i potvrdite fizičko preuzimanje. Pratite stvaran početak, trajanje i iznos. U obaveštenjima se pojavljuje početak korišćenja.
4. Za vraćanje snimite opremu kamerom i pogledajte snimak pre potvrde. Po upisu otvorite istoriju i konačan obračun. Kao admin otvorite isto iznajmljivanje i fotografiju. Kada kamera nije dostupna, iznajmljivanje traje do uspešnog vraćanja.
5. Na istom primerku prijavite problem sa kratkim opisom i fotografijom. Prijavu možete povezati sa sopstvenim iznajmljivanjem. U administratorovom pregledu prijava otvorite dokaz, izaberite odluku, unesite razlog i potvrdite prikazane posledice. U korisničkoj evidenciji proverite stanje pogođenih rezervacija.

## Pravila odbrane

- Jedinstvena oznaka predstavlja fizički primerak. Satnica je izražena u RSD po satu i čuva se u celobrojnim parama uz rezervaciju. Nova cena važi za nove potvrde.
- Termini su precizni do minuta. Završetak jednog i početak drugog termina mogu biti isti trenutak. Rano preuzimanje zahteva da je slobodan čitav dodatni interval. Kašnjenje blokira naredno preuzimanje i nove rezervacije tog primerka.
- Server računa pun broj proteklih sekundi. Pri 120,00 RSD/h za 4.500 sekundi obračun je 150,00 RSD. Isti obračun primenjuje se i tokom kašnjenja. Vreme za prikaz je u zoni Europe/Belgrade.
- Održavanje otkazuje potvrđene, nepreuzete termine i čuva razlog. Aktivno iznajmljivanje i dalje dozvoljava povratak. Izmena skupa pogođenih termina zahteva nov pregled i potvrdu.
- Korisnik može birati galeriju za prijavu problema. Za vraćanje otvara se kamera. Server proverava čitljivost i veličinu bajtova, a izbor izvora fotografije sprovodi mobilni klijent.

## Organizacija

| Putanja | Sadržaj |
| --- | --- |
| ios/RentalApp.xcodeproj i ios/RentalCore | iOS aplikacija, deljena šema, mrežni klijent, modeli i testovi |
| servis | HTTP, poslovna pravila, SQLite i dekodiranje fotografija |
| admin | Veb interfejs administratora |
| resursi | Početne fotografije inventara i atribucije |
| provere | Izvršivi integracioni scenariji i dodatne provere |
| dokumentacija/ios-sqlite | API ugovor, matrica pokrivenosti i dva nezavisna izveštaja |

Tačan obim izvršenih provera, komande i ograničenja opisani su u dokumentima [Matrica zahteva](dokumentacija/ios-sqlite/matrica.md), [Validacija servisa](dokumentacija/ios-sqlite/validacija-servisa.md) i [Validacija klijenata](dokumentacija/ios-sqlite/validacija-klijenata.md).

## Ponovljive provere

Iz direktorijuma `implementacija-ios` pokrenite sledeće komande na Mac-u sa Node-om 24 i Command Line Tools. Testovi otvaraju loopback veze, privremene baze i koriste izmišljene korisnike. Testni sat se ubrizgava u izdvojenu instancu servisa.

```sh
node --test servis/server.test.mjs provere/*.test.mjs
bash provere/testovi-jezgra.sh
bash provere/tipovi-ui.sh
```

Za provere administratorskog interfejsa potreban je Playwright i Google Chrome. Ako je Playwright već instaliran kao lokalni Node paket, pokrenite obe komande. Promenljiva `PLAYWRIGHT_MODULE` prihvata i apsolutnu putanju do Playwright datoteke index.mjs, a `CHROME_BIN` do izvršne datoteke pregledača.

```sh
node provere/admin-pregledac.mjs
node --test provere/validator-ui.mjs
```

Za Xcode test izaberite dostupni simulator u šemi RentalApp i pokrenite Product → Test. Priloženi XCTest slučajevi proveravaju obračun, pripremu JPEG-a i razdvajanje naloga u sistemskom Keychain-u. Na uređaju proverite i odbijanje dozvole, ponavljanje snimka i uspešan povratak sa pravom kamerom. Mrežna proba sa testnim JPEG-om koristi isti API kao mobilna aplikacija. Provera tipova koristi Mac Catalyst varijantu UIKit-a iz macOS SDK-a.

Podešavanja za pristup lokalnoj mreži i lokalni HTTP zasnivaju se na Apple dokumentaciji. [Local Network Privacy](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy) · [NSAllowsLocalNetworking](https://developer.apple.com/documentation/bundleresources/information-property-list/nsapptransportsecurity/nsallowslocalnetworking).

## GitHub i naknadna provera

[Privatni GitHub repozitorijum](https://github.com/MatejaMitic/faculty-equipment-rental-ios) sadrži izvorni kod i uputstva. Naknadna [GitHub CI provera](dokumentacija/ios-sqlite/github-ci.md) od 7.12.2026. potvrdila je iOS simulator build na Xcode-u 16.4, uz 20 servisnih/integracionih i pet Swift testova. Fizička kamera i dozvole na iPhone-u ostaju zasebna provera.
