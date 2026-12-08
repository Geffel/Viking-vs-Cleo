import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import WebSocket from 'ws';
import { ManagedServer, run, assertPortAvailable } from '../tools/server-manager/process.mjs';
import { Updater } from '../tools/server-manager/updater.mjs';
import { GitHubReleases, DEFAULT_REPOSITORY } from '../tools/server-manager/github-releases.mjs';
import { buildRelease } from '../tools/build-release.mjs';
import { RELEASE_ASSET, CHECKSUM_ASSET, zip, newer } from '../tools/server-manager/release-package.mjs';
import { checkedPath, protectedFile, plainPath, exists, hash, writeJson } from '../tools/server-manager/files.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const temp = await mkdtemp(path.join(os.tmpdir(), 'vvc-manager-'));
const text = (file) => readFile(file, 'utf8');
const silent = () => {};
async function put(root, name, content) {
  const file = path.join(root, name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}
const git = (cwd, ...args) => run('git', ['-c', 'core.autocrlf=false', ...args], { cwd });
async function commit(directory) {
  await git(directory, 'add', '-A');
  await git(directory, '-c', 'user.name=Manager Test', '-c', 'user.email=manager@test.invalid', 'commit', '-m', 'fixture');
}
let assetId = 0;
async function fixture(name, { externalData = false, packaged = false } = {}) {
  const source = path.join(temp, `${name}-remote`);
  const install = path.join(temp, `${name}-install`);
  await mkdir(source);
  await git(source, 'init', '-b', 'main');
  for (const [file, contents] of Object.entries({
    'package.json': JSON.stringify({ type: 'module', engines: { node: process.versions.node } }),
    'package-lock.json': '{}', 'server/index.js': '// old server', 'tools/server-manager.mjs': '// manager',
    'public/a.txt': 'old a', 'public/b.txt': 'old b', 'public/obsolete.txt': 'old obsolete',
    '.gitignore': 'data/\nnode_modules/\n.server-manager/\n.env\n',
  })) await put(source, file, contents);
  await commit(source);
  await git(source, 'tag', 'v0.1.0');
  if (packaged) {
    const built = await buildRelease({ root: source, tag: 'v0.1.0', output: path.join(temp, `${name}-initial-package`), log: silent });
    await zip('Expand', built.archive, install);
  } else await git(temp, 'clone', '--', source, install);
  const dataDir = externalData ? path.join(temp, `${name}-external-data`) : path.join(install, 'data');
  await put(dataDir, 'profiles.sqlite', 'player-data-sentinel');
  await put(dataDir, 'nested/extra.json', '{"keep":true}');
  await put(install, '.env', 'PRIVATE_CONFIG=keep');
  await put(install, 'node_modules/old.txt', 'old dependencies');
  const server = {
    running: true, port: 0, options: {}, starts: 0, stops: 0,
    async stop() { this.stops++; await put(dataDir, 'flushed.txt', 'last pending stats'); this.running = false; },
    async start() { this.starts++; this.running = true; },
  };
  const published = { release: null, assets: new Map(), requests: [] };
  const releases = new GitHubReleases(DEFAULT_REPOSITORY, { token: '', request: async (url) => {
    published.requests.push(url);
    if (url.endsWith('/releases/latest')) return new Response(JSON.stringify(published.release), { status: published.release ? 200 : 404 });
    if (url === releases.api) return new Response('{}');
    if (url.includes('/compare/')) return Response.json({ status: 'ahead', merge_base_commit: { sha: url.split('/compare/')[1].split('...')[0] } });
    const content = published.assets.get(Number(url.split('/').at(-1)));
    return new Response(content || '', { status: content ? 200 : 404 });
  } });
  async function publish(tag) {
    await git(source, 'tag', tag);
    const built = await buildRelease({ root: source, tag, output: path.join(temp, `${name}-${tag}`), log: silent });
    const archiveId = ++assetId, checksumId = ++assetId;
    const archive = await readFile(built.archive), checksum = await readFile(built.checksum);
    published.assets.set(archiveId, archive);
    published.assets.set(checksumId, checksum);
    published.release = { id: archiveId, tag_name: tag, draft: false, prerelease: false, published_at: '2026-12-07T10:00:00Z', assets: [
      { id: archiveId, name: RELEASE_ASSET, state: 'uploaded', size: archive.length, digest: `sha256:${await hash(built.archive)}` },
      { id: checksumId, name: CHECKSUM_ASSET, state: 'uploaded', size: checksum.length },
    ] };
    return built;
  }
  const updater = new Updater({ root: install, dataDir, server, releases, log: silent,
    installDependencies: async (stage) => put(stage, 'node_modules/new.txt', 'new dependencies'),
    probeCandidate: async () => {},
  });
  await put(source, 'public/a.txt', 'new a');
  await put(source, 'public/b.txt', 'new b');
  await rm(path.join(source, 'public/obsolete.txt'));
  await put(source, 'public/new.txt', 'new asset');
  await put(source, 'data/profiles.sqlite', 'MUST NEVER INSTALL');
  await put(source, '.env', 'MUST NEVER INSTALL');
  await git(source, 'add', '-f', 'data/profiles.sqlite', '.env');
  await commit(source);
  await publish('v0.2.0');
  return { source, install, dataDir, server, updater, published, publish };
}

let live;
let socket;
try {
  for (const bad of ['../data/file', '/absolute', 'x/../../file', 'C:/data', 'a\\b', 'x:stream', 'CON', 'folder/file.']) {
    assert.throws(() => checkedPath(temp, bad), /sökväg|projektet/);
  }
  for (const name of ['data/profiles.sqlite', 'DATA/file', '.env', '.env.local', 'logs/x', '.git/config', '.runtime/x', '.server-manager/x', 'manager.config.json']) {
    assert.equal(protectedFile(name, temp, path.join(temp, 'custom')), true, name);
  }
  assert.equal(protectedFile('custom/players.db', temp, path.join(temp, 'custom')), true);
  const linked = path.join(temp, 'linked');
  await mkdir(path.join(temp, 'target'));
  await symlink(path.join(temp, 'target'), linked, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(plainPath(temp, 'linked/file'), /junction/);

  // Create deliberately hostile ZIPs with .NET, then exercise the actual
  // extractor. Every archive and destination is inside this test's temp tree.
  const hostile = [
    [{ name: '../escaped.txt' }], [{ name: '/absolute.txt' }], [{ name: 'CON.txt' }],
    [{ name: 'safe.txt' }, { name: 'safe.txt' }],
    [{ name: 'Public/a.txt' }, { name: 'public/b.txt' }],
    [{ name: 'public' }, { name: 'public/a.txt' }],
    [{ name: 'public/link', attributes: 0xa1ff << 16 }],
  ];
  for (const [index, entries] of hostile.entries()) {
    const specification = path.join(temp, `hostile-${index}.json`);
    const archive = path.join(temp, `hostile-${index}.zip`);
    const destination = path.join(temp, `hostile-${index}-expanded`);
    await writeJson(specification, entries);
    await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', String.raw`
      $ErrorActionPreference = 'Stop'
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      $zip = [IO.Compression.ZipFile]::Open($env:VVC_TEST_ARCHIVE, 'Create')
      try {
        foreach ($item in (Get-Content -Raw -LiteralPath $env:VVC_TEST_ZIP_SPEC | ConvertFrom-Json)) {
          $entry = $zip.CreateEntry($item.name)
          if ($null -ne $item.attributes) { $entry.ExternalAttributes = [int]$item.attributes }
          $writer = [IO.StreamWriter]::new($entry.Open())
          try { $writer.Write('fixture') } finally { $writer.Dispose() }
        }
      } finally { $zip.Dispose() }
    `], { env: { VVC_TEST_ARCHIVE: archive, VVC_TEST_ZIP_SPEC: specification } });
    await assert.rejects(zip('Expand', archive, destination), /Unsafe ZIP|Duplicate ZIP|ZIP case|ZIP file|ZIP link/);
    assert.equal(await exists(destination), false, 'validate the entire archive before writing files');
    assert.equal(await exists(path.join(temp, 'escaped.txt')), false);
  }

  const success = await fixture('success', { externalData: true, packaged: true });
  success.updater.git = async () => { throw new Error('Packaged installations must never require Git'); };
  assert.equal(await exists(path.join(success.install, '.git')), false);
  const prepared = await success.updater.prepare();
  assert.equal(success.server.stops, 0, 'downloads and preparation leave server running');
  const result = await success.updater.apply(prepared);
  assert.equal(result.updated, true);
  assert.equal(await text(path.join(success.install, 'public/a.txt')), 'new a');
  assert.equal(await exists(path.join(success.install, 'public/obsolete.txt')), false);
  assert.equal(await text(path.join(success.dataDir, 'profiles.sqlite')), 'player-data-sentinel');
  assert.equal(await text(path.join(success.dataDir, 'nested/extra.json')), '{"keep":true}');
  assert.equal(await text(path.join(result.backup, 'data/flushed.txt')), 'last pending stats', 'backup happens after final flush');
  assert.equal(await text(path.join(success.install, '.env')), 'PRIVATE_CONFIG=keep');
  assert.equal(await exists(path.join(success.install, 'data/profiles.sqlite')), false);
  assert.equal(await text(path.join(success.install, 'node_modules/new.txt')), 'new dependencies');
  assert.equal(await text(path.join(result.backup, 'node_modules/old.txt')), 'old dependencies');
  assert.equal(success.server.starts, 1);
  assert.equal(await success.updater.pending(), null);
  assert.equal((await success.updater.check()).available, false);
  assert.equal((await success.updater.check()).current, 'v0.2.0');
  assert.ok(success.published.requests.every((url) => !url.includes('/branches/') && !url.includes('refs/heads')));
  assert.equal(newer('v0.10.0', 'v0.9.9'), true);
  assert.equal(newer('v1.0.0', 'v2.0.0'), false);
  assert.equal(newer('v1.0.0', 'v1.0.0'), false);
  assert.throws(() => newer('v1.0.0-beta.1', 'v0.2.0'), /taggen/);

  const stable = success.published.release;
  success.published.release = { ...stable, tag_name: 'v0.1.0' };
  assert.equal((await success.updater.check()).available, false, 'never downgrade an installed release');
  for (const flags of [{ draft: true }, { prerelease: true }]) {
    success.published.release = { ...stable, ...flags, tag_name: 'v0.3.0' };
    assert.equal((await success.updater.check()).available, false, 'ignore drafts and prereleases');
  }
  success.published.release = null;
  assert.match((await success.updater.check()).reason, /Ingen publicerad/);
  success.published.release = { ...stable, id: stable.id + 100000 };
  await assert.rejects(success.updater.check(), /återpublicerats/);
  success.published.release = stable;

  const redirects = [];
  const privateClient = new GitHubReleases(`${DEFAULT_REPOSITORY}.git`, { token: 'test-secret', request: async (url, options) => {
    redirects.push({ url, options });
    return redirects.length === 1 ? new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/test-package' } }) : new Response('asset');
  } });
  assert.equal(privateClient.api, 'https://api.github.com/repos/Geffel/Viking-vs-Cleo');
  await (await privateClient.response(`${privateClient.api}/releases/assets/1`, 'application/octet-stream')).body.cancel();
  assert.equal(redirects[0].options.headers.Authorization, 'Bearer test-secret');
  assert.equal(redirects[1].options.headers.Authorization, undefined, 'token is not forwarded to asset storage');
  for (const status of [401, 403, 429, 500, 404]) {
    const failing = new GitHubReleases(DEFAULT_REPOSITORY, { request: async () => new Response('', { status }) });
    await assert.rejects(failing.latest(), /GitHub/, `HTTP ${status} is not reported as up to date`);
  }
  for (const status of ['behind', 'diverged']) {
    const client = new GitHubReleases(DEFAULT_REPOSITORY, { request: async () => Response.json({ status, merge_base_commit: { sha: 'a'.repeat(40) } }) });
    await assert.rejects(client.assertForward('a'.repeat(40), 'b'.repeat(40)), /inte en fortsättning/);
  }

  await put(success.source, 'public/a.txt', 'third a');
  await commit(success.source);
  assert.equal((await success.updater.check()).available, false, 'a merge/commit without a new release is not an update');
  await success.publish('v0.3.0');
  const assets = success.published.release.assets;
  success.published.release.assets = [];
  await assert.rejects(success.updater.prepare(), /saknar färdig bilaga/);
  success.published.release.assets = assets;
  const bytes = success.published.assets.get(assets[0].id);
  const damaged = Buffer.from(bytes);
  damaged[0] ^= 0xff;
  success.published.assets.set(assets[0].id, damaged);
  await assert.rejects(success.updater.prepare(), /SHA-256/);
  success.published.assets.set(assets[0].id, bytes);
  assert.equal(success.server.stops, 1, 'missing assets and damaged downloads never stop the running server');
  await put(success.install, 'public/a.txt', 'local edit');
  await assert.rejects(success.updater.prepare(), /Lokalt ändrad/);
  assert.equal(success.server.stops, 1, 'dirty files abort before shutdown');

  const collision = await fixture('collision');
  await put(collision.install, 'public/new.txt', 'local untracked asset');
  await assert.rejects(collision.updater.prepare(), /lokal fil/);
  assert.equal(collision.server.stops, 0);

  const dirtyFirst = await fixture('dirty-first');
  await put(dirtyFirst.install, 'public/a.txt', 'uncommitted source change');
  await assert.rejects(dirtyFirst.updater.prepare(), /Lokala ändringar/);
  assert.equal(dirtyFirst.server.stops, 0);

  const dirtyPackage = await fixture('dirty-package', { packaged: true });
  await put(dirtyPackage.install, 'public/a.txt', 'local edit in ZIP installation');
  await assert.rejects(dirtyPackage.updater.prepare(), /Lokalt ändrad/);
  assert.equal(dirtyPackage.server.stops, 0);

  const crlf = await fixture('crlf');
  await git(crlf.install, 'config', 'core.autocrlf', 'true');
  // A clean Windows checkout may contain CRLF while Git stores LF.
  await put(crlf.install, '.gitignore', (await text(path.join(crlf.install, '.gitignore'))).replace(/\r?\n/g, '\r\n'));
  assert.ok(await crlf.updater.prepare(), 'clean CRLF checkouts can update');

  const rollback = await fixture('rollback');
  const broken = await rollback.updater.prepare();
  await put(broken.stage, 'public/b.txt', 'corrupted after preparation');
  await assert.rejects(rollback.updater.apply(broken), /Kandidatfilen ändrades/);
  assert.equal(await text(path.join(rollback.install, 'public/a.txt')), 'old a', 'earlier writes are rolled back');
  assert.equal(await text(path.join(rollback.install, 'public/b.txt')), 'old b');
  assert.equal(await text(path.join(rollback.install, 'public/obsolete.txt')), 'old obsolete');
  assert.equal(await exists(path.join(rollback.install, 'public/new.txt')), false);
  assert.equal(await text(path.join(rollback.dataDir, 'profiles.sqlite')), 'player-data-sentinel');
  assert.equal(rollback.server.running, true);
  assert.equal(await rollback.updater.pending(), null);

  const noFlush = await fixture('no-flush');
  const flushPrepared = await noFlush.updater.prepare();
  noFlush.server.stop = async () => { throw new Error('flush failed'); };
  await assert.rejects(noFlush.updater.apply(flushPrepared), /flush failed/);
  assert.equal(await text(path.join(noFlush.install, 'public/a.txt')), 'old a');
  assert.equal((await noFlush.updater.pending()).phase, 'stopping');
  await assert.rejects(noFlush.updater.prepare(), /ofärdig uppdatering/, 'failed flush blocks future automatic retries');

  const probeFails = await fixture('probe-fails');
  const probePrepared = await probeFails.updater.prepare();
  probeFails.updater.probeCandidate = async () => { throw new Error('existing data incompatible'); };
  await assert.rejects(probeFails.updater.apply(probePrepared), /existing data incompatible/);
  assert.equal(probeFails.server.running, true);
  assert.equal(await text(path.join(probeFails.install, 'public/a.txt')), 'old a');

  const activation = await fixture('activation');
  const activationPrepared = await activation.updater.prepare();
  activation.server.start = async () => { throw new Error('startup failed'); };
  await assert.rejects(activation.updater.apply(activationPrepared), /startup failed/);
  assert.equal((await activation.updater.pending()).phase, 'activating');
  assert.equal(activation.server.running, false);
  await assert.rejects(activation.updater.recover(), /Manuell kontroll/);
  assert.equal(await text(path.join(activation.dataDir, 'profiles.sqlite')), 'player-data-sentinel');

  const recovery = await fixture('recovery');
  const before = await recovery.updater.baseline();
  const backup = path.join(recovery.updater.home, 'backup-interrupted');
  await put(backup, 'code/public/a.txt', 'old a');
  await put(recovery.install, 'public/a.txt', 'partial interrupted patch');
  recovery.server.running = false;
  await writeJson(recovery.updater.journalFile, { phase: 'applying', backup, changes: ['public/a.txt'], state: before, hadModules: true });
  await recovery.updater.recover();
  assert.equal(await text(path.join(recovery.install, 'public/a.txt')), 'old a');

  const listener = net.createServer();
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
  await assert.rejects(assertPortAvailable(listener.address().port, '127.0.0.1'), /upptagen/);
  await new Promise((resolve) => listener.close(resolve));

  // Exercise the real console in a copied installation, with a tiny owned
  // server. Commands are sent only when the previous operation prints prompt.
  const consoleRoot = path.join(temp, 'console');
  for (const name of ['tools/server-manager.mjs', 'tools/check-runtime.mjs',
    'tools/server-manager/process.mjs', 'tools/server-manager/files.mjs', 'tools/server-manager/updater.mjs',
    'tools/server-manager/github-releases.mjs', 'tools/server-manager/release-package.mjs', 'tools/server-manager/zip.ps1']) {
    await put(consoleRoot, name, await text(path.join(root, name)));
  }
  await put(consoleRoot, 'package.json', '{"type":"module"}');
  const freePort = net.createServer();
  await new Promise((resolve) => freePort.listen(0, '127.0.0.1', resolve));
  const consolePort = freePort.address().port;
  await new Promise((resolve) => freePort.close(resolve));
  await put(consoleRoot, 'manager.config.json', JSON.stringify({ port: consolePort, pollSeconds: 3600, nightlyRestart: null }));
  await put(consoleRoot, 'server/index.js', `
    import http from 'node:http';
    import { mkdir, appendFile } from 'node:fs/promises';
    import path from 'node:path';
    const data = process.env.VVC_DATA_DIR;
    await mkdir(data, {recursive:true});
    const server = http.createServer((req,res) => res.end('ready'));
    server.listen(Number(process.env.PORT), '127.0.0.1', () => process.send({type:'vvc:ready', protocol:1, pid:process.pid, port:server.address().port}));
    process.on('message', async (msg) => {
      if (msg.type !== 'vvc:shutdown') return;
      await appendFile(path.join(data, 'stops.txt'), 'saved\\n');
      server.close(() => process.send({type:'vvc:stopped', ok:true}, () => process.exit(0)));
    });
    process.on('disconnect', () => server.close(() => process.exit(0)));
  `);
  const cli = spawn(process.execPath, ['tools/server-manager.mjs'], { cwd: consoleRoot, windowsHide: true,
    env: { ...process.env, VVC_DATA_DIR: path.join(consoleRoot, 'data') }, stdio: ['pipe', 'pipe', 'pipe'] });
  let cliOutput = '';
  let cliBuffer = '';
  const commands = ['status', 'start', 'restart', 'stop', 'status', 'quit'];
  cli.stdout.on('data', (chunk) => {
    cliOutput += chunk;
    cliBuffer += chunk;
    while (cliBuffer.includes('vvc> ')) {
      cliBuffer = cliBuffer.slice(cliBuffer.indexOf('vvc> ') + 5);
      const command = commands.shift();
      if (command) cli.stdin.write(`${command}\n`);
    }
  });
  cli.stderr.on('data', (chunk) => { cliOutput += chunk; });
  const cliTimeout = setTimeout(() => cli.kill(), 15000);
  const [cliCode] = await once(cli, 'close');
  clearTimeout(cliTimeout);
  assert.equal(cliCode, 0, cliOutput);
  assert.doesNotMatch(cliOutput, /FEL:/);
  assert.equal(await text(path.join(consoleRoot, 'data/stops.txt')), 'saved\nsaved\n');
  assert.equal(await exists(path.join(consoleRoot, '.server-manager/manager.lock')), false, 'normal console exit releases lock');
  const unresponsiveRoot = path.join(temp, 'unresponsive');
  await put(unresponsiveRoot, 'package.json', '{"type":"module"}');
  await put(unresponsiveRoot, 'server/index.js', `
    import http from 'node:http';
    const server = http.createServer((req,res) => res.end('ready'));
    server.listen(0, '127.0.0.1', () => process.send({type:'vvc:ready', protocol:1, pid:process.pid, port:server.address().port}));
    process.on('message', () => {});
  `);
  const unresponsive = new ManagedServer({ root: unresponsiveRoot, dataDir: path.join(unresponsiveRoot, 'data'), port: 0, timeoutMs: 2000, log: silent });
  try {
    await unresponsive.start();
    unresponsive.timeoutMs = 100;
    await assert.rejects(unresponsive.stop(), /tog för lång tid/);
    assert.equal(unresponsive.running, true, 'shutdown timeout never force kills a game server');
  } finally {
    // This intentionally unresponsive fixture is ours, has no database, and
    // only its own child is terminated to finish the test.
    if (unresponsive.running) unresponsive.child.kill();
    await unresponsive.closed;
  }
  console.log('MANAGER CONSOLE OK: status, start, restart, stop, quit, lock release.');
  console.log('MANAGER RELEASES OK: built ZIP installs without Git, commits do not trigger updates, stable versions only, no downgrades, API errors, checksum failures, safe ZIP paths, private token redirects.');
  console.log('MANAGER UPDATER OK: protected data/config, external data, local edits, collision, rollback, recovery, failed flush/probe/start.');

  // Real game server, real auth/SQLite and WebSocket. Shut down while the
  // player is still connected, before the long autosave interval can run.
  const realData = path.join(temp, 'real-data');
  let output = '';
  live = new ManagedServer({ root, dataDir: realData, port: 0, host: '127.0.0.1',
    env: { VVC_AUTOSAVE_MS: '3600000', VVC_BOOTSTRAP_ADMIN: '' }, log: (line) => { output += `${line}\n`; } });
  await live.start();
  let origin = `http://127.0.0.1:${live.ready.port}`;
  const registered = await fetch(`${origin}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ name: 'Manager test', password: 'a secure test password' }) });
  assert.equal(registered.status, 201);
  await registered.json();
  const cookie = registered.headers.get('set-cookie').split(';')[0];
  socket = new WebSocket(origin.replace('http:', 'ws:'), { headers: { Origin: origin, Cookie: cookie } });
  const joined = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`join timed out: ${output}`)), 10000);
    socket.on('message', (raw) => {
      const message = JSON.parse(raw);
      if (message.t === 'welcome') socket.send(JSON.stringify({ t: 'identify', name: 'Manager test' }));
      if (message.t === 'identified') socket.send(JSON.stringify({ t: 'join', team: 'cleo', name: 'Manager test' }));
      if (message.t === 'joined') { clearTimeout(timer); resolve(); }
    });
    socket.on('error', reject);
  });
  await joined;
  await new Promise((resolve) => setTimeout(resolve, 150));
  const closed = once(socket, 'close');
  await live.stop();
  assert.equal((await closed)[0], 1012);
  assert.equal(live.lastExit.clean, true);
  assert.equal(live.lastExit.code, 0);
  const database = new DatabaseSync(path.join(realData, 'profiles.sqlite'), { readOnly: true });
  const profile = database.prepare('SELECT play_ms FROM profiles WHERE profile_id=1').get();
  assert.ok(profile.play_ms > 0, 'pending playtime persisted during graceful shutdown');
  assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  database.close();
  await live.start();
  origin = `http://127.0.0.1:${live.ready.port}`;
  const state = await fetch(`${origin}/api/auth/state`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie }, body: '{}' });
  assert.equal((await state.json()).authenticated, true, 'account/session survives restart');
  const profileBeforeProbe = await hash(path.join(realData, 'profiles.sqlite'));
  const probeData = path.join(temp, 'probe-data');
  const probe = new ManagedServer({ root, dataDir: probeData, port: 0, host: '127.0.0.1', log: silent });
  try {
    await probe.start({ performance: true });
    const feature = await fetch(`http://127.0.0.1:${probe.ready.port}/api/performance-test`);
    assert.equal((await feature.json()).ready, true);
  } finally { await probe.stop(); }
  assert.equal(await hash(path.join(realData, 'profiles.sqlite')), profileBeforeProbe, 'performance server uses separate data');
  await live.stop();
  console.log('MANAGER PROCESS OK: IPC readiness, WebSocket close 1012, final stats flush, SQLite integrity, authenticated restart, isolated performance server.');
} finally {
  socket?.terminate();
  if (live?.running) await live.stop();
  // Only this test's mkdtemp tree is removed, never repository data.
  await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
