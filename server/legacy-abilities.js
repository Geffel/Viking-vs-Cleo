import { ABILITY_TUNING, PLAYER } from '../shared/constants.js';

// Older helpers remain available to existing Game callers; active fighters
// define their selectable abilities in their own modules.
export function useLegacyAbility(g, p, id, t) {
  const cfg = ABILITY_TUNING[id];
  const hpBefore = p.hp;
  switch (id) {
    case 'dash':
      p.vx = p.facing * cfg.speed;
      p.dashUntil = t + cfg.durationMs;
      g.fx.push({ k: 'dash', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, f: p.facing, team: p.team });
      return true;

    case 'heal':
      if (p.hp >= PLAYER.maxHp) return false;
      p.hp = Math.min(PLAYER.maxHp, p.hp + cfg.amount);
      g.fx.push({ k: 'heal', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2 });
      return { hpBefore, hpAfter: p.hp };

    case 'charge':
      p.vx = p.facing * cfg.speed;
      p.chargeUntil = t + cfg.durationMs;
      p.chargeHits = new Set();
      p.chargeType = 'charge';
      g.fx.push({ k: 'charge', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, f: p.facing, team: p.team });
      return true;

    case 'slam':
      if (p.onGround) return false; // maste vara i luften
      p.vy = cfg.fallSpeed;
      p.vx *= 0.3;
      p.slamming = true;
      return true;

    default:
      return false;
  }
}
