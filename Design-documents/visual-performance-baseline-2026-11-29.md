# Visuell performance-baslinje — 2026-11-29

Detta är jämförelsepunkten för framtida optimeringar av den visuella
performance-testsvägen. Resultaten kommer från den exporterade lokala
testloggen och avser endast den angivna testmiljön — inte internetlatens eller
produktionskapacitet.

## Källa och integritet

- Ursprunglig export: `vvc-netlog-20261129-120828.jsonl`.
- Exporttid: 2026-11-29 11:08:28 UTC.
- SHA-256: `dae6c323576072c374724f970f742bd5d7d08eb78238db31b2f9b0ccdc66c277`.
- Loggformat: version 2.
- Råloggen låg i användarens Downloads-katalog vid analysen och checkas inte in
  i projektet. Den här filen bevarar de jämförbara resultaten och den exakta
  testkonfigurationen.

## Testförutsättningar

| Parameter | Värde |
| --- | --- |
| Testläge | Visuellt performance-test, lokalt (`localhost`) |
| Karta | Deep Forest (`deep_forest`) |
| Konfigurerade / observerade bottar | 25 / 25 |
| Observerade spelare | 26 (en observatör och 25 bottar) |
| Matchdeltagare | 1 |
| Viewport | 2560 × 1271, device pixel ratio 1 |
| Aktiv mätperiod | 60,6 s, 62 ensekundssampel |
| Testperiod totalt | 85,6 s, 86 ensekundssampel inklusive lobby och kartval |
| Bot-cooldowntak | 4 000 ms |
| Botars attackintervall | 550–1 500 ms |
| Botars abilityintervall | 900–2 200 ms |
| Botars engageringsavstånd | 72 |

## Resultat under aktiv match

Siffrorna nedan använder enbart sampel från fasen `playing`. FPS och
frame-time är klientmätningar. Nätmåtten gäller en lokal anslutning och är
alltså inte representativa för en internetanslutning.

| Mått | Median | Medel | p95 | Max |
| --- | ---: | ---: | ---: | ---: |
| FPS | 61,4 | 66,2 | 96,1 | 118,4 |
| Genomsnittlig frame-time | 16,3 ms | 15,7 ms | 19,3 ms | 19,9 ms |
| Frame-time p95 per femsekundersfönster | 27,7 ms | 24,8 ms | 27,8 ms | 27,8 ms |
| Snapshotfrekvens | 30,2 Hz | 30,1 Hz | 30,4 Hz | 31,1 Hz |
| Snapshotintervall | 33,3 ms | 33,3 ms | 33,5 ms | 33,5 ms |
| RTT | 0,5 ms | 0,6 ms | 1,2 ms | 1,8 ms |
| RTT-jitter | 0,2 ms | 0,4 ms | 1,2 ms | 1,5 ms |
| Inkommande trafik | 2,44 Mbps | 2,35 Mbps | 2,47 Mbps | 2,48 Mbps |
| Genomsnittlig snapshotstorlek | 10,08 KB | 10,03 KB | 10,20 KB | 10,22 KB |

Övriga signaler:

- 0 tappade metric-pingar och 0 omordnade snapshots.
- 22 ackumulerade `tickGaps` registrerades. Det är en indikator på ojämn
  tick-/snapshotkadens, inte ett bevis på paketförlust eftersom transporten är
  lokal och inga snapshots kom ur ordning.
- Två lokala effektfördröjningar registrerades. Underlaget är för litet för att
  användas som en separat input-latensbaslinje.
- Exportens totala `state`-trafik var 18 469 025 byte över 1 836 snapshots.

## Tolkning och mål för jämförelser

Nätleveransen var stabil vid 25 bottar: ungefär 30 snapshots per sekund, inga
omordnade snapshots och låg lokal RTT. Den dominerande kostnaden är
nedladdningstrafiken på ungefär 2,4 Mbps per ansluten klient.

Renderingen är spelbar men är inte en strikt 60-FPS-baslinje. Medianen ligger
nära 60 FPS, medan de långsammaste fem procenten av bildrutorna i flera
femsekundersfönster når cirka 27,8 ms. Vid optimering bör därför både
genomsnittlig frame-time och frame-time p95 förbättras eller åtminstone inte
regressera.

En jämförbar uppföljning ska behålla 25 bottar, Deep Forest, samma viewport
och minst 60 sekunder i `playing`-fasen. Varje ny export ska spara
`testConditions`; notera dessutom browser-/version, CPU/GPU och om testet
körs lokalt eller över nät, eftersom den nuvarande loggen inte registrerar
hårdvara eller serverns Node-version.
