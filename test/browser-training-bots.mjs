import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { TEAM_IDS } from '../shared/constants.js';
import { startTestServer } from './test-server.mjs';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);
assert(executablePath, 'Set VVC_BROWSER_PATH to a Chromium browser executable');

let server, browser;
try {
  server = await startTestServer({ timeScale: 20, authenticatedProfiles: ['Bot browser'],
    env: { VVC_PERFORMANCE_ENABLED: '0' } });
  browser = await launchTestBrowser({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addCookies([{ name: 'vvc_session', value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]), url: server.origin }]);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const send = WebSocket.prototype.send;
    window.__trainingFrames = [];
    WebSocket.prototype.send = function (raw) {
      window.__trainingFrames.push(JSON.parse(raw));
      return send.call(this, raw);
    };
  });
  await page.goto(server.origin, { waitUntil: 'domcontentloaded' });
  // With optional CDN requests removed, DOM readiness can precede the
  // authenticated WebSocket. A training request needs that connection.
  await waitForTestSession(page);
  await page.locator('#training-mode').click();
  await page.locator('[data-character="cleo"]').click();
  await page.locator('[data-map-id="sakura_bridge"]').click();
  await page.waitForFunction(() => window.vvc?.net.match?.phase === 'playing');
  await page.locator('#training-bots-form').waitFor({ state: 'visible' });
  await page.locator('#fight-overlay').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#training-bot-count').inputValue(), '0');

  // Real clicks and number keys must edit settings without firing abilities.
  const frameStart = await page.evaluate(() => window.__trainingFrames.length);
  await page.locator('#training-bot-count').click();
  await page.locator('#training-bot-count').fill('');
  await page.keyboard.type('5');
  assert.equal(await page.locator('#training-bot-count').inputValue(), '5');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.vvc.net.match.trainingBotCount === 5
    && window.vvc.net.latest.players.size === 6);
  assert.ok(!await page.locator('#game-chat').evaluate(el => el.classList.contains('typing')),
    'Enter applies the bot setting without opening chat');
  const settingsFrames = await page.evaluate(start => window.__trainingFrames.slice(start), frameStart);
  assert.ok(!settingsFrames.some(m => ['act', 'actup'].includes(m.t)), 'settings do not trigger combat input');
  assert.ok(settingsFrames.some(m => m.t === 'setTrainingBotCount' && m.count === 5));
  const roster = await page.evaluate(() => {
    const net = window.vvc.net;
    return [...net.latest.players.values()].filter(p => p.i !== net.selfId).map(p => ({ team: p.bt, fighter: p.tm }));
  });
  assert.deepEqual(roster.map(p => p.team), Array.from({ length: 5 }, (_, index) => TEAM_IDS[index % TEAM_IDS.length]),
    'the selected total is distributed between both teams');
  for (const battleTeam of TEAM_IDS) {
    assert.ok(roster.some(p => p.team === battleTeam && p.fighter === 'diora'));
  }
  assert.match(await page.locator('#training-bots-hint').textContent(), /Both teams/);
  await page.waitForFunction(() => [...window.vvc.net.latest.players.values()]
    .some(p => p.n.startsWith('Training Bot ') && p.x < 800 && p.y > 500 && !p.d));
  await mkdir('tmp/previews/training-bots', { recursive: true });
  await page.screenshot({ path: 'tmp/previews/training-bots/combat.png' });

  await page.locator('[data-training-character="diora"]').click();
  await page.waitForFunction(() => window.vvc.net.self()?.tm === 'diora' && window.vvc.net.latest.players.size === 7);
  assert.equal(await page.locator('#training-bot-count').inputValue(), '5');
  assert.deepEqual(await page.evaluate(() => [...window.vvc.net.latest.players.values()]
    .filter(p => p.n.startsWith('Training Bot ')).map(p => ({ team: p.bt, fighter: p.tm }))), roster,
    'both battle teams are retained after a character switch');
  await page.locator('#training-bot-count').fill('0');
  await page.locator('#training-bots-form button').click();
  await page.waitForFunction(() => window.vvc.net.match.trainingBotCount === 0
    && window.vvc.net.latest.players.size === 3);
  assert.ok(await page.evaluate(() => [...window.vvc.net.latest.players.values()].some(p => p.n === 'Training dummy')));

  // Submitting restores keyboard control. Leaving training hides the controls.
  const beforeMove = await page.evaluate(() => window.__trainingFrames.length);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(start => window.__trainingFrames.slice(start).some(m => m.t === 'move' && m.r), beforeMove);
  await page.locator('#leave').click();
  await page.locator('#training-switch').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('BROWSER TRAINING BOTS OK: total count across both teams, Diora support, real controls, character switches and dummy restoration');
} finally {
  await browser?.close();
  await server?.stop();
}
