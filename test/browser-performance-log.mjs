import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchTestBrowser } from './test-browser.mjs';
import { ABILITIES, MAPS, PERFORMANCE_TEST, TEAM_IDS } from '../shared/constants.js';
import { startTestServer } from './test-server.mjs';

const browserPath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);

assert(browserPath, 'Ingen Chromium-baserad browser hittades. Satt VVC_BROWSER_PATH till dess executable.');

let server;
let browser;
try {
  server = await startTestServer({ timeScale: 20, env: { VVC_PERFORMANCE_ENABLED: '1' } });
  browser = await launchTestBrowser({ executablePath: browserPath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  await page.goto(`${server.origin}/performance-test`, { waitUntil: 'domcontentloaded', timeout: 10_000 });
  await page.waitForFunction(() => window.vvc?.net.connected);

  await page.locator('#performance-mode').click();
  await page.locator('#performance-max-bots').fill('4');
  await page.locator('#performance-form').evaluate((form) => form.requestSubmit());
  await page.locator('#match-room').waitFor({ state: 'visible', timeout: 10_000 });
  await page.locator('[data-character="cleo"]').click();
  await page.locator('#map-vote').waitFor({ state: 'visible', timeout: 10_000 });
  await page.locator('[data-map-id]').first().click();
  await page.waitForFunction(() => window.vvc.net.latest?.players.size === 5, null, { timeout: 10_000 });
  const supportTeams = await page.evaluate(() => [...window.vvc.net.latest.players.values()]
    .filter((player) => player.n.startsWith('Perf Bot ') && player.tm === 'diora')
    .map((player) => player.bt));
  assert.deepEqual([...new Set(supportTeams)].sort(), [...TEAM_IDS].sort(),
    'the browser receives at least one Diora bot on each team');

  await page.waitForFunction(() => window.vvc.net.match?.phase === 'playing');
  await page.evaluate(() => window.vvc.net.send({ t: 'act', a: 'a3' }));
  const normalCooldown = ABILITIES.cleo.a3.cooldown;
  const cooldown = await page.waitForFunction((expected) => {
    const remaining = window.vvc.net.self()?.cd?.a3;
    return remaining > expected * 0.75 && remaining;
  }, normalCooldown, { timeout: 5000 });
  assert.ok(await cooldown.jsonValue() <= normalCooldown,
    'performance abilities retain the ordinary gameplay cooldown');

  const downloadPromise = page.waitForEvent('download');
  await page.evaluate(() => window.vvc.netDebug.download());
  const download = await downloadPromise;
  // Streams work for both a standalone browser and a shared-browser connection.
  const report = await download.createReadStream();
  const rows = Buffer.concat(await report.toArray()).toString('utf8').trim().split('\n').map((line) => JSON.parse(line));
  const meta = rows[0];
  const measured = rows.find((row) => row.type === 'sample' && row.metrics?.frameSamples > 0);

  assert.equal(meta.type, 'meta');
  assert.equal(meta.version, 2);
  assert.equal(meta.testConditions.type, 'visual-performance-test');
  assert.equal(meta.testConditions.configuredBots, 4);
  assert.equal(meta.testConditions.observedBots, 4);
  assert.equal(meta.testConditions.observedPlayers, 5);
  assert.deepEqual(meta.testConditions.map, { id: MAPS[0].id, name: MAPS[0].name });
  assert.deepEqual(meta.testConditions.botSetup, {
    minBots: PERFORMANCE_TEST.minBots,
    maxBots: PERFORMANCE_TEST.maxBots,
    abilityCooldownCapMs: 0,
    attackDelayMs: [PERFORMANCE_TEST.attackDelayMinMs, PERFORMANCE_TEST.attackDelayMaxMs],
    abilityDelayMs: [PERFORMANCE_TEST.abilityDelayMinMs, PERFORMANCE_TEST.abilityDelayMaxMs],
    engageDistance: PERFORMANCE_TEST.engageDistance,
  });
  assert.deepEqual(meta.testConditions.client.viewport, { width: 1280, height: 720 });
  assert.equal(rows.some((row) => row.match?.maxBots === 4), true,
    'varje sampelrad ska behalla det konfigurerade botantalet');
  assert.equal(Number.isFinite(measured?.metrics?.frameMsP99), true,
    'rapporten ska innehalla faktisk renderarbetstid p99');
  assert.equal(Number.isFinite(measured?.metrics?.frameIntervalMsP95), true,
    'rapporten ska mata bildintervall separat fran renderarbetstid');

  await context.close();
  console.log('BROWSER PERFORMANCE LOG TEST OK: exporterad visuell testrapport innehaller bot- och miljofoerutsattningar');
} finally {
  await browser?.close();
  await server?.stop();
}
