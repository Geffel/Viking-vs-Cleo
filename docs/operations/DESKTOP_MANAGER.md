# VVC Server Manager för Windows

Windows-programmet är en separat Electron-app med samma serverstyrning och
releaseuppdaterare som konsolpanelen. Utseendet använder spelets mörka färger,
cyan/rosa accenter och de medföljande Anton/Oswald-typsnitten.

## Installera och starta

Kör den senaste `VVC-Server-Manager-*-Setup.exe` från Windows-bygget. Installationen
sker per användare och skapar en genväg till **VVC Server Manager**.
Programmet innehåller sin egen Node 24.22.2-runtime och npm. Ingen global
installation av Node eller Git behövs för att hantera en server från ett
releasepaket. Serverns filer och spelardata ligger i den katalog du väljer,
separat från Windows-programmets installation.

1. Öppna **VVC Server Manager**.
2. Klicka på **Välj serverkatalog** och välj den uppackade spelinstallationen.
   Den ska innehålla `package.json`, `package-lock.json` och `server/index.js`.
3. Om beroenden saknas, klicka på **Installera beroenden**. Detta kräver
   internetanslutning och installerar låsta produktionsberoenden.
4. Klicka på **Starta server**. Att välja eller ansluta en katalog startar
   inte servern automatiskt.

Programmet kommer ihåg den senast anslutna katalogen och ansluter automatiskt
till den nästa gång programmet öppnas. Första gången väljer du katalog själv.
Om anslutningen misslyckas visas ett fel; välj en annan katalog eller klicka på
**Anslut igen** för ett nytt försök. Spelservern startas fortfarande manuellt.
Programmet tar inte över en server som startats av en annan panel.
Stäng den gamla panelen kontrollerat innan du växlar mellan konsol och GUI.

## Funktioner

- **Översikt:** start, kontrollerat stopp, omstart, serverport, drifttid,
  installerad version, CPU, RAM, nätverk, datakatalog och senaste händelser.
- **Uppdateringar:** kontrollera och installera publicerade stabila GitHub
  Releases. Bevakning och automatisk installation kan ändras för sessionen.
- **Prestanda:** öppna en separat prestandaserver med testdata eller kör
  serverns tick-benchmark. Resultatet från benchmark visas i loggen.
- **Loggar:** följ de senaste 500 händelserna och filtrera text. Den fullständiga
  loggen ligger i serverns `.server-manager/manager.log`.

När fönstret stängs sparas och stoppas de servrar som programmet äger.
Vid en pågående operation hålls fönstret öppet; stäng det igen när arbetet är
klart. Ett sparfel hindrar automatisk avslutning. Programmet tvångsavslutar
inte spelservern. Ett avbrutet uppdateringsförlopp visas med återställningsläge.

Resursmätarna gäller spelserverns process. CPU visas som andel av datorns totala
logiska CPU-kapacitet, RAM som resident processminne i MB och nätverk som
inkommande/utgående kB/s för serverns HTTP- och WebSocket-anslutningar, inklusive
protokolldata men utan TCP/IP-huvuden. Andra programs trafik ingår inte.
Mätvärden hämtas via den privata processkanalen ungefär varannan sekund.
När managerfönstret minimeras eller döljs stoppas hämtningen och servern gör inga
CPU-, RAM- eller nätverksavläsningar. Endast en lätt lista över anslutna sockets
behålls. Fokus påverkar inte mätningen: den fortsätter med spelet aktivt bredvid.
När fönstret återställs tas en ny basmätning; RAM visas direkt och CPU/nätverk
efter nästa mätning. Vila räknas därför inte in i hastigheterna.
Äldre serverversioner utan mätstöd visas med ett tydligt meddelande.

Port, datakatalog, repository och nattlig omstart läses från serverns
`manager.config.json`. `VVC_DATA_DIR` har företräde. För privata GitHub-repon
används `VVC_GITHUB_TOKEN` i miljön när programmet startas. Läs
[Server Manager-guiden](SERVER_MANAGER.md) för inställningar, dataskydd och
återställning samt [releaseguiden](RELEASES.md) för publicering av spelversioner.

## Bygga programmet

Appens källkod finns i `apps/server-manager/`. Dess Electron-beroenden har en
egen `package.json` och låsfil och påverkar inte spelserverns beroenden.

Från repositoryts rot, med Node-versionen i `.nvmrc` aktiv:

```powershell
npm ci
npm --prefix apps/server-manager ci
npm run manager:desktop
```

Om npm-miljön blockerar beroendens installationsskript, hämta Electron-runtime
uttryckligen efter installationen:

```powershell
node apps/server-manager/node_modules/electron/install.js
```

Bygg Windows x64-installationsprogrammet:

```powershell
npm run manager:build
```

Bygget använder Node-runtime från `.runtime/node-v24.22.2-win-x64/`. Den ska
finnas före paketeringen, och versionen ska matcha spelets runtime. Resultat:

- `tmp/server-manager-dist/VVC-Server-Manager-0.1.3-Setup.exe`.
- `tmp/server-manager-dist/win-unpacked/VVC Server Manager.exe`, för lokal
  verifiering. Hela `win-unpacked`-mappen behövs om den varianten flyttas.

Byggverktyget laddar vid behov ned Electron och NSIS. Det publicerar inget
automatiskt. Installationsprogrammet är osignerat tills ett kodsigneringscertifikat
har konfigurerats; Windows kan därför visa SmartScreen eller okänd utgivare.
Bygget verifierar att både Node och npm finns i den paketerade applikationen.

Speluppdateringar uppdaterar den valda serverinstallationen. En ny version av
Windows-programmet distribueras separat via ett nytt installationsprogram.
Avinstallation av managern raderar inte serverkatalogen eller spelardata.

## Verifiering

```powershell
npm run test:manager
npm run test:resources
npm run test:manager-desktop
```

Desktoptestet använder Playwright mot ett riktigt Electron-fönster och en
egen temporär serverinstallation. Det provar första start utan sparad katalog,
katalogval, automatisk återanslutning, saknad katalog, start/omstart/stopp,
releaseinställningar, loggfilter, renderer-isolering, resursvärden, fortsatt
mätning utan fokus, paus vid minimering/döljning, nya basvärden vid återställning och slutsparning vid
fönsterstängning. Testet öppnar ett tillfälligt fönster och stänger det när det
är klart. Produktionsdata används inte.

För att testa den paketerade applikationen används samma test:

```powershell
$env:VVC_DESKTOP_EXE = (Resolve-Path 'tmp/server-manager-dist/win-unpacked/VVC Server Manager.exe').Path
npm run test:manager-desktop
Remove-Item Env:VVC_DESKTOP_EXE
```
