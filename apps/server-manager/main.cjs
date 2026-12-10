const { app, BrowserWindow, dialog, ipcMain, protocol, net, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { fork } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { randomUUID } = require('node:crypto');

app.setAppUserModelId('se.vikingvscleo.servermanager');
if (process.env.VVC_MANAGER_TEST_HOME) app.setPath('userData', process.env.VVC_MANAGER_TEST_HOME);
protocol.registerSchemesAsPrivileged([{ scheme: 'vvc', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const single = app.requestSingleInstanceLock();
if (!single) app.quit();

let window;
let worker;
let state = null;
let loading = false;
let closing = false;
let allowClose = false;
let preferences = {};
const logs = [];
const requests = new Map();
const commands = new Set(['start', 'stop', 'restart', 'check', 'update', 'perf', 'perf-stop', 'benchmark',
  'recover', 'install', 'watch on', 'watch off', 'auto on', 'auto off', 'schedule off']);
const repositoryRoot = path.resolve(__dirname, '../..');
const backend = app.isPackaged ? path.join(process.resourcesPath, 'backend') : repositoryRoot;
const runtime = app.isPackaged ? path.join(process.resourcesPath, 'runtime/node.exe')
  : path.join(repositoryRoot, '.runtime/node-v24.22.2-win-x64/node.exe');

function push(type, data) {
  if (window && !window.isDestroyed()) window.webContents.send('manager:event', { type, ...data });
}
function log(message) {
  const entry = { id: randomUUID(), time: Date.now(), message: String(message).slice(-20000) };
  logs.push(entry);
  if (logs.length > 500) logs.shift();
  push('log', { entry });
}
function current() {
  return { state, logs, selectedRoot: preferences.root || null, connected: Boolean(worker), loading, version: app.getVersion() };
}
function publish() { push('snapshot', { snapshot: current() }); }

function syncMetricsVisibility() {
  if (worker?.connected) worker.send({ type: 'metrics-visibility',
    visible: Boolean(window && !window.isDestroyed() && window.isVisible() && !window.isMinimized()),
  }, () => {});
}

async function savePreferences() {
  const file = path.join(app.getPath('userData'), 'preferences.json');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(`${file}.tmp`, JSON.stringify(preferences, null, 2));
  await fs.rename(`${file}.tmp`, file);
}

function request(command) {
  if (!worker?.connected) return Promise.reject(new Error('Anslut till en serverkatalog först.'));
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    requests.set(id, { resolve, reject });
    worker.send({ type: 'command', id, command }, (error) => {
      if (error) { requests.delete(id); reject(error); }
    });
  });
}

async function disconnect() {
  const child = worker;
  if (!child) return;
  if (state?.busy) throw new Error('Vänta tills den pågående operationen är klar.');
  const exited = new Promise((resolve) => child.once('close', resolve));
  await request('quit');
  await exited;
}

async function connect(selected) {
  if (loading) throw new Error('Anslutning pågår.');
  if (state?.running || state?.performance?.running) throw new Error('Stoppa servrarna innan du byter serverkatalog.');
  const root = await fs.realpath(selected);
  for (const name of ['package.json', 'package-lock.json', 'server/index.js']) {
    if (!(await fs.stat(path.join(root, name))).isFile()) throw new Error(`Serverkatalogen saknar ${name}.`);
  }
  await disconnect();
  loading = true;
  state = null;
  publish();
  try {
    await new Promise((resolve, reject) => {
      const child = fork(path.join(backend, 'tools/server-manager.mjs'), ['--ipc', '--root', root], {
        execPath: runtime, cwd: root, windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined },
      });
      worker = child;
      let ready = false;
      let output = '';
      child.stdout.on('data', (chunk) => { output = (output + chunk.toString()).slice(-8000); });
      child.stderr.on('data', (chunk) => { output = (output + chunk.toString()).slice(-8000); log(chunk.toString().trim()); });
      child.on('message', (message) => {
        if (worker !== child) return;
        if (message.type === 'resources') {
          if (state) state.resources = message.resources;
          push('resources', { resources: message.resources });
        }
        if (message.type === 'log') log(message.message);
        if (message.type === 'state' || message.type === 'ready') {
          state = message.state;
          publish();
        }
        if (message.type === 'ready') { ready = true; syncMetricsVisibility(); resolve(); }
        if (message.type === 'result') {
          const pending = requests.get(message.id);
          requests.delete(message.id);
          if (message.ok) pending?.resolve(); else pending?.reject(new Error(message.error || 'Operationen misslyckades.'));
        }
        if (message.type === 'open-performance') {
          // Only the owned worker chooses this ephemeral loopback address.
          if (/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/performance-test$/.test(message.url)) {
            void shell.openExternal(message.url).catch((error) => log(error.message));
          }
        }
      });
      child.once('error', reject);
      child.once('close', (code) => {
        if (worker === child) { worker = null; state = null; }
        for (const pending of requests.values()) pending.reject(new Error('Managerprocessen avslutades. Kontrollera loggen.'));
        requests.clear();
        if (!ready) reject(new Error(output.trim() || `Manager kunde inte starta (kod ${code}).`));
        else if (code !== 0) log(`Managerprocessen avslutades med kod ${code}.`);
        publish();
      });
    });
    preferences.root = root;
    await savePreferences();
  } finally { loading = false; publish(); }
}

async function openLocation(kind) {
  if (kind === 'help') {
    const file = app.isPackaged ? path.join(process.resourcesPath, 'help/DESKTOP_MANAGER.md')
      : path.join(repositoryRoot, 'docs/operations/DESKTOP_MANAGER.md');
    const error = await shell.openPath(file);
    if (error) throw new Error(error);
    return;
  }
  if (!state) throw new Error('Anslut till en serverkatalog först.');
  if (kind === 'game') {
    if (!state.ready) throw new Error('Servern är inte startad.');
    return shell.openExternal(`http://127.0.0.1:${state.port}/`);
  }
  const folder = { data: state.dataDir, logs: path.join(state.root, '.server-manager'), install: state.root }[kind];
  if (!folder || !(await fs.stat(folder)).isDirectory()) throw new Error('Katalogen finns inte ännu.');
  const error = await shell.openPath(folder);
  if (error) throw new Error(error);
}

async function invoke(action, payload) {
  switch (action) {
    case 'snapshot': return current();
    case 'select': {
      if (loading || state?.busy || state?.running || state?.performance?.running) throw new Error('Stoppa servrarna och vänta på pågående arbete innan du byter katalog.');
      const selected = await dialog.showOpenDialog(window, { title: 'Välj Viking vs Cleos serverkatalog', properties: ['openDirectory'], defaultPath: preferences.root });
      if (!selected.canceled && selected.filePaths[0]) await connect(selected.filePaths[0]);
      return current();
    }
    case 'connect':
      if (!preferences.root) throw new Error('Välj en serverkatalog först.');
      await connect(preferences.root);
      return current();
    case 'disconnect': await disconnect(); return current();
    case 'command':
      if (!commands.has(payload) && !/^schedule (?:([01]\d|2[0-3]):[0-5]\d)$/.test(payload)) throw new Error('Kommandot är inte tillåtet.');
      await request(payload);
      return current();
    case 'open': await openLocation(payload); return current();
    default: throw new Error('Okänd funktion.');
  }
}

app.on('second-instance', () => { if (window) { window.restore(); window.focus(); } });
app.on('before-quit', (event) => {
  if (!allowClose && worker) { event.preventDefault(); window?.close(); }
});

async function createWindow() {
  protocol.handle('vvc', (request) => {
    const url = new URL(request.url);
    if (url.hostname !== 'manager') return new Response('Not found', { status: 404 });
    const name = decodeURIComponent(url.pathname);
    const base = name.startsWith('/assets/') ? path.join(__dirname, 'assets') : path.join(__dirname, 'ui');
    const target = path.resolve(base, `.${name.startsWith('/assets/') ? name.slice(7) : name}`);
    if (!target.startsWith(`${base}${path.sep}`)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(target).href);
  });
  window = new BrowserWindow({
    width: 1240, height: 850, minWidth: 990, minHeight: 730, backgroundColor: '#080c16',
    title: 'VVC Server Manager', icon: path.join(__dirname, 'assets/icon.png'),
    show: !process.env.VVC_MANAGER_TEST_HOME, titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#080c16', symbolColor: '#b2bdcf', height: 40 },
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false },
  });
  window.setMenu(null);
  for (const event of ['show', 'hide', 'minimize', 'restore']) window.on(event, syncMetricsVisibility);
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  window.webContents.session.setPermissionCheckHandler(() => false);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());
  ipcMain.handle('manager:invoke', async (event, action, payload) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame
      || event.senderFrame.url !== 'vvc://manager/index.html') throw new Error('Otillåten avsändare.');
    try { return { ok: true, value: await invoke(action, payload) }; }
    catch (error) { log(`FEL: ${error.message}`); return { ok: false, error: error.message }; }
  });
  window.on('close', (event) => {
    if (allowClose || !worker) return;
    event.preventDefault();
    if (closing) return;
    if (loading || state?.busy) { push('notice', { message: 'En operation pågår. Vänta tills den är klar innan du avslutar.' }); return; }
    closing = true;
    push('notice', { message: 'Sparar och stänger servrarna innan programmet avslutas…' });
    void disconnect().then(() => { allowClose = true; app.quit(); }).catch((error) => {
      closing = false;
      push('notice', { message: `Programmet hålls öppet: ${error.message}` });
    });
  });
  await window.loadURL('vvc://manager/index.html');
}

app.whenReady().then(async () => {
  if (!single) return;
  try { preferences = JSON.parse(await fs.readFile(path.join(app.getPath('userData'), 'preferences.json'), 'utf8')); }
  catch { preferences = {}; }
  await createWindow();
  if (preferences.root) {
    try { await connect(preferences.root); }
    catch (error) {
      const message = `Kunde inte ansluta till den senaste serverkatalogen. Välj en serverkatalog eller försök ansluta igen. ${error.message}`;
      log(message);
      push('notice', { message });
    }
  }
}).catch((error) => { console.error(error); dialog.showErrorBox('VVC Server Manager', `Programmet kunde inte öppnas: ${error.message}`); app.exit(1); });
app.on('window-all-closed', () => { if (!worker) app.quit(); });
