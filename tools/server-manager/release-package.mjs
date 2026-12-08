import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdir, lstat } from 'node:fs/promises';
import { run } from './process.mjs';
import { checkedPath, protectedFile, hash, plainPath, readJson } from './files.mjs';

export const RELEASE_ASSET = 'vvc-server-windows.zip';
export const CHECKSUM_ASSET = `${RELEASE_ASSET}.sha256`;
export const RELEASE_MANIFEST = 'release.json';
export const REQUIRED_FILES = ['package.json', 'package-lock.json', 'server/index.js', 'tools/server-manager.mjs'];

export function version(tag) {
  if (typeof tag !== 'string' || !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag)) {
    throw new Error('Release-taggen måste vara vMAJOR.MINOR.PATCH, exempelvis v0.1.0.');
  }
  return tag.slice(1).split('.').map(BigInt);
}

export function newer(next, current) {
  const a = version(next), b = version(current);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export async function zip(mode, archive, destination) {
  if (process.platform !== 'win32') throw new Error('Windows-releasepaket byggs och packas upp med Windows PowerShell.');
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
    fileURLToPath(new URL('./zip.ps1', import.meta.url)), '-Mode', mode, '-Archive', archive, '-Destination', destination],
  { timeoutMs: 600000 });
}

export async function packageFiles(root) {
  const names = [];
  async function walk(relative = '') {
    for (const entry of await readdir(path.join(root, relative), { withFileTypes: true })) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      checkedPath(root, name);
      if (entry.isSymbolicLink()) throw new Error(`Länk i releasepaket: ${name}`);
      if (entry.isDirectory()) await walk(name);
      else if (entry.isFile()) names.push(name);
      else throw new Error(`Ogiltig filtyp i releasepaket: ${name}`);
    }
  }
  await walk();
  return names.sort();
}

export function validateManifest(manifest, root, dataDir) {
  if (manifest?.format !== 1 || !/^[a-f0-9]{40,64}$/.test(manifest.commit)
    || !manifest.files || Array.isArray(manifest.files) || typeof manifest.files !== 'object') throw new Error('Ogiltigt release.json.');
  version(manifest.tag);
  const seen = new Set();
  for (const [name, digest] of Object.entries(manifest.files)) {
    checkedPath(root, name);
    if (name.toLowerCase() === RELEASE_MANIFEST || protectedFile(name, root, dataDir)) throw new Error(`Skyddad fil i releasepaket: ${name}`);
    if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error(`Ogiltig SHA-256 för ${name}.`);
    if (seen.has(name.toLowerCase())) throw new Error(`Filnamn kolliderar på Windows: ${name}`);
    seen.add(name.toLowerCase());
  }
  for (const required of REQUIRED_FILES) if (!Object.hasOwn(manifest.files, required)) throw new Error(`Uppdateringen saknar ${required}.`);
  return manifest;
}

// Packaged installations can establish their baseline without .git. The
// embedded manifest never adopts modified local code as a trusted baseline.
export async function readPackage(root, { dataDir = path.join(root, 'data'), exact = false } = {}) {
  const manifestPath = await plainPath(root, RELEASE_MANIFEST);
  const manifest = validateManifest(await readJson(manifestPath), root, dataDir);
  const files = Object.assign(Object.create(null), manifest.files);
  for (const [name, digest] of Object.entries(files)) {
    const file = await plainPath(root, name);
    if (!(await lstat(file)).isFile() || await hash(file) !== digest) throw new Error(`Lokalt ändrad eller skadad releasefil: ${name}`);
  }
  files[RELEASE_MANIFEST] = await hash(manifestPath);
  if (exact) {
    const actual = await packageFiles(root);
    if (actual.length !== Object.keys(files).length || actual.some((name) => !Object.hasOwn(files, name))) {
      throw new Error('Releasepaketet innehåller filer utanför manifestet.');
    }
  }
  return { tag: manifest.tag, commit: manifest.commit, files };
}
