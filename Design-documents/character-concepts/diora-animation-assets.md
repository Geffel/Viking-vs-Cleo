# Dioras animationsbilder

Pixelstilen godkändes 2026-11-26. Referens:
`source-images/diora/approval-v1/diora-idle-pixel-v1.png`.

## Absolut krav: redskapen byter aldrig hand

Lång stav = Dioras högra hand (bildvänster i grundposen).
Kort spira = Dioras vänstra hand (bildhöger i grundposen).
Detta gäller varje ruta, inklusive löpning, närstrid, casts, hopp, skada,
KO och seger. Panacea: stav framåt, spira uppåt. Chockampull: projektilen
frigörs från spiran. Inga tappade redskap eller tvåhandsgrepp.

## Produktion

Källserier: `source-images/diora/animation-sheets-v1/`.
Effektkällor: `source-images/diora/fx-sheets-v1/`.
Ikonkällor: `source-images/diora/ui-v1/`.
Genereringsverktyg: inbyggda image_gen. Exakta promptar sparas intill källorna.
Export: `public/assets/diora/`, inklusive manifest.
Kontaktkartor: `source-images/diora/previews-v1/`.
Högervända källbilder; spegling görs av hela spriten i spelet.
Kroppssprites och stora effekter hålls separata.

| Serie | Rutor | Beskrivning |
|---|---:|---|
| idle | 1 | Godkänd grundbild |
| run | 8 | Komplett löpcykel |
| staff_sweep | 3 | Q: upptakt, stavsvep, återgång |
| scepter_thrust | 3 | E: upptakt, stöt med spiran, återgång |
| life_cast | 3 | Livsserum: båda armarna lyfts |
| support_cast | 3 | Gemensam kastpose för Barriärblandning och Stridstonikum |
| ampoule_cast | 3 | Kast med spirhanden; projektil frigörs från toppen |
| panacea | 4 | Start, två kanaliseringsposer, återgång |
| jump_up, jump_apex, fall | 3 | Luftposer |
| stunned, hurt1, hurt2 | 3 | Stun och träffreaktioner |
| ko | 3 | Fall till liggande, redskapen behålls |
| victory | 3 | Lugn segergest |

FX: livscirkel/löv, barriär, tonic-plus, ampull och moln, Panacea-klot
och träffglitter samt separata närstridsspår. Länkar ritas av spelet.
Sju HUD-ikoner: två närstridsattacker och fem förmågor.

## Leverans och granskning

Levererat 2026-11-26: **40 kroppsrutor, 21 FX-bilder och 7 ikoner**, samt
`showcase.png` för karaktärsval och menyer. Samtliga är transparenta PNG.
Kroppsrutorna har samma arbetsyta, `480x240`, och exporteras i 3x spelstorlek
med gemensamt rotankare (`anchorX: 0.4`, `anchorY: 1`). Bildens figur är cirka
56 spelpixlar hög; staven får extra utrymme ovanför huvudet. FX och ikoner
är `256x256`. Lågtransparent bakgrund och mjuka alfafränder tas bort i
exporten. Närmaste-granne-skalning bevarar pixelkanterna.

Handfördelningen har granskats visuellt i samtliga källserier och i
kontaktkartor på ljus och mörk bakgrund. Den är också dokumenterad i
manifestets `equipmentHands` och i varje karaktärsprompt. En för kort stav
i stavsvepets träffruta korrigerades före export.

Kör `npm run sprites:diora` för reproducerbar export utan att ändra
källbilderna. Exakta genereringspromptar finns i
`source-images/diora/generation-prompts.json`. Individuella skalor och
ankarpunkter finns i `source-images/diora/export-measurements.json`.

Öppna `public/diora-preview.html` lokalt, eller `/diora-preview.html` via
spelservern, för samtliga animationsloopar, paus, långsam uppspelning,
bakgrundsbyte och helfigursspegling. Alla källposer är högervända.

Spelet använder nu egna idle-, run-, stun-, melee-, cast-, luft- och
kanaliseringsbilder, egna HUD-ikoner och menybilder, samt livsring,
barriär, tonic-plus, moln, Panacea-klot, träffglitter och närstridsspår.
Barriär och Stridstonikum använder samma kroppsrutor. Panacea håller
`panacea2`/`panacea3` under kanaliseringen. KO-, hurt- och segerbilder spelas
vid utslagning, träff respektive på resultatets prispall. Chockampullens bild
flyger visuellt från Diora till målet före molnet; serverns träff och skada
förblir omedelbar, så inga balans- eller nätverksregler har ändrats.

Kontroller: `node test/diora-assets.mjs` verifierar filantal, transparens,
arbetsytor och manifest; `node test/browser-diora-assets.mjs` verifierar
laddning, sju HUD-ikoner, rörelse, alla sju attacker/förmågor och
Panaceas hållpose i en isolerad träningsmatch. Automatisk testning kan
inte ersätta den visuella granskningen av händer och redskap.

Verifiering 2026-11-26: hela `npm test` passerade, inklusive de nya
bildkontrollerna, Dioras webbläsartest och befintliga regressionstester.
