# Kaida: första spelbara versionen

Featurebranch: `feature/kaida-playable`.

Välj **Training mode → Kaida** eller skapa en match, välj **Free for All**
och därefter **Kaida**. Även lokala spelare kan välja henne i Free for All.
Team Battle behåller Cleo och Vikingen tills fighter och lagtillhörighet
separeras i hela spelet. Byte tillbaka till Team Battle rensar Kaida-valen.

## Kontroller och förmågor

Vanliga rörelse-, hopp- och drop-kontroller gäller. Tangenterna är ombindbara.

| Standard | Attack | Funktion |
|---|---|---|
| Q | Katana cut | 6–21 skada och befintliga combos |
| E | Scabbard strike | 6–21 skada och befintliga combos |
| 1 | Crescent cut | Projektil, 14–24 skada, 360 räckvidd, 6 s cooldown |
| 2 | Deflect | Parerar en frontal träff under 0,42 s; skickar projektilen tillbaka mot angriparen med dess skada och effekt; kontrar på nära håll för 12–19 skada; 9 s cooldown |
| 3 | Wind step | 190 pixlars dash; 10–14 skada på första fienden; stoppar vid plattformskanter; 3 charges som laddas var för sig på 30 s och visas på knappen |
| 4 | Falling star | Kort hopp följt av diagonal dykning; 22–34 vid kontakt eller 7–12 vid landning, plus fallhöjdsbonus; 13 s cooldown |
| 5 | Silent horizon | Synlig förberedelse i 0,9 s, sedan 460 pixlars rusning genom fiender för 54–72 skada; 30 s cooldown |

Balansjustering 2026-12-07: båda melee-attackerna, inklusive comboavslut,
får 15 % mer skada. Kaidas fem förmågor får 20 % mer skada. Multiplikatorn
läggs på den rullade grundskadan och avrundas till hela HP före befintliga
powerups, ryggträffar och kritiska träffar. Falling star lägger först till
sin fallhöjdsbonus (1 per 12 pixlar från aktivering till träff), så även den
bonusen får 20 %. Deflects närkontring förstärks; reflekterade projektiler
behåller sin ursprungliga skala utan ytterligare förstärkning vid pareringen.

Training använder sitt befintliga cooldown-tak på fem sekunder för övriga förmågor; Wind steps charges tar alltid 30 sekunder. Kritiska
träffar, ryggträffar och powerups följer spelets befintliga regler.

Förmågorna låser andra attacker medan animationen utförs. Deflect blockerar
inte områdesattacker och har återhämtning vid miss. Wind step ger ingen
osårbarhet. Stun, harpun och uppercut kan avbryta Kaidas specialattacker.
Avbruten förberedelse av Silent horizon begränsar återstående cooldown till
15 sekunder. Falling star träffar varje fiende högst en gång per användning.

Deflect skickar tillbaka yxor, Sun Fire, Crescent Cut, harpuner och Corvins
bultar. Projektilen behåller fart, laddning och träffeffekt, med ny räckvidd
från pareringen. Harpunen drar den träffade angriparen mot Kaida. Returträffar
och elimineringar räknas till Kaida och Deflect, inklusive Turning Tide.
Sköldar och en ny Deflect kan stoppa returen. Corvin behåller själva
ammunitionsresursen; bulten kan fortfarande återvända till hans magasin.

## Bilder och implementation

Källorna ligger i `source-images/kaida/animation-sheets-v1/`. Kör
`npm run sprites:kaida` för att reproducera de 34 PNG-rutorna och manifestet i
`public/assets/kaida/`. Originalarken ändras inte. Hatten är borttagen och
pixlarna skalas med nearest-neighbour. Vissa effekter ingår i källposen;
projektilet och ultimate-markeringen ritas separat av renderaren.

Kaida använder samma grundräckvidd och melee-timing som övriga fighters,
med en egen skademultiplikator i `ABILITY_TUNING.kaida`. Karaktärsspecifik
ljudproduktion och finjustering av
animationernas poser/balans återstår. Banorna har befintlig one-way-geometri;
förmågorna följer den, med världens kanter som yttergräns.

Servern bestämmer alla skador, cooldowns, rörelser och ability-poser.
Klienten visar serverns poser även vid sen anslutning. Kaida ingår i FFA:s
individuella resultat. Separat permanent Kaida-speltidsstatistik ingår inte.

## Verifiering

`npm run test:kaida` testar stridsregler samt verkligt karaktärsval, input,
sprite-laddning och byte av fighter i Training via en headless-webbläsare.
`npm test` kör även den befintliga regressionstestsviten.

Verifiering av balansändringen 2026-12-07 med Node.js 24.22.2:

- Stridstesterna verifierar båda melee-attackerna, alla comboavslut och fem
  förmågor, inklusive fallhöjd, landning, statistik, buffar och reflektion.
- Alla 174 beteendescenarier och fem avsiktliga regressionsprober passerar.
  Endast 35 scenariers skade-, HP- och sköldvärden behövde uppdateras.
- `npm test` kördes. Övriga delsviter, inklusive profil-, SQLite-, rundstatistik-,
  konto-, migrations- och admintester, passerade. Den nya Kaida-kontrollen pekade
  först på den äldre infovyn; den rättades till den aktiva instruktionsvyn.
  `node test/browser-kaida.mjs` passerade därefter med skadevärden, samtliga
  sju attacker, FFA och Training. Det överhoppade smoke-testet kördes separat
  mot en isolerad tillfällig server och passerade. `git diff --check` är grönt.
- Inga återstående verifieringspunkter för denna avgränsade balansändring.
  Ingen lagrings- eller schemaändring, migration, driftsättning eller
  produktionsomstart ingår. Produktionsdata har inte ändrats.
