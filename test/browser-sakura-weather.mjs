import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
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
  server = await startTestServer({ authenticatedProfiles: ['Weather Test'] });
  browser = await launchTestBrowser({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addCookies([{
    name: 'vvc_session',
    value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]),
    url: server.origin,
  }]);
  const page = await context.newPage();
  await page.goto(server.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.vvc?.renderer);
  const result = await page.evaluate(async (capture) => {
    const { MATCH_DURATION_MS, MATCH_MODES, MATCH_PHASES, SAKURA_BRIDGE_MAP, platformSurfaceY } = await import('/shared/constants.js');
    const { makeSakuraStorms } = await import('/js/sakura-weather.js');
    const load = (src) => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
    const [clearImage, stormImage, darkStormImage] = await Promise.all([
      load('/assets/japan_sakura_background.png'), load('/assets/japan_sakura_storm.png'),
      load('/assets/japan_sakura_storm_dark.png'),
    ]);
    const terrainAssets = [...new Set(SAKURA_BRIDGE_MAP.terrain.map((piece) => piece.asset))];
    const terrainImages = await Promise.all(terrainAssets.map(load));
    const renderer = window.vvc.renderer;
    renderer.setArena('/assets/japan_sakura_background.png', 'sakura');
    renderer.setMapLayout(SAKURA_BRIDGE_MAP);
    renderer.arena = clearImage;
    renderer.stormArena = stormImage;
    renderer.darkStormArena = darkStormImage;
    terrainAssets.forEach((asset, index) => renderer.terrainImages.set(asset, terrainImages[index]));
    const match = { id: 'weather-test', roundId: 1, phase: MATCH_PHASES.playing,
      matchEndsAt: 1_700_000_000_000 + MATCH_DURATION_MS };
    const first = makeSakuraStorms('weather-test:1')[0];
    const clearRound = { ...match, id: 'clear' };
    const renderAt = (elapsed) => {
      renderer.updateSakuraWeather(match, 1_700_000_000_000 + elapsed);
      renderer.draw([], [], [], [], 16.67);
      return {
        wind: renderer.sakuraWeather.wind,
        cloud: renderer.sakuraWeather.cloud,
        rain: renderer.sakuraWeather.rain,
        frame: renderer.canvas.toDataURL('image/png').split(',')[1],
      };
    };
    const petalXsAt = (elapsed) => {
      renderer.updateSakuraWeather(match, 1_700_000_000_000 + elapsed);
      const xs = [];
      const context = {
        save() {}, restore() {}, rotate() {}, beginPath() {}, ellipse() {}, fill() {},
        translate(x) { xs.push(x); },
      };
      renderer.drawSakuraPetals(context);
      return xs;
    };
    const clear = renderAt(60_000);
    const firstPetals = petalXsAt(first.start + 800);
    const growingPetals = petalXsAt(first.start + 3000);
    const spreadPetals = petalXsAt(first.start + 7500);
    const gust = renderAt(first.start + 3000);
    const gathering = renderAt(first.start + 7000);
    const sprinkle = renderAt(first.start + 12000);
    const storm = renderAt(first.start + 20000);
    const ended = renderAt(first.start + first.hold + 20000);
    const splashPositionsValid = renderer.sakuraWeather.splashPoints.every(({ x, y }) => {
      const surfaces = SAKURA_BRIDGE_MAP.platforms
        .filter((platform) => x >= platform.x && x <= platform.x + platform.w)
        .map((platform) => platformSurfaceY(platform, x));
      return Math.abs(y - Math.min(...surfaces)) < 0.01;
    });
    renderer.sakuraWeather.rain = 1;
    renderer.sakuraWeather.elapsedMs = 0;
    const splashCanvas = document.createElement('canvas');
    splashCanvas.width = 180;
    splashCanvas.height = 180;
    const splashContext = splashCanvas.getContext('2d');
    renderer.drawSakuraCharacterSplashes(splashContext, [{ i: 0, x: 100, y: 100, d: false }]);
    const characterSplashVisible = splashContext.getImageData(0, 0, 180, 180).data.some((value, index) => index % 4 === 3 && value > 0);
    const recordedLines = [];
    const rainContext = {
      save() {}, restore() {}, beginPath() {}, moveTo() {}, stroke() {},
      lineTo(x, y) { recordedLines.push({ x, y }); },
    };
    renderer.sakuraWeather.nearDrops = [
      { x: 100, y: 810, speed: 0, size: 1 },
      { x: 100, y: 830, speed: 0, size: 1 },
    ];
    renderer.drawSakuraRain(rainContext, renderer.sakuraWeather.nearDrops, 0.55);
    const nearRainStopsAtGround = recordedLines.length === 1 && recordedLines[0].y === 820;
    renderer.effects.length = 0;
    const lightningCanvas = document.createElement('canvas');
    lightningCanvas.width = 800;
    lightningCanvas.height = 800;
    const lightningContext = lightningCanvas.getContext('2d');
    renderer.addFx({ k: 'lightning_warning', x: 400, y: 650 });
    renderer.drawEffects(lightningContext, 16.67);
    const warningVisible = lightningContext.getImageData(350, 620, 100, 50).data.some((value, index) => index % 4 === 3 && value > 0);
    renderer.effects.length = 0;
    lightningContext.clearRect(0, 0, 800, 800);
    renderer.addFx({ k: 'lightning_strike', x: 400, y: 650 });
    renderer.drawEffects(lightningContext, 16.67);
    const strikeVisible = lightningContext.getImageData(330, 0, 140, 660).data.some((value, index) => index % 4 === 3 && value > 0);
    let edges = null;
    if (capture) {
      renderer.camera.x = 800;
      const left = renderAt(first.start + 7000).frame;
      renderer.camera.x = 2400;
      const right = renderAt(first.start + 7000).frame;
      edges = { left, right };
    }
    renderer.updateSakuraWeather(clearRound, 1_700_000_000_000 + MATCH_DURATION_MS - 1000);
    const noChange = { wind: renderer.sakuraWeather.wind, cloud: renderer.sakuraWeather.cloud,
      rain: renderer.sakuraWeather.rain, storms: renderer.sakuraWeather.storms.length };
    renderer.updateSakuraWeather({ ...match, phase: MATCH_PHASES.results });
    const reset = renderer.sakuraWeather.rain;
    const trainingMatch = { ...match, id: 'training-weather', mode: MATCH_MODES.training,
      countdownEndsAt: 1_700_000_000_000, matchEndsAt: 0 };
    const trainingAt = (elapsed) => {
      renderer.updateSakuraWeather(trainingMatch, trainingMatch.countdownEndsAt + elapsed);
      const { wind, cloud, rain, windStartedAt, startedAt } = renderer.sakuraWeather;
      return { wind, cloud, rain, windStartedAt, startedAt };
    };
    const training = [0, 59_999, 60_000, 61_000, 62_000, 100_000, 119_999,
      120_000, 179_999, 180_000, 181_000].map(trainingAt);
    renderer.resetSakuraWeather();
    const trainingAfterReconnect = trainingAt(181_000);
    return {
      clear, gust, gathering, sprinkle, storm, ended, edges, firstStart: first.start, noChange,
      reset,
      imageSizes: [clearImage.width, clearImage.height, stormImage.width, stormImage.height,
        darkStormImage.width, darkStormImage.height],
      splashCount: renderer.sakuraWeather.splashPoints.length,
      splashPositionsValid, characterSplashVisible, nearRainStopsAtGround, warningVisible, strikeVisible,
      firstPetals, growingPetals, spreadPetals, worldWidth: renderer.world.w,
      training, trainingAfterReconnect,
    };
  }, Boolean(process.env.VVC_WEATHER_CAPTURE));

  assert.equal(result.clear.rain, 0);
  assert.ok(result.firstStart >= 60_000 && result.firstStart < 300_000);
  assert.deepEqual(result.noChange, { wind: 0, cloud: 0, rain: 0, storms: 0 });
  assert.ok(result.warningVisible, 'markvarningen ska ritas');
  assert.ok(result.strikeVisible, 'blixten ska synas hela vagen ned till marken');
  assert.ok(result.firstPetals.length > 0, 'de första löven ska synas vid högra kanten');
  assert.ok(result.firstPetals.every((x) => x > result.worldWidth * 0.7),
    'löven ska börja vid högerkanten, inte över hela kartan');
  assert.ok(result.firstPetals.length < result.growingPetals.length
    && result.growingPetals.length < result.spreadPetals.length,
  'mängden löv ska öka gradvis när stormen börjar');
  assert.ok(result.spreadPetals.some((x) => x < result.worldWidth * 0.25),
    'vindbyarna ska kunna föra löven till vänstra sidan');
  assert.ok(result.gust.wind > 0.99 && result.gust.cloud === 0 && result.gust.rain === 0);
  assert.ok(result.gathering.cloud > 0 && result.gathering.rain === 0);
  assert.ok(result.sprinkle.rain > 0 && result.sprinkle.rain < result.storm.rain);
  assert.ok(result.storm.cloud > 0.99 && result.storm.rain > 0.99);
  assert.equal(result.ended.rain, 0);
  assert.equal(result.ended.cloud, 0);
  assert.equal(result.reset, 0);
  assert.deepEqual(result.imageSizes.slice(0, 2), result.imageSizes.slice(2, 4));
  assert.deepEqual(result.imageSizes.slice(0, 2), result.imageSizes.slice(4));
  assert.ok(result.splashCount > 60, 'regnstank ska placeras pa kartans ytor');
  assert.ok(result.splashPositionsValid, 'stank ska ligga pa hogsta plattform eller mark');
  assert.ok(result.characterSplashVisible, 'regn ska kunna ge smastank pa karaktarer');
  assert.ok(result.nearRainStopsAtGround, 'regn ska stanna vid markytan');
  assert.notEqual(result.clear.frame, result.storm.frame, 'stormen ska synas pa canvas');
  const [trainingClear, trainingClearEnd, trainingRainStart, trainingRamp, trainingRain,
    trainingHeavy, trainingRainEnd, trainingClearAgain, trainingClearAgainEnd,
    trainingSecondRainStart, trainingSecondRamp] = result.training;
  for (const state of [trainingClear, trainingClearEnd, trainingRainStart,
    trainingClearAgain, trainingClearAgainEnd, trainingSecondRainStart]) {
    assert.deepEqual([state.wind, state.cloud, state.rain], [0, 0, 0]);
  }
  assert.ok(trainingRamp.rain > 0 && trainingRamp.rain < trainingRain.rain);
  assert.ok(trainingRain.rain > 0.99 && trainingHeavy.rain > 0.99);
  assert.ok(trainingRainEnd.rain > 0 && trainingRainEnd.rain < trainingHeavy.rain);
  assert.equal(trainingRain.windStartedAt, 60_000);
  assert.equal(trainingSecondRamp.windStartedAt, 180_000);
  assert.deepEqual(result.trainingAfterReconnect, trainingSecondRamp,
    'traningsvadret ska behalla samma cykel efter ateranslutning');
  const weatherAudio = await page.evaluate(async () => {
    const { AudioManager } = await import('/js/audio.js');
    const context = new AudioContext();
    const buffers = await Promise.all(['wind', 'rain'].map(async (type) => {
      const response = await fetch(`/assets/audio/weather/sakura_${type}.wav`);
      return context.decodeAudioData(await response.arrayBuffer());
    }));
    await context.close();
    const events = [];
    const manager = Object.create(AudioManager.prototype);
    manager.unlocked = true;
    manager.startLoop = (name, fx) => events.push({ action: 'start', name, level: fx.level });
    manager.stopLoop = (name) => events.push({ action: 'stop', name });
    manager.syncSakuraWeather();
    manager.syncSakuraWeather({ wind: 0.25, rain: 0 });
    manager.syncSakuraWeather({ wind: 1, rain: 0.4 });
    manager.syncSakuraWeather({ wind: 0.5, rain: 1 });
    manager.syncSakuraWeather();
    const sound = { volume: 0.62 };
    const spatial = { distanceGain: 1 };
    return {
      durations: buffers.map((buffer) => buffer.duration),
      channels: buffers.map((buffer) => buffer.numberOfChannels),
      events,
      quarter: manager.effectiveVolume(sound, { level: 0.25 }, spatial),
      full: manager.effectiveVolume(sound, { level: 1 }, spatial),
    };
  });
  assert.ok(weatherAudio.durations.every((duration) => duration >= 7.9 && duration <= 8.1));
  assert.deepEqual(weatherAudio.channels, [1, 1]);
  assert.deepEqual(weatherAudio.events, [
    { action: 'stop', name: 'sakuraWind' },
    { action: 'stop', name: 'sakuraRain' },
    { action: 'start', name: 'sakuraWind', level: 0.25 },
    { action: 'stop', name: 'sakuraRain' },
    { action: 'start', name: 'sakuraWind', level: 1 },
    { action: 'start', name: 'sakuraRain', level: 0.4 },
    { action: 'start', name: 'sakuraWind', level: 0.5 },
    { action: 'start', name: 'sakuraRain', level: 1 },
    { action: 'stop', name: 'sakuraWind' },
    { action: 'stop', name: 'sakuraRain' },
  ]);
  assert.ok(Math.abs(weatherAudio.quarter * 4 - weatherAudio.full) < 0.0001,
    'vaderljudets volym ska folja vaderintensiteten');
  if (process.env.VVC_WEATHER_CAPTURE) {
    writeFileSync(`${process.env.VVC_WEATHER_CAPTURE}-clear.png`, Buffer.from(result.clear.frame, 'base64'));
    writeFileSync(`${process.env.VVC_WEATHER_CAPTURE}-gust.png`, Buffer.from(result.gust.frame, 'base64'));
    writeFileSync(`${process.env.VVC_WEATHER_CAPTURE}-gathering.png`, Buffer.from(result.gathering.frame, 'base64'));
    writeFileSync(`${process.env.VVC_WEATHER_CAPTURE}-sprinkle.png`, Buffer.from(result.sprinkle.frame, 'base64'));
    writeFileSync(`${process.env.VVC_WEATHER_CAPTURE}-storm.png`, Buffer.from(result.storm.frame, 'base64'));
    if (result.edges) {
      writeFileSync(`${process.env.VVC_WEATHER_CAPTURE}-left.png`, Buffer.from(result.edges.left, 'base64'));
      writeFileSync(`${process.env.VVC_WEATHER_CAPTURE}-right.png`, Buffer.from(result.edges.right, 'base64'));
    }
  }
  console.log('BROWSER SAKURA WEATHER OK: vind, mörka moln, regn, stänk och återgång');
} finally {
  await browser?.close();
  await server?.stop();
}
