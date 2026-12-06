# Nezavisna validacija mobilnog i veb klijenta

Proverena je implementacija zadatka 3 u direktorijumu `implementacija-ios`. Polazne tačke su svih pet strana izvornog projektnog zadatka 2026/2027. i usvojena analiza korisničkih zahteva, naročito celine 4–6. Izvor i analiza traže korisničku mobilnu aplikaciju, administratorski veb i zajedničku evidenciju. Ova provera služi odbrani implementacije. Predaja analize i interaktivnog prototipa ostaju zasebne obaveze predmeta.

## Šta je izvršeno

U Chrome-u su proverene stvarne forme, klikovi, tastaturna navigacija, izbor JPEG-a, širina prozora i učitavanje slika. Svaki dodatni scenario pokreće novu SQLite bazu na privremenoj putanji, svoj loopback port i čist kontekst pregledača. `ana` i `marko` su unapred pripremljeni korisnički nalozi, a `admin` je administratorski nalog. Izmene lozinki i kontakata ograničene su na probne baze. Vremenska zona Chrome-a namerno se razlikuje od beogradske. Server određuje vremenske oznake.

Swift proba na Mac-u koristi iste fajlove modula `RentalCore`, isti `RentalAPI` i isti `URLSession` kao i aplikacija. Kontaktira pravi servis, a administrator zasebnim zahtevom čita isti zapis. Proba prosleđuje čitljiv JPEG sa diska i čuva svoje testne ključeve u memoriji. Catalyst je zasebno proverio tipove produkcijskog `RentalApp.swift` i `RentalStore.swift` i iscrtao komponentu `AvailabilityTimeline` u PNG. Test rendera zamenjuje samo ulaznu tačku aplikacije sopstvenim probnim programom. Ne menja definiciju komponente.

| Oznaka | Provera i očekivanje | Zatečeni rezultat |
| --- | --- | --- |
| V | Nezavisni Chrome scenariji, odjava i oporavak, dve izmene, povratak fotografije, širina prikaza; dodatno pravi Catalyst render | Prošlo je svih 11 provera: devet u Chrome-u, jedno stvarno iscrtavanje SwiftUI komponente i jedan Swift mrežni tok sa prekidom odgovora posle upisa. |
| B | Postojeći Chrome tok kroz dodavanje primerka, pregled iznajmljivanja, otvaranje fotografije, odluku sa pogođenom rezervacijom i kalendar | Novi mikrofon je vidljiv korisniku sa satnicom od 120,00 RSD/h, Ana i fotografija su prikazani administratoru, a pogođena rezervacija prelazi u otkazane. |
| S | Swift prijava, promena kontakta, katalog/slika, kalendar, prijava pre i tokom korišćenja, rezervacija, preuzimanje, povratak, lozinka i istorija | URLSession je prošao korisnički tok. Administrator vidi `proba@example.org`, upisan završetak i fotografiju. Swift čita iste bajtove dokaza i dva obaveštenja. |
| T | Servisni test i zajednički tokovi za vreme, privatnost, istovremenost, restart i neuspešan upis; dekodiranje ispravnih i oštećenih slika | Svih 10 izvršenih testova je prošlo. Namerno izazvana SQLite greška prekida poslednji upis i test potvrđuje prethodno stanje. |
| C | Provera tipova SwiftUI/UIKit, izvršna pravila na Catalyst-u, render i pregled konfiguracije Xcode-a | SwiftUI i UIKit prošli su proveru tipova. Izvršna pravila proverila su intervale, cenu, zaokruživanje, granice i prijavu. PNG kalendara je vizuelno pregledan. |

### Komande za ponavljanje

Komande su date iz korena `implementacija-ios`. Potrebni su Node.js 24, Apple Command Line Tools, a za testove veba i Playwright sa Google Chrome-om. Ako Playwright nije instaliran kao običan `node_modules/playwright`, `PLAYWRIGHT_MODULE` prima apsolutnu putanju do postojećeg `playwright/index.mjs`.

```sh
node --test servis/server.test.mjs provere/tokovi.test.mjs provere/slike.test.mjs
node --test provere/swift-http.test.mjs
node provere/admin-pregledac.mjs
node --test provere/validator-ui.mjs
bash provere/tipovi-ui.sh
bash ios/RentalCore/Scripts/run-core-catalyst-tests.sh
bash provere/validator-kalendar.sh /tmp/inventar-kalendar.png
plutil -lint ios/RentalApp/Info.plist ios/RentalApp.xcodeproj/project.pbxproj
xmllint --noout ios/RentalApp.xcodeproj/xcshareddata/xcschemes/RentalApp.xcscheme
node --input-type=module --check < admin/app.js
xcode-select -p
xcodebuild -version
xcrun simctl list devices
```

Za zasebne snimke prozora dodatni test prihvata `PKI_VALIDATOR_DESKTOP`, `PKI_VALIDATOR_PHONE` i `PKI_VALIDATOR_CATALYST` sa izlaznim PNG putanjama. Bez tih opcija slike i baze se uklanjaju po završetku. `PKI_SWIFT_CACHE` omogućava ponovnu upotrebu Swift keša. Na proveravanoj mašini `node --version` vratio je `v24.18.0`.

## Funkcionalnosti iz usvojene analize

| Zahtev | Očekivanje i provera | Rezultat i vrsta dokaza |
| --- | --- | --- |
| F01 | Uloga određuje aplikaciju, a korisnik pristupa sopstvenim podacima. | Veb forma je odbila korisnički nalog i prihvatila administratorski. Swift prijavljuje korisnika; čitanje tuđih zapisa odbijeno je u servisu. `LoginView`, `RentalStore.signIn`, S, T, V. |
| F02 | Odjava ima potvrdu, prekida lokalni pristup i može se završiti i bez servera. | Chrome potvrđuje odjavu, stara lozinka posle promene je odbijena pri novoj prijavi. Istek sesije u otvorenom dijalogu zatvara i dijalog. Swift `ProfileView` traži potvrdu, `signOut` prazni stanje, `logout` javlja ishod servera; potvrđena odjava izvršena je u S. |
| F03 | Obe uloge menjaju samo svoje podatke, greška ne čuva nevažeći unos. | Swift je promenio mejl. Chrome je odbio telefon sa tri cifre, prihvatio format sa početnim plusom i crticom i sačuvao novi kontakt posle nove prijave. V, S. |
| F04 | Provera tri unosa lozinke i zasebna poruka kada je stara netačna. | Obe uloge promenile su lozinku i prijavile se novom. Nezavisni Swift test je posle ispravke za pogrešnu postojeću lozinku dobio HTTP 403 i poruku servisa „Postojeća lozinka nije ispravna.” V, S. |
| F05 | Naziv i fotografija za svaki primerak, obrada nedostupne slike i praznog kataloga. | Swift je učitao katalog i bajtove slike. `EquipmentRow`, `RemotePhoto` i `CatalogView` daju status, izostalu fotografiju, ponovni pokušaj i prazan katalog. S, C. |
| F06 | Detalji, cena i slobodni/zauzeti intervali u izabranom periodu bez tuđih identiteta. | Swift učitava kalendar sa servera. Catalyst render u okviru širine 390 prikazao je 7. decembra 08–09 i 10–11 kada je zauzeto 09–10. Naslov sada odgovara izboru perioda. S, C, T. |
| F07 | Jedna rezervacija fiksira satnicu, zauzima slobodan period i vidljiva je vlasniku. | Swift potvrđuje rezervaciju i nalazi je na svom spisku. Susedni termini dopušteni su u T; pri dve konkurentne potvrde isti primerak dobija jedan vlasnik. S, T. |
| F08 | Preuzimanje traži vlasnika, ispravan status i dozvoljen vremenski prozor. | Swift dobija stvarni početak. Provere granica obuhvataju tačno sat ranije i istek, sukob u dodatnom periodu i kašnjenje prethodnog zaduženja. S, T, C. |
| F09 | Aktivno trajanje i iznos napreduju svake sekunde i nastavljaju kroz kašnjenje. | `RentalsView` koristi sekundni tajmer i uporište serverskog vremena iz `RentalStore`, `systemUptime` za proteklo vreme i oznaku neažurnosti posle greške. U S otvoreno je aktivno iznajmljivanje; pravila za cenu i kašnjenje izvršena su u T, C. |
| F10 | Nova fotografija i završetak čuvaju se zajedno; povratak je moguć i pri održavanju. | `ReturnView` nudi kameru, proveru dozvole, uklanjanje i novo snimanje. Galerija je dostupna u drugoj formi za prijave. S je vratio JPEG i identične bajtove. T je potvrdio odbijanje nečitljivih podataka i poništavanje upisa bez dokaza. Fizičko snimanje ostaje navedeno na kraju. |
| F11 | Samo završena sopstvena korišćenja ulaze u istoriju sa stvarnim trajanjem i cenom. | Posle odjave i nove prijave Swift čita isti završeni zapis i iznos. `RentalHistoryDetail` prikazuje oba datuma i vremena, sekunde, satnicu, cenu i fotografije. S, T, C. |
| F12 | Početak i završetak stvaraju po jedno trajno obaveštenje. | S je pročitao tačno dva obaveštenja za isti najam. T proverava ponavljanje i restart. `NoticesView` prikazuje vrstu, vreme, opremu i konačni iznos. |
| F13 | Prijava ima opis i fotografiju, uz opciju sopstvenog aktivnog ili završenog korišćenja. | S je poslao nevezanu i vezanu prijavu. Posle ispravke iz istorije postoji put u `IssueView`, a birač prikazuje sopstvena korišćenja istog primerka. V je pripremio vezanu prijavu za završeni najam i otvorio tačan dokaz na vebu. |
| F14 | Novi primerak ima oznaku, fotografiju, podatke, status i pozitivnu cenu. | B je izborom JPEG-a i klikom na potvrdu dodao nov predmet, zatim je drugi korisnik učitao istu satnicu. |
| F15 | Izmena čuva identitet i prethodne satnice i odbija zastarelu verziju. | V je otvorio izmenu, zatim je drugi administrator promenio podatke. Chrome je primio 409 bez izmene tuđeg upisa; posle osvežavanja i nove potvrde sačuvano je 777,07 RSD/h. T proverava sačuvanu cenu rezervacije. |
| F16 | Pre promene statusa vide se posledice, a održavanje otkazuje pogođene rezervacije bez završavanja aktivnih. | B je prikazao Anu u pregledu posledica i posle potvrde našao otkazanu rezervaciju. T proverava očuvanje aktivnog najma i povratak tokom održavanja. |
| F17 | Administrator vidi korisnika, stvarna vremena, trajanje, iznos i fotografije. | B i S su pokazali isti završeni zapis, mejl i dokaz. V je izazvao prekid pri učitavanju fotografije, zatim je u istom dijalogu ponovio dohvat i proverio da slika ima nenultu prirodnu širinu. |
| F18 | Kalendar razlikuje zauzeća, razloge nedostupnosti i neuspešno učitavanje. | B otvara mesec i filtrira opremu. V potvrđuje da konkretan održavani primerak bez rezervacija ima oznaku održavanja. Mesečne i dnevne granice sa beogradskom zonom proverene su pregledom funkcija, a odzivni prikaz meren u Chrome-u. |
| F19 | Prijava povezuje opis, slike i tačno korišćenje sa odlukom. | V je iz kartice otvorio povezano završeno iznajmljivanje. B je podneo obrazloženje, video pogođene rezervacije i kroz dva koraka potvrdio održavanje. Isti servis pokazuje novi status i otkazivanje buduće rezervacije. |

## Zajednička pravila i pretpostavke

| Oznaka | Očekivanje | Rezultat i dokaz |
| --- | --- | --- |
| Z1 | Razdvojeni klijenti i ovlašćenja | V koristi samo administratorsku formu, koja odbija Anu. U S isti servis prihvata Anu sa ulogom korisnika. T proverava vlasništvo na zajedničkoj evidenciji. |
| Z2 | Dve rezervacije istog primerka ne mogu zauzeti isti period. | U konkurentnom testu T jedan zahtev prolazi, a drugi dobija konflikt; dva susedna intervala prolaze. |
| Z3 | Preuzimanje počinje najranije sat pre termina. | T dozvoljava tačno S−3600 i odbija ranije; aktivni zapis u S nosi serverski početak. |
| Z4 | Nov snimak pri vraćanju ostaje uz zapis i dostupan je administratoru. | U `ReturnView` izvor je `UIImagePickerController` sa `.camera`. S čita identične bajtove svog povratka, B ih prikazuje na vebu, V ponovo učitava sliku posle prekida. Kamera i dijalog operativnog sistema zahtevaju fizičku proveru. |
| Z5 | Podaci i dokazi ostaju konzistentni posle prekida i restarta. | T otvara istu SQLite datoteku nakon restarta i čita priznanice, istoriju i slike; neuspešan završni upis vraća prethodno stanje. |
| P1 | Fizički primerak sa jedinstvenom oznakom, unapred pripremljen nalog i jedna uloga | B pravi samostalni primerak, V proverava dve prijave po ulozi. Obe forme profila daju korisničko ime i ulogu za uvid. |
| P2 | Obe aplikacije koriste zajednički sat, bazu i dosledne upise. | U S administrator preko odvojenog klijenta čita korisnikov upis. T potvrđuje istovremene zahteve i restart. U V je servis pokazivao april 2027, pregledač januar 2031, a veb je prikazao serverski mesec. Skok sata pregledača u 2045. nije ubrzao trajanje ni iznos. |
| P3 | Minutna preciznost, početak u budućnosti ili sada, poluotvoreni intervali | Swift proverava poravnanje, klijent bira oba datuma, server poredi sa zajedničkim vremenom. C i T proveravaju susedne intervale i preklapanje. |
| P4 | Zamrznuta satnica, proporcionalan obračun po sekundama i pola pare naviše | Pri 120 RSD/h C daje 0,00, 0,03, 119,97, 120,00 i 120,03 RSD za 0, 1, 3.599, 3.600 i 3.601 sekundu. Pri 18 RSD/h jedna sekunda daje 0,01 RSD. T proverava novu cenu opreme uz staru cenu ranije rezervacije. |
| P5 | Isto vlasništvo, dozvoljen prozor i slobodan interval ranog preuzimanja | S prolazi sa sopstvenim najmom. T proverava rano zaduživanje u dozvoljenom prozoru i konflikt dodatnog intervala, C odbija tačno E. |
| P6 | Istek bez preuzimanja razlikuje obično nepreuzimanje i blokadu prethodnog korisnika. | T veštačkim satom i ponovnim otvaranjem baze proverava istek i neostvarenu rezervaciju zbog nevraćenog primerka. `ReservationsView` razlikuje stanja od istorije iznajmljivanja. |
| P7 | Kašnjenje nastavlja naplatu i blokira preuzimanje; rano vraćanje oslobađa ostatak. | T proverava aktivno kašnjenje, naredni termin i oslobađanje nakon vraćanja. C potvrđuje računanje po sekundama. |
| P8 | Ispravna, održavanje i isključena; pregled i potvrda posledica. | B potvrđuje posledice i otkazivanje. T proverava povratak aktivnog primerka tokom održavanja. U V izdvojenom održavanom primerku sada stoji status i kada nema rezervacija. |
| P9 | Opis od 1–500 znakova, najmanje jedna fotografija, opciona veza sa sopstvenim korišćenjem, administratorska odluka. | Swift šalje povezanu i nezavisnu prijavu. Ispitani su prazan opis i izostali dokaz, a ispravljen `IssueView` omogućava izbor i iz završene istorije. V otvara baš povezani zapis. |
| P10 | Prava kamera pri vraćanju, kamera ili galerija kod prijave, čitljive JPEG/PNG datoteke i jedinstven završni upis. | Produkcijski SwiftUI je tipski proveren, a grane dozvole i izvora su pregledane u kodu. T čita oba formata, odbija oštećen ili pogrešno označen sadržaj i čuva iznajmljivanje aktivnim pri neuspehu. |
| P11 | Bez duplih rezultata i obaveštenja posle prekida; dostupna je provera ishoda. | T proverava ponovljene potvrde i dva događaja. V je prekinuo odgovor posle uspešnog PATCH-a profila; posle ponovnog otvaranja pronađen je isti ključ, jedan upis i novi kontakt. Zasebni Swift test je izgubio odgovor nakon što je servis sačuvao prijavu, obnovio sesiju u novom `RentalAPI` i našao sačuvanu prijavu istim ključem. Brojač zahteva pokazao je jedan POST, a administrator jedan zapis. |
| P12 | Kontakt i nova lozinka moraju proći propisana pravila. | V ispravlja nevažeći telefon, menja lozinku i proverava da stara više ne radi. S menja kontakt i lozinku drugog naloga. `RentalRules.validateProfile/validatePassword` sprovode provere korisničkog unosa, a servis čuva so i scrypt rezultat. |

## Potvrđeni nalazi i ponovna provera

- U prvoj verziji prijavljeni administrator je na vrhu i dalje video obrazac za prijavljivanje. Posle ispravke CSS-a `isVisible()` daje `false` i zaglavlje radne površine počinje od vrha. Na 1280 × 800 prikazane su kartice inventara i učitane fotografije. Na širini 390 px kalendar je prvobitno širio dokument na 448 px. Posle ispravke rasporeda, katalog i kalendar imaju tačno 390 px, a svih sedam kolona i filter opreme vidljivi su u okviru ekrana.
- Pri isteku sesije tokom izmene otvoreni obrazac je ostajao preko ekrana za novu prijavu. V je pomerio nezavisni serverski sat za osam dana i poslao izmenu iz otvorenog dijaloga. Posle ispravke korisnik dobija poruku o isteku, dijalog se zatvara i prethodni radni sadržaj se uklanja. Kada se tokom ponovnog otvaranja prekine zahtev za `/me`, sada postoji ispravan ponovni pokušaj i učitava se radna površina.
- Veb kalendar sada prikazuje održavanje i za primerak bez rezervacija. Kartica problema otvara upravo povezano iznajmljivanje, a neuspešni dohvat fotografije više ne sprečava novo učitavanje. V je proverio sva tri toka kroz kontrole pregledača.
- Početni mobilni pregled pokazao je fiksni naslov „Narednih 14 dana” uz izbor 1, 7 ili 30 dana, a iz istorije se nije mogla otvoriti vezana prijava. Ispravljeni kalendar je iscrtan na Catalyst-u. U produkcijskom kodu `RentalHistoryDetail` sada prosleđuje odgovarajući `rental.id`, a `IssueView` nudi odgovarajuća korišćenja tog primerka.
- Nečitljiva fotografija odabrana za prijavu sada dobija objašnjenje. Ekran vraćanja objašnjava da do uspešnog upisa korišćenje i obračun traju. Te grane i odvojeni izvori kamere i galerije pregledani su u SwiftUI kodu. U klijentu je takođe ispravljeno prosleđivanje određene greške servisa za pogrešnu staru lozinku.
- Neuređen `JSONEncoder` davao je 11 različitih redosleda ključeva istog četvoropoljnog objekta u 80 serijalizacija raspoređenih u osam procesa Swift programa. Raniji otisak idempotentne radnje zavisio je od tih bajtova. U izmenjenom `RentalAPI` enkoder koristi `.sortedKeys`, a obnova traži poznate ključeve prijavljenog naloga i proverava status ranije radnje. U dodatnom mrežnom testu posrednik je prosledio ceo POST za prijavu servisu, zatim posle uspešnog snimanja prekinuo odgovor. Prva provera ključa dobila je 503. Novi klijent sa obnovljenom sesijom dobio je potvrdu na GET za isti UUID. Sledeća provera nije imala preostalu radnju, a administracija prikazuje jedan zapis.

- Za pregled aktivnog zaduženja V je odabrao početno trajanje od 59 s i cenu 120,00 RSD/h, zatim pomerio zidni sat pregledača iz 2031. u 2045. godinu. Nakon jedne sekunde monotonog sata lista i detalji su prikazali 60 s i 2 RSD. Kada je zahtev za kalendar prekinut, veb je pokazao upozorenje. Trajanje se vratilo na 59 s iz poslednje potvrđene serverske evidencije i ostalo zamrznuto kroz još četiri sekunde, zajedno sa pripadajućim iznosom.

## Xcode projekat i granice dokaza

`project.pbxproj` i `Info.plist` prošli su `plutil -lint`, a deljena šema XML proveru. Identifikatori iz `BuildableReference` odgovaraju stvarnim ciljevima i nazivima proizvoda. Faza aplikacije uključuje `RentalApp.swift` i `RentalStore.swift`, dok testni cilj koristi `RentalAppTests.swift`; oba cilja su povezana sa isporučenim lokalnim paketom `RentalCore`. Deklarisani minimalni iOS je 17.0. Ikona iz kataloga resursa ima 1024 × 1024 piksela. `Info.plist` sadrži objašnjenja za kameru, galeriju i lokalnu mrežu.

`xcode-select -p` pokazao je `/Library/Developer/CommandLineTools`. `xcodebuild -version` prijavljuje da zahteva puni Xcode, a `xcrun simctl list devices` da alat `simctl` nije dostupan. Zato nema izvršnog dokaza za izgradnju, potpisivanje ili pokretanje iOS cilja na simulatoru ili iPhone-u, za pravu kameru i njene sistemske dozvole, za čuvanje i čitanje sesije iz Keychain-a na uređaju i za LAN vezu telefona preko pristupne tačke. Na iPhone-u završni praktični koraci obuhvataju prijavu na LAN servis, odbijanje i ponovno dopuštanje kamere, stvarno fotografisanje, uklanjanje i ponavljanje snimka i proveru konačnog dokaza na vebu. Catalyst slika potvrđuje izgled pojedinačne komponente, a macOS Swift test potvrđuje stvarne mrežne zahteve.
