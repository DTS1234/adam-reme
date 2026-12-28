// Publishes the gallery without exposing it:
//   - full photos  -> private/photos/*.bin, encrypted (AES-256-GCM, key derived from the password)
//   - photo list   -> private/album.json, encrypted with the same key
//   - tiny squares -> photos/web/floaters/, public, for the photos drifting on the countdown page
//
// The password itself is never written to disk. This repository is public.

import { readdir, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { webcrypto as crypto, createHmac } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';

const ITERATIONS = 600000;
const FLOATER_PX = 148; // drawn at 74px, doubled for sharp screens
const b64 = buf => Buffer.from(buf).toString('base64');

async function deriveKeys(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = Buffer.from(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256));
  const aes = await crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { aes, nameKey: bits };
}

// 12-byte random IV, then ciphertext + tag
async function encrypt(aes, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return Buffer.concat([iv, Buffer.from(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, data))]);
}
const decrypt = (aes, buf) =>
  crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, aes, buf.subarray(12));

// Unlocks the existing album, or starts a new one. Throws on a password that doesn't match,
// so a typo can't lock guests out.
export async function openAlbum(root, password, { newPassword = false } = {}) {
  const file = path.join(root, 'private', 'album.json');
  if (existsSync(file) && !newPassword) {
    const saved = JSON.parse(await readFile(file, 'utf8'));
    const salt = Buffer.from(saved.salt, 'base64');
    const keys = await deriveKeys(password, salt, saved.iterations);
    try {
      await decrypt(keys.aes, Buffer.from(saved.list, 'base64'));
    } catch {
      throw new Error('This password does not open the current album. To change it, run: npm run photos -- --new-password');
    }
    return { ...keys, salt, iterations: saved.iterations };
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { ...(await deriveKeys(password, salt, ITERATIONS)), salt, iterations: ITERATIONS };
}

async function removeOthers(dir, keep) {
  for (const name of await readdir(dir)) if (!keep.has(name)) await rm(path.join(dir, name));
}

// gallery: [{ src, w, h }] with src relative to root. Returns the public floater paths.
export async function publishGallery(root, gallery, album) {
  const binDir = path.join(root, 'private', 'photos');
  const floatDir = path.join(root, 'photos', 'web', 'floaters');
  await mkdir(binDir, { recursive: true });
  await mkdir(floatDir, { recursive: true });

  const list = [], bins = new Set(), floaters = new Set();
  for (const { src, w, h } of gallery) {
    const data = await readFile(path.join(root, src));
    // Same photo + same password = same name, so unchanged photos aren't rewritten.
    const id = createHmac('sha256', album.nameKey).update(data).digest('hex').slice(0, 16);
    const bin = `${id}.bin`, thumb = `${id}.webp`;
    if (!existsSync(path.join(binDir, bin))) await writeFile(path.join(binDir, bin), await encrypt(album.aes, data));
    if (!existsSync(path.join(floatDir, thumb))) {
      await sharp(data).resize(FLOATER_PX, FLOATER_PX, { fit: 'cover' }).webp({ quality: 70 }).toFile(path.join(floatDir, thumb));
    }
    bins.add(bin); floaters.add(thumb);
    list.push({ file: `photos/${bin}`, w, h });
  }
  await removeOthers(binDir, bins);
  await removeOthers(floatDir, floaters);

  await writeFile(path.join(root, 'private', 'album.json'), JSON.stringify({
    salt: b64(album.salt),
    iterations: album.iterations,
    list: b64(await encrypt(album.aes, new TextEncoder().encode(JSON.stringify(list)))),
  }) + '\n');
  return [...floaters].sort().map(name => `photos/web/floaters/${name}`);
}
