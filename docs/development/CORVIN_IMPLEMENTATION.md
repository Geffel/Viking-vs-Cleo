# Corvin implementation and verification

## Full suite verification after the Corvin revisions, 7 December 2026

Tests were re-enabled at the user's request and run on pinned Node.js 24.22.2,
using in-memory arenas and isolated temporary server/database directories.
`npm test` completed 66 groups in 517 seconds: 64 passed; `corvin` and
`browser-kaida` failed in that initial run.

The Corvin failure came from the lethal close-Deflect fixture: Viper's new
120 px shove had moved Kaida outside counter range. The fixture now explicitly
puts the caster back in close-counter range before the return, preserving the
original lethal-counter assertions. Two new behavior checks exercise the real
Viper projectile in both directions, with/without movement input and in the
air, verifying 120 px travel, a clean stop and resumed control. They also cover
arena boundaries and clearing the shove on death, reset and Blink.

Those checks exposed a real Blink cleanup bug. The cleanup had been placed in
the compatibility `Game.blink` wrapper, while player input calls the Cleo
module directly. Cleanup now lives in `server/cleo.js`'s actual Blink handler.
All 38 Corvin scenarios pass after these fixes.

Verification results:

- Corvin assets, integration and both browser groups passed in the full run,
  including the new icon's loading, live training, shared screen and rendering.
- Fighter profiles, SQLite storage, round statistics, account/migration/admin,
  network, other combat, browser gameplay and settings groups passed.
- Relevant logic groups were rerun after the Blink fix: fighter modules,
  movement, abilities, combat, hit registration and training cooldowns passed.
- Concurrent Kaida damage/test changes briefly caused a separate baseline
  mismatch. After that work updated its reviewed fixture, the 174-scenario
  baseline, identical replay and all five detector probes passed. Kaida's
  current combat tests also passed. This Corvin work did not edit the fixture.
- Smoke, skipped by the full runner after failures, passed separately against
  an isolated temporary test server. `git diff --check` passed.

One full-suite failure remains: `test/browser-kaida.mjs:49` waits for the
removed selector `#info-abilities .ab-team.kaida .ab-list li` and times out.
The current interface uses the instructions overlay and
`#instructions-abilities .instructions-ability-card`. Its new damage-text
assertions were not reached. That test was being changed by the separate
Kaida work and was not modified here. The full command therefore exited 1;
its original log has not been rewritten to imply a green run.

Main logs: `tmp/corvin-current-full-test.log`,
`tmp/corvin-current-corvin-retry.log`,
`tmp/corvin-current-fighter-behavior-final.log`,
`tmp/corvin-current-kaida-retry.log` and `tmp/corvin-current-smoke.log`.
The other targeted reruns use `tmp/corvin-current-*-retry.log`.

Manual multiplayer balance/readability and wider display/hardware review
remain outstanding. Final audio remains pending as documented below.
Production data and the production process were not changed or restarted.

## Threading Shot visual weight, 7 December 2026

Ability 2's outgoing and Deflected projectile now renders at 52 px instead of
39 px (33 percent larger). Its cyan trail has a wider seven-pixel body, a
bright white core and a longer fading tail. The muzzle flash grows from
38 to 52 px and lasts 170 ms instead of 130 ms. Damaging Threading hits have
a short cyan flash, a larger cyan-white impact ring and slightly more cyan
sparks. Critical-hit colors and damage numbers keep their existing meaning.

The shot ID already carried in bolt snapshots selects the larger flight
effect. Hit feedback uses the authoritative hit cause and also recognizes
Deflected Threading hits. Lodged bolts, Recall/Break and harmless automatic
returns retain their previous sizes and trails. Q and Viper visuals retain
their existing presentation. Damage, hitboxes, timing and other combat tuning
are unchanged. No new bitmap assets or storage changes are needed.

Applicable fighter checklist items: projectile presentation, fire/hit event
routing, Deflect, design consistency and visual/browser loading. JavaScript
syntax checks and `git diff --check` passed. Actual renderer previews of Q,
Viper and Threading were visually compared in both flight directions, with
muzzle and hit effects, on dark and light backgrounds using an isolated
temporary server. No browser, asset-loading or sprite-loader errors were
reported. Review images are in `tmp/previews/corvin-threading/`.

Automated tests remain skipped at the user's request. Full regression checks,
live multiplayer/shared-screen checks and manual gameplay/readability review
remain pending. Prior test results do not cover this revision. Production data
and the production server were not changed.

## Viper Bolt green venom presentation, 7 December 2026

Ability 1 has a new green-tipped pixel icon at `icons/viperBolt.png`, generated
with the built-in ImageGen tool from the original icon. The source and exact
prompt are saved in `source-images/corvin/viper-bolt-icon.png` and its matching
`.prompt.txt`. Registry metadata and the manifest use the new icon. Q retains
the original cyan icon. The sprite exporter supports a focused
`--viper-icon-only` rebuild and also includes the new icon in a full export.

Bolt snapshots now include their shot ID, so the renderer can distinguish
Viper from Q and Threading Shot. Viper bolts have a small green-coated tip,
a short segmented green trail and three fading venom flecks. The treatment
works in both directions, on lodged bolts and on Deflected Viper shots.
Recall/Break keep their cyan travel warnings and automatic returns stay dim.
Team/hostility and anchor markers remain visible.

The existing authoritative `viperSlowMs` drives a subtle green sprite tint,
a small dashed green foot ring and three rising motes on any affected fighter.
The effect fades over the final 450 ms and follows existing refresh, expiry,
death and owner-disconnect cleanup. Ice retains its blue ring. Cached sprite
silhouettes provide the tint; no per-frame images, blur filters or particle
simulation were added. Boltstep's segmented departure/arrival is preserved.
These are presentation changes, with no additional poison damage or combat
tuning changes.

Applicable fighter checklist items: image/export/manifest consistency, HUD and
instructions icon routing, projectile snapshots, status presentation/lifecycle,
Deflect and browser loading. Verification for this revision:

- Exported the standalone icon using the focused exporter. The original Q icon
  and character frames were not regenerated.
- Visually inspected the new icon and the actual game rendering of Q/Viper in
  both directions, plus normal/affected poses for all five fighters, on dark
  and light backgrounds. Also reviewed the updated gallery and mirrored light
  preview using an isolated temporary preview server. No browser JavaScript,
  asset-loading or sprite-loader errors were reported.
- JavaScript syntax checks and `git diff --check` passed.
- Automated combat, asset/browser suites and `npm test` remain skipped at the
  user's request. Live multiplayer, reconnect/shared-screen gameplay and
  manual balance/readability checks remain pending. Earlier test results
  below do not verify this revision or the preceding knockback revision.

Visual review files are in `tmp/previews/corvin-viper/`. Production data and
the production server were not changed. No storage migration is needed.

## Viper Bolt three-metre shove, 7 December 2026

Ability 1 now pushes a target approximately 120 world pixels, visually about
three metres, over 250 ms. Its horizontal impulse starts at 16 px/tick and
eases to zero. The earlier 3-to-4 impulse increase was too small, and ordinary
movement input could immediately clamp it to the target's slowed run speed.
This revision uses opt-in timed knockback in shared movement, so movement
input, Viper's slow and ground friction cannot remove the shove. The final
step clears horizontal velocity to avoid an extra slide after the shove.

The world boundary limits travel. Another knockback replaces the remaining
impulse; Blink cancels it, and pull, dash/charge and uppercut movement take
precedence. Stun and stationary channels do not erase the shove. A target can still use actions
and turn while being pushed. Spawn/reset and death clear the timed state.
Deflected Viper bolts carry the same knockback duration, and existing damage
protection still resolves before applying any impulse. No other attack opts
into this movement behavior. The description derives distance from shared
impulse/duration tuning; the design records the intended displacement.

Applicable fighter checklist items: shared combat/movement integration, target
status lifecycle, protection/Deflect, tuning and UI descriptions. Source
inspection covered these paths and reset/death cleanup. JavaScript syntax
checks and `git diff --check` passed. Tests remain skipped
at the user's request; combat, browser, full regression checks and manual
multiplayer balance verification remain pending for this revision. Earlier
test results below do not verify this behavior. Production data/server were
not changed. No storage migration is needed.

## Viper Bolt knockback revision, 7 December 2026

Ability 1's horizontal knockback increased from 3 to 4 (33 percent). Vertical
knockback remains -1. The authoritative hit and Deflect paths both read the
shared tuning. The design now records these values.

Applicable fighter checklist items: shared balance tuning, authoritative hit
behavior and design consistency. Source inspection confirmed both damage paths
use the tuning. Tests were explicitly skipped at the user's request; automated
regression checks and manual multiplayer balance verification remain pending
for this revision. Earlier test results below predate this change. No storage
change or migration is needed. Production data and server were not changed.

## Instant shot revision, 7 December 2026

Viper Bolt (1) and Threading Shot (2) now fire immediately when their input is
accepted. Both shared windups are zero and the server releases a zero-duration
cast in the input handler, committing one bolt, cooldown and one ability-use
event before the next game update. Turning or being interrupted afterwards
does not cancel the released projectile. Existing ammunition, stun/pull and
action-lock requirements still apply. Damage, range, projectile travel time
and cooldowns are unchanged. Shared descriptions and the design reflect the
instant activation; shot animations still start from the existing fire event.

Applicable fighter checklist items: authoritative activation and interruption,
resource/cooldown/statistics commitment, shared tuning and descriptions, bots,
browser input and presentation, and regression verification. No storage or
roster changes are needed.

Verification on the pinned Node.js 24.22.2 runtime:

- All 36 Corvin combat scenarios passed, including synchronous release in
  both directions, ammunition/cooldown/use-event commitment, repeat-input
  rejection, existing stun/pull requirements and projectile survival after
  interruption. The 48 bot scenarios and 174-scenario fighter baseline passed.
- Corvin asset, integration and both browser checks passed. Browser checks
  exercise both mapped shot keys without a windup snapshot, instant-activation
  descriptions, live training, shared screen, animations and resource HUD.
- `npm test` ran 66 groups in 502 seconds: 65 passed. The previously documented
  `browser-settings` animation cancellation recurred at line 39 (`AbortError`
  while awaiting `animation.finished`). The unchanged settings test passed on
  an isolated retry. This unrelated animation issue remains unresolved.
- Fighter profiles, SQLite storage, round statistics, account/migration/admin
  checks passed. Smoke, skipped by the suite after the settings failure, passed
  separately using an isolated temporary test server.
- JavaScript syntax checks, documentation links and `git diff --check` passed.

Logs: `tmp/corvin-instant-cast-full-test.log`,
`tmp/corvin-instant-cast-settings-retry.log` and
`tmp/corvin-instant-cast-smoke.log`.

Manual multiplayer balance play remains outstanding, along with the previously
documented final audio and wider display/hardware review. Production data and
the production process were not changed. No storage migration is needed;
deployment/server restart remains a separate operation when requested. Reverting
the instant-shot changes requires no data rollback.

## Placeholder audio removal, 7 December 2026

Removed Corvin's fourteen synthesized placeholder effects and five stock-voice
lines, including selection, kill reactions and the ultimate loop. The borrowed
Cleo combo-finisher sound was also removed from Corvin. Audio registration,
event playback and snapshot loop synchronization no longer reference these
cues. The WAVs and their generation scripts are removed; the sprite exporter's
audio map is empty and `npm run sprites:corvin` only exports images.
The animation gallery no longer exposes placeholder audio controls.

Applicable fighter checklist items are audio routing, asset/export consistency,
browser loading and regression verification. Combat, roster identity, profiles,
statistics and storage schemas are unchanged. Final Corvin effects and voice
recordings remain outstanding, including the dedicated Break warning sound
described in the design. Visual warnings still work. Earlier audio verification
below describes the historical placeholder implementation.

Verification on the pinned Node.js 24.22.2 runtime:

- Corvin's 35 combat scenarios, asset checks and integration checks passed.
- Both Corvin browser checks passed, including no placeholder audio requests
  in the gallery, selection, training or shared screen, and no ultimate loop.
- `npm test` ran 66 groups in 497 seconds: 65 passed. The existing
  `browser-settings` test failed with `AbortError` while awaiting its panel's
  entrance animation at line 39. The unchanged test passed on an isolated retry;
  this animation cancellation was not fixed as part of the audio removal.
- Fighter profiles, SQLite profile storage, round statistics, account,
  migration and admin checks all passed in that run. Because the suite skips
  smoke after any failure, smoke was run separately with an isolated temporary
  test server and passed.
- JavaScript syntax checks, documentation links and `git diff --check` passed.

Logs: `tmp/corvin-remove-audio-full-test.log`,
`tmp/corvin-remove-audio-settings-retry.log` and
`tmp/corvin-remove-audio-smoke.log`.

Production data and the production process were not changed. No storage
migration is needed; production deployment remains a separate operation.

## Boltstep range revision, 5 December 2026

Boltstep's anchor range is now 1,560 px, increased by 200 percent from 520 px.
Shared tuning controls anchor selection, range revalidation after the windup,
the HUD's safe-anchor state and the ability description.

The 32 Corvin combat scenarios pass, including teleports beyond the old limit,
the inclusive 1,560 px boundary, rejection at 1,561 px and a carrier moving out
of range during the windup without consuming the bolt or starting cooldown.
The unlimited Recall scenario now uses a wider isolated arena so its anchor
remains beyond Boltstep's increased range.

`npm test` passed all 64 groups in 333 seconds on the available Node.js
24.22.1 runtime. This includes the 174-scenario fighter baseline, Corvin
assets/integration/browser checks, fighter profiles, SQLite profile storage,
round statistics, account/migration/admin tests and smoke tests. The browser
check also verifies that the ability instructions show the new 1,560 px range.
`git diff --check` passed. The full log is `tmp/boltstep-full-test.log`.

No storage migration is needed. Production data and the production process
were not changed. The code needs the ordinary deployment/server restart to
take effect in production. Manual multiplayer balance play remains outstanding.

## Current combat revision, 4 December 2026

Corvin now carries five physical rune bolts. Q fires a fast 5–9 damage bolt
from the shared Q/E cooldown and uses the same finite chamber as abilities 1
and 2. A Q shot fired against an enemy in melee range joins the shared combos;
distant shots leave the combo chain alone. E remains Lever Hook. The server
checks close range at fire and impact, handles protection before awarding a
combo, and records the finisher through the ordinary combo statistics.

Viper Bolt and Threading Shot each have a 1,000 ms windup. Their ranges grew
40 percent to 868 and 1,064 px; Q reaches 868 px. Unattached bolts land on
the nearest platform surface below the impact or endpoint. Carrier death and
blocked shots also put loose bolts on the ground. Deflect sends bolts back at
the attacker with damage credited to the defender; Corvin retains the ammo
resource. Rune Recall has
no distance limit; Boltstep has its own 1,560 px anchor limit after the
5 December range revision.

Constellation Break refills the five physical bolts and adds three spectral
bolts. Corvin moves 30 percent faster during its seven-second phase. Every
deployed bolt can hit the same enemy on return. A returning bolt passes through
all enemies on its path, with each successive enemy taking 70 percent of that
bolt's preceding base damage. Defensive shields still block damage and
Deflect can return a bolt to its attacker. The source sprite's three old chamber lights are
masked and five live marks are drawn in their place; the HUD shows five
physical and, during the ultimate, three spectral slots.

This revision uses the existing profile and statistics schema. The original
implementation report below records the earlier three-bolt version and its
historical verification; its old balance values are superseded by this
section and the [current design](../../Design-documents/character-concepts/corvin-rune-marksman.md).

### Revision verification and remaining checklist items

- `test/corvin.mjs`: 30 combat, combo, resource, ultimate, ground-lodging,
  lifecycle, tuning and bot scenarios passed.
- `test/corvin-integration.mjs`: real WebSocket late join, reconnect, training,
  four local Corvins, profile persistence, statistics and achievements passed
  using an isolated temporary SQLite directory.
- Browser Corvin and asset checks passed, including five drawn chamber marks,
  32 live bolts across four shared-screen seats, and 0.50 ms p95 for a
  mixed-state 32-bolt draw sample on this machine.
- The unchanged 174-scenario fighter behavior baseline and its five detector
  probes passed. `npm test` passed all groups, including fighter profile,
  SQLite store, round statistics, account/migration/admin, browser and smoke
  checks. `git diff --check` passed.

No storage migration is needed. Production `data/` and the production server
were not changed. The remaining checklist work is longer multiplayer balance
play, visual review on other display sizes and hardware, and production
deployment when requested.

## Initial implementation report (historical)

Verified 4 December 2026 on Node.js 24.22.2.

Implementation started from the [Corvin design](../../Design-documents/character-concepts/corvin-rune-marksman.md)
and the approved [pixel concept](../../source-images/concepts/corvin/corvin-rune-marksman-pixel-v1.png).
The user approved implementation and requested multiple agents. Work was split
between combat, client presentation, assets, and integration verification.

## Module and gameplay

`server/corvin.js` owns the chamber, bolt objects, delayed casts, interruption,
Recall, Boltstep, Constellation Break, snapshots and combat-bot ability choices.
It is registered in `server/fighters.js`. Shared movement/collision, damage,
protection, melee/combos, cooldown services and statistics remain in `Game`.
There is no Corvin-specific branch in `Game.useAbility`.

The roster and both melee/five ability definitions live in the existing
registry and `ABILITY_TUNING.corvin`. A normal chamber has three physical bolts.
Shots have visible travel, terrain and protection collision, carrier attachment,
timed harmless return and separate owner IDs. Viper slow refreshes without
stacking; the strongest active slow applies. Recall detachment and ray damage
do not double-hit a carrier. Return and detachment damage use ordinary buffs
without crit/backstab or knockback.

Recall and Break commit a straight damaging segment at the end of their warning.
If the owner then moves, the final catch-up is harmless and presented as an
automatic return. Boltstep selects the newest in-range lodged bolt, checks a
free standing destination and revalidates it after the windup. A short teleport
increments `cv.stepSeq` so both client interpolation and server view sampling
snap across the discontinuity.

The ultimate has six temporary slots, a second activation, a warning, and a
shared three-hit cap per enemy. Death, disconnect, replacement, respawn and
round reset clear the relevant resources. Ordinary melee still uses every
shared combo. Bot choices account for alignment, visibility, crossing returns,
empty ammunition, defensive anchors and the staged ultimate.

Implementation values absent from the original proposal are centralized:
Viper/Threading windups are 90/150 ms, return speed is 1,100 px/s, and Viper
knockback is +3 horizontally and -1 vertically. Proposed balance values remain
starting values for playtesting.

## Client, images and sound

Lobby, training, shared-screen selection, controls/instructions, ability order,
HUD resource states, recast availability, projectile ownership and podium art
include Corvin. `public/js/corvin-render.js` contains his drawing helpers.
Private ready-state Recall guides are limited to a single local viewer; a
shared canvas cannot conceal them from the other local players. Shared-screen
HUDs retain individual chamber and anchor information.

The manifest contains 44 distinct body frames, nine effects, seven icons and
19 sound cues. Images cover running, jump/fall, both melee attacks, all four
finishers, firing, Recall, Boltstep, ultimate, hurt/stun, KO and victory.
Per-frame chamber masks dim the three physical runes according to server
ammunition in all 43 poses that show that side of the weapon; the first
Executioner pose shows its reverse side. Effect bounds preserve the shape
and size of projectiles instead of squashing their transparent source canvas.
The seven ImageGen atlases, exact prompts and export provenance are retained
under [asset sources](../../source-images/corvin/README.md).

Fourteen sound cues are deterministic synthesized mechanical/rune effects.
Five spoken cues use the installed Windows Microsoft George stock voice.
Exported WAVs ship with the game. Voice regeneration is optional and requires
that local Windows voice; runtime playback has no speech-synthesis dependency.

Use `npm run sprites:corvin` to export the atlases and rebuild effect audio.
The [animation gallery](../../public/corvin-preview.html) reviews poses,
mirroring, effects and sound through an isolated local server.

## Storage, statistics and achievements

No schema or snapshot migration is required. Corvin playtime uses existing
`teamPlayMs` and SQLite `fighter_play_ms_json`. Unknown historical fighter IDs
are preserved. Profiles and leaderboards can show Corvin as the favorite.
Upgrade fixtures from SQLite schema 3 and 4 retain accounts, sessions, old
statistics and achievements; Corvin time survives reopening the schema 5 store.
Generic ability-use/hit/kill counters retain all five IDs. Match results use
`battleTeam`, and FFA winners use profile identity. Existing generic
achievements work; the design calls for no new Corvin-specific achievement.

## Verification

Tests use the pinned Node.js 24.22.2 runtime and isolated memory or temporary
data directories. The historical fighter fixture is unchanged. Its roster is
derived from the reviewed fixture, leaving all 174 original scenarios intact;
Corvin has separate behavior and integration tests.

- [x] 174 original behavior scenarios and independent replay.
- [x] All five intentional regression detector probes.
- [x] 24 grouped Corvin combat/lifecycle/tuning/bot scenarios, including turning
  during a shot windup and airborne Boltstep onto an uphill arched bridge.
- [x] Real WebSocket late join, disconnect, reconnect and clean resource state.
- [x] Live profile totals, autosave, SQLite reload, test-server restart,
  favorite/leaderboard and arbitrary ability statistics.
- [x] Team Battle/FFA outcomes and map statistics, generic achievements.
- [x] Training character switch and cooldown caps; four shared-screen Corvins.
- [x] Netcode short teleport, jitter and stalled-packet ammunition ownership.
- [x] Fighter modules/profiles, SQLite profile store, round statistics,
  account service, profile migration and server protocol tests.
- [x] Chromium loading/decoding, alpha, clipping, baseline and mirroring for
  all 44 frames, effects, icons and 19 audio cues; 0–3 loaded runes on both facings.
- [x] Browser instructions, training casts, ultimate recast/loop sound, profile
  and leaderboard favorites, four shared-screen seats, 24 real bolts,
  mixed-state drawing, responsive HUD and podium poses.
- [x] `npm test`: all **56 test groups**, including smoke, passed in **131 s**.
- [x] Documentation links, unchanged historical fixture and `git diff --check`.

The final mixed-state 24-bolt drawing sample measured **0.40 ms p95** on this
machine. The browser test separately creates 24 authoritative bolts across
four local Corvins. The mixed-state scene and podium are controlled rendering
fixtures. Unobstructed arena, live-bolt, podium and gallery screenshots in
`tmp/previews/corvin/` were visually reviewed. The full test log is
`tmp/corvin-full-test.log`. These local QA artifacts are in the ignored `tmp/`
directory and are regenerated by the tests.

## Production and remaining work

Production `data/` and the production process were not changed. There was no
deployment or production restart. A future release needs the ordinary code
and asset deployment procedure; Corvin adds no database migration or special
rollback restriction. Existing storage-version compatibility precautions in
[the production upgrade guide](FIGHTER_STORAGE_UPGRADE.md) still apply when
upgrading from older releases.

All applicable implementation and automated verification items in the fighter
checklist are complete. Remaining items are longer multiplayer balance sessions,
optional polish of minor pose-to-pose linework, and deployment when requested.
Automated checks and a local rendering stress case do not establish balance or
performance on every player's hardware.
