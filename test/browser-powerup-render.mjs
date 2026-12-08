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
  server = await startTestServer({ authenticatedProfiles: ['Powerup Render'] });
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

  const result = await page.evaluate(() => {
    const positiveBlurs = [];
    const composites = [];
    const draws = { fills: 0, strokes: 0, coreRects: 0 };
    const ctx = new Proxy({
      save() {},
      restore() {},
      beginPath() {},
      moveTo() {},
      quadraticCurveTo() {},
      closePath() {},
      fill() { draws.fills++; },
      stroke() { draws.strokes++; },
      fillRect() { draws.coreRects++; },
    }, {
      set(target, property, value) {
        if (property === 'shadowBlur' && value > 0) positiveBlurs.push(value);
        if (property === 'globalCompositeOperation') composites.push(value);
        target[property] = value;
        return true;
      },
    });

    window.vvc.renderer.drawBurningTexture(ctx, { i: 7 }, 300, 420);
    return { positiveBlurs, composites, draws };
  });

  assert.deepEqual(result.positiveBlurs, [], 'chili-branden far inte anvanda dynamisk Canvas-blur');
  assert.equal(result.composites.includes('screen'), true, 'chili-branden ska behalla sin ljusblandning');
  assert.deepEqual(result.draws, { fills: 6, strokes: 12, coreRects: 12 },
    'chili-branden ska rita sex kompletta lagor med skiktad glod');
  console.log('BROWSER POWERUP RENDER OK: chili-branden har skiktad glod utan dynamisk Canvas-blur');
} finally {
  await browser?.close();
  await server?.stop();
}
