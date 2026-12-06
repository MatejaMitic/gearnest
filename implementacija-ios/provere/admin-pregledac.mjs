// Opciona provera u Chrome-u. Za samu aplikaciju Playwright nije potreban.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../servis/server.mjs';
import { prepareDecoder } from '../servis/slike.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const folder = await mkdtemp(join(tmpdir(),'inventar-pregledac-'));
const app = createApp({dbPath:join(folder,'test.sqlite')});
let browser;
try {
  await prepareDecoder();
  app.server.listen(0,'127.0.0.1');
  await once(app.server,'listening');
  const base = 'http://127.0.0.1:'+app.server.address().port;
  const jpg = fileURLToPath(new URL('../resursi/camera.jpg',import.meta.url));
  const photo = {mime:'image/jpeg',base64:(await readFile(jpg)).toString('base64')};
  const api = async (route,token,body) => {
    const response=await fetch(base+'/api'+route,{method:body?'POST':'GET',headers:{
      'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID(),...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
    const envelope=await response.json();
    assert.ok(response.ok,route+' '+ JSON.stringify(envelope.error));
    return envelope.data;
  };
  const {token}=await api('/login',null,{username:'ana',password:'Demo1234!',role:'user'});
  browser=await chromium.launch({channel:'chrome',headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
  const page=await browser.newPage({viewport:{width:1366,height:930},timezoneId:'America/New_York'});
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);
  await page.locator('#login-form [name=username]').fill('admin');
  await page.locator('#login-form [name=password]').fill('Admin1234!');
  await page.locator('#login-form [type=submit]').click();
  await page.locator('#shell:not([hidden])').waitFor();
  assert.equal(await page.locator('#login').isVisible(),false);
  await page.locator('.nav-item[data-page=equipment]').click();
  await page.locator('#add-equipment').first().click();
  const form=page.locator('#equipment-form');
  await form.locator('[name=code]').fill('E2E-01');
  await form.locator('[name=name]').fill('Mikrofon na probi');
  await form.locator('[name=type]').fill('Mikrofon');
  await form.locator('[name=description]').fill('Predmet kreiran kroz pregledač.');
  await form.locator('[name=rate]').fill('120.00');
  await form.locator('[type=file]').setInputFiles(jpg);
  const [saved] = await Promise.all([
    page.waitForResponse(r => r.url() === base + '/api/equipment' && r.request().method() === 'POST'),
    form.locator('[type=submit]').click()
  ]);
  assert.ok(saved.ok());
  const eq=(await api('/equipment',token)).find(x=>x.code==='E2E-01');
  assert.equal(eq.rate,12000);
  const start=Math.ceil(Date.now()/60000)*60+120,end=start+3600;
  const r=await api('/reservations',token,{equipmentId:eq.id,start,end,rate:eq.rate});
  const rental=await api('/reservations/'+r.id+'/pickup',token,{});
  await api('/rentals/'+rental.id+'/return',token,{photos:[photo]});
  const request=await api('/issues',token,{equipmentId:eq.id,rentalId:rental.id,description:'Primedba za probu u pregledaču.',photos:[photo]});
  const next=await api('/reservations',token,{equipmentId:eq.id,start:end,end:end+3600,rate:eq.rate});
  await page.reload();
  await page.locator('.nav-item[data-page=rentals]').click();
  await page.locator('[data-rental="'+rental.id+'"]').click();
  await page.locator('#dialog img').first().waitFor();
  assert.ok((await page.locator('#dialog').innerText()).includes('ana@example.com'));
  assert.ok(await page.locator('#dialog img').first().evaluate(i=>i.complete && i.naturalWidth>0));
  await page.keyboard.press('Escape');
  await page.locator('.nav-item[data-page=issues]').click();
  await page.locator('[data-decide="'+request.id+'"]').click();
  const decision=page.locator('#decision-form');
  await decision.locator('[name=status]').selectOption('maintenance');
  await decision.locator('[name=reason]').fill('Provera mikrofona i kabla.');
  await decision.locator('[type=submit]').click();
  await page.locator('#impact-confirm').waitFor();
  assert.ok((await page.locator('#dialog').innerText()).includes('Ana'));
  const done=page.waitForResponse(r=>r.url().endsWith('/decision')&&r.request().method()==='POST');
  await page.locator('#impact-confirm [type=submit]').click();
  assert.ok((await done).ok());
  assert.equal((await api('/equipment/'+eq.id,token)).status,'maintenance');
  assert.equal((await api('/reservations',token)).find(x=>x.id===next.id).state,'cancelled');
  await page.locator('.nav-item[data-page=calendar]').click();
  await page.locator('#calendar-equipment').selectOption(eq.id);
  await page.locator('#calendar-grid').waitFor();
  await page.locator('.nav-item[data-page=equipment]').click();
  await page.waitForFunction(()=>{const cards=[...document.querySelectorAll('.equipment-card')];return cards.length>0 && cards.every(card=>card.querySelector('img')?.naturalWidth>0);});
  if(process.env.PKI_SCREENSHOT) await page.screenshot({path:process.env.PKI_SCREENSHOT});
  await page.setViewportSize({width:390,height:844});
  const pageWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
  assert.ok(pageWidth<=390,'Stranica prelazi širinu telefona: '+pageWidth);
  assert.deepEqual(errors,[]);
  console.log('Chrome: prijava, unos opreme, isti podaci kroz korisnički API, dokaz povratka, odluka sa pogođenom rezervacijom, kalendar, širina telefona.');
} finally {
  await browser?.close();
  await app.close();
  await rm(folder,{recursive:true,force:true});
}
