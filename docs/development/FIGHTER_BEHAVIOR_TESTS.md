# Fighter behavior baseline

Before extracting fighter code, run:

```sh
npm run test:fighter-behavior
node test/fighter-behavior.mjs --verify-detector
```

The baseline in `test/fixtures/fighter-behavior.json` was captured on
2026-11-26 before moving any combat code. The test compares 174 scenarios
against that fixture, then repeats them with fresh module instances to check
that replay is identical. It runs in memory, without a server or database.
Both the injected Game RNG and legacy `Math.random()` calls use fixed seeds;
the original global random function is restored after each case.

## Coverage

- Every ability and both melee slots for Cleo, Viking, Kaida and Diora.
- Both attack directions and battle sides, same-fighter enemies,
  different-fighter allies, and FFA targeting.
- Offensive abilities against Power shield, Deflect, Diora's barrier and
  spawn protection, including attacks that currently bypass parrying.
- Sun fire, Silent horizon and Panacea interrupted by stun, pull,
  uppercut and death, followed by input and recovery.
- Death/respawn/round reset, blink collision and world limits,
  uppercut/platform collision, ice and dash platform edges, Falling star
  height, Wind step charges/recharge, and training cooldowns.
- Diora's stored powerup delivery, Panacea target death/disconnect/range,
  stacked buffs, protection consumption/expiry, and legacy ability helpers.

At every simulation tick and input checkpoint, the test hashes the complete
gameplay snapshot and player statistics. The module's game ID, contribution
telemetry and the new death-recap presentation field are excluded; their
separate tests cover those contracts. This
includes HP, position/velocity, cooldowns, statuses, projectile state, score,
and the order and contents of events, effects and the kill feed. Named phases
also store readable changes to player state/statistics and the full ordered
event/effect lists, so a mismatch identifies a scenario and phase with context.
Snapshots are polled each test tick; this is a fixed characterization schedule,
not a simulation of network jitter or the production broadcast frequency.
Object keys are sorted for hashing; array/event order is preserved. Reordering
an object's fields alone is not considered a gameplay change.

The scenario roster is derived from fighter IDs present in the reviewed fixture.
Adding Corvin does not add cases to this historical baseline or change its
sampling schedule. His behavior is verified separately in `test/corvin.mjs` and
`test/corvin-integration.mjs`; the original fixture remains unchanged.

`--verify-detector` deliberately changes damage, position, cooldown, stun
duration and event order on isolated Game instances. Each probe must differ
from the baseline. These probes do not edit production code.

## Working with the baseline

During module extraction, keep the fixture unchanged. Run this test and the
existing relevant suites after each fighter, then run `npm test`. A mismatch
means the extraction needs investigation, even if the final HP looks right.

For a deliberate gameplay change, first add/update meaningful behavior
assertions in the existing fighter tests. Review the relevant baseline phases
against the intended change before updating the fixture. `--record` emits a
candidate as JSON to stdout; it never overwrites the fixture. Changes to the
scenario set or sampling schedule also require a reviewed fixture update.
Do not refresh the baseline just to make a refactor pass.

The 2026-12-05 Deflect gameplay change deliberately updates only
`cleo/a4/vs-deflect`, `viking/a1/vs-deflect`, `viking/a4/vs-deflect` and
`kaida/a1/vs-deflect`. Their reviewed impact/finished phases now include the
returned projectile's Deflect damage and knockback, and the returned harpoon's
pull. The existing nearby counter remains. The other 170 scenarios are
unchanged. Real cast/collision assertions in `test/kaida.mjs` cover direction,
charge, Team Battle/FFA, friendly fire, shields, repeat parries and kill credit;
Corvin's outgoing, detachment and returning bolts are covered separately.

The 2026-12-07 Kaida balance change updates 35 reviewed scenarios: her damaging
abilities and both melee slots, their barrier/Deflect interactions, charge,
height, training and harpoon recovery cases, nearby counters in four
Cleo/Viking attack cases, and her melee hit under Diora's tonic. Only damage,
HP, barrier absorption and matching statistics change; timings, movement,
cooldowns, statuses, event order and scenario coverage stay the same. The other
139 scenarios remain unchanged. `test/kaida.mjs` compares real casts with the
old scales, covering all five abilities, both melee slots, every combo finisher,
direct/landing fall bonuses, modifier stacking and reflection without stacking
damage scales. `test/browser-kaida.mjs` also checks the displayed damage ranges.

The 2026-12-08 test repair updates 16 reviewed Diora scenarios for the approved
Panacea balance change: a 3000 ms channel and five launches at 300, 900, 1500,
2100 and 2700 ms, with the existing 430 ms travel time. These are her eleven
`a5` scenarios, death/respawn, training cooldown, and three target-lifecycle
scenarios. Channel progress, effects, healing/damage and corresponding events
and statistics now reflect that schedule. All sampling points stay fixed;
the other 158 scenarios remain unchanged. As a provenance check, restoring
only the former 5000 ms duration and launch times (500, 1800, 3100, 4400 ms)
in an isolated process reproduced all 174 previous scenarios and their replay.
`test/diora.mjs` independently checks every new launch/arrival boundary for
ally, enemy and self-casts, including the last impact at 3130 ms after channel
end, movement recovery and an early target respawn. `test/bot-ai.mjs` checks
five-orb healing and both retreat/hold decisions at the expanded ally range.

The 2026-12-09 test repair updates only 11 reviewed Diora scenarios for gameplay
already present in the committed implementation. Her three `a3` casts and
stored-powerup/tonic scenario now record the 20000 ms Tonic duration. Her seven
`a4` cases (three team/FFA casts and four defensive interactions) now record a
stationary 10000 ms cloud with 1000 ms healing/damage ticks of 5 HP, instead of
instant damage, knockback and an ally barrier. The reviewed phases reflect
delayed hits, protection consumption, healing, HP and corresponding statistics,
events and FX; normal damage modifiers still apply to cloud ticks. All sampling
points and scenario names remain fixed. The other 163 scenarios are unchanged.
`test/diora.mjs` independently checks tick boundaries, the final tick, expiry,
range, stationary placement, simultaneous friendly healing/enemy damage, no
instant damage/barrier, and Tonic's damage bonus immediately before/at its
20-second expiry. `test/bot-ai.mjs` checks a real bot cast and the first delayed
healing/damage tick. All 174 baseline cases and independent replay pass, and all
five mutation probes are still detected. Combat source/tuning were not changed
as part of this test repair.

The follow-up `npm test` run passed all 74 groups, including smoke, using the
private Node.js 24.22.2 runtime. Profile/storage, account/migration/admin,
statistics, assets, browser gameplay and shared-screen checks all passed.

This captures current behavior, including existing defects. It does not
certify that balance, descriptions or visuals are correct, or replace browser,
network, persistence, migration and performance checks. No module extraction
or gameplay bug fix was included in the baseline capture.

## Respawn timing change, 2026-12-10

Respawn now takes 8000 ms instead of 3000 ms for all fighters. The HUD uses
the server's remaining respawn time; its initial HTML value is also eight
seconds. The [centered death recap](DEATH_RECAP.md) adds presentation metadata
without changing the reviewed combat fixture.

The baseline update is limited to 10 reviewed death-related scenarios; the
other 164 cases remain identical. The four death/respawn/reset scenarios now
sample respawn at 8200 ms (200 ms preparation plus 8000 ms dead). The other
six retain their measuring points and record longer remaining respawn times,
including players who are still dead when the scenario ends. Cooldowns keep
counting down during death. No combat damage, kill credit or event order was
changed.

`test/combat.mjs` independently checks all five fighters in Team Battle and
FFA at death, after 3000 ms, after 7999 ms and at 8000 ms. It verifies the
snapshot countdown, rejected attacks while dead, automatic respawn, full HP
and spawn protection. The WebSocket smoke test uses the configured respawn
duration for its countdown assertion and timeout.
Corvin's carrier-reset test now checks that the detached bolt has auto-returned
and reloaded during the longer wait, instead of assuming it is still deployed.

Applicable fighter integration checks: authoritative death/respawn/reset,
same-fighter enemies in both game modes, snapshots and HUD countdown, plus
the existing browser/network/profile/storage regression suites. Registration,
abilities, art/audio, statistics schema and data migration are not affected.
Human playtesting of the longer pause remains outstanding. No production
data, deployment or running production server was changed.

Verification with the private Node.js 24.22.2 runtime:

- `test/combat.mjs` passed, including all 40 respawn boundary assertions.
- All 174 baseline cases and independent replay passed. All five mutation
  probes still detected their intentional changes, before and after the edit.
- `npm test` passed 75 of 77 groups on the first run, including fighter
  profiles, SQLite storage, round statistics, accounts/migrations/admin,
  network, browser gameplay, match flow, shared screen and training bots.
  Corvin's old deployed-bolt assertion failed and was corrected as described
  above; all 38 Corvin scenarios then passed. The unrelated leaderboard icon
  pixel-stability check failed once and passed when rerun alone, with no
  leaderboard changes. There was no second full-suite run.
- Smoke, skipped by the runner after those initial failures, passed separately
  against an isolated temporary test server, including death, countdown, kill
  credit, automatic respawn and disconnect. `git diff --check` passed.
- Logs: `tmp/respawn-full-test.log`, `tmp/respawn-icons-retry.log` and
  `tmp/respawn-smoke.log` (ignored local artifacts).

## Capture verification, 2026-11-26

Verified with the project's pinned Node.js 24.22.2 runtime:

- 174 baseline scenarios / 666 named phases passed, with identical replay.
- All five intentional mutation probes were detected.
- The full test runner passed every suite except the pre-existing
  `test/browser-kaida.mjs:51` timeout waiting for the `m2` cooldown. That was
  unresolved at capture time; see the later
  [module extraction verification](FIGHTER_MODULES.md) for its diagnosis and fix.
- The smoke test, which the runner skips after a failure, passed separately
  against an isolated temporary test server.
- Documentation links and `git diff --check` passed. The three combat source
  files below remained unchanged; production data was not used.

Captured source SHA-256 values (provenance only; not enforced after extraction):

| File | SHA-256 |
| --- | --- |
| `server/game.js` | `948701385098574ffbeb114429db16f775cb2de1882081d04dd5a789624acd59` |
| `server/kaida.js` | `91b8a654f5b2eba7eaacb31093f8851dde5c845cba2b67f9ae5152743a28a1b4` |
| `server/diora.js` | `ed77c5f5217b9a3404605bc35d7ede96e17a93ea239963b6eb416b7cc2216195` |
| `shared/constants.js` | `e02a92365ebbe1c27ef0bf0b75b5eb960882b0cc6c624139c162ab28a6e0d6fe` |
