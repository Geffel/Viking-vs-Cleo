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
| Q | Katana cut | Vanlig närstrid och befintliga combos |
| E | Scabbard strike | Alternativ närstrid och befintliga combos |
| 1 | Crescent cut | Projektil, 12–20 skada, 360 räckvidd, 6 s cooldown |
| 2 | Deflect | Parerar en frontal närstrids-/projektilträff under 0,42 s; kontrar på nära håll för 10–16 skada; 9 s cooldown |
| 3 | Wind step | 190 pixlars dash; 8–12 skada på första fienden; stoppar vid plattformskanter; 3 charges som laddas var för sig på 30 s och visas på knappen |
| 4 | Falling star | Kort hopp följt av diagonal dykning; 18–28 vid kontakt eller 6–10 vid landning, plus 1 skada per 12 pixlar fallhöjd från aktivering till träff; 13 s cooldown |
| 5 | Silent horizon | Synlig förberedelse i 0,9 s, sedan 460 pixlars rusning genom fiender för 45–60 skada; 60 s cooldown |

Training använder sitt befintliga cooldown-tak på fem sekunder för övriga förmågor; Wind steps charges tar alltid 30 sekunder. Kritiska
träffar, ryggträffar och powerups följer spelets befintliga regler.

Förmågorna låser andra attacker medan animationen utförs. Deflect blockerar
inte områdesattacker och har återhämtning vid miss. Wind step ger ingen
osårbarhet. Stun, harpun och uppercut kan avbryta Kaidas specialattacker.
Avbruten förberedelse av Silent horizon begränsar återstående cooldown till
15 sekunder. Falling star träffar varje fiende högst en gång per användning.

## Bilder och implementation

Källorna ligger i `source-images/kaida/animation-sheets-v1/`. Kör
`npm run sprites:kaida` för att reproducera de 34 PNG-rutorna och manifestet i
`public/assets/kaida/`. Originalarken ändras inte. Hatten är borttagen och
pixlarna skalas med nearest-neighbour. Vissa effekter ingår i källposen;
projektilet och ultimate-markeringen ritas separat av renderaren.

Första versionen använder samma grundskada/räckvidd för båda melee-attackerna
som övriga fighters. Karaktärsspecifik ljudproduktion och finjustering av
animationernas poser/balans återstår. Banorna har befintlig one-way-geometri;
förmågorna följer den, med världens kanter som yttergräns.

Servern bestämmer alla skador, cooldowns, rörelser och ability-poser.
Klienten visar serverns poser även vid sen anslutning. Kaida ingår i FFA:s
individuella resultat. Separat permanent Kaida-speltidsstatistik ingår inte.

## Verifiering

`npm run test:kaida` testar stridsregler samt verkligt karaktärsval, input,
sprite-laddning och byte av fighter i Training via en headless-webbläsare.
`npm test` kör även den befintliga regressionstestsviten.
