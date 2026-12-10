import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const server = await startTestServer({
  env: { VVC_TEST_NOW: String(Date.parse('2026-12-15T12:00:00Z')) },
  authenticatedProfiles: ['cleo', 'viking', 'diora'].map((fighter) => ({
    name: `${fighter} fan`,
    stats: { seasons: { 2: { matches: 1, playMs: 2000, fighterPlayMs: { [fighter]: 2000 } } } },
  })),
});
let browser;
try {
  browser = await launchTestBrowser();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto(`${server.origin}/leaderboard.html`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => window.vvcLeaderboard?.state.lastUpdateAt > 0);

  // Measure the visible figure, not just its centered <img> box. Gameplay
  // canvases can contain asymmetric transparent padding around an idle pose.
  const portraits = page.locator('.gl-avatar img, .gl-team-icon img');
  assert.equal(await page.locator('.gl-avatar img').count(), 3);
  for (const img of await portraits.all()) {
    const result = await img.evaluate(async (image) => {
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let left = canvas.width, right = -1;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (data[(y * canvas.width + x) * 4 + 3] < 16) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
        }
      }
      const box = image.getBoundingClientRect();
      const parent = image.parentElement.getBoundingClientRect();
      const center = box.left + (left + right + 1) / 2 * box.width / canvas.width;
      return { src: image.getAttribute('src'), offset: center - (parent.left + parent.width / 2) };
    });
    assert.ok(Math.abs(result.offset) <= 1,
      `${result.src}: visible portrait is ${result.offset.toFixed(2)}px off center (max 1px)`);
  }
  await mkdir('tmp/previews', { recursive: true });
  await page.screenshot({ path: 'tmp/previews/fighter-centering.png' });

  const icons = {};
  for (const team of ['cleo', 'viking']) {
    const icon = page.locator(`.gl-team.${team} .gl-team-icon`);
    await icon.locator('img').evaluate((img) => img.decode());
    const box = await icon.boundingBox();
    icons[team] = {
      area: { left: Math.floor(box.x), top: Math.floor(box.y), width: 46, height: 46 },
      frames: [],
      box,
    };
  }

  let previousClock = '';
  for (let tick = 0; tick < 4; tick++) {
    await page.waitForFunction((previous) => document.getElementById('leaderboard-clock').textContent !== previous,
      previousClock);
    previousClock = await page.locator('#leaderboard-clock').textContent();
    // Crop the full viewport image. Chromium's direct clip screenshot can
    // itself vary at fractional element coordinates.
    const frame = await page.screenshot({ animations: 'allow' });
    for (const [team, icon] of Object.entries(icons)) {
      assert.deepEqual(await page.locator(`.gl-team.${team} .gl-team-icon`).boundingBox(), icon.box,
        `${team} team icon must not move as the clock updates`);
      const pixels = await sharp(frame).extract(icon.area).raw().toBuffer();
      icon.frames.push(pixels);
    }
  }

  for (const [team, icon] of Object.entries(icons)) {
    // Chromium's GPU compositor can round a color channel by one between
    // repaints. Still reject movement, sprite changes and visible flicker.
    const first = icon.frames[0];
    for (const frame of icon.frames.slice(1)) assert.ok(frame.every((value, i) => Math.abs(value - first[i]) <= 1),
      `${team} team icon should remain visually stable as the clock updates`);
  }
  console.log('BROWSER LEADERBOARD TEAM ICONS OK');
} finally {
  await browser?.close();
  await server.stop();
}
