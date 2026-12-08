import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const browserPath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);

assert(browserPath, 'Ingen Chromium-baserad browser hittades. Satt VVC_BROWSER_PATH till dess executable.');

let server;
let browser;
try {
  server = await startTestServer({ legacyProfiles: [{
    name: 'Old Fighter', points: 12, playMs: 5000, stats: { matches: { played: 2 } },
  }] });
  browser = await launchTestBrowser({ executablePath: browserPath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => localStorage.setItem('vvc.clientId', 'test-browser-1'));

  const page = await context.newPage();
  await page.goto(server.origin, { waitUntil: 'domcontentloaded', timeout: 10_000 });
  await page.locator('#migration-claim').waitFor({ state: 'visible', timeout: 10_000 });

  await page.locator('#migration-create-new').click();
  await page.locator('#migration-create-confirm').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#migration-register').isVisible(), false,
    'registration stays hidden until the warning is confirmed');
  assert.equal(await page.locator('#migration-create-confirm').textContent().then((text) => text.includes(
    'Are you sure? Doing this will lock your old account.',
  )), true);

  await page.locator('#migration-create-cancel').click();
  await page.locator('#migration-claim').waitFor({ state: 'visible' });
  await page.locator('#migration-create-new').click();
  await page.locator('#migration-create-confirm-button').click();
  await page.locator('#migration-register').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#migration-register-back').textContent(), 'Back to profile migration');

  await page.locator('#migration-register-name').fill('Fresh Fighter');
  await page.locator('#migration-register-password').fill('fresh password 123');
  await page.locator('#migration-register-password-confirm').fill('fresh password 123');
  await page.locator('#migration-register').evaluate((form) => form.requestSubmit());
  await page.locator('#migration-recovery').waitFor({ state: 'visible' });

  const pendingResponse = await fetch(`${server.origin}/api/auth/state`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: 'test-browser-1' }),
  });
  const pending = await pendingResponse.json();
  assert.equal(pending.migration.displayName, 'Old Fighter',
    'the old profile remains pending after the replacement account is created');

  console.log('BROWSER MIGRATION ACCOUNT TEST OK: warning, cancel, confirmation, registration and pending legacy profile');
} finally {
  await browser?.close();
  await server?.stop();
}
