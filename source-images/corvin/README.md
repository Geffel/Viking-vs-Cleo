# Corvin asset sources

The approved [pixel concept](../concepts/corvin/corvin-rune-marksman-pixel-v1.png)
supplies the in-game idle and showcase. The seven source atlases were
generated with the built-in ImageGen tool. Their matching prompt files record
the requests. The movement, run, combat, special and finisher
atlases use the approved concept as the character reference. The icon atlas uses
it as a palette and weapon reference.

`npm run sprites:corvin` exports the sprite atlases. `export-measurements.json`
records each frame's crop scale, hip anchor, canvas bounds and intended lift
relative to the feet baseline. The exporter uses the measured cyan pixels of each visible crossbow
chamber to build a single dimming atlas with one mask for each physical bolt.
The first Executioner pose shows the opposite side of the crossbow.
Open `/corvin-preview.html` on a local game server to review poses, mirroring,
loaded bolt counts and effects.

The standalone `viper-bolt-icon.png` was edited with built-in ImageGen on
7 December 2026 using the existing cyan bolt icon as its reference. The exact
request is in [viper-bolt-icon.prompt.txt](viper-bolt-icon.prompt.txt). Its
export is `public/assets/corvin/icons/viperBolt.png`: a green venom point and
green speed wisps, with the original charcoal/brass shaft and cyan fletching.
Quick Shot (Q) continues to use the original `icons/quickBolt.png`.

The normal sprite exporter includes the new icon. To regenerate only this icon
and its manifest entry, run
`node tools/prepare-corvin-sprites.mjs --viper-icon-only`.
The existing alpha-hardening, nearest-neighbour scaling and padded 256px canvas
also apply to this export. The preview page includes a live Viper flight and
affected-target example controlled by pause, speed and facing.

Corvin's synthesized placeholder effects and stock-voice lines were removed
on 7 December 2026. The manifest's audio map is empty pending final audio.
