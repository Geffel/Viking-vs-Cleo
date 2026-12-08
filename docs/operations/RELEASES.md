# Skapa och installera en GitHub Release

Flödet är: **utveckla → testa → merge → tagga → bygg paket → publicera release → uppdatera servern**.
En merge till `main` gör koden tillgänglig för utveckling. Publicering av en
stabil release gör versionen tillgänglig för Server Manager.

## 1. Spara och testa versionen

För in den kod som ska släppas i `main`, inklusive releasebyggaren och den nya
managerkoden. Committa och pusha ändringarna. Kör testerna med projektets
Node-version (se `.nvmrc`), inklusive `npm run test:manager` och relevanta
speltester. Lös kvarstående testfel innan du väljer versionen för drift.

Byggverktyget läser **bara den valda taggens committade filer**. Osparade,
ocommittade och ospårade ändringar följer inte med. Det skapar inga commits,
pushar inga taggar och publicerar inget på GitHub.

## 2. Skapa en versions-tagg

Kör i projektkatalogen efter att rätt commit finns på `main`:

```powershell
git switch main
git pull --ff-only
git tag -a v0.1.0 -m "Viking vs Cleo v0.1.0"
git push origin v0.1.0
```

Använd nästa lediga version vid senare släpp, till exempel `v0.1.1` eller
`v0.2.0`. Taggen är serverns versionsnummer och behöver inte motsvara det
interna `package.json`-versionsfältet. Taggar får inte flyttas eller återanvändas.
Pusha taggen först när dess commit är testad och pushad.

## 3. Bygg Windows-paketet

På en Windows-dator med Git, Windows PowerShell och projektets Node-runtime:

```powershell
npm run release:build -- v0.1.0
```

Om Node inte ligger i PATH kan projektets privata runtime användas direkt
(anpassa sökvägen om `.nvmrc` ändrats):

```powershell
.\.runtime\node-v24.22.2-win-x64\node.exe tools/build-release.mjs v0.1.0
```

Resultat i `tmp/releases/v0.1.0/`:

- `vvc-server-windows.zip` – programfiler och `release.json`.
- `vvc-server-windows.zip.sha256` – checksumma för hela ZIP-filen.

Paketet innehåller bland annat `server/`, `shared/`, `public/`, verktyg,
dokumentation, testkod, låsfil och startfiler. `data/`, `.env*`, lokala
managerinställningar, `.git`, `.runtime` och `node_modules` ingår inte.
Första serverstarten hämtar runtime och installerar låsta produktionsberoenden.

Byggaren vägrar skriva över tidigare resultat. För en ombyggnad av samma tagg
kan en separat tom utdatakatalog anges som andra argument. För en ändrad
version används en ny commit och ny tagg.

## 4. Publicera på GitHub

1. Öppna repositoryts **Releases → Draft a new release**.
2. Välj den befintliga taggen, exempelvis `v0.1.0`.
3. Ange titel och versionsanteckningar. Beskriv särskilt databas- eller
   runtimeändringar som kräver ett planerat underhåll.
4. Ladda upp **båda** filerna från paketbygget som releasebilagor.
5. Kontrollera att releasen är stabil: **Set as a pre-release** ska vara av.
   Markera den som senaste release (**Latest**) när valet visas.
6. Publicera först när paketet och testerna är kontrollerade.

GitHubs automatiska bilagor **Source code (zip/tar.gz)** ersätter inte det
byggda serverpaketet. Behåll releasen som draft medan bilagor saknas. Om en
publicerad release behöver rättas, publicera ett nytt versionsnummer.

GitHubs [guide för att hantera releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)
beskriver publiceringsvyn. Manager använder API:t för
[senaste stabila release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release)
och [releasebilagor](https://docs.github.com/en/rest/releases/assets#get-a-release-asset).

## 5. Installera och uppdatera

För en ny server packar du upp `vvc-server-windows.zip` i en tom serverkatalog
och öppnar `Manager.bat`. Ingen Git-installation behövs på serverdatorn.
Kopiera vid behov `manager.config.example.json` till `manager.config.json`.

För befintliga spelardata används `dataDir` eller `VVC_DATA_DIR` enligt
[managerguiden](SERVER_MANAGER.md). Vid första övergången ska den gamla
servern först stoppas kontrollerat. Peka aldrig två körande serverprocesser
mot samma datakatalog. En utvecklingskatalog med lokala ändringar är inte
en lämplig driftsinstallation.

I panelen:

```text
check
update
```

`check` visar installerad och tillgänglig version. `update` verifierar och
provar paketet, stänger servern med slutsparning, säkerhetskopierar data,
provar en kopia av databasen, patchar kod och startar servern igen om den
körde innan. Om servern redan var stoppad lämnas den stoppad.

Bevakning sker var femte minut. Automatisk installation är av från början;
`auto on` aktiverar den för den aktuella panelsessionen. `autoUpdate: true`
i den lokala konfigurationen gör valet bestående. Drafts och prereleases
installeras inte, och panelen nedgraderar inte redan installerade releases.

Den managerkod som redan kör läses om nästa gång panelen öppnas. Byte av
Node-version hanteras manuellt. Läs [backup och återställning](SERVER_MANAGER.md#backup-fel-och-återställning)
innan automatisk installation aktiveras.
