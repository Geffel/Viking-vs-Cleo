import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { MatchRegistry } from '../server/matches.js';
import { parseClientMessage } from '../server/protocol.js';
import { FIGHTER_IDS, MATCH_PHASES, PLAYER, TEAM_IDS, TRAINING } from '../shared/constants.js';
import { startTestServer } from './test-server.mjs';

for (const count of [0, 1, TRAINING.maxBots]) {
  assert.ok(parseClientMessage(JSON.stringify({ t: 'setTrainingBotCount', count })));
}
for (const count of [-1, TRAINING.maxBots + 1, 1.5, '2', null, {}, undefined]) {
  assert.equal(parseClientMessage(JSON.stringify({ t: 'setTrainingBotCount', count })), null);
}

const registry = new MatchRegistry();
const host = { sessionId: 1, name: 'Training tester' };
const online = registry.create(host);
assert.ok(registry.setTrainingBotCount(online.id, host.sessionId, 1).error);
const training = registry.create(host, { training: true });
assert.equal(registry.snapshot(training.id).trainingBotCount, 0);
assert.ok(registry.setTrainingBotCount(training.id, host.sessionId, 1).error, 'lobby cannot spawn bots');
registry.setCharacter(training.id, host.sessionId, 'cleo');
registry.start(training.id, host.sessionId);
registry.voteMap(training.id, host.sessionId, 'sakura_bridge');
assert.equal(training.phase, MATCH_PHASES.countdown);
assert.ok(registry.setTrainingBotCount(training.id, 'outsider', 1).error);
for (const count of [-1, TRAINING.maxBots + 1, 1.5]) {
  assert.ok(registry.setTrainingBotCount(training.id, host.sessionId, count).error);
}
assert.equal(registry.setTrainingBotCount(training.id, host.sessionId, 1).match.trainingBotCount, 1);
assert.equal(registry.snapshot(training.id).trainingBotCount, 1);

let server, ws, attacks, latestState;
function waitFor(predicate, label, timeout = 10_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', receive);
      reject(new Error(`Training bots timeout: ${label}`));
    }, timeout);
    function receive(raw) {
      const message = JSON.parse(raw);
      if (!predicate(message)) return;
      clearTimeout(timer);
      ws.off('message', receive);
      resolve(message);
    }
    ws.on('message', receive);
  });
}
function send(message) { ws.send(JSON.stringify(message)); }
function request(message, predicate, label = message.t) {
  const response = waitFor(predicate, label);
  send(message);
  return response;
}
const isMatch = (phase) => (m) => m.t === 'match' && (!phase || m.match.phase === phase);
const combatBots = (state) => state.players.filter(p => p.n.startsWith('Training Bot '));
async function setCount(count, expectedPlayers) {
  const state = waitFor(m => m.t === 'state' && combatBots(m).length === count
    && m.players.length === expectedPlayers, `${count} combat bots`);
  const response = await request({ t: 'setTrainingBotCount', count }, isMatch());
  assert.equal(response.match.trainingBotCount, count);
  return state;
}
try {
  // Training bots must work on an ordinary server with performance tests disabled.
  server = await startTestServer({ timeScale: 4, authenticatedProfiles: ['Bot tester'],
    env: { VVC_PERFORMANCE_ENABLED: '0' } });
  ws = new WebSocket(server.url, { headers: { Origin: server.origin, Cookie: server.authCookies[0] } });
  await once(ws, 'open');
  ws.on('message', raw => {
    const message = JSON.parse(raw);
    if (message.t === 'state') latestState = message;
  });
  const before = (await request({ t: 'identify', name: 'Ignored' }, m => m.t === 'identified')).profile;
  await request({ t: 'createMatch' }, isMatch(MATCH_PHASES.matchLobby));
  await request({ t: 'setTrainingBotCount', count: 1 }, m => m.t === 'appError');
  const created = (await request({ t: 'createMatch', mode: 'training' }, isMatch(MATCH_PHASES.matchLobby))).match;
  assert.ok(created.closed && !created.statsEnabled);
  await request({ t: 'setTrainingBotCount', count: 1 }, m => m.t === 'appError');
  await request({ t: 'setCharacter', character: 'cleo' }, isMatch(MATCH_PHASES.mapVote));
  const ready = await request({ t: 'voteMap', mapId: 'fjord' }, m => m.t === 'gameReady');
  await waitFor(m => m.t === 'state' && m.players.some(p => p.n === 'Training dummy'), 'default dummy');
  await waitFor(isMatch(MATCH_PHASES.playing), 'fight start');

  const state = await setCount(1, 2);
  const hero = state.players.find(p => p.i === ready.id);
  const bots = combatBots(state);
  assert.equal(bots[0].bt, TEAM_IDS.find(team => team !== hero.bt), 'a single combat bot remains an enemy');
  assert.ok(!state.players.some(p => p.n === 'Training dummy'), 'combat bots replace the passive enemy');
  const repeated = await setCount(1, 2);
  assert.deepEqual(combatBots(repeated).map(p => p.i), bots.map(p => p.i), 'applying the same count keeps existing bots');

  await waitFor(m => m.t === 'state' && m.players.some(p => p.i === hero.i && p.hp < PLAYER.maxHp), 'bots damage the player');
  const hitBot = waitFor(m => m.t === 'state' && m.fx.some(fx => fx.id === bots[0].i
    && (fx.k === 'hit' && fx.by === hero.i || fx.k === 'power_shield_hit')),
  'player hits the opposing bot or its active shield');
  // Random spawn positions can put the nearest bot on either side. Approach
  // and face that opponent through ordinary input before trying to hit it.
  attacks = setInterval(() => {
    const player = latestState.players.find(p => p.i === hero.i);
    const target = combatBots(latestState).filter(p => !p.d && p.bt !== player.bt)
      .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
    if (!target || player.d) return;
    send({ t: 'move', l: target.x < player.x, r: target.x >= player.x });
    if (target.y < player.y - 60) send({ t: 'act', a: 'jump' });
    send({ t: 'act', a: 'a3' });
    send({ t: 'act', a: 'm1' });
    send({ t: 'act', a: 'a1' });
  }, 150);
  await hitBot;
  clearInterval(attacks);
  attacks = null;
  send({ t: 'move', l: false, r: false });

  for (const count of [2, 3, FIGHTER_IDS.length, FIGHTER_IDS.length * TEAM_IDS.length, TRAINING.maxBots]) {
    const mixed = await setCount(count, count + 1);
    const roster = combatBots(mixed);
    assert.ok(roster.every(p => FIGHTER_IDS.includes(p.tm)), 'all combat bots use registered fighters');
    assert.deepEqual(roster.map(p => p.bt), Array.from({ length: count }, (_, index) => TEAM_IDS[index % TEAM_IDS.length]),
      `${count} bots alternate between both battle teams, as in performance tests`);
    for (const battleTeam of TEAM_IDS) {
      assert.ok(roster.some(p => p.bt === battleTeam && p.tm === 'diora'), `${count} bots: each side has Diora support`);
    }
    if (count >= FIGHTER_IDS.length * TEAM_IDS.length) {
      for (const fighter of FIGHTER_IDS) {
        assert.deepEqual([...new Set(roster.filter(p => p.tm === fighter).map(p => p.bt))].sort(), [...TEAM_IDS].sort(),
          `${fighter} can be both an ally and an enemy, independently of fighter identity`);
      }
    }
  }
  const beforeSwitch = combatBots(await setCount(5, 6)).map(p => ({ fighter: p.tm, battleTeam: p.bt }));
  const switched = await request({ t: 'trainingSwitchCharacter', character: 'diora' }, m => m.t === 'gameReady');
  assert.equal(switched.match.trainingBotCount, 5);
  const support = await waitFor(m => m.t === 'state' && m.players.length === 7
    && m.players.some(p => p.n === 'Friendly dummy'), 'Diora practice ally');
  const friendly = support.players.find(p => p.n === 'Friendly dummy');
  assert.equal(friendly.bt, switched.battleTeam);
  assert.ok(friendly.hp < PLAYER.maxHp);
  assert.deepEqual(combatBots(support).map(p => ({ fighter: p.tm, battleTeam: p.bt })), beforeSwitch,
    'character switching preserves the combat bot count, fighters and battle teams');
  const passive = await setCount(0, 3);
  assert.ok(passive.players.some(p => p.n === 'Training dummy'));
  assert.ok(passive.players.some(p => p.n === 'Friendly dummy'));

  await request({ t: 'trainingSwitchCharacter', character: 'corvin' }, m => m.t === 'gameReady');
  await waitFor(m => m.t === 'state' && m.players.length === 2
    && m.players.some(p => p.n === 'Training dummy'), 'switch back to ordinary dummy practice');
  send({ t: 'leaveMatch' });
  const after = (await request({ t: 'identify', name: 'Ignored' }, m => m.t === 'identified')).profile;
  assert.deepEqual(after, before, 'combat training must leave playtime, stats, points and achievements unchanged');
  console.log('TRAINING BOTS OK: balanced battle teams, Diora on both sides, single enemy, all fighters, live counts, character switches and unchanged profiles');
} finally {
  clearInterval(attacks);
  ws?.terminate();
  await server?.stop();
}
