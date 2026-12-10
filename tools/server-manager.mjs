import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { mkdir, open, rm, appendFile, readFile } from 'node:fs/promises';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { ManagedServer, run, assertPortAvailable } from './server-manager/process.mjs';
import { Updater, DEFAULT_REPOSITORY } from './server-manager/updater.mjs';
import { readJson, plainPath, writeJson, exists } from './server-manager/files.mjs';

const argv = process.argv.slice(2);
const rootIndex = argv.indexOf('--root');
let selectedRoot;
if (rootIndex !== -1) {
  selectedRoot = argv[rootIndex + 1];
  if (!selectedRoot || selectedRoot.startsWith('--')) throw new Error('--root kräver en serverkatalog.');
  argv.splice(rootIndex, 2);
}
const root = path.resolve(selectedRoot || fileURLToPath(new URL('..', import.meta.url)));
const args = new Set(argv);
const ipcMode = args.has('--ipc');
if (ipcMode && !process.send) throw new Error('--ipc kräver en privat processkanal från Windows-programmet.');
function send(type, value = {}) { if (ipcMode && process.connected) process.send({ type, ...value }, () => {}); }
if (args.has('--help')) {
  console.log('Server manager: node tools/server-manager.mjs [--start] [--performance]\nKonfiguration: manager.config.json. Kommandon och säkerhetsmodell: docs/operations/SERVER_MANAGER.md');
  process.exit(0);
}
for (const arg of args) if (!['--start', '--performance', '--unlock', '--ipc'].includes(arg)) throw new Error(`Okänt argument: ${arg}`);
await import('./check-runtime.mjs');
const config = {
  repository: DEFAULT_REPOSITORY, port: 3000, pollSeconds: 300,
  autoUpdate: false, autoRestart: true, nightlyRestart: '02:00',
  ...await readJson(path.join(root, 'manager.config.json'), {}),
};
if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) throw new Error('port måste vara 1–65535.');
if (!Number.isInteger(config.pollSeconds) || config.pollSeconds < 30) throw new Error('pollSeconds måste vara minst 30.');
if (config.nightlyRestart !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(config.nightlyRestart)) throw new Error('nightlyRestart måste vara HH:MM eller null.');
for (const key of ['autoUpdate', 'autoRestart']) if (typeof config[key] !== 'boolean') throw new Error(`${key} måste vara true eller false.`);
const dataDir = path.resolve(root, process.env.VVC_DATA_DIR || config.dataDir || 'data');
const home = await plainPath(root, '.server-manager');
await mkdir(home, { recursive: true });
const lockFile = path.join(home, 'manager.lock');
function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; }
}
if (args.has('--unlock')) {
  const lock = await readJson(lockFile);
  if (lock && [lock.pid, lock.serverPid, lock.performancePid].some(alive)) throw new Error('Manager eller serverprocess kör fortfarande. Låset behålls.');
  await rm(lockFile, { force: true });
  console.log('Inaktivt managerlås borttaget. Starta panelen igen.');
  process.exit(0);
}
let lock;
try { lock = await open(lockFile, 'wx'); }
catch (error) {
  if (error.code === 'EEXIST') throw new Error('En manager kör redan eller lämnade ett lås. Använd --unlock efter att tidigare processer avslutats.');
  throw error;
}
await lock.writeFile(JSON.stringify({ pid: process.pid }));
await lock.close();
let terminal;
let finish;
const finished = new Promise((resolve) => { finish = resolve; });
let logging = Promise.resolve();
function log(message) {
  const line = `[${new Date().toLocaleString('sv-SE')}] ${message}`;
  console.log(line);
  send('log', { message: line });
  logging = logging.then(() => appendFile(path.join(home, 'manager.log'), `${line}\n`)).catch((error) => console.error(`Loggfel: ${error.message}`));
}
const server = new ManagedServer({ root, dataDir, port: config.port, log });
server.on('resources', (resources) => send('resources', { resources }));
let performanceServer = null;
const updater = new Updater({ root, dataDir, server, repository: config.repository, log });
if (config.branch) log('Inställningen branch används inte längre. Panelen bevakar publicerade stabila GitHub Releases.');
let busy = false;
let activeOperation = Promise.resolve();
let quitting = false;
let watch = true;
let autoUpdate = config.autoUpdate;
let desiredRunning = false;
let restartAttempts = 0;
let lastNight = '';
let sentRestartWarnings = new Set();
let lastRemote = '';
let pendingFatal = false;
let retryTimer;
let operation = null;
let startedAt = null;
let release = { current: null, latest: null, available: false, checkedAt: null, error: null };
let lastError = null;
const timers = [];

async function snapshot() {
  const pending = await updater.pending();
  return {
    root, dataDir, port: config.port, repository: config.repository, runtime: process.versions.node,
    running: server.running, ready: Boolean(server.ready), pid: server.running ? server.child.pid : null,
    startedAt: server.running ? startedAt : null, busy, operation, watch, autoUpdate,
    nightlyRestart: config.nightlyRestart, release, lastError,
    resources: server.resources,
    performance: { running: Boolean(performanceServer?.running), port: performanceServer?.ready?.port ?? null },
    pending: pending ? { phase: pending.phase, backup: pending.backup } : null,
    dependenciesReady: await exists(path.join(root, 'node_modules/express/package.json')) && await exists(path.join(root, 'node_modules/ws/package.json')),
  };
}
async function publishState() {
  if (ipcMode) send('state', { state: await snapshot() });
}

async function saveLock() {
  await writeJson(lockFile, { pid: process.pid, serverPid: server.running ? server.child.pid : null,
    performancePid: performanceServer?.running ? performanceServer.child.pid : null });
}
function exclusive(action, id, label = 'Arbetar') {
  if (busy) {
    const error = 'En operation pågår. Vänta tills den är klar.';
    log(error);
    if (id) send('result', { id, ok: false, error });
    return;
  }
  busy = true;
  operation = label;
  activeOperation = (async () => {
    let failure = null;
    try { await publishState(); await action(); lastError = null; }
    catch (error) { failure = error.message; lastError = failure; log(`FEL: ${error.message}`); }
    finally {
      try { if (!quitting) await saveLock(); } catch (error) { log(`Låsfil: ${error.message}`); }
      busy = false;
      operation = null;
      try { await publishState(); } catch (error) { log(error.message); }
      if (id) send('result', { id, ok: !failure, error: failure });
      if (!quitting) terminal?.prompt();
    }
  })();
  return activeOperation;
}
async function start() {
  await updater.requireIdle();
  const pkg = await readJson(path.join(root, 'package.json'));
  if (pkg?.engines?.node && pkg.engines.node !== process.versions.node) throw new Error(`Servern kräver Node ${pkg.engines.node}. Uppdatera Windows-programmets runtime först.`);
  desiredRunning = true;
  try { await server.start(); startedAt = Date.now(); log(`Servern kör på port ${server.ready.port}.`); }
  catch (error) { desiredRunning = false; throw error; }
}
async function stop() {
  desiredRunning = false;
  clearTimeout(retryTimer);
  await server.stop();
  log('Servern är stoppad.');
}
async function restart() {
  await stop();
  await start();
}
function scheduledRestartAt(now = new Date()) {
  if (!config.nightlyRestart) return null;
  const [hours, minutes] = config.nightlyRestart.split(':').map(Number);
  const at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at;
}
function announceRestartWarning(minutes) {
  const message = minutes === 1
    ? 'Server restart in 1 minute. Please finish your match.'
    : `Server restart in ${minutes} minutes. Please finish your match.`;
  if (server.announce(message)) log(`Skickade spelvarning: omstart om ${minutes} minuter.`);
}
function browser(url) {
  if (ipcMode) { send('open-performance', { url }); return; }
  const child = process.platform === 'win32'
    ? spawn('powershell.exe', ['-NoProfile', '-Command', `Start-Process -FilePath '${url}'`], { windowsHide: true, stdio: 'ignore' })
    : spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore' });
  child.on('error', () => log(`Öppna ${url} i webbläsaren.`));
}
async function performanceTest() {
  if (!performanceServer?.running) {
    performanceServer = new ManagedServer({ root, dataDir: path.join(home, `performance-${randomUUID()}`),
      port: 0, host: '127.0.0.1', log, env: { VVC_BOOTSTRAP_ADMIN: '', GAME_TIME_SCALE: '1' } });
    await performanceServer.start({ performance: true });
  }
  const url = `http://127.0.0.1:${performanceServer.ready.port}/performance-test`;
  log(`Prestandatest med separat testdata: ${url}`);
  browser(url);
}
async function update() {
  if (performanceServer?.running) throw new Error('Stoppa prestandatestet med perf-stop före uppdatering.');
  const prepared = await updater.prepare();
  if (!prepared) return log('Ingen nyare stabil release att installera. Kör check för detaljer.');
  try { await updater.apply(prepared); }
  catch (error) {
    autoUpdate = false;
    log('Automatisk installation pausad efter uppdateringsfelet.');
    if (await updater.pending()) { desiredRunning = false; pendingFatal = true; }
    throw error;
  }
  const installed = await updater.currentVersion();
  release = { ...release, current: installed.tag || installed.commit, available: false };
  startedAt = server.running ? Date.now() : null;
  log(ipcMode ? 'Serverversionen är uppdaterad. Windows-programmet uppdateras separat.' : 'Managerkoden läses om nästa gång panelen öppnas.');
}
async function check() {
  const result = await inspectRelease();
  log(`Installerad ${result.current} | GitHub ${result.latest ?? 'ingen release'} | ${result.reason}`);
  return result;
}
async function inspectRelease() {
  try {
    const result = await updater.check();
    release = { current: result.current, latest: result.latest, available: result.available, reason: result.reason, checkedAt: Date.now(), error: null };
    return result;
  } catch (error) {
    release = { ...release, available: false, checkedAt: Date.now(), error: error.message };
    throw error;
  }
}
async function status() {
  const transaction = await updater.pending();
  log(`Server: ${server.ready ? `KÖR (PID ${server.child.pid}, port ${server.ready.port})` : server.running ? 'STARTAR/STÄNGER' : 'STOPPAD'}\n` +
    `Data: ${dataDir}\nGitHub: ${config.repository}, publicerade stabila releases\n` +
    `Bevakning: ${watch ? 'på' : 'av'}, automatisk patch: ${autoUpdate ? 'på' : 'av'}\n` +
    `Nattlig restart: ${config.nightlyRestart ?? 'av'} (datorns lokala tid)\n` +
    `Uppdatering: ${transaction ? `${transaction.phase}, backup ${transaction.backup}` : 'ingen pågående transaktion'}\n` +
    `Prestandaserver: ${performanceServer?.ready ? `port ${performanceServer.ready.port}` : 'av'}`);
}
async function setSchedule(value) {
  if (value !== 'off' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('Använd schedule HH:MM eller schedule off.');
  config.nightlyRestart = value === 'off' ? null : value;
  sentRestartWarnings = new Set();
  await writeJson(path.join(root, 'manager.config.json'), config);
  log(`Schemalagd omstart ${config.nightlyRestart ? `aktiverad ${config.nightlyRestart}` : 'avstängd'} (datorns lokala tid).`);
  await publishState();
}
function help() {
  console.log(`
  start / stop / restart    Starta, spara och stoppa, eller starta om servern
  status                   Process, datakatalog och uppdateringsstatus
  schedule HH:MM|off       Schemalägg daglig omstart eller stäng av den
  check / update           Kontrollera GitHub Releases / installera ny release
  watch on|off             Slå på/av bevakning
  auto on|off              Automatisk installation vid ny release (nuvarande session)
  perf / perf-stop         Öppna / stoppa separat visuell prestandaserver
  benchmark                Kör tickmätning med temporär testdata
  install                  Installera låsta produktionsberoenden när servern är stoppad
  recover                  Återställ kod efter avbruten patch före aktivering
  logs                     Visa de senaste 50 loggraderna
  shutdown / quit / exit   Spara, stoppa båda servrarna och avsluta panelen
  help                     Visa kommandon
`);
}
async function quit() {
  desiredRunning = false;
  await server.stop();
  await performanceServer?.stop();
  quitting = true;
  for (const timer of timers) clearInterval(timer);
  clearTimeout(retryTimer);
  terminal?.close();
  finish();
}
async function command(line) {
  const [name, value, ...extra] = line.trim().toLowerCase().split(/\s+/);
  if (extra.length) throw new Error('För många argument. Skriv help.');
  if (!['watch', 'auto', 'schedule'].includes(name) && value) throw new Error('Kommandot tar inga argument.');
  switch (name) {
    case '': break;
    case 'help': help(); break;
    case 'status': await status(); break;
    case 'start': restartAttempts = 0; await start(); break;
    case 'stop': await stop(); break;
    case 'restart': restartAttempts = 0; await restart(); break;
    case 'check': await check(); break;
    case 'update': await update(); break;
    case 'watch': case 'auto':
      if (!['on', 'off'].includes(value)) throw new Error('Använd on eller off.');
      if (name === 'watch') watch = value === 'on'; else autoUpdate = value === 'on';
      await status(); break;
    case 'schedule': await setSchedule(value || ''); break;
    case 'perf': await updater.requireIdle(); await performanceTest(); break;
    case 'perf-stop': await performanceServer?.stop(); log('Prestandatest stoppat.'); break;
    case 'benchmark':
      await updater.requireIdle();
      log(await run(process.execPath, ['tools/measure-tick-baseline.mjs'], { cwd: root, log })); break;
    case 'install':
      await updater.requireIdle();
      if (server.running || performanceServer?.running) throw new Error('Stoppa båda servrarna före installation av beroenden.');
      await assertPortAvailable(server.port, server.host);
      log('Installerar produktionsberoenden från låsfilen...');
      await updater.npmInstall(root);
      log('Serverns beroenden är installerade.'); break;
    case 'recover': await updater.recover(); pendingFatal = false; break;
    case 'logs': console.log((await readFile(path.join(home, 'manager.log'), 'utf8')).split('\n').slice(-50).join('\n')); break;
    case 'quit': case 'exit': case 'shutdown': await quit(); break;
    default: throw new Error('Okänt kommando. Skriv help.');
  }
}

server.on('exit', ({ code, expected }) => {
  startedAt = null;
  void publishState().catch((error) => log(error.message));
  if (!expected) log(`Serverprocessen avslutades (kod ${code}).`);
  if (expected || !desiredRunning || quitting || busy || pendingFatal || !config.autoRestart) return;
  if (++restartAttempts > 3) { desiredRunning = false; log('Tre återstarter misslyckades. Kontrollera loggen och kör start.'); return; }
  retryTimer = setTimeout(() => { if (!busy && desiredRunning) void exclusive(start); }, 5000);
});

log('Viking vs Cleo — Server Manager');
if (!ipcMode) help();
try {
  const installed = await updater.currentVersion();
  release.current = installed.tag || (installed.commit ? `Git ${installed.commit.slice(0, 12)}` : null);
} catch (error) { log(`Versionsinformation: ${error.message}`); }
// Every operation shares the same gate, including timer-driven updates.
await exclusive(async () => {
  if (await updater.pending()) return status();
  if (args.has('--start')) await start();
  if (args.has('--performance')) await performanceTest();
});
if (ipcMode) {
  process.on('message', (message) => {
    if (message?.type === 'metrics-visibility' && typeof message.visible === 'boolean') {
      server.setMonitoringVisible(message.visible);
      return;
    }
    if (message?.type !== 'command' || typeof message.id !== 'string' || typeof message.command !== 'string' || message.command.length > 100) return;
    void exclusive(() => command(message.command), message.id, message.command);
  });
  process.on('disconnect', () => { if (!quitting) void activeOperation.then(() => exclusive(quit)); });
  send('ready', { state: await snapshot() });
} else {
  terminal = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: 'vvc> ' });
  terminal.on('line', (line) => { void exclusive(() => command(line)); });
  terminal.on('SIGINT', () => { void exclusive(quit); });
}
process.on('SIGINT', () => { void exclusive(quit); });
process.on('SIGTERM', () => { void exclusive(quit); });
timers.push(setInterval(() => {
  if (!watch || busy || quitting || pendingFatal) return;
  void exclusive(async () => {
    const result = await inspectRelease();
    if (result.available && result.latest !== lastRemote) log(`Ny GitHub-release: ${result.latest}. Kör update för installation.`);
    lastRemote = result.latest;
    if (result.available && autoUpdate) await update();
  });
}, config.pollSeconds * 1000));
timers.push(setInterval(() => {
  if (busy || quitting || pendingFatal || !server.ready || !config.nightlyRestart) return;
  const now = new Date();
  const target = scheduledRestartAt(now);
  const seconds = Math.ceil((target - now) / 1000);
  const key = `${target.toDateString()}`;
  for (const minutes of [10, 5, 1]) {
    const warningKey = `${key}:${minutes}`;
    if (seconds <= minutes * 60 && seconds > minutes * 60 - 10 && !sentRestartWarnings.has(warningKey)) {
      sentRestartWarnings.add(warningKey);
      announceRestartWarning(minutes);
    }
  }
  const dueKey = `${now.toDateString()}:${config.nightlyRestart}`;
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (hhmm === config.nightlyRestart && lastNight !== dueKey) {
    lastNight = dueKey;
    void exclusive(restart);
  }
}, 1000));
terminal?.prompt();
if (ipcMode) await finished;
else await new Promise((resolve) => terminal.once('close', resolve));
await activeOperation;
// Closing stdin is also a controlled shutdown. On save failure keep the lock
// and process ownership information for an operator, rather than force killing.
if (!quitting) {
  try { await quit(); }
  catch (error) { log(`Kunde inte stänga: ${error.message}`); process.exitCode = 1; }
}
for (const timer of timers) clearInterval(timer);
clearTimeout(retryTimer);
await saveLock();
await logging;
if (!server.running && !performanceServer?.running) await rm(lockFile);
if (ipcMode && process.connected && !server.running && !performanceServer?.running) process.disconnect();
