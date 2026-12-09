# Running the test suite

Run `npm test`. The launcher uses the Node.js version in `.nvmrc`, selecting
the existing private runtime under `.runtime/` if the global Node version
differs. It validates that runtime's version and adds its directory to the
child processes' PATH. If neither runtime matches, it fails before starting
the suite with instructions to select/install the pinned version. No runtime
is downloaded and no production server is started by the launcher.
Individual test scripts invoked directly with `node` still require selecting
the pinned runtime yourself.

The runner prints the
duration of every group, the total time, and the five slowest groups.
Individual `npm run test:*` commands remain available in `package.json`.

Logic, asset, database and protocol groups run in separate parallel Node.js
processes. Browser groups use one headless Chromium process with separate
Playwright connections and fresh contexts. Closing a group's browser disposes
its contexts; the runner closes the shared process in `finally`.
UI setup waits for the authenticated WebSocket with `waitForTestSession` before
sending game actions; a loaded DOM alone is not sufficient with fast local
assets. The anonymous performance observer waits only for its connection.
Client-only display fixtures also need queued startup messages to drain before
installation; the match-flow test uses a real ping round trip for that barrier.

Only the eight rendering groups listed in `renderTests` may run concurrently,
with two workers by default. These inspect explicit rendering fixtures rather
than driving a live match. All real-time browser groups run sequentially after
that pool drains: overlapping renderers can otherwise delay a melee input
beyond the server's rewind window. Keep new gameplay groups in `browserTests`.

Anton and Oswald are bundled under `public/assets/fonts/` with their SIL OFL
licenses and original WOFF2 files. The game, leaderboard and result preview
load `public/css/fonts.css` locally, so tests use the same fonts as the game
without waiting for a CDN. `browser-fonts` verifies local font decoding and all
configured weights on all three pages while blocking external HTTP requests.
See the [font sources and licenses](../../public/assets/fonts/README.md).

Optional environment variables (PowerShell examples):

```powershell
# Use a specific installed Chromium browser.
$env:VVC_BROWSER_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'

# Disable rendering concurrency, e.g. on a memory-constrained machine.
$env:VVC_TEST_RENDER_WORKERS = '1'

# Launch a fresh browser process for each group when investigating isolation.
$env:VVC_TEST_REUSE_BROWSER = '0'

npm test
```

Unset those overrides with `Remove-Item Env:VVC_TEST_RENDER_WORKERS`, etc.
The browser groups above use the same launch helper when run as standalone
scripts, but own their browser process unless invoked by the full runner.

Integration groups and smoke use isolated temporary databases and ephemeral
ports through `test/test-server.mjs`. Never point these tests at production
data. Smoke currently runs only if all preceding groups pass; a failed run
reports that it was skipped, so that a partial run is not mistaken for full
verification.
