import { spawn } from 'node:child_process';
import { startTestServer } from './test-server.mjs';

const node = process.execPath;
const logicTests = [
  ['fighter-behavior', 'test/fighter-behavior.mjs'],
  ['fighter-modules', 'test/fighter-modules.mjs'],
  ['kaida', 'test/kaida.mjs'],
  ['diora', 'test/diora.mjs'],
  ['diora-assets', 'test/diora-assets.mjs'],
  ['corvin', 'test/corvin.mjs'],
  ['corvin-assets', 'test/corvin-assets.mjs'],
  ['corvin-integration', 'test/corvin-integration.mjs'],
  ['training-cooldowns', 'test/training-cooldowns.mjs'],
  ['training-bots', 'test/training-bots.mjs'],
  ['documentation-links', 'test/documentation-links.mjs'],
  ['achievements', 'test/achievements.mjs'],
  ['hitreg', 'test/hitreg.mjs'],
  ['combat', 'test/combat.mjs'],
  ['bot-ai', 'test/bot-ai.mjs'],
  ['abilities', 'test/abilities.mjs'],
  ['harpoon-bridge', 'test/harpoon-bridge.mjs'],
  ['powerup', 'test/powerup.mjs'],
  ['platforms', 'test/platforms.mjs'],
  ['movement', 'test/movement.mjs'],
  ['maps', 'test/maps.mjs'],
  ['frozen-fjord', 'test/frozen-fjord.mjs'],
  ['ivory-city', 'test/ivory-city.mjs'],
  ['wide-arenas', 'test/wide-arenas.mjs'],
  ['sakura-lightning', 'test/sakura-lightning.mjs'],
  ['matches', 'test/matches.mjs'],
  ['round-results', 'test/round-results.mjs'],
  ['contribution-points', 'test/contribution-points.mjs'],
  ['ability-layout', 'test/ability-layout.mjs'],
  ['keybinds', 'test/keybinds.mjs'],
  ['auth-ui', 'test/auth-ui.mjs'],
  ['sprite-assets', 'test/sprite-assets.mjs'],
  ['netcode', 'test/netcode.mjs'],
  ['server-protocol', 'test/server-protocol.mjs'],
  ['public-leaderboard', 'test/public-leaderboard.mjs'],
  ['round-stats', 'test/round-stats.mjs'],
  ['profile-kills', 'test/profile-kills.mjs'],
  ['profile-attribution', 'test/profile-attribution.mjs'],
  ['profile-boundaries', 'test/profile-boundaries.mjs'],
  ['fighter-profiles', 'test/fighter-profiles.mjs'],
  ['sqlite-profile-store', 'test/sqlite-profile-store.mjs'],
  ['account-service', 'test/account-service.mjs'],
  ['profile-migration', 'test/profile-migration.mjs'],
  ['migration-http', 'test/migration-http.mjs'],
  ['auth-lifecycle-http', 'test/auth-lifecycle-http.mjs'],
  ['admin-http', 'test/admin-http.mjs'],
];

// Concurrent Chromium renderers can stall a test's rendered view past the
// server's legitimate melee rewind limit. Keep real-time browser checks
// isolated; pure logic and database tests still run in parallel.
const browserTests = [
  ['browser-camera', 'test/browser-camera.mjs'],
  ['browser-frozen-fjord', 'test/browser-frozen-fjord.mjs'],
  ['browser-ivory-city', 'test/browser-ivory-city.mjs'],
  ['browser-wide-arenas', 'test/browser-wide-arenas.mjs'],
  ['browser-sakura-weather', 'test/browser-sakura-weather.mjs'],
  ['browser-powerup-render', 'test/browser-powerup-render.mjs'],
  ['browser-combat-visibility', 'test/browser-combat-visibility.mjs'],
  ['browser-cleo-render', 'test/browser-cleo-render.mjs'],
  ['browser-diora-assets', 'test/browser-diora-assets.mjs'],
  ['browser-corvin-assets', 'test/browser-corvin-assets.mjs'],
  ['browser-corvin', 'test/browser-corvin.mjs'],
  ['ko-assets', 'test/ko-assets.mjs'],
  ['browser-kaida', 'test/browser-kaida.mjs'],
  ['browser-migration-account', 'test/browser-migration-account.mjs'],
  ['browser-settings', 'test/browser-settings.mjs'],
  ['browser-match-flow', 'test/browser-match-flow.mjs'],
  ['browser-shared-screen-input', 'test/browser-shared-screen-input.mjs'],
  ['browser-performance-log', 'test/browser-performance-log.mjs'],
  ['browser-training-bots', 'test/browser-training-bots.mjs'],
  ['browser-gameplay-input', 'test/browser-gameplay-input.mjs'],
];

const smokeScale = Number(process.env.SMOKE_TIME_SCALE || 10);

function runNode(name, script, env = {}) {
  const started = performance.now();
  return new Promise((resolve) => {
    const child = spawn(node, [script], {
      cwd: process.cwd(),
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('close', (code) => {
      resolve({ name, code, stdout, stderr, ms: performance.now() - started });
    });
  });
}

function printResult(result) {
  console.log(`\n--- ${result.name} (${Math.round(result.ms)} ms) ---`);
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
}

async function runSmoke() {
  let server;
  try {
    server = await startTestServer({ timeScale: smokeScale, authenticatedProfiles: ['Katten', 'Bjorn'] });
    return await runNode('smoke', 'test/smoke.mjs', {
      URL: server.url,
      AUTH_COOKIES: JSON.stringify(server.authCookies),
      SMOKE_TIME_SCALE: String(smokeScale),
    });
  } catch (error) {
    return {
      name: 'smoke',
      code: 1,
      stdout: server?.output() ?? '',
      stderr: `${error.stack || error.message}\n`,
      ms: 0,
    };
  } finally {
    await server?.stop();
  }
}

const started = performance.now();
console.log('Kor direkttester parallellt...');
const logicResults = await Promise.all(logicTests.map(([name, script]) => runNode(name, script)));
for (const result of logicResults) printResult(result);

console.log('\nKor webblasartester i foljd...');
const browserResults = [];
for (const [name, script] of browserTests) {
  const result = await runNode(name, script);
  browserResults.push(result);
  printResult(result);
}
const checkedResults = [...logicResults, ...browserResults];
const failedLogic = checkedResults.filter((result) => result.code !== 0);
let smokeResult = null;
if (!failedLogic.length) {
  console.log('\nKor smoke-test med tillfallig testserver...');
  smokeResult = await runSmoke();
  printResult(smokeResult);
}

const results = smokeResult ? [...checkedResults, smokeResult] : checkedResults;
const failed = results.filter((result) => result.code !== 0);
console.log(`\nKlart pa ${(performance.now() - started).toFixed(0)} ms.`);

if (failed.length) {
  console.error(`TEST MISSLYCKADES: ${failed.map((result) => result.name).join(', ')}`);
  process.exit(1);
}

console.log('ALLA TESTER OK');
