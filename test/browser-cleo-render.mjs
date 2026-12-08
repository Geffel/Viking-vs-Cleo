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
  server = await startTestServer({ authenticatedProfiles: ['Cleo Render'] });
  browser = await launchTestBrowser({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addCookies([{
    name: 'vvc_session',
    value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]),
    url: server.origin,
  }]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(server.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.vvc?.renderer);
  await page.evaluate(() => window.vvc.renderer.animationsReady);
  await page.waitForFunction(() => window.vvc.renderer.sunFireProjectile?.complete
    && window.vvc.renderer.sunFireChanneling?.complete
    && window.vvc.renderer.sunFireBall?.complete
    && window.vvc.renderer.shieldIcon?.complete);

  const result = await page.evaluate(() => {
    const renderer = window.vvc.renderer;
    const base = {
      id: 1, x: 600, y: 380, tx: 860, ty: 380, f: 1, team: 'cleo',
      s: 1, c: 3, left: 2, r: 150, nh: 18, fh: 58,
    };
    const inspect = (kind) => {
      renderer.effects = [];
      renderer.behindEffects = [];
      renderer.addFx({ ...base, k: kind });
      const batches = renderer.effects.filter((effect) => effect.kind === 'cleo_sparks');
      return {
        front: renderer.effects.length,
        behind: renderer.behindEffects.length,
        batches: batches.length,
        particles: batches.reduce((sum, effect) => sum + effect.particles.length, 0),
      };
    };
    const cases = Object.fromEntries([
      'sun_fire_channel', 'sun_fire_release', 'sun_fire_hit', 'sand_blast',
      'charged_uppercut', 'power_shield', 'power_shield_hit', 'blink',
    ].map((kind) => [kind, inspect(kind)]));

    const cachePairs = [
      [renderer.cleoGlowSprite('sunChannel'), renderer.cleoGlowSprite('sunChannel')],
      [renderer.cleoSunTrailSprite(), renderer.cleoSunTrailSprite()],
      [renderer.cleoSunCrownSprite('#ffd166', 10), renderer.cleoSunCrownSprite('#ffd166', 10)],
      [renderer.cleoSolarBurstSprite(), renderer.cleoSolarBurstSprite()],
      [renderer.cleoPowerShieldSigilSprite(), renderer.cleoPowerShieldSigilSprite()],
      [renderer.cleoSandConeSprite(208, 18, 58), renderer.cleoSandConeSprite(208, 18, 58)],
      [renderer.cleoSandMoteSprite('rose', 0.4), renderer.cleoSandMoteSprite('rose', 0.4)],
    ];

    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    renderer.drawSunFireChannel(ctx, { sf: 1, f: 1, y: 330 }, 600);
    renderer.drawSunFireProjectile(ctx, { x: 700, y: 350, vx: 20, vy: 0, f: 1, s: 1, w: 78, h: 70, i: 1 });
    renderer.drawPowerShield(ctx, { ps: 3 }, 600, 350);
    renderer.effects = [];
    renderer.behindEffects = [];
    renderer.addFx({ ...base, k: 'sand_blast' });
    renderer.drawEffects(ctx, 16.67);

    return {
      assets: {
        shield: [renderer.shieldIcon.naturalWidth, renderer.shieldIcon.naturalHeight],
        ball: [renderer.sunFireBall.naturalWidth, renderer.sunFireBall.naturalHeight],
        channel: [renderer.sunFireChanneling.naturalWidth, renderer.sunFireChanneling.naturalHeight],
        projectile: [renderer.sunFireProjectile.naturalWidth, renderer.sunFireProjectile.naturalHeight],
      },
      cases,
      cachesReused: cachePairs.every(([first, second]) => first === second),
    };
  });

  assert.deepEqual(result.assets, {
    shield: [256, 256], ball: [256, 256], channel: [256, 256], projectile: [256, 256],
  });
  assert.deepEqual(result.cases, {
    sun_fire_channel: { front: 5, behind: 0, batches: 2, particles: 23 },
    sun_fire_release: { front: 5, behind: 1, batches: 2, particles: 34 },
    sun_fire_hit: { front: 6, behind: 0, batches: 2, particles: 46 },
    sand_blast: { front: 4, behind: 0, batches: 2, particles: 26 },
    charged_uppercut: { front: 5, behind: 0, batches: 2, particles: 34 },
    power_shield: { front: 5, behind: 0, batches: 2, particles: 32 },
    power_shield_hit: { front: 5, behind: 0, batches: 1, particles: 16 },
    blink: { front: 6, behind: 0, batches: 3, particles: 50 },
  });
  assert.equal(result.cachesReused, true, 'Cleo-effekternas rasterlager ska ateranvandas');
  assert.deepEqual(errors, []);
  await context.close();
  console.log('BROWSER CLEO RENDER TEST OK: batched particles, reusable FX caches and 256px runtime assets');
} finally {
  await browser?.close();
  await server?.stop();
}
