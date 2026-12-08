# Server Manager och GitHub-uppdateringar

För det grafiska Windows-programmet, se [Desktop Manager](DESKTOP_MANAGER.md).
Det använder samma backend och dataskydd som konsolpanelen nedan.

`Manager.bat` öppnar konsolpanelen. `Start.bat` öppnar samma panel och startar
spelservern. Första gången installeras spelets privata Node-runtime och låsta
beroenden. Releasepaket kan installeras och uppdateras utan Git på serverdatorn.
Windows PowerShell används för ZIP-filer. Git behövs på utvecklardatorn för
paketbygge och vid övergång från en gammal Git-installation.
Panelen fungerar lokalt på serverdatorn; den öppnar ingen administrationsport.

## Kommandon

| Kommando | Funktion |
| --- | --- |
| `start` | Starta servern och kontrollera att HTTP och processkanalen fungerar. |
| `stop` | Stäng anslutningar, spara pågående statistik och stäng databasen. Panelen fortsätter köra. |
| `restart` | Kontrollerad nedstängning och ny start. |
| `status` | Visa PID, port, datakatalog, bevakning och eventuell avbruten uppdatering. |
| `check` | Jämför installerad version med senaste stabila GitHub Release. |
| `update` | Hämta, förbered, säkerhetskopiera och installera den nya versionen. |
| `watch on` / `watch off` | Aktivera eller pausa GitHub-bevakningen. |
| `auto on` / `auto off` | Aktivera eller avaktivera automatisk installation under denna panelsession. |
| `perf` / `perf-stop` | Öppna eller stoppa en separat prestandaserver på en ledig lokal port med egen testdata. |
| `benchmark` | Kör tickmätning med temporära profiler och visa resultatet. |
| `logs` | Visa de senaste 50 loggraderna. |
| `recover` | Återställ kod och beroenden efter en avbruten patch före aktivering. |
| `shutdown` / `quit` / `exit` | Spara, stoppa båda servrarna och avsluta panelen. |
| `help` | Visa kommandolistan. |

`PerformanceTest.bat` öppnar panelen och den separata prestandaservern. Om en
panel redan kör används `perf` i den. Prestandatestet delar datorns CPU/GPU med
spelservern, så kör det under ett lämpligt testfönster.

## GitHub-kopplingen

Standardkällan är `https://github.com/Geffel/Viking-vs-Cleo`. Panelen kontrollerar
GitHubs API för **senaste publicerade stabila release** var femte minut.
Pushar, mergar och Git-taggar utan publicerad release utlöser ingen uppdatering.
Drafts och prereleases ignoreras. Taggar ska heta `vMAJOR.MINOR.PATCH`, till
exempel `v0.1.0`, `v0.2.0` och `v1.0.0`. Bara högre versionsnummer installeras;
en äldre release markerad som Latest nedgraderar inte en befintlig release.
Återanvänd aldrig versionsnummer. Inställningen `branch` används inte längre.

Releasen måste ha två uppladdade bilagor: `vvc-server-windows.zip` och
`vvc-server-windows.zip.sha256`. GitHubs automatiska **Source code**-arkiv
används inte. ZIP-paketet innehåller `release.json` med version, commit och
SHA-256 för programfilerna. [Bygg- och publiceringsguide](RELEASES.md).

Bevakningen är på från start. Automatisk installation är **av** från start.
`check` gör en omedelbar kontroll och `update` installerar manuellt. `auto on`
ger panelen tillåtelse att installera vid nästa bevakningskontroll. Det gäller
bara medan panelen kör. För privata repositories sätts miljövariabeln
`VVC_GITHUB_TOKEN` innan panelen startas. Token behöver läsbehörigheten
**Contents: read** för det aktuella repositoryt. Lägg inte token i config,
Git eller releasepaketet. Publika repositories fungerar utan token.
API-fel och åtkomstfel rapporteras som fel; de räknas inte som "aktuell version".

Kopiera [manager.config.example.json](../../manager.config.example.json) till
`manager.config.json` för lokala inställningar:

```json
{
  "repository": "https://github.com/Geffel/Viking-vs-Cleo",
  "port": 3000,
  "dataDir": "data",
  "pollSeconds": 300,
  "autoUpdate": false,
  "autoRestart": true,
  "nightlyRestart": "02:00"
}
```

`VVC_DATA_DIR` har företräde framför `dataDir`. En relativ datakatalog räknas
från installationens rot. `nightlyRestart: null` stänger av nattlig omstart;
annars används datorns lokala tid. Efter en oväntad krasch försöker panelen
starta om, med en gräns på tre försök fram till nästa manuella start/restart.
Manuellt stopp och misslyckad uppdatering utlöser ingen automatisk omstart.
Ett fel under installation pausar automatisk patchning för panelsessionen.

Skrivbordspanelen kan ändra `nightlyRestart` under **Schemalagd omstart**;
ändringen sparas i `manager.config.json`. När servern är igång skickas
varningar i varje aktiv matchlobby/spelchatt 10, 5 och 1 minut före omstarten.

## Installation och dataskydd

Packa upp det byggda releasepaketet i en separat serverkatalog och öppna
`Manager.bat` eller `Start.bat`. `release.json` etablerar installerad version
utan `.git`. Lokalt ändrade programfiler blockerar uppdateringen. En ny
releasefil får heller inte skriva över en befintlig lokal, oförvaltad fil.
Efter första patchen används `.server-manager/installed.json` som manifest
för installerade filers SHA-256, release-tagg, release-id och commit.

En äldre installation med ett rent Git-checkout kan också migreras. Den måste
först ha den nya managerkoden. Då används HEAD som ursprunglig filförteckning;
lokalt ändrade spårade filer blockerar första patchen. Git-checkoutens HEAD flyttas inte;
`status`/`check` och manifestet är driftsinstallationens versionskälla. Blanda
inte uppdateraren med `git pull` i samma installation.

Vid övergång från Git kontrollerar GitHubs compare-API att releasecommitten
är samma commit eller en fortsättning på den installerade. En äldre eller
avvikande kodlinje avvisas innan servern stoppas. Den lokala committen behöver
därför finnas på GitHub. För ett avsiktligt byte till annan kodlinje används
en separat installation och kontrollerad överföring av data.

Uppdateringsflödet:

1. Hämta den publicerade releasens paket och checksumma. Verifiera SHA-256,
   storlek och GitHubs egen digest när den finns. Packa upp till en separat
   stagingkatalog. Kontrollera filvägar, filtyper, versionsmanifest,
   Node-version och lokala ändringar. Trasiga eller ofullständiga paket stoppar
   här, medan den befintliga servern fortfarande kör.
2. Installera produktionsberoenden från den nya låsfilen med
   `npm ci --omit=dev --ignore-scripts`. Prova starten med tom testdata.
3. Be den egna serverprocessen stänga ned via IPC. Vänta på bekräftad sparning
   och processavslut. Vid timeout eller sparfel avbryts patchen.
4. Kopiera hela datakatalogen, även externa `VVC_DATA_DIR`, och verifiera varje
   fil med SHA-256. Prova kandidaten mot ytterligare en kopia av dessa data,
   så att även befintlig databas och eventuella migreringar kontrolleras.
5. Säkerhetskopiera ändrade kodfiler. Skriv en transaktionsjournal. Ersätt
   ändrade filer, ta bort tidigare förvaltade filer som saknas i den nya releasen och
   byt beroendekatalog. Varje kodfil ersätts via temporär fil och rename.
6. Starta och kontrollera servern om den körde före uppdateringen. En tidigare
   stoppad server lämnas stoppad. Spara det nya versionsmanifestet.

`data/`, den konfigurerade datakatalogen, `.env*`, `manager.config.json`,
`logs/`, `.runtime/`, `.git/` och `.server-manager/` installeras eller raderas
aldrig som releasefiler. `node_modules/` hanteras separat som beroenden.
Uppdateraren följer inte symlänkar eller Windows-junctions vid filpatchning
eller databackup. Kontrollkanalen är privat mellan panelen och dess barnprocess;
ingen HTTP-endpoint kan stänga servern.

Vid nedstängning stoppas nya HTTP/WebSocket-anrop och spellooparna. Spelarnas
anslutningar stängs med WebSocket-kod 1012, statistik slutregistreras och både
profil- och kontolager stängs. Panelen tvångsavslutar inte spelservern vid
timeout. En pågående match avbryts; denna version väntar inte till rundans slut
och skickar ingen nedräkning före underhåll.

## Backup, fel och återställning

Logg: `.server-manager/manager.log`. Kod-, beroende- och databackuper finns i
`.server-manager/backup-*`. Hämtade kandidater och provdatabaser behålls också
för felsökning. Ingen automatisk gallring finns ännu; planera diskutrymme och
kopiera viktiga databackuper till en separat disk. Säkerhetskopiorna innehåller
kontodata och ska skyddas med samma filrättigheter som originalet.

Fel före aktivering återställer kod och beroenden automatiskt och startar den
tidigare servern när det är säkert. Om processen eller datorn avbryts mitt i
patchningen blockerar journalen vanlig start/uppdatering. Kör `status` och
sedan `recover` för att återställa en patch som avbröts före aktivering.
Även misslyckad slutsparning lämnar en blockerande journal (`stopping`).
Undersök sparfelet och bekräfta att servern är stoppad innan `recover` körs;
i det skedet har inga programfiler ändrats och ingen databackup garanterats.

**Om aktivering redan påbörjats görs ingen automatisk databasåterställning.**
Den nya koden kan ha migrerat databasen. Servern hålls stoppad och `recover`
kräver manuell granskning i detta fall:

1. Bekräfta att samtliga processer som använder datakatalogen är avslutade.
2. Bevara både aktuell datakatalog och transaktionens backup på säkert ställe.
3. Undersök startfelet och journalen `.server-manager/transaction.json`.
   Välj en kompatibel kodversion och kontrollera databasen mot den på en kopia.
4. Återställ vid behov kod från `backup-*/code` och beroenden från
   `backup-*/node_modules`. Journalens `changes` listar berörda filer;
   nya filer som saknas i `state.files` hör inte till den gamla versionen.
5. Återställ data endast som ett uttryckligt driftbeslut. Återställning från
   backup kan förlora skrivningar som skett efter backupen. Kopiera inte
   SQLite-filer över en körande databas.
6. När installationen verifierats, spara rätt manifest från journalens
   `state` (tidigare version) eller `next` (ny version) som `installed.json`,
   arkivera journalen och ta bort `transaction.json`. Öppna panelen och starta.

Ett befintligt managerlås blockerar en andra panel. Efter en krasch kan ett
inaktivt lås tas bort med `powershell -File .\ServerManager.ps1 -Unlock`;
kommandot kontrollerar registrerade process-id:n och vägrar om någon lever.
Panelen tar inte över en server som startats av en annan manager/service.

## Begränsningar och första införandet

Den här koden måste först finnas i serverinstallationen och ingå i en
publicerad release för nya installationer. Den gamla PowerShell-managern kan inte använda den
nya processkanalen. Planera ett första manuellt införande enligt
[live-patch-checklistan](LIVE_PATCH_CHECKLIST.md); stoppa den gamla processen
innan den nya panelen öppnas.

Runtime-byte och uppdateringar som kräver npm-installationsskript hanteras
manuellt. Managerkoden som redan är laddad uppdateras vid nästa panelstart.
Databasuppgraderingar bör alltid granskas före automatisk installation.

## Verifiering

Kör `npm run test:manager` med Node-versionen i `.nvmrc`. Testerna använder
egna Git-repositories, byggda ZIP-paket, simulerade GitHub API-svar, temporära
datakataloger och lediga testportar. De täcker versionsjämförelse, utebliven
release, drafts/prereleases, API-fel, checksummor, installation utan Git,
skyddade filer, extern data, lokala ändringar, filkollisioner, backup efter
slutsparning, avbruten patch, återställning samt misslyckad sparning,
dataprovning och start. En riktig server verifierar IPC, WebSocket-stängning,
statistiksparning, SQLite-integritet, inloggning efter restart och separat
prestandaserver. Gruppen ingår också i `npm test`.
