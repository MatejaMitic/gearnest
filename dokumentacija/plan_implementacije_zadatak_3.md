# Zadatak 3 - plan implementacije

Datum: 5.12.2026. Jezik aplikacija i dokumentacije: srpski, latinica.

## Cilj i izvori

Isporuka je potpuno operativan sistem za iznajmljivanje fakultetske tehničke opreme: nativna iOS aplikacija za korisnika, veb aplikacija administratora i zajednički servis sa trajnim podacima. Zadatak 3 izričito traži oba klijenta. Nije dovoljno preneti mobilni prototip u WebView niti napraviti dve nezavisne lokalne evidencije.

Merodavni izvori su `izvorni_materijal/projektni_zadatak_2026_2027.pdf` (svih pet strana; sistem na str. 2-3, zadatak 3 na str. 5), njegova tekstualna kopija i `dokumentacija/analiza_korisnickih_zahteva.md` (F01-F19, Z1-Z5, P1-P12). `prototip/` služi kao prethodni interaktivni dizajn, inventar tokova i izvor postojećih fotografija/fontova sa licencama. Prototip nije završena implementacija niti zamena za API ili nativni iOS interfejs. Sačuvati proizvode zadataka 1 i 2.

## Jednostavan tehnološki izbor

- iOS: Swift, SwiftUI, URLSession, Keychain za sesiju, sistemska kamera za vraćanje i PhotosPicker/kamera za prijave problema. Ispravan Xcode projekat sa deljenom šemom, aplikacijom, testovima i neophodnim dozvolama.
- Zajednički servis: mali lokalni HTTP/JSON API sa serverskom autentikacijom, validacijom, poslovnim pravilima, kontrolom pristupa i transakcijama. Arhitekta bira minimalan održiv Python ili Node servis prema dostupnom okruženju, uz kratko obrazloženje. Klijenti nemaju direktan pristup bazi.
- Podaci: SQLite je početni izbor zbog jedne datoteke, transakcija i rada bez naloga, zasebnog DB procesa ili cloud usluge. Korisnik je MongoDB naveo kao okvirni primer, a prioritet je jednostavnost. Ako arhitekta utvrdi opravdan razlog za drugi izbor, dokumentovati ga. Fotografije sačuvati trajno i transakciono povezati sa događajem; BLOB-ovi u bazi su prihvatljiv jednostavan izbor.
- Administrator: HTML/CSS/JavaScript bez nepotrebnog frontend frameworka, poslužen sa istog servisa. Prilagoditi već pripremljen vizuelni jezik, dostupne resurse i tokove.
- Bez obaveznih eksternih servisa, pretplata, produkcionog deploy-a i App Store objave. Lokalno pokretanje jednim jasno dokumentovanim korakom; fizički iPhone može pristupiti lokalnom servisu preko LAN adrese.

## Obavezna funkcionalna pokrivenost

| Oznake | Isporuka i kriterijum prihvatanja |
| --- | --- |
| F01-F04 | Prijava sa serverskom proverom uloge; odjava koja zatvara lokalni pristup; profil obe uloge sa validacijom; promena lozinke uz proveru stare, dva nova unosa i bez čuvanja čistog teksta. |
| F05-F06 | Nativni katalog sa fotografijama i nazivima; detalji, status, opis, satnica i kalendar slobodnih/zauzetih termina bez tuđih ličnih podataka. |
| F07 | Izbor termina i potvrda satnice, atomska rezervacija bez preklapanja, sopstveni pregledi svih stanja i razumljive greške. |
| F08-F09 | Sopstveno preuzimanje u dozvoljenom prozoru uz proveru proširenog intervala; stvarni početak; aktivna iznajmljivanja, sekundno trajanje i proporcionalna cena, jasno kašnjenje. |
| F10-F12 | Nova fotografija kamerom pri vraćanju, pregled/ponavljanje snimka, trajno čuvanje i konačan obračun u jednom događaju; istorija sa dokazima; jedno trajno obaveštenje po početku i završetku. |
| F13 | Problem pre, tokom i nakon korišćenja; opis 1-500 znakova, fotografija, opcioni izbor sopstvenog iznajmljivanja, trajna prijava bez automatske promene statusa. |
| F14-F16 | Veb dodavanje i izmena opreme, fotografija, jedinstvena oznaka, satnica; verzionisanje izmena; promena statusa sa razlogom, prikazom i potvrdom svih posledica. |
| F17-F18 | Veb pregled svih aktivnih/završenih iznajmljivanja sa kontaktom korisnika, vremenima, obračunom i fotografijama; kalendar svih rezervacija sa izborom perioda i opreme. |
| F19 | Veb obrada problema sa fotografijama, odlukom, obrazloženjem, administratorom i vremenom; odluka, status i otkazivanja čuvaju se zajedno. |

## Poslovna pravila koja zahtevaju izričitu proveru

1. Jedan predmet je jedan primerak; uloge i korisnička imena unapred su zadati. Registracija je u izvornom PDF-u primer formata analize, a prema usvojenoj P1 nije funkcionalni zahtev. Ne dodavati plaćanje, čet, LLM, SMS ili proizvoljna pravila naplate.
2. Jedna zajednička evidencija i serverski sat. Podaci preživljavaju restart. UTC trenuci i Europe/Belgrade prikaz; trajanje iz stvarnih sekundi, bez uticaja klijentskog sata i promene letnjeg vremena.
3. Termini su [S,E), u minutnoj preciznosti. S nije u prošlosti i E>S. Susedni termini su dozvoljeni; konkurentni preklapajući zahtevi imaju samo jednog pobednika.
4. Satnica se čuva uz rezervaciju. Računati u celobrojnim parama ili tačnoj decimalnoj aritmetici; half-up tek pri konačnom iznosu. Proveriti 120 RSD/h za 0, 1, 3599, 3600, 3601 sekundu i 18 RSD/h za 1 sekundu.
5. Preuzimanje je dozvoljeno od S-3600 uključivo do E isključivo, samo vlasniku, kada je oprema ispravna i fizički slobodna. Proveriti ceo dodatni rani interval prema drugim važećim rezervacijama.
6. Nepreuzeta rezervacija u E ističe bez naknade. Razlikovati nepreuzetu i neostvarenu zbog prethodnog kašnjenja; izvršiti obradu isteka i nakon restarta.
7. Aktivno iznajmljivanje traje do vraćanja, cena teče i posle E. Kašnjenje blokira nove rezervacije i preuzimanja. Rani povratak oslobađa ostatak termina; naredne još važeće rezervacije ostaju upotrebljive.
8. Održavanje/isključivanje blokira nove rezervacije i preuzimanja, otkazuje sve potvrđene nepreuzete rezervacije uz razlog, ali dopušta vraćanje već aktivne opreme. Povratak statusa ne obnavlja otkazane termine. Zastareo pregled posledica mora tražiti novu potvrdu.
9. Fotografije vraćanja moraju biti nove iz kamere; galerija je dozvoljena za prijavu problema. Dekodirati/validirati JPEG i PNG, ograničiti veličinu, štititi fotografije prema ulozi/vlasniku. Simulator ili test fotografija ne predstavljaju dokaz fizičke kamere.
10. Neuspeh fotografije/upisa ne završava iznajmljivanje. Ponovljeni zahtevi i izgubljeni odgovori ne dupliraju događaje, prijave, obračune ili obaveštenja. Stabilni identifikatori zahteva, provera ishoda i oporavak moraju postojati i u klijentima.
11. Greške mreže i neažurni podaci imaju jasnu oznaku i ponovno učitavanje; ne prikazivati lažnu potvrdu ili nulu kao dokaz dostupnosti. Proveriti ponašanje u praznim stanjima, nakon promene naloga i isteka sesije.
12. Lični podaci i lozinke po P12; server proverava svaku operaciju, direktan pristup tuđem zapisu/fotografiji i administratorov pokušaj korisničkog preuzimanja. Bez lozinki/tokena u logovima ili javnom API odgovoru.

## Organizacija agenata i radni paketi

Novi čet vodi arhitekta **gpt-6.2-astra / ultra**. Na osnovu ovog plana i izvora prvo zapisuje arhitekturu, model podataka, API ugovor i detaljne kriterijume prihvatanja, a zatim dodeljuje ograničene pakete izvođačima **gpt-6-luna** (jeftiniji modeli). Izvođači dobijaju svoj opseg datoteka i ugovor da izbegnu međusobno prepisivanje. Arhitekta koordinira, integriše, otklanja neusaglašenosti i ne prestaje posle plana.

1. Temelj: dostupno okruženje, API ugovor, podatkovni model, šeme stanja, inicijalni nalozi i oprema, strategija testiranja.
2. Izvođač servisa: SQLite/model, autentikacija, autorizacija, poslovna pravila, API, fotografije, idempotentnost, transakcije i izvršivi integracioni testovi.
3. Izvođač iOS-a: SwiftUI ekrani, autentikacija, API klijent, kalendar, tokovi rezervacije/iznajmljivanja, kamera, fotografije, profil i obaveštenja; Xcode projekat i testovi.
4. Izvođač administratora: svi F14-F19 i zajednički F01-F04, stvarne API integracije, prilagođen raspored, stanja i pristupačnost.
5. Integracija i provera: pokretanje servisa i oba klijenta, kompletan tok nad istim podacima, automatizovane provere i vizuelni pregledi.
6. Dva nova nezavisna validatora, oba **gpt-6.2-astra / ultra**, nakon integracije. Validator A proverava celu matricu F/Z/P, API, ovlašćenja, konkurentnost, naplatu, restart i neuspehe. Validator B nezavisno proverava ceo obim, nativni iOS build/UI, administratorske tokove, fotografije, uputstva i pokrivenost testovima. Oba čitaju izvorne zahteve i izvršavaju dostupne provere; nisu dovoljni pregled koda ili prihvatanje autorovog izveštaja. Nalaze pretvoriti u popravke i ponovo proveriti relevantne tokove.
7. Dokumentacija i paket: korisničko i tehničko uputstvo, matrica pokrivenosti sa dokazima, odvojeni izveštaji dva validatora, jednostavan PDF na srpskom, prenosivi ZIP bez privremenih baza, tokena i build artefakata.

## Završni dokazi i isporuke

- Predlog rasporeda: `implementacija/` sa iOS projektom, servisom, administratorom, testovima i skriptama; postojeći prototip ostaje zaseban. Arhitekta može precizirati nazive.
- API/integracioni testovi koriste izolovanu bazu i kontrolisan sat samo u test okruženju. Testirati stvarni HTTP put, ne samo pomoćne funkcije. Demonstracioni režim mora biti jasno odvojen od stvarnog rada.
- Izvršiti stvaran `xcodebuild` i raspoložive iOS testove. Proveriti administratorski interfejs u pregledaču. Sačuvati konkretne komande, rezultate i ograničenja.
- Ako Xcode, iOS runtime ili fizički uređaj nisu dostupni, pokušati bezbedne raspoložive načine provere, a nerešenu proveru precizno obeležiti. Ne nazivati neizvršene provere uspešnim i ne predstavljati simulator kao test fizičke kamere.
- PDF `output/pdf/zadatak_3_tehnicki_pregled.pdf`: šta je napravljeno, aplikacije i osnovni tokovi, lokalno pokretanje i demo nalozi, arhitektura i izbor SQLite, model/ključna pravila, zaštita podataka, testovi i realna ograničenja. Koristiti PDF veštinu, ugrađene fontove sa srpskim slovima i vizuelno pregledati sve strane.
- README korena ažurirati za zadatak 3, očuvati pristup dokumentaciji zadataka 1 i 2. Pripremiti `output/implementacija_zadatak_3.zip` i proveriti da uputstva rade sa sadržajem paketa.
- Završni odgovor dati tek po završetku rada, kratko na srpskom, sa putanjom iOS projekta, pokretanjem, PDF-om, paketom i stvarnim rezultatima provera. Ne postavljati pitanja korisniku; obrazložene pretpostavke zapisati.
