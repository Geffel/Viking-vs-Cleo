import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const server = await startTestServer();
let browser;
try {
  browser = await launchTestBrowser();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto(`${server.origin}/leaderboard.html`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => window.vvcLeaderboard?.state.lastUpdateAt > 0);

  const icons = {};
  for (const team of ['cleo', 'viking']) {
    const icon = page.locator(`.gl-team.${team} .gl-team-icon`);
    await icon.locator('img').evaluate((img) => img.decode());
    const box = await icon.boundingBox();
    icons[team] = {
      area: { left: Math.floor(box.x), top: Math.floor(box.y), width: 46, height: 46 },
      hashes: [],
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
    for (const icon of Object.values(icons)) {
      const pixels = await sharp(frame).extract(icon.area).png().toBuffer();
      icon.hashes.push(createHash('sha256').update(pixels).digest('hex'));
    }
  }

  for (const [team, icon] of Object.entries(icons)) {
    assert.equal(new Set(icon.hashes).size, 1, `${team} team icon should remain pixel-identical as the clock updates`);
  }
  console.log('BROWSER LEADERBOARD TEAM ICONS OK');
} finally {
  await browser?.close();
  await server.stop();
}
