import { spawn } from 'node:child_process';
import { startTestServer } from './test-server.mjs';
import { startSharedTestBrowser } from './test-browser.mjs';

const node = process.execPath;
const logicTests = [
  ['server-manager', 'test/server-manager.mjs'],
  ['resource-monitor', 'test/resource-monitor.mjs'],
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
  ['death-recap', 'test/death-recap.mjs'],
  ['bot-ai', 'test/bot-ai.mjs'],
  ['abilities', 'test/abilities.mjs'],
  ['harpoon-bridge', 'test/harpoon-bridge.mjs'],
  ['sakura-bridge', 'test/sakura-bridge.mjs'],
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
  ['season-standings', 'test/season-standings.mjs'],
  ['season-achievements', 'test/season-achievements.mjs'],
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

// These suites inspect rendering with explicit fixtures, without driving a
// real-time match. Only these may overlap with other browser suites.
const renderTests = [
  ['browser-diora-cloud', 'test/browser-diora-cloud.mjs'],
  ['browser-fonts', 'test/browser-fonts.mjs'],
  ['browser-leaderboard-team-icons', 'test/browser-leaderboard-team-icons.mjs'],
  ['browser-camera', 'test/browser-camera.mjs'],
  ['browser-sakura-weather', 'test/browser-sakura-weather.mjs'],
  ['browser-powerup-render', 'test/browser-powerup-render.mjs'],
  ['browser-combat-visibility', 'test/browser-combat-visibility.mjs'],
  ['browser-cleo-render', 'test/browser-cleo-render.mjs'],
  ['browser-corvin-assets', 'test/browser-corvin-assets.mjs'],
  ['ko-assets', 'test/ko-assets.mjs'],
];

// Concurrent renderers can stall a match's rendered view past the legitimate
// melee rewind limit. Run all real-time browser checks alone, even when the
// rendering pool above has spare capacity.
const browserTests = [
  ['browser-death-recap', 'test/browser-death-recap.mjs'],
  ['browser-platform-ceiling', 'test/browser-platform-ceiling.mjs'],
  ['browser-sakura-bridge', 'test/browser-sakura-bridge.mjs'],
  ['browser-frozen-fjord', 'test/browser-frozen-fjord.mjs'],
  ['browser-ivory-city', 'test/browser-ivory-city.mjs'],
  ['browser-wide-arenas', 'test/browser-wide-arenas.mjs'],
  ['browser-diora-assets', 'test/browser-diora-assets.mjs'],
  ['browser-diora-links', 'test/browser-diora-links.mjs'],
  ['browser-corvin', 'test/browser-corvin.mjs'],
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
const renderWorkers = Number(process.env.VVC_TEST_RENDER_WORKERS || 2);
if (!Number.isSafeInteger(renderWorkers) || renderWorkers < 1) {
  throw new Error('VVC_TEST_RENDER_WORKERS must be a positive integer.');
}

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
    child.on('error', (error) => { stderr += `${error.stack || error.message}\n`; });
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

async function runPool(tests, workers, env) {
  const results = new Array(tests.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(workers, tests.length) }, async () => {
    while (next < tests.length) {
      const index = next++;
      const [name, script] = tests[index];
      results[index] = await runNode(name, script, env);
      printResult(results[index]);
    }
  }));
  return results;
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

let browserServer;
let browserResults;
try {
  if (process.env.VVC_TEST_REUSE_BROWSER !== '0') browserServer = await startSharedTestBrowser();
  const env = { VVC_TEST_BROWSER_ENDPOINT: browserServer?.wsEndpoint() ?? '' };
  console.log(`\nKor renderingstester med ${renderWorkers} arbetare...`);
  const renderResults = await runPool(renderTests, renderWorkers, env);
  console.log('\nKor realtids-webblasartester i foljd...');
  browserResults = [...renderResults, ...await runPool(browserTests, 1, env)];
} finally {
  await browserServer?.close();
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
console.log(`${results.length - failed.length}/${results.length} testgrupper OK${smokeResult ? '' : ' (smoke hoppades over efter testfel)'}.`);
console.log('Langsammaste grupper: ' + [...results].sort((a, b) => b.ms - a.ms).slice(0, 5)
  .map(({ name, ms }) => `${name} ${(ms / 1000).toFixed(1)} s`).join(', '));

if (failed.length) {
  console.error(`TEST MISSLYCKADES: ${failed.map((result) => result.name).join(', ')}`);
  process.exit(1);
}

console.log('ALLA TESTER OK');
