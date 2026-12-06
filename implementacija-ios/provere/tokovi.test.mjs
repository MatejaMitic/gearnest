import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../servis/server.mjs';

const jpeg = await readFile(new URL('../resursi/microphone.jpg', import.meta.url));
const photo = { mime: 'image/jpeg', base64: jpeg.toString('base64') };
const first = Date.UTC(2027, 0, 18, 8, 0, 0) / 1000;

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'pki-tokovi-'));
  let time = first, app, base;
  async function stop() {
    if (app) { await app.close(); app = undefined; }
  }
  async function start() {
    app = await createApp({ dbPath: join(dir, 'test.sqlite'), now: () => time });
    app.server.listen(0, '127.0.0.1');
    await once(app.server, 'listening');
    base = 'http://127.0.0.1:' + app.server.address().port + '/api';
  }
  t.after(async () => { try { await stop(); } finally { await rm(dir, {recursive:true,force:true}); } });
  await start();
  async function req(token, path, method='GET', body, key=randomUUID()) {
    const headers = { 'Idempotency-Key': key, 'Content-Type':'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    const json = await response.json();
    if (!response.ok) {
      const error = new Error(method + ' ' + path + ' [' + response.status + '] ' + json.error.message);
      throw Object.assign(error, { status: response.status, code: json.error.code });
    }
    assert.ok(Number.isInteger(json.now));
    return json.data;
  }
  async function login(username) {
    const admin = username === 'admin';
    return (await req(null,'/login','POST',{username,role:admin?'admin':'user',password:admin?'Admin1234!':'Demo1234!'})).token;
  }
  const [ana,marko,admin] = await Promise.all(['ana','marko','admin'].map(login));
  async function equipment(rate=12000) {
    return req(admin,'/equipment','POST',{code:'T-'+randomUUID().slice(0,8),name:'Mikrofon za probu',type:'Mikrofon',
      description:'Predmet u izolovanoj test bazi.',rate,status:'ready',photo});
  }
  const reserve = (token, eq, start, end, key) => req(token,'/reservations','POST',{equipmentId:eq.id,start,end,rate:eq.rate},key);
  const pick = (token, r, key) => req(token,'/reservations/'+r.id+'/pickup','POST',{},key);
  const submit = (token,r,photos,key) => req(token,'/rentals/'+r.id+'/return','POST',{photos},key);
  return {ana,marko,admin,req,equipment,reserve,pick,submit, dbPath:join(dir,"test.sqlite"), setTime:v=>{time=v;},restart:async()=>{await stop();await start();},
    image: async(token,id) => fetch(base+'/photos/'+id,{headers:token?{Authorization:'Bearer '+token}:{}}) };
}

test('Zajednički tok: dva naloga, zamrznuta satnica, dokazi, ponovno slanje i restart', async t => {
  const f = await fixture(t);
  const {ana,marko,admin,req} = f;
  const eq = await f.equipment(), start = first+3600, end = first+10800;
  const key = randomUUID();
  const r = await f.reserve(ana,eq,start,end,key);
  assert.equal((await f.reserve(ana,eq,start,end,key)).id,r.id);
  assert.equal((await req(ana,'/operations/'+key)).id,r.id);
  await assert.rejects(req(marko,'/operations/'+key),{status:404});
  const updated = await req(admin,'/equipment/'+eq.id,'PATCH',{name:eq.name,type:eq.type,description:eq.description,rate:20000,version:eq.version});
  assert.equal(updated.rate,20000);
  await assert.rejects(f.reserve(marko,eq,end,end+3600),{status:409});
  const calendar = await req(marko,'/equipment/'+eq.id+'/calendar?from='+first+'&to='+(end+3600));
  assert.ok(calendar.slots.some(slot=>slot.start===start && slot.end===end));
  for (const slot of calendar.slots) assert.deepEqual(Object.keys(slot).sort(),['end','kind','start']);
  const taken = await f.pick(ana,r);
  assert.equal(taken.startedAt,first);
  assert.equal(taken.rate,12000);
  await assert.rejects(f.pick(admin,r),e=>e.status===403);
  f.setTime(first+4500);
  const active = (await req(ana,'/rentals')).find(x=>x.id===taken.id);
  assert.equal(active.seconds,4500); assert.equal(active.amount,15000);
  assert.equal((await req(marko,'/rentals')).length,0);
  await assert.rejects(f.submit(ana,taken,[{mime:'image/png',base64:'AAAA'}]),e=>[400,422].includes(e.status));
  assert.equal((await req(ana,'/rentals')).find(x=>x.id===taken.id).endedAt,null);
  assert.equal((await req(ana,'/notifications')).length,1);
  const issueKey = randomUUID();
  const issueBody = {equipmentId:eq.id,rentalId:taken.id,description:'Prekida kontakt.',photos:[photo]};
  const issue = await req(ana,'/issues','POST',issueBody,issueKey);
  assert.equal((await req(ana,'/issues','POST',issueBody,issueKey)).id,issue.id);
  assert.equal((await req(admin,'/admin/issues')).length,1);
  await assert.rejects(req(marko,'/issues','POST',issueBody),e=>[403,404,422].includes(e.status));
  assert.equal((await req(ana,'/equipment/'+eq.id)).status,'ready');
  const impact = await req(admin,'/equipment/'+eq.id+'/impact','POST',{status:'maintenance'});
  const future = await f.reserve(marko,updated,end,end+3600);
  const decisionPath = '/admin/issues/'+issue.id+'/decision';
  await assert.rejects(req(admin,decisionPath,'POST',{status:'maintenance',reason:'Servis priključka',token:impact.token}),{status:409});
  assert.equal((await req(admin,'/admin/issues'))[0].state,'new');
  const next = await req(admin,'/equipment/'+eq.id+'/impact','POST',{status:'maintenance'});
  assert.ok(next.affected.some(x=>x.id===future.id)); assert.ok(next.active.some(x=>x.id===taken.id));
  const decision = await req(admin,decisionPath,'POST',{status:'maintenance',reason:'Servis priključka',token:next.token});
  assert.equal(decision.decision.admin.username,'admin');
  const cancelled = (await req(marko,'/reservations')).find(x=>x.id===future.id);
  assert.equal(cancelled.state,'cancelled'); assert.ok(cancelled.reason.length);
  f.setTime(first+7200);
  const returnKey=randomUUID();
  const done=await f.submit(ana,taken,[photo],returnKey);
  assert.equal(done.amount,24000); assert.equal(done.endedAt,first+7200);
  f.setTime(first+7271);
  await f.restart();
  assert.equal((await f.submit(ana,taken,[photo],returnKey)).endedAt,done.endedAt);
  assert.equal((await req(ana,'/operations/'+returnKey)).amount,24000);
  const audit=(await req(admin,'/rentals')).find(x=>x.id===done.id);
  assert.equal(audit.user.username,'ana'); assert.ok(audit.user.phone); assert.ok(audit.user.email);
  assert.deepEqual(audit.photoIds,done.photoIds);
  assert.equal((await req(ana,'/notifications')).filter(n=>n.rentalId===done.id).length,2);
  for (const id of [done.photoIds[0],issue.photoIds[0]]) {
    for (const token of [ana,admin]) {
      const response=await f.image(token,id); assert.equal(response.status,200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),jpeg);
    }
    for (const token of [marko,null]) assert.ok([401,403,404].includes((await f.image(token,id)).status));
  }
});

test('Kašnjenje, istek dok servis miruje i preuzimanje narednog još važećeg termina',async t=>{
  const f=await fixture(t), eq=await f.equipment();
  const a=await f.reserve(f.ana,eq,first,first+3600);
  const b=await f.reserve(f.marko,eq,first+3600,first+7200);
  const c=await f.reserve(f.marko,eq,first+7200,first+10800);
  const d=await f.equipment();
  const missed=await f.reserve(f.ana,d,first+3600,first+7200);
  const active=await f.pick(f.ana,a);
  f.setTime(first+3660);
  assert.equal((await f.req(f.ana,'/rentals'))[0].overdue,true);
  await assert.rejects(f.reserve(f.marko,eq,first+12000,first+12600),{status:409});
  await assert.rejects(f.pick(f.marko,b),{status:409});
  f.setTime(first+7260);
  await f.restart();
  assert.equal((await f.req(f.marko,'/reservations')).find(q=>q.id===b.id).state,'unavailable');
  assert.equal((await f.req(f.ana,'/reservations')).find(q=>q.id===missed.id).state,'missed');
  await f.submit(f.ana,active,[photo]);
  const next=await f.pick(f.marko,c);
  assert.equal(next.startedAt,first+7260);
});

test('Dve istovremene potvrde daju jednog vlasnika, susedni termini ostaju slobodni',async t=>{
  const f=await fixture(t), eq=await f.equipment(1800), start=first+3600, end=start+5400;
  const both=await Promise.allSettled([f.reserve(f.ana,eq,start,end),f.reserve(f.marko,eq,start,end)]);
  const winner=both.findIndex(x=>x.status==='fulfilled');
  assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(both[1-winner].reason.status,409);
  const tokens=[f.ana,f.marko], picked=both[winner].value;
  const neighbor=await f.reserve(tokens[1-winner],eq,end,end+3600);
  const early=await f.pick(tokens[winner],picked);
  f.setTime(first+1);
  assert.equal((await f.submit(tokens[winner],early,[photo])).amount,1);
  const freed=await f.reserve(tokens[winner],eq,start,end);
  f.setTime(end-60);
  await assert.rejects(f.pick(tokens[1-winner],neighbor),{status:409});
  f.setTime(end);
  assert.equal((await f.pick(tokens[1-winner],neighbor)).startedAt,end);
  assert.equal((await f.req(tokens[winner],'/reservations')).find(x=>x.id===freed.id).state,'missed');
});

test('Isti zahtev za prijavu dok fotografija još prolazi dekodiranje daje jednu prijavu',async t=>{
  const f=await fixture(t), eq=await f.equipment();
  const body={equipmentId:eq.id,rentalId:null,description:'Poklopac se pomera.',photos:[photo]}, key=randomUUID();
  const calls=await Promise.all([
    f.req(f.ana,'/issues','POST',body,key),
    f.req(f.ana,'/issues','POST',{photos:body.photos,description:body.description,rentalId:null,equipmentId:eq.id},key)
  ]);
  assert.equal(calls[0].id,calls[1].id);
  assert.equal((await f.req(f.admin,'/admin/issues')).length,1);
  await assert.rejects(f.req(f.ana,'/issues','POST',{...body,description:'Drugi unos'},key),{status:409});
});

test('Simuliran neuspeh poslednjeg upisa vraća fotografiju, obračun i događaj zajedno',async t=>{
  const f=await fixture(t), eq=await f.equipment();
  const reservation=await f.reserve(f.ana,eq,first,first+3600);
  const rent=await f.pick(f.ana,reservation);
  const db=new DatabaseSync(f.dbPath);
  t.after(()=>db.close());
  // Završni INSERT rezultata zahteva mora biti u istoj transakciji kao i dokumenti.
  db.exec("CREATE TRIGGER pki_test_prekinut_upis BEFORE INSERT ON idempotency BEGIN SELECT RAISE(ABORT, 'simuliran neuspeh upisa'); END");
  const key=randomUUID(), count=()=>db.prepare("SELECT count(*) AS n FROM photos").get().n;
  const before=count();
  await assert.rejects(f.submit(f.ana,rent,[photo],key),{status:500});
  assert.equal(count(),before);
  assert.equal((await f.req(f.ana,'/rentals'))[0].endedAt,null);
  assert.equal((await f.req(f.ana,'/notifications')).length,1);
  await assert.rejects(f.req(f.ana,'/operations/'+key),{status:404});
  db.exec('DROP TRIGGER pki_test_prekinut_upis');
  assert.equal((await f.submit(f.ana,rent,[photo],key)).photoIds.length,1);
  assert.equal((await f.req(f.ana,'/notifications')).length,2);
});

test('Serverski iznos u parama po stvarnim sekundama i tačna granica S−3600',async t=>{
  const f=await fixture(t), eq=await f.equipment();
  for(const [i,seconds] of [0,1,3599,3600,3601].entries()){
    const start=first+(i+1)*14400, end=start+7200;
    f.setTime(start-3601);
    const r=await f.reserve(f.ana,eq,start,end);
    await assert.rejects(f.pick(f.ana,r),{status:409});
    f.setTime(start-3600);
    const rent=await f.pick(f.ana,r);
    f.setTime(start-3600+seconds);
    const result=await f.submit(f.ana,rent,[photo]);
    assert.equal(result.seconds,seconds);
    assert.equal(result.amount,[0,3,11997,12000,12003][i]);
  }
});
