import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';
import { FROZEN_FJORD_MAP, PLAYER } from '../shared/constants.js';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(existsSync);
assert.ok(executablePath, 'Set VVC_BROWSER_PATH to a Chromium browser executable');

let server, browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['Ceiling jumper'] });
  browser = await launchTestBrowser({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addCookies([{
    name: 'vvc_session', value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]), url: server.origin,
  }]);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto(server.origin);
  await waitForTestSession(page);
  await page.locator('#training-mode').click();
  await page.locator('[data-character="cleo"]').click();
  await page.locator('[data-map-id="fjord"]').click();
  await page.waitForFunction(() => window.vvc?.net.self()?.g);
  await page.locator('#fight-overlay').waitFor({ state: 'hidden' });
  await page.locator('#hud').waitFor({ state: 'visible' });
  await page.waitForTimeout(1500);

  const platform = FROZEN_FJORD_MAP.platforms.find(p => p.id === 'west-low');
  const ground = FROZEN_FJORD_MAP.platforms.find(p => p.ground);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(x => window.vvc.net.self()?.x >= x, platform.x + 100);
  await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => Math.abs(window.vvc.net.self()?.vx ?? 1) < 0.1);

  // Sample authoritative snapshots throughout a real keyboard jump. Do not
  // inject position, velocity or input into the game or its player state.
  await page.evaluate(() => {
    window.__ceilingSamples = [];
    window.__ceilingSampler = setInterval(() => {
      const p = window.vvc.net.self();
      if (p) window.__ceilingSamples.push({ x: p.x, y: p.y, vy: p.vy, g: p.g });
    }, 5);
  });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__ceilingSamples.some(p => p.vy < 0));
  await page.waitForFunction(y => {
    const samples = window.__ceilingSamples;
    return samples.some(p => p.vy > 0) && samples.at(-1)?.g && samples.at(-1).y === y;
  }, ground.y - PLAYER.h);
  const samples = await page.evaluate(() => {
    clearInterval(window.__ceilingSampler);
    return window.__ceilingSamples;
  });
  const underside = platform.y + platform.h;
  assert.ok(samples.every(p => p.x + PLAYER.w > platform.x && p.x < platform.x + platform.w));
  assert.ok(samples.every(p => p.y >= underside), 'the head must never pass through the underside');
  // Snapshots arrive at 30 Hz, so the first sample after contact can already
  // include a few gravity ticks. Exact contact is covered by the logic tests.
  const minY = Math.min(...samples.map(p => p.y));
  assert.ok(minY < underside + 5, `the jump must reach the ceiling; min y ${minY}, underside ${underside}`);
  assert.ok(!samples.some(p => p.g && p.y === platform.y - PLAYER.h), 'the jump cannot land on the platform above');
  await context.close();
  console.log('BROWSER PLATFORM CEILING OK: real jump hits underside and returns to ground');
} finally {
  await browser?.close();
  await server?.stop();
}
