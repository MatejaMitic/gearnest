"""python3 tehnicki_pregled.py izlaz.pdf  (ReportLab)"""
import sys
from pathlib import Path
from xml.sax.saxutils import escape
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / 'admin/assets/fonts'
for family, file in [('Body', 'Barlow-Regular'), ('Title', 'BarlowCondensed-Bold'), ('Mono', 'IBMPlexMono-Regular')]:
    pdfmetrics.registerFont(TTFont(family, str(FONTS / (file + '.ttf'))))

w, h = A4
p = canvas.Canvas(sys.argv[1], pagesize=A4)
p.setTitle('Fakultetski inventar | Tehnički pregled')
p.setAuthor('PKI · Zadatak 3')
ink, muted, rule, lime, paper, white = map(HexColor, ['#18201F', '#43524F', '#CCD2C9', '#D6EC45', '#F6F7F2', '#FFFFFF'])
left, right = 46, w - 46
width = right - left

def txt(x, y, value, font='Body', size=12, color=ink):
    p.setFont(font, size); p.setFillColor(color); p.drawString(x, h-y, value)

def line(y, x1=left, x2=right):
    p.setStrokeColor(rule); p.setLineWidth(.65); p.line(x1, h-y, x2, h-y)

def box(x, y, ww, hh, color):
    p.setFillColor(color); p.rect(x, h-y-hh, ww, hh, stroke=0, fill=1)

def para(x, top, ww, value, size=12, leading=16, color=ink):
    style = ParagraphStyle('body', fontName='Body', fontSize=size, leading=leading, textColor=color)
    obj = Paragraph(escape(value), style)
    _, height = obj.wrap(ww, h)
    obj.drawOn(p, x, h-top-height)
    return top + height

def header(tag, n):
    box(0,0,w,h,white)
    txt(left,39,'PROGRAMIRANJE KORISNIČKIH INTERFEJSA','Mono',9,muted)
    p.setFont('Mono',9); p.drawRightString(right,h-39,tag)
    line(50); line(795)
    txt(left,813,'ETF BEOGRAD  /  PKI 2026/27', 'Mono',8.5,muted)
    p.drawRightString(right,h-813,f'ZADATAK 3   /   {n} OD 3')

def head(top, value):
    txt(left,top,value,'Title',23)

def item(top, title, value):
    txt(left,top,title,'Title',16)
    return para(left,top+7,width,value,11.5,15)

header('UPOTREBA', 1)
txt(left,104,'Fakultetski inventar','Title',49)
para(left,119,width,'Iznajmljivanje tehničke opreme fakulteta kroz nativnu aplikaciju za iPhone i veb aplikaciju za administratora.',16,20)
line(180)
titles = [('iPhone', 'Korisnik bira slobodan termin, potvrđuje fizičko preuzimanje i prati cenu. Pri vraćanju fotografiše opremu. Istorija i obaveštenja ostaju u aplikaciji.'),
          ('Veb', 'Administrator uređuje inventar, prati sva korišćenja i rezervacije, pregleda fotografije i beleži odluku o prijavljenom problemu.')]
for i, (title, body) in enumerate(titles):
    x=left+i*(width/2+10)
    txt(x,215,title,'Title',23)
    para(x,225,width/2-16,body)
head(365,'Pokretanje na Mac-u')
para(left,380,width,'Potreban je Node.js 24 i Apple Command Line Tools. Iz korena raspakovanog paketa pokrenite servis. Pri prvom pokretanju nastaju SQLite baza i četiri primerka opreme.')
box(left,440,width,62,ink)
txt(left+16,464,'cd implementacija-ios','Mono',12,white)
txt(left+16,486,'node servis/server.mjs','Mono',12,white)
txt(left,532,'Administrator', 'Title',17)
txt(left+122,532,'http://127.0.0.1:8766/', 'Mono',11)
txt(left,560,'Korisnik', 'Title',17)
txt(left+122,560,'ios/RentalApp.xcodeproj', 'Mono',11)
para(left,583,width,'U Xcode-u izaberite šemu RentalApp i uređaj. Simulator koristi adresu servisa na Mac-u. Za kameru na iPhone-u pokrenite servis sa HOST=0.0.0.0 i na ekranu prijave unesite LAN adresu Mac-a i port 8766.')
box(left,664,width,82,paper)
txt(left+13,687,'Početni nalozi', 'Title',17)
txt(left+13,711,'iOS     ana ili marko  /  Demo1234!', 'Mono',10)
txt(left+13,730,'Veb     admin          /  Admin1234!', 'Mono',10)
p.showPage()

header('ARHITEKTURA', 2)
txt(left,103,'Jedna evidencija za oba klijenta','Title',36)
para(left,120,width,'SwiftUI i URLSession na telefonu, HTML, CSS i JavaScript u pregledaču. Oba klijenta čitaju i menjaju podatke kroz HTTP/JSON servis u Node.js-u.')
x=[left,left+180,left+359]
for i, (title, sub) in enumerate([('Klijenti','iOS i veb'),('Servis','pravila i sat'),('SQLite','podaci i slike')]):
    box(x[i],182,143,57, lime if i==1 else paper)
    txt(x[i]+12,206,title,'Title',18)
    txt(x[i]+12,225,sub,'Mono',9,muted)
    if i<2:
        p.setLineWidth(1);p.setStrokeColor(muted)
        p.line(x[i]+148,h-211,x[i]+174,h-211)
        p.line(x[i]+168,h-207,x[i]+174,h-211);p.line(x[i]+168,h-215,x[i]+174,h-211)
item(282,'Rezervacija čuva dogovorenu satnicu','Interval je zatvoren na početku i otvoren na kraju. Dva susedna termina mogu pripadati različitim korisnicima. SQLite transakcija za isti primerak ponovo proverava raspoloživost i satnicu pri potvrdi.')
item(369,'Preuzimanje pokreće obračun','Preuzimanje je moguće najranije sat pre početka i pre planiranog završetka. Dodatni rani interval mora biti slobodan. Kašnjenje prethodnog korisnika zadržava opremu i obračun dok je ne vrati.')
item(457,'Fotografija i završetak imaju isti ishod','Aplikacija otvara kameru za povratak. Servis dekodira JPEG ili PNG. Jedna transakcija čuva fotografije, vreme povratka, konačnu cenu i obaveštenje. Raniji povratak oslobađa ostatak termina.')
box(left,534,width,69,paper)
txt(left+13,556,'Primer obračuna','Title',16)
txt(left+13,580,'120,00 RSD/h × 4.500 s / 3.600 = 150,00 RSD','Mono',11)
item(641,'Odluka administratora ima pregled posledica','Održavanje ili isključenje otkazuje nepreuzete termine. Administrator vidi konkretne zapise i aktivna zaduženja pre potvrde. Nova rezervacija između pregleda i potvrde zahteva novi pregled.')
para(left,720,width,'SQLite čuva zapise i fotografije u jednoj datoteci, bez zasebnog procesa baze. Servis proverava ulogu i vlasništvo. Lozinke se štite funkcijom scrypt uz pojedinačnu so. iOS čuva token sesije u Keychain-u.',11,15,muted)
p.showPage()

header('PROVERE', 3)
txt(left,105,'Šta je provereno','Title',40)
para(left,120,width,'Izvršive provere pokrivaju stvarne upise u privremenu bazu i čitanje rezultata iz druge sesije. Svaki nezavisni validator ima zaseban izveštaj sa komandama, nalazima i ponovljenim proverama.')
item(209,'Servis i SQLite','HTTP scenariji spajaju rezervaciju, preuzimanje, prijavu, odluku o održavanju i vraćanje. Provere obuhvataju konkurentne zahteve, istek, kašnjenje, tačan obračun, ponovljene potvrde i čitanje istih fotografija posle restarta.')
item(308,'Klijenti i fotografije','Chrome i Swift URLSession koristili su stvarni servis. Pet Swift testova proverilo je jezgro. SwiftUI prikazi prošli su proveru tipova za Mac Catalyst, a kalendar je i iscrtan. ImageIO testovi proverili su ispravne i oštećene slike.')
box(left,397,width,105,paper)
txt(left+14,422,'Granica provere na iPhone-u','Title',19)
para(left+14,435,width-28,'Na računaru su dostupni Swift i Command Line Tools. Za iOS build, XCTest nad aplikacijom i pokretanje simulatora potreban je pun Xcode sa iOS SDK-om. Fizičko snimanje, dozvola kamere i vraćanje na uređaju ostaju za proveru na iPhone-u.',12,16)
head(549,'Kratak scenario za odbranu')
for i,(label,body) in enumerate([
    ('Ana','Rezerviše slobodnu kameru i potvrđuje preuzimanje.'),
    ('Administrator','U kalendaru vidi isti termin, a u iznajmljivanjima aktivni zapis.'),
    ('Ana','Fotografiše kameru pri vraćanju. U istoriji otvara konačan iznos.'),
    ('Administrator','Proverava povratnu fotografiju i odlučuje o zasebnoj prijavi problema.')]):
    yy=578+i*35
    txt(left,yy,label,'Title',14)
    para(left+103,yy-11,width-103,body,11.5,14)
    line(yy+13)
txt(left,749,'README.md  ·  dokumentacija/ios-sqlite/', 'Mono',9,muted)
p.showPage(); p.save()
