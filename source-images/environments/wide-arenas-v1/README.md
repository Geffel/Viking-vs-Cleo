# Wide arena artwork v1

Created with the built-in imagegen tool. Original panoramas and the first
three-row foreground atlases are preserved here, with complete prompts in
[prompts.json](prompts.json).

The forest, city and Nile backgrounds are still exported to
`public/assets/arenas/deep-forest/v1/background.webp`,
`public/assets/arenas/ivory-city/v1/background.webp`, and
`public/assets/arenas/nile-delta/v1/background.webp` at 3200 by 1100.
Foreground now uses the eight-piece kits documented in
[terrain-v2](../terrain-v2/README.md). The old foreground sprites remain archived;
they are no longer the terrain used by these map layouts.

Run `node tools/prepare-wide-arenas.mjs` to rebuild current foreground,
backgrounds and standalone previews. Run `node tools/prepare-map-thumbs.mjs`
after layout changes to refresh map vote cards.
