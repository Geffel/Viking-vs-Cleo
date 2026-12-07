import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import { FIGHTERS, FIGHTER_IDS, GAME_MODES } from '../shared/constants.js';
import { SESSION_IDLE_MS } from '../server/auth-crypto.js';
import { fighterPlayTimes, favoriteCharacter } from '../server/fighter-profiles.js';
import { PROFILE_SCHEMA_SQL } from '../server/profile-schema.js';
import { SqliteProfileDatabase } from '../server/sqlite-profile-database.js';
import { ProfileStatistics, freshProfileStats } from '../server/profile-statistics.js';
import { buildRoundResult } from '../server/round-results.js';
import { startTestServer } from './test-server.mjs';

assert.equal(favoriteCharacter({}), 'None yet');
for (const id of FIGHTER_IDS) {
  assert.equal(favoriteCharacter({ [id]: 50 }), FIGHTERS[id].name);
}
assert.equal(favoriteCharacter({ diora: 50, kaida: 50 }), 'Kaida and Diora');
assert.equal(favoriteCharacter(Object.fromEntries(FIGHTER_IDS.map((id) => [id, 50]))), 'All fighters');
assert.equal(fighterPlayTimes({ future_fighter: 123 }).future_fighter, 123);
assert.equal(fighterPlayTimes({ diora: Infinity }).diora, 0);
// A registry addition automatically participates in defaults and favorites.
FIGHTERS.future_test = { id: 'future_test', name: 'Future test' };
FIGHTER_IDS.push('future_test');
try {
  assert.equal(fighterPlayTimes().future_test, 0);
  assert.equal(favoriteCharacter({ future_test: 42 }), 'Future test');
} finally {
  FIGHTER_IDS.pop();
  delete FIGHTERS.future_test;
}

// Every fighter can win on either side, independent of its historical team ID.
for (const team of FIGHTER_IDS) {
  for (const battleTeam of ['cleo', 'viking']) {
    const profile = { profileId: 1, stats: freshProfileStats() };
    const player = { id: 1, profileId: 1, team, battleTeam, kills: 2, stats: { damageDealt: 20 } };
    const game = { players: new Map([[1, player]]), gameMode: GAME_MODES.teamBattle };
    const statistics = new ProfileStatistics({ getProfileById: () => profile });
    const winningScore = { cleo: battleTeam === 'cleo' ? 2 : 0, viking: battleTeam === 'viking' ? 2 : 0 };
    const match = { finalScore: winningScore };
    statistics.applyMatchResult(match, game);
    assert.equal(profile.stats.matches.wins, 1, `${team} wins on ${battleTeam}`);
    assert.equal(buildRoundResult(game, winningScore).mvp.team, team);
    statistics.applyMatchResult({ finalScore: { cleo: winningScore.viking, viking: winningScore.cleo } }, game);
    assert.equal(profile.stats.matches.losses, 1);
    statistics.applyMatchResult({ finalScore: { cleo: 0, viking: 0 } }, game);
    assert.equal(profile.stats.matches.draws, 1);
    statistics.applyMatchResult({ gameMode: GAME_MODES.freeForAll, roundResult: { winnerPlayer: { profileId: 1 } } }, game);
    assert.equal(profile.stats.matches.wins, 2, 'FFA still attributes wins by profile');
    assert.equal(profile.stats.matches.byMap.unknown.played, 4);
  }
}

const tempDir = await mkdtemp(path.join(os.tmpdir(), 'vvc-fighter-profiles-'));
try {
  for (const version of [3, 4]) {
    const file = path.join(tempDir, `v${version}.sqlite`);
    const legacy = new DatabaseSync(file);
    let schema = PROFILE_SCHEMA_SQL.replace(/    fighter_play_ms_json[^\n]+\n/, '');
    if (version === 3) schema = schema.replace(/    kaida_play_ms[^\n]+\n/, '');
    legacy.exec(schema);
    legacy.exec(`INSERT INTO accounts(account_id,username_normalized,username_display,password_hash,created_at,updated_at)
      VALUES(1,'existing','Existing','existing-hash',1,1)`);
    legacy.exec(`INSERT INTO profiles(profile_id,account_id,display_name,points,play_ms,seen,last_seen_at,
      cleo_play_ms,viking_play_ms,stats_json,achievements_json,created_at)
      VALUES(1,1,'Existing',7,600,2,10,100,200,'{"combat":{"kills":7}}','{"unlocked":{"first_blood":9}}',1)`);
    if (version === 4) legacy.exec('UPDATE profiles SET kaida_play_ms=300');
    legacy.exec(`INSERT INTO sessions(token_hash,account_id,created_at,last_used_at,expires_at)
      VALUES('${'a'.repeat(64)}',1,1,1,9999999999999)`);
    legacy.close();

    // Read-only pre-upgrade backup remains usable without a schema mutation.
    let db = new SqliteProfileDatabase(file, { readOnly: true });
    assert.equal(db.load().profiles[0].teamPlayMs.cleo, 100);
    db.close();
    db = new SqliteProfileDatabase(file);
    const snapshot = db.load();
    const profile = snapshot.profiles[0];
    assert.equal(profile.teamPlayMs.kaida, version === 4 ? 300 : 0);
    assert.equal(profile.teamPlayMs.viking, 200);
    assert.equal(profile.accountId, 1);
    assert.equal(profile.points, 7);
    assert.equal(profile.stats.combat.kills, 7);
    assert.equal(profile.achievements.unlocked.first_blood, 9);
    profile.teamPlayMs.diora = 400;
    profile.teamPlayMs.future_fighter = 500;
    profile.teamPlayMs.corvin = 600;
    db.replaceSnapshot(snapshot);
    assert.equal(db.verify(snapshot).ok, true);
    const wrongTimes = structuredClone(snapshot);
    wrongTimes.profiles[0].teamPlayMs.diora++;
    assert.equal(db.verify(wrongTimes).ok, false, 'verification detects lost fighter playtime');
    assert.equal(db.db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 1);
    db.close();
    db = new SqliteProfileDatabase(file);
    assert.equal(db.db.prepare("SELECT value FROM schema_meta WHERE key='schema_version'").get().value, '5');
    assert.deepEqual(db.load().profiles[0].teamPlayMs, profile.teamPlayMs,
      'migration is idempotent; Corvin, Diora and unknown future IDs survive reopen');
    assert.equal(favoriteCharacter(db.load().profiles[0].teamPlayMs), 'Corvin');
    db.close();
  }

  // Exercise the actual server load/profile/leaderboard path across restarts.
  let server;
  let ws;
  const dataDir = path.join(tempDir, 'live');
  const seasonTwo = Date.parse('2027-02-28T12:00:00Z');
  const seasonThree = Date.parse('2027-03-01T12:00:00Z');
  await (await import('node:fs/promises')).mkdir(dataDir);
  try {
    server = await startTestServer({ dataDir, authenticatedProfiles: ['Diora player'] });
    const cookie = server.authCookies[0];
    await server.stop();
    const file = path.join(dataDir, 'profiles.sqlite');
    const db = new SqliteProfileDatabase(file);
    const snapshot = db.load();
    snapshot.profiles[0].teamPlayMs.diora = 1_000_000;
    snapshot.profiles[0].stats.seasons = { 2: { playMs: 2000 } };
    db.replaceSnapshot(snapshot);
    db.db.prepare('UPDATE sessions SET created_at = ?, last_used_at = ?, expires_at = ?')
      .run(seasonTwo, seasonTwo, seasonTwo + SESSION_IDLE_MS);
    db.close();

    async function connect(now) {
      server = await startTestServer({ dataDir, env: { VVC_TEST_NOW: String(now), VVC_TEST_NOW_ADVANCES: '1' } });
      ws = new WebSocket(server.url, { headers: { Origin: server.origin, Cookie: cookie } });
      await once(ws, 'open');
    }

    async function readFavorites() {
      const identity = nextMessage(ws, 'identified');
      const lobby = nextMessage(ws, 'lobby');
      ws.send(JSON.stringify({ t: 'identify', name: 'Diora player' }));
      const [{ profile }, { lb: [row] }] = await Promise.all([identity, lobby]);
      assert.equal(profile.fav, 'Diora', 'the lifetime favorite is retained in the profile');
      assert.equal(row.allTimeFav, 'Diora', 'the leaderboard can show the lifetime favorite in the full profile');
      return { profile, row };
    }

    await connect(seasonTwo);
    let views = await readFavorites();
    assert.equal(views.row.fav, 'Diora', 'old seasonal totals fall back to the lifetime favorite');
    assert.equal(views.profile.seasonHistory.find(({ id }) => id === '2').fav, null);
    const joined = nextMessage(ws, 'joined');
    ws.send(JSON.stringify({ t: 'join', name: 'Diora player', team: 'viking' }));
    assert.equal((await joined).team, 'viking');
    await delay(100);
    views = await readFavorites();
    assert.equal(views.row.fav, 'Viking', 'the active session counts before it is saved');
    assert.equal(views.profile.seasonHistory.find(({ id }) => id === '2').fav, 'Viking');
    ws.send(JSON.stringify({ t: 'leave' }));
    const saved = new SqliteProfileDatabase(file, { readOnly: true });
    try {
      let counters;
      for (let attempt = 0; attempt < 50; attempt++) {
        counters = saved.load().profiles[0].stats.seasons['2'];
        if (counters.fighterPlayMs?.viking) break;
        await delay(20);
      }
      assert.ok(counters.fighterPlayMs?.viking > 0);
      assert.equal(counters.fighterPlayMs.viking, counters.playMs - 2000,
        'seasonal fighter time is saved once and historical playtime is preserved');
    } finally {
      saved.close();
    }
    ws.terminate();
    await server.stop();

    for (const [now, favorite] of [[seasonTwo, 'Viking'], [seasonThree, 'Diora']]) {
      await connect(now);
      views = await readFavorites();
      assert.equal(views.row.fav, favorite);
      assert.equal(views.profile.seasonHistory.find(({ id }) => id === '2').fav, 'Viking',
        'the past season favorite survives a restart and season change');
      ws.terminate();
      await server.stop();
    }
  } finally {
    ws?.terminate();
    await server?.stop();
  }
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
console.log('FIGHTER PROFILE TESTS OK: all fighters, migrations and seasonal favorites across restarts');

function nextMessage(ws, type) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMessage);
      reject(new Error(`Timed out waiting for ${type}`));
    }, 5000);
    function onMessage(raw) {
      const message = JSON.parse(raw);
      if (message.t !== type) return;
      clearTimeout(timer);
      ws.off('message', onMessage);
      resolve(message);
    }
    ws.on('message', onMessage);
  });
}
