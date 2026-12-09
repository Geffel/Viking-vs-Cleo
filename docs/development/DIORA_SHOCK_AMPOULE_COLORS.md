# Shock Ampoule team colors

Shock Ampoule uses a red/orange projectile, impact and persistent cloud when
it can harm a local viewer. Own and allied effects retain the green/gold palette.
The renderer resolves the caster's battle side from snapshot player IDs;
fighter identity and the cast's `hostile` target flag do not determine the color.

In FFA, other players' clouds are hostile. On a shared screen, a cloud is red
when it threatens any local player. The last known source battle side is retained
if the caster leaves before the cloud expires. When the source snapshot arrives
after the effect, the color is resolved on the next draw. Without a local viewer
or a known battle side, the effect uses the default palette.

The two cloud animation atlases are shared across renderers, 2 MiB per palette.
Each cloud still uses one draw call per frame. The orange projectile uses a
cached tint of the existing sprite, with the same 72 by 72 dimensions. Combat,
ability timing, network payloads and stored statistics are unchanged.

## Applicable fighter checklist

- Identity: battle membership uses snapshot `bt`, independently of fighter `tm`.
- Presentation: projectile, impact ring, flash, particles and cloud share the
  viewer-relative colors. The cloud and its impact ring remain essential FX.
- Modes: the browser check covers same-fighter enemies, different-fighter allies,
  own casts, FFA, shared allies/opponents, source departure, delayed source data
  and changing the viewed player.
- Assets: both palettes were rendered and visually inspected on light and dark
  backgrounds. Alpha fade, ground placement, sprite size, atlas caching and the
  single cloud draw call are checked by `test/browser-diora-cloud.mjs`.
- Storage, account identity and achievements: no new mechanics or counters.
  No migration is required. Tests use isolated temporary databases.
- Deployment: this is a client rendering change. No production operation has
  been performed. Updated clients must reload the client files to receive it.

## Initial verification before test repair (2026-12-09)

- The updated `browser-diora-cloud` check passes, including actual projectile
  sprite selection, cached tinting and pixel checks for green versus red/orange.
  The resulting projectile/cloud preview was inspected on both backgrounds.
- `npm test`: 69 of 73 groups pass. All browser groups pass, including Diora
  assets/links, combat readability, shared-screen reconnect, training bots and
  authoritative gameplay input. Fighter profiles, SQLite storage, round stats,
  account, migration and admin checks also pass.
- The initial run had four failing groups outside this rendering change:
  - `server-manager`: installed Node 24.22.1 fails the project's 24.22.2 check.
  - `fighter-behavior`: the fixture expects a 5-second Battle Tonic, but the
    committed tuning already sets it to 20 seconds.
  - `diora` and `bot-ai`: tests reference the removed
    `ampouleFriendlyBarrier` tuning property and compare it with zero shield HP.
    These expectations and tuning values are already in HEAD; this change
    modifies neither the combat files nor those fixtures/tests.
- The runner skips its final smoke test when other groups fail. A completely
  green suite and that smoke check were unfinished at this point. The reviewed combat
  baseline was not regenerated. This visual change does not assert completion
  of other fighter checklist work.

## Follow-up test repair (2026-12-09)

`npm test` now selects the installed private Node 24.22.2 when the global
runtime differs. Diora/bot assertions cover the current cloud ticks and Tonic
expiry; only 11 reviewed baseline scenarios were updated, with the other 163
and all sampling points preserved. All 174 baseline scenarios and independent
replay pass; all five mutation probes are detected. See the
[baseline review](FIGHTER_BEHAVIOR_TESTS.md) and
[test launcher instructions](TEST_SUITE.md).

Final verification: **74/74 test groups pass**, including smoke, on Node 24.22.2
in 350 seconds. This includes all applicable profile, storage, statistics,
account/migration/admin, rendering, input and gameplay checks. No applicable
test checks remain unfinished for this rendering/test repair. All test databases
and servers were isolated; no production operation was performed.
