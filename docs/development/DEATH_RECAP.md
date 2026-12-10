# Death recap

The eight-second respawn overlay is a centered, medium-size panel with a
translucent dark background, clipped corners and the game's Oswald typeface.
It shows “You are defeated”, the killer's fighter portrait and player name,
the last five damaging hits (most recent first), and the remaining respawn
time. Each hit has its attack image/name, attacker, damage and an explicit
Normal/CRIT! label. Crit text uses the combat renderer's `#ff7a3c`; critical
damage numbers use its `#ffab3d`.

## Server and client contract

- `server/death-recap.js` records at most five damaging hits per current life.
  This means five hits, not a five-second window. Burn/cloud ticks are separate
  hits. Misses, invulnerability, blocked attacks and fully absorbed hits are
  excluded. Damage matches the post-shield floating combat number, including
  overkill, rather than clamping the last number to the remaining HP.
- Hits retain attacker identity, cause, ability/melee slot, combo, damage and
  the authoritative crit result. Mixed attackers remain distinguishable. A
  combo uses its finishing melee image and the combo's name.
- Death freezes the recap. Optional `players[].recap` is included in snapshots
  only while dead. Its stored identity survives killer disconnection and does
  not depend on observing a one-shot FX or kill-feed event. No new client
  command or trusted client combat data is introduced.
- Respawn, training character reset and round reset clear the history. Falling
  and lightning have environment fallbacks; an empty history is displayed
  honestly. Lightning damage is recorded without awarding a player kill.
- `public/js/death-recap.js` renders safe DOM text and registry-based assets.
  The content is built once per death; later snapshots update only the timer
  and progress bar. Respawn and leaving the game hide the panel.
- In shared-screen matches the panel is hidden while any local player is
  alive. When all local players are down, it shows the player due to respawn
  first, labeled with their seat. This keeps living seats' arena unobstructed.
- Small portrait screens use a tighter card; short landscape screens put the
  portrait beside the history. Reduced-motion mode disables the entrance and
  progress transitions. Long names truncate visually while preserving the full
  DOM text and title.

## Fighter integration and verification

Applicable checklist items: authoritative hit/death/respawn handling, metadata
for abilities/melee/combos, same-fighter enemies in Team Battle and FFA, mixed
attackers, disconnected owners, training, shared screen, snapshots, HUD and
browser asset loading. Existing statistics, kill credit, profiles, accounts,
storage and combat behavior must continue to pass their regression suites.
No registration, ability tuning, new art/audio, achievements, persistent
counters or schema migration are needed for this observational feature.

- `node test/death-recap.mjs`: all five fighters in both game modes, bounded
  history, multiple attackers, normal/critical hits, shield absorption, blocked
  hits, disconnected owners, lightning, respawn and round reset.
- `node test/browser-death-recap.mjs`: JSON-serialized server fixtures through
  client snapshot ingestion; all five fighter portraits and attack icons;
  safe player names; mixed attackers; normal/crit labels and exact crit color;
  timer/DOM reuse; environment/empty fallbacks; shared-screen visibility; exit
  and respawn cleanup. Layouts checked at 1280×720, 1920×1080, 390×844, 844×390
  and 320×400, including an unusually wide player name. Desktop, portrait and
  landscape screenshots were visually inspected.
- `node test/fighter-behavior.mjs --verify-detector`: all 174 cases and replay
  passed, and all five mutation probes were detected. Only the new `recap`
  presentation field is excluded alongside existing contribution telemetry;
  combat fields, events, FX, ordering and statistics remain compared. This
  feature does not update the previously reviewed respawn baseline fixture.
- The WebSocket smoke test checks that a real death delivers the killer and
  five hits, includes the final hit and clears the recap on automatic respawn.

Final verification on 2026-12-10 used the private Node.js 24.22.2 runtime.
The focused logic/browser tests and baseline mutation probes passed. The full
`npm test` run passed 78 of 79 groups, including fighter profiles, SQLite,
round statistics, accounts/migrations/admin, networking, all fighter suites,
training, shared screen and browser match flow. The sole failure was the
previously observed leaderboard team-icon pixel-stability check; it passed
when rerun alone, with no leaderboard changes. Smoke was therefore skipped
by the full runner and then passed separately on an isolated temporary server,
including the new real-WebSocket recap checks. There was no second full-suite
run. Documentation links and `git diff --check` passed.

Logs are in `tmp/death-recap-full-test.log`,
`tmp/death-recap-icons-retry.log` and `tmp/death-recap-smoke.log`.
Screenshots are in `tmp/previews/death-recap/` (ignored local artifacts).

Human playtesting remains: readability during a busy fight, preference for the
panel's size/transparency and the eight-second wait. Test servers use isolated
temporary data. No production data was changed and no production server was
restarted or deployed. A later release needs the normal server restart and
browser reload; no database conversion is needed, and the optional snapshot
metadata is ignored by older clients.
