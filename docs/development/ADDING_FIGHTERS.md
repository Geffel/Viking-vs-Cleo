# Adding or changing a fighter

Read this before implementation. Use the approved design under
`Design-documents/character-concepts/` and record which checks apply to the work.

## Registration and identity

- [ ] Add a stable lowercase ID and presentation metadata to `FIGHTERS` in
  `shared/constants.js`. `FIGHTER_IDS` is derived from this registry.
- [ ] Keep fighter identity (`player.team`, historically named) separate from
  team membership (`player.battleTeam`). `TEAM_IDS`/`BATTLE_TEAM_IDS` describe
  the two battle sides, not the fighter roster. FFA ignores battle membership.
- [ ] Define both melee slots, all five abilities, tuning, descriptions, icons
  and cooldown/charge behavior. Keep client and server definitions aligned.
- [ ] Implement abilities in `server/<fighter>.js` with the existing
  `useFighter(game, player, abilityId, time)` contract. Register the handler in
  `server/fighters.js`; do not add fighter branches to `Game.useAbility`.
  Keep balance values in `ABILITY_TUNING` and derive numeric descriptions
  from them. Shared damage, movement, melee and netcode stay in `Game`.
  Explicitly wire any update/channel/status hooks, including effects that
  remain on players of another fighter. See `test/fighter-modules.mjs` for
  registry coverage and tests that tuning changes actual combat.
- [ ] Allow fighter-specific network actions in `server/protocol.js`. Verify
  that real browser input changes the authoritative state, not only that the
  client sends a message.
- [ ] Search for hardcoded fighter lists and two-character fallbacks throughout
  server, client and tests. Do not add a new roster list alongside the registry.

## Gameplay and presentation

- [ ] Implement authoritative combat, targeting, friendly/enemy interactions,
  respawn/reset, interruption, projectiles, statuses and snapshot data.
- [ ] For resource-consuming windups, commit ammunition, cooldown and use
  statistics on successful release. Wire multi-stage ability input through an
  active cooldown without counting the continuation as a second activation.
- [ ] Mark teleport discontinuities in shared client/server sampling and view
  history, including teleports shorter than the ordinary distance snap limit.
- [ ] Exercise same-fighter enemies and different-fighter allies in Team Battle,
  FFA, late join/reconnect, shared screen, training and performance bots.
- [ ] Wire lobby/training selection, HUD, controls, ability order, info text,
  rendering, result podium and audio. Some art/selection markup remains manual.
- [ ] Supply manifests, movement, attacks, hurt/stun, KO/victory, effects, icons
  and audio. Verify paths, alpha, baseline, orientation and browser loading.
- [ ] Use presentation images with balanced transparent margins in UI portraits.
  Gameplay canvases can contain asymmetric attack padding. Keep
  `public/js/fighter-presentation.js` and static selection/help markup aligned;
  check visible centering in profiles and both leaderboard views.

## Persistence and statistics

- [ ] Fighter playtime uses the existing snapshot key `teamPlayMs` and SQLite
  `fighter_play_ms_json`. Do not create a per-fighter column or migration.
  Defaults, profile loading, reset and favorite calculation use the registry.
  Unknown historical fighter IDs remain stored even if removed from the roster.
- [ ] Check live totals, autosave, disconnect, database reload and server restart.
  Confirm the new fighter can become the favorite in profile and leaderboard.
- [ ] Attribute wins/losses to `battleTeam`, and FFA wins to the winning profile.
  Check victories, defeats, ties, map statistics and global team totals.
- [ ] Emit generic ability-use/hit/kill events and preserve arbitrary ability IDs
  through statistics JSON. Add explicit counters/events and schema sanitation
  when introducing new measured behavior (for example healing or absorption).
- [ ] Review achievements: generic ones should work for every fighter; decide
  explicitly whether new mechanics need achievements or support statistics.

## Verification and handoff

- [ ] Before moving existing combat code, follow the
  [fighter behavior baseline instructions](FIGHTER_BEHAVIOR_TESTS.md). Preserve
  the reviewed baseline during a behavior-preserving refactor; run it before
  and after each extraction. Do not regenerate it to hide a regression.
- [ ] Add meaningful combat tests and asset/browser checks for the new behavior.
- [ ] Run `node test/fighter-profiles.mjs`, `node test/sqlite-profile-store.mjs`,
  `node test/round-stats.mjs`, and relevant account/migration/admin tests.
- [ ] Run `npm test`; investigate failures and state any unresolved limitations.
- [ ] For any storage change, test upgrade from the previous schema using a
  temporary database. Preserve account links, sessions, stats and achievements.
- [ ] Follow [production upgrade instructions](FIGHTER_STORAGE_UPGRADE.md).
  Describe migrations, restart needs and rollback limits before deployment.
- [ ] Update this checklist if implementation reveals another integration point.
