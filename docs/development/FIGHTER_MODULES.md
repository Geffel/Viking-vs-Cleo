# Fighter modules

Each playable fighter owns its ability implementation:

- `server/cleo.js`: blink, sand, shield, Sun fire and uppercut.
- `server/viking.js`: axe, charge, mushrooms, harpoon/pull and ice waves.
- `server/kaida.js`: casts, parry, dash/dive and ability poses.
- `server/diora.js`: targeting links, support casts and Panacea impacts.
- `server/corvin.js`: reusable rune bolts, delayed casts, Recall, safe Boltstep,
  Constellation Break, interruption, bolt snapshots and combat-bot choices.

`server/fighters.js` maps fighter IDs to the common
`useFighter(game, player, abilityId, time)` interface. A handler returns `false`
for an unhandled ability, `true` for a successful cast, or metadata for the
existing ability-use event. `Game` owns cooldown/charge accounting and events.
New fighters must be registered here as well as in `FIGHTERS`.

Corvin's windups return `pending` until the module commits a successful cast
through the shared ability-use and cooldown services. A second ultimate input
returns `recast`, so Break neither spends another cooldown nor counts as another
ultimate activation. The module owns the chamber and bolt lifecycle; `Game`
delegates lifecycle/update hooks and retains shared damage, melee and physics.
Short Boltstep teleports increment `cv.stepSeq`, shared by rendering and server
view reconstruction, so interpolation never creates a path through terrain.

Keep targeting/team rules, authoritative damage and modifiers, melee/combos,
movement/collision, lifecycle, netcode and snapshots in `Game`. Fighter helpers
call these shared services. The existing update order is deliberate: Kaida
updates before and after movement; Diora's shield expiry runs for every
player; world effects resolve in their existing order. Statuses applied by a
fighter can remain on a player using another fighter, so they must not be
updated only for the caster's character type.

The small delegating methods in `Game` retain its existing callable API and
connect physics, projectiles and protection to the modules. They contain no
duplicate ability implementations. Old dash/heal/charge/slam activation helpers
remain in `server/legacy-abilities.js`; geometry/numeric/stat-threshold helpers
live in `server/combat-utils.js`. Fighter modules do not import `Game`, avoiding
circular dependencies.

All current balance values remain unchanged. Cleo/Viking retain their existing
flat keys in `ABILITY_TUNING` for client compatibility. Kaida now uses
`ABILITY_TUNING.kaida`, alongside the existing `ABILITY_TUNING.diora`. Kaida's
numeric descriptions read that tuning, and the snapshot's preparation flag
uses the same preparation duration as her implementation. Animation frame
indices and ordinary geometry constants remain in the implementations.

The extraction reduced `server/game.js` from **2,411 to 1,873 lines**:
**538 fewer lines (22.3%)**. Cleo's module has 280 lines and Viking's 300;
shared helpers, legacy activation and the registry add 76 lines in separate
files. These are physical line counts including comments and blank lines;
the change moves responsibility rather than reducing the entire codebase.

Use the [integration checklist](ADDING_FIGHTERS.md) and keep the
[pre-refactor behavior fixture](FIGHTER_BEHAVIOR_TESTS.md) unchanged while
extracting code. `test/fighter-modules.mjs` also verifies registry coverage and
that changing tuning affects real damage, movement, parry and interruption/
network timing. The extraction adds no database migration or protocol change.
Earlier storage work is described separately in the
[production upgrade instructions](FIGHTER_STORAGE_UPGRADE.md).

## Extraction verification, 2026-11-26

- All 174 pre-refactor scenarios / 666 phases matched the unchanged fixture,
  including identical replay and detection of all five intentional mutations.
- The new module/tuning contract tests passed.
- The full runner passed **41 test groups including smoke**, on Node.js
  24.22.2. This includes character/browser/assets, netcode, shared-screen match
  flow, bots, training, profile persistence, migrations, accounts and admin tests.
- Documentation link checks and `git diff --check` passed. Production data and
  the live server were not used or changed. No new art required visual approval.

The pre-existing Kaida browser timeout was traced to resource contention:
under parallel browser execution, an actual `m2` request referenced a rendered
view about 163 ms old against a server-measured budget of about 151 ms. The
server correctly rejected it. Browser tests now run sequentially after the
parallel logic/database tests. The input check also observes the authoritative
cast FX, identifying the exact slot, rather than polling a transient 250 ms
melee cooldown, and waits for the HUD to render the changed charge count.
Server lag-compensation limits and combat behavior remain unchanged. The full
run took about 109 seconds in this environment.
