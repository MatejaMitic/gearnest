<!-- Urediv izvor sadržaja. Naslov i podaci o radu dodaju se u skripti izradi_dokument.py. -->

# 1. Cilj

Sistem omogućava organizovano, efikasno i bezbedno iznajmljivanje tehničke opreme fakulteta, kao što su kamere, mikrofoni i laptopovi. Rešava problem nepovezanih evidencija o dostupnosti, rezervacijama, korišćenju i stanju opreme. Korisnik može da proveri slobodan termin, rezerviše i preuzme opremu, prati trošak i evidentira vraćanje. Administrator prati opremu, sva iznajmljivanja i prijavljene probleme i odlučuje o održavanju.

Analiza određuje korisničke akcije, potrebne podatke i ponašanje sistema pri uspehu i grešci. Osnovu čine opis sistema i zadatak 1 iz dokumenta „Projektni zadatak 2026_2027”, str. 2-4. Neodređeni zahtevi razrešeni su obrazloženim radnim pretpostavkama u celini 4, u skladu sa napomenom na str. 1 izvornog zadatka.

# 2. Opseg

## 2.1. Funkcionalnosti u opsegu

U opseg sistema ulaze sledeće funkcionalnosti. Oznake F01-F19 povezuju ovaj pregled sa pojedinačnim opisima u celini 6.

- F01: Prijavljivanje i provera ovlašćenja prema ulozi i vlasništvu nad podacima.
- F02: Odjavljivanje sa sistema.
- F03: Pregled i izmena sopstvenih ličnih podataka za obe uloge.
- F04: Promena sopstvene lozinke za obe uloge.
- F05: Pregled kataloga opreme sa fotografijom i nazivom.
- F06: Pregled detalja opreme, satnice i kalendara dostupnosti.
- F07: Rezervisanje opreme uz proveru dostupnosti i pregled sopstvenih rezervacija.
- F08: Potvrđivanje preuzimanja i beleženje stvarnog početka korišćenja.
- F09: Praćenje aktivnog iznajmljivanja, trajanja i tekućeg iznosa.
- F10: Evidentiranje vraćanja uz fotografisanje, čuvanje fotografija i konačan obračun.
- F11: Pregled istorije sopstvenih iznajmljivanja.
- F12: Prijem i pregled obaveštenja unutar aplikacije o početku i završetku iznajmljivanja.
- F13: Prijavljivanje problema sa opremom uz kratak opis i fotografiju.
- F14: Administratorsko dodavanje opreme.
- F15: Administratorska izmena podataka o opremi.
- F16: Administratorska promena statusa opreme prema ispravnosti i dostupnosti.
- F17: Administratorski pregled svih iznajmljivanja, korisnika, obračuna i fotografija vraćanja.
- F18: Administratorski pregled kalendara svih rezervacija.
- F19: Administratorski pregled prijavljenih problema i fotografija i evidentiranje odluke o daljem postupanju.

Trajno i konzistentno čuvanje zajedničkih podataka, zaštita tuđih podataka, sprečavanje preklapanja rezervacija i obrada grešaka predstavljaju zajedničke zahteve svih navedenih funkcionalnosti.

## 2.2. Funkcionalnosti van opsega

- Stvarno kartično ili drugo elektronsko plaćanje, izdavanje fiskalnih računa i povraćaj novca. Sistem obračunava i prikazuje iznos za plaćanje.
- Čet i razmena privatnih poruka sa administratorom.
- Automatski email i SMS podsetnici. Obaveštenja unutar aplikacije ostaju u opsegu.
- Automatsko predlaganje termina ili generisanje opisa problema pomoću LLM modela.
- Samostalna registracija, administriranje naloga i oporavak zaboravljene lozinke. Nalozi se pripremaju pre upotrebe, prema pretpostavci P1.
- Korisničko otkazivanje, pomeranje i produžavanje rezervacije kao zasebne akcije. Sistem obrađuje istek i nedostupnost prema pravilima P6-P8.

Predmet ove predaje je analiza iz zadatka 1. Interaktivni prototip i implementacija pripadaju narednim zadacima i nisu deo ovog dokumenta.

# 3. Korisnici i uloge

## 3.1. Korisnik

Korisnik pristupa sistemu mobilnom aplikacijom. Nakon prijave može da menja svoje lične podatke i lozinku, pregleda katalog i detalje opreme sa kalendarom, rezerviše slobodan termin i pregleda svoje rezervacije. Za sopstvenu rezervaciju potvrđuje preuzimanje, prati aktivno trajanje i cenu i evidentira vraćanje uz obavezno fotografisanje. Pregleda istoriju svojih iznajmljivanja, prima obaveštenja o njihovom početku i završetku i prijavljuje problem sa opremom.

Korisnik vidi zauzetost termina drugih korisnika bez njihovih ličnih podataka. Ne može da pristupi tuđim rezervacijama, iznajmljivanjima, fotografijama, prijavama problema ili obaveštenjima, niti da menja podatke, satnicu ili status opreme. Nema administratorska ovlašćenja.

## 3.2. Administrator

Administrator pristupa sistemu veb aplikacijom. Može da menja sopstvene lične podatke i lozinku, dodaje opremu, menja njene podatke i određuje administrativni status. Ima uvid u sva iznajmljivanja, podatke o korisnicima, stvarna vremena početka i završetka, trajanja, tekuće i konačne iznose i fotografije nastale prilikom vraćanja. Pregleda kalendar svih rezervacija, prijavljene probleme i priložene fotografije i beleži odluke o održavanju ili privremenom isključivanju.

Administrator ne potvrđuje preuzimanje ili vraćanje u ime korisnika i ne menja naknadno zabeležena vremena, obračune i fotografije. Administratorska uloga ne daje mogućnost menjanja tuđih ličnih podataka ili lozinki. Lozinke se nikada ne prikazuju ni jednoj ulozi.

## 3.3. Zajednička pravila pristupa

Obe uloge imaju ime, prezime, kontakt telefon, email adresu, jedinstveno korisničko ime i lozinku. Neprijavljena osoba može samo da se prijavi. Sistem proverava ovlašćenje pri svakom čitanju i svakoj promeni, uključujući pokušaj direktnog pristupa tuđem zapisu. Korisnik ne bira niti menja svoju ulogu prilikom prijave ili izmene profila.

# 4. Ograničenja i pretpostavke

Oznaka Z označava zahtev iz izvornog zadatka, a oznaka P radnu pretpostavku uvedenu da bi ponašanje bilo jednoznačno. Pretpostavke predstavljaju odluke ove analize, a ne dodatne tvrdnje iz izvornog zadatka.

## 4.1. Osnovna ograničenja

- Z1 - Razdvojene aplikacije i ovlašćenja. Korisnik koristi mobilnu, a administrator veb aplikaciju. Ograničavanje akcija prema ulozi sprečava neovlašćenu promenu opreme i pristup tuđoj evidenciji.
- Z2 - Provera dostupnosti. Sistem pre prihvatanja rezervacije proverava izabrani period za konkretan primerak opreme. Dve važeće rezervacije istog primerka ne smeju da se preklapaju, jer isti predmet nije moguće istovremeno izdati dvema osobama.
- Z3 - Početak iznajmljivanja. Potvrda preuzimanja dozvoljena je najranije jedan sat pre početka rezervacije. Sistem beleži stvarno vreme potvrde, zato što je ono početak korišćenja i obračuna.
- Z4 - Fotografija pri vraćanju. Korisnik mora da fotografiše opremu pri vraćanju. Fotografije se trajno čuvaju uz iznajmljivanje, jer predstavljaju dokaz stanja opreme nakon korišćenja i dostupne su administratoru.
- Z5 - Čuvanje podataka. Baza podataka nije obavezna; lokalno čuvanje je dozvoljeno uz konzistentnost i dostupnost. Rešenje mora da čuva rezervacije, iznajmljivanja, cene i fotografije tako da sve funkcionalnosti ostanu operativne.

## 4.2. Radne pretpostavke i obrazloženja

**P1 - Identiteti i nalozi.** Jedna stavka kataloga predstavlja jedan fizički primerak sa jedinstvenom oznakom. Više istih kamera vode se kao odvojene stavke, čime je dostupnost jednoznačna. Nalozi sa unapred dodeljenom jednom ulogom pripremljeni su pre korišćenja. Registracija je u zadatku navedena kao primer formata opisa, pa se ne uvodi kao dodatna funkcionalnost. Korisničko ime i uloga se ne menjaju kroz profil.

**P2 - Zajednički podaci i vreme.** Mobilna i veb aplikacija koriste istu merodavnu evidenciju; dve nezavisne lokalne kopije nisu dovoljne. Podaci i fotografije opstaju nakon zatvaranja aplikacije i restarta sistema. Provera i upis rezervacije čine jednu nedeljivu promenu: od istovremenih zahteva za isti termin uspeva samo prvi prihvaćeni. Sve vremenske oznake potiču iz zajedničkog sata; prikaz je u vremenskoj zoni Europe/Belgrade, a trajanje se računa iz stvarno proteklih sekundi. Tako promena sata ili podešavanje telefona ne menja cenu.

**P3 - Termini i granice.** Korisnik bira početak S i završetak E rezervacije sa preciznošću do minuta; S ne sme biti u prošlosti i E mora biti posle S. Termin obuhvata početak, a ne obuhvata završetak: [S, E). Zato su 10:00-11:00 i 11:00-12:00 susedni dozvoljeni termini. Provera preklapanja odnosi se na isti primerak; različita oprema može se rezervisati istovremeno. Ne uvodi se obavezan razmak između termina koji zadatak nije tražio.

**P4 - Satnica i obračun.** Valuta je RSD. Satnica je pozitivan iznos sa najviše dve decimale i čuva se uz rezervaciju; kasnija promena cenovnika važi samo za nove rezervacije. Cena se računa proporcionalno: sačuvana satnica × trajanje u sekundama / 3.600. Nema minimalnog naplativog sata, zaokruživanja trajanja naviše, depozita ili penala. Samo iznos se zaokružuje na dve decimale, pri čemu se tačno pola pare zaokružuje naviše. Tekuća cena se svaki put računa iz ukupnog trajanja, bez sabiranja ranije zaokruženih delova. Time isti period ima isti obračun pri svakom pregledu.

Pri satnici od 120,00 RSD/h, trajanje od 0 sekundi daje 0,00 RSD, 1 sekunda daje 0,03 RSD, 59 min 59 s daje 119,97 RSD, 60 min daje 120,00 RSD, a 60 min 1 s daje 120,03 RSD. Pri satnici od 18,00 RSD/h, 1 sekunda daje 0,005 RSD pre zaokruživanja, odnosno 0,01 RSD. Vreme završetka ne može biti pre početka; jednakost je dozvoljena ako su obe potvrde u istoj sekundi.

**P5 - Uslovi preuzimanja.** Za rezervaciju [S, E) preuzimanje je moguće od S minus jedan sat, uključujući tu granicu, do E, ne uključujući E. Korisnik može preuzeti samo svoju potvrđenu rezervaciju, dok je primerak ispravan i nije fizički kod drugog korisnika. Ako preuzima pre S, ceo dodatni period od trenutka preuzimanja do S mora biti slobodan od drugih važećih rezervacija; proverava se prošireni interval do E. Samo odsustvo aktivnog iznajmljivanja nije dovoljan dokaz slobodnog termina. Ranije preuzimanje odmah zauzima primerak i ulazi u obračun, čime se izbegava besplatno ili dvostruko korišćenje.

**P6 - Nepreuzete rezervacije.** Rezervacija ostaje važeća do E ako nije preuzeta. Kada E nastupi, automatski dobija stanje „nepreuzeta” i više ne zauzima termin. Nema iznajmljivanja ni naknade jer oprema nije preuzeta. Ako je u trenutku isteka preuzimanje blokirano kašnjenjem prethodnog korisnika, stanje je „neostvarena zbog nedostupnosti”. Obe evidencije ostaju vidljive u sopstvenim rezervacijama i administratoru, odvojeno od istorije stvarno izvršenih iznajmljivanja. Provera isteka radi i pri prvom pristupu nakon restarta.

**P7 - Kašnjenje i raniji povratak.** Iznajmljivanje se ne završava automatski u E: traje do uspešno evidentiranog vraćanja. Pri kašnjenju obračun se nastavlja po istoj satnici, bez penala. Do vraćanja su blokirani nova rezervacija tog primerka i svako sledeće preuzimanje. Postojeće naredne rezervacije ostaju sačuvane, uz jasnu oznaku da preuzimanje zavisi od vraćanja prethodnog korisnika. Po vraćanju, još važeće rezervacije ponovo dozvoljavaju preuzimanje ako su ostali uslovi ispunjeni; istekle se ne oživljavaju. Ako je oprema vraćena pre E, ostatak njenog termina se oslobađa. Ovim se usklađuju kalendar i stvarna raspoloživost.

**P8 - Status i održavanje.** Administrativni status primerka je „ispravna”, „u održavanju” ili „privremeno isključena”. Zauzetost se izvodi iz rezervacija i aktivnog korišćenja; ne izjednačava se sa ispravnošću. Održavanje i isključivanje važe do naredne odluke administratora i zabranjuju nove rezervacije i preuzimanja. Pri toj promeni sve potvrđene, još nepreuzete rezervacije tog primerka otkazuju se uz razlog „nedostupnost opreme”, bez naplate. Administrator pre potvrde dobija podatke o pogođenim rezervacijama, a njihovi korisnici vide razlog u sopstvenoj evidenciji. Aktivno iznajmljivanje ostaje aktivno i mora se moći vratiti. Povratak statusa na „ispravna” ne obnavlja otkazane rezervacije. Istorijski podaci se ne brišu promenom statusa.

**P9 - Problem i odluka.** Prijava sadrži opis od 1 do 500 znakova koji nisu samo razmaci i najmanje jednu fotografiju. Korisnik može da prijavi problem i pre preuzimanja, izborom opreme iz kataloga ili svoje rezervacije. Ako se problem odnosi na njegovo aktivno ili završeno iznajmljivanje, prijava se povezuje i sa njim. Sama prijava ne menja status opreme. Administrator na osnovu opisa i fotografija beleži odluku i, ako je potrebno, primenjuje P8. Time se razlikuju korisničko zapažanje i odgovornost za odluku o ispravnosti.

**P10 - Fotografije i završetak.** Pri vraćanju nastaje najmanje jedna nova fotografija kamerom mobilnog uređaja; stara fotografija iz galerije ne zamenjuje fotografisanje pri vraćanju. Za prijavu problema može se dodati postojeća ili snimiti nova fotografija. Prihvataju se čitljive JPEG/PNG fotografije. Vraćanje je uspešno tek kada su fotografije i konačni zapis trajno sačuvani zajedno. Tada zajednički sat određuje vreme završetka. Ako kamera nije dostupna, dozvola je odbijena ili čuvanje ne uspe, iznajmljivanje ostaje aktivno i obračun traje; korisnik dobija uzrok i mogućnost ponovnog pokušaja. Ovo sprečava završetak bez obavezne evidencije.

**P11 - Pouzdanost i obaveštenja.** Početak i završetak generišu po jedno trajno obaveštenje unutar aplikacije tek nakon uspešnog upisa događaja. Ponovljena potvrda ili ponovni pokušaj nakon izgubljenog odgovora ne smeju napraviti duplo iznajmljivanje, drugi obračun ili duplo obaveštenje. Bez pristupa zajedničkoj evidenciji promene se ne potvrđuju; poslednje učitani podaci jasno su označeni kao nepotvrđeno aktuelni. Po uspostavljanju veze proverava se da li je prethodni zahtev već izvršen. Zato gubitak veze ne vodi lažnoj potvrdi ili prepisivanju tuđih promena.

**P12 - Ispravnost ličnih podataka.** Ime, prezime, kontakt telefon i email su obavezni. Telefon sadrži 6-15 cifara uz dozvoljene razmake, crtice i početni znak +; email mora imati važeći oblik. Nova lozinka ima najmanje osam znakova, razlikuje se od postojeće i unosi se dva puta uz staru lozinku. Ove provere omogućavaju upotrebljiv kontakt i otkrivaju tipografske greške. Lozinka se ne čuva kao čitljiv tekst. Detalji tehnologije čuvanja nisu predmet ove analize.

# 5. Tok korišćenja

## 5.1. Uspešno iznajmljivanje i vraćanje opreme

Preduslovi: korisnički nalog postoji; kamera K-01 je ispravna; za 7.12.2026. slobodan je period 09:00-12:00, uključujući vreme mogućeg ranijeg preuzimanja. Njena satnica je 120,00 RSD/h. Primer koristi izmišljenu oznaku opreme i ne predstavlja podatak o stvarnom inventaru.

1. Korisnik se prijavljuje mobilnom aplikacijom. Sistem potvrđuje identitet i omogućava korisničke funkcionalnosti (F01).
2. U katalogu pronalazi K-01 po nazivu i fotografiji, otvara detalje i proverava tip, opis, satnicu i kalendar dostupnosti (F05-F06).
3. Bira 7.12.2026. od 10:00 do 12:00 i potvrđuje rezervaciju. Sistem ponovo proverava dostupnost, čuva satnicu 120,00 RSD/h i zauzima termin. Rezervacija je vidljiva korisniku i administratoru (F07, F18).
4. U 09:30 korisnik fizički preuzima opremu i potvrđuje preuzimanje. Sistem proverava da je dodatni period 09:30-10:00 slobodan, beleži 09:30 kao stvarni početak i pokreće iznajmljivanje. Korisnik dobija obaveštenje o uspešnom početku (F08, F12).
5. U 10:45 korisnik pregleda aktivno iznajmljivanje. Sistem prikazuje proteklih 1 h 15 min i tekuću cenu 150,00 RSD (F09).
6. Pri vraćanju korisnik fotografiše kameru, proverava fotografiju i potvrđuje vraćanje. Uspešan zajednički upis fotografije i završetka nastupa u 11:30. Sistem evidentira trajanje od 2 h i konačnu cenu 240,00 RSD; ostatak rezervisanog termina se oslobađa (F10).
7. Korisnik prima obaveštenje o završetku i u istoriji vidi datum 7.12.2026, stvarno vreme 09:30-11:30, trajanje 2 h i cenu 240,00 RSD. Administrator može da pregleda isti zapis i fotografiju vraćanja (F11-F12, F17).

Ishod: završeno je jedno iznajmljivanje sa sačuvanom fotografijom, usklađenim vremenima i konačnim iznosom. Nije izvršena elektronska naplata.

## 5.2. Uspešna obrada problema i slanje na održavanje

Preduslovi: postoji prijava za mikrofon M-02, nastala tokom jednog korisničkog iznajmljivanja kroz F13. Sadrži opis „Zvuk se povremeno prekida” i fotografiju priključka. Oprema je u međuvremenu vraćena uz zasebnu fotografiju vraćanja; jedna naredna rezervacija je još potvrđena i nepreuzeta.

1. Administrator se prijavljuje veb aplikacijom i pristupa pregledu problema (F01, F19).
2. Otvara prijavu za M-02 i pregleda opis, fotografiju problema, podnosioca i povezano iznajmljivanje. U evidenciji iznajmljivanja pregleda i fotografiju vraćanja (F19, F17).
3. U kalendaru svih rezervacija proverava naredne termine za M-02 i utvrđuje koju rezervaciju pogađa odluka o održavanju (F18).
4. Beleži odluku „Poslati na održavanje” sa obrazloženjem „Potrebna provera priključka”. Sistem prikazuje posledicu promene statusa i pogođenu rezervaciju (F19, F16).
5. Administrator potvrđuje odluku. Sistem zajedno čuva odluku, status „u održavanju” i otkazivanje nepreuzete rezervacije sa razlogom „nedostupnost opreme”. Prijava dobija stanje „obrađena” (F19, F16).
6. Administrator proverava nov status i sačuvano obrazloženje. Oprema ne prihvata nove rezervacije ni preuzimanja; korisnik pogođene rezervacije u svojoj evidenciji vidi otkazivanje i razlog, bez obračunate naknade (F07, F18).

Ishod: problem je obrađen, odluka je evidentirana i neispravna oprema je nedostupna za novo korišćenje. Prethodno iznajmljivanje, njegova cena i obe vrste fotografija ostaju sačuvani.

# 6. Opis funkcionalnosti

Svaki opis navodi podatke koje osoba unosi ili bira i podatke koje sistem koristi ili formira. U svim funkcionalnostima važe ograničenja i pretpostavke iz celine 4. Ako nema ovlašćenja, sistem odbija zahtev bez otkrivanja zaštićenih podataka. Ako čuvanje ne uspe, ne prikazuje se potvrda uspeha; prethodno potvrđeno stanje ostaje merodavno, a korisnik dobija objašnjenje i mogućnost ponovnog pokušaja. Unosi se čuvaju za ispravku kada je to moguće, osim lozinki.

## Funkcionalnost: F01 - Prijavljivanje i provera ovlašćenja

**Podaci:** Unos: korisničko ime i lozinka. Sistem koristi nalog, dokaz ispravnosti lozinke i dodeljenu ulogu; formira prijavljenu sesiju.

**Opis:** Osoba unosi podatke i potvrđuje prijavu. Sistem proverava obavezna polja, nalog i da li uloga odgovara aplikaciji: Korisnik mobilnoj, Administrator veb aplikaciji. Ovlašćenja se proveravaju i pri svakoj narednoj akciji.

**Uspeh:** Osoba pristupa mogućnostima svoje uloge. Rezervacije, iznajmljivanja i obaveštenja korisnika ograničeni su na njegov nalog; administrator dobija ovlašćene preglede svih zapisa.

**Greške:** Za prazan unos traži se dopuna. Za pogrešne podatke prikazuje se jedinstvena poruka da prijava nije uspela, bez otkrivanja da li nalog postoji. Uloga koja ne odgovara aplikaciji ne dobija pristup. Kod prekida veze moguć je ponovni pokušaj; za neprijavljenu ili isteklu sesiju traži se nova prijava.

## Funkcionalnost: F02 - Odjavljivanje

**Podaci:** Korisnik ili administrator bira odjavljivanje. Sistem koristi tekuću sesiju i nalog.

**Opis:** Osoba potvrđuje da želi da se odjavi. Sistem završava sesiju i uklanja mogućnost pristupa prethodno dostupnim ličnim i zaštićenim podacima bez ponovne prijave.

**Uspeh:** Za sledeći zaštićeni pristup potrebna je prijava. Rezervacije i aktivna iznajmljivanja ostaju sačuvani; odjavljivanje ne zaustavlja vreme korišćenja niti obračun.

**Greške:** Ako je sesija već istekla, osoba se smatra odjavljenom. Ako zajednička evidencija nije dostupna, lokalni pristup se ipak zatvara, uz obaveštenje da udaljena potvrda završetka sesije nije proverena. Ne vraća se pristup prethodnim podacima.

## Funkcionalnost: F03 - Pregled i izmena ličnih podataka

**Podaci:** Obe uloge unose ime, prezime, kontakt telefon i email adresu. Sistem koristi identitet prijavljenog naloga i postojeće podatke; korisničko ime i uloga služe samo za uvid.

**Opis:** Osoba pregleda sopstveni profil, menja željene lične podatke i potvrđuje čuvanje. Sistem proverava obavezne vrednosti i format telefona i email adrese prema P12.

**Uspeh:** Sve ispravne promene čuvaju se zajedno, potvrđuju i dostupne su pri narednom pristupu istom nalogu. Korisničko ime i uloga ostaju nepromenjeni.

**Greške:** Za prazno polje ili neispravan format sistem označava problematičan podatak i traži ispravku; ne čuva delimičnu izmenu. Pokušaj promene tuđeg profila ili uloge se odbija. Pri grešci čuvanja prikazuje se da podaci nisu promenjeni i omogućava ponovni pokušaj.

## Funkcionalnost: F04 - Promena lozinke

**Podaci:** Unos obe uloge: postojeća lozinka, nova lozinka i ponovljena nova lozinka. Sistem koristi prijavljeni nalog i pravila P12.

**Opis:** Osoba unosi tri vrednosti i potvrđuje promenu. Sistem proverava postojeću lozinku, minimalnu dužinu nove, razliku u odnosu na postojeću i podudaranje dva nova unosa.

**Uspeh:** Nova lozinka se trajno čuva u nečitljivom obliku, stara prestaje da važi i osoba dobija potvrdu. Za naredno prijavljivanje koristi novu lozinku.

**Greške:** Prazan unos, pogrešna postojeća lozinka, prekratka ili ista nova lozinka i nepodudarni unosi dovode do poruke o uzroku i ponovnog unosa. Ako čuvanje ne uspe, stara lozinka ostaje važeća. Sistem nikada ne ispisuje lozinke u poruci o grešci.

## Funkcionalnost: F05 - Pregled kataloga opreme

**Podaci:** Korisnik ne mora da unosi podatke; bira opremu. Sistem koristi jedinstvenu oznaku, naziv, fotografiju i administrativni status svakog primerka.

**Opis:** Korisnik traži pregled kataloga i pregleda stavke predstavljene fotografijom i nazivom. Za svaku stavku dostupna je informacija da li je ispravna, u održavanju ili privremeno isključena; dostupnost konkretnog termina proverava se kroz F06-F07.

**Uspeh:** Sistem vraća katalog i omogućava izbor stavke radi detalja. Nedostupna oprema ostaje prepoznatljiva, ali se ne može rezervisati. Prazan katalog je dozvoljeno stanje uz objašnjenje da oprema još nije uneta.

**Greške:** Ako podaci ne mogu da se učitaju, sistem prijavljuje grešku i nudi ponovni pokušaj. Ako pojedina fotografija ne može da se pročita, navodi da fotografija nije dostupna; naziv i ostali podaci ostaju upotrebljivi.

## Funkcionalnost: F06 - Detalji opreme i kalendar dostupnosti

**Podaci:** Korisnik bira primerak i željeni period kalendara. Sistem koristi naziv, fotografiju, tip, opis, cenu po satu u RSD, status, važeće rezervacije i aktivno korišćenje.

**Opis:** Korisnik pregleda detalje izabrane opreme i slobodne i zauzete termine. Sistem razlikuje rezervisani period, aktivno korišćenje i nedostupnost zbog statusa. Kod kašnjenja navodi da sledeće preuzimanje čeka vraćanje prethodnog korisnika.

**Uspeh:** Korisnik dobija osnovu za izbor termina, uz važeću satnicu i informaciju o mogućnosti rezervisanja. Tuđi zauzeti termini prikazuju se bez identiteta korisnika. Slobodan termin iz pregleda postaje rezervisan tek nakon nove provere i potvrde u F07.

**Greške:** Ako primerak nije pronađen ili podaci nisu dostupni, sistem objašnjava uzrok i omogućava povratak na katalog ili ponovni pokušaj. Zastareli podaci ne predstavljaju potvrdu dostupnosti.

## Funkcionalnost: F07 - Rezervisanje i pregled sopstvenih rezervacija

**Podaci:** Korisnik bira opremu, datum i vreme početka i završetka. Sistem koristi nalog, trenutnu satnicu, status, zajedničko vreme, postojeće rezervacije i aktivna iznajmljivanja; čuva oznaku rezervacije, termin, satnicu i stanje.

**Opis:** Korisnik potvrđuje izabrani termin i navedenu satnicu. Sistem proverava P3, status i preklapanje sa rezervacijama i aktivnom zauzetošću, uključujući period od stvarnog ranog preuzimanja do planiranog završetka. Provera i zauzimanje termina izvršavaju se zajedno. Korisnik može naknadno pregledati svoje rezervacije sa terminom, sačuvanom satnicom i stanjem, uključujući razlog otkazivanja ili nemogućnosti preuzimanja.

**Uspeh:** Jedna potvrđena rezervacija povezana je sa korisnikom i primerkom, a kalendari obe aplikacije odražavaju zauzetost. Nepreuzete, istekle i zbog nedostupnosti otkazane rezervacije obrađuju se po P6-P8 i ostaju u evidenciji bez obračuna.

**Greške:** Nedostajući datum, početak u prošlosti, završetak koji nije posle početka, preklapanje, promena statusa ili aktivno kašnjenje sprečavaju rezervaciju. Ako se satnica promenila tokom izbora, korisnik mora da potvrdi novu pre čuvanja. Sistem objašnjava razlog i omogućava izbor drugog termina ili opreme; ponovljena potvrda istog zahteva ne stvara duplikat.

## Funkcionalnost: F08 - Potvrđivanje preuzimanja opreme

**Podaci:** Korisnik bira svoju rezervaciju i potvrđuje fizičko preuzimanje. Sistem koristi rezervisani termin, satnicu, status, druge rezervacije, aktivna iznajmljivanja i trenutak potvrde.

**Opis:** Nakon što preuzme opremu, korisnik pokreće potvrdu. Sistem u trenutku upisa ponovo proverava sve uslove iz P5, uključujući dozvoljeni vremenski interval i slobodan dodatni period pri ranijem preuzimanju.

**Uspeh:** Sistem beleži stvarni početak, povezuje jedno aktivno iznajmljivanje sa rezervacijom i njenom satnicom i označava rezervaciju kao preuzetu. Pokreće praćenje trajanja i cene i formira obaveštenje F12.

**Greške:** Preuranjen zahtev, istekla ili otkazana rezervacija, tuđa rezervacija, neispravna oprema, prethodno nevraćen primerak ili sukob sa drugim terminom odbijaju se uz razlog. Ako je preuzimanje već sačuvano, prikazuje se postojeće aktivno iznajmljivanje bez promene početka. Neuspešan upis ne pokreće obračun.

## Funkcionalnost: F09 - Praćenje aktivnog iznajmljivanja i cene

**Podaci:** Korisnik bira svoje aktivno iznajmljivanje. Sistem koristi primerak, stvarni početak, planirani završetak, sačuvanu satnicu i zajedničko trenutno vreme.

**Opis:** Korisnik pregleda početak korišćenja, proteklo trajanje i ukupni tekući iznos u RSD. Dok je pregled aktivan i podaci dostupni, trajanje i cena osvežavaju se svake sekunde po P4. Pri ponovnom pristupu računaju se iz sačuvanog početka, nezavisno od zatvaranja aplikacije.

**Uspeh:** Korisnik u svakom trenutku može da proveri obračun. Po isteku rezervisanog termina aktivno korišćenje dobija oznaku kašnjenja, a cena nastavlja da raste po istoj satnici. Iznos je tekući do potvrđenog vraćanja.

**Greške:** Ako nema aktivnog iznajmljivanja, sistem to navodi bez izmišljene cene. Ako su podaci nedostupni, poslednji potvrđeni obračun označava se vremenom poslednjeg ažuriranja i ne predstavlja se kao aktuelan. Već završeno iznajmljivanje upućuje se na konačan zapis.

## Funkcionalnost: F10 - Vraćanje, fotografisanje i konačan obračun

**Podaci:** Korisnik bira svoje aktivno iznajmljivanje, snima najmanje jednu fotografiju opreme i potvrđuje vraćanje. Sistem koristi stvarni početak, sačuvanu satnicu i vreme uspešnog završnog upisa; čuva fotografije, završetak, trajanje i konačan iznos.

**Opis:** Korisnik pri fizičkom vraćanju fotografiše opremu i može ponoviti neodgovarajući snimak pre potvrde. Sistem proverava da fotografije postoje i mogu da se pročitaju i sačuvaju. Vraćanje je dozvoljeno i kada je primerak u međuvremenu poslat na održavanje ili isključen.

**Uspeh:** Fotografije i završen zapis čuvaju se zajedno prema P10; cena se određuje prema P4. Aktivno korišćenje prestaje, oslobađa se preostali termin, a administrativni status se ne menja. Konačan zapis ulazi u istoriju i nastaje obaveštenje o završetku.

**Greške:** Bez fotografije, uz odbijenu dozvolu kamere, nečitljiv snimak ili neuspešno čuvanje završetak se ne potvrđuje. Sistem objašnjava da je iznajmljivanje i dalje aktivno i da obračun traje, pa omogućava ponovno fotografisanje ili čuvanje. Pri izgubljenom odgovoru prvo proverava prethodni ishod; već završen zapis vraća bez promene vremena ili ponovnog obračuna.

## Funkcionalnost: F11 - Istorija sopstvenih iznajmljivanja

**Podaci:** Korisnik bira pregled istorije i pojedinačno iznajmljivanje. Sistem koristi samo njegove završene zapise: opremu, datum, stvarni početak i završetak, trajanje, sačuvanu satnicu, ukupnu cenu i fotografije vraćanja.

**Opis:** Korisnik pregleda završena iznajmljivanja i bira zapis radi detalja. U istoriju ulazi samo stvarno započeto i završeno korišćenje; nepreuzete i otkazane rezervacije dostupne su odvojeno kroz F07.

**Uspeh:** Prikazani su datum korišćenja, stvarno trajanje i konačna cena svakog iznajmljivanja. Ako korišćenje prelazi ponoć, dostupni su oba datuma i oba vremena. Detalji sadrže satnicu i sopstvene fotografije vraćanja. Naknadna promena cenovnika ne menja istoriju.

**Greške:** Prazna istorija navodi da još nema završenih iznajmljivanja. Neuspešno učitavanje ili nedostupna fotografija označavaju se kao greška, uz ponovni pokušaj. Tuđi zapis nije dostupan ni pozivanjem njegove oznake.

## Funkcionalnost: F12 - Obaveštenja o početku i završetku

**Podaci:** Korisnik traži pregled svojih obaveštenja. Sistem koristi potvrđeni događaj, vrstu događaja, opremu, oznaku iznajmljivanja i vreme; za završetak koristi i konačan iznos.

**Opis:** Sistem posle uspešnog F08 ili F10 čuva obaveštenje namenjeno vlasniku iznajmljivanja. Korisnik ga dobija unutar mobilne aplikacije i može da ga pregleda i nakon ponovnog pokretanja aplikacije.

**Uspeh:** Obaveštenje o početku potvrđuje opremu i stvarni početak. Obaveštenje o završetku potvrđuje završetak i konačan iznos. Svaki uspešan događaj ima jedno obaveštenje; neuspešna akcija ne dobija potvrdu uspeha.

**Greške:** Ako veza prekine pre preuzimanja obaveštenja, sačuvano obaveštenje učitava se pri sledećem uspešnom pristupu. Ponovno učitavanje ga ne duplira. Ako obaveštenja ne mogu da se pročitaju, prikazuje se razlog i mogućnost ponovnog pokušaja, bez menjanja stanja iznajmljivanja.

## Funkcionalnost: F13 - Prijavljivanje problema sa opremom

**Podaci:** Korisnik bira opremu, unosi kratak opis i dodaje najmanje jednu fotografiju. Može da izabere i povezano sopstveno iznajmljivanje. Sistem koristi identitet korisnika, primerak i vreme; čuva prijavu sa stanjem „nova”.

**Opis:** Korisnik može prijaviti nepravilnost pre, tokom ili nakon korišćenja: bira opremu, opisuje problem i snima fotografiju ili dodaje postojeću prema P9-P10. Potvrdom šalje prijavu na uvid administratoru. Fotografija problema čuva se uz prijavu; ne zamenjuje obaveznu fotografiju vraćanja.

**Uspeh:** Prijava i fotografije trajno su sačuvane i dostupne administratoru. Korisnik dobija potvrdu sa oznakom prijave. Oprema ne menja status automatski, a aktivno iznajmljivanje se ne završava podnošenjem prijave.

**Greške:** Prazan ili predug opis, nedostajuća ili nečitljiva fotografija i pokušaj povezivanja tuđeg iznajmljivanja sprečavaju podnošenje. Pri grešci čuvanja nema potvrde da je problem prijavljen; korisnik može da popravi unos i pokuša ponovo. Ponovljen isti zahtev ne pravi novu prijavu.

## Funkcionalnost: F14 - Dodavanje opreme

**Podaci:** Administrator unosi jedinstvenu oznaku primerka, naziv, tip, opis, satnicu u RSD, fotografiju i početni administrativni status.

**Opis:** Administrator priprema podatke o jednom fizičkom predmetu i potvrđuje dodavanje. Sistem proverava sva obavezna polja, jedinstvenost oznake, pozitivan iznos sa najviše dve decimale, ispravnost fotografije i dozvoljenu vrednost statusa.

**Uspeh:** Novi primerak se trajno čuva i dostupan je u pregledu opreme. Ako je status „ispravna”, nema početnih rezervacija i može da se rezerviše; ostali statusi zabranjuju rezervaciju i preuzimanje.

**Greške:** Duplirana oznaka, nepotpuni podaci, nevažeća satnica ili nečitljiva fotografija odbijaju se uz precizno objašnjenje. Neuspešno čuvanje ne ostavlja delimičan primerak u katalogu. Administrator može da ispravi podatke i ponovi zahtev.

## Funkcionalnost: F15 - Izmena podataka o opremi

**Podaci:** Administrator bira postojeći primerak i menja naziv, tip, opis, fotografiju ili satnicu. Sistem koristi oznaku primerka i trenutno sačuvanu verziju podataka.

**Opis:** Administrator pregleda podatke, unosi izmene i potvrđuje čuvanje. Važe iste provere kao pri dodavanju. Jedinstvena oznaka se ne menja, da bi postojeće rezervacije i istorija ostale povezane sa istim predmetom. Status se menja kroz F16.

**Uspeh:** Izmenjeni podaci dostupni su u obe aplikacije. Nova satnica važi za buduće rezervacije; već rezervisana, aktivna i završena iznajmljivanja zadržavaju svoju sačuvanu satnicu. Zamena kataloške fotografije ne menja fotografije vraćanja ni problema.

**Greške:** Neispravna vrednost ili neuspešno čuvanje ostavljaju ranije podatke važećim. Ako je drugi administrator u međuvremenu promenio isti zapis, sistem traži ponovno učitavanje i potvrdu izmena umesto tihog prepisivanja.

## Funkcionalnost: F16 - Promena statusa opreme

**Podaci:** Administrator bira primerak, novi status i unosi razlog promene. Sistem koristi sadašnji status, aktivna iznajmljivanja i potvrđene nepreuzete rezervacije.

**Opis:** Administrator bira „ispravna”, „u održavanju” ili „privremeno isključena”. Pre potvrde dobija informaciju o aktivnom korišćenju i svim rezervacijama koje će biti otkazane. Potvrdom prihvata posledice definisane u P8.

**Uspeh:** Status, razlog, vreme i identitet administratora čuvaju se zajedno sa potrebnim promenama stanja rezervacija. Održavanje i isključivanje blokiraju nova rezervisanja i preuzimanja. Vraćanje aktivne opreme ostaje dozvoljeno. Ponovno proglašenje ispravnom dopušta nove rezervacije bez obnove ranije otkazanih.

**Greške:** Prazan razlog, nedozvoljen status ili neuspešan upis sprečavaju promenu. Ako se skup pogođenih rezervacija promenio od pregleda, administrator dobija osvežene posledice i ponovo ih potvrđuje. Nije dozvoljena delimična promena statusa bez obrade pogođenih rezervacija.

## Funkcionalnost: F17 - Pregled svih iznajmljivanja

**Podaci:** Administrator bira pregled i konkretno iznajmljivanje. Sistem koristi sve aktivne i završene zapise, ime i prezime korisnika, korisničko ime, telefon, email, opremu, rezervisani termin, stvarna vremena, satnicu, trajanje, iznose i fotografije vraćanja.

**Opis:** Administrator pregleda iznajmljivanja i otvara detalje željenog zapisa. Za aktivno korišćenje vidi stvarni početak, planirani završetak, trajanje, tekući iznos i eventualno kašnjenje. Za završeno vidi stvarni završetak, konačnu cenu i sve sačuvane fotografije vraćanja.

**Uspeh:** Administrator ima podatke za proveru zaduženja, kontaktiranje korisnika van sistema i procenu stanja vraćene opreme. Stvarni završetak i konačan obračun kod aktivnog zapisa označeni su kao još neutvrđeni. Podaci su u skladu sa korisničkim pregledima F09-F11.

**Greške:** Prazna evidencija se objašnjava. Nedostupan zapis ili fotografija prijavljuju se uz ponovni pokušaj; ne prikazuje se proizvoljan završetak ili cena. Ovaj pregled ne omogućava prepravljanje istorijskih vremena, iznosa i fotografija.

## Funkcionalnost: F18 - Kalendar svih rezervacija

**Podaci:** Administrator bira period pregleda i po potrebi primerak opreme. Sistem koristi sve rezervacije, njihova stanja, korisnike, termine, aktivno korišćenje i administrativne statuse opreme.

**Opis:** Administrator pregleda rezervacije za izabrani period i može da otvori podatke o opremi, korisniku, početku, završetku i stanju rezervacije. Sistem razlikuje važeću zauzetost od otkazanih, nepreuzetih i neostvarenih rezervacija, koje zadržava kao evidenciju.

**Uspeh:** Kalendar omogućava pregled celokupne zauzetosti, uz oznake kašnjenja, održavanja i privremenog isključivanja. Promene kroz F07, F08, F10 i F16 vidljive su nakon osvežavanja zajedničkih podataka. Otkazana i istekla rezervacija više ne zauzima termin.

**Greške:** Neispravan period zahteva ispravku. Ako nema rezervacija, sistem to navodi. Ako zajednički podaci nisu dostupni, pregled se označava kao neažuran i nudi se ponovni pokušaj; prazni podaci zbog greške ne predstavljaju dokaz slobodne opreme.

## Funkcionalnost: F19 - Pregled problema i evidentiranje odluke

**Podaci:** Administrator bira prijavu. Sistem koristi opis, fotografije, podnosioca, vreme, primerak, stanje prijave i povezano iznajmljivanje ako postoji. Administrator unosi odluku i obrazloženje; po potrebi bira novi status opreme.

**Opis:** Administrator pregleda nove i obrađene prijave, otvara fotografije i proverava povezano iznajmljivanje, ako postoji, i rezervacije kroz F17-F18. Beleži da oprema ostaje ispravna, da ide na održavanje ili da se privremeno isključuje. Ako menja status, potvrđuje i posledice za rezervacije kroz F16.

**Uspeh:** Odluka, obrazloženje, administrator i vreme trajno se vezuju za prijavu, koja dobija stanje „obrađena”. Ako je potrebna promena statusa, odluka, status i posledice po rezervacije čuvaju se zajedno. Fotografije i prvobitni opis ostaju sačuvani. Odluka da oprema ostane ispravna sama po sebi ne završava aktivno iznajmljivanje.

**Greške:** Bez odluke i obrazloženja nema potvrde. Ako fotografija ne može da se učita, administrator dobija mogućnost ponovnog učitavanja; ako nedostaje potreban dokaz, prijava ostaje nova do odluke. Pri istovremenoj izmeni prijave ili opreme zahtev se ponovo proverava. Neuspešno čuvanje ne sme označiti problem obrađenim niti delimično primeniti odluku.
