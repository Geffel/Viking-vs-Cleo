# Modular terrain v2

Five new atlases were created with the built-in imagegen tool. Complete prompts
are preserved in [prompts.json](prompts.json). Each atlas has two columns and four
rows: two ground materials and six different raised terrain silhouettes.
The original RGBA outputs are kept alongside this file, without repainting.

| Source | Terrain pieces | Runtime directory |
| --- | --- | --- |
| `deep-forest.png` | Root bank, ruined ground, branch, broken slab, stump, arch, root island, log deck | `public/assets/arenas/deep-forest/v2/` |
| `ivory-city.png` | Street, garden ground, balcony, rubble, tower, viaduct arch, market awning, column | `public/assets/arenas/ivory-city/v2/` |
| `nile-delta.png` | Sandbank, quay, lintel, reed raft, column, temple gate, fallen obelisk, harbour deck | `public/assets/arenas/nile-delta/v2/` |
| `sakura.png` | Garden bank, stone bank, veranda, boulder, terrace, shrine gate, tiled roof, pedestal | `public/assets/arenas/sakura/v2/` |
| `fjord.png` | Granite ground, harbour quay, walkway, ice shelf, glacier rock, stone arch, ship deck, rune pedestal | `public/assets/arenas/fjord/v2/` |

Run `node tools/prepare-wide-arenas.mjs` to rebuild all kits, backgrounds and
previews; run `node tools/prepare-map-thumbs.mjs` to refresh map vote thumbnails.
The builder runs `prepare-terrain-pieces.mjs` before importing map definitions,
so newly measured anchors are used in that same build.

The atlas slicer finds the dominant opaque component in each cell, crops at its
flat cap and retains source alpha. It measures `walkX`, `walkY`, and `walkW`,
including the narrow cap of stumps and the wider foot of columns. Runtime
manifests record source crops and dimensions. Generated shared metadata is in
`shared/maps/terrain-profiles.js`; change the atlas/build tool, not that file.

`wide-map.js` places each walking span on its named collision surface. Artwork
may overhang or extend down to the ground. Ground regions choose materials
explicitly; they subdivide long stretches to maintain texture scale. Raised
surfaces retain one-way collision. The longhouse roof in Fjord and arched bridge
in Sakura retain their existing specialized anchors and collision behavior.

Layouts use local landmarks rather than a common stair template: the forest
sanctuary/stumps, the city viaduct/market, the low Nile temple/harbour, the two
different Sakura gardens, and the Fjord courtyard with grounded rocks and
supported timber balconies/galleries. Fjord intentionally uses mirrored
collision distances and just two raised terrain kinds; its post SVG is kept
separate from this atlas and does not create collision surfaces.
All five maps are included in `public/wide-arenas-preview.html`, which opens
directly from disk. Composed review images go to `tmp/previews/wide-arenas/`.
The separate Fjord viewer uses `public/assets/arenas/fjord/v2/fortress-preview.webp`.

Verification is integrated into `test/wide-arenas.mjs`: all 40 sprites, exact
scaled walking spans including flipped pieces, multiple ground materials,
at least six raised silhouettes on the other maps, Fjord's eight mirrored
stone/timber surfaces, supported spawns/pickups, full-width
walking, reachability through ordinary jumps/drops, jump headroom and drop-through.
`test/browser-wide-arenas.mjs` checks all five training selections, real keyboard
jumps and full crossings, asset loading, camera follow, shared-screen bounds,
standalone panoramas and the mobile viewer. Browser tests use isolated temporary
data and servers through `test/test-server.mjs`.
