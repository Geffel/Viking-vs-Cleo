import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { ABILITIES, ABILITY_TUNING, DAMAGE_BUFF, GAME_MODES, PLAYER, TICK_MS } from '../shared/constants.js';

let clock = 100000;

function scenario({ ally = true } = {}) {
  clock = 100000;
  const layout = {
    platforms: [{ x: 0, y: 700, w: 1600, h: 200, ground: true }],
    spawns: { cleo: [{ x: 200, y: 656 }], viking: [{ x: 600, y: 656 }] },
    powerupSpawns: [],
  };
  const g = new Game({ clock: () => clock, rng: () => 1, layout, gameMode: GAME_MODES.teamBattle });
  const diora = g.addPlayer('Diora', 'diora', { battleTeam: 'cleo' });
  const friend = ally ? g.addPlayer('Friend', 'kaida', { battleTeam: 'cleo' }) : null;
  const enemy = g.addPlayer('Enemy', 'viking', { battleTeam: 'viking' });
  place(diora, 200, 1);
  if (friend) place(friend, 300, 1);
  place(enemy, 235, -1);
  return { g, diora, friend, enemy };
}

function place(p, x, facing) {
  p.x = x;
  p.y = 656;
  p.vx = 0;
  p.vy = 0;
  p.facing = facing;
  p.onGround = true;
  p.invulnUntil = 0;
}

function advance(g, ms) {
  const start = clock;
  const ticks = Math.ceil(ms / TICK_MS);
  for (let tick = 1; tick <= ticks; tick++) {
    clock = start + Math.min(ms, tick * TICK_MS);
    g.update();
  }
}

{
  const { g, diora, friend, enemy } = scenario();
  friend.hp = 180;
  g.update();
  const snapshot = g.snapshot().players.find((p) => p.i === diora.id);
  assert.equal(snapshot.dt, friend.id, 'a teammate is preferred even when an enemy is closer');
  assert.equal(snapshot.dl, 1, 'the teammate link is green');
  g.action(diora, 'a1');
  assert.equal(friend.hp, 230);
  assert.equal(enemy.hp, PLAYER.maxHp);
  assert.ok(g.events.some((event) => event.k === 'heal' && event.abilityId === 'lifeSerum' && event.amount === 50), 'Life Serum reports actual ally healing');
  assert.equal(diora.cd.a1, clock + ABILITIES.diora.a1.cooldown);
}

{
  const { g, diora, enemy } = scenario({ ally: false });
  diora.hp = 190;
  g.update();
  const snapshot = g.snapshot().players.find((p) => p.i === diora.id);
  assert.equal(snapshot.dt, enemy.id);
  assert.equal(snapshot.dl, 2, 'an enemy-only link is red');
  g.action(diora, 'a1');
  assert.equal(diora.hp, 240, 'support spells target Diora herself through a red link');
  assert.equal(enemy.hp, PLAYER.maxHp);
}

{
  const { g, diora, friend, enemy } = scenario();
  const second = g.addPlayer('Second ally', 'diora', { battleTeam: diora.battleTeam });
  const third = g.addPlayer('Third ally', 'viking', { battleTeam: diora.battleTeam });
  place(second, 340, 1);
  place(third, 385, 1);
  g.update();
  assert.equal(diora.dioraTargetId, friend.id);
  g.action(diora, 'dioraCycleLink');
  assert.equal(diora.dioraTargetId, second.id);
  g.action(diora, 'dioraCycleLink');
  assert.equal(diora.dioraTargetId, third.id);
  g.action(diora, 'dioraCycleLink');
  assert.equal(diora.dioraTargetId, friend.id, 'cycle wraps through teammates only');
  g.action(diora, 'dioraCycleLink');
  g.update();
  assert.equal(diora.dioraTargetId, second.id, 'a manual selection sticks even with closer allies');
  second.hp = 150;
  g.action(diora, 'a1');
  assert.equal(second.hp, 200, 'a cast uses the selected same-fighter teammate');

  g.removePlayer(second.id);
  g.update();
  assert.equal(diora.dioraTargetId, friend.id, 'a disconnected target falls back to the nearest teammate');
  third.x = 280;
  g.update();
  assert.equal(diora.dioraTargetId, friend.id, 'the fallback holds while teammates remain in range');
  friend.x = third.x = 1400;
  g.update();
  assert.equal(diora.dioraTargetId, enemy.id);
  friend.x = 300;
  third.x = 280;
  g.update();
  assert.equal(diora.dioraTargetId, third.id, 'leaving all teammates resets the selection');
}

{
  const { g, diora, enemy } = scenario({ ally: false });
  const second = g.addPlayer('Second enemy', 'diora', { battleTeam: enemy.battleTeam });
  place(second, 360, 1);
  const friend = g.addPlayer('Ally', 'cleo', { battleTeam: diora.battleTeam });
  place(friend, 1400, 1);
  g.action(diora, 'dioraCycleLink');
  assert.equal(diora.dioraTargetId, second.id, 'enemy targets cycle if no ally is in range');
  friend.x = 410;
  g.update();
  assert.equal(diora.dioraTargetId, friend.id, 'any valid teammate takes priority over a selected enemy');
  friend.x = 1400;
  g.update();
  assert.equal(diora.dioraTargetId, second.id, 'enemy selection survives while enemies stay in range');
  second.x = enemy.x = 1400;
  g.update();
  assert.equal(diora.dioraTargetId, 0);
  enemy.x = 235;
  second.x = 360;
  g.update();
  assert.equal(diora.dioraTargetId, enemy.id, 'leaving all enemies resets the selection');

  g.gameMode = GAME_MODES.freeForAll;
  friend.x = 300;
  g.action(diora, 'dioraCycleLink');
  g.action(diora, 'dioraCycleLink');
  assert.equal(diora.dioraTargetId, friend.id, 'FFA cycles every other player as an enemy');
  assert.equal(diora.dioraLink, 'red');
  friend.dead = true;
  friend.respawnAt = clock + PLAYER.respawnMs;
  g.update();
  assert.equal(diora.dioraTargetId, enemy.id, 'dead targets are skipped');
  g.resetPlayerAt(diora, { x: 200, y: 656 });
  second.x = 210;
  g.update();
  assert.equal(diora.dioraTargetId, second.id, 'respawn resets manual targeting');
}

{
  const { g, diora, friend } = scenario();
  diora.hp = 100;
  friend.hp = 100;
  g.action(diora, 'dioraCycleLink');
  g.action(diora, 'a1', null, [diora.id], true);
  assert.equal(diora.hp, 150, 'self-cast healing overrides a green link');
  assert.equal(friend.hp, 100);
  g.action(diora, 'a2');
  assert.equal(friend.dioraShieldHp, ABILITY_TUNING.diora.barrierHp, 'self-cast applies only to its own ability');
  assert.equal(diora.dioraTargetId, friend.id, 'self-casting preserves the selected link');
  g.action(diora, 'a3', null, [diora.id], true);
  assert.equal(diora.dioraBuffOwnerId, diora.id);
  assert.equal(friend.dioraBuffUntil, 0);
}

{
  const { g, diora, enemy } = scenario({ ally: false });
  place(enemy, 200 + ABILITY_TUNING.diora.linkRange, -1);
  g.action(diora, 'a4', null, [diora.id], true);
  assert.ok(g.fx.some((fx) => fx.k === 'diora_ampoule' && fx.id === diora.id && !fx.hostile));
  assert.equal(diora.dioraShieldHp, 0, 'Shock Ampoule creates a cloud, not a shield');
  assert.equal(enemy.hp, PLAYER.maxHp, 'self-casting starts a cloud without instant damage');
}

{
  const { g, diora, enemy } = scenario({ ally: false });
  place(enemy, 200 + ABILITY_TUNING.diora.linkRange, -1);
  diora.hp = 100;
  g.action(diora, 'a5', null, [diora.id], true);
  assert.equal(diora.dioraChannel.targetId, diora.id, 'self-cast Panacea overrides the enemy link');
  g.action(diora, 'dioraCycleLink');
  advance(g, ABILITY_TUNING.diora.panaceaDurationMs);
  assert.equal(diora.hp, 100 + 4 * ABILITY_TUNING.diora.panaceaHeal);
  advance(g, ABILITY_TUNING.diora.panaceaOrbTravelMs);
  assert.equal(diora.hp, 100 + 5 * ABILITY_TUNING.diora.panaceaHeal, 'the fifth self-healing orb arrives after the channel ends');
  assert.equal(enemy.hp, PLAYER.maxHp);
}

{
  const { g, diora, friend, enemy } = scenario();
  g.update();
  g.action(diora, 'a2');
  assert.equal(friend.dioraShieldHp, ABILITY_TUNING.diora.barrierHp);
  assert.ok(g.fx.some((fx) => fx.k === 'diora_barrier' && fx.abilityId === 'barrierBlend'), 'Barrier Blend identifies its cast sound');
  g.damage(friend, enemy, 40, 0, 0, clock, { cause: 'test', noDamageModifiers: true, noKnockback: true });
  assert.equal(friend.hp, PLAYER.maxHp - 10, 'the barrier absorbs damage before health');
  assert.equal(friend.dioraShieldHp, 0);
  assert.ok(g.events.some((event) => event.k === 'absorb' && event.amount === ABILITY_TUNING.diora.barrierHp), 'ally barrier absorption is reported');
  assert.ok(g.fx.some((fx) => fx.k === 'diora_barrier_hit'));
}

{
  const { g, diora, friend, enemy } = scenario();
  enemy.x = 360;
  enemy.facing = -1;
  g.update();
  g.action(diora, 'a3');
  assert.equal(friend.dioraBuffUntil, clock + ABILITY_TUNING.diora.tonicMs);
  g.damage(enemy, friend, 10, 0, 0, clock, { cause: 'test', noKnockback: true });
  assert.equal(enemy.hp, PLAYER.maxHp - 11, 'battle tonic increases the linked ally damage by 10%');
  assert.ok(g.events.some((event) => event.k === 'buff_damage' && event.amount === 1), 'Battle Tonic reports its actual bonus damage');
}

{
  const { g, diora, friend } = scenario();
  friend.hp = 100;
  g.applyPowerup(diora, { kind: 'pizza', spawn: 0, x: diora.x, y: diora.y }, clock);
  assert.equal(diora.dioraStoredPowerup, 'pizza', 'Diora stores a powerup while Battle tonic is ready');
  assert.equal(diora.hp, PLAYER.maxHp, 'a stored powerup is not applied to Diora immediately');
  assert.ok(g.fx.some((fx) => fx.k === 'diora_powerup_store' && fx.powerup === 'pizza'));
  assert.equal(g.snapshot().players.find((p) => p.i === diora.id).dpu, 'pizza', 'the stored powerup is exposed to the HUD');

  g.update();
  g.action(diora, 'a3');
  assert.equal(friend.hp, 100 + 45, 'Battle tonic forwards the stored powerup to the linked ally');
  assert.equal(friend.dioraBuffUntil, clock + ABILITY_TUNING.diora.tonicMs, 'the regular tonic buff is kept');
  assert.equal(diora.dioraStoredPowerup, '', 'the delivered powerup leaves Battle tonic');
  assert.equal(diora.stats.powerups, 1, 'the pickup is credited to Diora');
  assert.equal(friend.stats.powerups, 0, 'forwarding does not count as a second pickup');
}

{
  const { g, diora } = scenario();
  diora.hp = 100;
  diora.cd.a3 = clock + 1000;
  g.applyPowerup(diora, { kind: 'pizza', spawn: 0, x: diora.x, y: diora.y }, clock);
  assert.equal(diora.dioraStoredPowerup, '', 'Diora cannot store a powerup while Battle tonic is cooling down');
  assert.equal(diora.hp, 145, 'a powerup collected during cooldown is used on Diora');
}

{
  const { g, diora } = scenario({ ally: false });
  diora.hp = 100;
  g.applyPowerup(diora, { kind: 'pizza', spawn: 0, x: diora.x, y: diora.y }, clock);
  assert.equal(diora.dioraStoredPowerup, '', 'Diora does not store a powerup without a teammate');
  assert.equal(diora.hp, 145, 'without a teammate the powerup is used on Diora');
}

{
  const { g, diora, friend } = scenario();
  diora.hp = 100;
  g.applyPowerup(diora, { kind: 'kebab', spawn: 0, x: diora.x, y: diora.y }, clock);
  g.applyPowerup(diora, { kind: 'pizza', spawn: 1, x: diora.x, y: diora.y }, clock);
  assert.equal(diora.dioraStoredPowerup, 'kebab', 'the first stored powerup stays in the single tonic slot');
  assert.equal(diora.hp, 145, 'an additional powerup is used by Diora while the slot is full');

  friend.x = 1400;
  g.update();
  g.action(diora, 'a3');
  assert.equal(diora.dmgBuffUntil, clock + DAMAGE_BUFF.durationMs, 'a stored powerup goes to Diora when no ally is linked at cast time');
  assert.equal(diora.dioraStoredPowerup, '');
}

for (const ally of [true, false]) {
  const { g, diora, friend, enemy } = scenario({ ally });
  const anchor = friend ?? enemy;
  const cfg = ABILITY_TUNING.diora;
  assert.equal(cfg.ampouleDurationMs, 10000);
  assert.equal(cfg.ampouleTickMs, 1000);
  assert.equal(cfg.ampouleTickAmount, 5);
  diora.hp = 100;
  if (friend) friend.hp = 100;
  enemy.hp = 200;
  const outside = g.addPlayer('Outside', 'cleo', { battleTeam: enemy.battleTeam });
  place(outside, anchor.x + cfg.ampouleRadius + 1, -1);
  g.action(diora, 'a4');
  const cloud = g.dioraAmpouleClouds[0];
  assert.equal(cloud.x, anchor.x + PLAYER.w / 2);
  assert.equal(cloud.expiresAt, clock + 10000);
  assert.equal(enemy.hp, 200, 'casting causes no instant damage');
  assert.equal(anchor.dioraShieldHp, 0, 'casting grants no barrier');
  assert.ok(g.fx.some(fx => fx.k === 'diora_ampoule' && fx.hostile === !ally && fx.durationMs === 10000));
  advance(g, 999);
  assert.equal(enemy.hp, 200, 'no tick before one second');
  advance(g, 1);
  assert.equal(enemy.hp, 195, 'the first tick damages an enemy');
  assert.equal(diora.hp, 105, 'the same cloud heals its caster');
  if (friend) {
    assert.equal(friend.hp, 105, 'the same tick heals an ally');
    assert.ok(g.events.some(e => e.k === 'heal' && e.abilityId === 'shockAmpoule' && e.amount === 5));
  }
  assert.equal(outside.hp, PLAYER.maxHp, 'enemies outside the radius are unaffected');
  const initialX = cloud.x;
  const anchorX = anchor.x;
  anchor.x = 1300;
  advance(g, 1000);
  assert.equal(cloud.x, initialX, 'the cloud remains at its cast position');
  assert.equal(anchor.hp, ally ? 105 : 195, 'the cloud does not follow its target');
  anchor.x = anchorX;
  const beforeLast = enemy.hp;
  advance(g, 7999);
  assert.equal(enemy.hp, beforeLast - 7 * 5, 'ticks repeat through second nine');
  advance(g, 1);
  assert.equal(enemy.hp, beforeLast - 8 * 5, 'the final tick occurs at ten seconds');
  assert.equal(g.dioraAmpouleClouds.length, 0, 'the cloud expires after its final tick');
  const after = enemy.hp;
  advance(g, 1000);
  assert.equal(enemy.hp, after, 'no tick occurs after expiry');
}

{
  const { g, diora, friend, enemy } = scenario();
  enemy.x = 360;
  g.action(diora, 'a3');
  assert.equal(ABILITY_TUNING.diora.tonicMs, 20000);
  advance(g, 19999);
  g.damage(enemy, friend, 10, 0, 0, clock, { cause: 'test', noKnockback: true });
  assert.equal(enemy.hp, PLAYER.maxHp - 11, 'Tonic remains effective just before 20 seconds');
  advance(g, 1);
  g.damage(enemy, friend, 10, 0, 0, clock, { cause: 'test', noKnockback: true });
  assert.equal(enemy.hp, PLAYER.maxHp - 21, 'Tonic expires exactly at 20 seconds');
}

{
  const { g, diora, friend } = scenario();
  friend.hp = 100;
  g.update();
  g.action(diora, 'a5');
  assert.ok(diora.dioraChannel);
  const beforeX = diora.x;
  diora.input.right = true;
  advance(g, ABILITY_TUNING.diora.panaceaDurationMs - 100);
  assert.equal(diora.x, beforeX, 'Diora stands still while channeling');
  advance(g, 100);
  assert.equal(friend.hp, 220, 'four orbs have arrived when the three-second channel ends');
  assert.equal(diora.dioraChannel, null);
  const orbs = g.fx.filter((fx) => fx.k === 'diora_panacea_orb');
  assert.equal(orbs.length, 5, 'all five orbs launch before the channel ends');
  assert.deepEqual(
    { x: orbs[0].x, y: orbs[0].y },
    {
      x: beforeX + PLAYER.w / 2 + diora.facing * ABILITY_TUNING.diora.panaceaStaffTipForward,
      y: diora.y + PLAYER.h - ABILITY_TUNING.diora.panaceaStaffTipAboveFeet,
    },
    'Panacea orbs leave the ornamental tip of Diora\'s staff',
  );
  advance(g, ABILITY_TUNING.diora.panaceaOrbTravelMs);
  assert.equal(friend.hp, 250, 'all five Panacea orbs heal 30 HP each');
  assert.ok(diora.x > beforeX, 'movement resumes after the channel ends');
}

{
  const { g, diora, enemy } = scenario({ ally: false });
  g.update();
  g.action(diora, 'a5');
  advance(g, ABILITY_TUNING.diora.panaceaDurationMs);
  assert.equal(enemy.hp, PLAYER.maxHp - ABILITY_TUNING.diora.panaceaDamage * 4, 'four hostile orbs have arrived at channel end');
  advance(g, ABILITY_TUNING.diora.panaceaOrbTravelMs);
  assert.equal(enemy.hp, PLAYER.maxHp - 105, 'all five hostile orbs deal 21 damage each');
}

// Pin the approved timing independently of tuning. Every launch and impact
// must occur at its own boundary, including the final impact after channel end.
for (const targetKind of ['ally', 'enemy', 'self']) {
  const { g, diora, friend, enemy } = scenario({ ally: targetKind === 'ally' });
  const target = targetKind === 'ally' ? friend : targetKind === 'enemy' ? enemy : diora;
  const hostile = targetKind === 'enemy';
  target.hp = hostile ? PLAYER.maxHp : 100;
  const initialHp = target.hp;
  const started = clock;
  g.action(diora, 'a5', null, [diora.id], targetKind === 'self');
  assert.equal(diora.dioraChannel.targetId, target.id);
  assert.equal(diora.dioraChannel.until, started + 3000, 'Panacea channels for three seconds');
  const timeline = [300, 900, 1500, 2100, 2700].flatMap(at => [
    { at, type: 'launch' }, { at: at + 430, type: 'impact' },
  ]).concat({ at: 3000, type: 'end' }).sort((a, b) => a.at - b.at);
  let launched = 0, arrived = 0;
  const assertProgress = label => {
    assert.equal(g.fx.filter(fx => fx.k === 'diora_panacea_orb').length, launched, `${targetKind}: ${label} orb count`);
    assert.equal(target.hp, initialHp + arrived * (hostile ? -21 : 30), `${targetKind}: ${label} HP`);
  };
  for (const { at, type } of timeline) {
    advance(g, started + at - clock - 1);
    assertProgress(`before ${type} at ${at} ms`);
    if (at <= 3000) assert.ok(diora.dioraChannel, 'the channel remains active until 3000 ms');
    advance(g, 1);
    if (type === 'launch') launched++;
    if (type === 'impact') arrived++;
    if (at >= 3000) assert.equal(diora.dioraChannel, null, 'the final orb arrives after the channel ends');
    assertProgress(`${type} at ${at} ms`);
  }
  assert.equal(g.dioraPanaceaImpacts.length, 0, 'every launched orb has resolved');
  assert.equal(diora.stats.abilityUses.panacea, 1, 'five orbs count as one ability use');
}

{
  const { g, diora, enemy } = scenario({ ally: false });
  g.update();
  g.action(diora, 'a5');
  advance(g, ABILITY_TUNING.diora.panaceaOrbTimes[0]);
  assert.equal(enemy.hp, PLAYER.maxHp, 'Panacea does not deal damage when the orb launches');
  advance(g, ABILITY_TUNING.diora.panaceaOrbTravelMs - 1);
  assert.equal(enemy.hp, PLAYER.maxHp, 'Panacea waits for the orb to reach its target');
  advance(g, 1);
  assert.equal(enemy.hp, PLAYER.maxHp - ABILITY_TUNING.diora.panaceaDamage, 'Panacea deals damage exactly when the orb arrives');
}

{
  const { g, diora, enemy } = scenario({ ally: false });
  enemy.hp = ABILITY_TUNING.diora.panaceaDamage;
  g.update();
  g.action(diora, 'a5');
  const channelEnds = diora.dioraChannel.until;
  advance(g, ABILITY_TUNING.diora.panaceaOrbTimes[0]);
  assert.equal(enemy.dead, false, 'the target lives while the first Panacea orb is travelling');
  advance(g, ABILITY_TUNING.diora.panaceaOrbTravelMs);
  assert.equal(enemy.dead, true, 'the first Panacea orb kills the low-health target');
  // Respawn early enough to exercise target reuse within the shorter channel.
  enemy.respawnAt = clock + 100;
  advance(g, TICK_MS);
  assert.equal(diora.dioraChannel, null, 'Panacea releases a target as soon as it dies');
  const orbCount = g.fx.filter((fx) => fx.k === 'diora_panacea_orb').length;
  advance(g, 100);
  assert.ok(clock < channelEnds, 'the respawn is inside the original channel window');
  assert.equal(enemy.dead, false, 'the target has respawned while the original channel would still be active');
  advance(g, channelEnds - clock + ABILITY_TUNING.diora.panaceaOrbTravelMs);
  assert.equal(g.fx.filter((fx) => fx.k === 'diora_panacea_orb').length, orbCount, 'the old channel does not attack the respawned target');
  const snapshot = g.snapshot().players.find((p) => p.i === diora.id);
  assert.equal(snapshot.dp, 0, 'the old Panacea beam stays gone after target respawn');
  assert.equal(snapshot.dpt, 0, 'the respawned player is no longer the old channel target');
}

{
  const { g, diora } = scenario({ ally: false });
  const friendly = g.addBot('cleo', { battleTeam: diora.battleTeam, stationary: true, name: 'Friendly dummy' });
  place(friendly, 380, -1);
  const startX = friendly.x;
  advance(g, 2000);
  assert.equal(friendly.x, startX, 'the friendly training dummy stays stationary');
  assert.equal(friendly.botMode, 'stationary');
}

assert.equal(Object.keys(ABILITIES.diora).length, 5);
console.log('DIORA TESTS OK: links, self-cast, barrier, tonic powerup storage, shock ampoule and Panacea');
