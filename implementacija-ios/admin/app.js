const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const API = '/api';
const SESSION = 'inventar.admin.session';
const state = {
  token : sessionStorage.getItem(SESSION) || '',
  me : null,
  page : 'overview',
  equipment : [],
  rentals : [],
  issues : [],
  calendar : [],
  calendarLoaded : false,
  imageUrls : new Map(),
  month : monthStart(new Date()),
  calendarEquipment : '',
  search : '',
  serverNow : 0,
  serverAt : 0,
  openRental : null
};

function bgParts(sec) {
  const p = Object.fromEntries(new Intl
                                   .DateTimeFormat('en-CA', {
                                     timeZone : 'Europe/Belgrade',
                                     year : 'numeric',
                                     month : '2-digit',
                                     day : '2-digit'
                                   })
                                   .formatToParts(new Date(sec * 1000))
                                   .map(x => [x.type, x.value]));
  return {year : Number(p.year), month : Number(p.month), day : Number(p.day)};
}
function bgKey(sec) {
  const p = bgParts(sec);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${
      String(p.day).padStart(2, '0')}`;
}
function monthStart(d) {
  const p = bgParts(d.getTime() / 1000);
  return new Date(Date.UTC(p.year, p.month - 1, 1, 12));
}
function bgMidnight(y, m, d) {
  const wanted = Date.UTC(y, m - 1, d);
  let guess = wanted;
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(new Intl
                                     .DateTimeFormat('en-CA', {
                                       timeZone : 'Europe/Belgrade',
                                       year : 'numeric',
                                       month : '2-digit',
                                       day : '2-digit',
                                       hour : '2-digit',
                                       minute : '2-digit',
                                       second : '2-digit',
                                       hourCycle : 'h23'
                                     })
                                     .formatToParts(new Date(guess))
                                     .map(x => [x.type, x.value]));
    const shown =
        Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    guess += wanted - shown;
  }
  return Math.floor(guess / 1000);
}
function esc(v = '') {
  return String(v).replace(/[&<>"']/g, c => ({
                                         '&' : '&amp;',
                                         '<' : '&lt;',
                                         '>' : '&gt;',
                                         '"' : '&quot;',
                                         "'" : '&#39;'
                                       }[c]));
}
function belgrade(sec, opts = {}) {
  return new Intl
      .DateTimeFormat('sr-Latn-RS', {timeZone : 'Europe/Belgrade', ...opts})
      .format(new Date(sec * 1000));
}
function money(cents) {
  return new Intl
      .NumberFormat(
          'sr-Latn-RS',
          {style : 'currency', currency : 'RSD', maximumFractionDigits : 2})
      .format(cents / 100);
}
function duration(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
  return `${h} h ${String(m).padStart(2, '0')} min ${String(sec % 60).padStart(2, '0')} s`;
}
function rentalSeconds(r) {
  return r.endedAt ? (r.seconds ?? Math.max(0, r.endedAt - r.startedAt))
                   : Math.max(0, Math.floor(currentServerTime() -
                                            (r.startedAt || r.start)));
}
function rentalAmount(r) {
  const seconds = rentalSeconds(r);
  return r.endedAt ? (r.amount ?? 0)
                   : billedAmount(r.rate, seconds);
}
function reservationWindow(r) {
  if (r.state === 'picked' || r.state === 'active')
    return {
      start : r.actualStart ?? r.start,
      end : r.actualEnd ?? Math.max(r.end, currentServerTime())
    };
  if (r.state === 'completed')
    return {start : r.actualStart ?? r.start, end : r.actualEnd ?? r.end};
  return {start : r.start, end : r.end};
}
function dtInput(d) { return Math.floor(d.getTime() / 1000); }
function uuidV4(cryptoAPI = crypto) {
  if (typeof cryptoAPI.randomUUID === 'function')
    return cryptoAPI.randomUUID();
  const bytes = new Uint8Array(16);
  cryptoAPI.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes ].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${
      hex.slice(16, 20)}-${hex.slice(20)}`;
}
function initials(u) {
  return `${u?.firstName?.[0] || ''}${u?.lastName?.[0] || ''}`.toUpperCase() ||
         'A';
}
function statusLabel(s) {
  return ({
           ready : 'Ispravna',
           maintenance : 'U održavanju',
           disabled : 'Isključena',
           confirmed : 'Potvrđena',
           picked : 'Preuzeta',
           active : 'Aktivna',
           completed : 'Završena',
           missed : 'Propuštena',
           expired : 'Istekla',
           unavailable : 'Nedostupna',
           cancelled : 'Otkazana',
           new : 'Nova',
           resolved : 'Obrađena'
         })[s] ||
         s || '—';
}
function statusPill(s) {
  return `<span class="status ${esc(s)}">${esc(statusLabel(s))}</span>`;
}
function userOf(x) { return x.user || x; }
function fullName(u) {
  return [ u?.firstName, u?.lastName ].filter(Boolean).join(' ') ||
         u?.username || 'Nepoznat korisnik';
}
function person(u) {
  u = userOf(u);
  return `<div class="person"><span class="avatar">${
      esc(initials(
          u))}</span><span><strong>${esc(fullName(u))}</strong><small>${
      esc(u?.username || '')}</small></span></div>`;
}
function equipName(x) {
  return x.equipmentName ||
         state.equipment.find(e => e.id === x.equipmentId)?.name || 'Oprema';
}
function setToast(message, error = false) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.toggle('error-toast', error);
  el.classList.add('show');
  clearTimeout(setToast.timer);
  setToast.timer = setTimeout(() => el.classList.remove('show'), 4200);
}
function showShell() {
  $('#login').hidden = true;
  $('#shell').hidden = false;
}
function clearPrivateData({keepPending = false} = {}) {
  const userId = state.me?.id;
  for (const url of state.imageUrls.values())
    if (url)
      URL.revokeObjectURL(url);
  state.imageUrls.clear();
  state.me = null;
  state.equipment = [];
  state.rentals = [];
  state.issues = [];
  state.calendar = [];
  state.calendarLoaded = false;
  state.serverNow = 0;
  $('#content').replaceChildren();
  if (userId && !keepPending)
    clearOpsForUser(userId);
}
function currentServerTime() {
  if (!state.serverNow) return Math.floor(Date.now() / 1000);
  if (!$('#connection-banner').hidden) return state.serverNow;
  return state.serverNow + Math.floor(Math.max(0, performance.now() - state.serverAt) / 1000);
}
function showConnection(available) {
  $('#connection-banner').hidden = available;
  $('#connection-label').textContent = available ? 'Sistem aktivan' : 'Veza u prekidu';
  $('.live-dot').hidden = !available;
}
function billedAmount(rate, elapsed) {
  const seconds = Math.max(0, Math.floor(elapsed));
  return Number((BigInt(rate || 0) * BigInt(seconds) + 1800n) / 3600n);
}
function validPhone(phone) {
  return /^[+]?[0-9][0-9 -]*[0-9]$/.test(phone) &&
         phone.replace(/\D/g, '').length >= 6 &&
         phone.replace(/\D/g, '').length <= 15;
}
function showLogin(message = '') {
  state.token = '';
  clearPrivateData();
  sessionStorage.removeItem(SESSION);
  showConnection(true);
  if ($('#dialog').open)
    $('#dialog').close();
  $('#dialog-content').replaceChildren();
  $('#shell').hidden = true;
  $('#login').hidden = false;
  $('#login-error').textContent = message;
  $('#login-form').reset();
}
async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.token)
    headers.set('Authorization', `Bearer ${state.token}`);
  if (options.body !== undefined && !(options.body instanceof FormData))
    headers.set('Content-Type', 'application/json');
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers,
      body : options.body === undefined || options.body instanceof FormData
                 ? options.body
                 : JSON.stringify(options.body)
    });
  } catch {
    if (state.token) showConnection(false);
    throw new Error(
        'Nije moguće povezati se sa serverom. Proverite vezu i pokušajte ponovo.');
  }
  if (response.status === 401 && state.token) {
    showLogin('Sesija je istekla. Prijavite se ponovo.');
    throw new Error('Sesija je istekla. Prijavite se ponovo.');
  }
  if (!response.ok) {
    let msg = `Server je vratio grešku (${response.status}).`;
    try {
      const b = await response.json();
      msg = b.error?.message || msg;
    } catch {
    }
    const e = new Error(msg);
    e.status = response.status;
    throw e;
  }
  if (response.status === 204)
    return {};
  const type = response.headers.get('content-type') || '';
  if (!type.includes('application/json'))
    return response;
  const envelope = await response.json();
  if (envelope.now) {
    if (!state.serverNow) state.month = monthStart(new Date(envelope.now * 1000));
    state.serverNow = envelope.now;
    state.serverAt = performance.now();
  }
  return envelope.data;
}
const opsDb = new Promise((resolve, reject) => {
  const req = indexedDB.open('inventar-admin-v1', 1);
  req.onupgradeneeded = () =>
      req.result.createObjectStore('operations', {keyPath : 'id'});
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function opStore(mode, value) {
  const db = await opsDb;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('operations', mode),
          store = tx.objectStore('operations');
    let request;
    if (mode === 'readonly')
      request = store.get(value);
    else if (mode === 'readwrite' && value?.remove)
      request = store.delete(value.id);
    else
      request = store.put(value);
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
  });
}
async function clearOpsForUser(userId) {
  try {
    const db = await opsDb;
    await new Promise((resolve, reject) => {
      const tx = db.transaction('operations', 'readwrite'),
            req = tx.objectStore('operations').openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor)
          return;
        if (cursor.value.userId === userId)
          cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
  }
}
async function recoverPendingOperations(userId) {
  const db = await opsDb,
        pending = await new Promise((resolve, reject) => {
          const tx = db.transaction('operations', 'readonly'),
                req = tx.objectStore('operations').getAll();
          req.onsuccess = () =>
              resolve(req.result.filter(x => x.userId === userId));
          req.onerror = () => reject(req.error);
        });
  let recovered = 0;
  for (const entry of pending) {
    try {
      let result;
      try {
        result = await api(`/operations/${encodeURIComponent(entry.key)}`);
      } catch (e) {
        if (e.status !== 404)
          throw e;
        result = null;
      }
      if (result === null)
        await api(entry.path, {
          method : entry.method,
          body : entry.body,
          headers : {'Idempotency-Key' : entry.key}
        });
      await opStore('readwrite', {id : entry.id, remove : true});
      recovered++;
    } catch (e) {
      if ([ 400, 403, 404, 409, 422 ].includes(e.status))
        await opStore('readwrite', {id : entry.id, remove : true});
      else
        throw e;
    }
  }
  if (recovered)
    setToast(
        `${recovered} prethodno započetih operacija provereno je i sačuvano.`);
}
// IndexedDB keeps a pending body and UUID together without putting photos in
// the small sessionStorage quota.
async function mutate(method, path, body) {
  const signature = `${method} ${path} ${JSON.stringify(body)}`,
        userId = state.me?.id;
  if (!userId)
    throw new Error('Sesija nije aktivna. Prijavite se ponovo.');
  const id = `${userId}:${signature}`;
  let entry = await opStore('readonly', id);
  if (!entry) {
    entry = {id, userId, key : uuidV4(), signature, method, path, body};
    await opStore('readwrite', entry);
  }
  try {
    let result;
    try {
      result = await api(`/operations/${encodeURIComponent(entry.key)}`);
    } catch (e) {
      if (e.status !== 404)
        throw e;
      result = null;
    }
    if (result === null)
      result = await api(
          path, {method, body, headers : {'Idempotency-Key' : entry.key}});
    await opStore('readwrite', {id : entry.id, remove : true});
    return result;
  } catch (e) {
    // Keep the exact payload and key after an ambiguous failure; discard
    // definitive rejection.
    if ([ 400, 401, 403, 404, 409, 422 ].includes(e.status))
      await opStore('readwrite', {id : entry.id, remove : true});
    throw e;
  }
}
async function loadAll({quiet = false} = {}) {
  if (!state.token)
    return;
  try {
    const [me, equipment, rentals, issues] = await Promise.all([
      api('/me'), api('/equipment'), api('/rentals'), api('/admin/issues')
    ]);
    if (!Array.isArray(equipment) || !Array.isArray(rentals) ||
        !Array.isArray(issues))
      throw new Error('Server je vratio neispravne podatke. Pokušajte ponovo.');
    state.me = me;
    state.equipment = equipment;
    state.rentals = rentals;
    state.issues = issues;
    $('#side-user').innerHTML =
        `${esc(fullName(me))}<small>ADMINISTRATOR</small>`;
    $('#top-initial').textContent = initials(me);
    $('#issue-count').textContent =
        issues.filter(x => (x.state || x.status) === 'new').length || '';
    const {from, to} = monthRange(state.month);
    state.calendar = await api(`/admin/calendar?from=${from}&to=${to}`);
    state.calendarLoaded = true;
    showConnection(true);
    render();
    if (!quiet)
      setToast('Podaci su osveženi.');
  } catch (e) {
    showConnection(false);
    if (!state.me)
      $('#content').innerHTML = `<section class="card">${
          empty(
              'Podaci nisu učitani',
              'Veza sa serverom nije potvrđena. Ponovite učitavanje da biste nastavili.',
              '↻')}<div class="form-actions"><button class="button primary" id="retry-load-inline">Pokušaj ponovo</button></div></section>`;
    else
      render();
    if (!quiet)
      setToast(e.message, true);
  }
}
function monthRange(d) {
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  return {from : bgMidnight(y, m, 1), to : bgMidnight(y, m + 1, 1)};
}
function nav(page) {
  state.page = page;
  $$('.nav-item')
      .forEach(b => b.classList.toggle('active', b.dataset.page === page));
  $('#crumb-current').textContent = ({
                                      overview : 'PREGLED',
                                      equipment : 'OPREMA',
                                      rentals : 'IZNAJMLJIVANJA',
                                      calendar : 'KALENDAR',
                                      issues : 'PRIJAVE',
                                      profile : 'PROFIL'
                                    })[page] ||
                                    'PREGLED';
  $('#sidebar')?.classList.remove('open');
  render();
}
function heading(kicker, title, subtitle, action = '') {
  return `<div class="page-heading"><div><div class="eyebrow">${
      esc(kicker)}</div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${
      action ? `<div class="heading-actions">${action}</div>` : ''}</div>`;
}
function empty(title, text, icon = '⌁') {
  return `<div class="empty"><div class="empty-icon" aria-hidden="true">${
      icon}</div><strong>${esc(title)}</strong>${esc(text)}</div>`;
}
function equipmentPhoto(e, className = 'equipment-thumb') {
  const src = state.imageUrls.get(e.photoId);
  return src ? `<img class="${className}" src="${src}" alt="Fotografija: ${
                   esc(e.name)}">`
             : `<button class="${
                   className} placeholder photo-retry" data-load-photo="${
                   esc(e.photoId)}" aria-label="Pokušaj ponovo učitati fotografiju: ${
                   esc(e.name)}">▧</button>`;
}
async function ensurePhoto(id) {
  if (!id || state.imageUrls.has(id))
    return !!state.imageUrls.get(id);
  try {
    const response = await api(`/photos/${encodeURIComponent(id)}`);
    const blob = await response.blob();
    state.imageUrls.set(id, URL.createObjectURL(blob));
    return true;
  } catch {
    state.imageUrls.delete(id);
    return false;
  }
}
async function ensureEquipmentPhotos(list = state.equipment) {
  await Promise.all(list.map(e => ensurePhoto(e.photoId)));
}
function render() {
  if (!state.me)
    return;
  const content = $('#content');
  if (state.page === 'overview')
    content.innerHTML = renderOverview();
  if (state.page === 'equipment') {
    content.innerHTML = renderEquipment();
    ensureEquipmentPhotos().then(() => {
      if (state.page === 'equipment')
        renderEquipmentPhotosOnly();
    });
  }
  if (state.page === 'rentals')
    content.innerHTML = renderRentals();
  if (state.page === 'calendar') {
    content.innerHTML = '<div class="loading">Učitavanje kalendara…</div>';
    loadCalendar().catch(e => {
      showConnection(false);
      content.innerHTML = `<section class="card">${
          empty(
              'Kalendar nije ažuriran', e.message,
              '↻')}<div class="form-actions"><button class="button primary" id="retry-calendar">Pokušaj ponovo</button></div></section>`;
    });
  }
  if (state.page === 'issues') {
    content.innerHTML = renderIssues();
    const ids = state.issues.flatMap(i => i.photoIds || []);
    Promise.all(ids.map(ensurePhoto)).then(() => {
      if (state.page === 'issues')
        renderIssuesPhotosOnly()
    });
  }
  if (state.page === 'profile')
    content.innerHTML = renderProfile();
}
function renderOverview() {
  const active = state.rentals.filter(r => !r.endedAt),
        overdue = active.filter(r => r.overdue || r.end <= currentServerTime());
  const open = state.issues.filter(i => (i.state || i.status) === 'new');
  const ready = state.equipment.filter(e => e.status === 'ready').length;
  const recent =
      [...state.rentals ]
          .sort((a, b) => (b.startedAt || b.start) - (a.startedAt || a.start))
          .slice(0, 6);
  const alerts = [
    ...overdue.map(
        r => ({
          warn : true,
          title : `Kašnjenje · ${equipName(r)}`,
          sub : `${fullName(userOf(r))} · trebalo vratiti ${belgrade(r.end, {
            hour : '2-digit',
            minute : '2-digit',
            day : 'numeric',
            month : 'short'
          })}`
        })),
    ...open.slice(0, 3).map(
        i => ({
          warn : false,
          title : `Nova prijava · ${i.equipmentName || equipName(i)}`,
          sub : `${fullName(userOf(i))} · ${belgrade(i.time || i.at, {
            hour : '2-digit',
            minute : '2-digit',
            day : 'numeric',
            month : 'short'
          })}`
        }))
  ].slice(0, 5);
  return `${
      heading(
          `DANAS · ${esc(belgrade(currentServerTime(), {
                       day : 'numeric',
                       month : 'long',
                       year : 'numeric'
                     })).toUpperCase()}`,
          'Pregled',
          'Pregled stanja opreme, korišćenja i prijava.')}<div class="grid stats"><article class="stat-card"><div class="stat-label">Ukupno primeraka <span class="stat-icon">▦</span></div><div class="stat-value">${
      state.equipment
          .length}</div><div class="stat-foot">u evidenciji inventara</div></article><article class="stat-card"><div class="stat-label">Ispravna oprema <span class="stat-icon">✓</span></div><div class="stat-value">${
      ready}</div><div class="stat-foot">dostupna za rezervaciju</div></article><article class="stat-card"><div class="stat-label">Aktivna iznajmljivanja <span class="stat-icon">↗</span></div><div class="stat-value">${
      active.length}</div><div class="stat-foot">${
      overdue.length
          ? `<span style="color:var(--amber)">${
                overdue.length} sa kašnjenjem</span>`
          : 'trenutno zaduženo'}</div></article><article class="stat-card"><div class="stat-label">Nove prijave <span class="stat-icon">!</span></div><div class="stat-value">${
      open.length}</div><div class="stat-foot">čeka odluku administratora</div></article></div><div class="grid overview-grid"><section class="card"><div class="card-head"><div><h2 class="card-title">Nedavna iznajmljivanja</h2><div class="card-subtitle">Poslednja zaduženja i njihov trenutni status</div></div><button class="link-button" data-page="rentals">Sva iznajmljivanja ↗</button></div>${
      recent.length
          ? `<div class="table-wrap"><table class="table"><thead><tr><th>Korisnik</th><th>Oprema</th><th>Početak</th><th>Status</th></tr></thead><tbody>${
                recent
                    .map(r => `<tr><td>${person(r)}</td><td>${
                             esc(equipName(r))}</td><td class="nowrap">${
                             belgrade(r.startedAt || r.start, {
                               day : 'numeric',
                               month : 'short',
                               hour : '2-digit',
                               minute : '2-digit'
                             })}</td><td>${
                             statusPill(r.endedAt ? 'completed'
                                        : r.overdue ||
                                                r.end <= currentServerTime()
                                            ? 'active'
                                            : 'active')}</td></tr>`)
                    .join('')}</tbody></table></div>`
          : empty(
                'Još nema iznajmljivanja',
                'Kada korisnik preuzme opremu, zapis će se pojaviti ovde.',
                '↗')}</section><section class="card"><div class="card-head"><div><h2 class="card-title">Potrebna pažnja</h2><div class="card-subtitle">Stavke koje čekaju postupanje</div></div></div>${
      alerts.length
          ? `<div class="alert-list">${
                alerts
                    .map(
                        a => `<div class="alert-row"><span class="alert-mark ${
                            a.warn ? 'warn' : ''}">${
                            a.warn
                                ? '↗'
                                : '!'}</span><span class="alert-text"><strong>${
                            esc(a.title)}</strong><small>${
                            esc(a.sub)}</small></span></div>`)
                    .join('')}</div>`
          : empty('Sve je u redu', 'Nema kašnjenja ni novih prijava.',
                  '✓')}</section></div>`;
}
function renderEquipment() {
  const term = state.search.toLocaleLowerCase('sr');
  const items = state.equipment.filter(
      e => `${e.code} ${e.name} ${e.type}`.toLocaleLowerCase('sr').includes(
          term));
  return `${
      heading(
          'INVENTAR', 'Oprema', 'Upravljajte primercima, podacima i cenama.',
          `<button class="button primary" id="add-equipment"><b>＋</b> Dodaj opremu</button>`)}<div class="filters"><input id="equipment-search" type="search" placeholder="Pretraži oznaku, naziv ili tip…" value="${
      esc(state
              .search)}" aria-label="Pretraga opreme"><label>Status <select id="equipment-status"><option value="">Svi statusi</option>${
          [[ 'ready', 'Ispravna' ], [ 'maintenance', 'U održavanju' ],
           [ 'disabled', 'Isključena' ]]
              .map(([ v, l ]) => `<option value="${v}">${l}</option>`)
              .join(
                  '')}</select></label><span class="spacer"></span><span class="muted">${
      items.length} ${
      items.length === 1
          ? 'primerak'
          : 'primeraka'}</span></div><div id="equipment-grid" class="grid catalog">${
      items
          .map(
              e => `<article class="equipment-card" data-status="${
                  e.status}"><div class="photo-slot" data-photo="${
                  esc(e.photoId)}"><div class="equipment-image"></div></div><div class="equipment-info"><div class="eyebrow">${
                  esc(e.code || 'PRIMERAK')} · ${
                  esc(e.type)}</div><h2 class="equipment-title">${
                  esc(e.name)}</h2><div>${
                  statusPill(e.status)}</div><p class="equipment-desc">${
                  esc(e.description ||
                      'Opis nije unet.')}</p><div class="equipment-bottom"><span class="rate">${
                  money(
                      e.rate)}<small> / sat</small></span><div class="card-actions"><button class="button small" data-edit="${
                  esc(e.id)}">Izmeni</button><button class="button small" data-status="${
                  esc(e.id)}">Status</button></div></div></div></article>`)
          .join('') ||
      empty('Nema opreme',
            'Dodajte prvi primerak ili promenite kriterijum pretrage.',
            '▦')}</div>`;
}
function renderEquipmentPhotosOnly() {
  $$('.equipment-card').forEach(card => {
    const slot = $('.photo-slot', card), id = slot?.dataset.photo,
          src = state.imageUrls.get(id);
    if (slot)
      slot.innerHTML =
          src ? `<img class="equipment-image" src="${
                    src}" alt="Fotografija opreme">`
              : `<button class="equipment-image photo-retry" data-load-photo="${
                    esc(id)}" aria-label="Pokušaj ponovo učitati fotografiju">Fotografija nije dostupna · Pokušaj ponovo</button>`;
  });
}
function renderRentals() {
  const term = state.search.toLocaleLowerCase('sr');
  const rows = state.rentals.filter(
      r => `${fullName(userOf(r))} ${userOf(r)?.username} ${equipName(r)}`
               .toLocaleLowerCase('sr')
               .includes(term));
  return `${
      heading(
          'EVIDENCIJA', 'Iznajmljivanja',
          'Pregled svih aktivnih i završenih zaduženja.')}<div class="filters"><input id="rental-search" type="search" placeholder="Korisnik ili oprema…" value="${
      esc(state
              .search)}" aria-label="Pretraga iznajmljivanja"><label>Status <select id="rental-status"><option value="">Svi statusi</option><option value="active">Aktivna</option><option value="overdue">Sa kašnjenjem</option><option value="completed">Završena</option></select></label><span class="spacer"></span><span class="muted">${
      rows.length} zapisa</span></div><section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Korisnik i kontakt</th><th>Oprema</th><th>Preuzeto</th><th>Planirano do</th><th>Trajanje / iznos</th><th>Status</th><th></th></tr></thead><tbody id="rentals-rows">${
      rows.map(r => rentalRow(r)).join('') ||
      `<tr><td colspan="7">${
          empty('Nema iznajmljivanja', 'Za ovaj izbor nema zapisa.',
                '↗')}</td></tr>`}</tbody></table></div></section>`;
}
function rentalRow(r) {
  const u = userOf(r), started = r.startedAt || r.start,
        late = !r.endedAt && (r.overdue || r.end <= currentServerTime());
  return `<tr><td><div>${person(u)}</div><div class="reservation-detail">${
      u?.phone
          ? `<a class="contact" href="tel:${esc(u.phone)}">${esc(u.phone)}</a>`
          : ''}${
      u?.email ? ` · <a class="contact" href="mailto:${esc(u.email)}">${
                     esc(u.email)}</a>`
               : ''}</div></td><td>${
      esc(equipName(r))}</td><td class="nowrap">${belgrade(started, {
    day : 'numeric',
    month : 'short',
    hour : '2-digit',
    minute : '2-digit'
  })}</td><td class="nowrap">${belgrade(r.end, {
    day : 'numeric',
    month : 'short',
    hour : '2-digit',
    minute : '2-digit'
  })}</td><td><span class="mono" data-live-seconds="${
      r.endedAt ? '' : started}">${
      duration(rentalSeconds(
          r))}</span><div class="reservation-detail" data-live-amount="${
      r.endedAt ? '' : started}" data-rate="${r.rate}">${
      money(rentalAmount(r))}</div></td><td>${
      statusPill(r.endedAt ? 'completed' : 'active')}<div data-live-late="${
      r.endedAt
          ? ''
          : r.end}" class="reservation-detail" style="color:var(--amber)">${
      late ? 'Kašnjenje'
           : ''}</div></td><td><button class="button small" data-rental="${
      esc(r.id)}">Detalji</button></td></tr>`;
}
function renderProfile() {
  const u = state.me;
  return `${
      heading(
          'NALOG', 'Moj profil',
          'Lični i kontakt podaci administratorskog naloga.')}<div class="grid profile-grid"><section class="card"><div class="card-head"><div><h2 class="card-title">Lični podaci</h2><div class="card-subtitle">Podaci za kontakt su dostupni administratorima.</div></div></div><form id="profile-form"><div class="form-grid"><label>Ime <span class="required">*</span><input name="firstName" required maxlength="80" value="${
      esc(u.firstName)}"></label><label>Prezime <span class="required">*</span><input name="lastName" required maxlength="80" value="${
      esc(u.lastName)}"></label><label>Telefon <span class="required">*</span><input name="phone" type="tel" required autocomplete="tel" value="${
      esc(u.phone)}" placeholder="+381 64 123 4567"></label><label>Email adresa <span class="required">*</span><input name="email" type="email" required autocomplete="email" value="${
      esc(u.email)}"></label><label>Korisničko ime<input class="readonly-field" readonly value="${
      esc(u.username)}"></label><label>Uloga<input class="readonly-field" readonly value="Administrator"></label></div><div class="form-actions"><button class="button primary" type="submit">Sačuvaj izmene</button></div></form></section><section class="card"><div class="card-head"><div><h2 class="card-title">Promena lozinke</h2><div class="card-subtitle">Izaberite novu lozinku koju ne koristite drugde.</div></div></div><form id="password-form" class="stack"><label>Trenutna lozinka<input name="oldPassword" type="password" required autocomplete="current-password"></label><label>Nova lozinka<input name="newPassword" type="password" required minlength="8" autocomplete="new-password"><span class="form-hint">Najmanje 8 znakova.</span></label><label>Ponovite novu lozinku<input name="confirmation" type="password" required minlength="8" autocomplete="new-password"></label><div class="form-actions"><button class="button primary" type="submit">Promeni lozinku</button></div></form></section></div>`;
}

function renderCalendar() {
  const cal = $('#calendar-grid');
  if (!cal)
    return;
  const y = state.month.getUTCFullYear(), m = state.month.getUTCMonth() + 1,
        first = new Date(Date.UTC(y, m - 1, 1, 12)),
        offset = (first.getUTCDay() + 6) % 7,
        start = new Date(Date.UTC(y, m - 1, 1 - offset, 12)),
        weekdays = [ 'PON', 'UTO', 'SRE', 'ČET', 'PET', 'SUB', 'NED' ],
        visible = state.calendarEquipment
                      ? state.calendar.filter(r => r.equipmentId ===
                                                   state.calendarEquipment)
                      : state.calendar;
  cal.innerHTML =
      weekdays.map(x => `<div class="cal-weekday">${x}</div>`).join('') +
      Array
          .from(
              {length : 42},
              (_, idx) => {
                const d = new Date(start.getTime() + idx * 86400000),
                      key = `${d.getUTCFullYear()}-${
                          String(d.getUTCMonth() + 1).padStart(2, '0')}-${
                          String(d.getUTCDate()).padStart(2, '0')}`,
                      dayStart =
                          bgMidnight(d.getUTCFullYear(), d.getUTCMonth() + 1,
                                     d.getUTCDate()),
                      dayEnd =
                          bgMidnight(d.getUTCFullYear(), d.getUTCMonth() + 1,
                                     d.getUTCDate() + 1),
                      list = visible
                                 .filter(r => {
                                   const w = reservationWindow(r);
                                   return w.start < dayEnd && w.end > dayStart;
                                 })
                                 .sort((a, b) => reservationWindow(a).start -
                                                 reservationWindow(b).start),
                      isToday = key === bgKey(currentServerTime());
                return `<div class="cal-day ${
                    d.getUTCMonth() + 1 !== m
                        ? 'outside'
                        : ''} ${isToday ? 'today' : ''}" data-day="${
                    key}" tabindex="0" role="button" aria-label="${key}, ${
                    list.length} rezervacija"><span class="day-number">${
                    d.getUTCDate()}</span>${
                    list.slice(0, 3)
                        .map(r => {
                          const w = reservationWindow(r),
                                late = r.overdue || r.overdueBlocked ||
                                       (r.state === 'picked' &&
                                        currentServerTime() >= r.end);
                          return `<div class="cal-event ${
                              late ? 'overdue' : ''} ${
                                  ['cancelled', 'missed', 'unavailable']
                                          .includes(r.state)
                                      ? 'cancelled'
                                      : ''}" title="${esc(equipName(r))} · ${
                              esc(fullName(
                                  userOf(r)))} · ${statusLabel(r.state)}">${
                              w.start < dayStart ? '↳ '
                                                 : ''}${esc(equipName(r))} · ${
                              w.start >= dayStart
                                  ? belgrade(
                                        w.start,
                                        {hour : '2-digit', minute : '2-digit'})
                                  : 'zaduženo'}${
                              w.end > dayEnd ? ' ↗' : ''}</div>`;
                        })
                        .join('')}${
                    list.length > 3 ? `<div class="cal-event">+ ${
                                          list.length - 3} još</div>`
                                    : ''}</div>`;
              })
          .join('');
  $('#calendar-month').textContent =
      new Intl
          .DateTimeFormat(
              'sr-Latn-RS',
              {timeZone : 'Europe/Belgrade', month : 'long', year : 'numeric'})
          .format(state.month);
  const todayKey = bgKey(currentServerTime()),
        [ ty, tm, td ] = todayKey.split('-').map(Number),
        todayStart = bgMidnight(ty, tm, td),
        todayEnd = bgMidnight(ty, tm, td + 1),
        dayList = visible
                      .filter(r => {
                        const w = reservationWindow(r);
                        return w.start < todayEnd && w.end > todayStart;
                      })
                      .sort((a, b) => reservationWindow(a).start -
                                      reservationWindow(b).start);
  $('#today-list').innerHTML =
      dayList.length
          ? dayList
                .map(r => {
                  const w = reservationWindow(r);
                  return `<div class="reservation-row"><div class="reservation-time">${
                      belgrade(w.start,
                               {hour : '2-digit',
                                minute : '2-digit'})} — ${belgrade(w.end, {
                    hour : '2-digit',
                    minute : '2-digit'
                  })}</div><div class="reservation-name">${
                      esc(equipName(r))}</div><div class="reservation-detail">${
                      esc(fullName(
                          userOf(r)))} · ${statusLabel(r.state)} · planirano ${
                      belgrade(r.start,
                               {hour : '2-digit', minute : '2-digit'})}–${
                      belgrade(r.end, {hour : '2-digit', minute : '2-digit'})}${
                      r.overdueBlocked || r.overdue ||
                              (r.state === 'picked' &&
                               currentServerTime() >= r.end)
                          ? '<br><b style="color:var(--amber)">Kašnjenje ili blokada rezervacije</b>'
                          : ''}${
                      r.actualStart
                          ? `<br>Stvarno preuzeto: ${belgrade(r.actualStart, {
                              day : 'numeric',
                              month : 'short',
                              hour : '2-digit',
                              minute : '2-digit'
                            })}`
                          : ''}${
                      r.actualEnd
                          ? `<br>Stvarno vraćeno: ${belgrade(r.actualEnd, {
                              day : 'numeric',
                              month : 'short',
                              hour : '2-digit',
                              minute : '2-digit'
                            })}`
                          : ''}<br>${
                      userOf(r)?.phone ? `<a class="contact" href="tel:${
                                             esc(userOf(r).phone)}">${
                                             esc(userOf(r).phone)}</a>`
                                       : ''} ${
                      userOf(r)?.email ? `<a class="contact" href="mailto:${
                                             esc(userOf(r).email)}">${
                                             esc(userOf(r).email)}</a>`
                                       : ''}</div></div>`;
                })
                .join('')
          : empty('Nema rezervacija danas',
                  'Rezervacije za današnji dan pojaviće se ovde.', '▦');
}
async function loadCalendar() {
  const {from, to} = monthRange(state.month),
               qs = new URLSearchParams({from : String(from), to : String(to)});
  if (state.calendarEquipment)
    qs.set('equipmentId', state.calendarEquipment);
  state.calendar = await api(`/admin/calendar?${qs}`);
  state.calendarLoaded = true;
  renderCalendarPage();
}
function renderCalendarStatuses() {
  const host = $('#calendar-statuses');
  if (!host)
    return;
  const items =
      state.calendarEquipment
          ? state.equipment.filter(e => e.id === state.calendarEquipment)
          : state.equipment;
  host.innerHTML =
      items.length
          ? items
                .map(e => {
                  const count =
                      state.calendar.filter(r => r.equipmentId === e.id).length;
                  return `<div class="calendar-status-item"><div><strong>${
                      esc(e.name)}</strong><small>${
                      esc(e.code || e.type)}</small></div><div>${
                      statusPill(e.status)}<small>${
                      count} rezervacija / zauzetosti u periodu</small></div></div>`;
                })
                .join('')
          : empty('Nema primeraka', 'Inventar trenutno nema opremu.', '▦');
}
function renderCalendarPage() {
  $('#content').innerHTML = `${
      heading(
          'RASPORED', 'Kalendar rezervacija',
          'Zauzetost, statusi i kontakt podaci u izabranom periodu.')}<section class="card"><div class="card-head calendar-head"><div class="calendar-toolbar"><button class="icon-button" id="prev-month" aria-label="Prethodni mesec">‹</button><strong id="calendar-month" class="calendar-month"></strong><button class="icon-button" id="next-month" aria-label="Sledeći mesec">›</button><button class="button small" id="today-button">Danas</button></div><label class="muted" style="font-size:11px">Oprema <select id="calendar-equipment" class="field"><option value="">Sva oprema</option>${
      state.equipment
          .map(e => `<option value="${esc(e.id)}" ${
                   e.id === state.calendarEquipment
                       ? 'selected'
                       : ''}>${esc(e.name)} · ${esc(e.code || '')}</option>`)
          .join(
              '')}</select></label></div><div id="calendar-grid" class="calendar-grid" aria-label="Kalendar mesečnih rezervacija"></div><div class="legend"><span><i></i>Rezervacija / zauzetost</span><span><i class="amber"></i>Kašnjenje ili blokirana rezervacija</span></div><div class="section-gap"><div class="card-head"><div><h2 class="card-title">Administrativni status opreme</h2><div class="card-subtitle">Trenutno stanje primeraka nezavisno od kalendarske zauzetosti.</div></div></div><div id="calendar-statuses" class="calendar-statuses"></div></div></section><div class="calendar-layout section-gap"><div></div><section class="card"><div class="card-head"><div><h2 class="card-title">Današnje rezervacije</h2><div class="card-subtitle">Detalji i kontakt za danas</div></div></div><div id="today-list"></div></section></div>`;
  renderCalendar();
  renderCalendarStatuses();
}
function renderIssues() {
  const term = state.search.toLocaleLowerCase('sr');
  const list =
      state.issues.filter(i => `${i.equipmentName || equipName(i)} ${
                                   i.description} ${fullName(userOf(i))}`
                                   .toLocaleLowerCase('sr')
                                   .includes(term));
  return `${
      heading(
          'PODRŠKA', 'Prijave problema',
          'Pregled dokaza, kontakt korisnika i evidentiranje odluke.')}<div class="filters"><input id="issue-search" type="search" placeholder="Pretraži prijavu…" value="${
      esc(state
              .search)}" aria-label="Pretraga prijava"><label>Status <select id="issue-status"><option value="">Sve prijave</option><option value="new">Nove</option><option value="resolved">Obrađene</option></select></label><span class="spacer"></span><span class="muted">${
      list.length} prijava</span></div><div id="issue-grid" class="grid issue-grid">${
      list.map(i => issueCard(i)).join('') ||
      empty('Nema prijava',
            'Prijave koje korisnici pošalju biće prikazane ovde.', '!')}</div>`;
}
function issueCard(i) {
  const u = userOf(i), when = i.time || i.at;
  return `<article class="card issue-card"><div class="issue-body"><div class="card-head"><div><div class="eyebrow">${
      esc(i.equipmentName || equipName(i))} · ${belgrade(when, {
    day : 'numeric',
    month : 'short',
    year : 'numeric',
    hour : '2-digit',
    minute : '2-digit'
  })}</div><h2 class="card-title" style="margin-top:8px">${
      esc(fullName(u))}</h2></div>${
      statusPill(i.state || i.status)}</div><div class="issue-description">${
      esc(i.description)}</div><div class="issue-evidence">${
      (i.photoIds || [])
          .map(id => {
            const src = state.imageUrls.get(id);
            return src ? `<img class="evidence-thumb" src="${
                             src}" data-image="${
                             src}" tabindex="0" role="button" aria-label="Otvori fotografiju" alt="Dokaz uz prijavu" loading="lazy">`
                       : `<button class="evidence-thumb photo-retry" data-load-photo="${
                             esc(id)}" aria-label="Fotografija nije dostupna, pokušaj ponovo">↻</button>`
          })
          .join('') ||
      '<span class="muted">Nema fotografija</span>'}</div><div class="reservation-detail">${
      u?.phone
          ? `<a class="contact" href="tel:${esc(u.phone)}">${esc(u.phone)}</a>`
          : ''} ${
      u?.email ? `· <a class="contact" href="mailto:${esc(u.email)}">${
                     esc(u.email)}</a>`
               : ''}</div>${
      i.decision
          ? `<div class="impact-list"><b>Odluka: ${
                esc(statusLabel(i.decision.status))}</b><br>${
                esc(i.decision.reason)}<br><span class="muted">${
                esc(fullName(i.decision.admin))} · ${belgrade(i.decision.time, {
              day : 'numeric',
              month : 'short',
              hour : '2-digit',
              minute : '2-digit'
            })}</span></div>`
          : ''}</div><div class="issue-footer"><span class="muted">${
      i.rentalId ? 'Iznajmljivanje povezano'
                 : 'Bez povezanog iznajmljivanja'}</span>${
      i.rentalId
          ? `<button class="button small" data-open-rental="${
                esc(i.rentalId)}">Otvori povezano iznajmljivanje</button>`
          : ''}${
      (i.state || i.status) === 'new'
          ? `<button class="button small primary" data-decide="${
                esc(i.id)}">Evidentiraj odluku</button>`
          : '<span class="muted">Odluka evidentirana</span>'}</div></article>`;
}
function renderIssuesPhotosOnly() {
  $('#issue-grid').innerHTML =
      state.issues
          .filter(i => `${i.equipmentName || equipName(i)} ${i.description} ${
                           fullName(userOf(i))}`
                           .toLocaleLowerCase('sr')
                           .includes(state.search.toLocaleLowerCase('sr')))
          .map(issueCard)
          .join('') ||
      empty('Nema prijava', 'Nema prijava za ovaj filter.', '!');
}
function renderRentalPhotos() {
  const holder = $('#rental-photos'), ids = state.openRental?.photoIds || [];
  if (!holder)
    return;
  holder.innerHTML =
      ids.length
          ? ids.map(
                   id =>
                       state.imageUrls.get(id)
                           ? `<img class="dialog-photo" src="${
                                 state.imageUrls.get(
                                     id)}" alt="Fotografija opreme pri vraćanju" data-image="${
                                 state.imageUrls.get(
                                     id)}" tabindex="0" role="button" aria-label="Otvori fotografiju">`
                           : `<button class="dialog-photo photo-retry" data-load-photo="${
                                 esc(id)}" aria-label="Fotografija nije dostupna, pokušaj ponovo">↻</button>`)
                .join('')
          : empty('Nema fotografija',
                  'Zapis nema priložene fotografije vraćanja.', '▧');
}
async function retryPhoto(id) {
  const ok = await ensurePhoto(id);
  if (!ok) {
    setToast('Fotografija nije mogla da se preuzme. Pokušajte ponovo.', true);
    return;
  }
  if (state.page === 'equipment')
    renderEquipmentPhotosOnly();
  if (state.page === 'issues')
    renderIssuesPhotosOnly();
  renderRentalPhotos();
  for (const button of $$('#dialog [data-load-photo]'))
    if (button.dataset.loadPhoto === id && button.closest('.issue-evidence'))
      button.outerHTML = `<img class="evidence-thumb" src="${
          state.imageUrls.get(id)}" data-image="${
          state.imageUrls.get(
              id)}" tabindex="0" role="button" aria-label="Otvori fotografiju" alt="Dokaz uz prijavu">`;
}

function showDialog(html) {
  $('#dialog-content').innerHTML = html;
  if (!$('#dialog').open)
    $('#dialog').showModal();
}
function closeDialog() {
  clearInterval(state.detailTimer);
  state.detailTimer = null;
  state.openRental = null;
  $('#dialog').close();
}
function inputFileToImage(file) {
  return new Promise((resolve, reject) => {
    if (!file)
      return reject(new Error('Izaberite fotografiju.'));
    if (!['image/jpeg', 'image/png'].includes(file.type))
      return reject(new Error('Dozvoljeni su JPEG i PNG formati.'));
    if (file.size > 2 * 1024 * 1024)
      return reject(new Error('Fotografija mora biti manja od 2 MiB.'));
    const reader = new FileReader();
    reader.onerror = () =>
        reject(new Error('Fotografija ne može da se pročita.'));
    reader.onload = () => {
      const im = new Image();
      im.onerror = () =>
          reject(new Error('Datoteka nije ispravna fotografija.'));
      im.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * scale);
        c.height = Math.round(im.height * scale);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        resolve({
          mime : 'image/jpeg',
          base64 : c.toDataURL('image/jpeg', .84).split(',')[1]
        });
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
function equipmentForm(e = null) {
  showDialog(`<div class="eyebrow">INVENTAR · ${
      e ? 'IZMENA' : 'NOVI PRIMERAK'}</div><h2>${
      e ? 'Izmena opreme' : 'Dodaj opremu'}</h2><p>${
      e ? 'Ažurirajte podatke primerka. Promena cene važi za buduće rezervacije.'
        : 'Unesite podatke fizičkog primerka i dodajte fotografiju.'}</p><form id="equipment-form"><div class="form-grid">${
      e ? ''
        : `<label>Jedinstvena oznaka <span class="required">*</span><input name="code" required maxlength="40" placeholder="CAM-004"></label>`}<label>Naziv <span class="required">*</span><input name="name" required maxlength="120" value="${
      esc(e?.name ||
          '')}"></label><label>Tip <span class="required">*</span><input name="type" required maxlength="80" value="${
      esc(e?.type ||
          '')}" placeholder="Kamera"></label><label>Satnica (RSD) <span class="required">*</span><input name="rate" type="number" min="0.01" step="0.01" required value="${
      e ? esc((e.rate / 100).toFixed(2)) : ''}"></label>${
      e ? ''
        : `<label>Status <span class="required">*</span><select name="status"><option value="ready">Ispravna</option><option value="maintenance">U održavanju</option><option value="disabled">Privremeno isključena</option></select></label>`}<label class="span2">Opis <span class="required">*</span><textarea name="description" required maxlength="1500">${
      esc(e?.description ||
          '')}</textarea></label><label class="span2">Fotografija ${
      e ? '(opciono)'
        : '*'}<input name="photo" type="file" accept="image/jpeg,image/png" ${
      e ? ''
        : 'required'}><span class="form-hint">JPEG ili PNG, najviše 2 MiB. Slika se priprema u pregledaču pre slanja.</span></label></div><p id="form-error" class="error" role="alert"></p><div class="form-actions"><button type="button" class="button" data-close-dialog>Otkaži</button><button class="button primary" type="submit">${
      e ? 'Sačuvaj izmene' : 'Dodaj primerak'}</button></div></form>`);
}
async function submitEquipment(form, e = null) {
  const fd = new FormData(form), rate = Number(fd.get('rate'));
  if (!Number.isFinite(rate) || rate <= 0)
    throw new Error('Unesite ispravnu pozitivnu satnicu.');
  let photo;
  const file = fd.get('photo');
  if (file?.size)
    photo = await inputFileToImage(file);
  const body = e ? {
    name : fd.get('name').trim(),
    type : fd.get('type').trim(),
    description : fd.get('description').trim(),
    rate : Math.round(rate * 100),
    version : e.version,
    ...(photo ? {photo} : {})
  }
                 : {
                     code : fd.get('code').trim(),
                     name : fd.get('name').trim(),
                     type : fd.get('type').trim(),
                     description : fd.get('description').trim(),
                     rate : Math.round(rate * 100),
                     status : fd.get('status'),
                     photo
                   };
  return mutate(e ? 'PATCH' : 'POST',
                e ? `/equipment/${encodeURIComponent(e.id)}` : '/equipment',
                body);
}
async function statusFlow(e) {
  showDialog(`<div class="eyebrow">PROMENA STATUSA</div><h2>${
      esc(e.name)}</h2><p>Izaberite novi status i navedite razlog. Server će zatim prikazati rezervacije i aktivna iznajmljivanja na koja promena utiče.</p><form id="status-preview-form" class="stack"><label>Novi status<select name="status" required><option value="ready" ${
      e.status === 'ready' ? 'selected'
                           : ''}>Ispravna</option><option value="maintenance" ${
      e.status === 'maintenance'
          ? 'selected'
          : ''}>U održavanju</option><option value="disabled" ${
      e.status === 'disabled'
          ? 'selected'
          : ''}>Privremeno isključena</option></select></label><label>Razlog promene<input name="reason" required maxlength="500" placeholder="Navedite razlog odluke"></label><p id="form-error" class="error" role="alert"></p><div class="form-actions"><button class="button" type="button" data-close-dialog>Otkaži</button><button class="button primary" type="submit">Prikaži posledice</button></div></form>`);
  $('#dialog-content').dataset.equipmentId = e.id;
}
async function showImpact(e, status, reason, issue = null) {
  const path = issue ? `/admin/issues/${encodeURIComponent(issue.id)}/decision`
                     : `/equipment/${encodeURIComponent(e.id)}/impact`;
  let impact;
  if (issue) { // The issue decision uses the same equipment impact preview
               // contract.
    impact = await api(`/equipment/${encodeURIComponent(e.id)}/impact`,
                       {method : 'POST', body : {status}});
  } else
    impact = await api(path, {method : 'POST', body : {status}});
  const affected = impact.affected || [], active = impact.active || [];
  showDialog(`<div class="eyebrow">POTVRDA POSLEDICA</div><h2>${
      issue ? 'Odluka o prijavi'
            : `Promena statusa · ${esc(e.name)}`}</h2><p>Novi status: <b>${
      esc(statusLabel(
          status))}</b>. Pregled prikazuje trenutno važeće posledice. Potvrđivanjem prihvatate obradu rezervacija i upoznatost sa aktivnim iznajmljivanjima.</p><div class="impact-list"><b>${
      affected.length} rezervacija biće pogođeno</b>${
      affected.length
          ? `<ul>${
                affected
                    .map(r => `<li>${esc(fullName(userOf(r)))} · ${
                             belgrade(r.start, {
                               day : 'numeric',
                               month : 'short',
                               hour : '2-digit',
                               minute : '2-digit'
                             })}–${belgrade(r.end, {
                           hour : '2-digit',
                           minute : '2-digit'
                         })} · ${statusLabel(r.state || r.status)}</li>`)
                    .join('')}</ul>`
          : '<p>Nema potvrđenih rezervacija za otkazivanje.</p>'}<b>${
      active.length} aktivnih iznajmljivanja</b>${
      active.length
          ? `<ul>${
                active
                    .map(r => `<li>${esc(fullName(userOf(r)))} · ${
                             esc(equipName(
                                 r))} · početak ${belgrade(r.startedAt, {
                           day : 'numeric',
                           month : 'short',
                           hour : '2-digit',
                           minute : '2-digit'
                         })}${r.overdue ? ' · KAŠNJENJE' : ''}</li>`)
                    .join(
                        '')}</ul><p>Aktivno iznajmljivanje ostaje otvoreno; korisnik i dalje može da evidentira vraćanje.</p>`
          : ''}</div><form id="impact-confirm"><input type="hidden" name="status" value="${
      esc(status)}"><input type="hidden" name="reason" value="${
      esc(reason)}"><input type="hidden" name="token" value="${
      esc(impact
              .token)}"><p id="form-error" class="error" role="alert"></p><div class="form-actions"><button type="button" class="button" data-close-dialog>Odustani</button><button class="button primary" type="submit">Potvrdi promenu</button></div></form>`);
  $('#impact-confirm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const b = new FormData(ev.currentTarget);
    const submit = $('button[type=submit]', ev.currentTarget);
    submit.disabled = true;
    try {
      if (issue)
        await mutate('POST',
                     `/admin/issues/${encodeURIComponent(issue.id)}/decision`, {
                       status : b.get('status'),
                       reason : b.get('reason'),
                       token : b.get('token')
                     });
      else
        await mutate('POST', `/equipment/${encodeURIComponent(e.id)}/status`, {
          status : b.get('status'),
          reason : b.get('reason'),
          token : b.get('token')
        });
      closeDialog();
      setToast(issue ? 'Odluka je sačuvana.'
                     : 'Status i posledice su sačuvani.');
      await loadAll({quiet : true});
    } catch (err) {
      const error = $('#form-error');
      if (error)
        error.textContent =
            err.status === 409
                ? 'Podaci o posledicama su se promenili. Ponovo pregledajte posledice pre potvrde.'
                : err.message;
      submit.disabled = false;
      if (err.status === 409)
        setTimeout(() => showImpact(e, status, reason, issue), 650);
    }
  });
}

async function openRental(r) {
  state.openRental = r;
  const u = userOf(r), started = r.startedAt || r.start,
        seconds = rentalSeconds(r), amount = rentalAmount(r);
  showDialog(`<div class="eyebrow">DETALJI ZADUŽENJA</div><h2>${
      esc(equipName(
          r))}</h2><div class="detail-grid"><div class="detail-item"><small>Korisnik</small><strong>${
      esc(fullName(u))} · ${
      esc(u.username ||
          '')}</strong></div><div class="detail-item"><small>Kontakt</small><strong>${
      u.phone
          ? `<a class="contact" href="tel:${esc(u.phone)}">${esc(u.phone)}</a>`
          : ''}${
      u.email
          ? `<br><a class="contact" href="mailto:${esc(u.email)}">${
                esc(u.email)}</a>`
          : ''}</strong></div><div class="detail-item"><small>Stvarni početak</small><strong>${
      belgrade(started, {
        day : 'numeric',
        month : 'long',
        year : 'numeric',
        hour : '2-digit',
        minute : '2-digit',
        second : '2-digit'
      })}</strong></div><div class="detail-item"><small>Planirani završetak</small><strong>${
      belgrade(r.end, {
        day : 'numeric',
        month : 'long',
        year : 'numeric',
        hour : '2-digit',
        minute : '2-digit'
      })}</strong></div><div class="detail-item"><small>Stvarni završetak</small><strong>${
      r.endedAt
          ? belgrade(r.endedAt, {
              day : 'numeric',
              month : 'long',
              year : 'numeric',
              hour : '2-digit',
              minute : '2-digit',
              second : '2-digit'
            })
          : 'Još nije vraćeno'}</strong></div><div class="detail-item"><small>Trajanje i obračun</small><strong><span id="rental-detail-seconds">${
      duration(seconds)}</span> · <span id="rental-detail-amount">${
      money(
          amount)}</span></strong></div><div class="detail-item"><small>Satnica</small><strong>${
      money(
          r.rate)} / sat</strong></div><div class="detail-item"><small>Status</small><strong id="rental-detail-status">${
      r.overdue || (!r.endedAt && r.end <= currentServerTime()) ? 'Kašnjenje · '
                                                               : ''}${
      r.endedAt
          ? 'Završeno'
          : 'Aktivno'}</strong></div></div><h3 class="card-title">Fotografije vraćanja</h3><div class="dialog-photos" id="rental-photos"><span class="muted">Učitavanje fotografija…</span></div>`);
  await Promise.all((r.photoIds || []).map(ensurePhoto));
  renderRentalPhotos();
  if (!r.endedAt)
    state.detailTimer = setInterval(() => {
      const s = $('#rental-detail-seconds'), a = $('#rental-detail-amount'),
            status = $('#rental-detail-status');
      if (!s || !a || !status) {
        clearInterval(state.detailTimer);
        return;
      }
      const secondsNow = Math.max(0, Math.floor(currentServerTime() - started));
      s.textContent = duration(secondsNow);
      a.textContent = money(billedAmount(r.rate, secondsNow));
      status.textContent = r.overdue || currentServerTime() >= r.end
                               ? 'Kašnjenje · Aktivno'
                               : 'Aktivno';
    }, 1000);
}
function decideIssue(i) {
  const equipment = state.equipment.find(e => e.id === i.equipmentId);
  if (!equipment)
    return setToast('Primerak opreme nije pronađen. Osvežite podatke.', true);
  showDialog(`<div class="eyebrow">PRIJAVA · ${
      esc(i.equipmentName ||
          equipment
              .name)}</div><h2>Evidentiraj odluku</h2><p>Odluka i razlog ostaju trajno povezani sa prijavom. Promena statusa opreme traži pregled posledica.</p><form id="decision-form" class="stack"><label>Postupanje<select name="status" required><option value="ready">Oprema ostaje ispravna</option><option value="maintenance">Poslati na održavanje</option><option value="disabled">Privremeno isključiti iz sistema</option></select></label><label>Obrazloženje <span class="required">*</span><textarea name="reason" required minlength="3" maxlength="1000" placeholder="Opišite proveru i razlog odluke…"></textarea></label><p id="form-error" class="error" role="alert"></p><div class="form-actions"><button type="button" class="button" data-close-dialog>Otkaži</button><button class="button primary" type="submit">Nastavi na pregled posledica</button></div></form>`);
  $('#dialog-content').dataset.issueId = i.id;
}

$('#login-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const form = ev.currentTarget, fd = new FormData(form),
        button = $('button[type=submit]', form);
  button.disabled = true;
  $('#login-error').textContent = '';
  try {
    const data = await api('/login', {
      method : 'POST',
      body : {
        username : fd.get('username').trim(),
        password : fd.get('password'),
        role : 'admin'
      }
    });
    if (data.user?.role !== 'admin')
      throw new Error('Ovaj nalog nema administratorska ovlašćenja.');
    state.token = data.token;
    state.me = data.user;
    sessionStorage.setItem(SESSION, data.token);
    showShell();
    $('#content').innerHTML =
        '<div class="loading">Provera prethodnih operacija…</div>';
    try {
      await recoverPendingOperations(data.user.id);
    } catch (e) {
      setToast(`Provera sačuvanih operacija nije uspela: ${e.message}`, true);
    }
    await loadAll({quiet : true});
  } catch (e) {
    $('#login-error').textContent = e.message;
  } finally {
    button.disabled = false;
  }
});
$('#logout').addEventListener('click', async () => {
  if (!confirm('Odjaviti se sa administratorskog naloga?'))
    return;
  const token = state.token;
  const userId = state.me?.id;
  showLogin();
  if (userId)
    clearOpsForUser(userId);
  try {
    if (token) {
      const r = await fetch(`${API}/logout`, {
        method : 'POST',
        headers : {
          Authorization : `Bearer ${token}`,
          'Content-Type' : 'application/json'
        },
        body : '{}',
        keepalive : true
      });
      if (!r.ok)
        setToast('Lokalna sesija je zatvorena. Server nije potvrdio odjavu.',
                 true);
      else
        setToast('Odjavljeni ste.');
    } else
      setToast('Odjavljeni ste.');
  } catch {
    setToast('Lokalna sesija je zatvorena. Potvrda servera nije dostupna.',
             true);
  }
});
$('#retry-load').addEventListener('click', () => loadAll());
$('#content').addEventListener('click', async ev => {
  const target = ev.target instanceof Element ? ev.target : null;
  if (!target)
    return;
  const linked = target.closest('[data-open-rental]');
  if (linked) {
    const r = state.rentals.find(x => x.id === linked.dataset.openRental);
    if (r)
      await openRental(r);
    else
      setToast('Povezano iznajmljivanje nije pronađeno u evidenciji.', true);
    return;
  }
  const retry = target.closest('[data-load-photo]');
  if (retry) {
    await retryPhoto(retry.dataset.loadPhoto);
    return;
  }
  if (target.closest('#retry-load-inline')) {
    await loadAll();
    return;
  }
  if (target.closest('#retry-calendar')) {
    try {
      await loadCalendar();
    } catch (e) {
      setToast(e.message, true);
    }
    return;
  }
  if (target.closest('#add-equipment')) {
    equipmentForm();
    return;
  }
  const edit = target.closest('[data-edit]');
  if (edit) {
    const e = state.equipment.find(x => x.id === edit.dataset.edit);
    if (e) {
      equipmentForm(e);
      $('#equipment-form').dataset.edit = e.id;
    }
    return;
  }
  const status = target.closest('[data-status]');
  if (status) {
    const e = state.equipment.find(x => x.id === status.dataset.status);
    if (e)
      statusFlow(e);
    return;
  }
  const rent = target.closest('[data-rental]');
  if (rent) {
    const r = state.rentals.find(x => x.id === rent.dataset.rental);
    if (r)
      await openRental(r);
    return;
  }
  const decide = target.closest('[data-decide]');
  if (decide) {
    const i = state.issues.find(x => x.id === decide.dataset.decide);
    if (i)
      decideIssue(i);
    return;
  }
  const detail = target.closest('[data-issue-detail]');
  if (detail) {
    const i = state.issues.find(x => x.id === detail.dataset.issueDetail);
    if (i)
      showDialog(issueCard(i));
    return;
  }
  const img = target.closest('[data-image]');
  if (img) {
    showDialog(`<img src="${
        img.dataset
            .image}" alt="Fotografija" style="max-width:100%;display:block;margin:auto">`);
    return;
  }
  const month = target.closest('#prev-month,#next-month,#today-button');
  if (month) {
    if (month.id === 'prev-month')
      state.month = new Date(Date.UTC(state.month.getUTCFullYear(),
                                      state.month.getUTCMonth() - 1, 1, 12));
    else if (month.id === 'next-month')
      state.month = new Date(Date.UTC(state.month.getUTCFullYear(),
                                      state.month.getUTCMonth() + 1, 1, 12));
    else
      state.month = monthStart(new Date(currentServerTime() * 1000));
    try {
      await loadCalendar();
    } catch (e) {
      setToast(e.message, true);
    }
    return;
  }
  const day = target.closest('.cal-day');
  if (day) {
    const [y, m, d] = day.dataset.day.split('-').map(Number),
                 from = bgMidnight(y, m, d), to = bgMidnight(y, m, d + 1),
                 rows = state.calendar
                            .filter(x => {
                              const w = reservationWindow(x);
                              return w.start < to && w.end > from;
                            })
                            .sort((a, b) => reservationWindow(a).start -
                                            reservationWindow(b).start);
    showDialog(`<div class="eyebrow">${belgrade(from, {
      day : 'numeric',
      month : 'long',
      year : 'numeric'
    })}</div><h2>Rezervacije i zauzetost</h2>${
        rows.length
            ? rows.map(x => {
                    const w = reservationWindow(x);
                    return `<div class="reservation-row"><b>${
                        esc(equipName(
                            x))}</b><div class="reservation-detail">Zauzetost: ${
                        belgrade(w.start, {
                          day : 'numeric',
                          month : 'short',
                          hour : '2-digit',
                          minute : '2-digit'
                        })}–${belgrade(w.end, {
                      day : 'numeric',
                      month : 'short',
                      hour : '2-digit',
                      minute : '2-digit'
                    })}<br>Termin: ${belgrade(x.start, {
                      day : 'numeric',
                      month : 'short',
                      hour : '2-digit',
                      minute : '2-digit'
                    })}–${belgrade(x.end, {
                      day : 'numeric',
                      month : 'short',
                      hour : '2-digit',
                      minute : '2-digit'
                    })} · ${esc(fullName(userOf(x)))} · ${
                        statusLabel(x.state)}${
                        x.overdueBlocked || x.overdue ||
                                (x.state === 'picked' &&
                                 currentServerTime() > x.end)
                            ? ' · Kašnjenje / blokada'
                            : ''}${
                        x.actualStart
                            ? `<br>Stvarno preuzeto: ${belgrade(x.actualStart, {
                                day : 'numeric',
                                month : 'short',
                                hour : '2-digit',
                                minute : '2-digit'
                              })}`
                            : ''}${
                        x.actualEnd
                            ? `<br>Stvarno vraćeno: ${belgrade(x.actualEnd, {
                                day : 'numeric',
                                month : 'short',
                                hour : '2-digit',
                                minute : '2-digit'
                              })}`
                            : ''}<br>${
                        userOf(x)?.phone ? `<a class="contact" href="tel:${
                                               esc(userOf(x).phone)}">${
                                               esc(userOf(x).phone)}</a>`
                                         : ''} ${
                        userOf(x)?.email ? `<a class="contact" href="mailto:${
                                               esc(userOf(x).email)}">${
                                               esc(userOf(x).email)}</a>`
                                         : ''}</div></div>`
                  })
                  .join('')
            : empty('Nema rezervacija', 'Za ovaj dan nisu pronađeni zapisi.',
                    '▦')}`);
  }
});
$('#content').addEventListener('keydown', ev => {
  if ((ev.key === 'Enter' || ev.key === ' ') &&
      (ev.target.matches('.cal-day') || ev.target.matches('[data-image]'))) {
    ev.preventDefault();
    ev.target.click();
  }
});
$('#content').addEventListener('input', ev => {
  const id = ev.target.id;
  if (!['equipment-search', 'rental-search', 'issue-search'].includes(id))
    return;
  state.search = ev.target.value;
  const start = ev.target.selectionStart, end = ev.target.selectionEnd;
  render();
  const again = $(`#${id}`);
  if (again) {
    again.focus();
    again.setSelectionRange(start, end);
  }
});
$('#content').addEventListener('change', async ev => {
  if (ev.target.id === 'equipment-status') {
    const value = ev.target.value;
    $$('.equipment-card')
        .forEach(card => card.hidden =
                     !!value && card.dataset.status !== value);
    return;
  }
  if (ev.target.id === 'rental-status') {
    const value = ev.target.value;
    const rows = state.rentals.filter(
        r => `${fullName(userOf(r))} ${userOf(r)?.username} ${equipName(r)}`
                 .toLocaleLowerCase('sr')
                 .includes(state.search.toLocaleLowerCase('sr')));
    $$('#rentals-rows tr').forEach((tr, i) => {
      const r = rows[i];
      tr.hidden = !!value &&
                  !(value === 'active' && !r?.endedAt && !r?.overdue) &&
                  !(value === 'overdue' && !r?.endedAt && r?.overdue) &&
                  !(value === 'completed' && !!r?.endedAt);
    });
    return;
  }
  if (ev.target.id === 'issue-status') {
    const value = ev.target.value,
          rows = state.issues.filter(
              i => `${i.equipmentName || equipName(i)} ${i.description} ${
                       fullName(userOf(i))}`
                       .toLocaleLowerCase('sr')
                       .includes(state.search.toLocaleLowerCase('sr')));
    $$('.issue-card')
        .forEach((card, i) => card.hidden =
                     !!value && (rows[i]?.state || rows[i]?.status) !== value);
    return;
  }
  if (ev.target.id === 'calendar-equipment') {
    state.calendarEquipment = ev.target.value;
    try {
      await loadCalendar();
    } catch (e) {
      setToast(e.message, true);
    }
  }
});
$('#content').addEventListener('submit', async ev => {
  const form = ev.target;
  if (form.id !== 'profile-form' && form.id !== 'password-form')
    return;
  ev.preventDefault();
  if (form.id === 'profile-form') {
    const fd = new FormData(form), body = {
      firstName : fd.get('firstName').trim(),
      lastName : fd.get('lastName').trim(),
      phone : fd.get('phone').trim(),
      email : fd.get('email').trim()
    };
    if (!validPhone(body.phone)) {
      setToast(
          'Telefon mora imati 6 do 15 cifara, uz opcione razmake i crtice.',
          true);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
      setToast('Email adresa nije ispravna.', true);
      return;
    }
    try {
      state.me = await mutate('PATCH', '/me', body);
      setToast('Lični podaci su sačuvani.');
      render();
    } catch (e) {
      setToast(e.message, true);
    }
    return;
  }
  const fd = new FormData(form), oldPassword = fd.get('oldPassword'),
        newPassword = fd.get('newPassword'),
        confirmation = fd.get('confirmation');
  if (newPassword !== confirmation) {
    setToast('Nove lozinke se ne poklapaju.', true);
    return;
  }
  if (newPassword === oldPassword) {
    setToast('Nova lozinka mora biti različita od postojeće.', true);
    return;
  }
  try {
    await api(
        '/password',
        {method : 'POST', body : {oldPassword, newPassword, confirmation}});
    form.reset();
    setToast('Lozinka je promenjena.');
  } catch (e) {
    setToast(e.message, true);
  }
});
$('#dialog').addEventListener('click', ev => {
  const target = ev.target instanceof Element ? ev.target : null;
  if (!target)
    return;
  if (target.closest('[data-close-dialog]')) {
    closeDialog();
    return;
  }
  const retry = target.closest('[data-load-photo]');
  if (retry) {
    retryPhoto(retry.dataset.loadPhoto);
    return;
  }
  const linked = target.closest('[data-open-rental]');
  if (linked) {
    const r = state.rentals.find(x => x.id === linked.dataset.openRental);
    if (r)
      openRental(r);
    else
      setToast('Povezano iznajmljivanje nije pronađeno u evidenciji.', true);
    return;
  }
  const img = target.closest('[data-image]');
  if (img) {
    showDialog(`<img src="${
        img.dataset
            .image}" alt="Fotografija" style="max-width:100%;display:block;margin:auto">`);
  }
});
$('#dialog').addEventListener('close', () => {
  clearInterval(state.detailTimer);
  state.detailTimer = null;
  state.openRental = null;
});
$('#dialog').addEventListener('keydown', ev => {
  if ((ev.key === 'Enter' || ev.key === ' ') &&
      ev.target.matches('[data-image]')) {
    ev.preventDefault();
    ev.target.click();
  }
});
$('#dialog').addEventListener('submit', async ev => {
  const form = ev.target;
  if (form.id === 'equipment-form') {
    ev.preventDefault();
    const button = $('button[type=submit]', form);
    button.disabled = true;
    try {
      await submitEquipment(
          form, state.equipment.find(e => e.id === form.dataset.edit) || null);
      closeDialog();
      setToast(form.dataset.edit ? 'Izmene opreme su sačuvane.'
                                 : 'Primerak je dodat u inventar.');
      await loadAll({quiet : true});
    } catch (e) {
      const err = $('#form-error');
      if (err)
        err.textContent = e.message;
      button.disabled = false;
    }
    return;
  }
  if (form.id === 'status-preview-form') {
    ev.preventDefault();
    const fd = new FormData(form),
          equipment = state.equipment.find(
              e => e.id === $('#dialog-content').dataset.equipmentId);
    try {
      await showImpact(equipment, fd.get('status'), fd.get('reason').trim());
    } catch (e) {
      const error = $('#form-error');
      if (error)
        error.textContent = e.message;
    }
    return;
  }
  if (form.id === 'decision-form') {
    ev.preventDefault();
    const fd = new FormData(form),
          issue = state.issues.find(i => i.id ===
                                         $('#dialog-content').dataset.issueId),
          equipment = state.equipment.find(e => e.id === issue?.equipmentId);
    try {
      await showImpact(equipment, fd.get('status'), fd.get('reason').trim(),
                       issue);
    } catch (e) {
      const error = $('#form-error');
      if (error)
        error.textContent = e.message;
    }
  }
});
$('#shell').addEventListener('click', ev => {
  const target = ev.target instanceof Element ? ev.target : null;
  if (!target)
    return;
  const page = target.closest('[data-page]');
  if (page) {
    nav(page.dataset.page);
    return;
  }
  if (target.closest('#menu-toggle')) {
    const open = $('#sidebar').classList.toggle('open');
    $('#menu-toggle').setAttribute('aria-expanded', String(open));
  }
});
$('#shell').addEventListener('keydown', ev => {
  if (ev.key === 'Escape')
    $('#sidebar').classList.remove('open');
});
setInterval(() => {
  const now = currentServerTime();
  $$('[data-live-seconds]').forEach(el => {
    const start = Number(el.dataset.liveSeconds);
    if (start)
      el.textContent = duration(now - start);
  });
  $$('[data-live-amount]').forEach(el => {
    const start = Number(el.dataset.liveAmount), rate = Number(el.dataset.rate);
    if (start)
      el.textContent =
          money(billedAmount(rate, now - start));
  });
  $$('[data-live-late]').forEach(el => {
    const end = Number(el.dataset.liveLate);
    if (end)
      el.textContent = now >= end ? 'Kašnjenje' : '';
  });
}, 1000);
async function bootstrap() {
  showShell();
  $('#content').innerHTML = '<div class="loading">Provera sesije…</div>';
  try {
    state.me = await api('/me');
    if (state.me.role !== 'admin') {
      showLogin('Ovaj nalog nema administratorska ovlašćenja.');
      return;
    }
    try {
      await recoverPendingOperations(state.me.id);
    } catch (e) {
      setToast(`Provera sačuvanih operacija nije uspela: ${e.message}`, true);
    }
    await loadAll({quiet : true});
  } catch (e) {
    if (state.token) {
      showConnection(false);
      $('#content').innerHTML = `<section class="card">${
          empty(
              'Sesija se ne može proveriti',
              e.message || 'Server trenutno nije dostupan. Pokušajte ponovo.',
              '↻')}<div class="form-actions"><button class="button primary" id="retry-load-inline">Pokušaj ponovo</button></div></section>`;
    }
  }
}
if (state.token)
  bootstrap();
else
  showLogin();
