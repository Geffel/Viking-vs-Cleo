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

async function waitForVisible(page, selector, message, timeout = 10_000) {
  await page.locator(selector).waitFor({ state: 'visible', timeout });
  assert.ok(await page.locator(selector).isVisible(), message);
}

let server;
let browser;
try {
  // The accelerated clock keeps the vote visible long enough to click while
  // reducing a full six-minute round to about eighteen seconds.
  server = await startTestServer({ timeScale: 20, authenticatedProfiles: ['Browser Cleo', 'Browser Viking'] });
  browser = await launchTestBrowser({
    executablePath: browserPath,
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });

  const [cleoContext, vikingContext] = await Promise.all([
    browser.newContext({ viewport: { width: 1280, height: 720 } }),
    browser.newContext({ viewport: { width: 1280, height: 720 } }),
  ]);
  await Promise.all([
    cleoContext.addCookies([{ name: 'vvc_session', value: sessionCookie(server.authCookies[0]), url: server.origin }]),
    vikingContext.addCookies([{ name: 'vvc_session', value: sessionCookie(server.authCookies[1]), url: server.origin }]),
  ]);

  const [cleo, viking] = await Promise.all([cleoContext.newPage(), vikingContext.newPage()]);
  await Promise.all([
    cleo.goto(server.origin, { waitUntil: 'domcontentloaded', timeout: 10_000 }),
    viking.goto(server.origin, { waitUntil: 'domcontentloaded', timeout: 10_000 }),
  ]);
  await Promise.all([waitForTestSession(cleo), waitForTestSession(viking)]);
  await Promise.all([
    waitForVisible(cleo, '#create-match', 'Cleo ska se den globala lobbyn.'),
    waitForVisible(viking, '#create-match', 'Viking ska se den globala lobbyn.'),
  ]);

  await waitForVisible(cleo, '#my-profile', 'Den egna profilen ska vara tillgänglig.');
  await cleo.waitForFunction(() => window.vvc.net.leaderboard.length > 0);
  assert.ok(await cleo.evaluate(() => window.vvc.net.profile?.stats?.combat),
    'topplistan får inte ersätta den fullständiga egna profilen');
  await cleo.locator('#my-profile').click();
  await waitForVisible(cleo, '#fighter-profile', 'Den egna profilen ska öppnas.');
  assert.match(await cleo.locator('#fighter-profile-tiles').textContent(), /All-time points/);
  assert.equal(await cleo.locator('#fighter-profile-tabs [aria-selected="true"]').textContent().then((s) => s.trim()), 'All time');
  // Both identifications broadcast lobby profiles. Drain those queued frames
  // through a real round trip before installing the client-only display fixture.
  const profileBarrier = await cleo.evaluate(() => {
    const net = window.vvc.net;
    net.sendMetricPing();
    return { id: net.metricPingSeq, lost: net.metrics.pingLost };
  });
  await cleo.waitForFunction(({ id, lost }) => !window.vvc.net.pendingMetricPings.has(id)
    && window.vvc.net.metrics.pingLost === lost, profileBarrier);
  await cleo.evaluate(() => window.vvc.net.setProfile({
    ...window.vvc.net.profile,
    fav: 'Cleo',
    season: '4',
    stats: {
      ...window.vvc.net.profile.stats,
      seasons: {
        '2': { kills: 2, deaths: 1, assists: 3, damage: 40, healing: 20, protection: 10, buffDamage: 5, matches: 2, wins: 1 },
        '3': { kills: 1, deaths: 0, assists: 2, damage: 30, healing: 15, protection: 5, buffDamage: 0, matches: 1, wins: 1 },
      },
    },
    legacyPts: 850,
    legacyKills: 17,
    seasonHistory: [{ id: '3', pts: 100, fav: 'Diora' }, { id: '2', pts: 200, fav: 'Kaida' }],
  }));
  const profilePortrait = cleo.locator('#fighter-profile-img');
  const profileMain = cleo.locator('#fighter-profile-tiles .profile-tile').filter({ has: cleo.getByText('Main', { exact: true }) }).locator('.v');
  assert.equal(await cleo.locator('#fighter-profile-tabs [role="tab"]').count(), 5);
  await cleo.locator('#fighter-profile-tabs [data-profile-period="4"]').click();
  assert.equal(await profileMain.textContent(), 'Cleo');
  assert.equal(await profilePortrait.getAttribute('src'), '/assets/cleo/showcase.png');
  assert.match(await cleo.locator('#fighter-profile-tiles').textContent(), /all-time favorite/);
  await cleo.locator('#fighter-profile-tabs [data-profile-period="2"]').click();
  assert.match(await cleo.locator('#fighter-profile-tiles').textContent(), /3[\s\S]*Assists|Assists[\s\S]*3/);
  assert.match(await cleo.locator('#fighter-profile-record').textContent(), /2 kills.*1 deaths/);
  assert.equal(await profileMain.textContent(), 'Kaida');
  assert.equal(await profilePortrait.getAttribute('src'), '/assets/kaida/ui-v2/showcase.png');
  await cleo.locator('#fighter-profile-tabs [data-profile-period="3"]').click();
  assert.match(await cleo.locator('#fighter-profile-record').textContent(), /1 kills.*0 deaths/);
  assert.equal(await profileMain.textContent(), 'Diora');
  assert.equal(await profilePortrait.getAttribute('src'), '/assets/diora/showcase.png');
  await cleo.locator('#fighter-profile-tabs [data-profile-period="1"]').click();
  assert.match(await cleo.locator('#fighter-profile-tiles').textContent(), /850[\s\S]*Historical points|Historical points[\s\S]*850/);
  assert.match(await cleo.locator('#fighter-profile-record').textContent(), /17 historical kills/);
  assert.equal(await profilePortrait.getAttribute('src'), null);
  await cleo.locator('#fighter-profile-tabs [data-profile-period="total"]').click();
  assert.match(await cleo.locator('#fighter-profile-tiles').textContent(), /All-time points/);
  assert.equal(await profileMain.textContent(), 'Cleo');
  assert.equal(await profilePortrait.getAttribute('src'), '/assets/cleo/showcase.png');
  await cleo.locator('#fighter-profile-back').click();

  await cleo.locator('#create-match').click();
  await waitForVisible(cleo, '#match-room', 'Varden ska komma till matchlobbyn.');
  await cleo.locator('#shared-screen-toggle').click();
  await cleo.locator('#shared-screen-toggle.on').waitFor({ state: 'visible' });
  await cleo.locator('[data-game-mode="freeForAll"]').click();
  assert.ok(await cleo.locator('#shared-screen-toggle').evaluate((node) => node.classList.contains('on')),
    'shared screen ska ligga kvar nar spellaget byts');
  await cleo.locator('[data-game-mode="teamBattle"]').click();
  await cleo.locator('#shared-screen-toggle').click();
  await cleo.locator('#shared-screen-toggle:not(.on)').waitFor({ state: 'visible' });
  await viking.locator('[data-join-match]').click();
  await waitForVisible(viking, '#match-room', 'Gasten ska kunna ansluta till matchlobbyn.');

  await cleo.keyboard.type('Hello Viking');
  assert.equal(await cleo.locator('#lobby-chat-input').inputValue(), 'Hello Viking',
    'matchlobbyn ska borja skriva utan att chatten aktiveras forst');
  await cleo.locator('[data-character="kaida"]').click();
  assert.notEqual(await cleo.evaluate(() => document.activeElement?.id), 'lobby-chat-input',
    'chatutkastet ska finnas kvar aven om spelaren klickar i lobbyn');
  await cleo.keyboard.press('Enter');
  await viking.locator('#lobby-chat-log .chat-message', { hasText: 'Hello Viking' }).waitFor({ state: 'visible' });
  assert.match(await viking.locator('#lobby-chat-log').textContent(), /Browser Cleo.*Hello Viking/s,
    'lobbymeddelandet ska skickas till andra spelare i samma match');

  await Promise.all([
    (async () => {
      await cleo.locator('button[data-battle-team="cleo"]').click();
      await cleo.waitForFunction(() => window.vvc.net.match?.players?.find((player) => player.id === window.vvc.net.sessionId)?.battleTeam === 'cleo');
      await cleo.locator('[data-character="cleo"]').click();
    })(),
    (async () => {
      await viking.locator('button[data-battle-team="viking"]').click();
      await viking.waitForFunction(() => window.vvc.net.match?.players?.find((player) => player.id === window.vvc.net.sessionId)?.battleTeam === 'viking');
      await viking.locator('[data-character="cleo"]').click();
    })(),
  ]);
  await Promise.all([
    cleo.locator('[data-roster-team="cleo"] .player-character', { hasText: /^Cleo/i }).waitFor({ state: 'visible' }),
    cleo.locator('[data-roster-team="viking"] .player-character', { hasText: /^Cleo/i }).waitFor({ state: 'visible' }),
  ]);
  assert.equal(await cleo.locator('.character-option.cleo .seat-marker').count(), 0, 'online picks use roster rows rather than local-seat markers');
  await cleo.locator('#start-match').waitFor({ state: 'visible' });
  await cleo.locator('#start-match').click();

  await Promise.all([
    waitForVisible(cleo, '#map-vote', 'Kartrostningen ska visas for varden.'),
    waitForVisible(viking, '#map-vote', 'Kartrostningen ska visas for gasten.'),
  ]);
  const sakuraPreview = cleo.locator('.map-option[data-map-id="sakura_bridge"]');
  assert.match(
    await sakuraPreview.evaluate((node) => getComputedStyle(node, '::before').backgroundImage),
    /\/assets\/thumbs\/sakura_bridge\.jpg/,
    'Sakura Bridge ska visa den komponerade kartbilden i kartrostningen.',
  );
  await Promise.all([
    cleo.locator('[data-map-id]').first().click(),
    viking.locator('[data-map-id]').first().click(),
  ]);

  await waitForVisible(cleo, '#round-results', 'Ett avslutat spel ska visa resultatvyn.', 30_000);
  assert.match(await cleo.locator('#round-result-title').textContent(), /round|draw|victorious/i);
  await cleo.locator('#reset-match').click();
  await waitForVisible(cleo, '#character-select', 'Ny runda ska atervanda till karaktarsvalet.');

  await Promise.all([cleoContext.close(), vikingContext.close()]);
  console.log('BROWSER MATCH FLOW TEST OK: lobby, match, map vote, result and new round render in Edge');
} finally {
  await browser?.close();
  await server?.stop();
}
