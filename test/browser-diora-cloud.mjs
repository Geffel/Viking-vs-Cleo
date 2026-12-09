import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);
let server, browser;
try {
  server = await startTestServer();
  browser = await launchTestBrowser({ executablePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 1100, height: 600 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(server.origin);
  const result = await page.evaluate(async () => {
    const { dioraCloudAtlas, drawDioraCloud } = await import('/js/diora-cloud.js');
    const { Renderer } = await import('/js/render.js');
    const { PLAYER } = await import('/shared/constants.js');
    const canvas = document.createElement('canvas');
    canvas.id = 'cloud-preview';
    canvas.width = 1100;
    canvas.height = 600;
    canvas.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#253c3c';
    document.body.append(canvas);
    const ctx = canvas.getContext('2d');
    const atlas = dioraCloudAtlas();
    const cached = atlas === dioraCloudAtlas();
    const effect = { x: 150, y: 180, r: 105, life: 10000 };
    let drawCalls = 0;
    const draw = ctx.drawImage.bind(ctx);
    ctx.drawImage = (...args) => { drawCalls++; draw(...args); };
    ctx.createRadialGradient = () => { throw new Error('Live gradient in cloud animation'); };
    const alphaAt = elapsed => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      drawDioraCloud(ctx, effect, elapsed);
      ctx.restore();
      return ctx.getImageData(0, 0, 300, 240).data.reduce((sum, n, i) => sum + (i % 4 === 3 ? n : 0), 0);
    };
    const start = alphaAt(0), middle = alphaAt(5000), ending = alphaAt(9900), expired = alphaAt(10000);
    const renderer = new Renderer(document.createElement('canvas'));
    renderer.addFx({ k: 'diora_ampoule', x: 300, y: 100, r: 105, durationMs: 10000 });
    const cloud = renderer.effects.find(e => e.kind === 'diora_cloud');
    const visible = cloud && !renderer.isDecorativeEffect(cloud);

    // Draw submission time only; this deliberately makes no GPU/FPS claim.
    const before = performance.now();
    const callsBefore = drawCalls;
    for (let frame = 0; frame < 120; frame++) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < 20; i++) {
        effect.x = 100 + i % 5 * 220;
        effect.y = 170 + Math.floor(i / 5) * 120;
        ctx.save();
        drawDioraCloud(ctx, effect, 1000 + frame * 16);
        ctx.restore();
      }
    }
    const submissionMs = (performance.now() - before) / 120;
    const stressDrawCalls = drawCalls - callsBefore;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '18px sans-serif';
    for (let row = 0; row < 2; row++) {
      ctx.fillStyle = row ? '#c1bba4' : '#253c3c';
      ctx.fillRect(0, row * 300, 1100, 300);
      for (let i = 0; i < 4; i++) {
        const elapsed = [120, 1300, 5200, 9750][i];
        effect.x = 140 + i * 275;
        effect.y = 210 + row * 300;
        ctx.fillStyle = row ? '#34463e' : '#ecedbd';
        ctx.fillText(`${elapsed / 1000}s`, effect.x - 25, row * 300 + 50);
        ctx.fillRect(effect.x - 140, effect.y, 280, 2);
        ctx.save();
        drawDioraCloud(ctx, effect, elapsed);
        ctx.restore();
      }
    }
    return { cached, bytes: atlas.width * atlas.height * 4, start, middle, ending, expired,
      visible, cloudCount: renderer.effects.filter(e => e.kind === 'diora_cloud').length,
      groundY: cloud?.y, expectedGroundY: 100 + PLAYER.h / 2, stressDrawCalls, submissionMs };
  });
  assert(result.cached);
  assert.equal(result.bytes, 2 * 1024 * 1024);
  assert.equal(result.start, 0);
  assert(result.middle > result.ending && result.ending > 0);
  assert.equal(result.expired, 0);
  assert(result.visible, 'persistent gameplay area must stay visible under decoration fading');
  assert.equal(result.cloudCount, 1);
  assert.equal(result.groundY, result.expectedGroundY);
  assert.equal(result.stressDrawCalls, 20 * 120, 'one drawImage per cloud per frame');
  assert.deepEqual(errors, []);
  if (process.env.VVC_CLOUD_SCREENSHOT) await page.locator('#cloud-preview').screenshot({ path: process.env.VVC_CLOUD_SCREENSHOT });
  console.log(`DIORA CLOUD OK: shared 2 MiB atlas, one draw/cloud, fade and ground placement; 20 clouds: ${result.submissionMs.toFixed(3)} ms/frame CPU submission`);
} finally {
  await browser?.close();
  await server?.stop();
}
