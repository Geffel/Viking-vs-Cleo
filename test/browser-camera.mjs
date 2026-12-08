import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);

assert(executablePath, 'Ingen Chromium-baserad browser hittades.');

let server;
let browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['Camera Test'] });
  browser = await launchTestBrowser({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addCookies([{
    name: 'vvc_session',
    value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]),
    url: server.origin,
  }]);
  const page = await context.newPage();
  await page.goto(server.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.vvc?.renderer);

  const result = await page.evaluate(async () => {
    const { SAKURA_BRIDGE_MAP } = await import('/shared/constants.js');
    const renderer = window.vvc.renderer;
    renderer.setMapLayout(SAKURA_BRIDGE_MAP);
    renderer.localPlayerIds = new Set([1]);
    const player = { i: 1, x: 1500, y: 760, d: false };
    renderer.updateCamera([player], 16.67);
    const initial = { ...renderer.camera };
    for (let i = 0; i < 80; i++) {
      player.x = 1500 + (i % 2 ? 18 : -18);
      player.y = 760 + (i % 2 ? 60 : -60);
      renderer.updateCamera([player], 16.67);
    }
    const jitter = { ...renderer.camera };
    renderer.updateCamera([], 16.67);
    const empty = { ...renderer.camera };
    player.x = 2050;
    player.y = 760;
    renderer.updateCamera([player], 16.67);
    const firstMove = { ...renderer.camera };
    for (let i = 0; i < 90; i++) renderer.updateCamera([player], 16.67);
    const settled = { ...renderer.camera };
    player.y = 280;
    for (let i = 0; i < 60; i++) renderer.updateCamera([player], 16.67);
    const highJump = { ...renderer.camera };
    renderer.setMapLayout({ ...SAKURA_BRIDGE_MAP });
    renderer.localPlayerIds = new Set([1, 2]);
    player.x = 100;
    renderer.updateCamera([player, { i: 2, x: 3000, y: 760, d: false }], 16.67);
    const shared = { ...renderer.camera };
    renderer.punch(13);
    const shake = [];
    for (let i = 0; i < 20; i++) {
      renderer.updateShake(16.67);
      shake.push({ x: renderer.shake.x, y: renderer.shake.y });
    }
    renderer.localPlayerIds = new Set([1]);
    const comboPositions = [];
    for (const [x, by, id] of [[110, 1, 2], [1600, 3, 2], [2950, 3, 2], [3160, 3, 2]]) {
      renderer.addFx({ k: 'combo', x, y: 760, by, id, team: 'viking', name: 'Crusher' });
      comboPositions.push({ x, bannerX: renderer.effects.at(-1).x });
    }
    return { initial, jitter, empty, firstMove, settled, highJump, shared, shake, comboPositions };
  });

  assert.equal(result.initial.zoom, 1, 'kameran ska inte zooma in vid ensam spelare');
  assert.ok(Math.abs(result.jitter.x - result.initial.x) < 1, 'positionsjitter ska inte flytta kameran i sidled');
  assert.ok(Math.abs(result.jitter.y - result.initial.y) < 1, 'små hopp ska inte guppa kameran');
  assert.ok(Math.abs(result.empty.x - result.jitter.x) < 1, 'tom spelarruta ska inte dra kameran mot mitten');
  assert.ok(result.firstMove.x > result.empty.x && result.firstMove.x - result.empty.x < 80,
    'en stor förflyttning ska börja mjukt');
  assert.ok(result.settled.x > result.firstMove.x + 300, 'kameran ska följa en varaktig förflyttning');
  assert.ok(result.highJump.y < result.settled.y - 100, 'kameran ska följa ett stort höjdbyte');
  assert.ok(result.shared.zoom >= 0.5 && result.shared.zoom < 0.55,
    'delad skärm ska zooma ut så båda lokala spelarna ryms');
  assert.ok(Math.abs(result.shared.y - 550) < 10,
    'kartan ska centreras lodrätt när den är lägre än skärmens synfält');
  assert.ok(result.shake.every(({ x, y }) => Math.abs(x) <= 13 * 0.35 && Math.abs(y) <= 13 * 0.2),
    'kameraskakningen ska vara begränsad');
  assert.deepEqual(result.comboPositions, [
    { x: 110, bannerX: 190 },
    { x: 1600, bannerX: 1600 },
    { x: 2950, bannerX: 2950 },
    { x: 3160, bannerX: 3010 },
  ], 'combo banner should stay at the hit on both sides of Sakura Bridge, including remote finishers');
  console.log('BROWSER CAMERA OK: lugn zon, mjuk följning, skakning och combo-skylt');
} finally {
  await browser?.close();
  await server?.stop();
}
