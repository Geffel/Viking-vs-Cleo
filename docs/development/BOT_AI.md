# Combat bot decisions

Combat bots use `server/bot-ai.js` through the existing `Game.driveCombatBot`
and `Game.useNextBotAbility` entry points. They issue ordinary authoritative
actions, using the same cooldowns, charges, links, damage and status rules as
human players. Patrol and stationary training dummies remain passive.

Training mode exposes a **Combat bots** count (0–50) below the character
switcher. Apply a positive count to replace the enemy dummy with combat bots
using the same alternating battle teams and `FIGHTER_IDS` rotation as
performance tests, including at least one Diora on each side. The count is a
total: 10 bots means five on each team; odd counts differ by one. A single bot
remains an opponent instead. Setting the count to 0 restores the passive dummy.
Character switches retain the selected count; Diora also keeps her wounded
friendly practice dummy.
Training remains private and unranked, with its existing five-second ability
cooldown cap applying to both the player and the combat bots.

## Support

Diora ranks living allies, including herself, by current HP. She deliberately
selects the healing link instead of accepting the nearest automatic link.
Reachable casualties receive serum first; critical patients bypass the normal
decision delay. When serum is unavailable, threatened allies can receive a
barrier or a protective Shock ampoule. A depleted barrier can be replaced when
the patient is critical. Panacea is reserved for substantial missing health
and a position without immediate melee pressure.

Support moves towards distant wounded allies while continuing to help those
already in range. Movement uses the same healing-need rule as casting, including
incoming healing. Otherwise she follows the team and buffs an engaged damage
dealer. She backs away when enemies come within 190 pixels, but holds position
if retreating would take her wounded patient out of link range. Active buffs and
healthy barriers are not refreshed. Incoming Panacea healing is considered to reduce duplicate healing
between supports; critically low HP still warrants immediate serum.

In FFA, other players are always enemies. Diora can self-cast and use offensive
links when no allies exist.

## Damage and positioning

Damage dealers prefer vulnerable, wounded opponents and targets their allies
are already attacking. A small preference for the current target prevents
constant switching. Melee fighters close to actual striking distance, attack
every 280–430 ms, and continue successful combo sequences during an attack.
Each fighter has a distinct approach:

- Viking keeps pressing into melee, including after an exchange or at low HP.
- Cleo attacks for one second after her first confirmed close-range damage,
  then spends 1.6 seconds withdrawing to about 260 pixels before reengaging.
- Kaida uses a slightly longer 1.3-second burst, then withdraws for 1.4 seconds
  to about 230 pixels before reengaging.
- Corvin approaches to 420 pixels and backs away if an enemy comes within
  300 pixels. He can fire ordinary bolts while moving, retains his existing
  ammunition/Recall/Boltstep/ultimate decisions, and uses his melee hook if
  cornered with an empty chamber.
- Diora stays near her team, preserves healing range and prioritizes the lowest
  HP patient rather than chasing an enemy into melee.

Cleo and Kaida also withdraw early at critical HP. During a retreat they use
Blink or Wind step away from the nearest threat, keep defensive abilities
available and avoid restarting melee or using offensive gap closers. Missed
attacks do not start a burst; subsequent hits cannot prolong one indefinitely.
Their tactical state resets with their life or fighter, so it cannot survive
respawn or a training character switch. Spacing reacts to the nearest vulnerable
enemy even when the selected attack target is a weaker, more distant opponent.

Ability decisions check range, vertical alignment, status, active effects and
safe movement destinations. Cleo and Viking can use their existing stun
escapes; Kaida faces approaching projectiles to Deflect. Sun fire charge time
accounts for both target HP and required range, with early release under pressure.

Platform routes are cached per layout. Jumps retain an intermediate landing
point, brake before overshooting, and respect landing recovery. Bots also drop
through platforms and check landing support before moving across a ledge or
using movement abilities. These are geometry heuristics, without a prediction
of every possible moving enemy, knockback or future hazard.

Retreats check platform support and world bounds. Attackers finish an ongoing
platform jump before changing direction to retreat. Corvin and Kaida stop their
movement input when starting a locked ability, keeping a delayed shot or dash
aimed in its chosen direction.

## Verification and fighter checklist, 2026-12-05

- [x] `node test/bot-ai.mjs`: 37 grouped scenarios, covering support triage,
  rescue, buffs, self-casts, incoming healing, team/FFA targeting, offensive
  cadence, combos, ammunition, defense, channeling, respawn and passive dummies.
  Includes traversal to all 63 raised platforms from both sides of all five
  arenas, plus sustained combat with every registered fighter.
- [x] Full `npm test`: all logic, asset, browser, network, profile, SQLite,
  round-statistics, account, migration, admin and smoke suites passed.
- [x] After the final AI refinements, reran the AI, fighter behavior/detector,
  fighter module, Corvin, Diora, combat, server protocol and browser performance
  suites. All passed; the 174-scenario fighter fixture remains unchanged.
- [x] Synthetic 50-bot runs on all five maps in both Team Battle and FFA:
  finite state and sustained damage/healing throughout 20 simulated seconds.
  Mean update cost, including snapshots every third tick, was 0.31–0.97 ms on
  this machine with other verification running. This is not a browser frame-time
  or production latency measurement.
- [x] Existing mixed-fighter allies, same-fighter enemies, FFA, training,
  shared-screen, late join/reconnect and persistence coverage passed.
- Not applicable: new fighter registration, art/audio, HUD, ability definitions,
  statistics schema, storage migration or production upgrade. This change only
  changes bot choices and decision cadence. Existing workspace changes were
  preserved. Tests use memory or isolated temporary databases/servers.
- Remaining: human playtesting of difficulty, tactical feel and balance. No
  production database, deployment or running production server was changed.

## Character-specific AI verification, 2026-12-07

- [x] `node test/bot-ai.mjs`: 48 grouped scenarios. New coverage exercises
  Viking's pressure, Cleo/Kaida's real hit-burst/withdraw/reengage cycle in both
  directions, misses, escapes, safe retreat destinations and respawn reset.
  Corvin backs away while firing, preserves delayed-shot aim and climbs to a
  usable shooting height. Diora backs away while healing the lowest HP ally
  and holds link range when retreat would abandon that patient. Nearest-threat
  spacing is independent of the selected attack target.
- [x] Full `npm test` passed: all logic, asset, browser, network and smoke
  suites, including training/performance bots, shared-screen input, late
  join/reconnect, fighter profiles, SQLite, round statistics, accounts,
  migrations and admin coverage. The 174-scenario fighter baseline passed
  with identical replay and was not changed by this AI work.
- Verification logs are in the ignored `tmp/bot-ai-personalities-focused.log`
  and `tmp/bot-ai-personalities-full-test.log` files.
- Applicable fighter checklist: authoritative bot actions, mixed-fighter allies,
  same-fighter enemies, Team Battle/FFA, training/performance bots, status and
  respawn handling, plus browser/network/profile/statistics regression coverage.
- Not applicable: registration, combat tuning, art/audio, UI, new statistics,
  schema migration or production upgrade. Changes are confined to AI decisions,
  AI tests and this document. Test servers use isolated temporary data.
- Remaining: human playtesting of aggression, retreat timing and support feel.
  Deployment and production server restart were not requested or performed.
