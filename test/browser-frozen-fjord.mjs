import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';
import { FROZEN_FJORD_MAP as layout, PLAYER } from '../shared/constants.js';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(existsSync);
assert.ok(executablePath, 'Set VVC_BROWSER_PATH to a Chromium browser executable');
const output = 'tmp/previews/frozen-fjord';
let server, browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['Fjord browser'] });
  browser = await launchTestBrowser({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([{
    name: 'vvc_session', value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]), url: server.origin,
  }]);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [], failed = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && /\/assets\/(fjord\/|arenas\/fjord\/|frozen_fjord)/.test(response.url())) failed.push(response.url());
  });
  await mkdir(output, { recursive: true });
  await page.goto(server.origin);
  await waitForTestSession(page);
  await page.locator('#training-mode').click();
  await page.locator('[data-character="cleo"]').click();
  await page.locator('[data-map-id="fjord"]').click();
  await page.waitForFunction(() => window.vvc?.net.self()?.g && window.vvc.renderer.world.w === 3200);
  await page.locator('#fight-overlay').waitFor({ state: 'hidden' });
  await page.locator('#hud').waitFor({ state: 'visible' });
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => window.vvc.renderer.arena && [...window.vvc.renderer.terrainImages.values()].every(Boolean));
  await page.waitForFunction(() => window.vvc.renderer.camera?.x < 1100);
  const initial = await page.evaluate(() => ({
    camera: { ...window.vvc.renderer.camera },
    terrain: window.vvc.renderer.terrain.map(piece => piece.asset),
  }));
  assert.ok(initial.terrain.every(asset => !asset.includes('grass')));
  assert.ok(initial.terrain.includes('/assets/fjord/v2/timber-post.svg'));
  await page.screenshot({ path: `${output}/playing-west.png` });

  // Both full ascents use real input through prediction, websocket and server
  // collision. Walk between takeoffs; never inject player state.
  async function walkTo(center, feetY) {
    const current = await page.evaluate(() => window.vvc.net.self().x + 15);
    const direction = Math.sign(center - current);
    if (Math.abs(center - current) > 8) {
      const key = direction > 0 ? 'ArrowRight' : 'ArrowLeft';
      await page.keyboard.down(key);
      // Allow for normal ground braking after releasing the movement key.
      await page.waitForFunction(({ stop, direction }) => {
        const x = window.vvc.net.self().x + 15;
        return direction > 0 ? x >= stop : x <= stop;
      }, { stop: center - direction * 24, direction });
      await page.keyboard.up(key);
      await page.waitForFunction(() => Math.abs(window.vvc.net.self()?.vx ?? 1) < 0.1);
    }
    const p = await page.evaluate(() => window.vvc.net.self());
    assert.ok(p.g && Math.abs(p.y + PLAYER.h - feetY) < 1, `walk to ${center} must stay on y=${feetY}`);
  }
  async function jumpTo(id, direction = 0) {
    const target = layout.platforms.find(p => p.id === id);
    await page.waitForTimeout(120);
    const key = direction > 0 ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.press('Space');
    await page.waitForFunction(y => window.vvc.net.self()?.y + 44 <= y,
      target.y);
    if (direction) await page.keyboard.down(key);
    await page.waitForFunction(y => {
      const p = window.vvc.net.self();
      return p?.g && Math.abs(p.y + 44 - y) < 1;
    }, target.y);
    if (direction) await page.keyboard.up(key);
    await page.waitForFunction(() => Math.abs(window.vvc.net.self()?.vx ?? 1) < 0.1);
    const p = await page.evaluate(() => window.vvc.net.self());
    assert.ok(p.x >= target.x && p.x + PLAYER.w <= target.x + target.w, `whole fighter fits on ${id}`);
  }
  for (const side of ['west', 'east']) {
    const direction = side === 'west' ? 1 : -1;
    const mirror = x => side === 'west' ? x : layout.world.w - x;
    await walkTo(mirror(425), 900);
    await jumpTo(`${side}-low`, direction);
    await walkTo(mirror(790), 760);
    await jumpTo(`house-${side}-high`, direction);
    await walkTo(mirror(1100), 630);
    await jumpTo('longhouse-roof', direction);
    if (side === 'west') {
      await page.waitForFunction(initialX => window.vvc.renderer.camera?.x > initialX + 150, initial.camera.x);
      await page.screenshot({ path: `${output}/playing-roof.png` });
    }
    await walkTo(mirror(1225), 575);
    await jumpTo(`roof-${side}-upper`, direction);
    await page.screenshot({ path: `${output}/playing-${side}-upper.png` });
    await walkTo(mirror(1445), 420);
    await jumpTo('fortress-summit', direction);
    await page.screenshot({ path: `${output}/playing-${side}-summit.png` });
    if (side === 'west') {
      // Descend through the central gap, then cross to the other forecourt.
      await walkTo(1600, 270);
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(() => window.vvc.net.self()?.g && Math.abs(window.vvc.net.self().y + 44 - 575) < 1);
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(() => window.vvc.net.self()?.g && Math.abs(window.vvc.net.self().y + 44 - 900) < 1);
      await walkTo(3080, 900);
      await page.screenshot({ path: `${output}/playing-east.png` });
    }
  }

  const shared = await page.evaluate(() => {
    const r = window.vvc.renderer;
    r.setMapLayout({ ...r.layout });
    r.localPlayerIds = new Set([1, 2]);
    const players = [{ i: 1, x: 75, y: 856 }, { i: 2, x: 3095, y: 856 }];
    for (let frame = 0; frame < 90; frame++) r.updateCamera(players, 16.67);
    return { ...r.camera };
  });
  assert.ok(shared.zoom >= 0.5 && shared.zoom < 0.55, 'shared screen must fit both sides');
  await page.goto(`${server.origin}/frozen-fjord-preview.html`);
  await page.locator('#background').evaluate(image => image.decode());
  assert.equal(await page.locator('#background').evaluate(image => image.naturalWidth), 3200);
  await page.screenshot({ path: `${output}/overview.png`, fullPage: true });
  await page.getByRole('button', { name: 'Kameravy', exact: true }).click();
  for (const x of [0, 800, 1600]) {
    await page.locator('#camera-position').evaluate((input, value) => {
      input.value = String(value); input.dispatchEvent(new Event('input'));
    }, x);
    await page.screenshot({ path: `${output}/camera-${x}.png`, fullPage: true });
  }
  await page.getByRole('button', { name: 'Visa fästningen', exact: true }).click();
  await page.locator('#background').evaluate(image => image.decode());
  assert.match(await page.locator('#background').getAttribute('src'), /frozen_fjord_background/);
  await page.getByRole('button', { name: 'Visa fästningen', exact: true }).click();
  await page.locator('#background').evaluate(image => image.decode());
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: `${output}/mobile.png`, fullPage: true });
  await page.goto(pathToFileURL(path.resolve('public/frozen-fjord-preview.html')).href);
  await page.locator('#background').evaluate(image => image.decode());
  assert.deepEqual(errors, []);
  assert.deepEqual(failed, []);
  console.log('BROWSER FROZEN FJORD OK: both complete keyboard ascents, central drop-through, forecourt crossing, camera follow, shared-screen bounds, timber loading, panorama/crops, background toggle, mobile and file preview');
} finally {
  await browser?.close();
  await server?.stop();
}
