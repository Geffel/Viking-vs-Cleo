import { ABILITY_TUNING, BATTLE_TEAMS, PLAYER } from '/shared/constants.js';

const TUNING = ABILITY_TUNING.corvin;
const RUNE = '#6ff4e8';
const BRASS = '#c99b45';
const HOSTILE = '#ff7784';
export const VIPER_FX = { green: '#70d94b', light: '#d8ff9b', dark: '#327b38' };
const VIPER_TRAIL_SEGMENTS = [
  [-70, -42, 2, VIPER_FX.dark, 0.26],
  [-48, -18, 4, VIPER_FX.green, 0.45],
  [-27, -7, 1, VIPER_FX.light, 0.8],
];
const THREADING_TRAIL_SEGMENTS = [
  [-88, -48, 3, RUNE, 0.18],
  [-65, -9, 7, RUNE, 0.55],
  [-46, -5, 2, '#eaffff', 0.95],
];

const CAST_SPRITES = {
  quickBolt: ['a1', TUNING.quickBolt.windupMs],
  threadingShot: ['a2', TUNING.threadingShot.windupMs],
  runeRecall: ['a3', TUNING.runeRecall.windupMs],
  boltstep: ['a4', TUNING.boltstep.windupMs],
  boltstepIn: ['boltstepIn', TUNING.boltstep.windupMs],
  ultimateActivate: ['a5', TUNING.constellationBreak.activationMs],
  ultimateBreak: ['ultimateBreak', TUNING.constellationBreak.warningMs],
};

export function corvinCastPose(player, sprite) {
  const cast = player.cv?.cast;
  if (!cast || player.cv.castMs <= 0) return null;
  const [slot, duration] = CAST_SPRITES[cast] ?? [];
  const set = sprite.attackSets[slot];
  if (!set?.frames.length) return null;
  const progress = Math.max(0, Math.min(1, 1 - player.cv.castMs / duration));
  const frame = Math.min(set.frames.length - 1, Math.floor(progress * set.frames.length));
  return { image: set.frames[frame], meta: set.meta, progress };
}

export function drawCorvinPose(ctx, image, x, y, w, h, sprite, chamber, progress) {
  const file = image.src.split('/').pop()?.split('?')[0];
  const runes = sprite.manifest.chambers?.[file];
  const atlas = sprite.chamberOff;
  if (progress <= 0) {
    drawChamberFrame(ctx, image, x, y, w, h, atlas, runes, chamber);
    return;
  }
  // The same foot-anchored pose breaks into three horizontal rune segments.
  const band = h / 3;
  for (let index = 0; index < 3; index++) {
    const gap = progress * (index - 1) * 7;
    const left = x + progress * (index % 2 ? -15 : 12);
    const top = y + index * band + gap;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, w, band);
    ctx.clip();
    ctx.globalAlpha *= 1 - 0.78 * progress;
    drawChamberFrame(ctx, image, left, y + gap, w, h, atlas, runes, chamber);
    ctx.restore();
  }
}

function drawChamberFrame(ctx, image, x, y, w, h, atlas, runes, chamber) {
  ctx.drawImage(image, x, y, w, h);
  if (!atlas || !runes || !chamber?.length) return;
  const sx = w / image.naturalWidth;
  const sy = h / image.naturalHeight;
  // The source art has three lit marks. Cover them, then draw five marks in
  // the same chamber so the weapon agrees with the five physical HUD slots.
  for (const [left, top, width, height, atlasX, atlasY] of runes) {
    ctx.drawImage(atlas, atlasX, atlasY, width, height, x + left * sx, y + top * sy, width * sx, height * sy);
  }
  const left = Math.min(...runes.map(rune => rune[0]));
  const right = Math.max(...runes.map(rune => rune[0] + rune[2]));
  const top = Math.min(...runes.map(rune => rune[1]));
  const bottom = Math.max(...runes.map(rune => rune[1] + rune[3]));
  const cx = x + (left + right) * sx / 2;
  for (let index = 0; index < TUNING.physicalBolts; index++) {
    const cy = y + (top + (index + 0.5) * (bottom - top) / TUNING.physicalBolts) * sy;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 1.3 * sy);
    ctx.lineTo(cx + 2.4 * sx, cy);
    ctx.lineTo(cx, cy + 1.3 * sy);
    ctx.lineTo(cx - 2.4 * sx, cy);
    ctx.closePath();
    ctx.fillStyle = chamber[index] === 'loaded' ? '#9cfff2' : '#17363b';
    ctx.fill();
  }
}

export function drawCorvinSpectralChamber(ctx, player, cx, feetY, sprite, now) {
  if (!(player.cv?.ultMs > 0)) return;
  const { chamber } = player.cv;
  const x = cx + player.f * 21;
  const y = feetY - 29;
  for (let i = TUNING.physicalBolts; i < chamber.length; i++) {
    if (chamber[i] !== 'loaded') continue;
    const phase = now / 450 + (i - TUNING.physicalBolts) * Math.PI * 2 / TUNING.constellationBreak.spectralBolts;
    ctx.save();
    ctx.translate(x + Math.cos(phase) * 21, y + Math.sin(phase) * 12);
    ctx.rotate(phase + Math.PI / 2);
    ctx.globalAlpha = 0.82;
    drawBoltBody(ctx, sprite, 16, 5, true);
    ctx.restore();
  }
}

export function drawCorvinBolts(ctx, bolts, players, localIds, { freeForAll, seats }, sprite, now) {
  if (!bolts.length) return;
  const fx = sprite?.fx;
  const playersById = new Map(players.map(player => [player.i, player]));
  const seatsById = seats?.size ? new Map([...seats.values()].map(seat => [seat.playerId, seat.seatId])) : null;
  const localPlayers = players.filter(player => localIds.has(player.i));
  const hasMultipleOwners = players.filter(player => player.tm === 'corvin').length > 1;
  // A shared canvas cannot keep one seat's tactical guide private from another.
  const privateViewer = localIds.size === 1 ? localPlayers[0] : null;
  for (const bolt of bolts) {
    const owner = playersById.get(bolt.ownerId);
    const combatOwner = playersById.get(bolt.deflectedById) ?? owner;
    const carrier = playersById.get(bolt.carrierId);
    const attached = bolt.state === 'lodged' && carrier && !carrier.d;
    const x = attached ? carrier.x + PLAYER.w / 2 : bolt.x;
    const y = attached ? carrier.y + PLAYER.h / 2 : bolt.y;
    const returning = bolt.state === 'returning';
    const hostile = !!combatOwner && localPlayers.some(viewer => combatOwner.i !== viewer.i && (freeForAll || viewer.bt !== combatOwner.bt));
    const ownsPrivateGuide = privateViewer?.i === bolt.ownerId;
    const spectral = bolt.type === 'spectral';
    const ownerX = owner ? owner.x + PLAYER.w / 2 : x;
    const ownerY = owner ? owner.y + PLAYER.h / 2 : y;
    const targetX = bolt.targetX ?? ownerX;
    const targetY = bolt.targetY ?? ownerY;
    const angle = returning ? Math.atan2(targetY - y, targetX - x) : bolt.f < 0 ? Math.PI : 0;
    const waiting = bolt.state === 'lodged';
    const viper = bolt.shot === 'quickBolt';
    const threading = bolt.shot === 'threadingShot' && (!returning || bolt.returnKind === 'deflect');

    if (bolt.warning || (ownsPrivateGuide && waiting && owner.cv?.recallReady)) {
      ctx.save();
      ctx.globalAlpha *= bolt.warning ? 0.38 + Math.sin(now / 45) * 0.13 : 0.18;
      ctx.strokeStyle = bolt.warning ? '#c1fff9' : RUNE;
      ctx.lineWidth = bolt.warning === 'constellationBreak' ? 1.8 : 1;
      if (bolt.warning) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ownerX, ownerY);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.imageSmoothingEnabled = false;
    const automatic = bolt.returnKind === 'auto';
    if (!waiting) {
      ctx.save();
      ctx.rotate(angle);
      if (threading) drawThreadingTrail(ctx);
      else drawTravelLine(ctx, returning, automatic, viper && (!returning || bolt.returnKind === 'deflect'), now, bolt.id);
      ctx.globalAlpha *= automatic ? 0.42 : hostile || ownsPrivateGuide ? 1 : 0.77;
      drawBoltBody(ctx, sprite, automatic ? 25 : threading ? 52 : 39, automatic ? 4 : threading ? 9 : 7, spectral);
      if (viper) drawViperTip(ctx, automatic ? 25 : 39, automatic ? 4 : 7);
      ctx.restore();
    } else {
      if (fx?.lodgeMark) {
        ctx.save();
        ctx.globalAlpha *= 0.3;
        ctx.drawImage(fx.lodgeMark, -10, -10, 20, 20);
        ctx.restore();
      }
      ctx.save();
      ctx.rotate(angle);
      ctx.globalAlpha *= hostile || ownsPrivateGuide ? 0.94 : 0.68;
      drawBoltBody(ctx, sprite, 28, 5, spectral);
      if (viper) drawViperTip(ctx, 28, 5);
      ctx.restore();
    }

    if (!automatic) {
      const ownerColor = BATTLE_TEAMS[combatOwner?.bt]?.color ?? RUNE;
      drawOwnerMarker(ctx, hostile, freeForAll ? RUNE : ownerColor, waiting);
    }
    if (waiting && hasMultipleOwners && owner) {
      const shortName = seatsById?.get(owner.i) ?? (owner.n || String(owner.i)).slice(0, 9);
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#14202c';
      ctx.strokeText(shortName, 0, -13);
      ctx.fillStyle = hostile ? '#ffb8bf' : '#c4fff9';
      ctx.fillText(shortName, 0, -13);
    }
    if (ownsPrivateGuide && waiting && owner.cv?.anchorSafe && owner.cv.anchorId === bolt.id) {
      ctx.save();
      ctx.rotate(now / 550);
      drawDiamond(ctx, 15, '#c6fff7');
      ctx.rotate(-now / 270);
      drawDiamond(ctx, 20, RUNE);
      ctx.restore();
    }
    if (bolt.warning) drawBoltWarning(ctx, bolt.warning, fx, now);
    ctx.restore();
  }
}

function drawThreadingTrail(ctx) {
  ctx.lineCap = 'butt';
  for (const [from, to, width, color, alpha] of THREADING_TRAIL_SEGMENTS) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(from, 0);
    ctx.lineTo(to, 0);
    ctx.stroke();
    ctx.restore();
  }
}

function drawTravelLine(ctx, returning, automatic, viper, now, id) {
  if (viper && !automatic) {
    // Short, stepped venom wisps remain readable without blur or new particles.
    ctx.lineCap = 'butt';
    for (const [from, to, width, color, alpha] of VIPER_TRAIL_SEGMENTS) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(from, 0);
      ctx.lineTo(to, 0);
      ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < 3; i++) {
      const phase = (now / 380 + id * 0.17 + i / 3) % 1;
      ctx.save();
      ctx.globalAlpha *= (1 - phase) * 0.55;
      ctx.fillStyle = i === 1 ? VIPER_FX.light : VIPER_FX.green;
      ctx.fillRect(Math.round(-18 - phase * 54), (i % 2 ? -1 : 1) * (3 + Math.round(phase * 3)), 2, 2);
      ctx.restore();
    }
    return;
  }
  ctx.lineCap = automatic ? 'round' : 'butt';
  ctx.lineWidth = automatic ? 1.5 : 3;
  ctx.strokeStyle = automatic ? '#a4f8e87a' : '#6ff4e8b3';
  ctx.beginPath();
  ctx.moveTo(returning ? -55 : -43, 0);
  ctx.lineTo(-8, 0);
  ctx.stroke();
  if (returning && !automatic) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#e2fffd';
    ctx.beginPath();
    ctx.moveTo(-44, 0);
    ctx.lineTo(1, 0);
    ctx.stroke();
  }
}

function drawViperTip(ctx, w, h) {
  ctx.fillStyle = VIPER_FX.green;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w * 0.29, -h * 0.42);
  ctx.lineTo(w * 0.24, h * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = VIPER_FX.light;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(w * 0.31, -h * 0.28);
  ctx.lineTo(w * 0.46, 0);
  ctx.stroke();
}

export function drawViperStatus(ctx, player, cx, feetY, now) {
  if (!(player.viperSlowMs > 0)) return;
  const fade = Math.min(1, player.viperSlowMs / 450);
  const alpha = ctx.globalAlpha;
  ctx.save();
  ctx.globalAlpha *= fade * (0.32 + Math.sin(now / 230 + player.i) * 0.08);
  ctx.strokeStyle = VIPER_FX.green;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.ellipse(cx, feetY + 2, PLAYER.w * 0.64, 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const phase = (now / 1450 + player.i * 0.13 + i / 3) % 1;
    ctx.globalAlpha = alpha * fade * Math.sin(phase * Math.PI) * 0.46;
    ctx.fillStyle = i === 1 ? VIPER_FX.light : VIPER_FX.green;
    const x = cx + (i % 2 ? -1 : 1) * (PLAYER.w * 0.47 + Math.sin(phase * Math.PI) * 3);
    ctx.fillRect(Math.round(x), Math.round(feetY - 5 - phase * PLAYER.h * 0.85), 2, 2);
  }
  ctx.restore();
}

function drawBoltBody(ctx, sprite, w, h, spectral) {
  const key = spectral ? 'spectralBolt' : 'bolt';
  const image = sprite?.fx?.[key];
  if (image) {
    const [left, top, width, height] = sprite.manifest.fxBounds?.[key] ?? [0, 0, image.naturalWidth, image.naturalHeight];
    const drawH = w * height / width;
    ctx.drawImage(image, left, top, width, height, -w / 2, -drawH / 2, w, drawH);
    return;
  }
  ctx.fillStyle = spectral ? RUNE : '#10202b';
  ctx.fillRect(-w / 2, -h / 4, w, h / 2);
  ctx.fillStyle = spectral ? '#d5fff9' : BRASS;
  ctx.fillRect(w / 3, -h / 3, w / 6, h / 1.5);
  ctx.fillStyle = RUNE;
  ctx.fillRect(-w / 2, -h / 2, h, h);
}

function drawOwnerMarker(ctx, hostile, color, waiting) {
  const radius = waiting ? 9 : 6;
  ctx.lineWidth = hostile ? 1.8 : 1.15;
  ctx.strokeStyle = '#10212b';
  ctx.beginPath();
  ctx.arc(0, 0, radius + 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = hostile ? HOSTILE : color;
  ctx.beginPath();
  if (hostile) {
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      ctx.moveTo(Math.cos(a - 0.2) * radius, Math.sin(a - 0.2) * radius);
      ctx.lineTo(Math.cos(a) * (radius + 4), Math.sin(a) * (radius + 4));
      ctx.lineTo(Math.cos(a + 0.2) * radius, Math.sin(a + 0.2) * radius);
    }
  } else ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
}

function drawDiamond(ctx, r, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r, 0);
  ctx.closePath();
  ctx.stroke();
}

function drawBoltWarning(ctx, warning, fx, now) {
  const breaking = warning === 'constellationBreak';
  const image = breaking ? fx?.breakWarning : fx?.recallPulse;
  const pulse = (Math.sin(now / 30) + 1) / 2;
  const size = breaking ? 47 + 6 * pulse : 19 + 10 * pulse;
  if (image) {
    ctx.globalAlpha *= 0.76 + 0.21 * pulse;
    ctx.drawImage(image, -size / 2, -size / 2, size, size);
  } else if (breaking) {
    ctx.strokeStyle = '#d7fff8';
    ctx.lineWidth = 2;
    for (const offset of [-Math.PI / 2, Math.PI / 2]) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const angle = offset + i * Math.PI * 2 / 3;
        ctx.lineTo(Math.cos(angle) * size / 2, Math.sin(angle) * size / 2);
      }
      ctx.closePath();
      ctx.stroke();
    }
  } else drawDiamond(ctx, size / 2, '#c6fff7');
}
