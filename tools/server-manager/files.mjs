import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, mkdir, open, rename, readdir, copyFile, rm } from 'node:fs/promises';

const protectedRoots = new Set(['data', 'logs', 'node_modules', '.git', '.runtime', '.server-manager',
  '.aws', '.codex', '.agents', '.claude', '.vscode', '.idea', 'tmp', 'manager.config.json']);

export function inside(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

export function checkedPath(root, name) {
  if (typeof name !== 'string' || !name || name.includes('\\') || name.includes('\0')
    || name.split('/').some((part) => !part || part === '.' || part === '..' || /[<>:"|?*\x00-\x1f]/.test(part)
      || /[. ]$/.test(part) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
    throw new Error(`Osäker filsökväg: ${name}`);
  }
  const resolved = path.resolve(root, name);
  if (!inside(root, resolved) || resolved === root) throw new Error(`Sökvägen lämnar projektet: ${name}`);
  return resolved;
}

export function protectedFile(name, root, dataDir) {
  const first = name.split('/')[0].toLowerCase();
  return protectedRoots.has(first) || first.startsWith('.env')
    || inside(dataDir, checkedPath(root, name));
}

export async function exists(file) {
  try { await lstat(file); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

// Reject symlinks/junctions at every level, including parents. Never follow a
// repository entry or local junction into player data or outside the install.
export async function plainPath(root, name) {
  const target = checkedPath(root, name);
  const parts = path.relative(root, target).split(path.sep);
  let current = root;
  for (const part of parts) {
    current = path.join(current, part);
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink()) throw new Error(`Länk/junction tillåts inte vid uppdatering: ${current}`);
      if (current !== target && !stat.isDirectory()) throw new Error(`Sökvägen är ingen katalog: ${current}`);
    } catch (error) { if (error.code === 'ENOENT') break; throw error; }
  }
  return target;
}

export async function hash(file) {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest('hex');
}

export async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  const handle = await open(temporary, 'wx');
  try {
    await handle.writeFile(`${JSON.stringify(value, null, 2)}\n`);
    await handle.sync();
  } finally { await handle.close(); }
  try { await rename(temporary, file); }
  finally { await rm(temporary, { force: true }); }
}

export async function readJson(file, fallback = null) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

export async function copyTree(source, target) {
  const stat = await lstat(source);
  if (stat.isSymbolicLink()) throw new Error(`Säkerhetskopiering av länkar stöds inte: ${source}`);
  if (stat.isDirectory()) {
    await mkdir(target, { recursive: true });
    for (const name of await readdir(source)) await copyTree(path.join(source, name), path.join(target, name));
  } else if (stat.isFile()) {
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(source, target);
    if (await hash(source) !== await hash(target)) throw new Error(`Säkerhetskopian kunde inte verifieras: ${source}`);
  } else throw new Error(`Filtypen stöds inte: ${source}`);
}

export async function replaceFile(source, target) {
  await mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.${randomUUID()}.tmp`;
  try { await copyFile(source, temporary); await rename(temporary, target); }
  finally { await rm(temporary, { force: true }); }
}
