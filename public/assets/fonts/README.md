# Bundled web fonts

Anton (normal 400, Google Fonts v27) and Oswald (normal variable 300–700,
Google Fonts v57) are served locally through `public/css/fonts.css`.
All eight language subsets from the Google Fonts stylesheet are retained,
including Latin characters used by Swedish text. The WOFF2 files are
unmodified downloads, 153,756 bytes in total.

Both families are free under the SIL Open Font License 1.1 and may be bundled
with the game, including commercial distributions. Retain the copyright
notices and complete licenses in [anton/OFL.txt](anton/OFL.txt) and
[oswald/OFL.txt](oswald/OFL.txt). The font files cannot be sold on their own.

Official upstream licenses: [Anton](https://github.com/google/fonts/blob/main/ofl/anton/OFL.txt)
and [Oswald](https://github.com/google/fonts/blob/main/ofl/oswald/OFL.txt).
[sources.json](sources.json) records the source stylesheet, exact download
URLs, file sizes and SHA-256 checksums. Downloaded 2026-12-07.

The main game, public leaderboard and result preview share this stylesheet.
No Google Fonts CDN requests are needed at runtime or in tests. Run
`node test/browser-fonts.mjs` to verify the binaries, accompanying licenses,
all configured weights, and loading on all three pages with external HTTP
requests blocked.
