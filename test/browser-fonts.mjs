import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const fontRoot = new URL('../public/assets/fonts/', import.meta.url);
const sources = JSON.parse(await readFile(new URL('sources.json', fontRoot), 'utf8'));
for (const { file, sha256 } of sources.files) {
  const bytes = await readFile(new URL(file, fontRoot));
  assert.equal(bytes.subarray(0, 4).toString('ascii'), 'wOF2', `${file}: WOFF2 signature`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, `${file}: original downloaded bytes`);
}
for (const family of ['anton', 'oswald']) {
  const license = await readFile(new URL(`${family}/OFL.txt`, fontRoot), 'utf8');
  assert.match(license, /Copyright/);
  assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1/);
}

let server, browser;
try {
  server = await startTestServer();
  browser = await launchTestBrowser();
  const context = await browser.newContext();
  const externalRequests = [];
  await context.route(/^https?:\/\//, (route) => {
    if (new URL(route.request().url()).origin === server.origin) return route.continue();
    externalRequests.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  const requestedFonts = new Set();
  page.on('request', (request) => {
    if (request.url().endsWith('.woff2')) requestedFonts.add(request.url());
  });
  const fonts = [{ family: 'Anton', weight: 400 },
    ...[300, 400, 500, 600, 700].map((weight) => ({ family: 'Oswald', weight }))];
  for (const pathname of ['/', '/leaderboard.html', '/_result-preview.html']) {
    await page.goto(`${server.origin}${pathname}`, { waitUntil: 'domcontentloaded' });
    const loaded = await page.evaluate(async (fonts) => Promise.all(fonts.map(async ({ family, weight }) => {
      const faces = await document.fonts.load(`${weight} 24px "${family}"`, 'ÅÄÖ åäö');
      return faces.some((face) => face.status === 'loaded' && face.family.replaceAll('"', '') === family);
    })), fonts);
    assert.deepEqual(loaded, fonts.map(() => true), `${pathname}: Anton and all five Oswald weights load offline`);
  }
  assert.ok(requestedFonts.size >= 2, 'the browser requests the actual local font files');
  assert.deepEqual(externalRequests, [], 'all three pages work without external font services');
  console.log('BROWSER FONTS OK: licensed WOFF2 originals, Swedish text, all weights and three offline pages');
} finally {
  await browser?.close();
  await server?.stop();
}
