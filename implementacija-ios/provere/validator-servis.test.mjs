import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const T = Date.UTC(2026, 11, 7, 8) / 1000;
const service = new URL('../servis/server.mjs', import.meta.url).href;
const jpeg = await readFile(new URL('../resursi/camera.jpg', import.meta.url));
const photo = { mime: 'image/jpeg', base64: jpeg.toString('base64') };
const runner = `
  import { createApp } from ${JSON.stringify(service)};
  let clock = Number(process.argv[2]);
  const app = createApp({ dbPath: process.argv[1], now: () => clock });
  app.server.listen(0, '127.0.0.1', () => process.send(app.server.address().port));
  process.on('message', async command => {
    if (command === 'stop') {
      await app.close();
      process.disconnect();
    } else {
      clock = command;
      process.send('ok');
    }
  });
`;

async function boot(path, clock) {
  const proc = spawn(process.execPath, ['--input-type=module', '-e', runner, path, String(clock)], {
    stdio: ['ignore', 'ignore', 'pipe', 'ipc']
  });
  let diagnostics = '';
  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', value => { diagnostics = (diagnostics + value).slice(-1500); });
  const port = await new Promise((ok, fail) => {
    proc.once('error', fail);
    proc.once('exit', () => fail(new Error('Pokretanje servisa: ' + diagnostics)));
    proc.once('message', ok);
  });
  return {
    base: 'http://127.0.0.1:' + port + '/api',
    async time(value) {
      const ready = once(proc, 'message');
      proc.send(value);
      await ready;
    },
    async stop() {
      if (proc.exitCode !== null) return;
      const done = once(proc, 'exit');
      proc.send('stop');
      const [code] = await done;
      assert.equal(code, 0, diagnostics);
    }
  };
}

async function fixture(t) {
  const folder = await mkdtemp(join(tmpdir(), 'pki-validacija-'));
  const path = join(folder, 'nalazi.sqlite');
  const workers = [];
  let clock = T;
  let db;
  t.after(async () => {
    await Promise.all(workers.map(w => w.stop()));
    db?.close();
    await rm(folder, { recursive: true, force: true });
  });
  async function start() { workers.push(await boot(path, clock)); }
  await start();
  await start();
  db = new DatabaseSync(path);
  async function req(worker, token, method, route, body, expected = 200, key = randomUUID()) {
    const headers = {'Idempotency-Key': key};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(workers[worker].base + route, {
      method, headers, body: JSON.stringify(body)
    });
    if (response.headers.get('content-type')?.startsWith('image/')) {
      assert.equal(response.status, expected);
      return Buffer.from(await response.arrayBuffer());
    }
    const json = await response.json();
    if (expected === null) return {status:response.status, json};
    assert.equal(response.status, expected, method + ' ' + route + ' ' + JSON.stringify(json.error));
    return json.data ?? json.error;
  }
  const login = async (name, password, role, expected) =>
    req(0, null, 'POST', '/login', {username:name, password, role}, expected);
  const [ana, marko, admin] = await Promise.all(['ana','marko','admin'].map(async name =>
    (await login(name, name === 'admin' ? 'Admin1234!' : 'Demo1234!', name === 'admin' ? 'admin' : 'user')).token
  ));
  const items = await req(1, ana, 'GET', '/equipment');
  const reserve = (i, u, item, s, e, expected=201, key) =>
    req(i,u,'POST','/reservations',{equipmentId:item.id,start:s,end:e,rate:item.rate},expected,key);
  const pick = (i, u, reservation, expected=201, key) =>
    req(i,u,'POST','/reservations/'+reservation.id+'/pickup',{},expected,key);
  const finish = (i, u, r, expected=200, key) =>
    req(i,u,'POST','/rentals/'+r.id+'/return',{photos:[photo]},expected,key);
  return {db, req, login, ana, marko, admin, items, reserve, pick, finish,
    async time(value) { clock = value; await Promise.all(workers.map(w => w.time(value))); },
    async restart() {
      await Promise.all(workers.map(w => w.stop()));
      workers.length = 0;
      await start();
      await start();
    }
  };
}

test('Dva HTTP procesa dele SQLite: sukob termina, isti ključ, ista potvrda i povraćaj', async t => {
  const f = await fixture(t);
  const [eq, other] = f.items;
  const users = [f.ana, f.marko];
  const pair = await Promise.all(users.map((u,i) => f.reserve(i,u,eq,T+3600,T+7200,null)));
  assert.deepEqual(pair.map(r=>r.status).sort(), [201,409]);
  const winner = pair.findIndex(r=>r.status===201);
  const who = users[winner], second = users[1-winner], booked = pair[winner].json.data;
  const key = randomUUID();
  const repeated = await Promise.all([0,1].map(i=>f.reserve(i,who,other,T+3600,T+7200,201,key)));
  assert.equal(repeated[0].id,repeated[1].id);
  await f.req(1,second,'GET','/operations/'+key,undefined,404);
  const neighbor = await f.reserve(1,second,eq,T+7200,T+10800);
  await f.pick(1,second,booked,404);
  const [active, same] = await Promise.all([0,1].map(i=>f.pick(i,who,booked)));
  assert.equal(active.id,same.id);
  const temporary = (await f.login(winner === 0 ? 'ana' : 'marko','Demo1234!','user')).token;
  await f.req(0,temporary,'POST','/logout',{});
  await f.req(1,temporary,'GET','/rentals',undefined,401);
  await f.time(T+4500);
  assert.equal((await f.req(1,who,'GET','/rentals'))[0].amount,Math.floor((eq.rate*4500+1800)/3600));
  const privateSlots = await f.req(1,second,'GET','/equipment/'+eq.id+'/calendar?from='+T+'&to='+(T+10800));
  for (const s of privateSlots.slots) assert.deepEqual(Object.keys(s).sort(),['end','kind','start']);
  await f.req(1,who,'POST','/rentals/'+active.id+'/return',{photos:[]},400);
  await f.finish(1,f.admin,active,403);
  await f.finish(1,second,active,404);
  const closed = await Promise.all([0,1].map(i=>f.finish(i,who,active)));
  assert.deepEqual(closed[0], closed[1]);
  assert.equal(closed[0].photoIds.length,1);
  const imagePath = '/photos/'+closed[0].photoIds[0];
  await f.restart();
  assert.deepEqual(await f.req(1,f.admin,'GET',imagePath),jpeg);
  assert.deepEqual(await f.req(0,who,'GET',imagePath),jpeg);
  await f.req(1,second,'GET',imagePath,undefined,404);
  await f.req(1,null,'GET',imagePath,undefined,401);
  assert.equal((await f.req(0,who,'GET','/notifications')).length,2);
  assert.deepEqual(await f.req(1,second,'GET','/notifications'),[]);
  assert.equal((await f.req(1,second,'GET','/reservations'))[0].id,neighbor.id);
  assert.deepEqual(f.db.prepare('SELECT kind, count(*) AS n FROM notices GROUP BY kind ORDER BY kind').all().map(r=>[r.kind,r.n]),[['end',1],['start',1]]);
  assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.equal(f.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
});

test('Obe uloge, privatni profil, kontakt, lozinka i prestanak sesije', async t => {
  const f = await fixture(t);
  const wrong = await f.login('ana','Demo1234!','admin',401);
  assert.deepEqual(wrong,await f.login('admin','pogresna','admin',401));
  await f.req(1,null,'GET','/equipment',undefined,401);
  await f.req(0,f.ana,'GET','/admin/issues',undefined,403);
  await f.req(0,f.admin,'GET','/notifications',undefined,403);
  for (const [name,token,role,old] of [['ana',f.ana,'user','Demo1234!'],['admin',f.admin,'admin','Admin1234!']]) {
    const before = await f.req(1,token,'GET','/me');
    const fields = {firstName:'Mira',lastName:'Test',phone:'+381 63-123-456',email:name+'@example.edu'};
    for (const invalid of [{phone:'12-34'}, {email:'bez-adrese'}, {firstName:'  '}, {username:'drugi'}, {role:'admin'}]) {
      await f.req(0,token,'PATCH','/me',{...fields,...invalid},400);
    }
    assert.deepEqual(await f.req(1,token,'GET','/me'),before);
    const after = await f.req(0,token,'PATCH','/me',fields);
    assert.deepEqual(after,{...before,...fields});
    await f.restart();
    assert.deepEqual(await f.req(1,token,'GET','/me'),after);
    const password = {oldPassword:old,newPassword:'DrugaLozinka!',confirmation:'DrugaLozinka!'};
    for (const [change,status] of [[{oldPassword:'druga'},403],[{confirmation:'druga'},400],[{newPassword:'x',confirmation:'x'},400],[{newPassword:old,confirmation:old},400]]) {
      await f.req(0,token,'POST','/password',{...password,...change},status);
    }
    await f.req(0,token,'POST','/password',password);
    await f.login(name,old,role,401);
    const {token:fresh} = await f.login(name,password.newPassword,role);
    const stored = f.db.prepare('SELECT password FROM users WHERE username=?').get(name).password;
    assert.ok(!stored.includes(password.newPassword));
    await f.req(0,fresh,'POST','/logout',{});
    await f.req(1,fresh,'GET','/me',undefined,401);
  }
});

test('Profil i potvrda operacije vraćaju se zajedno pri grešci upisa',async t=>{
  const f = await fixture(t);
  const before = await f.req(0,f.ana,'GET','/me'), key=randomUUID();
  const update={firstName:'Promena',lastName:'Test',phone:'123456',email:'m@example.edu'};
  f.db.exec("CREATE TRIGGER validator_prekid BEFORE INSERT ON idempotency BEGIN SELECT RAISE(ABORT,'probni prekid'); END");
  await f.req(0,f.ana,'PATCH','/me',update,500,key);
  assert.deepEqual(await f.req(1,f.ana,'GET','/me'),before);
  await f.req(0,f.ana,'GET','/operations/'+key,undefined,404);
  f.db.exec('DROP TRIGGER validator_prekid');
  assert.equal((await f.req(1,f.ana,'PATCH','/me',update,200,key)).firstName,update.firstName);
});

test('Istek se vidi kada je kalendar prvi poziv posle restarta',async t=>{
  const f=await fixture(t), [eq]=f.items;
  const r=await f.reserve(0,f.ana,eq,T,T+60);
  await f.time(T+60);
  await f.restart();
  const calendar=await f.req(1,f.marko,'GET','/equipment/'+eq.id+'/calendar?from='+T+'&to='+(T+120));
  assert.deepEqual(calendar.slots,[]);
  await f.pick(1,f.ana,r,409);
  assert.equal((await f.req(0,f.ana,'GET','/reservations'))[0].state,'missed');
  assert.deepEqual(await f.req(1,f.ana,'GET','/rentals'),[]);
});

test('Aktivan interval i kašnjenje u kalendarima i uz sve naredne rezervacije',async t=>{
  const f=await fixture(t), [eq]=f.items;
  const a=await f.reserve(0,f.ana,eq,T+3600,T+7200);
  const b=await f.reserve(1,f.ana,eq,T+10800,T+14400);
  const c=await f.reserve(1,f.marko,eq,T+14400,T+18000);
  const active=await f.pick(1,f.ana,a);
  const query=(s,e)=>'?from='+s+'&to='+e;
  for (const [s,e,expected] of [[T-3600,T,false],[T,T+60,true],[T+7199,T+7200,true],[T+7200,T+7260,false],[T+21000,T+22000,false]]) {
    const user=await f.req(1,f.marko,'GET','/equipment/'+eq.id+'/calendar'+query(s,e));
    assert.equal(user.slots.some(s=>s.kind==='active'),expected);
    const admin=await f.req(1,f.admin,'GET','/admin/calendar'+query(s,e)+'&equipmentId='+eq.id);
    assert.equal(admin.some(x=>x.id===a.id),expected);
  }
  await f.time(T+7260);
  assert.equal((await f.req(0,f.ana,'GET','/rentals'))[0].overdue,true);
  for(const [u,r] of [[f.ana,b],[f.marko,c]]) {
    const reservations=await f.req(1,u,'GET','/reservations');
    assert.equal(reservations.find(x=>x.id===r.id).overdueBlocked,true);
  }
  await f.time(T+10860);
  await f.pick(0,f.ana,b,409);
  const finished=await f.finish(1,f.ana,active);
  assert.equal(finished.amount,Math.floor((eq.rate*10860+1800)/3600));
  await f.pick(1,f.ana,b);
});

test('Sat pre početka ne može da napravi negativan istorijski interval',async t=>{
  const f=await fixture(t), [eq]=f.items;
  const r=await f.reserve(1,f.ana,eq,T,T+7200), active=await f.pick(0,f.ana,r);
  await f.time(T-10);
  const answer=await f.finish(1,f.ana,active,null);
  if (answer.status===200) {
    assert.ok(answer.json.data.endedAt>=active.startedAt);
    assert.equal(answer.json.data.seconds,answer.json.data.endedAt-active.startedAt);
  } else {
    assert.ok([400,409,503].includes(answer.status));
    assert.equal((await f.req(0,f.ana,'GET','/rentals'))[0].endedAt,null);
    await f.time(T+1);
    assert.equal((await f.finish(1,f.ana,active)).seconds,1);
  }
});

test('Konkurentne izmene jedne lozinke proveravaju važeću staru lozinku',async t=>{
  const f=await fixture(t);
  const replies=await Promise.all([0,1].map(i=>f.req(i,f.ana,'POST','/password',{
    oldPassword:'Demo1234!',newPassword:'Izmenjena'+i,confirmation:'Izmenjena'+i
  },null)));
  assert.deepEqual(replies.map(x=>x.status).sort(),[200,403]);
  const winner=replies.findIndex(x=>x.status===200);
  await f.login('ana','Izmenjena'+winner,'user');
});

test('Inventar, verzije, posledice i atomska odluka o problemu',async t=>{
  const f=await fixture(t);
  const data={code:'VA-01',name:'Proba',type:'Audio',description:'Provera servisa',rate:1800,status:'ready',photo};
  await f.req(1,f.ana,'POST','/equipment',data,403);
  for(const invalid of [{rate:0},{rate:1.5},{status:'kvar'},{name:' '},{photo:{mime:'image/png',base64:'AAAA'}}]) {
    const attempt=await f.req(1,f.admin,'POST','/equipment',{...data,...invalid},null);
    assert.ok([400,422].includes(attempt.status));
  }
  const eq=await f.req(0,f.admin,'POST','/equipment',data,201);
  await f.req(1,f.admin,'POST','/equipment',data,409);
  const item='/equipment/'+eq.id;
  for(const [start,end] of [[T-60,T+60],[T,T],[T+60,T],[T+1,T+120],[T,T+61]]) {
    await f.reserve(0,f.ana,eq,start,end,400);
  }
  const main=await f.reserve(0,f.ana,eq,T,T+3600), active=await f.pick(0,f.ana,main);
  const fields={name:'Proba B',description:data.description,type:data.type,rate:12000,version:eq.version,photo};
  const edited=await f.req(0,f.admin,'PATCH',item,fields);
  assert.notEqual(edited.photoId,eq.photoId);
  await f.req(1,f.admin,'PATCH',item,fields,409);
  await f.reserve(1,f.marko,eq,T+3600,T+7200,409);
  const late=await f.reserve(1,f.marko,edited,T+3600,T+7200);
  await f.time(T+1);
  assert.equal((await f.req(0,f.ana,'GET','/rentals'))[0].amount,1);
  const body={equipmentId:eq.id,rentalId:active.id,description:'Kontakt prekida.',photos:[photo]};
  for (const invalid of [{description:'   '},{description:'x'.repeat(501)},{photos:[]},{photos:[{mime:'image/jpeg',base64:'AAAA'}]},{equipmentId:f.items[0].id}]) {
    const attempt=await f.req(0,f.ana,'POST','/issues',{...body,...invalid},null);
    assert.ok([400,404,422].includes(attempt.status));
  }
  const issue=await f.req(0,f.ana,'POST','/issues',{...body,description:'a'.repeat(500)},201);
  assert.equal((await f.req(1,f.marko,'GET',item)).status,'ready');
  await f.req(1,f.marko,'GET','/photos/'+issue.photoIds[0],undefined,404);
  const impact=await f.req(1,f.admin,'POST',item+'/impact',{status:'disabled'});
  assert.deepEqual(impact.affected.map(x=>x.id),[late.id]);
  assert.deepEqual(impact.active.map(x=>x.id),[active.id]);
  const decision='/admin/issues/'+issue.id+'/decision', key=randomUUID();
  const dec={status:'disabled',reason:'Pregled kabla',token:impact.token};
  f.db.exec("CREATE TRIGGER validator_prekid BEFORE UPDATE OF decision_status ON issues BEGIN SELECT RAISE(ABORT,'probni prekid'); END");
  await f.req(1,f.admin,'POST',decision,dec,500,key);
  assert.equal((await f.req(0,f.ana,'GET',item)).status,'ready');
  assert.equal((await f.req(0,f.marko,'GET','/reservations'))[0].state,'confirmed');
  assert.equal((await f.req(0,f.admin,'GET','/admin/issues'))[0].state,'new');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM equipment_status_history WHERE equipment_id=?').get(eq.id).n,0);
  f.db.exec('DROP TRIGGER validator_prekid');
  const success=await f.req(1,f.admin,'POST',decision,dec,200,key);
  assert.equal(success.decision.reason,dec.reason);
  assert.equal(success.decision.time,T+1);
  assert.equal(success.decision.admin.username,'admin');
  assert.equal((await f.req(0,f.marko,'GET','/reservations'))[0].reason,'nedostupnost opreme');
  await f.pick(1,f.marko,late,409);
  await f.reserve(1,f.marko,edited,T+7200,T+10800,409);
  const done=await f.finish(0,f.ana,active);
  assert.equal(done.amount,1);
  assert.equal((await f.req(0,f.ana,'POST','/issues',{...body,description:'Naknadno primećen problem'},201)).rentalId,done.id);
  assert.notEqual(done.photoIds[0],issue.photoIds[0]);
  const preview=await f.req(1,f.admin,'POST',item+'/impact',{status:'ready'});
  await f.req(0,f.admin,'POST',item+'/status',{status:'ready',reason:'Servis završen',token:preview.token});
  await f.restart();
  assert.equal((await f.req(0,f.marko,'GET','/reservations'))[0].state,'cancelled');
  await f.reserve(1,f.marko,edited,T+3600,T+7200);
  const history=(await f.req(0,f.admin,'GET','/rentals')).find(x=>x.id===done.id);
  assert.equal(history.amount,1);
  assert.equal(history.user.username,'ana');
  assert.ok(history.user.phone && history.user.email);
  assert.deepEqual(await f.req(0,f.admin,'GET','/photos/'+history.photoIds[0]),jpeg);
  assert.deepEqual(await f.req(1,f.admin,'GET','/photos/'+issue.photoIds[0]),jpeg);
  const cal=await f.req(0,f.admin,'GET','/admin/calendar?from='+T+'&to='+(T+7200)+'&equipmentId='+eq.id);
  assert.deepEqual(cal.map(x=>x.state).sort(),['cancelled','completed','confirmed']);
  assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('Validna međunarodna dužina telefona, heš sesije i njen tačan istek',async t=>{
  const f=await fixture(t);
  const data={firstName:'Ana',lastName:'Proba',phone:'+123-45-67-89-01-23-45',email:'a@example.edu'};
  await f.req(1,f.ana,'PATCH','/me',data);
  const raw=f.db.prepare('SELECT token FROM sessions').all();
  assert.ok(raw.every(s=>s.token!==f.ana && s.token!==f.marko && s.token!==f.admin));
  const limit=7*24*3600;
  await f.time(T+limit-1);
  assert.equal((await f.req(0,f.ana,'GET','/me')).phone,data.phone);
  await f.time(T+limit);
  await f.req(1,f.ana,'GET','/me',undefined,401);
});
