// Nezavisne provere javnog administratorskog interfejsa. Svi podaci su privremeni.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../servis/server.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
let browser;
before(async () => { browser = await chromium.launch({channel:'chrome', ...(process.env.CHROME_BIN && {executablePath:process.env.CHROME_BIN})}); });
after(async () => { await browser?.close(); });

async function setup(t) {
  const folder = await mkdtemp(join(tmpdir(), 'pki-validator-ui-'));
  let now = Math.floor(Date.now() / 1000);
  const app = createApp({dbPath:join(folder, 'test.sqlite'), now:() => now});
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const context = await browser.newContext({viewport:{width:1280,height:800}, timezoneId:'America/Los_Angeles'});
  const page = await context.newPage();
  page.on('pageerror', error => t.diagnostic('Greška u pregledaču: ' + error.message));
  page.setDefaultTimeout(4500);
  t.after(async () => { await context.close(); await app.close(); await rm(folder, {recursive:true, force:true}); });
  async function api(path, token, method='GET', body) {
    const headers = {'Content-Type':'application/json', 'Idempotency-Key':crypto.randomUUID()};
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + '/api' + path, {method, headers, body:JSON.stringify(body)});
    const json = await response.json();
    assert.ok(response.ok, path + ' ' + JSON.stringify(json.error));
    return json.data;
  }
  async function login(username='admin', password='Admin1234!') {
    await page.locator('#login-form [name=username]').fill(username);
    await page.locator('#login-form [name=password]').fill(password);
    await page.locator('#login-form [type=submit]').click();
  }
  async function open() {
    await page.goto(base);
    await login();
    await page.locator('#content .stat-card').first().waitFor();
  }
  return {api, base, page, login, open, now, advance(seconds){ now += seconds; }};
}

test('Prijavljeni administrator vidi radnu površinu od vrha, a fotografije i kontrole staju na telefon', async t => {
  const {page, open} = await setup(t);
  await open();
  const login = page.locator('#login');
  const top = await page.locator('.topbar').evaluate(el => el.getBoundingClientRect().top + scrollY);
  assert.equal(await login.isVisible(), false, 'Obrazac za prijavu je vidljiv posle uspešne prijave');
  assert.ok(top < 50, 'Zaglavlje počinje na ' + top + ' px');
  await page.locator('.nav-item[data-page=equipment]').click();
  await page.waitForFunction(() => [...document.querySelectorAll('.equipment-image')].every(el => el.tagName === 'IMG' && el.naturalWidth > 0) && document.querySelectorAll('.equipment-image').length >= 4);
  if (process.env.PKI_VALIDATOR_DESKTOP) await page.screenshot({path:process.env.PKI_VALIDATOR_DESKTOP});
  await page.setViewportSize({width:390,height:844});
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.equal(width, 390);
  await page.locator('#menu-toggle').click();
  await page.locator('.nav-item[data-page=calendar]').click();
  await page.locator('#calendar-grid').waitFor();
  await page.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().right <= 1);
  if (process.env.PKI_VALIDATOR_PHONE) await page.screenshot({path:process.env.PKI_VALIDATOR_PHONE});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
});

test('Odbijena uloga, ispravka profila, promena lozinke i potvrđena odjava prolaze kroz forme', async t => {
  const {page, login, base} = await setup(t);
  await page.goto(base);
  await login('ana', 'Demo1234!');
  await page.waitForFunction(() => document.querySelector('#login-error').textContent.includes('nije uspela'));
  await login();
  await page.locator('#content .stat-card').first().waitFor();
  await page.getByRole('button',{name:'Otvori profil'}).click();
  const profile = page.locator('#profile-form');
  await profile.locator('[name=phone]').fill('123');
  await profile.locator('[type=submit]').click();
  await page.waitForFunction(() => /telefon/i.test(document.querySelector('#toast').textContent));
  await profile.locator('[name=phone]').fill('+381 64 456-7891');
  await profile.locator('[name=email]').fill('provera@example.org');
  await profile.locator('[type=submit]').click();
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('sačuvani'));
  const password = page.locator('#password-form');
  await password.locator('[name=oldPassword]').fill('Admin1234!');
  await password.locator('[name=newPassword]').fill('Izmenjena123!');
  await password.locator('[name=confirmation]').fill('Izmenjena123!');
  await password.locator('[type=submit]').click();
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('promenjena'));
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#logout').click();
  await page.locator('#login-form').waitFor();
  await login();
  await page.waitForFunction(() => document.querySelector('#login-error').textContent.includes('nije uspela'));
  await login('admin','Izmenjena123!');
  await page.locator('#shell:not([hidden])').waitFor();
  await page.getByRole('button',{name:'Otvori profil'}).click();
  assert.equal(await profile.locator('[name=email]').inputValue(), 'provera@example.org');
});

test('Pri isteku sesije u otvorenom obrascu zatvaraju se i dijalog i sadržaj', async t => {
  const {page, open, advance} = await setup(t);
  await open();
  await page.locator('.nav-item[data-page=equipment]').click();
  await page.locator('[data-edit]').first().click();
  await page.locator('#equipment-form [name=name]').fill('Provera isteka');
  advance(8 * 86400);
  await page.locator('#equipment-form [type=submit]').click();
  await page.waitForFunction(() => document.querySelector('#login-error').textContent.includes('Sesija je istekla'));
  assert.equal(await page.locator('dialog').isVisible(), false, 'Istekla sesija još prikazuje otvoren dijalog');
  assert.equal(await page.locator('#content').innerText(), '');
});

test('Prekid veze pri obnovi ranije sesije omogućava novi pokušaj kroz interfejs', async t => {
  const {page, open} = await setup(t);
  await open();
  const route = '**/api/me';
  await page.route(route, r => r.abort('connectionfailed'));
  const failed = page.waitForEvent('requestfailed', r => r.url().endsWith('/api/me'));
  await page.reload();
  await failed;
  await page.unroute(route);
  const retry = page.getByRole('button', {name:/ponovo/i}).first();
  await retry.click();
  await page.locator('#content .stat-card').first().waitFor();
});

test('Kalendar za primerak bez rezervacija prikazuje da je na održavanju', async t => {
  const {api, page, open} = await setup(t);
  const {token} = await api('/login',null,'POST',{username:'admin',password:'Admin1234!',role:'admin'});
  const [item] = await api('/equipment',token);
  const impact = await api('/equipment/' + item.id + '/impact',token,'POST',{status:'maintenance'});
  await api('/equipment/' + item.id + '/status',token,'POST',{status:'maintenance',reason:'Provera držača',token:impact.token});
  await open();
  await page.locator('.nav-item[data-page=calendar]').click();
  const done = page.waitForResponse(r => r.url().includes('equipmentId=' + item.id));
  await page.locator('#calendar-equipment').selectOption(item.id);
  await done;
  await page.waitForFunction(() => /održavanj/i.test(document.querySelector('#content').innerText));
});

test('Odluka omogućava proveru povezanog završenog najma i ponovni prikaz dokaza posle prekida', async t => {
  const {api, page, open, now, advance} = await setup(t);
  const {token} = await api('/login',null,'POST',{username:'ana',password:'Demo1234!',role:'user'});
  const [item] = await api('/equipment',token);
  const s = Math.ceil(now / 60) * 60 + 120;
  const reservation = await api('/reservations',token,'POST',{equipmentId:item.id,start:s,end:s+3600,rate:item.rate});
  const rental = await api('/reservations/' + reservation.id + '/pickup',token,'POST',{});
  const bytes = await readFile(new URL('../resursi/projector.jpg', import.meta.url));
  const photos = [{mime:'image/jpeg',base64:bytes.toString('base64')}];
  advance(59);
  const closed = await api('/rentals/' + rental.id + '/return',token,'POST',{photos});
  await api('/issues',token,'POST',{equipmentId:item.id,rentalId:rental.id,description:'Provera stanja nakon vraćanja.',photos});
  await open();
  await page.locator('.nav-item[data-page=issues]').click();
  const related = page.getByRole('button',{name:/iznajmljivanje|zaduženje/i}).or(page.getByRole('link',{name:/iznajmljivanje|zaduženje/i}));
  const card = page.locator('.issue-card');
  const photoRoute = '**/api/photos/' + closed.photoIds[0];
  await page.route(photoRoute, r => r.abort('connectionfailed'));
  await card.locator(related).click();
  await page.locator('dialog').getByRole('button',{name:/ponov|učitaj/i}).waitFor();
  await page.unroute(photoRoute);
  await page.locator('dialog').getByRole('button',{name:/ponov|učitaj/i}).click();
  await page.waitForFunction(() => [...document.querySelectorAll('dialog img')].some(i => i.naturalWidth > 0));
});

test('Izmena opreme odbija zastarelu verziju i prihvata novu potvrdu posle osvežavanja', async t => {
  const {api, page, open} = await setup(t);
  const {token} = await api('/login',null,'POST',{username:'admin',password:'Admin1234!',role:'admin'});
  const [item] = await api('/equipment',token);
  await open();
  await page.locator('.nav-item[data-page=equipment]').click();
  await page.locator('[data-edit="' + item.id + '"]').click();
  await api('/equipment/' + item.id,token,'PATCH',{name:item.name,type:item.type,description:item.description,rate:item.rate+333,version:item.version});
  async function submitPrice(price) {
    const form = page.locator('#equipment-form');
    await form.locator('[name=rate]').fill(price);
    const reply = page.waitForResponse(r => r.request().method() === 'PATCH' && r.url().endsWith(item.id));
    await form.locator('[type=submit]').click();
    return (await reply).status();
  }
  assert.equal(await submitPrice('777.07'), 409);
  await page.waitForFunction(() => document.querySelector('#form-error')?.textContent.trim());
  assert.equal((await api('/equipment/' + item.id,token)).rate, item.rate+333);
  await page.reload();
  await page.locator('#content .stat-card').first().waitFor();
  await page.locator('.nav-item[data-page=equipment]').click();
  await page.locator('[data-edit="' + item.id + '"]').click();
  assert.equal(await submitPrice('777.07'), 200);
  assert.equal((await api('/equipment/' + item.id,token)).rate, 77707);
});

test('Prekinut odgovor posle snimanja profila se razrešava istim ključem pri novom otvaranju', async t => {
  const {page, open} = await setup(t);
  await open();
  await page.getByRole('button',{name:'Otvori profil'}).click();
  const profile = page.locator('#profile-form');
  const mutations = [];
  const lookups = [];
  page.on('request', req => {
    if (req.method() === 'PATCH' && req.url().endsWith('/api/me')) mutations.push(req.headers()['idempotency-key']);
    if (req.method() === 'GET' && req.url().includes('/api/operations/')) lookups.push(req.url().split('/').pop());
  });
  const matcher = '**/api/me';
  await page.route(matcher, async route => {
    if (route.request().method() !== 'PATCH') return route.continue();
    const committed = await route.fetch();
    assert.equal(committed.status(), 200);
    await route.abort('connectionfailed');
  });
  await profile.locator('[name=email]').fill('potvrda@example.org');
  const lost = page.waitForEvent('requestfailed', r => r.method() === 'PATCH');
  await profile.locator('[type=submit]').click();
  await lost;
  await page.unroute(matcher);
  await page.reload();
  await page.locator('#content .stat-card').first().waitFor();
  await page.getByRole('button',{name:'Otvori profil'}).click();
  assert.equal(await profile.locator('[name=email]').inputValue(), 'potvrda@example.org');
  assert.equal(mutations.length, 1);
  assert.ok(lookups.filter(key => key === mutations[0]).length >= 2);
});

test('SwiftUI računa i iscrtava dva slobodna intervala u okviru širine 390 tačaka na Catalyst-u', async t => {
  const run = promisify(execFile);
  const work = await mkdtemp(join(tmpdir(), 'pki-validator-render-'));
  t.after(() => rm(work, {recursive:true, force:true}));
  const png = process.env.PKI_VALIDATOR_CATALYST || join(work,'calendar.png');
  const script = fileURLToPath(new URL('./validator-kalendar.sh',import.meta.url));
  await run('bash',[script,png]);
  const image = await readFile(png);
  assert.ok(image.subarray(1,4).equals(Buffer.from('PNG')));
  assert.equal(image.readUInt32BE(16), 390);
});

// Gubitak odgovora nastaje iza stvarnog upisa. Drugi primerak Swift klijenta vraća
// raniju sesiju iz istog probnog skladišta; nijedan token ne ulazi u korisnički Keychain.
test('Swift razdvaja grešku lozinke od prekida i vraća potvrđenu prijavu posle obnove klijenta', async t => {
  const {base, api} = await setup(t);
  const work = await mkdtemp(join(tmpdir(),'pki-validator-swift-http-'));
  t.after(() => rm(work,{recursive:true,force:true}));
  const writes = [], lookups = [];
  let restored = false;
  const proxy = createServer(async (req,res) => {
    try {
      if (req.url === '/api/me' && writes.length) restored = true;
      if (req.url.startsWith('/api/operations/')) {
        lookups.push(req.url.split('/').pop());
        if (!restored) {
          res.writeHead(503,{'Content-Type':'application/json'});
          return res.end(JSON.stringify({error:{code:'offline',message:'Veza još nije obnovljena.'}}));
        }
      }
      const parts = [];
      for await (const part of req) parts.push(part);
      const headers = {};
      for (const name of ['authorization','content-type','idempotency-key','accept']) if(req.headers[name]) headers[name]=req.headers[name];
      const serverResponse = await fetch(base+req.url,{method:req.method,headers,body:parts.length?Buffer.concat(parts):undefined});
      const bytes = Buffer.from(await serverResponse.arrayBuffer());
      if (req.url === '/api/issues' && req.method === 'POST' && serverResponse.ok) {
        writes.push(req.headers['idempotency-key']);
        res.destroy();
        return;
      }
      res.writeHead(serverResponse.status,{'Content-Type':serverResponse.headers.get('content-type')});
      res.end(bytes);
    } catch { res.destroy(); }
  });
  proxy.listen(0,'127.0.0.1');
  await once(proxy,'listening');
  t.after(() => new Promise(resolve => proxy.close(resolve)));
  const core = fileURLToPath(new URL('../ios/RentalCore/Sources/RentalCore/',import.meta.url));
  const swiftFiles = (await readdir(core)).filter(f => f.endsWith('.swift')).map(f => join(core,f));
  const source = String.raw`
import Foundation

struct VerificationFailed: Error { let detail: String }
func check(_ condition: Bool, _ detail: String) throws {
    if !condition { throw VerificationFailed(detail:detail) }
}
final class TestKeys: SessionVault, OperationKeyStore, @unchecked Sendable {
    private let lock = NSLock()
    private var sessions: [String:String] = [:]
    private var operations: [String:PendingOperation] = [:]
    func save(token:String,host:String,username:String,role:UserRole) throws {
        lock.withLock { sessions[host+"|"+username+"|"+role.rawValue] = token }
    }
    func load(host:String,username:String,role:UserRole) throws -> String? {
        lock.withLock { sessions[host+"|"+username+"|"+role.rawValue] }
    }
    func remove(host:String,username:String,role:UserRole) throws {
        lock.withLock { sessions[host+"|"+username+"|"+role.rawValue] = nil }
    }
    func key(namespace:String) throws -> String {
        lock.withLock {
            if let saved = operations[namespace] { return saved.key }
            let record = PendingOperation(key:UUID().uuidString,namespace:namespace,action:"proba",createdAt:1)
            operations[namespace] = record
            return record.key
        }
    }
    func remove(namespace:String) { lock.withLock { operations[namespace] = nil } }
    func pending(origin:String,username:String,role:UserRole) throws -> [PendingOperation] {
        lock.withLock { operations.values.filter { $0.namespace.hasPrefix(origin+"|"+role.rawValue+"|"+username+"|") } }
    }
}
@main struct ReconnectCheck {
    static func main() async throws {
        let url = URL(string: CommandLine.arguments[1])!
        let photo = try Data(contentsOf: URL(fileURLWithPath:CommandLine.arguments[2]))
        let keys = TestKeys()
        func client() throws -> RentalAPI { try RentalAPI(baseURL:url, session:URLSession(configuration:.ephemeral), vault:keys, operationStore:keys) }
        let first = try client()
        _ = try await first.login(username:"ana", password:"Demo1234!", role:.user)
        do {
            try await first.changePassword(old:"NijeStara123",new:"Izmena321!",confirmation:"Izmena321!")
            throw VerificationFailed(detail:"Prihvaćena pogrešna stara lozinka.")
        } catch RentalCoreError.server(let message,403) { try check(message.contains("Postojeća lozinka"), "Nije prikazan razlog greške.") }
        let item = try await first.equipment()[0]
        do {
            _ = try await first.reportIssue(equipmentId:item.id,rentalId:nil,description:"Izgubljena potvrda",photos:[PhotoUpload(data:photo)])
            throw VerificationFailed(detail:"Prijava je potvrđena dok je veza prekinuta.")
        } catch RentalCoreError.uncertain { }
        let next = try client()
        try check(try next.restore(username:"ana",role:.user), "Sesija nije obnovljena.")
        _ = try await next.me()
        let outcomes = try await next.recoverPendingOperations()
        try check(outcomes.count == 1 && outcomes[0].state == .confirmed, "Nedostaje trajna potvrda prijave.")
        try check(try await next.recoverPendingOperations().isEmpty, "Događaj je dupliran.")
        print(outcomes[0].operation.key)
    }
}`;
  const probe = join(work,'Reconnect.swift'), executable = join(work,'Reconnect');
  await writeFile(probe,source);
  const run = promisify(execFile);
  await run('swiftc',['-swift-version','5','-module-cache-path',process.env.PKI_SWIFT_CACHE || join(work,'modules'),...swiftFiles,probe,'-o',executable]);
  const result = await run(executable,['http://127.0.0.1:'+proxy.address().port,fileURLToPath(new URL('../resursi/microphone.jpg',import.meta.url))]);
  assert.deepEqual(writes,[result.stdout.trim()]);
  assert.ok(lookups.length >= 2 && lookups.every(k => k === writes[0]));
  const {token} = await api('/login',null,'POST',{username:'admin',password:'Admin1234!',role:'admin'});
  const saved = await api('/admin/issues',token);
  assert.equal(saved.filter(issue => issue.description === 'Izgubljena potvrda').length, 1);
});

test('Admin prikazuje serverski mesec i sekunde; skok sata ne menja cenu, a prekid zamrzava potvrđeno stanje', async t => {
  const {api,page,now,advance,open} = await setup(t);
  const serverTime = Date.UTC(2027,3,4,10) / 1000;
  advance(serverTime-now);
  await page.clock.install({time:new Date('2031-01-10T00:00:00Z')});
  await page.clock.pauseAt(new Date('2031-01-10T00:00:05Z'));
  const {token} = await api('/login',null,'POST',{username:'ana',password:'Demo1234!',role:'user'});
  const [item] = await api('/equipment',token);
  const s = serverTime+120;
  const booking = await api('/reservations',token,'POST',{equipmentId:item.id,start:s,end:s+3600,rate:item.rate});
  const rental = await api('/reservations/'+booking.id+'/pickup',token,'POST',{});
  advance(59);
  await open();
  assert.match(await page.locator('#content .eyebrow').first().innerText(), /APRIL.+2027/i);
  await page.locator('.nav-item[data-page=calendar]').click();
  await page.locator('#calendar-grid').waitFor();
  assert.match(await page.locator('#calendar-month').innerText(), /april.+2027/i);
  await page.locator('.nav-item[data-page=rentals]').click();
  const listSeconds = page.locator('[data-live-seconds]');
  const listAmount = page.locator('[data-live-amount]');
  assert.match(await listSeconds.innerText(), /00 min 59 s/);
  await page.locator('[data-rental="'+rental.id+'"]').click();
  assert.equal(await page.locator('#rental-detail-seconds').innerText(),await listSeconds.innerText());
  assert.equal(await page.locator('#rental-detail-amount').innerText(),await listAmount.innerText());
  await page.clock.setSystemTime(new Date('2045-09-10T00:00:00Z'));
  await page.clock.runFor(1000);
  assert.match(await page.locator('#rental-detail-seconds').innerText(), /01 min 00 s/);
  assert.equal(await listAmount.innerText(),await page.locator('#rental-detail-amount').innerText());
  const displayed = Number((await listAmount.innerText()).replace(/[^0-9,]/g,'').replace(',','.'));
  assert.equal(displayed, Math.round(item.rate*60/3600)/100);
  await page.keyboard.press('Escape');
  await page.route('**/api/admin/calendar?*',route=>route.abort('connectionfailed'));
  await page.locator('.nav-item[data-page=calendar]').click();
  await page.locator('#connection-banner').waitFor();
  await page.locator('.nav-item[data-page=rentals]').click();
  assert.match(await listSeconds.innerText(), /00 min 59 s/);
  const lastConfirmed = await listAmount.innerText();
  await page.clock.runFor(4000);
  assert.match(await listSeconds.innerText(), /00 min 59 s/);
  assert.equal(await listAmount.innerText(),lastConfirmed);
});
