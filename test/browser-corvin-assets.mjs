import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);
const manifest = JSON.parse(await readFile('public/assets/corvin/manifest.json', 'utf8'));
const expected = JSON.parse(await readFile('source-images/corvin/export-measurements.json', 'utf8'));
let server;
let browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['Corvin Tester'] });
  browser = await launchTestBrowser({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([{
    name: 'vvc_session',
    value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]),
    url: server.origin,
  }]);
  const page = await context.newPage();
  const errors = [];
  const failures = [];
  const audioRequests = [];
  const isCorvinAsset = url => url.includes('/assets/corvin/') || url.includes('/assets/audio/corvin/');
  page.on('request', request => {
    if (request.url().includes('/assets/audio/corvin/')) audioRequests.push(request.url());
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && isCorvinAsset(response.url())) failures.push(response.url());
  });
  page.on('requestfailed', request => {
    if (isCorvinAsset(request.url())) failures.push(request.url());
  });
  await page.goto(`${server.origin}/corvin-preview.html`);
  await page.waitForFunction(() => window.corvinPreviewReady);
  const poseCount = await page.locator('#animations canvas').count();
  assert.equal(poseCount, 20, 'preview displays the full set of animation groups');
  assert.equal(await page.locator('#graphics img').count(), 16);
  assert.equal(await page.locator('#cue, #play').count(), 0, 'preview has no placeholder audio controls');

  const inspectIdle = () => {
    const canvas = document.querySelector('canvas[aria-label="Idle"]');
    const { width, height } = canvas;
    const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    let runeX = 0;
    let runes = 0;
    let bottom = -1;
    for (let y = 0; y < 240; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4;
        if (!data[index + 3]) continue;
        bottom = Math.max(y, bottom);
        if (data[index] < 170 && data[index + 1] > 170 && data[index + 2] > 155) {
          runeX += x;
          runes++;
        }
      }
    }
    return { runeX: runeX / runes, runes, bottom };
  };
  await page.getByRole('button', { name: 'Pause' }).click();
  const right = await page.evaluate(inspectIdle);
  assert.ok(right.runeX > 225 && right.runes > 30, 'source idle holds a cyan runic chamber to the right');
  assert.equal(right.bottom, 239, 'idle contacts the common baseline');
  await page.getByLabel('Face left').check();
  await page.waitForFunction(() => {
    const ctx = document.querySelector('canvas[aria-label="Idle"]').getContext('2d');
    return ctx.getImageData(120, 0, 100, 240).data.some((value, i, data) =>
      i % 4 === 3 && value === 255 && data[i - 1] > 155 && data[i - 2] > 170 && data[i - 3] < 170);
  });
  const left = await page.evaluate(inspectIdle);
  assert.ok(Math.abs(left.runes - right.runes) <= 5, 'mirroring preserves the cyan chamber despite subpixel overlay rounding');
  assert.ok(Math.abs((left.runeX + right.runeX) - 449) < 1, 'preview mirrors the whole figure around the foot anchor');
  assert.equal(left.bottom, right.bottom);
  const chamberMatches = ({ runes, anchor, facing, loaded }) => {
    const canvas = document.querySelector('canvas[aria-label="Idle"]');
    const ctx = canvas.getContext('2d');
    const left = Math.min(...runes.map(rune => rune[0]));
    const right = Math.max(...runes.map(rune => rune[0] + rune[2]));
    const top = Math.min(...runes.map(rune => rune[1]));
    const bottom = Math.max(...runes.map(rune => rune[1] + rune[3]));
    const x = canvas.width / 2 + (facing > 0 ? (left + right) / 2 - anchor : anchor - (left + right) / 2);
    return Array.from({ length: 5 }, (_, slot) => {
      const y = top + (slot + 0.5) * (bottom - top) / 5;
      const green = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data[1];
      return (green > 100) === (slot < loaded);
    }).every(Boolean);
  };
  const chamber = { runes: manifest.chambers[manifest.idle], anchor: 450 * manifest.anchorX };
  for (const facing of [-1, 1]) {
    await page.getByLabel('Face left').setChecked(facing < 0);
    for (const loaded of [5, 4, 3, 2, 1, 0]) {
      await page.getByLabel('Loaded bolts').selectOption(String(loaded));
      await page.waitForFunction(chamberMatches, { ...chamber, facing, loaded });
    }
  }
  await page.getByLabel('Loaded bolts').selectOption('5');
  await page.waitForFunction(chamberMatches, { ...chamber, facing: 1, loaded: 5 });
  await page.getByLabel('Face left').uncheck();
  await mkdir('tmp/previews/corvin', { recursive: true });
  await page.screenshot({ path: 'tmp/previews/corvin/gallery.png', fullPage: true });

  await page.goto(server.origin);
  await page.waitForFunction(() => window.vvc?.renderer?.animationsReady);
  const loaded = await page.evaluate(async measurements => {
    const renderer = window.vvc.renderer;
    await renderer.animationsReady;
    const sprite = renderer.sprites.corvin;
    if (!sprite) throw new Error('Corvin is missing from the normal sprite loader');
    const frames = new Map([
      [sprite.manifest.idle, sprite.idle],
      [sprite.manifest.stunned.file, sprite.stunned],
      ...sprite.manifest.run.files.map((file, i) => [file, sprite.run.frames[i]]),
      ...Object.entries(sprite.manifest.attack).flatMap(([key, spec]) =>
        spec.files.map((file, i) => [file, sprite.attackSets[key]?.frames[i]])),
      ...Object.entries(sprite.poses),
    ]);
    const canvas = document.createElement('canvas');
    canvas.width = 450;
    canvas.height = 240;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    for (const { name, lift } of measurements) {
      const file = name + '.png';
      const img = frames.get(file);
      if (!img?.complete || img.naturalWidth !== 450 || img.naturalHeight !== 240) throw new Error('Missing Corvin frame ' + file);
      ctx.clearRect(0, 0, 450, 240);
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, 450, 240).data;
      let bottom = -1;
      let visible = 0;
      for (let y = 0; y < 240; y++) {
        for (let x = 0; x < 450; x++) {
          const alpha = data[(y * 450 + x) * 4 + 3];
          if (!alpha) continue;
          if (alpha !== 255 || x < 8 || x > 441 || y < 8) throw new Error('Frame clipping or fringe in ' + file);
          visible++;
          bottom = y;
        }
      }
      if (visible < 250 || Math.abs(bottom - (239 - lift)) > 1) throw new Error('Frame contacts the wrong baseline: ' + file);
    }
    const mirrors = [];
    for (const facing of [1, -1]) {
      ctx.clearRect(0, 0, 450, 240);
      renderer.drawSprite(ctx, { i: 1, tm: 'corvin', f: facing, g: 1, vx: 0 }, sprite, 225, 160);
      mirrors.push(ctx.getImageData(0, 0, 450, 240).data);
    }
    let hits = 0;
    let difference = 0;
    for (let y = 0; y < 240; y++) {
      for (let x = 0; x < 450; x++) {
        const a = mirrors[0][(y * 450 + x) * 4 + 3] > 100;
        const b = mirrors[1][(y * 450 + (449 - x)) * 4 + 3] > 100;
        hits += a || b;
        difference += a !== b;
      }
    }
    return {
      loadedFrames: frames.size,
      effects: Object.values(sprite.fx).filter(img => img?.complete && img.naturalWidth > 0).length,
      chamberAtlas: sprite.chamberOff?.complete && sprite.chamberOff.naturalWidth > 0,
      spriteErrors: renderer.spriteErrors,
      hits,
      mirrorDifference: difference / hits,
    };
  }, expected);
  assert.equal(loaded.loadedFrames, expected.length);
  assert.equal(loaded.effects, 9);
  assert.ok(loaded.chamberAtlas, 'the normal sprite loader decodes the chamber mask atlas');
  assert.deepEqual(loaded.spriteErrors, []);
  assert.ok(loaded.hits > 250 && loaded.mirrorDifference < 0.04, 'game renderer mirrors around the body anchor');
  assert.deepEqual(failures, []);
  assert.deepEqual(errors, []);
  assert.deepEqual(audioRequests, [], 'gallery and game never request Corvin placeholder audio');
  console.log(`BROWSER CORVIN ASSETS OK: ${loaded.loadedFrames} gameplay frames, 16 graphics, no placeholder audio requests, chamber states, clipping, baseline and mirroring.`);
} finally {
  await browser?.close();
  await server?.stop();
}
