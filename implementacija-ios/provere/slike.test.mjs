import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import { decodePhoto } from '../servis/slike.mjs';

const seed = await readFile(new URL('../resursi/camera.jpg', import.meta.url));
const asPhoto = (buffer, mime) => ({ mime, base64: buffer.toString('base64') });

function chunk(kind, payload) {
  const bytes = Buffer.alloc(payload.length + 12);
  bytes.writeUInt32BE(payload.length);
  bytes.write(kind, 4);
  payload.copy(bytes, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}

function png(width, height) {
  const info = Buffer.alloc(13);
  info.writeUInt32BE(width); info.writeUInt32BE(height, 4);
  info[8] = 8; info[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', info),
    chunk('IDAT', deflateSync(Buffer.from([0, 50, 80, 100]))), chunk('IEND', Buffer.alloc(0))]);
}

test('ImageIO dekodira stvarni JPEG i PNG i vraća izvorne bajtove', async () => {
  for (const [bytes, mime] of [[seed, 'image/jpeg'], [png(1, 1), 'image/png']]) {
    assert.deepEqual(await decodePhoto(asPhoto(bytes, mime)), bytes);
  }
});

test('Oštećen, prevelik i pogrešno označen dokaz ne ulazi u bazu', async () => {
  const brokenCRC = Buffer.from(png(1, 1)); brokenCRC[42] ^= 0xff;
  for (const photo of [asPhoto(seed.subarray(0, -6), 'image/jpeg'), asPhoto(seed, 'image/png'),
    asPhoto(brokenCRC, 'image/png'), asPhoto(png(20_000, 20_000), 'image/png'),
    asPhoto(Buffer.alloc(2_097_153), 'image/jpeg'), asPhoto(Buffer.from('ffd80001ffd9','hex'), 'image/jpeg'),
    {mime:'image/png',base64:'??'}, null]) {
    await assert.rejects(() => decodePhoto(photo));
  }
});
