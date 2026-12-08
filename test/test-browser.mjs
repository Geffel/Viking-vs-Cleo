import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

export const browserExecutable = process.env.VVC_BROWSER_PATH || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(existsSync);

export function startSharedTestBrowser() {
  assert.ok(browserExecutable, 'Set VVC_BROWSER_PATH to a Chromium browser executable.');
  return chromium.launchServer({
    executablePath: browserExecutable,
    headless: true,
    host: '127.0.0.1',
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
}

export function launchTestBrowser(options = {}) {
  const endpoint = process.env.VVC_TEST_BROWSER_ENDPOINT;
  // Each connection owns its contexts. browser.close() disposes those contexts
  // and disconnects; only the suite runner owns the shared browser process.
  return endpoint ? chromium.connect(endpoint, { timeout: 30_000 }) : chromium.launch({
    executablePath: browserExecutable, headless: true, ...options,
  });
}

export function waitForTestSession(page) {
  // DOM readiness does not imply that authentication and the WebSocket
  // handshake have finished. UI actions must wait for the real session.
  return page.waitForFunction(() => window.vvc?.net.connected && window.vvc.net.profileId);
}
