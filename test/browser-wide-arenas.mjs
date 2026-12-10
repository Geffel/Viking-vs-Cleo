import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { MAPS, mapLayoutFor, PLAYER } from '../shared/constants.js';
import { startTestServer } from './test-server.mjs';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(existsSync);
assert.ok(executablePath, 'Set VVC_BROWSER_PATH to a Chromium browser executable');
const output = 'tmp/previews/wide-arenas';
const selectedMaps = process.env.MAP_ID ? MAPS.filter(map => map.id === process.env.MAP_ID) : MAPS;
assert.ok(selectedMaps.length, `Unknown MAP_ID: ${process.env.MAP_ID}`);
let server, browser, currentPage;
try {
  await mkdir(output, { recursive: true });
  server = await startTestServer({ authenticatedProfiles: ['Wide arenas'] });
  browser = await launchTestBrowser({ executablePath, headless: true });
  for (const map of selectedMaps) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addCookies([{
      name: 'vvc_session', value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]), url: server.origin,
    }]);
    const page = await context.newPage();
    currentPage = page;
    page.setDefaultTimeout(15000);
    const errors = [], failures = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400 && /\/assets\//.test(response.url())) failures.push(response.url());
    });
    await page.goto(server.origin);
    await waitForTestSession(page);
    await page.locator('#training-mode').click();
    await page.locator('[data-character="cleo"]').click();
    await page.locator(`[data-map-id="${map.id}"]`).click();
    await page.waitForFunction(() => window.vvc?.net.self()?.g && window.vvc.renderer.world.w === 3200);
    await page.locator('#fight-overlay').waitFor({ state: 'hidden' });
    await page.locator('#hud').waitFor({ state: 'visible' });
    // The view transition activates gameplay input after showing the HUD.
    await page.waitForTimeout(1500);
    await page.waitForFunction(() => {
      const r = window.vvc.renderer;
      return r.arena && r.terrain.every(p => r.terrainImages.get(p.asset));
    });
    const layout = mapLayoutFor(map.id);
    const [first, second] = layout.platforms.filter(p => !p.ground);
    const initialCamera = await page.evaluate(() => window.vvc.renderer.camera.x);
    async function walkTo(center) {
      const current = await page.evaluate(() => window.vvc.net.self().x + 15);
      const direction = Math.sign(center - current);
      if (Math.abs(center - current) > 8) {
        const key = direction > 0 ? 'ArrowRight' : 'ArrowLeft';
        await page.keyboard.down(key);
        await page.waitForFunction(({ stop, direction }) => {
          const x = window.vvc.net.self().x + 15;
          return direction > 0 ? x >= stop : x <= stop;
        }, { stop: center - direction * Math.min(24, Math.abs(center - current) / 2), direction });
        await page.keyboard.up(key);
        await page.waitForFunction(() => Math.abs(window.vvc.net.self()?.vx ?? 1) < 0.1);
      }
    }
    async function jumpTo(target) {
      await page.waitForTimeout(120);
      // Take off beside the platform and clear its solid underside before
      // moving across the edge. All actions go through real keyboard input.
      await page.keyboard.press('Space');
      await page.waitForFunction(y => window.vvc.net.self()?.y + 44 <= y, target.y);
      await page.keyboard.down('ArrowRight');
      await page.waitForFunction(y => {
        const p = window.vvc.net.self();
        return p?.g && Math.abs(p.y + 44 - y) < 1;
      }, target.y);
      await page.keyboard.up('ArrowRight');
      await page.waitForFunction(() => Math.abs(window.vvc.net.self()?.vx ?? 1) < 0.1);
      const p = await page.evaluate(() => window.vvc.net.self());
      assert.ok(p.x >= target.x && p.x + PLAYER.w <= target.x + target.w,
        `${map.id}: the whole fighter lands on ${target.id}`);
    }
    await walkTo(first.x - 35);
    await jumpTo(first);
    await walkTo(Math.max(first.x + 35, Math.min(second.x - 35, first.x + first.w - 35)));
    await jumpTo(second);
    await page.screenshot({ path: `${output}/${map.id}-playing-west.png` });
    // Drop to the ground, then cross the full width using real keyboard input.
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(300);
    }
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => window.vvc.net.self()?.x > 2970, null, { timeout: 20000 });
    await page.keyboard.up('ArrowRight');
    await page.waitForFunction(x => window.vvc.renderer.camera.x > x + 1200, initialCamera);
    await page.screenshot({ path: `${output}/${map.id}-playing-east.png` });

    const shared = await page.evaluate(() => {
      const r = window.vvc.renderer;
      r.camera = null;
      r.localPlayerIds = new Set([1, 2]);
      r.updateCamera([{ i: 1, x: 30, y: 856 }, { i: 2, x: 3130, y: 856 }], 16.67);
      return { ...r.camera };
    });
    assert.ok(shared.zoom >= 0.5 && shared.zoom < 0.55, `${map.id}: shared screen must fit both edges`);
    assert.ok(Math.abs(shared.x - 1600) < 100);
    assert.deepEqual(errors, [], `${map.id}: browser errors`);
    assert.deepEqual(failures, [], `${map.id}: missing assets`);
    await context.close();
    console.log(`BROWSER WIDE ARENA OK ${map.name}: training selection, terrain loading, two keyboard jumps, full crossing, camera follow and shared-screen zoom`);
  }
  const preview = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  currentPage = preview;
  const previewErrors = [];
  preview.on('pageerror', error => previewErrors.push(error.message));
  await preview.goto(pathToFileURL(path.resolve('public/wide-arenas-preview.html')).href);
  for (const map of selectedMaps) {
    await preview.getByRole('button', { name: map.name, exact: true }).click();
    await preview.waitForFunction(name => document.querySelector('#caption').textContent.startsWith(name), map.name);
    assert.equal(await preview.locator('#arena').evaluate(c => c.width), 3200);
    await preview.screenshot({ path: `${output}/${map.id}-overview.png` });
  }
  await preview.locator('#overview').uncheck();
  await preview.waitForFunction(() => document.querySelector('#arena').width === 1600);
  await preview.locator('#surfaces').check();
  await preview.locator('#position').evaluate(input => {
    input.value = '2400';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await preview.setViewportSize({ width: 390, height: 844 });
  assert.ok(await preview.locator('#arena').evaluate(c => c.getBoundingClientRect().right <= innerWidth));
  assert.deepEqual(previewErrors, []);
  console.log('WIDE ARENA PREVIEW OK: all panoramas, camera crop, collision overlay, file:// loading and mobile layout');
} catch (error) {
  if (currentPage && !currentPage.isClosed()) {
    console.error(await currentPage.evaluate(() => ({ player: window.vvc?.net.self(), camera: window.vvc?.renderer.camera })));
    await currentPage.screenshot({ path: `${output}/failure.png` });
  }
  throw error;
} finally {
  await browser?.close();
  await server?.stop();
}
