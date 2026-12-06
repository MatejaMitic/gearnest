# Nezavisna validacija servisa i SQLite evidencije

## Obim i način provere

Proverena je implementacija zadatka 3 u direktorijumu `implementacija-ios`. Osnov su svih pet strana izvornog projektnog zadatka iz `izvorni_materijal/projektni_zadatak_2026_2027.txt` i svih 19 funkcija, pet ograničenja i dvanaest pretpostavki iz `dokumentacija/analiza_korisnickih_zahteva.md`. Validacija je obavljena 5. decembra 2026. na macOS-u, uz Node.js 24.18.0, ugrađeni SQLite i sistemski ImageIO dekoder.

Nezavisni testovi iz `provere/validator-servis.test.mjs` pokreću dva zasebna Node procesa. Svaki otvara sopstvenu konekciju ka istoj privremenoj SQLite datoteci i sluša na posebnom TCP portu na adresi 127.0.0.1. Treća konekcija proverava sačuvane podatke i namerno prekida određene upise. HTTP zahtevi, prijava, obrada slike i SQLite transakcije koriste proizvodni kod. Samo serverski sat je pod kontrolom testa. Pri proveri restarta oba HTTP procesa se zatvaraju i ponovo pokreću sa istom datotekom. Svaki test dobija novu bazu.

Komanda za ponavljanje iz korena projekta zahteva macOS Command Line Tools i dozvolu za lokalni TCP port.

```sh
node --test implementacija-ios/servis/server.test.mjs \
  implementacija-ios/provere/tokovi.test.mjs \
  implementacija-ios/provere/slike.test.mjs \
  implementacija-ios/provere/validator-servis.test.mjs
```

**Prošlo je svih 19 testova** iz četiri datoteke, uključujući devet novih nezavisnih testova. Nema preskočenih testova. Ispisana poruka „simuliran neuspeh upisa” pripada testu koji namerno izaziva SQLite grešku i proverava poništavanje promena.

Prilikom nezavisnog izvršavanja dva procesa su prvobitno uspevala da promene istu lozinku koristeći prethodnu vrednost. Posle ispravke jedan zahtev prolazi, a drugi dobija 403. Drugi reprodukovani problem bio je profil koji je odbijao važeći telefon sa 15 cifara i unutrašnjim crticama. Posle ispravke isti broj prolazi, pristup radi sekundu pre isteka sesije, a na samoj granici server vraća 401. Posebne regresione probe potvrdile su i atomsku izmenu profila, vremenske granice oba kalendara, prikaz blokade budućih rezervacija zbog kašnjenja i proveru poretka vremena pri vraćanju.

## Rezultati po funkciji

„HTTP” označava zahtev stvarnom servisu i proveru odgovora. „SQLite” označava dodatnu proveru baze ili namerno izazvana ograničenja transakcije. Fotografije su proverene dekodiranjem i poređenjem vraćenih bajtova.

| Zahtev | Izvršena provera i rezultat |
| --- | --- |
| F01 | HTTP prijava Ane, Marka i administratora. Pogrešna uloga i pogrešna lozinka daju istu poruku 401. Zaštićeni pregled bez sesije vraća 401. Korisnički pristup administratorskoj listi i administratorska potvrda tuđeg preuzimanja ili povratka se odbijaju. |
| F02 | Za obe uloge drugi proces posle odjave odbija isti token. Odjava dodatne sesije tokom aktivnog iznajmljivanja ostavlja obračun aktivnim u prvobitnoj sesiji. |
| F03 | Za oba naloga potvrđeno čuvanje kontakta i ponovno čitanje nakon restarta. Prazno ime, nevažeći telefon i email, pokušaj izmene uloge ili korisničkog imena daju 400 bez delimične promene. Simulirana greška upisa rezultata zahteva vraća i promenu profila. |
| F04 | Za obe uloge proverene su pogrešna stara lozinka, kratka, ista i različito ponovljena nova lozinka. Posle uspešne izmene važi nova lozinka. SQLite sadrži izvedenu vrednost. Za dva različita predloga sa istom starom lozinkom tačno jedan proces dobije 200, drugi 403. |
| F05 | Autentifikovani katalog vraća četiri početna fizička primerka. Administratorski dodat i izmenjen primerak može da učita druga uloga iz drugog procesa. Neispravan primerak ostaje u evidenciji. |
| F06 | Intervali u korisničkom kalendaru imaju samo početak, kraj i vrstu. Proverene su obe poluotvorene granice, rani početak i ograničenje na izabrani period. Direktno otvaranje kalendara nakon restarta uklanja isteklu nepreuzetu rezervaciju iz prikazane zauzetosti. |
| F07 | Za isti primerak i termin dva odvojena procesa vraćaju 201 i 409. Susedni termini i istovremeno zauzimanje drugog primerka prolaze. Prošlost, podminutni, prazan i obrnut interval se odbijaju. Zastarela cena zahteva ponovnu potvrdu. Isti ključ i sadržaj u više procesa daju isti ID. Drugi nalog ne može pročitati rezultat ključa. |
| F08 | Provereni su S−3601, S−3600, E i preklapanje dodatnog ranog perioda. Tuđa potvrda se odbija. Različite ponovljene potvrde daju isto jedno iznajmljivanje i isto vreme. |
| F09 | Stvarni početak, protekle sekunde i tekući iznos računaju se iz zamrznute cene. U 4500 s provereno je 150 RSD po ceni 120 RSD/h. Posle E označava se kašnjenje i obračun traje do vraćanja. |
| F10 | Dva procesa mogu istovremeno potvrditi isto vraćanje. Oba dobijaju isti zapis sa istom jednom fotografijom, završetkom i cenom. Oštećeni dokaz i greška SQLite upisa ostavljaju korišćenje aktivnim. Vraćanje uspeva i kada je primerak isključen ili u održavanju. |
| F11 | Korisnik dobija svoja iznajmljivanja. Drugi nalog ne dobija ni tuđu istoriju ni fotografije. Konačno vreme, trajanje, cena i dokaz su dostupni nakon restarta. Istek nepreuzete rezervacije ne stvara iznajmljivanje. |
| F12 | Jedno obaveštenje o početku i jedno o kraju potvrđena su u SQLite-u, preko drugih procesa i posle restarta. Ponovne potvrde ne stvaraju višak. Drugi nalog dobija svoju praznu listu. |
| F13 | Proverene prijave iz kataloga i prijave povezane sa sopstvenim aktivnim i završenim iznajmljivanjem. Opis samo sa razmacima i opis od 501 znaka se odbijaju, 500 znakova prolazi. Bez slike, uz nečitljivu sliku ili vezu sa tuđim ili pogrešnim iznajmljivanjem nema prijave. Isti ključ i promenjen redosled JSON polja daju jednu prijavu. |
| F14 | Dodavanje sa fotografijom i ispravnim atributima prolazi administratoru. Korisnička uloga, dupla oznaka, nulta ili razlomljena satnica u parama, prazan naziv, nedozvoljen status i neispravna slika su odbijeni. |
| F15 | Izmena kataloške fotografije i satnice važi u oba procesa. Stara verzija vraća 409. Rezervacija sačuva svoju prvobitnu satnicu, a cena završenog korišćenja ostaje proverljiva nakon restarta. |
| F16 | Provera posledica sadrži identifikatore pogođene rezervacije i aktivnog korišćenja. Promena skupa posledica čini prethodnu potvrdu nevažećom. Održavanje i isključivanje otkazuju nepreuzete rezervacije sa razlogom. Vraćanje statusa na ispravno dozvoljava novu rezervaciju. Stara otkazana ostaje otkazana. |
| F17 | Administrator čita stvarni početak i završetak, satnicu, zbir, ime naloga, telefon, email i izvorne bajtove fotografija. Iznosi odgovaraju onima koje je vlasnik dobio kroz povratak. |
| F18 | Administratorski period uključuje rani stvarni početak i izostavlja aktivni zapis iz nepovezanog budućeg perioda. Za određeni primerak proverena su tri odvojena zapisa u stanjima završena, otkazana i potvrđena. |
| F19 | Administrator vidi prijavu i slike. Izazvan prekid usred promene odluke ne ostavlja status, istoriju promene niti otkazivanje rezervacije. Ponovljen zahtev uspešno čuva odluku, razlog, vreme i administratora. Oba dokaza su dostupna posle restarta. |

## Ograničenja i pretpostavke

| Pravilo | Dokaz |
| --- | --- |
| Z1, P1 | Tri unapred pripremljena naloga i četiri različite oznake. HTTP razdvaja uloge i pristup zaštićenim zapisima. Dupla oznaka fizičkog primerka je odbijena. |
| Z2, P2, P3 | Dva procesa i dve aplikacijske konekcije nad istom datotekom. Konkurentna i susedna rezervisanja, isteci nakon restarta i granične sekunde potvrđeni su preko HTTP-a. Unix vreme dolazi sa servera. |
| Z3, P5 | Tačno sat pre početka je dozvoljeno, sekunda ranije i tačno u E se odbijaju. Drugi važeći termin u dodatnom ranom periodu i nevraćena oprema sprečavaju izdavanje. |
| Z4, P10 | JPEG i PNG prolaze proveru piksela. Provereni su pogrešan format, nedovršena slika, pokvaren PNG kontrolni zbir, prekoračenje veličine i broja piksela. Binarni sadržaj ostaje identičan nakon restarta. Namerno prekinut završni upis ne ostavlja fotografiju, završetak ni drugo obaveštenje. |
| Z5, P11 | Procesi stvarno čitaju sačuvane rezervacije, snimljenu satnicu, dokaze, događaje i završen obračun. SQLite provere `integrity_check` i `foreign_key_check` prolaze. Ponovni zahtev, drugi ključ za već završen događaj i čitanje rezultata prethodnog zahteva pokrivaju oporavak posle neizvesnog ishoda. |
| P4 | Na 120 RSD/h trajanja 0, 1, 3599, 3600 i 3601 s daju redom 0,00, 0,03, 119,97, 120,00 i 120,03 RSD. Na 18 RSD/h jedna sekunda daje 0,01 RSD. Odrađen je slučaj u kome serverski sat pre povratka pokazuje vreme ranije od početka. |
| P6, P7 | Po isteku se razlikuju nepreuzeta i neostvarena rezervacija. Kašnjenje sprečava novu rezervaciju i sledeće preuzimanje. Oznaka blokade vidljiva je i uz sledeću rezervaciju istog naloga i uz buduću rezervaciju drugog naloga. Posle vraćanja još važeći termin može se preuzeti. Rani povratak oslobađa ostatak termina. |
| P8, P9 | Provereni su održavanje, privremeno isključivanje, vraćanje u upotrebu, očuvanje istorije, razlog otkazivanja i pregled posledica. Prijava bez odluke ostavlja opremu ispravnom. |
| P12 | Negativni i pozitivni slučajevi profila i lozinke za obe uloge. Izvedena vrednost lozinke i konkurentna promena dodatno su proverene direktno i preko dve aplikacijske konekcije. |

## Granica dokaza

Servisom se potvrđuju poslovna pravila zadatka 3, trajnost i pristup evidenciji. Ova provera ne izvršava iOS korisnički interfejs, dozvolu i stvarni snimak kamere, lokalno zatvaranje sesije bez mreže, prikaz zone Europe/Belgrade i otkucavanje prikazanog iznosa svake sekunde. Provere tih svojstava pripadaju klijentskim validacijama. HTTP prihvata dekodiranu sliku, a njeno poreklo iz upravo obavljenog snimanja može se potvrditi na uređaju. Restart ovde znači uredno gašenje i ponovno pokretanje oba procesa. Nestanak napajanja, fizički kvar diska i oporavak iz rezervne kopije nisu simulirani.
