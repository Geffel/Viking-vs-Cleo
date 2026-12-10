// Plattformar: taktraff underifran, landning uppifran och nedatdropp.

import { Game } from '../server/game.js';
import { FIGHTER_IDS, MAP, PLAYER, TICK_MS, platformSurfaceY } from '../shared/constants.js';

const top = MAP.platforms.find((pl) => pl.x === 0 && pl.y === 383);
const mid = MAP.platforms.find((pl) => pl.x === 676 && pl.y === 607);
const ground = MAP.platforms.find((pl) => pl.ground);

let clock = 100000;
const fails = [];

const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'OK  ' : 'FEL '} ${label}${extra ? '  ' + extra : ''}`);
  if (!ok) fails.push(label);
};

function advance(g, ms) {
  const end = clock + ms;
  while (clock + TICK_MS <= end) {
    clock += TICK_MS;
    g.update();
  }
  if (clock < end) {
    clock = end;
    g.update();
  }
}

function until(g, pred, ms = 3000) {
  const end = clock + ms;
  while (clock < end) {
    if (pred()) return true;
    advance(g, TICK_MS);
  }
  return pred();
}

function standOn(p, pl, x = 700) {
  p.x = x;
  p.y = pl.y - PLAYER.h;
  p.vx = 0;
  p.vy = 0;
  p.onGround = true;
  p.invulnUntil = 0;
  p.history.length = 0;
}

function isOn(p, pl) {
  return p.onGround && Math.abs(p.y - (pl.y - PLAYER.h)) < 0.001;
}

const game = new Game({ clock: () => clock, rng: () => 1, layout: MAP });
const player = game.addPlayer('Dropper', 'cleo');

standOn(player, top);
game.action(player, 'drop');
check('pil ned slapper plattformen', !player.onGround && player.vy > 0);
check('landar pa nasta plattformen', until(game, () => isOn(player, mid)), `y ${player.y}`);

game.action(player, 'drop');
check('andra trycket slapper nasta plattform', !player.onGround && player.vy > 0);
check('landar pa marken efter sista droppet', until(game, () => isOn(player, ground)), `y ${player.y}`);

const groundY = player.y;
game.action(player, 'drop');
advance(game, 250);
check('marken gar inte att droppa igenom', isOn(player, ground) && player.y === groundY, `y ${player.y}`);

const floor = { x: 0, y: 760, w: 1600, h: 140, ground: true };
const ceiling = { x: 300, y: 600, w: 200, h: 18 };

function scenario(fighter = 'cleo', platforms = [floor, ceiling]) {
  const game = new Game({ clock: () => clock, rng: () => 1,
    layout: { ...MAP, platforms, powerupSpawns: [] } });
  const player = game.addPlayer('Jumper', fighter);
  standOn(player, floor, 380);
  player.nextJumpAt = 0;
  return { game, player };
}

for (const fighter of FIGHTER_IDS) {
  const { game, player } = scenario(fighter);
  game.action(player, 'jump');
  const hit = until(game, () => player.vy === 0 && !player.onGround);
  check(`${fighter}: hopp stoppas exakt vid undersidan`, hit && player.y === ceiling.y + ceiling.h);
  check(`${fighter}: vanlig taktraff ger ingen stun`, player.stunnedUntil <= clock);
  game.action(player, 'jump');
  check(`${fighter}: taktraff ger inget nytt hopp i luften`, player.vy === 0 && !player.onGround);
  advance(game, TICK_MS);
  check(`${fighter}: faller direkt efter taktraffen`, player.vy > 0 && player.y > ceiling.y + ceiling.h);
  check(`${fighter}: landar tillbaka under plattformen`, until(game, () => isOn(player, floor)));
}

for (const [label, x, blocked] of [
  ['overlappar vanster kant', ceiling.x - PLAYER.w + 1, true],
  ['overlappar hoger kant', ceiling.x + ceiling.w - 1, true],
  ['precis utanfor vanster kant', ceiling.x - PLAYER.w, false],
  ['precis utanfor hoger kant', ceiling.x + ceiling.w, false],
]) {
  const { game, player } = scenario();
  player.x = x;
  game.action(player, 'jump');
  let minY = player.y;
  for (let frame = 0; frame < 60; frame++) {
    advance(game, TICK_MS);
    minY = Math.min(minY, player.y);
  }
  check(label, blocked ? minY === ceiling.y + ceiling.h : minY < ceiling.y - PLAYER.h, `min y ${minY}`);
}

{
  const { game, player } = scenario();
  player.x = ceiling.x - PLAYER.w - 10;
  game.action(player, 'jump');
  const cleared = until(game, () => player.y + PLAYER.h <= ceiling.y);
  player.input.right = true;
  check('kan hoppa upp pa plattformen fran sidan', cleared && until(game, () => isOn(player, ceiling)));
}

{
  const { game, player } = scenario();
  player.y = ceiling.y - PLAYER.h - 30;
  player.vy = 4;
  player.onGround = false;
  check('landning ovanpa plattform fungerar', until(game, () => isOn(player, ceiling)));
}

{
  const lower = { ...ceiling, y: 640 };
  // The farther ceiling is deliberately first in the layout.
  const { game, player } = scenario('cleo', [floor, ceiling, lower]);
  player.y = 700;
  player.vy = -120;
  player.onGround = false;
  advance(game, TICK_MS);
  check('hog uppatfart stoppas av narmaste undersidan', player.y === lower.y + lower.h && player.vy === 0);
  player.vy = PLAYER.jumpVel;
  advance(game, TICK_MS);
  check('start direkt mot taket kan inte passera igenom', player.y === lower.y + lower.h && player.vy === 0);
}

{
  const arch = { ...ceiling, archRise: 30, ground: true, bridge: true };
  const { game, player } = scenario('cleo', [floor, arch]);
  game.action(player, 'jump');
  const hit = until(game, () => player.vy === 0 && !player.onGround);
  check('valvd bro stoppar hopp vid sin lokala undersida', hit &&
    player.y === platformSurfaceY(arch, player.x + PLAYER.w / 2) + arch.h);
}

console.log('');
console.log(fails.length ? `${fails.length} TEST MISSLYCKADES: ${fails.join(', ')}` : 'ALLA PLATTFORMS-TESTER OK');
process.exit(fails.length ? 1 : 0);
