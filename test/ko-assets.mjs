import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';
import { FIGHTER_IDS } from '../shared/constants.js';

const teams = FIGHTER_IDS;
for (const team of teams) {
  const dir = `public/assets/${team}`;
  const manifest = JSON.parse(await fs.readFile(`${dir}/manifest.json`, 'utf8'));
  assert.deepEqual(manifest.polish?.ko, ['ko1.png', 'ko2.png', 'ko3.png'], `${team}: three KO poses`);
  const sizes = [];
  for (const file of manifest.polish.ko) {
    const { data, info } = await sharp(`${dir}/${file}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    sizes.push([info.width, info.height]);
    let opaque = 0;
    for (let i = 3; i < data.length; i += info.channels) if (data[i] > 0) opaque++;
    assert.ok(opaque > 100, `${team}/${file}: visible character`);
  }
  assert.ok(sizes.every(([w, h]) => w === sizes[0][0] && h === sizes[0][1]), `${team}: common KO canvas`);
}

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);
let server, browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['KO Tester'] });
  browser = await launchTestBrowser({ executablePath, headless: true });
  const context = await browser.newContext();
  await context.addCookies([{ name: 'vvc_session', value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]), url: server.origin }]);
  const page = await context.newPage();
  await page.goto(server.origin);
  await page.evaluate(() => window.vvc.renderer.animationsReady);
  assert.deepEqual(await page.evaluate(() => window.vvc.renderer.spriteErrors), []);
  await page.evaluate((teams) => {
    const r = window.vvc.renderer;
    const ctx = document.createElement('canvas').getContext('2d');
    const draws = [];
    const real = ctx.drawImage.bind(ctx);
    ctx.drawImage = (img, ...args) => { draws.push(img.src); real(img, ...args); };
    for (const [index, team] of teams.entries()) {
      const player = { i: index + 1, tm: team, d: 1, x: 200, y: 200, f: 1 };
      for (const [age, expected] of [[0, 'ko1.png'], [190, 'ko2.png'], [400, 'ko3.png']]) {
        r.deathAnims.set(player.i, { started: performance.now() - age });
        draws.length = 0;
        r.drawDefeated(ctx, player);
        if (!draws[0]?.includes(`/${team}/${expected}`)) throw new Error(`${team}: expected ${expected}, got ${draws[0]}`);
      }
    }
  }, teams);
  console.log(`KO ASSETS OK: ${teams.length} characters, three loaded and rendered poses each.`);
} finally {
  await browser?.close();
  await server?.stop();
}
