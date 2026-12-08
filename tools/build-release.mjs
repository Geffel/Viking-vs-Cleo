import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { mkdir, mkdtemp, copyFile, rm, writeFile } from 'node:fs/promises';
import { run } from './server-manager/process.mjs';
import { checkedPath, protectedFile, hash, writeJson, exists } from './server-manager/files.mjs';
import { RELEASE_ASSET, CHECKSUM_ASSET, RELEASE_MANIFEST, version, zip, packageFiles, readPackage } from './server-manager/release-package.mjs';

const roots = new Set(['server', 'shared', 'public', 'tools', 'docs', 'test', '.gitignore', '.nvmrc',
  'package.json', 'package-lock.json', 'README.md', 'Start.bat', 'Manager.bat', 'PerformanceTest.bat',
  'ServerManager.ps1', 'manager.config.example.json']);

// Package committed tag contents, never copy a developer's working directory.
// This also excludes data, credentials, local settings, dependencies and runtime.
export async function buildRelease({ root, tag, output = path.join(root, 'tmp', 'releases', tag), log = console.log }) {
  version(tag);
  const git = (args) => run('git', ['-c', 'core.autocrlf=false', ...args], { cwd: root });
  const commit = (await git(['rev-parse', '--verify', `refs/tags/${tag}^{commit}`])).trim();
  const entries = (await git(['ls-tree', '-rz', commit])).split('\0').filter(Boolean);
  const selectedRoots = new Set();
  for (const entry of entries) {
    const tab = entry.indexOf('\t'), name = entry.slice(tab + 1);
    if (!roots.has(name.split('/')[0])) continue;
    checkedPath(root, name);
    if (protectedFile(name, root, path.join(root, 'data'))) throw new Error(`Skyddad fil i release: ${name}`);
    if (!/^100(644|755) blob [a-f0-9]+$/.test(entry.slice(0, tab))) throw new Error(`Release innehåller länk/submodule: ${name}`);
    selectedRoots.add(name.split('/')[0]);
  }
  if (!selectedRoots.size) throw new Error('Taggen innehåller inga programfiler.');
  const archive = path.join(output, RELEASE_ASSET);
  const checksum = path.join(output, CHECKSUM_ASSET);
  if (await exists(archive) || await exists(checksum)) throw new Error('Releasepaketet finns redan. Välj en ny tom utdatakatalog.');
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'vvc-release-build-'));
  try {
    const built = path.join(temporary, RELEASE_ASSET);
    const staged = path.join(temporary, 'files');
    await git(['archive', '--format=zip', `--output=${built}`, commit, '--', ...selectedRoots]);
    await zip('Expand', built, staged);
    const files = Object.create(null);
    for (const name of await packageFiles(staged)) files[name] = await hash(checkedPath(staged, name));
    await writeJson(path.join(staged, RELEASE_MANIFEST), { format: 1, tag, commit, files });
    await readPackage(staged, { exact: true });
    await zip('AddManifest', built, path.join(staged, RELEASE_MANIFEST));
    await mkdir(output, { recursive: true });
    await copyFile(built, archive, 1); // COPYFILE_EXCL: never replace an existing release artifact.
    await writeFile(checksum, `${await hash(archive)}  ${RELEASE_ASSET}\n`, { flag: 'wx' });
    log(`Byggd ${tag} från commit ${commit}\n${archive}\n${checksum}`);
    return { archive, checksum, tag, commit };
  } finally {
    // Only the mkdtemp directory owned by this invocation is removed.
    await rm(temporary, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [tag, output, ...extra] = process.argv.slice(2);
  if (!tag || tag === '--help') {
    console.log('Bygg från en befintlig Git-tagg: npm run release:build -- v0.1.0 [utdatakatalog]\nBifoga ZIP och SHA-256 till GitHub Release innan publicering.');
  } else {
    if (extra.length) throw new Error('För många argument.');
    const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
    await buildRelease({ root, tag, ...(output ? { output: path.resolve(output) } : {}) });
  }
}
