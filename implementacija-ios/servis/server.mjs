import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual
} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import http from 'node:http';
import {dirname, extname, join, normalize, resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';

import {prepareDecoder} from './slike.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const DEFAULT_DB = resolve(ROOT, 'podaci/inventar.sqlite');
const STATUSES = new Set([ 'ready', 'maintenance', 'disabled' ]);
const MAX_BODY = 9 * 1024 * 1024;

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const bad =
    (m, status = 400,
     code = 'invalid_request') => { throw new HttpError(status, code, m); };
const requireFields = (o, fields) => {
  if (!o || Array.isArray(o) || typeof o !== 'object')
    bad('Telo zahteva mora biti JSON objekat.');
  const actual = Object.keys(o).sort(), expected = [...fields ].sort();
  if (actual.length !== expected.length ||
      actual.some((v, i) => v !== expected[i]))
    bad('Telo zahteva sadrži nedostajuća ili nedozvoljena polja.');
};
const str = (v, label, max = 200) => {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max)
    bad(`Polje „${label}” nije ispravno.`);
  return v.trim();
};
const sec = v => Number.isSafeInteger(v) && v >= 0;
const rateValid = v => Number.isSafeInteger(v) && v > 0;
const hashPassword = password => {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
};
const checkPassword = (password, stored) => {
  const [salt, expected] = String(stored).split(':');
  if (!salt || !expected)
    return false;
  const actual = scryptSync(password, salt, 64),
        exp = Buffer.from(expected, 'hex');
  return exp.length === actual.length && timingSafeEqual(exp, actual);
};
function price(rate, seconds) {
  const total = (BigInt(rate) * BigInt(seconds) + 1800n) / 3600n;
  if (total > BigInt(Number.MAX_SAFE_INTEGER))
    bad('Iznos prevazilazi podržan opseg.', 422, 'amount_out_of_range');
  return Number(total);
}
const money = (rate, start, end) => price(rate, Math.max(0, end - start));
const digest = x => createHash('sha256').update(x).digest('hex');
const canonical = value =>
    Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
    : value && typeof value === 'object'
        ? `{${
              Object.keys(value)
                  .sort()
                  .map(k => `${JSON.stringify(k)}:${canonical(value[k])}`)
                  .join(',')}}`
        : JSON.stringify(value);
const safeJson = raw => {
  try {
    return JSON.parse(raw);
  } catch {
    bad('Telo zahteva nije ispravan JSON.');
  }
};

function schema(db) {
  db.exec(
      `PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, role TEXT NOT NULL, first_name TEXT NOT NULL, last_name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, password TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS equipment(id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, description TEXT NOT NULL, rate INTEGER NOT NULL, status TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, photo_id TEXT NOT NULL, status_reason TEXT, status_at INTEGER, status_by TEXT);
    CREATE TABLE IF NOT EXISTS equipment_status_history(id TEXT PRIMARY KEY, equipment_id TEXT NOT NULL REFERENCES equipment(id), status TEXT NOT NULL, reason TEXT, at INTEGER NOT NULL, admin_id TEXT NOT NULL REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, kind TEXT NOT NULL, owner_id TEXT, equipment_id TEXT, rental_id TEXT, issue_id TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS reservations(id TEXT PRIMARY KEY, equipment_id TEXT NOT NULL REFERENCES equipment(id), user_id TEXT NOT NULL REFERENCES users(id), start INTEGER NOT NULL, end INTEGER NOT NULL, rate INTEGER NOT NULL, state TEXT NOT NULL, reason TEXT, overdue_blocked INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS rentals(id TEXT PRIMARY KEY, reservation_id TEXT UNIQUE NOT NULL REFERENCES reservations(id), equipment_id TEXT NOT NULL REFERENCES equipment(id), user_id TEXT NOT NULL REFERENCES users(id), start INTEGER NOT NULL, end INTEGER NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER, rate INTEGER NOT NULL, seconds INTEGER, amount INTEGER, overdue INTEGER NOT NULL DEFAULT 0);
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_rental ON rentals(equipment_id) WHERE ended_at IS NULL;
    CREATE TABLE IF NOT EXISTS rental_photos(rental_id TEXT NOT NULL REFERENCES rentals(id), photo_id TEXT NOT NULL REFERENCES photos(id), PRIMARY KEY(rental_id,photo_id));
    CREATE TABLE IF NOT EXISTS issues(id TEXT PRIMARY KEY, equipment_id TEXT NOT NULL REFERENCES equipment(id), user_id TEXT NOT NULL REFERENCES users(id), rental_id TEXT REFERENCES rentals(id), description TEXT NOT NULL, created_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'new', decision_status TEXT, decision_reason TEXT, decision_time INTEGER, decision_admin TEXT REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS issue_photos(issue_id TEXT NOT NULL REFERENCES issues(id), photo_id TEXT NOT NULL REFERENCES photos(id), PRIMARY KEY(issue_id,photo_id));
    CREATE TABLE IF NOT EXISTS notices(id TEXT PRIMARY KEY, rental_id TEXT NOT NULL REFERENCES rentals(id), user_id TEXT NOT NULL REFERENCES users(id), equipment_name TEXT NOT NULL, kind TEXT NOT NULL, time INTEGER NOT NULL, amount INTEGER, UNIQUE(rental_id,kind));
    CREATE TABLE IF NOT EXISTS idempotency(user_id TEXT NOT NULL REFERENCES users(id), key TEXT NOT NULL, signature TEXT NOT NULL, status INTEGER NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(user_id,key));`);
  seed(db);
}

function seed(db) {
  const users = [
    [
      'ana', 'user', 'Ana', 'Petrović', '+381 60 123 4567', 'ana@example.com',
      'Demo1234!'
    ],
    [
      'marko', 'user', 'Marko', 'Jovanović', '+381 63 234 5678',
      'marko@example.com', 'Demo1234!'
    ],
    [
      'admin', 'admin', 'Administrator', 'PKI', '+381 11 123 4567',
      'admin@example.com', 'Admin1234!'
    ]
  ];
  db.exec('BEGIN IMMEDIATE');
  try {
    if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
      db.exec('COMMIT');
      return;
    }
    const insert = db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)');
    for (const [username, role, first, last, phone, email, password] of users)
      insert.run(randomUUID(), username, role, first, last, phone, email,
                 hashPassword(password));
    const samples = [ 'camera', 'microphone', 'laptop', 'projector' ];
    const items = [
      [
        'CAM-01', 'Canon EOS 80D', 'Kamera', 'Digitalna kamera za snimanje nastave.',
        12000
      ],
      [
        'MIC-01', 'Shure SM58', 'Mikrofon',
        'Dinamički mikrofon za govor i snimanje.', 1800
      ],
      [
        'LAP-01', 'ThinkPad L390', 'Računar', 'Prenosni računar za rad na projektu.',
        9000
      ],
      [
        'PROJ-01', 'Epson EX3280', 'Projektor',
        'Projektor za učionicu i prezentacije.', 2500
      ]
    ];
    const putPhoto = db.prepare('INSERT INTO photos VALUES(?,?,?,?,?,?,?,?,?)');
    const putEquipment = db.prepare(
        'INSERT INTO equipment(id,code,name,type,description,rate,status,version,photo_id) VALUES(?,?,?,?,?,?,?,1,?)');
    for (let i = 0; i < items.length; i++) {
      const [code, name, type, description, rate] = items[i],
                                            file = resolve(ROOT, 'resursi',
                                                           `${samples[i]}.jpg`);
      if (!existsSync(file))
        throw new Error('Nedostaje početna fotografija ' + samples[i] + '.jpg');
      const id = randomUUID(), photoId = randomUUID(),
            photo = readFileSync(file);
      putPhoto.run(photoId, 'image/jpeg', photo, 'catalog', null, id, null,
                   null, 0);
      putEquipment.run(id, code, name, type, description, rate, 'ready',
                       photoId);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const userView = r => ({
  id : r.id,
  username : r.username,
  role : r.role,
  firstName : r.first_name,
  lastName : r.last_name,
  phone : r.phone,
  email : r.email
});
function equipmentView(db, r) {
  return {
    id : r.id,
    code : r.code,
    name : r.name,
    type : r.type,
    description : r.description,
    rate : r.rate,
    status : r.status,
    photoId : r.photo_id,
    version : r.version
  };
}
function reservationView(db, r, admin = false, now = 0) {
  const e =
      db.prepare('SELECT name FROM equipment WHERE id=?').get(r.equipment_id);
  const blocker = r.state === 'confirmed' && db.prepare(
    'SELECT 1 FROM rentals WHERE equipment_id=? AND ended_at IS NULL AND end<=? AND reservation_id<>?'
  ).get(r.equipment_id, now, r.id);
  const out = {
    id : r.id,
    equipmentId : r.equipment_id,
    equipmentName : e?.name ?? '',
    start : r.start,
    end : r.end,
    rate : r.rate,
    state : r.state,
    reason : r.reason,
    overdueBlocked : !!r.overdue_blocked || !!blocker
  };
  if (admin)
    out.user =
        userView(db.prepare('SELECT * FROM users WHERE id=?').get(r.user_id));
  return out;
}
function rentalView(db, r, admin = false, now = 0) {
  const e =
      db.prepare('SELECT name FROM equipment WHERE id=?').get(r.equipment_id);
  const seconds =
      r.ended_at == null ? Math.max(0, now - r.started_at) : r.seconds;
  const out = {
    id : r.id,
    reservationId : r.reservation_id,
    equipmentId : r.equipment_id,
    equipmentName : e?.name ?? '',
    start : r.start,
    end : r.end,
    startedAt : r.started_at,
    endedAt : r.ended_at,
    rate : r.rate,
    seconds,
    amount : r.ended_at == null ? money(r.rate, r.started_at, now) : r.amount,
    overdue : r.ended_at == null && now >= r.end,
    photoIds :
        db.prepare(
              'SELECT photo_id FROM rental_photos WHERE rental_id=? ORDER BY rowid')
            .all(r.id)
            .map(x => x.photo_id)
  };
  if (admin)
    out.user =
        userView(db.prepare('SELECT * FROM users WHERE id=?').get(r.user_id));
  return out;
}
function expire(db, now) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
          `UPDATE reservations SET overdue_blocked=CASE WHEN EXISTS(SELECT 1 FROM rentals x WHERE x.equipment_id=reservations.equipment_id AND x.ended_at IS NULL AND x.started_at<reservations.end) THEN 1 ELSE 0 END, state=CASE WHEN EXISTS(SELECT 1 FROM rentals x WHERE x.equipment_id=reservations.equipment_id AND x.ended_at IS NULL AND x.started_at<reservations.end) THEN 'unavailable' ELSE 'missed' END, reason=CASE WHEN EXISTS(SELECT 1 FROM rentals x WHERE x.equipment_id=reservations.equipment_id AND x.ended_at IS NULL AND x.started_at<reservations.end) THEN 'Prethodno iznajmljivanje nije vraćeno na vreme.' ELSE 'Oprema nije preuzeta u rezervisanom terminu.' END WHERE state='confirmed' AND end<=?`)
        .run(now);
    db.prepare('UPDATE rentals SET overdue=1 WHERE ended_at IS NULL AND end<=?')
        .run(now);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
class IdempotencyReplay extends Error {
  constructor(saved) {
    super('idempotency replay');
    this.saved = saved;
  }
}
function transaction(db, fn, operation = null) {
  db.exec('BEGIN IMMEDIATE');
  try {
    if (operation) {
      operation.checkSession();
      const saved =
          db.prepare('SELECT * FROM idempotency WHERE user_id=? AND key=?')
              .get(operation.userId, operation.key);
      if (saved) {
        if (saved.signature !== operation.signature)
          throw new HttpError(
              409, 'idempotency_conflict',
              'Idempotency-Key je već upotrebljen za drugačiji zahtev.');
        throw new IdempotencyReplay(saved);
      }
    }
    const result = fn();
    if (operation) {
      const payload = {now : operation.now(), data : result};
      db.prepare('INSERT INTO idempotency VALUES(?,?,?,?,?,?)')
          .run(operation.userId, operation.key, operation.signature,
               operation.status, JSON.stringify(payload), payload.now);
      operation.savedPayload = payload;
    }
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

async function photoInput(value, decoder) {
  if (!value || typeof value !== 'object' ||
      !['image/jpeg', 'image/png'].includes(value.mime) ||
      typeof value.base64 !== 'string')
    bad('Fotografija mora biti JPEG ili PNG.', 422, 'invalid_photo');
  const b64 = value.base64.replace(/^data:image\/(?:jpeg|png);base64,/, '');
  if (!b64 || b64.length > Math.ceil(2 * 1024 * 1024 * 4 / 3) + 8 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(b64))
    bad('Fotografija mora imati najviše 2 MiB.', 422, 'invalid_photo');
  let bytes;
  try {
    bytes = await decoder({mime : value.mime, base64 : b64});
  } catch (e) {
    bad(e?.message || 'Fotografija nije ispravna.', 422, 'invalid_photo');
  }
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 ||
      bytes.length > 2 * 1024 * 1024)
    bad('Fotografija mora biti ispravna i imati najviše 2 MiB.', 422,
        'invalid_photo');
  return {mime : value.mime, bytes};
}

function validatePhoneEmail(phone, email) {
  if (!/^[+]?[0-9][0-9 -]*[0-9]$/.test(phone) ||
      phone.replace(/\D/g, '').length < 6 ||
      phone.replace(/\D/g, '').length > 15)
    bad('Telefon mora imati 6 do 15 cifara.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    bad('Email adresa nije ispravna.');
}

export function createApp(
    {dbPath = DEFAULT_DB, now = () => Math.floor(Date.now() / 1000)} = {}) {
  mkdirSync(dirname(resolve(dbPath)), {recursive: true, mode: 0o700});
  const db = new DatabaseSync(resolve(dbPath));
  schema(db);
  let decodePhoto;
  const decoder = async arg => {
    if (!decodePhoto)
      ({decodePhoto} = await import('./slike.mjs'));
    return decodePhoto(arg);
  };
  const send = (res, status, payload, headers = {}) => {
    if (res._operation?.savedPayload && status < 400)
      payload = res._operation.savedPayload;
    const body = Buffer.from(JSON.stringify(payload));
    res.writeHead(status, {
      'content-type' : 'application/json; charset=utf-8',
      'content-length' : body.length,
      'cache-control' : 'no-store',
      ...headers
    });
    res.end(body);
  };
  const getUser = req => {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
    if (!token)
      bad('Prijava je potrebna.', 401, 'unauthorized');
    const row =
        db.prepare(
              'SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.created_at>?')
            .get(digest(token), now() - 7 * 86400);
    if (!row)
      bad('Sesija je istekla ili nije važeća.', 401, 'unauthorized');
    return row;
  };
  const role = (u, wanted) => {
    if (u.role !== wanted)
      bad('Nemate ovlašćenje za ovu radnju.', 403, 'forbidden');
  };
  const bodyFor = async req => {
    if (Object.hasOwn(req, '_parsedBody'))
      return req._parsedBody;
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > MAX_BODY)
        bad('Zahtev je prevelik.', 413, 'payload_too_large');
      chunks.push(c);
    }
    return safeJson(Buffer.concat(chunks).toString('utf8'));
  };
  const photoRows = (photos, kind, owner, equip, rental, issue, at) =>
      photos.map(p => {
        const id = randomUUID();
        db.prepare('INSERT INTO photos VALUES(?,?,?,?,?,?,?,?,?)')
            .run(id, p.mime, p.bytes, kind, owner, equip, rental, issue, at);
        return id;
      });
  const refreshImpact = (equipmentId, status, at) => {
    const affected =
        status === 'ready'
            ? []
            : db.prepare(
                    `SELECT * FROM reservations WHERE equipment_id=? AND state='confirmed' AND end>? ORDER BY start,id`)
                  .all(equipmentId, at);
    const active =
        db.prepare(
              `SELECT * FROM rentals WHERE equipment_id=? AND ended_at IS NULL ORDER BY started_at,id`)
            .all(equipmentId);
    return {affected, active};
  };
  const impactView = (equip, status, groups, at) => {
    const affected = groups.affected.map(r => reservationView(db, r, true, at));
    const active = groups.active.map(r => rentalView(db, r, true, at));
    const token = digest(JSON.stringify([
      equip.id, equip.version, status, affected.map(x => x.id),
      active.map(x => x.id)
    ]));
    return {version : equip.version, status, affected, active, token};
  };

  const server = http.createServer(async (req, res) => {
    let path;
    try {
      const url = new URL(req.url, 'http://localhost');
      path = decodeURIComponent(url.pathname);
      if (!path.startsWith('/api/'))
        return serveStatic(path, res);
      if (req.method === 'POST' && path === '/api/login') {
        const b = await bodyFor(req);
        requireFields(b, [ 'username', 'password', 'role' ]);
        const row = db.prepare('SELECT * FROM users WHERE username=?')
                        .get(String(b.username));
        if (!row || !checkPassword(String(b.password), row.password) ||
            row.role !== b.role)
          bad('Prijava nije uspela.', 401, 'unauthorized');
        const token = randomBytes(32).toString('base64url'), at = now();
        db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token), row.id, at);
        return send(res, 200, {now : at, data : {token, user : userView(row)}});
      }
      const user = getUser(req);
      if ((req.method === 'POST' || req.method === 'PATCH') &&
          path !== '/api/logout' && path !== '/api/password' &&
          !/^\/api\/equipment\/[^/]+\/impact$/.test(path)) {
        const key = req.headers['idempotency-key'];
        if (typeof key !== 'string' ||
            !/^\{?[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\}?$/i
                 .test(key))
          bad('Zahtev mora sadržati ispravan Idempotency-Key.', 400,
              'invalid_idempotency_key');
        const b = await bodyFor(req);
        req._parsedBody = b;
        getUser(req);
        const signature = digest(`${req.method}\n${path}\n${canonical(b)}`),
              existing =
                  db.prepare(
                        'SELECT * FROM idempotency WHERE user_id=? AND key=?')
                      .get(user.id, key);
        if (existing) {
          if (existing.signature !== signature)
            bad('Idempotency-Key je već upotrebljen za drugačiji zahtev.', 409,
                'idempotency_conflict');
          const saved = JSON.parse(existing.body);
          return send(res, existing.status, saved);
        }
        const created =
            [ '/api/reservations', '/api/issues', '/api/equipment' ].includes(
                path) ||
            /^\/api\/reservations\/[^/]+\/pickup$/.test(path);
        res._operation = {
          userId : user.id,
          key,
          signature,
          checkSession: () => getUser(req),
          now,
          status : created ? 201 : 200
        };
      }
      if (req.method === 'POST' && path === '/api/logout') {
        db.prepare('DELETE FROM sessions WHERE token=?')
            .run(digest(/^Bearer (.+)$/.exec(req.headers.authorization)[1]));
        return send(res, 200, {now : now(), data : {}});
      }
      if (req.method === 'POST' && path === '/api/password') {
        const b = await bodyFor(req);
        requireFields(b, [ 'oldPassword', 'newPassword', 'confirmation' ]);
        const proof = getUser(req).password;
        if (typeof b.oldPassword !== 'string' || !checkPassword(b.oldPassword, proof))
          bad('Postojeća lozinka nije ispravna.', 403, 'invalid_password');
        if (typeof b.newPassword !== 'string' || b.newPassword.length < 8 ||
            b.newPassword === b.oldPassword || b.newPassword !== b.confirmation)
          bad('Nova lozinka mora imati najmanje osam znakova i oba unosa moraju se podudarati.');
        const at = now();
        const updated = db.prepare('UPDATE users SET password=? WHERE id=? AND password=?')
            .run(hashPassword(b.newPassword), user.id, proof);
        if (!updated.changes) bad('Postojeća lozinka se u međuvremenu promenila.', 403, 'invalid_password');
        return send(res, 200, {now : at, data : {}});
      }
      if (req.method === 'GET' && path === '/api/me')
        return send(res, 200, {now : now(), data : userView(user)});
      if (req.method === 'PATCH' && path === '/api/me') {
        const b = await bodyFor(req);
        requireFields(b, [ 'firstName', 'lastName', 'phone', 'email' ]);
        const first = str(b.firstName, 'ime', 100),
              last = str(b.lastName, 'prezime', 100),
              phone = str(b.phone, 'telefon', MAX_BODY),
              email = str(b.email, 'email', 200);
        validatePhoneEmail(phone, email);
        const profile = transaction(db, () => {
          db.prepare('UPDATE users SET first_name=?,last_name=?,phone=?,email=? WHERE id=?')
            .run(first, last, phone, email, user.id);
          return userView(db.prepare('SELECT * FROM users WHERE id=?').get(user.id));
        }, res._operation);
        return send(res, 200, {now: now(), data: profile});
      }
      if (req.method === 'GET' && path === '/api/equipment')
        return send(res, 200, {
          now : now(),
          data : db.prepare('SELECT * FROM equipment ORDER BY code')
                     .all()
                     .map(r => equipmentView(db, r))
        });
      let m = path.match(/^\/api\/equipment\/([^/]+)$/);
      if (req.method === 'GET' && m) {
        const r = db.prepare('SELECT * FROM equipment WHERE id=?').get(m[1]);
        if (!r)
          bad('Oprema nije pronađena.', 404, 'not_found');
        return send(res, 200, {now : now(), data : equipmentView(db, r)});
      }
      m = path.match(/^\/api\/equipment\/([^/]+)\/calendar$/);
      if (req.method === 'GET' && m) {
        const equip =
            db.prepare('SELECT * FROM equipment WHERE id=?').get(m[1]);
        if (!equip)
          bad('Oprema nije pronađena.', 404, 'not_found');
        const from = Number(url.searchParams.get('from')),
              to = Number(url.searchParams.get('to'));
        if (!url.searchParams.get('from') || !url.searchParams.get('to') || !sec(from) || !sec(to) || to <= from)
          bad('Period kalendara nije ispravan.');
        const at = now();
        expire(db, at);
        const active =
                db.prepare(
                      'SELECT * FROM rentals WHERE equipment_id=? AND ended_at IS NULL')
                    .get(equip.id);
        const slots = [];
        for (
            const r of db
                .prepare(
                    `SELECT * FROM reservations WHERE equipment_id=? AND state='confirmed' AND start<? AND end>?`)
                .all(equip.id, to, from))
          slots.push({start : r.start, end : r.end, kind : 'reserved'});
        if (active && active.started_at < to && Math.max(active.end, at + 1) > from)
          slots.push({
            start : active.started_at,
            end : Math.max(active.end, at + 1),
            kind : 'active'
          });
        return send(res, 200, {
          now : at,
          data : {
            status : equip.status,
            overdue : !!active && at >= active.end,
            slots : slots.sort((a, b) => a.start - b.start)
          }
        });
      }
      if (req.method === 'POST' && path === '/api/reservations') {
        role(user, 'user');
        const b = await bodyFor(req);
        requireFields(b, [ 'equipmentId', 'start', 'end', 'rate' ]);
        const equipmentId = str(b.equipmentId, 'oprema'),
              start = b.start, end = b.end,
              rate = b.rate;
        if (!sec(start) || !sec(end) || end <= start || start % 60 !== 0 ||
            end % 60 !== 0 || !rateValid(rate))
          bad('Termin ili satnica nisu ispravni.');
        const at = now();
        expire(db, at);
        const out = transaction(db, () => {
          const fresh = now();
          const e =
              db.prepare('SELECT * FROM equipment WHERE id=?').get(equipmentId);
          if (!e)
            bad('Oprema nije pronađena.', 404, 'not_found');
          if (e.status !== 'ready')
            bad('Oprema trenutno nije dostupna.', 409, 'conflict');
          if (start < fresh)
            bad('Početak rezervacije ne može biti u prošlosti.');
          if (rate !== e.rate)
            bad('Satnica se promenila; osvežite podatke.', 409, 'conflict');
          const active =
              db.prepare(
                    'SELECT * FROM rentals WHERE equipment_id=? AND ended_at IS NULL')
                  .get(e.id);
          const overlap =
              db.prepare(
                    `SELECT 1 FROM reservations WHERE equipment_id=? AND state IN ('confirmed','picked') AND start<? AND end>? LIMIT 1`)
                  .get(e.id, end, start);
          const activeBlocks =
              !!active && (fresh >= active.end ||
                           (active.started_at < end && active.end > start));
          if (activeBlocks || overlap)
            bad('Izabrani termin se preklapa sa zauzetošću.', 409, 'conflict');
          const id = randomUUID();
          db.prepare(
                'INSERT INTO reservations VALUES(?,?,?,?,?,?,\'confirmed\',NULL,0,?)')
              .run(id, e.id, user.id, start, end, e.rate, fresh);
          return reservationView(
              db, db.prepare('SELECT * FROM reservations WHERE id=?').get(id),
              false, fresh);
        }, res._operation);
        return send(res, 201, {now : now(), data : out});
      }
      if (req.method === 'GET' && path === '/api/reservations') {
        role(user, 'user');
        const at = now();
        expire(db, at);
        return send(res, 200, {
          now : at,
          data :
              db.prepare(
                    'SELECT * FROM reservations WHERE user_id=? ORDER BY start DESC')
                  .all(user.id)
                  .map(r => reservationView(db, r, false, at))
        });
      }
      m = path.match(/^\/api\/reservations\/([^/]+)\/pickup$/);
      if (req.method === 'POST' && m) {
        role(user, 'user');
        const b = await bodyFor(req);
        requireFields(b, []);
        const at = now();
        expire(db, at);
        const out = transaction(db, () => {
          const fresh = now(),
                r = db.prepare('SELECT * FROM reservations WHERE id=?')
                        .get(m[1]);
          if (!r || r.user_id !== user.id)
            bad('Rezervacija nije pronađena.', 404, 'not_found');
          const existing =
              db.prepare('SELECT * FROM rentals WHERE reservation_id=?')
                  .get(r.id);
          if (existing)
            return rentalView(db, existing, false, fresh);
          if (r.state !== 'confirmed')
            bad('Rezervacija više nije aktivna.', 409, 'conflict');
          if (fresh < r.start - 3600 || fresh >= r.end)
            bad('Preuzimanje nije dozvoljeno u ovom trenutku.', 409,
                'conflict');
          const e = db.prepare('SELECT * FROM equipment WHERE id=?')
                        .get(r.equipment_id);
          if (e.status !== 'ready')
            bad('Oprema trenutno nije ispravna za preuzimanje.', 409,
                'conflict');
          const active =
              db.prepare(
                    'SELECT * FROM rentals WHERE equipment_id=? AND ended_at IS NULL')
                  .get(e.id);
          if (active)
            bad('Prethodno iznajmljivanje još nije vraćeno.', 409, 'conflict');
          const conflict =
              db.prepare(
                    `SELECT 1 FROM reservations WHERE equipment_id=? AND id<>? AND state='confirmed' AND start<? AND end>?`)
                  .get(e.id, r.id, r.end, fresh);
          if (conflict)
            bad('Ranije preuzimanje bi se preklopilo sa drugom rezervacijom.',
                409, 'conflict');
          const id = randomUUID();
          db.prepare(
                'INSERT INTO rentals(id,reservation_id,equipment_id,user_id,start,end,started_at,rate) VALUES(?,?,?,?,?,?,?,?)')
              .run(id, r.id, e.id, user.id, r.start, r.end, fresh, r.rate);
          db.prepare("UPDATE reservations SET state='picked' WHERE id=?")
              .run(r.id);
          db.prepare('INSERT INTO notices VALUES(?,?,?,?,?,?,NULL)')
              .run(randomUUID(), id, user.id, e.name, 'start', fresh);
          return rentalView(
              db, db.prepare('SELECT * FROM rentals WHERE id=?').get(id), false,
              fresh);
        }, res._operation);
        return send(res, 201, {now : now(), data : out});
      }
      if (req.method === 'GET' && path === '/api/rentals') {
        const at = now();
        expire(db, at);
        const rows =
            user.role === 'admin'
                ? db.prepare('SELECT * FROM rentals ORDER BY started_at DESC')
                      .all()
                : db.prepare(
                        'SELECT * FROM rentals WHERE user_id=? ORDER BY started_at DESC')
                      .all(user.id);
        return send(res, 200, {
          now : at,
          data : rows.map(r => rentalView(db, r, user.role === 'admin', at))
        });
      }
      m = path.match(/^\/api\/rentals\/([^/]+)\/return$/);
      if (req.method === 'POST' && m) {
        role(user, 'user');
        const b = await bodyFor(req);
        requireFields(b, [ 'photos' ]);
        if (!Array.isArray(b.photos) || b.photos.length < 1 ||
            b.photos.length > 3)
          bad('Vraćanje zahteva od jedne do tri fotografije.');
        const photos = [];
        for (const p of b.photos)
          photos.push(await photoInput(p, decoder));
        const at = now();
        expire(db, at);
        const out = transaction(db, () => {
          const fresh = now(),
                r = db.prepare('SELECT * FROM rentals WHERE id=?').get(m[1]);
          if (!r || r.user_id !== user.id)
            bad('Iznajmljivanje nije pronađeno.', 404, 'not_found');
          if (r.ended_at != null)
            return rentalView(db, r, false, fresh);
          if (fresh < r.started_at)
            bad('Serversko vreme prethodi preuzimanju. Povratak ponovite nakon usklađivanja sata.', 409, 'clock_order');
          const seconds = fresh - r.started_at,
                amount = money(r.rate, r.started_at, fresh);
          const ids = photoRows(photos, 'return', user.id, r.equipment_id, r.id,
                                null, fresh);
          for (const id of ids)
            db.prepare('INSERT INTO rental_photos VALUES(?,?)').run(r.id, id);
          db.prepare(
                'UPDATE rentals SET ended_at=?,seconds=?,amount=?,overdue=0 WHERE id=?')
              .run(fresh, seconds, amount, r.id);
          db.prepare("UPDATE reservations SET state='completed' WHERE id=?")
              .run(r.reservation_id);
          db.prepare('INSERT INTO notices VALUES(?,?,?,?,?,?,?)')
              .run(randomUUID(), r.id, user.id,
                   db.prepare('SELECT name FROM equipment WHERE id=?')
                       .get(r.equipment_id)
                       .name,
                   'end', fresh, amount);
          return rentalView(
              db, db.prepare('SELECT * FROM rentals WHERE id=?').get(r.id),
              false, fresh);
        }, res._operation);
        return send(res, 200, {now : now(), data : out});
      }
      if (req.method === 'GET' && path === '/api/notifications') {
        role(user, 'user');
        return send(res, 200, {
          now : now(),
          data :
              db.prepare(
                    'SELECT * FROM notices WHERE user_id=? ORDER BY time DESC')
                  .all(user.id)
                  .map(r => ({
                         id : r.id,
                         rentalId : r.rental_id,
                         equipmentName : r.equipment_name,
                         kind : r.kind,
                         time : r.time,
                         amount : r.amount
                       }))
        });
      }
      if (req.method === 'POST' && path === '/api/issues') {
        role(user, 'user');
        const b = await bodyFor(req);
        requireFields(b,
                      [ 'equipmentId', 'rentalId', 'description', 'photos' ]);
        const equipmentId = str(b.equipmentId, 'oprema'),
              description = str(b.description, 'opis', 500);
        if (description.length > 500)
          bad('Opis prijave može imati najviše 500 znakova.');
        if (!Array.isArray(b.photos) || b.photos.length < 1 ||
            b.photos.length > 3)
          bad('Prijava zahteva od jedne do tri fotografije.');
        const photos = [];
        for (const p of b.photos)
          photos.push(await photoInput(p, decoder));
        const at = now();
        expire(db, at);
        const out = transaction(db, () => {
          const fresh = now(),
                e = db.prepare('SELECT * FROM equipment WHERE id=?')
                        .get(equipmentId);
          if (!e)
            bad('Oprema nije pronađena.', 404, 'not_found');
          let rentalId = b.rentalId;
          if (rentalId !== null) {
            const r =
                db.prepare('SELECT * FROM rentals WHERE id=? AND user_id=?')
                    .get(String(rentalId), user.id);
            if (!r || r.equipment_id !== e.id)
              bad('Povezano iznajmljivanje nije pronađeno.', 404, 'not_found');
            rentalId = r.id;
          }
          const id = randomUUID();
          db.prepare(
                'INSERT INTO issues(id,equipment_id,user_id,rental_id,description,created_at) VALUES(?,?,?,?,?,?)')
              .run(id, e.id, user.id, rentalId, description, fresh);
          const ids =
              photoRows(photos, 'issue', user.id, e.id, rentalId, id, fresh);
          for (const pid of ids)
            db.prepare('INSERT INTO issue_photos VALUES(?,?)').run(id, pid);
          return issueView(
              db, db.prepare('SELECT * FROM issues WHERE id=?').get(id), fresh);
        }, res._operation);
        return send(res, 201, {now : now(), data : out});
      }
      m = path.match(/^\/api\/photos\/([^/]+)$/);
      if (req.method === 'GET' && m) {
        const p = db.prepare('SELECT * FROM photos WHERE id=?').get(m[1]);
        if (!p)
          bad('Fotografija nije pronađena.', 404, 'not_found');
        if (p.kind === 'catalog') {
        } else if (p.kind === 'return') {
          const r = db.prepare('SELECT user_id FROM rentals WHERE id=?')
                        .get(p.rental_id);
          if (user.role !== 'admin' && r?.user_id !== user.id)
            bad('Fotografija nije pronađena.', 404, 'not_found');
        } else if (p.kind === 'issue') {
          const i = db.prepare('SELECT user_id FROM issues WHERE id=?')
                        .get(p.issue_id);
          if (user.role !== 'admin' && i?.user_id !== user.id)
            bad('Fotografija nije pronađena.', 404, 'not_found');
        }
        const bytes = Buffer.from(p.data);
        res.writeHead(200, {
          'content-type' : p.mime,
          'content-length' : bytes.length,
          'cache-control' : 'private, no-store'
        });
        res.end(bytes);
        return;
      }
      if (req.method === 'POST' && path === '/api/equipment') {
        role(user, 'admin');
        const b = await bodyFor(req);
        requireFields(b, [
          'code', 'name', 'type', 'description', 'rate', 'status', 'photo'
        ]);
        const code = str(b.code, 'oznaka', 60),
              name = str(b.name, 'naziv', 150), type = str(b.type, 'tip', 100),
              description = str(b.description, 'opis', 2000),
              rate = b.rate, status = str(b.status, 'status');
        if (!rateValid(rate) || !STATUSES.has(status))
          bad('Satnica ili status opreme nisu ispravni.');
        const photo = await photoInput(b.photo, decoder), at = now();
        const out = transaction(db, () => {
          const fresh = now();
          if (db.prepare('SELECT 1 FROM equipment WHERE code=?').get(code))
            bad('Oznaka opreme već postoji.', 409, 'conflict');
          const id = randomUUID(), photoId = randomUUID();
          db.prepare('INSERT INTO photos VALUES(?,?,?,?,?,?,?,?,?)')
              .run(photoId, photo.mime, photo.bytes, 'catalog', null, id, null,
                   null, fresh);
          db.prepare(
                'INSERT INTO equipment(id,code,name,type,description,rate,status,version,photo_id,status_reason,status_at,status_by) VALUES(?,?,?,?,?,?,?,1,?,?,?,?)')
              .run(id, code, name, type, description, rate, status, photoId,
                   status === 'ready' ? null : 'Početni status.', fresh,
                   user.id);
          return equipmentView(
              db, db.prepare('SELECT * FROM equipment WHERE id=?').get(id));
        }, res._operation);
        return send(res, 201, {now : at, data : out});
      }
      m = path.match(/^\/api\/equipment\/([^/]+)$/);
      if (req.method === 'PATCH' && m) {
        role(user, 'admin');
        const b = await bodyFor(req);
        if (!b || typeof b !== 'object' || Array.isArray(b))
          bad('Telo zahteva mora biti JSON objekat.');
        const fields = Object.keys(b).sort(),
              valid =
                  [ 'description', 'name', 'photo', 'rate', 'type', 'version' ];
        if (fields.some(k => !valid.includes(k)) ||
            !['name', 'type', 'description', 'rate', 'version'].every(
                k => fields.includes(k)))
          bad('Telo zahteva sadrži nedostajuća ili nedozvoljena polja.');
        const name = str(b.name, 'naziv', 150), type = str(b.type, 'tip', 100),
              description = str(b.description, 'opis', 2000),
              rate = b.rate, version = b.version;
        if (!rateValid(rate) || !Number.isSafeInteger(version))
          bad('Satnica ili verzija nisu ispravne.');
        const photo =
            b.photo === undefined ? null : await photoInput(b.photo, decoder),
              at = now();
        const out = transaction(db, () => {
          const fresh = now(),
                e = db.prepare('SELECT * FROM equipment WHERE id=?').get(m[1]);
          if (!e)
            bad('Oprema nije pronađena.', 404, 'not_found');
          if (e.version !== version)
            bad('Podaci o opremi su promenjeni; osvežite ih.', 409, 'conflict');
          let photoId = e.photo_id;
          if (photo) {
            photoId = randomUUID();
            db.prepare('INSERT INTO photos VALUES(?,?,?,?,?,?,?,?,?)')
                .run(photoId, photo.mime, photo.bytes, 'catalog', null, e.id,
                     null, null, fresh);
          }
          db.prepare(
                'UPDATE equipment SET name=?,type=?,description=?,rate=?,photo_id=?,version=version+1 WHERE id=?')
              .run(name, type, description, rate, photoId, e.id);
          return equipmentView(
              db, db.prepare('SELECT * FROM equipment WHERE id=?').get(e.id));
        }, res._operation);
        return send(res, 200, {now : at, data : out});
      }
      m = path.match(/^\/api\/equipment\/([^/]+)\/impact$/);
      if (req.method === 'POST' && m) {
        role(user, 'admin');
        const b = await bodyFor(req);
        requireFields(b, [ 'status' ]);
        const status = str(b.status, 'status');
        if (!STATUSES.has(status))
          bad('Status opreme nije dozvoljen.');
        const e = db.prepare('SELECT * FROM equipment WHERE id=?').get(m[1]);
        if (!e)
          bad('Oprema nije pronađena.', 404, 'not_found');
        const at = now();
        expire(db, at);
        return send(res, 200, {
          now : at,
          data : impactView(e, status, refreshImpact(e.id, status, at), at)
        });
      }
      m = path.match(/^\/api\/equipment\/([^/]+)\/status$/);
      if (req.method === 'POST' && m) {
        role(user, 'admin');
        const b = await bodyFor(req);
        requireFields(b, [ 'status', 'reason', 'token' ]);
        const status = str(b.status, 'status'),
              reason = str(b.reason, 'razlog', 500),
              token = str(b.token, 'token');
        if (!STATUSES.has(status))
          bad('Status opreme nije dozvoljen.');
        const at = now();
        expire(db, at);
        const out = transaction(db, () => {
          const fresh = now(),
                e = db.prepare('SELECT * FROM equipment WHERE id=?').get(m[1]);
          if (!e)
            bad('Oprema nije pronađena.', 404, 'not_found');
          const current =
              impactView(e, status, refreshImpact(e.id, status, fresh), fresh);
          if (current.token !== token)
            bad('Posledice su se promenile; ponovo ih pregledajte.', 409,
                'impact_changed');
          if (status !== 'ready')
            db.prepare(
                  "UPDATE reservations SET state='cancelled',reason='nedostupnost opreme' WHERE equipment_id=? AND state='confirmed' AND end>?")
                .run(e.id, fresh);
          db.prepare(
                'UPDATE equipment SET status=?,version=version+1,status_reason=?,status_at=?,status_by=? WHERE id=?')
              .run(status, reason, fresh, user.id, e.id);
          db.prepare('INSERT INTO equipment_status_history VALUES(?,?,?,?,?,?)')
              .run(randomUUID(), e.id, status, reason, fresh, user.id);
          return equipmentView(
              db, db.prepare('SELECT * FROM equipment WHERE id=?').get(e.id));
        }, res._operation);
        return send(res, 200, {now : now(), data : out});
      }
      if (req.method === 'GET' && path === '/api/admin/calendar') {
        role(user, 'admin');
        const from = Number(url.searchParams.get('from')),
              to = Number(url.searchParams.get('to')),
              equipId = url.searchParams.get('equipmentId');
        if (!url.searchParams.get('from') || !url.searchParams.get('to') || !sec(from) || !sec(to) || to <= from)
          bad('Period kalendara nije ispravan.');
        const at = now();
        expire(db, at);
        const rows = db.prepare(`
          SELECT r.*, x.started_at AS actual_start, x.ended_at AS actual_end
          FROM reservations r LEFT JOIN rentals x ON x.reservation_id=r.id
          WHERE ((r.start < ? AND r.end > ?) OR
                 (x.started_at < ? AND coalesce(x.ended_at, max(r.end, ?)) > ?))
            AND (? IS NULL OR r.equipment_id = ?)
          ORDER BY r.start, r.id
        `).all(to, from, to, at + 1, from, equipId, equipId);
        return send(res, 200, {now: at, data: rows.map(r => ({
          ...reservationView(db, r, true, at),
          actualStart: r.actual_start,
          actualEnd: r.actual_end,
          overdue: r.state === 'picked' && at >= r.end
        }))});
      }
      if (req.method === 'GET' && path === '/api/admin/issues') {
        role(user, 'admin');
        const at = now();
        return send(res, 200, {
          now : at,
          data : db.prepare('SELECT * FROM issues ORDER BY created_at DESC')
                     .all()
                     .map(r => issueView(db, r, at))
        });
      }
      m = path.match(/^\/api\/admin\/issues\/([^/]+)\/decision$/);
      if (req.method === 'POST' && m) {
        role(user, 'admin');
        const b = await bodyFor(req);
        requireFields(b, [ 'status', 'reason', 'token' ]);
        const status = str(b.status, 'status'),
              reason = str(b.reason, 'razlog', 500),
              token = str(b.token, 'token');
        if (!STATUSES.has(status))
          bad('Status odluke nije dozvoljen.');
        const at = now();
        expire(db, at);
        const out = transaction(db, () => {
          const fresh = now(),
                issue = db.prepare('SELECT * FROM issues WHERE id=?').get(m[1]);
          if (!issue)
            bad('Prijava nije pronađena.', 404, 'not_found');
          if (issue.state !== 'new')
            bad('Prijava je već obrađena.', 409, 'conflict');
          const e = db.prepare('SELECT * FROM equipment WHERE id=?')
                        .get(issue.equipment_id),
                current = impactView(e, status,
                                     refreshImpact(e.id, status, fresh), fresh);
          if (current.token !== token)
            bad('Posledice su se promenile; ponovo ih pregledajte.', 409,
                'impact_changed');
          if (status !== 'ready')
            db.prepare(
                  "UPDATE reservations SET state='cancelled',reason='nedostupnost opreme' WHERE equipment_id=? AND state='confirmed' AND end>?")
                .run(e.id, fresh);
          db.prepare(
                'UPDATE equipment SET status=?,version=version+1,status_reason=?,status_at=?,status_by=? WHERE id=?')
              .run(status, reason, fresh, user.id, e.id);
          db.prepare('INSERT INTO equipment_status_history VALUES(?,?,?,?,?,?)')
              .run(randomUUID(), e.id, status, reason, fresh, user.id);
          db.prepare(
                "UPDATE issues SET state='resolved',decision_status=?,decision_reason=?,decision_time=?,decision_admin=? WHERE id=?")
              .run(status, reason, fresh, user.id, issue.id);
          return issueView(
              db, db.prepare('SELECT * FROM issues WHERE id=?').get(issue.id),
              fresh);
        }, res._operation);
        return send(res, 200, {now : now(), data : out});
      }
      if (req.method === 'GET' && path.startsWith('/api/operations/')) {
        const key = path.slice('/api/operations/'.length),
              row = db.prepare(
                          'SELECT * FROM idempotency WHERE user_id=? AND key=?')
                        .get(user.id, key);
        if (!row)
          bad('Rezultat zahteva nije pronađen.', 404, 'not_found');
        const saved = JSON.parse(row.body);
        return send(res, 200, {now : now(), data : saved.data});
      }
      return bad('Ruta nije pronađena.', 404, 'not_found');
    } catch (e) {
      if (res.headersSent)
        return;
      if (e instanceof IdempotencyReplay) {
        const saved = JSON.parse(e.saved.body);
        return send(res, e.saved.status, saved);
      }
      if (e instanceof HttpError)
        return send(
            res, e.status,
            {now : now(), error : {code : e.code, message : e.message}});
      console.error(e);
      return send(res, 500, {
        now : now(),
        error : {
          code : 'internal_error',
          message : 'Došlo je do greške na serveru.'
        }
      });
    }
  });
  function issueView(db, r, at) {
    const eq = db.prepare('SELECT name FROM equipment WHERE id=?')
                   .get(r.equipment_id),
          admin = r.decision_admin
                      ? db.prepare('SELECT * FROM users WHERE id=?')
                            .get(r.decision_admin)
                      : null;
    return {
      id : r.id,
      equipmentId : r.equipment_id,
      equipmentName : eq?.name ?? '',
      rentalId : r.rental_id,
      description : r.description,
      photoIds :
          db.prepare('SELECT photo_id FROM issue_photos WHERE issue_id=?')
              .all(r.id)
              .map(x => x.photo_id),
      time : r.created_at,
      state : r.state,
      user :
          userView(db.prepare('SELECT * FROM users WHERE id=?').get(r.user_id)),
      decision : r.decision_status ? {
        status : r.decision_status,
        reason : r.decision_reason,
        time : r.decision_time,
        admin : userView(admin)
      }
                                   : null
    };
  }
  function serveStatic(path, res) {
    if (path === '/')
      path = '/index.html';
    const root = resolve(ROOT, 'admin'),
          file = resolve(root, '.' + normalize(path));
    if (!file.startsWith(root + '/') || !existsSync(file)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = extname(file), types = {
      '.html' : 'text/html; charset=utf-8',
      '.css' : 'text/css; charset=utf-8',
      '.js' : 'text/javascript; charset=utf-8',
      '.mjs' : 'text/javascript; charset=utf-8',
      '.woff2' : 'font/woff2',
      '.ttf': 'font/ttf',
      '.txt': 'text/plain; charset=utf-8',
      '.svg' : 'image/svg+xml'
    };
    try {
      const data = readFileSync(file);
      res.writeHead(200, {
        'content-type' : types[ext] || 'application/octet-stream',
        'content-length' : data.length,
        'x-content-type-options' : 'nosniff'
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  }
  return {
    server,
    close : () => new Promise((resolveClose, reject) => {
      const finish = err => {
        if (err)
          return reject(err);
        try {
          db.close();
          resolveClose();
        } catch (e) {
          reject(e);
        }
      };
      if (server.listening)
        server.close(finish);
      else
        finish();
    })
  };
}

if (process.argv[1] &&
    resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log('Pripremam dekoder fotografija…');
  await prepareDecoder();
  const app = createApp({dbPath : process.env.PKI_DB || DEFAULT_DB});
  const host = process.env.HOST || '127.0.0.1',
        port = Number(process.env.PORT || 8766);
  app.server.listen(
      port, host,
      () => console.log(`PKI servis sluša na http://${host}:${app.server.address().port}`));
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    try {
      await app.close();
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
