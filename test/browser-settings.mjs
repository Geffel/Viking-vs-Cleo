import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const browserPath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);

assert(browserPath, 'Ingen Chromium-baserad browser hittades. Satt VVC_BROWSER_PATH till dess executable.');

function sessionCookie(rawCookie) {
  const [, value = ''] = rawCookie.split('=', 2);
  return decodeURIComponent(value);
}

let server;
let browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['Settings Test'] });
  browser = await launchTestBrowser({ executablePath: browserPath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addCookies([{
    name: 'vvc_session',
    value: sessionCookie(server.authCookies[0]),
    url: server.origin,
  }]);

  const page = await context.newPage();
  await page.goto(server.origin, { waitUntil: 'domcontentloaded', timeout: 10_000 });
  await waitForTestSession(page);
  await page.locator('#open-settings').waitFor({ state: 'visible', timeout: 10_000 });
  await page.evaluate(() => localStorage.removeItem('vvc.audio.master'));
  await page.locator('#open-settings').click();

  const slider = page.locator('[data-mix-slider="master"]');
  await slider.waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const panel = document.getElementById('settings-audio');
    // View updates can replace an entrance animation. Poll the current ones
    // instead of awaiting a cancelled Animation.finished promise.
    return panel.getAnimations().filter((animation) => animation.effect?.target === panel)
      .every((animation) => animation.playState === 'finished');
  });
  const box = await slider.boundingBox();
  assert(box, 'masterreglaget ska ha en synlig yta');
  await slider.evaluate((node) => {
    node.addEventListener('pointerdown', (event) => { window.settingsTestPointerId = event.pointerId; }, { once: true });
  });

  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2);
  await page.mouse.down();
  assert.equal(await slider.evaluate((node) => node.classList.contains('dragging')), true,
    'reglaget ska fanga pekaren medan musknappen halls nere');
  assert.equal(await slider.evaluate((node) => node.hasPointerCapture(window.settingsTestPointerId)), true,
    'reglaget ska behalla pointer capture under hela draget');
  await page.mouse.move(box.x + box.width * 0.63, box.y + box.height / 2, { steps: 4 });

  assert.equal(Number(await slider.getAttribute('aria-valuenow')), 63,
    'reglagets varde ska folja pekaren under ett sammanhangande drag');

  assert.equal(await page.evaluate(() => localStorage.getItem('vvc.audio.master')), null,
    'ett pagaende drag ska bara uppdatera den levande mixern');
  assert.equal(await page.locator('#settings-save').isEnabled(), true,
    'ett pagaende drag ska visas som en osparad andring');

  await page.mouse.up();

  const draggedValue = Number(await page.evaluate(() => localStorage.getItem('vvc.audio.master')));
  assert.ok(Math.abs(draggedValue - 0.63) <= 0.01,
    `slappt reglage ska autosparas (fick ${draggedValue})`);
  assert.equal(await page.locator('#settings-save').isDisabled(), true,
    'Save ska inte behovas efter att reglaget slappts');
  assert.match(await page.locator('#settings-dirty').textContent(), /All saved/);
  await page.locator('#settings-note').waitFor({ state: 'visible' });
  assert.match(await page.locator('#settings-note').textContent(), /Settings saved/,
    'autosparningen ska bekraftas for spelaren');

  await slider.press('ArrowRight');
  const keyboardValue = Number(await page.evaluate(() => localStorage.getItem('vvc.audio.master')));
  assert.ok(Math.abs(keyboardValue - (draggedValue + 0.05)) <= 0.001,
    'tangentbordsstyrning av samma reglage ska ocksa autosparas');
  assert.equal(await page.locator('#settings-save').isDisabled(), true);

  await page.locator('#settings-back').click();
  await page.locator('#open-settings').click();
  assert.equal(Number(await slider.getAttribute('aria-valuenow')), Math.round(keyboardValue * 100),
    'det autosparade vardet ska aterlasas nar installningarna oppnas igen');

  await context.close();
  console.log('BROWSER SETTINGS TEST OK: audio sliders capture drag input, auto-save and show confirmation');
} finally {
  await browser?.close();
  await server?.stop();
}
