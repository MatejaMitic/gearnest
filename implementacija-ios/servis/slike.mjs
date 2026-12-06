import { execFile, spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { crc32 } from 'node:zlib';

const limit = 2 * 1024 * 1024;
const compile = promisify(execFile);
let building;

async function buildDecoder() {
  const folder = await mkdtemp(join(tmpdir(), 'pki-imageio-'));
  const program = join(folder, 'dekodiraj');
  try {
    const darwinUserTemp = /^\/(?:private\/)?var\/folders\//.test(tmpdir());
    const moduleCache = join(darwinUserTemp ? tmpdir() : folder, 'pki-swift-modules');
    await mkdir(moduleCache, { recursive: true, mode: 0o700 });
    await compile('/usr/bin/swiftc', [
      '-module-cache-path', moduleCache,
      fileURLToPath(new URL('./dekodiraj.swift', import.meta.url)), '-o', program
    ], { timeout: 120_000 });
    process.once('exit', () => rmSync(folder, { recursive: true, force: true }));
    return program;
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw new Error('Dekoder fotografija nije dostupan. Proverite macOS Command Line Tools.', { cause: error });
  }
}

export function prepareDecoder() {
  building ??= buildDecoder().catch(error => { building = undefined; throw error; });
  return building;
}

// ImageIO tolerates some interrupted streams. Also require a complete container on disk.
function completePNG(bytes) {
  if (bytes.length < 45 || !bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return false;
  let offset = 8;
  let dataSeen = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + length + 12;
    if (end > bytes.length) return false;
    const kind = bytes.toString('ascii', offset + 4, offset + 8);
    if (offset === 8 && (kind !== 'IHDR' || length !== 13)) return false;
    if (crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) return false;
    if (kind === 'IDAT' && length > 0) dataSeen = true;
    if (kind === 'IEND') return length === 0 && end === bytes.length && dataSeen;
    offset = end;
  }
  return false;
}

function checkPixels(program, mime, bytes) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, [mime], { stdio: ['pipe', 'ignore', 'ignore'], timeout: 15_000 });
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error('Fotografija nije čitljiva ili ima više od 16 megapiksela.')));
    child.stdin.on('error', () => {}); // An early decoder exit also arrives as a close event.
    child.stdin.end(bytes);
  });
}

export async function decodePhoto(photo) {
  const { mime, base64 } = photo ?? {};
  if (!['image/jpeg', 'image/png'].includes(mime) || typeof base64 !== 'string' || !base64.length
      || base64.length > 4 * Math.ceil(limit / 3)) {
    throw new Error('Izaberite JPEG ili PNG do 2 MiB.');
  }
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > limit || bytes.toString('base64') !== base64) throw new Error('Sadržaj slike nije ispravan.');
  const complete = mime === 'image/png' ? completePNG(bytes)
    : bytes.length > 4 && bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9;
  if (!complete) throw new Error('Fotografija je nepotpuna ili ne odgovara izabranom formatu.');
  await checkPixels(await prepareDecoder(), mime, bytes);
  return bytes;
}
