import assert from 'node:assert/strict';
import { _electron as electron } from 'playwright-core';
import { mkdtemp, mkdir, writeFile, readFile, rename, realpath, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const scratch = await mkdtemp(path.join(os.tmpdir(), 'vvc-desktop-test-'));
const installation = path.join(scratch, 'Test Arena');
const data = path.join(scratch, 'isolated-player-data');
const output = path.join(root, 'tmp/server-manager-preview');
await mkdir(output, { recursive: true });
async function put(name, content) { const file = path.join(installation, name); await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, content); }
const portProbe = net.createServer();
await new Promise((resolve) => portProbe.listen(0, '127.0.0.1', resolve));
const port = portProbe.address().port;
await new Promise((resolve) => portProbe.close(resolve));
await put('package.json', JSON.stringify({ type: 'module', engines: { node: '24.22.2' } }));
await put('package-lock.json', '{}');
await put('manager.config.json', JSON.stringify({ port, dataDir: data, pollSeconds: 3600, nightlyRestart: null }));
await put('node_modules/express/package.json', '{}');
await put('node_modules/ws/package.json', '{}');
await put('server/index.js', `
  import http from 'node:http';
  import path from 'node:path';
  import { mkdir, appendFile } from 'node:fs/promises';
  import { appendFileSync } from 'node:fs';
  import { ResourceMonitor } from ${JSON.stringify(pathToFileURL(path.join(root, 'server/resource-monitor.js')).href)};
  const data = process.env.VVC_DATA_DIR;
  await mkdir(data, {recursive:true});
  const server = http.createServer((req,res) => res.end('Test arena'));
  const monitor = new ResourceMonitor(server);
  server.listen(Number(process.env.PORT), '127.0.0.1', () => process.send({type:'vvc:ready',protocol:1,resources:1,pid:process.pid,port:server.address().port}));
  async function stop() {
    await appendFile(path.join(data, 'stops.txt'), 'saved\\n');
    server.close(() => process.connected ? process.send({type:'vvc:stopped',ok:true}, () => process.exit(0)) : process.exit(0));
  }
  process.on('message', (message) => {
    if (message.type === 'vvc:shutdown') void stop();
    if (message.type === 'vvc:metrics-pause') monitor.pause();
    if (message.type === 'vvc:metrics') {
      appendFileSync(path.join(data, 'samples.txt'), String(message.reset) + '\\n');
      process.send({type:'vvc:metrics',id:message.id,...monitor.sample(message.reset)});
    }
  });
  process.on('disconnect', stop);
`);

let application;
const failures = [];
async function launch() {
  const { ELECTRON_RUN_AS_NODE: _nodeMode, ...environment } = process.env;
  application = await electron.launch({
    executablePath: process.env.VVC_DESKTOP_EXE || path.join(root, 'apps/server-manager/node_modules/electron/dist/electron.exe'),
    args: process.env.VVC_DESKTOP_EXE ? [] : [path.join(root, 'apps/server-manager')],
    env: { ...environment, VVC_MANAGER_TEST_HOME: path.join(scratch, 'app-settings'), VVC_DATA_DIR: '', VVC_BOOTSTRAP_ADMIN: '' },
    timeout: 30000,
  });
  const page = await application.firstWindow();
  page.on('pageerror', (error) => failures.push(error.message));
  return page;
}
async function capture(name) {
  await (await application.firstWindow()).screenshot({ path: path.join(output, name) });
}
async function waitResources(predicate) {
  const page = await application.firstWindow();
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const r = (await page.evaluate(() => window.manager.invoke('snapshot'))).state?.resources;
    if (r && predicate(r)) return r;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Timed out waiting for resource state');
}
try {
  const packaged = process.env.VVC_DESKTOP_EXE;
  let page = await launch();
  // Windows needs a composited window for reliable native screenshots.
  await application.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].show(); });
  await page.waitForSelector('#welcome-select:not([disabled])');
  const firstRun = await page.evaluate(() => window.manager.invoke('snapshot'));
  assert.equal(firstRun.selectedRoot, null);
  assert.equal(firstRun.connected, false);
  assert.equal(firstRun.loading, false);
  assert.equal(firstRun.state, null);
  assert.equal(await page.locator('#reconnect').isVisible(), false);
  await assert.rejects(readFile(path.join(installation, '.server-manager/manager.lock')), { code: 'ENOENT' });
  await page.evaluate(() => document.fonts.ready);
  await capture(packaged ? 'packaged-welcome.png' : 'welcome.png');
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
  assert.equal(await page.evaluate(() => typeof window.process), 'undefined');
  await assert.rejects(page.evaluate(() => window.manager.invoke('command', 'arbitrary-shell-command')), /inte tillåtet/);
  if (await page.locator('#dismiss-notice').isVisible()) await page.locator('#dismiss-notice').click();
  await application.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }); }, installation);
  await page.locator('#welcome-select').click();
  await page.waitForSelector('#server-panel:not([hidden])');
  await page.waitForSelector('[data-command="start"]:not([disabled])');
  assert.equal(await page.locator('#server-status').textContent(), 'Servern är stoppad', 'connecting never starts a server');
  await page.locator('[data-command="start"]').click();
  await page.waitForFunction(() => document.querySelector('#server-status').textContent === 'Servern är igång');
  await page.waitForSelector('[data-command="restart"]:not([disabled])');
  await waitResources((r) => r.status === 'live' && Number.isFinite(r.cpuPercent));
  assert.match(await page.locator('#metric-cpu').textContent(), /%/);
  assert.match(await page.locator('#metric-memory').textContent(), /MB/);
  assert.match(await page.locator('#metric-network').textContent(), /↓.*↑/);
  // Another focused window must not pause a visible manager.
  const beforeBlur = (await page.evaluate(() => window.manager.invoke('snapshot'))).state.resources.sampledAt;
  await application.evaluate(async ({ BrowserWindow }) => {
    const other = new BrowserWindow({ width: 300, height: 200, show: false });
    await other.loadURL('about:blank');
    other.show();
    other.focus();
  });
  await waitResources((r) => r.sampledAt > beforeBlur);
  assert.equal(await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL() === 'vvc://manager/index.html').isFocused()), false);
  await application.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL() !== 'vvc://manager/index.html') w.destroy();
  });
  // Both minimize and hide stop requests, while the owned game server stays up.
  for (const mode of ['minimize', 'hide']) {
    await application.evaluate(({ BrowserWindow }, method) => { BrowserWindow.getAllWindows()[0][method](); }, mode);
    await waitResources((r) => r.status === 'paused');
    await new Promise((resolve) => setTimeout(resolve, 100));
    const samples = await readFile(path.join(data, 'samples.txt'), 'utf8');
    await new Promise((resolve) => setTimeout(resolve, 2300));
    assert.equal(await readFile(path.join(data, 'samples.txt'), 'utf8'), samples, `${mode} pauses server sampling`);
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200);
    await application.evaluate(({ BrowserWindow }, method) => {
      const manager = BrowserWindow.getAllWindows()[0];
      if (method === 'minimize') manager.restore(); else manager.show();
    }, mode);
    await waitResources((r) => r.status === 'live' && r.cpuPercent === null && r.memoryBytes > 0);
    assert.equal((await readFile(path.join(data, 'samples.txt'), 'utf8')).trim().split('\n').at(-1), 'true', 'resume resets the baseline');
    await waitResources((r) => Number.isFinite(r.cpuPercent));
  }
  await capture(packaged ? 'packaged-running.png' : 'running.png');
  assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200);
  await page.locator('[data-command="restart"]').click();
  await page.waitForSelector('[data-command="restart"]:not([disabled])');
  assert.equal(await readFile(path.join(data, 'stops.txt'), 'utf8'), 'saved\n');
  await page.locator('[data-command="stop"]').click();
  await page.waitForSelector('[data-command="start"]:not([disabled])');
  assert.equal(await page.locator('#metric-cpu').textContent(), '—');
  assert.equal((await page.evaluate(() => window.manager.invoke('snapshot'))).state.resources.status, 'stopped');
  assert.equal(await readFile(path.join(data, 'stops.txt'), 'utf8'), 'saved\nsaved\n');
  await page.locator('[data-page="releases"]').click();
  await page.locator('#auto-toggle').check();
  await page.waitForFunction(() => !document.querySelector('#auto-toggle').disabled);
  assert.equal((await page.evaluate(() => window.manager.invoke('snapshot'))).state.autoUpdate, true);
  await page.locator('#auto-toggle').uncheck();
  await page.waitForFunction(() => !document.querySelector('#auto-toggle').disabled);
  await capture(packaged ? 'packaged-releases.png' : 'releases.png');
  await page.locator('[data-page="performance"]').click();
  await capture('performance.png');
  await page.locator('[data-page="logs"]').click();
  await page.locator('#log-filter').fill('Servern kör');
  assert.ok(await page.locator('.log-line').count() >= 2);
  await page.locator('#log-filter').fill('');
  await capture('logs.png');
  await page.locator('[data-page="overview"]').click();
  await page.locator('[data-command="start"]').click();
  await page.waitForSelector('[data-command="restart"]:not([disabled])');
  const closed = application.waitForEvent('close');
  await application.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
  await closed;
  application = null;
  assert.equal(await readFile(path.join(data, 'stops.txt'), 'utf8'), 'saved\nsaved\nsaved\n', 'closing the desktop app gracefully saves its server');
  await assert.rejects(readFile(path.join(installation, '.server-manager/manager.lock')), { code: 'ENOENT' });

  // Reopening uses the saved folder without a dialog or an extra click.
  page = await launch();
  await page.waitForSelector('#server-panel:not([hidden])');
  await page.waitForSelector('[data-command="start"]:not([disabled])');
  const reconnected = await page.evaluate(() => window.manager.invoke('snapshot'));
  assert.equal(reconnected.selectedRoot, await realpath(installation));
  assert.equal(reconnected.state.root, reconnected.selectedRoot);
  assert.equal(reconnected.connected, true);
  assert.equal(reconnected.state.running, false, 'automatic connection never starts the game server');
  assert.equal(reconnected.state.performance.running, false);
  assert.equal(await page.locator('#server-status').textContent(), 'Servern är stoppad');
  await assert.rejects(fetch(`http://127.0.0.1:${port}/`));
  await application.close();
  application = null;
  await assert.rejects(readFile(path.join(installation, '.server-manager/manager.lock')), { code: 'ENOENT' });

  // A moved/deleted folder keeps the app usable and the saved choice retryable.
  const moved = `${installation}-moved`;
  await rename(installation, moved);
  page = await launch();
  await page.waitForFunction(() => document.querySelector('#notice-copy').textContent.includes('Kunde inte ansluta till den senaste serverkatalogen'));
  await page.waitForSelector('#welcome-select:not([disabled])');
  const missing = await page.evaluate(() => window.manager.invoke('snapshot'));
  assert.equal(missing.connected, false);
  assert.equal(missing.loading, false);
  assert.equal(missing.selectedRoot, reconnected.selectedRoot);
  assert.equal(await page.locator('#reconnect').isVisible(), true);
  await rename(moved, installation);
  await page.locator('#reconnect').click();
  await page.waitForSelector('#server-panel:not([hidden])');
  await page.waitForSelector('[data-command="start"]:not([disabled])');
  assert.equal((await page.evaluate(() => window.manager.invoke('snapshot'))).state.running, false);
  await application.close();
  application = null;
  await assert.rejects(readFile(path.join(installation, '.server-manager/manager.lock')), { code: 'ENOENT' });
  assert.deepEqual(failures, []);
  console.log(`DESKTOP MANAGER OK (${packaged ? 'packaged EXE' : 'development'}): first run, automatic reconnection without starting servers, missing-folder recovery, resource values, unfocused sampling, minimize/hide pause, resume baseline, folder selection, isolated renderer, start/restart/stop, release controls, log filter, graceful window close and lock release.`);
} catch (error) {
  console.error('Desktop test failed:', error);
  if (application) {
    try { console.error('Desktop state:', JSON.stringify(await (await application.firstWindow()).evaluate(() => window.manager.invoke('snapshot')))); } catch {}
  }
  throw error;
} finally {
  if (application) {
    // Ask the owned fixture to shut down before closing Electron, even if a UI
    // assertion fails. This never targets the real installation or data.
    try {
      const page = await application.firstWindow();
      await page.waitForFunction(async () => !(await window.manager.invoke('snapshot')).state?.busy);
      await page.evaluate(() => window.manager.invoke('disconnect'));
    } catch {}
    await application.close();
  }
  await rm(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
