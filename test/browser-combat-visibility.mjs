import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);
assert(executablePath, 'Ingen Chromium-baserad browser hittades.');

let server;
let browser;
try {
  server = await startTestServer();
  browser = await launchTestBrowser({ executablePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(server.origin, { waitUntil: 'domcontentloaded' });
  const result = await page.evaluate(async () => {
    const { Renderer } = await import('/js/render.js');
    const { FIGHTER_IDS, PLAYER, ABILITY_TUNING, MAP } = await import('/shared/constants.js');
    const canvas = document.createElement('canvas');
    canvas.id = 'visibility-test';
    canvas.style.cssText = 'position:fixed;inset:0;width:1600px;height:900px;z-index:9999';
    document.body.append(canvas);
    const renderer = new Renderer(canvas);
    renderer.setMapLayout(MAP);
    await renderer.ready;
    await renderer.animationsReady;
    const ctx = canvas.getContext('2d');
    const player = (i, tm, bt, x = 500) => ({
      i, tm, bt, x, y: 450, f: 1, hp: PLAYER.maxHp, n: `Fighter ${i}`,
      g: true, vx: 0, vy: 0, d: false,
    });
    const me = player(1, 'viking', 'viking');
    const ally = player(2, 'cleo', 'viking', 900);
    const enemy = player(3, 'viking', 'cleo', 1050);
    const setup = (players = [me, ally, enemy], locals = [1], ffa = false) => {
      renderer.playersById = new Map(players.map(p => [p.i, p]));
      renderer.localPlayerIds = new Set(locals);
      renderer.matchFreeForAll = ffa;
      renderer.effects = [];
      renderer.behindEffects = [];
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    const alphaAt = (x, y) => ctx.getImageData(x, y, 1, 1).data[3];
    const flash = (x, y, ownerId) => ({
      kind: 'flash', x, y, ownerId, r: 220, color: '#ffffff',
      born: performance.now() - 100, life: 1000,
    });
    const flashAlpha = (ownerId, x = 900, y = 410, locals = [1], ffa = false) => {
      setup(undefined, locals, ffa);
      renderer.effects = [flash(x, y, ownerId)];
      renderer.drawEffects(ctx, 0);
      return alphaAt(x, y);
    };
    const distant = flashAlpha(3);
    const near = flashAlpha(3, 515, 466);
    const allied = flashAlpha(2);
    const own = flashAlpha(1);
    const unknown = flashAlpha(999);
    const ffa = flashAlpha(2, 900, 410, [1], true);
    const sharedOpponents = flashAlpha(2, 900, 410, [1, 3]);

    setup();
    ctx.setTransform(0.75, 0, 0, 0.75, -120, -50);
    renderer.effects = [flash(515, 466, 3)];
    renderer.drawEffects(ctx, 0);
    const cameraNear = alphaAt(Math.round(515 * 0.75 - 120), Math.round(466 * 0.75 - 50));

    const particleCount = (ownerId) => {
      setup();
      const particles = Array.from({ length: 8 }, (_, i) => ({
        x: 800 + i * 10, y: 410, vx: 1, vy: 1, size: 4, color: '#ffffff',
        born: performance.now() - 100, life: 1000,
      }));
      renderer.effects = [{ kind: 'viking_sparks', ownerId, particles, born: performance.now() - 100, life: 1000 }];
      renderer.drawEffects(ctx, 16.67);
      return {
        visible: particles.filter(p => alphaAt(Math.round(p.x + 1), Math.round(p.y + 1)) > 0).length,
        allMoved: particles.every((p, i) => p.x > 800 + i * 10),
      };
    };
    const allyParticles = particleCount(2);
    const enemyParticles = particleCount(3);

    setup();
    renderer.addFx({ k: 'hit', id: 1, by: 2, x: 700, y: 400, dmg: 10, team: 'cleo' });
    const sourceIds = [...new Set(renderer.effects.map(e => e.ownerId))];

    // An opaque travelling ampoule must remain visible over an overlapping
    // decorative flash, even when its caster is an ally and it crosses us.
    const opaque = document.createElement('canvas');
    opaque.width = opaque.height = 8;
    const opaqueCtx = opaque.getContext('2d');
    opaqueCtx.fillStyle = '#ff0000';
    opaqueCtx.fillRect(0, 0, 8, 8);
    renderer.sprites.diora.fx.visibility_probe = opaque;
    setup();
    const tactical = {
      kind: 'diora_projectile', prefix: 'visibility_probe', count: 1,
      x: 515, y: 466, tx: 515, ty: 466, w: 20, h: 20,
      born: performance.now() - 100, life: 1000, ownerId: 2,
    };
    renderer.effects = [tactical, flash(515, 466, 2)];
    renderer.drawEffects(ctx, 0);
    const projectilePixel = [...ctx.getImageData(515, 466, 1, 1).data];
    const protectedKinds = [
      { kind: 'lightning_warning' }, { kind: 'lightning_strike' },
      { kind: 'ice_spikes' }, { kind: 'sand_blast' },
      { kind: 'kaida_sheet', prefix: 'horizon_slash' },
      { kind: 'diora_orb' }, { kind: 'ring', essential: true },
    ].every(e => !renderer.isDecorativeEffect(e));
    setup();
    renderer.addFx({ k: 'diora_ampoule', id: 3, by: 2, x: 515, y: 466, r: 105, team: 'diora' });
    const radiusProtected = renderer.effects.some(e => e.kind === 'ring' && !renderer.isDecorativeEffect(e));

    // Compare the warning's pixels with and without a nearby bright effect.
    const warning = { kind: 'lightning_warning', x: 515, y: 466, born: performance.now() - 250, life: 1000 };
    const drawWarning = (withFlash) => {
      setup();
      renderer.effects = withFlash ? [warning, flash(515, 466, 2)] : [warning];
      renderer.drawEffects(ctx, 0);
      const pixels = ctx.getImageData(470, 450, 90, 32).data;
      return [...pixels].filter((_, i) => i % 4 === 3).reduce((max, a) => Math.max(max, a), 0);
    };
    const warningAlone = drawWarning(false);
    const warningWithFlash = drawWarning(true);

    const cluster = distance => [me, { ...ally, x: me.x + 20 }, { ...enemy, x: me.x + distance }];
    const settledOpacity = (players, locals = [1], ffa = false) => {
      setup(players, locals, ffa);
      renderer.outlineOpacity.clear();
      renderer.updateOutlineVisibility(3000);
      return renderer.outlineOpacity.get(1) ?? 0;
    };
    const proximity = {
      alone: settledOpacity([me]),
      duel: settledOpacity([me, { ...enemy, x: me.x + 10 }]),
      outside: settledOpacity(cluster(250)),
      starting: settledOpacity(cluster(200)),
      middle: settledOpacity(cluster(145)),
      packed: settledOpacity(cluster(50)),
      dead: settledOpacity([me, { ...ally, x: 520 }, { ...enemy, x: 530, d: true }]),
      otherFloor: settledOpacity([me, { ...ally, x: 520 }, { ...enemy, x: 530, y: me.y - 300 }]),
      ffa: settledOpacity(cluster(50), [1], true),
    };
    setup(cluster(50));
    renderer.outlineOpacity.clear();
    renderer.updateOutlineVisibility(16.67);
    const firstFade = renderer.outlineOpacity.get(1);
    renderer.updateOutlineVisibility(16.67);
    const secondFade = renderer.outlineOpacity.get(1);
    for (let frame = 0; frame < 120; frame++) renderer.updateOutlineVisibility(16.67);
    const fullyVisible = renderer.outlineOpacity.get(1);
    setup();
    renderer.updateOutlineVisibility(16.67);
    const fadingAway = renderer.outlineOpacity.get(1);
    for (let frame = 0; frame < 180; frame++) renderer.updateOutlineVisibility(16.67);
    const fadedOut = renderer.outlineOpacity.get(1);
    const strengthAfter = (frames, dt) => {
      setup(cluster(50));
      renderer.outlineOpacity.clear();
      for (let frame = 0; frame < frames; frame++) renderer.updateOutlineVisibility(dt);
      return renderer.outlineOpacity.get(1);
    };
    const frameRateDifference = Math.abs(strengthAfter(10, 16.67) - strengthAfter(5, 33.34));
    settledOpacity([...cluster(50), player(4, 'cleo', 'cleo', 1100)], [1, 4]);
    const independentLocals = [renderer.outlineOpacity.get(1), renderer.outlineOpacity.get(4)];

    const colorCount = (p) => {
      const frame = renderer.localFrames.get(p.i);
      const points = [
        [frame.x, frame.y], [frame.x + frame.width, frame.y],
        [frame.x, frame.y + frame.height], [frame.x + frame.width, frame.y + frame.height],
      ].map(([x, y]) => frame.transform.transformPoint({ x, y }));
      const left = Math.max(0, Math.floor(Math.min(...points.map(p => p.x))) - 5);
      const top = Math.max(0, Math.floor(Math.min(...points.map(p => p.y))) - 5);
      const width = Math.ceil(Math.max(...points.map(p => p.x))) - left + 6;
      const height = Math.ceil(Math.max(...points.map(p => p.y))) - top + 6;
      const rgb = renderer.localStyle(p.i).color.match(/[0-9a-f]{2}/gi).map(v => parseInt(v, 16));
      const pixels = ctx.getImageData(left, top, width, height).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (rgb.every((v, j) => Math.abs(v - pixels[i + j]) < 3) && pixels[i + 3] > 240) count++;
      }
      return count;
    };
    // Every fighter, both facings, and transformed/stunned/attack poses. The
    // overlay must follow the actual selected frame, including berserk scale.
    const outlines = [];
    for (const tm of FIGHTER_IDS) {
      for (const f of [-1, 1]) {
        for (const pose of ['idle', 'attack', 'stun', 'berserk']) {
          settledOpacity(cluster(50));
          renderer.attackAnims.clear();
          renderer.hurtAnims.clear();
          const p = { ...me, tm, f, st: pose === 'stun', bz: pose === 'berserk' ? 10000 : 0 };
          if (pose === 'attack') renderer.addFx({ k: 'swing', id: 1, x: 515, y: 466, f, team: tm, slot: 'm1' });
          renderer.effects.push(flash(515, 466, 3));
          renderer.draw([p, ...cluster(50).slice(1)], [], [], [1], 0);
          outlines.push({ tm, f, pose, pixels: colorCount(p),
            flipped: renderer.localFrames.get(1).transform.a < 0,
            scale: Math.abs(renderer.localFrames.get(1).transform.a) });
        }
      }
    }

    // Sample the contour itself on a transparent canvas, without nameplates,
    // to prove that distance-driven opacity reaches the final rendered pixels.
    const contourPixels = (distance) => {
      const opacity = settledOpacity(cluster(distance));
      renderer.playerPlates.clear();
      renderer.drawLocalReadability(ctx);
      const pixels = ctx.getImageData(300, 300, 400, 300).data;
      let maxAlpha = 0;
      for (let i = 3; i < pixels.length; i += 4) maxAlpha = Math.max(maxAlpha, pixels[i]);
      return { opacity, maxAlpha };
    };
    const contourFade = [contourPixels(250), contourPixels(145), contourPixels(50)];

    // A solid test silhouette checks that the overlay is a hollow contour,
    // leaving the body's interior (and incoming attacks) untouched.
    const ring = renderer.fighterOutline(opaque, '#fff06a', 30, 40, 1.5);
    const ringCtx = ring.image.getContext('2d');
    const hollowCenter = ringCtx.getImageData(ring.image.width / 2, ring.image.height / 2, 1, 1).data[3];
    const ringCached = ring === renderer.fighterOutline(opaque, '#fff06a', 30, 40, 1.5);

    const seats = new Map([
      ['P1', { seatId: 'P1', playerId: 1 }], ['P3', { seatId: 'P3', playerId: 2 }],
    ]);
    const order = [];
    const drawNameplate = renderer.drawNameplate.bind(renderer);
    const drawEffects = renderer.drawEffects.bind(renderer);
    const drawForeground = renderer.drawSnowLayer.bind(renderer);
    renderer.drawNameplate = (...args) => { if (args[5]) order.push('local-plate'); return drawNameplate(...args); };
    renderer.drawEffects = (...args) => { order.push('effects'); return drawEffects(...args); };
    renderer.drawSnowLayer = (...args) => { order.push('weather'); return drawForeground(...args); };
    const sharedEnemy = { ...enemy, x: 535 };
    const sharedAlly = { ...ally, x: 570 };
    settledOpacity([me, sharedAlly, sharedEnemy], [1, 2]);
    renderer.attackAnims.clear();
    renderer.addFx({ k: 'combo', id: 3, by: 1, name: 'Shield Breaker', x: 1065, y: 472, team: 'viking' });
    const banner = renderer.effects.find(e => e.kind === 'banner');
    banner.born -= 300;
    renderer.draw([me, sharedAlly, sharedEnemy], [], [], [1, 2], 0, { seats });
    const comboPosition = renderer.comboBannerPosition(banner, ctx);
    const plate = renderer.playerPlates.get(1);
    const styles = [renderer.localStyle(1), renderer.localStyle(2)];
    const sharedOutlines = [colorCount(me), colorCount(sharedAlly)];
    const lastEffects = order.lastIndexOf('effects');
    const plateIndices = order.map((v, i) => v === 'local-plate' ? i : -1).filter(i => i >= 0);
    const overlayLast = plateIndices.length === 2 && lastEffects >= 0 && order.includes('weather')
      && plateIndices.every(i => i > lastEffects && i > order.lastIndexOf('weather'));
    const scaleBerserk = ABILITY_TUNING.mushrooms.scale;

    // Removing a local seat must immediately remove its outline and plate.
    renderer.effects = [];
    renderer.draw([me], [], [], [1], 0);
    const seatRemoved = !renderer.localFrames.has(2) && !renderer.playerPlates.has(2) && !renderer.outlineOpacity.has(2);
    renderer.draw([{ ...me, d: true }], [], [], [1], 0);
    const deadCleared = renderer.localFrames.size === 0 && renderer.playerPlates.size === 0 && renderer.outlineOpacity.size === 0;

    // Leave a crowded frame available for optional visual inspection.
    setup();
    renderer.hurtAnims.clear();
    const crowd = FIGHTER_IDS.flatMap((tm, n) => [
      player(n * 2 + 1, tm, n % 2 ? 'viking' : 'cleo', 640 + n * 38),
      player(n * 2 + 2, tm, n % 2 ? 'cleo' : 'viking', 775 + n * 34),
    ]);
    crowd[0].bt = 'viking';
    crowd[0].n = 'P1 - Viking';
    for (const p of crowd) {
      renderer.addFx({ k: 'swing', id: p.i, x: p.x + 15, y: p.y + 22, f: 1, team: p.tm, slot: 'm1' });
      renderer.addFx({ k: 'hit', id: 1, by: p.i, x: p.x + 25, y: p.y + 22, dmg: 12, team: p.tm });
    }
    renderer.addFx({ k: 'combo', id: 3, by: 1, name: 'Shield Breaker', x: 800, y: 472, team: 'viking' });
    renderer.effects.forEach(e => { e.born -= 180; });
    renderer.shake.amp = 0;
    renderer.draw(crowd, [], [], [1], 3000);

    return { distant, near, allied, own, unknown, ffa, sharedOpponents, sourceIds,
      cameraNear, allyParticles, enemyParticles,
      proximity, firstFade, secondFade, fullyVisible, fadingAway, fadedOut,
      frameRateDifference, independentLocals, contourFade,
      projectilePixel, protectedKinds, radiusProtected, warningAlone, warningWithFlash,
      outlines, hollowCenter, ringCached, styles, sharedOutlines, overlayLast,
      comboPosition: { x: comboPosition.x, y: comboPosition.y }, plate, scaleBerserk,
      seatRemoved, deadCleared, spriteErrors: renderer.spriteErrors };
  });

  assert(result.near < result.distant * 0.4, 'decoration must fade where it covers the local fighter');
  assert(Math.abs(result.cameraNear - result.near) < 6, 'overlap masking must follow the world camera transform');
  assert(result.allied < result.distant * 0.6, 'different-fighter ally decoration must be quieter');
  for (const kind of ['own', 'unknown', 'ffa', 'sharedOpponents']) {
    assert(Math.abs(result[kind] - result.distant) < 6, `${kind}: do not misclassify hostile/own/unknown effects`);
  }
  assert.deepEqual(result.sourceIds, [2], 'hit decoration belongs to the source, not the victim');
  assert.equal(result.allyParticles.visible, 4, 'allies should display half as many decorative particles');
  assert.equal(result.enemyParticles.visible, 8, 'enemy particles should retain their normal density');
  assert(result.allyParticles.allMoved && result.enemyParticles.allMoved, 'omitted particles must still move');
  assert.deepEqual(result.projectilePixel, [255, 0, 0, 255], 'travelling projectiles must stay opaque over decoration');
  assert(result.protectedKinds && result.radiusProtected, 'telegraphs, attack shapes and radius indicators must be protected');
  assert(result.warningAlone > 40 && result.warningWithFlash >= result.warningAlone - 5, 'overlapping decoration must not weaken warnings');
  for (const situation of ['alone', 'duel', 'outside', 'dead', 'otherFloor']) {
    assert.equal(result.proximity[situation], 0, `${situation}: no crowd contour should appear`);
  }
  assert(result.proximity.starting > 0 && result.proximity.starting < result.proximity.middle
    && result.proximity.middle < result.proximity.packed, 'contour should strengthen as the second nearby player approaches');
  assert.equal(result.proximity.packed, 1);
  assert.equal(result.proximity.ffa, 1, 'nearby bodies should count regardless of battle side or FFA');
  assert(result.firstFade > 0 && result.firstFade < result.secondFade && result.secondFade < 1, 'fade-in must span several frames');
  assert.equal(result.fullyVisible, 1);
  assert(result.fadingAway > 0 && result.fadingAway < 1, 'leaving the crowd must fade out smoothly');
  assert.equal(result.fadedOut, 0);
  assert(result.frameRateDifference < 0.00001, 'fade timing must be independent of frame rate');
  assert.deepEqual(result.independentLocals, [1, 0], 'each local player needs its own crowd strength');
  assert.equal(result.contourFade[0].maxAlpha, 0, 'distant crowds must not leave a rendered contour');
  assert(result.contourFade[1].maxAlpha > 0 && result.contourFade[1].maxAlpha < result.contourFade[2].maxAlpha,
    'proximity must control actual contour transparency');
  assert.equal(result.contourFade[2].maxAlpha, 255);
  for (const pose of result.outlines) {
    assert(pose.pixels > 10, `missing visible contour: ${JSON.stringify(pose)}`);
    if (pose.pose === 'berserk') assert(Math.abs(pose.scale - result.scaleBerserk) < 0.01, 'contour must match the enlarged body');
  }
  for (const tm of new Set(result.outlines.map(pose => pose.tm))) {
    const facings = result.outlines.filter(pose => pose.tm === tm && pose.pose === 'idle');
    assert.notEqual(facings[0].flipped, facings[1].flipped, `${tm}: contour must mirror with the fighter`);
  }
  assert.equal(result.hollowCenter, 0, 'contour must not repaint the body interior');
  assert(result.ringCached, 'contours must reuse raster masks');
  assert.notEqual(result.styles[0].color, result.styles[1].color);
  assert.deepEqual(result.styles.map(s => s.label), ['P1', 'P3'], 'shared-screen colors and labels must follow actual seat IDs');
  assert(result.sharedOutlines.every(n => n > 10), 'both local players need visible contours');
  assert(result.overlayLast, 'local plates and arrows must render above effects and foreground weather');
  assert(Math.abs(result.comboPosition.x - result.plate.cx) < 1, 'combo text must follow the attacker');
  assert(result.comboPosition.y <= result.plate.top - 70, 'combo text needs space above the character and nameplate');
  assert(result.seatRemoved && result.deadCleared, 'departed or defeated fighters must not leave overlays');
  assert.deepEqual(result.spriteErrors, []);
  assert.deepEqual(errors, []);
  if (process.env.VVC_VISIBILITY_SCREENSHOT) {
    await page.locator('#visibility-test').screenshot({ path: process.env.VVC_VISIBILITY_SCREENSHOT });
  }
  console.log(`BROWSER COMBAT VISIBILITY OK: crowd proximity and smooth fading, ${result.outlines.length} fighter poses, overlap masking, battle sides/FFA/shared screen, protected projectiles and raised combo text`);
} finally {
  await browser?.close();
  await server?.stop();
}
