import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { Game } from '../server/game.js';
import { ABILITIES, FIGHTER_IDS, FIGHTERS, MELEE_ATTACKS, PLAYER } from '../shared/constants.js';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

function fixture(fighter, name = `Björn <${FIGHTERS[fighter].name}>`) {
  const game = new Game({ clock: () => 100000, rng: () => 1 });
  const victim = game.addPlayer('Player', 'cleo', { battleTeam: 'cleo' });
  const killer = game.addPlayer(name, fighter, { battleTeam: 'viking' });
  const helper = game.addPlayer('Other attacker', 'corvin', { battleTeam: 'viking' });
  for (const [p, x] of [[victim, 440], [killer, 400], [helper, 380]]) Object.assign(p, { x, y: 700, facing: -1, invulnUntil: 0 });
  game.damage(victim, killer, 10, 0, 0, game.now(), { cause: 'melee', meleeSlot: 'm1' });
  game.damage(victim, helper, 12, 0, 0, game.now(), { cause: 'quickBolt', abilityId: 'quickBolt' });
  game.damage(victim, killer, 14, 0, 0, game.now(), { cause: 'melee', meleeSlot: 'm1' });
  game.damage(victim, killer, 16, 0, 0, game.now(), { cause: ABILITIES[fighter].a1.id, abilityId: ABILITIES[fighter].a1.id });
  game.damage(victim, killer, 18, 0, 0, game.now(), { cause: 'melee', meleeSlot: 'm2' });
  game.rng = () => 0;
  victim.hp = 5;
  game.damage(victim, killer, 20, 0, 0, game.now(), { cause: 'melee', meleeSlot: 'm1', comboId: 'crusher' });
  // Cross the same JSON boundary as a real network snapshot.
  return { snapshot: JSON.parse(JSON.stringify(game.snapshot())), selfId: victim.id };
}

let server, browser;
try {
  await mkdir('tmp/previews/death-recap', { recursive: true });
  server = await startTestServer({ authenticatedProfiles: ['Recap viewer'] });
  browser = await launchTestBrowser();
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addCookies([{ name: 'vvc_session', value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]), url: server.origin }]);
  const page = await context.newPage();
  const errors = [], failedImages = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400 && /\/assets\//.test(response.url())) failedImages.push(response.url()); });
  await page.goto(server.origin);
  await waitForTestSession(page);
  await page.locator('#training-mode').click();
  await page.locator('[data-character="cleo"]').click();
  await page.locator('[data-map-id]').first().click();
  await page.locator('#hud').waitFor({ state: 'visible' });
  await page.locator('#fight-overlay').waitFor({ state: 'hidden' });
  await page.locator('#sprite-loading').waitFor({ state: 'hidden' });
  await page.evaluate(() => {
    const net = window.vvc.net;
    const accept = net.onState.bind(net);
    // Keep the fixture stable while the real private training server runs.
    net.onState = () => {};
    window.installRecap = ({ snapshot, selfId }) => {
      net.selfId = selfId;
      net.localPlayers.clear();
      net.latest = null; net.buffer = []; net.resetTimeline();
      accept(snapshot);
      window.vvc.hud.updateSelf(net.self());
    };
  });

  for (const fighter of FIGHTER_IDS) {
    await page.evaluate(data => window.installRecap(data), fixture(fighter));
    await page.locator('#respawn').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#defeat-title').textContent(), 'You are defeated');
    assert.equal(await page.locator('.defeat-player-name').textContent(), `Björn <${FIGHTERS[fighter].name}>`);
    assert.equal(await page.locator('.defeat-fighter-name').textContent(), FIGHTERS[fighter].name);
    assert.equal(await page.locator('.defeat-attacks li').count(), 5);
    assert.equal(await page.locator('.defeat-attack.is-crit').count(), 1);
    assert.deepEqual(await page.locator('.defeat-damage').allTextContents(), ['30', '18', '16', '14', '12']);
    assert.equal(await page.locator('.defeat-attack-copy b').first().textContent(), 'Crusher');
    assert.equal(await page.locator('.defeat-attack-copy b').nth(1).textContent(), MELEE_ATTACKS[fighter].m2.name);
    assert.equal(await page.locator('.defeat-attack-copy small').last().textContent(), 'Other attacker');
    assert.equal(await page.locator('.defeat-hit-type').first().textContent(), 'CRIT!');
    assert.equal(await page.locator('.defeat-hit-type').nth(1).textContent(), 'Normal');
    assert.equal(await page.locator('.defeat-hit-type').first().evaluate(el => getComputedStyle(el).color), 'rgb(255, 122, 60)');
    await page.locator('#respawn img:not([hidden])').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
    assert.ok(await page.locator('#respawn img:not([hidden])').evaluateAll(imgs => imgs.length === 6 && imgs.every(img => img.naturalWidth > 0)));
  }

  const environment = fixture('viking');
  const environmentPlayer = environment.snapshot.players.find(p => p.i === environment.selfId);
  environmentPlayer.recap = { killer: null, cause: 'lightning', attacks: [{ cause: 'lightning', damage: 10, crit: false, attacker: null }] };
  await page.evaluate(data => window.installRecap(data), environment);
  assert.equal(await page.locator('.defeat-player-name').textContent(), 'Lightning');
  assert.equal(await page.locator('.defeat-portrait img').isVisible(), false);
  assert.equal(await page.locator('.defeat-attack-copy b').textContent(), 'Lightning');
  environmentPlayer.recap = { killer: null, cause: 'fall', attacks: [] };
  environmentPlayer.de++;
  await page.evaluate(data => window.installRecap(data), environment);
  assert.equal(await page.locator('.defeat-player-name').textContent(), 'The arena');
  assert.equal(await page.locator('.defeat-empty').textContent(), 'No attacks recorded this life');

  await page.evaluate(data => window.installRecap(data), fixture('viking', 'Björn'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const stable = await page.evaluate(() => {
    const hud = window.vvc.hud, me = window.vvc.net.self();
    const row = document.querySelector('.defeat-attack');
    hud.updateSelf({ ...me, rs: 4200 });
    return { reused: row === document.querySelector('.defeat-attack'), timer: document.getElementById('respawn-timer').textContent };
  });
  assert.deepEqual(stable, { reused: true, timer: '4.2' });

  for (const [name, width, height] of [['desktop', 1280, 720], ['large', 1920, 1080], ['portrait', 390, 844], ['landscape', 844, 390], ['small', 320, 400]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const layout = await page.locator('.defeat-card').evaluate(el => {
      const box = el.getBoundingClientRect(), parent = document.getElementById('respawn').getBoundingClientRect();
      return { x: box.x, y: box.y, w: box.width, h: box.height, parent: { x: parent.x, y: parent.y, w: parent.width, h: parent.height }, overflow: el.scrollWidth > el.clientWidth };
    });
    assert.ok(layout.x >= layout.parent.x && layout.y >= layout.parent.y, `${name}: card starts inside the stage`);
    assert.ok(layout.x + layout.w <= layout.parent.x + layout.parent.w + 1 && layout.y + layout.h <= layout.parent.y + layout.parent.h + 1, `${name}: card fits the stage: ${JSON.stringify(layout)}`);
    assert.equal(layout.overflow, false, `${name}: no horizontal overflow`);
    assert.ok(Math.abs(layout.x + layout.w / 2 - (layout.parent.x + layout.parent.w / 2)) < 1, `${name}: horizontally centered`);
    await page.screenshot({ path: `tmp/previews/death-recap/${name}.png` });
  }
  await page.evaluate(data => window.installRecap(data), fixture('viking', 'WWWWWWWWWWWWWW'));
  assert.ok(await page.locator('.defeat-card').evaluate(el => {
    const box = el.getBoundingClientRect(), parent = document.getElementById('respawn').getBoundingClientRect();
    return box.bottom <= parent.bottom && el.scrollWidth <= el.clientWidth;
  }), 'long player names do not push the timer outside a small screen');

  const shared = await page.evaluate(() => {
    const { hud, net } = window.vvc;
    const me = net.self(), other = { ...me, i: me.i + 100, d: 0, rs: 0 };
    const seats = [{ id: 'P1', playerId: me.i, character: me.tm }, { id: 'P2', playerId: other.i, character: other.tm }];
    hud.updateShared([me, other], seats, () => false);
    const liveSeatProtected = document.getElementById('respawn').hidden;
    hud.updateShared([me, { ...other, d: 1, rs: 9000 }], seats, () => false);
    const allDeadVisible = !document.getElementById('respawn').hidden;
    const seat = document.querySelector('.defeat-seat').textContent;
    hud.hide();
    return { liveSeatProtected, allDeadVisible, seat, hiddenOnExit: document.getElementById('respawn').hidden };
  });
  assert.equal(shared.liveSeatProtected, true);
  assert.equal(shared.allDeadVisible, true);
  assert.match(shared.seat, /^P1 ·/);
  assert.equal(shared.hiddenOnExit, true);

  const alive = fixture('viking');
  const player = alive.snapshot.players.find(p => p.i === alive.selfId);
  player.d = 0; player.hp = PLAYER.maxHp; player.rs = 0; delete player.recap;
  await page.evaluate(data => window.installRecap(data), alive);
  assert.equal(await page.locator('#respawn').isVisible(), false, 'respawn hides the recap');
  assert.deepEqual(errors, []);
  assert.deepEqual(failedImages, []);
  console.log('BROWSER DEATH RECAP OK: server fixtures, all five portraits and attack icons, mixed attackers, crit styling, countdown, five layouts, shared-screen visibility and respawn cleanup');
} finally {
  await browser?.close();
  await server?.stop();
}
