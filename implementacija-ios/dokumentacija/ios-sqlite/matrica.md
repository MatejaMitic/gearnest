# Matrica zahteva za zadatak 3

Oznake su iz usvojene analize zadatka 1. Nazivi tokova povezuju ekrane, merodavne upise i kriterijume provere. Izvorni tekst zadatka definiše mobilnog korisnika i veb administratora. Za pojedinačne rezultate i ograničenja pogledati dva nezavisna izveštaja uz ovu matricu.

| Oznaka | Gde se koristi | Kriterijum prihvatanja | Trag provere |
| --- | --- | --- | --- |
| F01 | Prijava iOS/veb, /login i sesije | Tražena uloga odgovara nalogu. Pogrešni podaci i tuđi zapisi su odbijeni. | S, B, V1 |
| F02 | Odjava oba klijenta, /logout | Lokalni pristup prestaje i nakon prekida veze. Uspela odjava povlači token. | S, V2 |
| F03 | Profil oba klijenta, /me | Izmena sopstvenog imena, prezimena, telefona i emaila zajedno. Ponovno čitanje prikazuje izmenu. | S, V1, V2 |
| F04 | Promena lozinke, /password | Stara lozinka, dva nova unosa i provera različitosti. Nova prijava radi ažuriranom lozinkom. | S, V1, V2 |
| F05 | iOS katalog, /equipment i /photos | Naziv, fotografija, status i izbor konkretnog primerka. | S, B, V2 |
| F06 | iOS detalji i kalendar | Prikaz tipa, opisa, satnice, slobodnih i zauzetih delova perioda bez tuđeg identiteta. | T1, S, V2 |
| F07 | iOS rezervacija i sopstveni termini, /reservations | Potvrda intervala i satnice. Provera promene satnice, preklapanja i konkurentnosti. | T1, T3, S |
| F08 | iOS preuzimanje, /pickup | Samo vlasnik. Prozor od S−1 h do E; rani interval mora biti slobodan. Vreme je serversko. | T1, T3, T6 |
| F09 | Aktivno iznajmljivanje, /rentals | Sekundni prikaz vremena i proporcionalne cene, oznaka kašnjenja i neažurnosti. | T1, T2, T6, V2 |
| F10 | iOS kamera i povratak, /return | Pregled i ponavljanje snimka. Foto-dokaz i završni obračun upisuju se atomski. | T1, T5, D, S, V2¹ |
| F11 | iOS istorija i fotografije | Sopstveni završeni zapisi, oba vremena, trajanje, satnica, iznos i sačuvane slike. | T1, S, B |
| F12 | iOS obaveštenja, /notifications | Po jedno trajno obaveštenje za preuzimanje i za povratak, sa iznosom po završetku. | T1, T5, S |
| F13 | iOS prijava, /issues | Opis 1–500 znakova i dokaz uz opcioni izbor sopstvenog iznajmljivanja. Status opreme ostaje do odluke. | T1, T4, S, B |
| F14 | Veb inventar, POST /equipment | Čuva jedinstvenu oznaku, sve podatke, sliku i početni status. | B, T1 |
| F15 | Veb izmena inventara, PATCH /equipment/:id | Promena opisa/slike/satnice; zastarela verzija ne prepisuje novu. | T1, V2 |
| F16 | Veb status, /impact i /status | Razlog, konkretne posledice i ponovna potvrda pri promeni. Čuva audit i otkazivanja zajedno. | T1, B, V1 |
| F17 | Veb iznajmljivanja, /rentals | Aktivni i završeni zapisi sa kontaktom, planiranim i stvarnim vremenima, iznosom i fotografijama. | T1, B, S |
| F18 | Veb kalendar, /admin/calendar | Period, filter primerka, korisnik, istorijska stanja i tekuća zauzetost. | B, V1, V2 |
| F19 | Veb prijave i odluke | Dokaz, opis i povezan zapis. Odluka, razlog, vreme, administrator i posledice u jednoj transakciji. | T1, T4, B |

| Oznaka | Pravilo i mesto provere | Trag provere |
| --- | --- | --- |
| Z1 | Razdvojeni nativni SwiftUI i veb klijent. API sprovodi uloge i proverava vlasništvo. | S, B, V1, V2 |
| Z2 | Unutar transakcije proveriti preklapanje po fizičkom primerku. Dva konkurentna zahteva za isti termin daju jednu rezervaciju. | T1, T3 |
| Z3 | Proveriti granice S−3600 i E. Preuzimanje počinje u stvarnoj sekundi serverske potvrde. | T3, T6 |
| Z4 | Put vraćanja na telefonu poziva kameru. Proveriti dekodiranje JPEG/PNG i trajno čitanje dokaza kao korisnik i administrator. | D, S, B, V2¹ |
| Z5 | Ponoviti čitanje evidencije, suma i bajtova fotografije posle ponovnog otvaranja SQLite. | T1, T2 |
| P1 | Jedinstven code, nepromenljiva uloga i unapred kreirani nalozi. | T1, S, V1 |
| P2 | HTTP za oba klijenta, jedan serverski sat, UTC sekunde, prikaz Europe/Belgrade. | T1, S, B |
| P3 | Termini [S,E), početak nije u prošlosti, minutna preciznost, susedni termini dozvoljeni. | T3, T6, V1 |
| P4 | Zamrznuta satnica. Za 120 RSD/h očekuju se 0, 3, 11997, 12000 i 12003 pare na 0, 1, 3599, 3600 i 3601 s. Za 18 RSD/h očekuje se jedna para na 1 s. | T1, T3, T6 |
| P5 | Vlasništvo, ispravnost, fizička zauzetost i rezervacije tokom dodatnog ranog intervala. | T1, T3, T6 |
| P6 | Po isteku razlikovati nepreuzetu i neostvarenu rezervaciju zbog kašnjenja prethodnog korisnika. Obraditi i nakon restarta. | T2, T3 |
| P7 | Aktivni obračun traje do uspešnog vraćanja. Rani povratak oslobađa termin. Kod kašnjenja proveriti blokadu i naknadno preuzimanje još važećeg termina. | T1, T2, T3 |
| P8 | Održavanje i isključenje otkazuju nepreuzete, dopuštaju aktivne povratke. Promena na ispravnu opremu ne obnavlja ranije termine. | T1, B |
| P9 | Prijava sa opisom, čitljivom slikom i opcionim sopstvenim iznajmljivanjem. Odluka je odgovornost administratora. | S, T1, T4 |
| P10 | Kamera za vraćanje, kamera/galerija za problem, ograničenja slika i nedeljiv upis. Fizička kamera zahteva uređaj. | D, T1, T5, V2¹ |
| P11 | Trajni ključevi zahteva i provera ishoda, najviše jedan obračun i obaveštenje po događaju. Prikaz poslednjih potvrđenih podataka pri prekidu. | T1, T4, T5, S, V2 |
| P12 | Četiri obavezna kontakt polja, provera telefona i emaila, stare lozinke i dve nove. U skladištu izvedeni dokaz lozinke. | S, V1, V2 |

## Oznake dokaza

- **S** — [Swift HTTP proba](../../provere/swift-http.test.mjs) pokreće stvarni RentalAPI i URLSession, pa upoređuje obračun sa administratorskim čitanjem iz iste SQLite baze.
- **B** — [provera u pregledaču](../../provere/admin-pregledac.mjs) pokreće Chrome, kreira opremu, pregleda povratni dokaz i potvrđuje posledice odluke. Izvršeni veb scenariji opisani su i u V2.
- **T1–T6** — [integracioni testovi](../../provere/tokovi.test.mjs), redom dve uloge i restart, istek zbog kašnjenja, konkurentne rezervacije, konkurentni duplikat prijave, simulirani prekid upisa, granične sekunde.
- **D** — [dekoder slike](../../provere/slike.test.mjs) proverava bajtove stvarnog JPEG-a i PNG-a, veličinu, format i nepotpune dokaze.
- **V1** i **V2** — [nezavisna provera servisa](validacija-servisa.md) i [nezavisna provera klijenata](validacija-klijenata.md). Izveštaji razlikuju izvršene testove od pregleda izvornog koda.
- **¹** Fizičko snimanje i dozvole na iPhone-u zahtevaju uređaj. Testni JPEG, izvršavanje mrežnog jezgra i provera tipova za Mac Catalyst pokrivaju odvojene delove tog toka.

## Izrada i provera

Arhitekturu i prihvatne kriterijume definisao je gpt-6.2-astra sa nivoom rasuđivanja ultra. Tri odvojena izvođača gpt-6-luna dobila su servis, iOS aplikaciju i veb administraciju. Posle integracije dva nova validatora gpt-6.2-astra, oba na nivou ultra, nezavisno su pročitala zahteve i izvršila svoje provere. Njihovi izveštaji navode nađene greške i ishode ponovljenih testova.

Validator servisa izvršio je 19 provera. Poseban Swift HTTP test prolazi korisnički tok i zatim kao administrator čita isti upis. Validator klijenata izvršio je još 11 scenarija, od čega devet u Chrome-u, jedan sa iscrtavanjem SwiftUI kalendara i jedan sa prekidom odgovora posle stvarnog upisa prijave. Svih pet Swift Testing testova jezgra je prošlo. Komande za ponavljanje nalaze se u [uputstvu](../../README.md).

U dodatnoj izvršnoj probi na ovom Mac-u UIKit je izvornih 2.400 × 1.200 piksela kroz produkcijsku putanju za pripremu dokaza pretvorio u čitljiv JPEG od 1.600 × 800 piksela i 21.279 bajtova. Isti ulaz i granice nalaze se u Xcode testu `testReturnPhotoIsReadableAndFitsTheUploadLimit`. Stvaran snimak, dozvole i izvršenje XCTest paketa na iOS-u traže Xcode sa odgovarajućim SDK-om i uređaj za kameru.

## Naknadna provera na GitHub-u

[GitHub CI izveštaj](github-ci.md) beleži uspešan unsigned iOS simulator build na Xcode-u 16.4 i ponovljene servisne i Swift testove 7.12.2026. Time je dopunjena ranija granica dokaza bez Xcode-a; provera stvarne kamere i uređaja ostaje otvorena.
