import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

import {createApp} from './server.mjs';

test(
    'prijava, idempotentna rezervacija, preuzimanje, vraćanje i privatnost zapisa',
    async t => {
      const folder = await mkdtemp(join(tmpdir(), 'pki-server-test-'));
      let clock = 1_800_000_000;
      const app =
          createApp({dbPath : join(folder, 'test.sqlite'), now : () => clock});
      await new Promise((ok, fail) => app.server.listen(
                            0, '127.0.0.1', err => err ? fail(err) : ok()));
      t.after(async () => {
        await app.close();
        await rm(folder, {recursive : true, force : true});
      });
      const base = `http://127.0.0.1:${app.server.address().port}`;
      const request = async (path, {token, method = 'GET', body, key} = {}) => {
        const headers = {};
        if (token)
          headers.authorization = `Bearer ${token}`;
        if (body !== undefined)
          headers['content-type'] = 'application/json';
        if (key)
          headers['idempotency-key'] = key;
        const response = await fetch(base + path, {
          method,
          headers,
          body : body === undefined ? undefined : JSON.stringify(body)
        });
        const json =
            response.headers.get('content-type')?.startsWith('application/json')
                ? await response.json()
                : null;
        return {status : response.status, json, response};
      };
      const login = async (username, password, role) => {
        const r = await request(
            '/api/login', {method : 'POST', body : {username, password, role}});
        assert.equal(r.status, 200);
        return r.json.data.token;
      };
      const ana = await login('ana', 'Demo1234!', 'user'),
            marko = await login('marko', 'Demo1234!', 'user');
      const equipment =
          (await request('/api/equipment', {token : ana})).json.data;
      assert.equal(equipment.length, 4);
      const item = equipment[0], start = clock + 3600, end = start + 3600,
            key = '2d19cf21-3eed-4bf9-a9dd-5962a1e48a93';
      const payload = {equipmentId : item.id, start, end, rate : item.rate};
      const booked =
          await request('/api/reservations',
                        {token : ana, method : 'POST', body : payload, key});
      assert.equal(booked.status, 201);
      assert.equal(booked.json.data.state, 'confirmed');
      const replay =
          await request('/api/reservations',
                        {token : ana, method : 'POST', body : payload, key});
      assert.equal(replay.status, 201);
      assert.equal(replay.json.data.id, booked.json.data.id);
      const saved = await request(`/api/operations/${key}`, {token : ana});
      assert.equal(saved.status, 200);
      assert.equal(saved.json.data.id, booked.json.data.id);
      const collision = await request('/api/reservations', {
        token : marko,
        method : 'POST',
        body : payload,
        key : '6d96fdab-f293-4f95-ac77-d7a88aead592'
      });
      assert.equal(collision.status, 409);
      const tampered = await request('/api/reservations', {
        token : ana,
        method : 'POST',
        body : {...payload, end : end + 60},
        key
      });
      assert.equal(tampered.status, 409);
      clock = start - 3600;
      const pickup =
          await request(`/api/reservations/${booked.json.data.id}/pickup`, {
            token : ana,
            method : 'POST',
            body : {},
            key : 'a180a78a-a86f-4c5b-9a9b-c54492e42e08'
          });
      assert.equal(pickup.status, 201);
      assert.equal(pickup.json.data.startedAt, clock);
      clock += 3599;
      const rentalList = await request('/api/rentals', {token : ana});
      assert.equal(rentalList.json.data[0].amount,
                   Math.floor((item.rate * 3599 + 1800) / 3600));
      const image = await readFile(
          fileURLToPath(new URL('../resursi/camera.jpg', import.meta.url)));
      const returned =
          await request(`/api/rentals/${pickup.json.data.id}/return`, {
            token : ana,
            method : 'POST',
            key : '844ee2be-248f-4f4d-ae1a-c3c8e9f72844',
            body : {
              photos :
                  [ {mime : 'image/jpeg', base64 : image.toString('base64')} ]
            }
          });
      assert.equal(returned.status, 200);
      assert.equal(returned.json.data.endedAt, clock);
      assert.equal(returned.json.data.photoIds.length, 1);
      const privatePhoto = await request(
          `/api/photos/${returned.json.data.photoIds[0]}`, {token : marko});
      assert.equal(privatePhoto.status, 404);
      const admin = await login('admin', 'Admin1234!', 'admin');
      const adminPhoto = await request(
          `/api/photos/${returned.json.data.photoIds[0]}`, {token : admin});
      assert.equal(adminPhoto.status, 200);
    });

test('iznos zaokružuje polovinu pare naviše', () => {
  assert.equal(Math.floor((1800 * 1 + 1800) / 3600), 1);
  assert.equal(Math.floor((12000 * 1 + 1800) / 3600), 3);
  assert.equal(Math.floor((12000 * 3599 + 1800) / 3600), 11997);
  assert.equal(Math.floor((12000 * 3601 + 1800) / 3600), 12003);
});
