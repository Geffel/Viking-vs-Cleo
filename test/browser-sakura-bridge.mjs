import assert from 'node:assert/strict';
import { FIGHTER_IDS, PLAYER, SAKURA_BRIDGE_MAP, platformSurfaceY } from '../shared/constants.js';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const bridge = SAKURA_BRIDGE_MAP.platforms.find(p => p.bridge);
let server, browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['Bridge walker'] });
  browser = await launchTestBrowser();
  for (const fighter of FIGHTER_IDS) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await context.addCookies([{
      name: 'vvc_session', value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]), url: server.origin,
    }]);
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    await page.goto(server.origin);
    await waitForTestSession(page);
    await page.locator('#training-mode').click();
    await page.locator(`[data-character="${fighter}"]`).click();
    await page.locator('[data-map-id="sakura_bridge"]').click();
    await page.waitForFunction(() => window.vvc?.net.self()?.g);
    await page.locator('#fight-overlay').waitFor({ state: 'hidden' });
    await page.locator('#hud').waitFor({ state: 'visible' });
    await page.waitForTimeout(1500);
    await page.waitForFunction(() => {
      const r = window.vvc.renderer;
      return r.terrain.every(p => r.terrainImages.get(p.asset));
    });
    if (fighter === FIGHTER_IDS[0]) {
      const invisible = await page.evaluate(() => {
        const r = window.vvc.renderer;
        const pl = r.platforms.find(p => p.bridge);
        const depth = pl.h;
        const draw = () => {
          const canvas = document.createElement('canvas');
          canvas.width = r.world.w;
          canvas.height = r.world.h;
          const calls = [];
          const ctx = new Proxy(canvas.getContext('2d'), {
            get(target, key) {
              const value = Reflect.get(target, key, target);
              if (typeof value !== 'function') return value;
              return (...args) => {
                calls.push([key, args.map(arg => arg?.src ?? arg)]);
                return value.apply(target, args);
              };
            },
            set(target, key, value) {
              calls.push([key, value]);
              return Reflect.set(target, key, value, target);
            },
          });
          r.drawTerrain(ctx);
          r.drawTerrainEdges(ctx);
          return JSON.stringify(calls);
        };
        try {
          const thick = draw();
          pl.h = 20;
          return { depth, identical: thick === draw() };
        } finally { pl.h = depth; }
      });
      assert.equal(invisible.depth, bridge.h);
      assert.ok(invisible.identical, 'extra collision depth must not change terrain drawing');
    }

    for (const [key, target, direction] of [['ArrowRight', 1930, 1], ['ArrowLeft', 1250, -1]]) {
      // Observe authoritative snapshots while using real keyboard input.
      await page.evaluate(() => {
        window.__bridgeSamples = [];
        window.__bridgeSampler = setInterval(() => {
          const p = window.vvc.net.self();
          if (p) window.__bridgeSamples.push({ x: p.x, y: p.y, g: p.g, d: p.d });
        }, 10);
      });
      await page.keyboard.down(key);
      await page.waitForFunction(({ target, direction }) => {
        const p = window.vvc.net.self();
        return p && (direction > 0 ? p.x >= target : p.x <= target);
      }, { target, direction });
      await page.keyboard.up(key);
      const samples = await page.evaluate(() => {
        clearInterval(window.__bridgeSampler);
        return window.__bridgeSamples;
      });
      const onBridge = samples.filter(p => p.x >= bridge.x && p.x + PLAYER.w <= bridge.x + bridge.w);
      assert.ok(onBridge.length > 10, `${fighter}: must sample the full crossing, direction ${direction}`);
      assert.ok(onBridge.every(p => p.g && !p.d && Math.abs(p.y + PLAYER.h -
        platformSurfaceY(bridge, p.x + PLAYER.w / 2)) < 0.1),
      `${fighter}: must stay on the curved deck, direction ${direction}`);
    }
    await context.close();
    console.log(`BROWSER SAKURA BRIDGE OK: ${fighter} crosses both ways with real keyboard input`);
  }
} finally {
  await browser?.close();
  await server?.stop();
}
