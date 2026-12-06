# Zadatak 3 | Dogovor o implementaciji

## Arhitektura

SwiftUI i URLSession na iOS-u, administratorska HTML aplikacija sa ES modulom u istom poreklu kao servis, jedan Node.js 24 HTTP proces i ugrađeni SQLite. SQLite daje jedinstvenu transakciju za termin, obračun, dokaze i obaveštenja, uz jednu lokalnu datoteku za prenos. Odabrani jednostavni profil za servis je macOS sa Command Line Tools. ImageIO pomoćni program dekodira slike. Korisnikova sesija ide u Keychain. Server meri vreme i proverava vlasništvo i ulogu pri svakom zahtevu. Statički administratorski klijent je u admin/, servis u servis/, fotografije za inicijalni inventar u resursi/. Lokalne demo naloge kreirati samo u novoj evidenciji (ana i marko / Demo1234!, admin / Admin1234!).

Svaki fizički primerak ima jedinstven code i version. Baza povezuje korisnika, sesiju, primerak, rezervaciju sa snimkom satnice, iznajmljivanje (najviše jedno po rezervaciji i najviše jedno aktivno po primerku), fotografije, obaveštenja (jedno po događaju), prijave, odluke, promene statusa i rezultate zahteva. Slike se čuvaju u SQLite BLOB poljima. Za provere sa promenom stanja server koristi jednu transakciju sa zaključavanjem pisanja. Obrada isteka prethodi odluci; sačuvati i kada se naknadna tražena akcija odbije. Nov primerak i izmenjena cena odmah su vidljivi drugim klijentima.

## HTTP ugovor v1

Sve rute osim javnog administratorskog HTML/CSS/JS i prijave traže Authorization: Bearer token. Prefiks ruta je /api. Vremena su celobrojne Unix sekunde (UTC); obe aplikacije prikazuju Europe/Belgrade. Iznosi su celobrojne pare. Svi identifikatori su JSON stringovi. Svaki JSON uspeh je {now, data}; data je sam objekat, niz ili {}. Greška je {now,error:{code,message}} sa porukom na srpskom i odgovarajućim HTTP statusom. Login ili istek sesije 401, nedozvoljena uloga 403, nedostupan zapis 404, sukob 409, neispravan zahtev 400/422. Fotografija je binarni odgovor, zahtev u JSON-u je {mime,base64}. Ograničenje je 1 do 3 slike po događaju, do 2 MiB po slici. Za sve poslovne POST/PATCH osim login/logout/password i pregleda posledica klijent šalje Idempotency-Key (UUID). Server čuva rezultat po korisniku i ključu sa potpisom metode, putanje i sadržaja. Isti ponovljeni zahtev vraća sačuvani rezultat; promenjen sadržaj uz isti ključ je sukob. GET /operations/:key vraća sačuvani data originalnog odgovora, 404 ako upisa nema. U slučaju neizvesnog ishoda klijent proverava ključ; nakon 404 može ponoviti originalni zahtev sa istim ključem.

| Tip | Polja |
| --- | --- |
| User | id, username, role (user/admin), firstName, lastName, phone, email |
| Equipment | id, code, name, type, description, rate (pare/h), status (ready/maintenance/disabled), photoId, version (ceo broj) |
| Reservation | id, equipmentId, equipmentName, start, end, rate, state (confirmed/picked/completed/missed/unavailable/cancelled), reason (tekst ili null), overdueBlocked (bool); administratorski zapis dodatno user:User |
| Rental | id, reservationId, equipmentId, equipmentName, start, end (planirani termin), startedAt, endedAt (ili null), rate, seconds, amount (tekući ili konačan), overdue (bool), photoIds:[id]; za administratora dodatno user:User |
| Notice | id, rentalId, equipmentName, kind (start/end), time, amount (null za početak) |
| Issue | id, equipmentId, equipmentName, rentalId (ili null), description, photoIds, time, state (new/resolved), user:User, decision (null ili {status,reason,time,admin:User}) |
| Impact | version, status (predloženi), affected:[Reservation sa user], active:[Rental sa user], token (vezan za verziju, novi status, skupove posledica) |

| Metod i putanja posle /api | Telo, očekivani data i pristup |
| --- | --- |
| POST /login | {username,password,role}, data {token,user}, uloga mora odgovarati aplikaciji |
| POST /logout | {}, zatvara sesiju, {} |
| GET /me, PATCH /me | User; izmena tačno {firstName,lastName,phone,email} |
| POST /password | {oldPassword,newPassword,confirmation}, {} |
| GET /equipment, GET /equipment/:id | [Equipment] odnosno Equipment za obe uloge |
| GET /equipment/:id/calendar?from=SEC&to=SEC | {status,overdue,slots:[{start,end,kind}]} uloge; kind reserved/active; bez identiteta; klijent popunjava slobodne intervale |
| POST /reservations | korisnik {equipmentId,start,end,rate}; Reservation; proveriti potvrđenu satnicu |
| GET /reservations | korisnik [Reservation] samo svoje, sva stanja |
| POST /reservations/:id/pickup | korisnik {}, Rental |
| GET /rentals | [Rental], korisnik samo svoja, administrator sva |
| POST /rentals/:id/return | korisnik {photos:[slika]}, završeni Rental |
| GET /notifications | korisnik [Notice] |
| POST /issues | korisnik {equipmentId,rentalId:null ili id,description,photos:[slika]}; Issue |
| GET /photos/:id | binarni JPEG/PNG; prema ulozi i vlasništvu, kataloške obe uloge |
| POST /equipment | admin {code,name,type,description,rate,status,photo:slika}; Equipment |
| PATCH /equipment/:id | admin {name,type,description,rate,version,photo?:slika}; Equipment |
| POST /equipment/:id/impact | admin {status}; Impact, bez promene |
| POST /equipment/:id/status | admin {status,reason,token}; Equipment, nove posledice zahtevaju novi pregled |
| GET /admin/calendar?from=SEC&to=SEC&equipmentId=... | admin [Reservation sa user], equipmentId opcion; period obuhvata rezervaciju ili aktivnu zauzetost, uključujući kašnjenje |
| GET /admin/issues | admin [Issue] |
| POST /admin/issues/:id/decision | admin {status,reason,token}; obrađeni Issue, ista provera posledica kao za status |

## Kriterijumi za prihvatanje

Izvorni zadatak str. 2, 3 i 5 i usvojene F01-F19/Z1-Z5/P1-P12 određuju obim. F01–F04 zahtevaju proveru uloge, zatvaranje lokalne sesije i pri prekidu, nepromenljiv identitet, validaciju kontakta i stare i dve nove lozinke. F05–F07 zahtevaju fotografiju, status, privatne zauzete intervale i atomsko [S,E) rezervisanje sa potvrđenom satnicom. F08–F12 zahtevaju stvaran početak u dozvoljenom prozoru sa proverom ranog intervala, prikaz po sekundama, fizičku kameru, pripadajuće dokaze i tačno dva događaja za završeno korišćenje. F13 zahteva dokaz i opis pre, tokom ili nakon korišćenja. F14–F16 zahtevaju jedinstven primerak, verziju i ponovnu potvrdu pri promeni posledica. F17–F19 zahtevaju korisnikov kontakt, sve statuse i fotografije, period i filter opreme, odluku i razlog sa identitetom i vremenom.

Proveriti početak u budućnosti, minutne granice, dodirivanje intervala, konkurentne upise, S−3600 i E, istek posle restarta, kašnjenje prethodnog korisnika, rani povratak i vraćanje tokom održavanja. Proveriti iznos na 0/1/3599/3600/3601 s pri 120 RSD/h i polovinu pare pri 18 RSD/h. Proveriti odvajanje naloga, oštećenu sliku, izostanak delimičnih upisa, ponovno slanje i ponovni pristup sačuvanim podacima. Za iOS razlikovati provere jezgra, kompajliranje za iOS SDK i fizičko snimanje. Za veb izvršiti tok u pregledaču i za obe uloge porediti iste API zapise.
