# Frozen Fjord wide background and Viking fortress, v1

Current foreground uses the [modular terrain v2 kit](../terrain-v2/README.md)
alongside the original longhouse and separate timber-post SVG artwork.
Set `MAP_ID=fjord`, then run `node tools/prepare-wide-arenas.mjs` and
`node tools/prepare-map-thumbs.mjs` to rebuild only Fjord's current review
and thumbnail. The source artwork below remains preserved.

Created on 2026-12-04 with the built-in imagegen tool. The original background
is preserved separately from the fortress terrain and collision layout.

- Generated source: `frozen-fjord-background-wide-v1.png` (2139 × 735, opaque RGB).
- Final generation prompt: `frozen-fjord-background-wide-v1.prompt.txt`.
- Game-ready image: `public/assets/frozen_fjord_background_wide_v1.png`
  (3200 × 1100, opaque RGB PNG).
- Review page: `/frozen-fjord-preview.html`. It also opens directly from disk.
  The overview shows the complete image. Camera mode previews a horizontal
  1600 × 900 crop at y = 100, with x adjustable from 0 to 1600.

The world dimensions match `SAKURA_BRIDGE_MAP.world`. The runtime copy uses
Sharp's default Lanczos3 resize with `fit: 'cover'` and `position: 'centre'`,
then PNG compression level 9. The original generated source is preserved.

The setting keeps the existing Nordic palette and texture style, adding a
broader fjord, a distant Viking harbor, longships, rune stones and a frozen
waterfall. The open lower region is water and atmospheric mist, intended to
sit behind later terrain. Structures, shoreline and ice in this image are
scenery and do not define collision surfaces.

Initial background QA verified the image dimensions and opaque RGB format, and reviewed the
overview and camera crops visually in Edge. Browser checks passed for x = 0,
800 and 1600, keyboard slider control, switching views, the 390px mobile layout,
and opening the review page directly from disk. QA used an isolated static
HTTP server; no database was opened.

## Viking fortress terrain

The playable `fjord` now uses the new background and `FROZEN_FJORD_MAP` in
`shared/maps/frozen-fjord.js`: a 3200 × 1100 world with the following camera.
The courtyard is continuous stone at y = 900, with no dirt/grass sections.
A longhouse occupies x = 1100–2100, with its walkable roof at y = 575,
x = 1200–2000. It is rendered in front of the distant scenery and behind
fighters, so players can cross the courtyard in front of the facade.

The structured courtyard follows the approved
[placement plan](../../../Design-documents/arena-plans/frozen-fjord.plan.json).
There are eight raised surfaces, down from twelve: two grounded rocks,
two timber balconies, the longhouse roof, two timber galleries and a crown
walkway. The loose ice shelves, ship decks, arch and rune pedestals are removed.

| Surface | x span | Walking y |
| --- | --- | --- |
| West rock | 460–820 | 760 |
| West balcony | 850–1130 | 630 |
| Longhouse roof | 1200–2000 | 575 |
| West gallery | 1260–1510 | 420 |
| Crown walkway | 1480–1720 | 270 |
| East gallery | 1690–1940 | 420 |
| East balcony | 2070–2350 | 630 |
| East rock | 2380–2740 | 760 |

Both routes rise 900 → 760 → 630 → 575 → 420 → 270, using ordinary
jumps and walking to the next takeoff along the ledges. Collision geometry
is mirrored for equal nominal approach distances. Timber decks retain their
normal proportions. Ten separate posts at
`public/assets/fjord/v2/timber-post.svg` connect balconies to the ground,
galleries to the roof and the crown to the inner ends of both galleries.
Posts are decorative, drawn behind fighters, and add no collision walls.

Each team has four ground spawns in its outer forecourt. Six candidate pickup
positions occupy the rocks, courtyard approaches and center, and the roof.
Existing random pickup selection and timers remain in force; there is no
pickup on the crown or in the spawn pads. Granite covers the central courtyard;
quay material is restricted to the outer 420 units of each side.
All raised platforms and the roof use the existing one-way/drop-through
rules. Ground cannot be dropped through. Team spawns and powerups have been
placed on supported surfaces; the map vote thumbnail has been regenerated.
Nordic snow, mist and aurora cover the whole world. Old fixed-coordinate
smoke, banners and the extra longship are suppressed on this layout.

Three cutout assets were generated with the built-in imagegen tool:

| Asset | Original and exact prompt | Runtime PNG |
| --- | --- | --- |
| Stone ground | [Source](terrain-v1/stone-ground.png), [prompt](terrain-v1/stone-ground.prompt.txt) | `public/assets/fjord/v1/stone-ground.png` |
| Longhouse | [Source](terrain-v1/longhouse.png), [prompt](terrain-v1/longhouse.prompt.txt) | `public/assets/fjord/v1/longhouse.png` |
| Elevated ledge | [Source](terrain-v1/platform.png), [prompt](terrain-v1/platform.prompt.txt) | `public/assets/fjord/v1/platform.png` |

Rebuild with `node tools/prepare-fjord-terrain.mjs`. It only crops/packs the
generated art and preserves alpha; sources remain unchanged. The manifest
beside the runtime PNGs records source crop rectangles and walking anchors.
The script also builds a legacy v1 `fortress-preview.webp`. The current
standalone review page uses the composition built by `prepare-wide-arenas.mjs`
at `public/assets/arenas/fjord/v2/fortress-preview.webp` and supports overview,
horizontal camera crops and background-only review.

`test/frozen-fjord.mjs` verifies continuous walking in both directions, both
complete courtyard-to-crown routes with normal simulated input, roof drop-through,
post anchors/visibility, spawn/powerup support, transparency and painted
walking-edge alignment. The browser test selects Frozen Fjord through training,
climbs both complete routes using real keyboard input, drops through the
center, crosses the courtyard and checks camera following, shared-screen bounds, terrain loading,
preview modes, mobile layout and direct-file preview. Browser integration
tests use their own temporary data directories and server processes.

## Structured-layout verification, 2026-12-05

Passed: `test/frozen-fjord.mjs`, `test/maps.mjs`, `test/wide-arenas.mjs`,
`test/browser-frozen-fjord.mjs`, `test/browser-wide-arenas.mjs`,
`test/bot-ai.mjs`, `test/matches.mjs`, `test/powerup.mjs` and
`test/documentation-links.mjs`.
Browser QA climbed both routes with real keyboard input, descended through
the center and crossed to the opposite forecourt. The composed overview and
roof/crown gameplay screenshots were reviewed visually. Previews and Fjord's
thumbnail were rebuilt; the thumbnail cache version is 7. Other maps' assets
were not regenerated.

The generic pickup lifecycle fixture now selects the classic `MAP` explicitly:
its artificial six-active-item expiration scenario needs spare candidate
positions to relocate an expired item. Fjord intentionally has six candidates;
its item logic, kinds and timers are unchanged.

The full `npm test` runner was not run. Human multiplayer playtesting for
camping, respawn pressure and combat balance remains. Automated bots cover
all raised surfaces from both sides and sustained Team Battle/FFA combat,
but do not establish final balance. No live data was changed or production
server restarted.

## Historical checks before the structured layout

Verification completed on 2026-12-05: the map/asset test, live browser roof
ascent and preview checks, and two-client websocket smoke test passed. The
full runner's other test groups passed. Five older classic-map test fixtures
(`hitreg`, `combat`, `abilities`, `platforms`, `movement`) needed explicit
`layout: MAP` after the default Fjord layout changed; all five passed on
rerun. The new browser test also passed after waiting for the camera to be
initialized and settled before measuring its movement. The full runner was
not repeated after these fixture corrections; all failed groups were rerun
successfully and the separate smoke test passed. No production data was
changed and no production server was restarted.

Upper-platform update on 2026-12-05: `test/frozen-fjord.mjs` and
`test/maps.mjs` passed with both upper routes. The browser test also passed
with an additional real keyboard jump from the roof to the west upper
platform. The static panorama and map vote thumbnail were regenerated and
the thumbnail cache version increased to 4.

Central summit update on 2026-12-05: both simulated routes from the courtyard
to the summit passed, as did the general map checks and the live browser
ascent to y = 270. Preview and thumbnail were rebuilt; thumbnail version is 5.
