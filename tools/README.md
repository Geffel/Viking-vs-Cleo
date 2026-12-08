# Maintainer tools

`node tools/server-manager.mjs` opens the local server control console.
The Windows entry points are `Manager.bat`, `Start.bat`, and `PerformanceTest.bat`.
The separate desktop app is built with `npm run manager:build`; see
[Windows Server Manager](../docs/operations/DESKTOP_MANAGER.md).
See [Server Manager operations](../docs/operations/SERVER_MANAGER.md) for
GitHub Release polling, safe updates, configuration, backups, and recovery.
`npm run release:build -- v0.1.0` builds a Windows server ZIP and checksum from
an existing Git tag. See [publishing releases](../docs/operations/RELEASES.md).

The commands exposed through package.json are the normal entry points for
building sprites, powerups, map thumbnails and ice spikes.

`npm run sprites:diora` exports the approved Diora atlases into transparent
runtime frames, FX, HUD icons and a manifest. It also rebuilds the contact
sheets under `source-images/diora/previews-v1/` and the local animation viewer
at `public/diora-preview.html`. It leaves source artwork untouched. The staff
must stay in Diora's right hand and the scepter in her left in every frame.

These commands are manual maintainer tools rather than part of the normal
build:

- node tools/inspect-sprites.mjs reads source sprite metadata without changing
  files.
- node tools/preview-arena.mjs writes an ignored platform preview under
  tmp/previews/.
- node tools/prepare-wide-arenas.mjs exports 40 modular terrain pieces for all
  five maps, measured walking spans, wide backgrounds and composed reviews.
  It calls prepare-terrain-pieces.mjs first, then rebuilds the standalone
  viewer at public/wide-arenas-preview.html and the Fjord preview image.
  Atlas sources and prompts are in source-images/environments/terrain-v2/;
  backdrop sources remain in source-images/environments/wide-arenas-v1/.
  Run npm run thumbs after layout changes to refresh the map vote cards.
  For a layout-only change, set MAP_ID=fjord before running this tool and
  prepare-map-thumbs.mjs to rebuild only Fjord's composition and thumbnail.
  The combined viewer still includes all maps. The targeted build reuses
  the existing measured terrain kit instead of regenerating other assets.
  Use MAP_ID=ivory_city for the city gatehouse layout. Its seven foreground
  caps share five raised collision surfaces; the three gatehouse caps use
  one collider so drop-through works at their seams. Separate stone bases,
  retaining walls and timber posts live in public/assets/arenas/ivory-city/v3/.
  These SVG supports are maintained directly and are not atlas-generated.
  node test/ivory-city.mjs verifies the approved placement, complete routes,
  seam drops and support contacts; node test/browser-ivory-city.mjs checks
  real keyboard routes, camera, voting art and Team Battle/FFA loading.
- node tools/faststart-instruction-video.mjs rewrites
  public/assets/instruction-video.mp4 to move its MP4 metadata to the front.
  Run it only when deliberately replacing that video.
- powershell -NoProfile -ExecutionPolicy Bypass -File
  tools/process-cleo-punch.ps1 rebuilds Cleo's legacy punch sprites. Its
  backups and diagnostic images are written to tmp/cleo-punch/, never to
  public/assets/.

All tools resolve the project root from their own location, so they can be run
from any checkout path.
