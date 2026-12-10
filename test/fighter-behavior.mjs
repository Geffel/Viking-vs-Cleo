// Characterization of the implementation BEFORE extracting fighter modules.
// Record is stdout-only: changing the checked-in baseline must be deliberate.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ABILITIES, FIGHTER_IDS, GAME_MODES, PLAYER, TICK_MS } from '../shared/constants.js';

const fixtureUrl = new URL('./fixtures/fighter-behavior.json', import.meta.url);
const reviewedBaseline = JSON.parse(await readFile(fixtureUrl, 'utf8'));
// This characterizes the roster present when the reviewed fixture was captured.
// Additive fighters have their own behavior tests; never expand or regenerate
// these legacy scenarios merely because FIGHTERS acquires another entry.
const baselineFighters = FIGHTER_IDS.filter(id => reviewedBaseline.cases.some(c => c.name.startsWith(`${id}/`)));
const START = 100000;
const SEED = 0x5eed1234;
const scenarios = [];
const add = (name, fighter, run, options = {}) => scenarios.push({ name, fighter, run, ...options });
const damagingAbilities = new Set(['sandBlast', 'sunFire', 'chargedUppercut', 'axeThrow', 'shieldCharge', 'lasso', 'iceSpikes', 'crescentCut', 'windStep', 'fallingStar', 'silentHorizon', 'shockAmpoule']);

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

// Fixed times/distances are intentional: deriving them from tuning would move
// the measuring points when an accidental balance change is introduced.
function cast(c, slot) {
  c.g.action(c.actor, slot);
  c.mark('cast');
  if (ABILITIES[c.actor.team][slot].id === 'sunFire') {
    c.advance(1100);
    c.g.releaseAction(c.actor, slot);
    c.mark('release');
  }
}

for (const fighter of baselineFighters) {
  for (const slot of Object.keys(ABILITIES[fighter])) {
    for (const mode of ['team-right', 'team-left', 'ffa']) {
      add(`${fighter}/${slot}/${mode}`, fighter, c => {
        if (fighter === 'cleo' && slot === 'a5') c.enemy.x = c.actor.x + c.direction * 40;
        cast(c, slot);
        c.advance(100); c.mark('100ms');
        c.advance(1500); c.mark('1600ms');
        c.advance(3600); c.mark('5200ms');
        const id = ABILITIES[fighter][slot].id;
        assert.equal(c.actor.stats.abilityUses[id], 1, `${fighter}/${slot}/${mode}: cast must be exercised`);
        if (damagingAbilities.has(id)) {
          assert.ok(c.enemy.stats.damageTaken + c.ally.stats.damageTaken > 0, `${id}/${mode}: the setup must actually hit`);
        }
        if (mode !== 'ffa') assert.equal(c.ally.stats.damageTaken, 0, `${id}: different-fighter ally must be unharmed`);
      }, { mode });
    }
  }
  for (const slot of ['m1', 'm2']) {
    for (const mode of ['team-right', 'team-left', 'ffa']) {
      add(`${fighter}/${slot}/${mode}`, fighter, c => {
        c.enemy.x = c.actor.x + c.direction * 40;
        c.g.action(c.actor, slot); c.mark('swing');
        c.advance(100); c.mark('hit');
        c.advance(500); c.mark('recovery');
        assert.ok(c.enemy.stats.damageTaken > 0, `${fighter}/${slot}/${mode}: melee setup must actually hit`);
      }, { mode });
    }
  }
}

// Use real defensive casts, not hand-populated shield/parry state. The enemy
// shares the attacker's fighter in the normal matrix; allies use another one.
const attacks = [
  ['cleo', 'a1'], ['cleo', 'a4'], ['cleo', 'a5'],
  ['viking', 'a1'], ['viking', 'a2'], ['viking', 'a4'], ['viking', 'a5'],
  ['kaida', 'a1'], ['kaida', 'a3'], ['kaida', 'a4'], ['kaida', 'a5'],
  ['diora', 'a4'], ['diora', 'a5'],
];
for (const [fighter, slot] of attacks) {
  for (const guard of ['power-shield', 'deflect', 'barrier', 'spawn-protection']) {
    add(`${fighter}/${slot}/vs-${guard}`, fighter, c => {
      c.ally.x = 1000;
      c.actor.x = 400;
      c.enemy.x = slot === 'a5' && fighter === 'cleo' ? 440 : 460;
      if (guard === 'power-shield') c.g.action(c.enemy, 'a3');
      if (guard === 'deflect') c.g.action(c.enemy, 'a2');
      if (guard === 'barrier') c.g.action(c.enemy, 'a2');
      if (guard === 'spawn-protection') c.enemy.invulnUntil = c.now() + 2000;
      // Align the defensive cast with late attacks so they reach a live parry
      // window (the baseline also records which attack types bypass it).
      if (guard === 'deflect' && (fighter === 'cleo' && slot === 'a4' || fighter === 'kaida' && slot === 'a5')) {
        c.enemy.kaida = null;
        c.enemy.cd.a2 = 0;
        c.g.action(c.actor, slot); c.mark('preparation');
        c.advance(fighter === 'cleo' ? 900 : 850);
        c.g.action(c.enemy, 'a2'); c.mark('guard');
        if (fighter === 'cleo') c.g.releaseAction(c.actor, slot);
        c.mark('release');
      } else {
        c.mark('guard');
        cast(c, slot);
      }
      c.advance(300); c.mark('impact');
      c.advance(5200); c.mark('finished');
      const event = guard === 'power-shield' ? 'shield_block' : guard === 'spawn-protection' ? 'protected_hit' : null;
      if (event) assert.ok(c.events.some(e => e.k === event), `${fighter}/${slot}: ${guard} must actually block an attack`);
    }, { enemyFighter: guard === 'power-shield' ? 'cleo' : guard === 'deflect' ? 'kaida' : 'diora' });
  }
}

for (const [fighter, slot] of [['cleo', 'a4'], ['kaida', 'a5'], ['diora', 'a5']]) {
  for (const interrupt of ['stun', 'harpoon', 'uppercut', 'death']) {
    add(`${fighter}/${slot}/interrupted-by-${interrupt}`, fighter, c => {
      c.ally.x = 1000;
      c.enemy.x = 440;
      c.g.action(c.actor, slot);
      c.advance(100); c.mark('preparation');
      if (interrupt === 'stun') c.g.stun(c.actor, 2000, c.now(), { source: c.enemy, cause: 'sandBlast' });
      if (interrupt === 'harpoon') c.g.grab(c.actor, c.enemy, c.now());
      if (interrupt === 'uppercut') c.g.action(c.enemy, 'a5');
      if (interrupt === 'death') c.g.kill(c.actor, c.enemy.id, { cause: 'test' });
      c.advance(100); c.mark('interrupted');
      c.g.releaseAction(c.actor, slot);
      c.g.action(c.actor, 'm1');
      c.mark('input-after-interruption');
      c.advance(5100); c.mark('recovered');
    }, { enemyFighter: 'cleo' });
  }
}

for (const fighter of baselineFighters) {
  add(`${fighter}/death-respawn-reset`, fighter, c => {
    c.ally.x = 1000;
    c.g.action(c.actor, fighter === 'cleo' ? 'a3' : fighter === 'viking' ? 'a3' : 'a5');
    c.advance(200); c.mark('active');
    c.g.kill(c.actor, c.enemy.id, { cause: 'test' }); c.mark('dead');
    c.advance(8000); c.mark('respawn');
    c.g.reset(); c.mark('round-reset');
  });
}

add('cleo/blink-blocker-and-world-edge', 'cleo', c => {
  c.enemy.x = 660;
  c.g.action(c.actor, 'a2'); c.mark('through-player');
  c.actor.x = 1540; c.actor.cd.a2 = 0;
  c.g.stun(c.actor, 2000, c.now(), { source: c.enemy });
  c.g.action(c.actor, 'a2'); c.mark('edge-and-stun-break');
});
add('cleo/uppercut-platform', 'cleo', c => {
  c.enemy.x = 440;
  c.g.layout.platforms.push({ x: 420, y: 610, w: 140, h: 18 });
  c.g.action(c.actor, 'a5'); c.mark('launch');
  c.advance(300); c.mark('ceiling');
  c.advance(3300); c.mark('stun-expired');
});
add('cleo/sun-fire-empty-and-full-release', 'cleo', c => {
  c.ally.x = 1000; c.enemy.x = 650;
  c.g.action(c.actor, 'a4'); c.g.releaseAction(c.actor, 'a4'); c.mark('empty');
  c.advance(900); c.mark('empty-hit');
  c.actor.cd.a4 = 0;
  c.g.action(c.actor, 'a4'); c.advance(2200); c.mark('full');
  c.g.releaseAction(c.actor, 'a4'); c.advance(500); c.mark('full-hit');
});
add('viking/charge-breaks-stun', 'viking', c => {
  c.g.stun(c.actor, 2000, c.now(), { source: c.enemy });
  c.g.action(c.actor, 'a2'); c.mark('break-stun');
  c.advance(500); c.mark('impact');
});
add('viking/ice-spikes-platform-edge', 'viking', c => {
  c.g.layout.platforms = [{ x: 300, y: 700, w: 280, h: 18 }];
  c.enemy.x = 540; c.ally.x = 620;
  c.g.action(c.actor, 'a5'); c.mark('wave');
  c.advance(250); c.mark('edge-hit');
  c.advance(1000); c.mark('finished');
});
add('kaida/wind-step-charges-and-recharge', 'kaida', c => {
  for (let i = 0; i < 4; i++) {
    c.g.action(c.actor, 'a3'); c.mark(`attempt-${i + 1}`);
    c.advance(500);
  }
  c.advance(28000); c.mark('first-recharge');
  c.g.action(c.actor, 'a3'); c.mark('reuse');
  c.advance(1500); c.mark('other-recharges');
});
add('kaida/wind-step-platform-edge', 'kaida', c => {
  c.g.layout.platforms = [{ x: 300, y: 700, w: 160, h: 18 }];
  c.g.action(c.actor, 'a3'); c.mark('dash');
  c.advance(500); c.mark('edge');
});
add('kaida/falling-star-height', 'kaida', c => {
  c.actor.y = 350; c.actor.onGround = false; c.enemy.x = 510;
  c.g.action(c.actor, 'a4'); c.mark('air-cast');
  c.advance(400); c.mark('dive');
  c.advance(1400); c.mark('landing');
});
for (const fighter of baselineFighters) {
  add(`${fighter}/training-cooldown`, fighter, c => {
    c.g.abilityCooldownCap = 5000;
    const slot = fighter === 'cleo' ? 'a4' : 'a5';
    cast(c, slot);
    c.advance(5000); c.mark('ready');
    cast(c, slot); c.advance(1500); c.mark('reuse');
  });
}
add('diora/stored-powerup-and-tonic', 'diora', c => {
  c.g.applyPowerup(c.actor, { kind: 'pizza', spawn: 0, x: 400, y: 656 }, c.now());
  c.mark('stored');
  c.g.action(c.actor, 'a3'); c.mark('delivered');
  c.ally.x = 460; c.enemy.x = 500;
  c.g.action(c.ally, 'm1'); c.advance(100); c.mark('buffed-hit');
});
for (const targetChange of ['death', 'disconnect', 'out-of-range']) {
  add(`diora/panacea-target-${targetChange}`, 'diora', c => {
    c.g.action(c.actor, 'a5');
    c.advance(500); c.mark('orb-in-flight');
    if (targetChange === 'death') c.g.kill(c.ally, c.enemy.id, { cause: 'test' });
    if (targetChange === 'disconnect') c.g.removePlayer(c.ally.id);
    if (targetChange === 'out-of-range') c.ally.x = 1400;
    c.advance(430); c.mark('arrival');
    c.advance(4300); c.mark('finished');
  });
}
add('shared/buffs-barriers-and-melee', 'viking', c => {
  c.enemy.x = 440;
  c.g.action(c.actor, 'a3');
  c.g.applyPowerup(c.actor, { kind: 'kebab', spawn: 0, x: 400, y: 656 }, c.now());
  c.g.action(c.enemy, 'a2'); c.mark('buffs-and-barrier');
  c.g.action(c.actor, 'm1'); c.advance(100); c.mark('hit');
  c.advance(12100); c.mark('expiry');
}, { enemyFighter: 'diora' });

add('cleo/power-shield-consumption-and-expiry', 'cleo', c => {
  c.g.action(c.actor, 'a3'); c.mark('shield');
  for (let hit = 1; hit <= 4; hit++) {
    c.g.damage(c.actor, c.enemy, 10, 0, 0, c.now(), { cause: 'melee' });
    c.mark(`hit-${hit}`);
  }
  c.actor.cd.a3 = 0;
  c.g.action(c.actor, 'a3');
  c.advance(20000); c.mark('expired');
  c.g.damage(c.actor, c.enemy, 10, 0, 0, c.now(), { cause: 'melee' }); c.mark('unprotected-hit');
});

// Retain the legacy helper behavior while moving code out of Game, even
// though these abilities are no longer in the selectable five-slot layouts.
for (const [fighter, id] of [['cleo', 'dash'], ['cleo', 'heal'], ['viking', 'charge'], ['viking', 'slam']]) {
  add(`${fighter}/legacy-${id}`, fighter, c => {
    c.enemy.x = 460;
    if (id === 'slam') { c.actor.y = 500; c.actor.onGround = false; }
    assert.ok(c.g.useAbility(c.actor, id, c.now()), `${id} should still activate`);
    c.mark('legacy-cast');
    c.advance(1000); c.mark('resolved');
  });
}

function delta(before, after) {
  const changes = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changes[key] = after[key] ?? null;
  }
  return changes;
}

function canonicalJson(value) {
  return JSON.stringify(value, (_key, entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
    return Object.fromEntries(Object.keys(entry).sort().map(key => [key, entry[key]]));
  });
}

let importSerial = 0;
async function trace(scenario, mutation = null) {
  // A fresh Game module gives each case stable IDs without a production hook.
  const { Game } = await import(`../server/game.js?fighter-baseline=${++importSerial}`);
  const restoreRandom = Math.random;
  Math.random = random(SEED);
  try {
    let elapsed = 0;
    const g = new Game({
      clock: () => START + elapsed,
      rng: random(SEED ^ 0xabcdef),
      gameMode: scenario.mode === 'ffa' ? GAME_MODES.freeForAll : GAME_MODES.teamBattle,
      layout: {
        platforms: [{ x: 0, y: 700, w: 1600, h: 200, ground: true }],
        spawns: { cleo: [{ x: 200, y: 656 }], viking: [{ x: 1200, y: 656 }] },
        powerupSpawns: [],
      },
    });
    // Suppress unrelated automatic pickups during the 30-second charge test.
    g.nextPowerupAt = Infinity;
    const direction = scenario.mode === 'team-left' ? -1 : 1;
    const battleTeam = direction === 1 ? 'cleo' : 'viking';
    const otherSide = direction === 1 ? 'viking' : 'cleo';
    const actor = g.addPlayer('Actor', scenario.fighter, { battleTeam });
    const ally = g.addPlayer('Ally', scenario.fighter === 'kaida' ? 'viking' : 'kaida', { battleTeam });
    const enemy = g.addPlayer('Enemy', scenario.enemyFighter ?? scenario.fighter, { battleTeam: otherSide });
    for (const [p, x, f] of [[actor, direction === 1 ? 400 : 1100, direction], [ally, direction === 1 ? 450 : 1050, direction], [enemy, direction === 1 ? 500 : 1000, -direction]]) {
      Object.assign(p, { x, y: 700 - PLAYER.h, vx: 0, vy: 0, facing: f, onGround: true, invulnUntil: 0 });
      p.history.length = 0;
    }
    // Support spells have real missing health to restore; enemies remain full.
    actor.hp = 190; ally.hp = 130;
    mutation?.(g, { actor, ally, enemy });

    const phases = [];
    let hash = createHash('sha256');
    let frames = 0;
    let lastFrame;
    let previousPlayers = [];
    let previousStats = [];
    const events = [], effects = [], feed = [];
    const allEvents = [];
    function observe() {
      const { gameId, ...snapshot } = g.snapshot();
      // Contribution telemetry is covered separately; keep the reviewed combat
      // baseline focused on pre-existing movement, damage, FX and events.
      // The bounded death recap is presentation metadata, verified separately.
      snapshot.players = snapshot.players.map(({ cp, recap, ...player }) => player);
      snapshot.events = snapshot.events
        .filter((event) => !['heal', 'absorb', 'buff_damage', 'assist'].includes(event.k))
        .map(({ seasonId, ...event }) => event);
      lastFrame = JSON.parse(JSON.stringify({ at: elapsed, ...snapshot, stats: [...g.players.values()].map(p => {
        const { contribution, ...stats } = p.stats;
        return { id: p.id, ...stats };
      }) }));
      // JSON is hashed on EVERY tick and input boundary, including ordered FX,
      // events and projectile state. Summaries below stay readable in review.
      // Object property order is immaterial; array/event order is preserved.
      hash.update(canonicalJson(lastFrame) + '\n');
      frames++;
      events.push(...lastFrame.events.map(e => ({ at: elapsed, ...e })));
      allEvents.push(...lastFrame.events);
      effects.push(...lastFrame.fx.map(e => ({ at: elapsed, ...e })));
      feed.push(...lastFrame.feed.map(e => ({ at: elapsed, ...e })));
    }
    function mark(label) {
      observe();
      const players = lastFrame.players.map(p => ({ i: p.i, ...delta(previousPlayers.find(old => old.i === p.i) ?? {}, p) }));
      const stats = lastFrame.stats.map(p => ({ id: p.id, ...delta(previousStats.find(old => old.id === p.id) ?? {}, p) }));
      phases.push({ label, at: elapsed, frames, sha256: hash.digest('hex'), players, stats, events: events.splice(0), fx: effects.splice(0), feed: feed.splice(0) });
      previousPlayers = lastFrame.players;
      previousStats = lastFrame.stats;
      hash = createHash('sha256'); frames = 0;
    }
    const c = {
      g, actor, ally, enemy, direction, mark, events: allEvents, now: () => START + elapsed,
      advance(ms) {
        // Count from the segment's start to avoid accumulating clock drift.
        const start = elapsed;
        const ticks = Math.ceil(ms / TICK_MS);
        for (let tick = 1; tick <= ticks; tick++) {
          elapsed = start + Math.min(ms, tick * TICK_MS);
          g.update(); observe();
        }
      },
    };
    // Exclude unchanged defaults from readable phase deltas. Their full values
    // are still part of the initial frame hash and every following frame.
    observe(); previousPlayers = lastFrame.players; previousStats = lastFrame.stats;
    scenario.run(c);
    return { name: scenario.name, phases };
  } finally {
    Math.random = restoreRandom;
  }
}

async function collect() {
  const cases = [];
  for (const scenario of scenarios) cases.push(await trace(scenario));
  return { format: 1, seed: SEED, cases };
}

if (process.argv.includes('--record')) {
  process.stdout.write(JSON.stringify(await collect()) + '\n');
} else {
  const expected = reviewedBaseline;
  const actual = await collect();
  assert.equal(actual.format, expected.format, 'baseline format');
  assert.equal(actual.seed, expected.seed, 'baseline random seed');
  assert.deepEqual(actual.cases.map(c => c.name), expected.cases.map(c => c.name), 'scenario coverage differs from the reviewed baseline');
  for (let i = 0; i < actual.cases.length; i++) {
    assert.deepEqual(actual.cases[i], expected.cases[i], `fighter behavior changed: ${actual.cases[i].name}`);
  }
  assert.deepEqual(await collect(), actual, 'replay must be identical with fresh clocks, IDs and both seeded random sources');
  console.log(`FIGHTER BEHAVIOR OK: ${actual.cases.length} scenarios match the pre-refactor baseline; independent replay is identical`);

  if (process.argv.includes('--verify-detector')) {
    const probes = [
      ['damage', 'cleo/a1/team-right', g => { const original = g.damage; g.damage = function(target, source, amount, ...rest) { return original.call(this, target, source, amount + 1, ...rest); }; }],
      ['position', 'cleo/a2/team-right', (g, { actor }) => { const original = g.action; g.action = function(...args) { original.apply(this, args); actor.x += 1; }; }],
      ['cooldown', 'viking/a1/team-right', g => { const original = g.abilityCooldown; g.abilityCooldown = ability => original.call(g, ability) + 1; }],
      ['status duration', 'cleo/a1/team-right', g => { const original = g.stun; g.stun = function(target, duration, ...rest) { return original.call(this, target, duration + 100, ...rest); }; }],
      ['event order', 'cleo/a1/team-right', g => { const original = g.stat; g.stat = function(...args) { original.apply(this, args); this.events.reverse(); }; }],
    ];
    for (const [label, name, mutation] of probes) {
      const scenario = scenarios.find(s => s.name === name);
      const changed = await trace(scenario, mutation);
      const baseline = expected.cases.find(s => s.name === name);
      assert.notDeepEqual(changed, baseline, `detector missed an intentional change to ${label}`);
      console.log(`DETECTOR OK: intentional change to ${label} was caught`);
    }
  }
}
