import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import { ABILITIES, GAME_MODES, LOCAL_SEAT_IDS, MAPS, MATCH_MODES, MATCH_PHASES } from '../shared/constants.js';
import { ProfileStatistics, freshProfileStats, sanitizeProfileStats } from '../server/profile-statistics.js';
import { SqliteProfileDatabase } from '../server/sqlite-profile-database.js';
import { favoriteCharacter } from '../server/fighter-profiles.js';
import { startTestServer } from './test-server.mjs';

const tempDir = await mkdtemp(path.join(os.tmpdir(), 'vvc-corvin-integration-'));
let server;
const sockets = [];

function waitFor(ws, predicate, label = 'response', timeout = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', receive);
      reject(new Error(`Corvin integration timed out: ${label}`));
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

function request(ws, message, predicate, label) {
  const response = waitFor(ws, predicate, label ?? message.t);
  ws.send(JSON.stringify(message));
  return response;
}

async function connect(cookie) {
  const ws = new WebSocket(server.url, { headers: { Origin: server.origin, Cookie: cookie } });
  sockets.push(ws);
  await once(ws, 'open');
  return ws;
}

const isMatch = (phase) => (m) => m.t === 'match' && (!phase || m.match.phase === phase);
const inState = (id, predicate) => (m) => m.t === 'state' && m.players.some((p) => p.i === id && predicate(p, m));
const choose = (ws, character = 'corvin') => request(ws, { t: 'setCharacter', character }, isMatch());
const profile = (ws) => request(ws, { t: 'identify', name: 'Ignored client name' }, (m) => m.t === 'identified');

async function persisted(predicate, label) {
  const file = path.join(tempDir, 'profiles.sqlite');
  for (let attempt = 0; attempt < 100; attempt++) {
    const database = new SqliteProfileDatabase(file, { readOnly: true });
    let rows;
    try { rows = database.load().profiles; } finally { database.close(); }
    if (predicate(rows)) return rows;
    await delay(25);
  }
  throw new Error(`Persistence did not reach ${label}`);
}

try {
  // Every new ability ID must survive profile sanitation and the existing JSON
  // storage. No Corvin-specific columns or migration are needed.
  const actor = { profileId: 1, stats: freshProfileStats(), teamPlayMs: { corvin: 1234, retired_fighter: 55 } };
  const target = { profileId: 2, stats: freshProfileStats() };
  const statistics = new ProfileStatistics({ getProfileById: (id) => id === 1 ? actor : target });
  const ids = Object.values(ABILITIES.corvin).map((ability) => ability.id);
  for (const abilityId of ids) {
    statistics.applyEvents([
      { k: 'ability_use', player: { profileId: 1 }, abilityId },
      { k: 'hit', player: { profileId: 1 }, target: { profileId: 2 }, actualDamage: 10, abilityId },
      { k: 'kill', player: { profileId: 1 }, victim: { profileId: 2 }, credited: true, abilityId, cause: abilityId },
    ]);
  }
  actor.stats = sanitizeProfileStats(actor.stats);
  for (const abilityId of ids) {
    for (const counter of ['used', 'hits', 'kills']) assert.equal(actor.stats.abilities[counter][abilityId], 1);
  }
  assert.ok(statistics.unlockAchievements(new Set([actor])).some(({ ids: unlocked }) => unlocked.includes('first_blood')),
    'Corvin participates in generic achievements');
  const mapGame = { players: new Map([[1, { id: 1, profileId: 1, team: 'corvin', battleTeam: 'viking' }]]), gameMode: GAME_MODES.teamBattle };
  statistics.applyMatchResult({ finalScore: { cleo: 0, viking: 2 }, selectedMap: MAPS[0].id }, mapGame);
  statistics.applyMatchResult({ finalScore: { cleo: 2, viking: 0 }, selectedMap: MAPS[0].id }, mapGame);
  statistics.applyMatchResult({ finalScore: { cleo: 0, viking: 0 }, selectedMap: MAPS[0].id }, mapGame);
  statistics.applyMatchResult({ gameMode: GAME_MODES.freeForAll, selectedMap: MAPS[0].id, roundResult: { winnerPlayer: { profileId: 1 } } }, mapGame);
  assert.deepEqual([actor.stats.matches.wins, actor.stats.matches.losses, actor.stats.matches.draws], [2, 1, 1]);
  assert.equal(actor.stats.matches.byMap[MAPS[0].id].played, 4);
  const roundtripFile = path.join(tempDir, 'ability-roundtrip.sqlite');
  let database = new SqliteProfileDatabase(roundtripFile);
  database.replaceSnapshot({ version: 4, nextProfileId: 3, profiles: [{ ...actor, name: 'Corvin stats', points: 0, playMs: 1234 }] });
  database.close();
  database = new SqliteProfileDatabase(roundtripFile);
  const restored = database.load().profiles[0];
  assert.equal(favoriteCharacter(restored.teamPlayMs), 'Corvin');
  assert.equal(restored.teamPlayMs.retired_fighter, 55);
  assert.deepEqual(restored.stats.abilities, actor.stats.abilities);
  assert.equal(database.db.prepare("SELECT value FROM schema_meta WHERE key='schema_version'").get().value, '5');
  assert.equal(database.db.prepare('PRAGMA table_info(profiles)').all().some((column) => column.name.startsWith('corvin')), false);
  database.close();

  server = await startTestServer({
    dataDir: tempDir,
    authenticatedProfiles: ['Corvin host', 'Corvin rival', 'Late Corvin'],
    env: { VVC_AUTOSAVE_MS: '100' },
    timeScale: 4,
  });
  const cookies = server.authCookies;
  let host = await connect(cookies[0]);
  const guest = await connect(cookies[1]);
  await profile(host);
  await profile(guest);
  const created = await request(host, { t: 'createMatch' }, isMatch(MATCH_PHASES.matchLobby));
  const matchId = created.match.id;
  await request(guest, { t: 'joinMatch', id: matchId }, isMatch());
  await choose(host);
  await choose(guest);
  await request(host, { t: 'startMatch' }, isMatch(MATCH_PHASES.mapVote));
  await request(host, { t: 'voteMap', mapId: MAPS[0].id }, isMatch());
  const hostReady = waitFor(host, (m) => m.t === 'gameReady', 'host spawn');
  const ready = await request(guest, { t: 'voteMap', mapId: MAPS[0].id }, (m) => m.t === 'gameReady');
  const { id: hostId } = await hostReady;
  assert.equal(ready.team, 'corvin');
  await waitFor(host, isMatch(MATCH_PHASES.playing), 'fight start');

  const shot = await request(host, { t: 'act', a: 'a1' }, inState(hostId, (p, state) =>
    p.cv?.chamber.filter((state) => state === 'loaded').length === 4 && state.bolts?.some((b) => b.ownerId === hostId)), 'authoritative shot');
  assert.equal(shot.players.find((p) => p.i === hostId).tm, 'corvin');
  const late = await connect(cookies[2]);
  await profile(late);
  await request(late, { t: 'joinMatch', id: matchId }, isMatch());
  const lateReady = waitFor(late, (m) => m.t === 'gameReady', 'late spawn');
  await choose(late);
  const { id: lateId } = await lateReady;
  const lateSnapshot = await waitFor(late, inState(lateId, (_p, state) => state.bolts?.some((b) => b.ownerId === hostId)), 'late join bolt state');
  assert.equal(lateSnapshot.players.find((p) => p.i === lateId).cv.chamber.length, 5);

  const ultimate = await request(host, { t: 'act', a: 'a5' }, inState(hostId, (p) => p.cv?.ultMs > 0), 'ultimate eight chambers');
  assert.equal(ultimate.players.find((p) => p.i === hostId).cv.chamber.length, 8);
  const live = (await profile(host)).profile;
  assert.equal(live.fav, 'Corvin');
  assert.ok(live.ms > 0, 'active Corvin time is visible before disconnect');
  const autosaved = await persisted((rows) => rows[0].teamPlayMs.corvin > 0
    && rows[0].stats.abilities.used.quickBolt === 1 && rows[0].stats.abilities.used.constellationBreak === 1, 'autosave while connected');
  assert.equal(autosaved[0].stats.abilities.used.constellationBreak, 1);

  host.terminate();
  await waitFor(guest, (m) => m.t === 'state' && !m.players.some((p) => p.i === hostId) && !m.bolts?.some((b) => b.ownerId === hostId), 'disconnect clears owned bolts');
  const disconnected = await persisted((rows) => rows[0].teamPlayMs.corvin >= autosaved[0].teamPlayMs.corvin, 'disconnect flush');
  const savedMs = disconnected[0].teamPlayMs.corvin;
  host = await connect(cookies[0]);
  await profile(host);
  await request(host, { t: 'joinMatch', id: matchId }, isMatch());
  const reconnectReady = waitFor(host, (m) => m.t === 'gameReady', 'reconnect spawn');
  await choose(host);
  const { id: newHostId } = await reconnectReady;
  assert.notEqual(newHostId, hostId);
  const reconnected = await waitFor(host, inState(newHostId, (p) => p.cv?.chamber.length === 5), 'reconnect chamber reset');
  assert.ok(reconnected.players.find((p) => p.i === newHostId).cv.chamber.every((state) => state === 'loaded'));
  const leaderboard = waitFor(host, (m) => m.t === 'lobby' && m.lb.some((row) => row.id === 1 && row.allTimeFav === 'Corvin'), 'Corvin leaderboard favorite');
  await profile(host);
  await leaderboard;
  await request(host, { t: 'leaveMatch' }, (m) => m.t === 'lobby' && !m.match);
  const beforePractice = (await profile(host)).profile.ms;

  // Training switching must clear bolts and restore the five-shot chamber.
  await request(host, { t: 'createMatch', mode: MATCH_MODES.training }, isMatch(MATCH_PHASES.matchLobby));
  await request(host, { t: 'setCharacter', character: 'corvin' }, isMatch(MATCH_PHASES.mapVote));
  const practice = await request(host, { t: 'voteMap', mapId: MAPS[0].id }, (m) => m.t === 'gameReady');
  await waitFor(host, isMatch(MATCH_PHASES.playing), 'training fight start');
  await request(host, { t: 'act', a: 'a1' }, inState(practice.id, (_p, state) => state.bolts?.some((b) => b.ownerId === practice.id)), 'training shot');
  const changed = await request(host, { t: 'trainingSwitchCharacter', character: 'viking' }, (m) => m.t === 'gameReady');
  await waitFor(host, inState(changed.id, (_p, state) => !state.bolts?.some((b) => b.ownerId === practice.id)), 'training cleanup');
  const changedBack = await request(host, { t: 'trainingSwitchCharacter', character: 'corvin' }, (m) => m.t === 'gameReady');
  const cleanPractice = await waitFor(host, inState(changedBack.id, (p) => p.cv?.chamber.every((state) => state === 'loaded')), 'training clean chamber');
  assert.equal(cleanPractice.players.find((p) => p.i === changedBack.id).cv.chamber.length, 5);
  await request(host, { t: 'leaveMatch' }, (m) => m.t === 'lobby' && !m.match);
  assert.equal((await profile(host)).profile.ms, beforePractice, 'training never changes stored fighter time');

  // Four local Corvins have independent resources, including 32 ultimate slots.
  await request(host, { t: 'createMatch' }, isMatch(MATCH_PHASES.matchLobby));
  await request(host, { t: 'setSharedScreenMode', enabled: true }, isMatch());
  await request(host, { t: 'setGameMode', gameMode: GAME_MODES.freeForAll }, isMatch());
  for (let index = 0; index < 3; index++) {
    await request(host, { t: 'wakeLocalSeat', inputDevice: { type: 'gamepad', index } }, isMatch());
  }
  for (const seatId of LOCAL_SEAT_IDS) {
    await request(host, { t: 'setLocalSeatCharacter', seatId, character: 'corvin' }, isMatch());
    await request(host, { t: 'setLocalSeatReady', seatId, ready: true }, isMatch());
  }
  await request(host, { t: 'startMatch' }, isMatch(MATCH_PHASES.mapVote));
  let sharedReady;
  for (const seatId of LOCAL_SEAT_IDS) {
    const predicate = seatId === LOCAL_SEAT_IDS.at(-1) ? (m) => m.t === 'gameReady' : isMatch();
    sharedReady = await request(host, { t: 'voteMap', seatId, mapId: MAPS[0].id }, predicate);
  }
  assert.equal(sharedReady.localPlayers.length, 4);
  await waitFor(host, isMatch(MATCH_PHASES.playing), 'shared screen fight start');
  for (const seatId of LOCAL_SEAT_IDS) host.send(JSON.stringify({ t: 'act', a: 'a5', seatId }));
  const allUlt = await waitFor(host, (m) => m.t === 'state' && m.players.length === 4 && m.players.every((p) => p.cv?.chamber.length === 8), 'four ultimate chambers');
  assert.equal(new Set(allUlt.players.map((p) => p.i)).size, 4);
  // The activation lock is 350ms in simulation time.
  await delay(140);
  for (const seatId of LOCAL_SEAT_IDS) host.send(JSON.stringify({ t: 'act', a: 'm1', seatId }));
  const sharedShots = await waitFor(host, (m) => m.t === 'state' && new Set(m.bolts?.map((b) => b.ownerId)).size === 4, 'four separate projectile owners');
  assert.equal(new Set(sharedShots.bolts.map((b) => b.id)).size, sharedShots.bolts.length);
  await request(host, { t: 'leaveMatch' }, (m) => m.t === 'lobby' && !m.match);
  assert.equal((await profile(host)).profile.ms, beforePractice, 'shared screen does not affect online profiles');

  // Restart only this test process, using its own temporary SQLite directory.
  for (const ws of sockets) ws.terminate();
  await server.stop();
  server = await startTestServer({ dataDir: tempDir });
  host = await connect(cookies[0]);
  const restartView = (await profile(host)).profile;
  assert.equal(restartView.fav, 'Corvin');
  assert.ok(restartView.ms >= savedMs);
  assert.equal(restartView.stats.abilities.used.quickBolt, 1);
  assert.equal(restartView.stats.abilities.used.constellationBreak, 1);
  console.log('CORVIN INTEGRATION OK: ability JSON, generic achievements, team/FFA results, autosave, disconnect, late join, reconnect, favorites/restart, training and four shared-screen Corvins');
} finally {
  for (const ws of sockets) ws.terminate();
  await server?.stop();
  const resolvedTemp = path.resolve(tempDir);
  assert.ok(resolvedTemp.startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(resolvedTemp).startsWith('vvc-corvin-integration-'));
  await rm(resolvedTemp, { recursive: true, force: true });
}
