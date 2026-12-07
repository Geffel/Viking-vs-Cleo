# Corvin: runskytten

> Status: Implementerad i en separat Corvin-modul. Se
> [implementation och verifiering](../../docs/development/CORVIN_IMPLEMENTATION.md).
>
> Datum: 29 november 2026.
>
> Fighter-ID: `corvin`. Implementation verifierad 4 december 2026.

Corvin är en manlig distansfighter som använder fem fysiska runbultar. Varje
avfyrad bult blir kvar i världen eller i motståndaren tills Corvin kallar
tillbaka den. Returvägen kan skada fiender. Spelstilen handlar därför om att
skapa bra linjer från flera positioner, förflytta sig och sedan få bultarna att
korsa motståndarna på vägen hem.

Han är inte en traditionell skytt med obegränsad ammunition. En spelare som
skjuter alla fem bultar utan en plan blir tillfälligt ofarlig på distans. En
spelare som placerar dem med avsikt kan däremot hota från två håll samtidigt.

![Konceptbild av Corvin med trekamrat runarmborst](../../source-images/concepts/corvin/corvin-rune-marksman-concept-v1.png)

Konceptbild:
[Corvin runskytt version 1](../../source-images/concepts/corvin/corvin-rune-marksman-concept-v1.png).

Godkänd pixelvariant:
[Corvin pixel version 1](../../source-images/concepts/corvin/corvin-rune-marksman-pixel-v1.png).

## Designmål

- Ge spelet sin första renodlade distansspecialist.
- Skapa en ny resursloop där ammunitionen finns fysiskt ute på arenan.
- Belöna positionering, framförhållning och linjegeometri i stället för
  snabbaste möjliga knappsekvens.
- Vara begriplig med spelets befintliga rörelseknappar och fem
  förmågeknappar. Ingen muspekare eller separat sikteskontroll krävs.
- Fungera i Team Battle, Free for All, Shared Screen och Training utan olika
  grundregler.
- Behålla tydlig motspelsinformation: alla farliga bultar och returvägar ska
  kunna läsas innan de träffar.

## Plats i rollistan

| Fighter | Primär identitet | Hur Corvin skiljer sig |
|---|---|---|
| Cleo | Kontroll, skydd och laddad burst | Corvin saknar sköld och säker blink; hans hot måste först placeras ut |
| Viking | Närstridsbruiser, pull och knockback | Corvin vill skapa avstånd och har låg omedelbar kontroll |
| Kaida | Mobil duellant, parering och dyk | Corvins förflyttning kräver en redan placerad bult |
| Diora | Länkbaserad healing och buffar | Corvin ger ingen sustain och riktar allt offensivt genom projektilgeometri |
| Myrk, vilande koncept | Tank och fast zonkontroll | Corvins hot flyttar med bultarna och han kan inte hålla en yta defensivt |

Den unika spelstilen sammanfattas som **skjut ut, byt vinkel, kalla hem**.

## Roll och grundvärden

- Roll: distansspecialist och positionsduellant
- Svårighetsgrad: 4/5
- Skada: 4/5
- Försvar: 1/5
- Mobilitet: 3/5, men endast efter förberedelse
- Kontroll: 2/5
- Räckvidd: 5/5
- Hälsa: spelets normala 300 HP
- Rörelse, hopp, tyngdkraft och kroppsstorlek: spelets normala värden
- Passiv skadereduktion, extra crit eller extra knockback: ingen

Corvin ska vara sårbar när en motståndare väl kommer nära. Hans räddning är
att ha planerat en Boltstep, inte att tåla skada eller trycka på en fristående
flyktknapp.

## Kärnmekanik: Five-bolt Chamber

Armborstets kammare innehåller **fem runbultar**. HUD och vapnets fem ritade
cyanrunor visar samma resurs.

Varje bult befinner sig i exakt ett av följande lägen:

1. **Loaded** – kan avfyras.
2. **Lodged** – sitter på marken eller i en levande fiende.
3. **Returning** – färdas tillbaka till Corvin.

Quick Shot, Viper Bolt och Threading Shot förbrukar en laddad bult. En attack som behöver
en bult avvisas utan cooldown om magasinet är tomt.

En utplacerad bult återvänder automatiskt och ofarligt efter **7,5 sekunder**.
Den automatiska returen finns för att Corvin aldrig ska bli permanent låst
utan ammunition. Endast Rune Recall och Constellation Break gör returvägen
skadlig.

På död, fighterbyte, rondslut eller frånkoppling tas ägda bultar och deras
effekter bort. Corvin respawnar alltid med fem laddade bultar. Bultar kopplas
till spelar-ID, inte bara fighter-ID, så flera Corvin kan delta samtidigt.

## Kontroller och attacker

De engelska namnen nedan är den föreslagna UI-texten.

| Standard | ID | Namn | Funktion | Cooldown |
|---|---|---|---|---:|
| Q | `basicBolt` | Quick Shot | Snabbt vanligt skott; räknas i combos på närstridsavstånd | Gemensam Q/E, 0,25 s |
| E | `leverHook` | Lever Hook | Krokande slag med laddspaken | Gemensam melee, 0,25 s |
| 1 | `quickBolt` | Viper Bolt | Omedelbar bult med slow | 1,25 s |
| 2 | `threadingShot` | Threading Shot | Omedelbar bult som går genom upp till två fiender | 7 s |
| 3 | `runeRecall` | Rune Recall | Kallar hem alla utplacerade bultar med skadliga returvägar | 4,5 s |
| 4 | `boltstep` | Boltstep | Flyttar Corvin till den senast placerade giltiga bulten | 11 s |
| 5 | `constellationBreak` | Constellation Break | Åttabultsfas, 30 % snabbare rörelse och genomträngande slutretur | 60 s |

### Q – Quick Shot

Corvin skjuter direkt en laddad runbult med 868 pixlars räckvidd och 5–9 skada.
Skottet delar 0,25 sekunders cooldown med E. Det ger ingen Viper-slow.
Träffar skottet ett mål inom den vanliga närstridsytan från skottets startpunkt
räknas det som Q i en vanlig combo. Ett skott på distans påverkar inte
combo-kedjan. Ett missat eller blockerat närskott bryter kedjan.

### E – Lever Hook

Corvin sveper den krokformade laddspaken från låg till hög vinkel. Även denna
attack använder spelets vanliga melee-regler. Kroken är visuell och drar inte
fienden; Vikingens harpun ska förbli ensam om en omedelbar pull.

En Q-träff från närstridsavstånd och E ingår i det befintliga combo-systemet.
Combo-finishers får egna poser, men inga Corvin-specifika multiplikatorer eller
följdeffekter.

## Förmågor

### 1 – Viper Bolt

Corvin avfyrar en snabb bult rakt i den riktning han tittar.

- Förbrukar en laddad bult.
- Aktivering: **omedelbar**, utan upptakt.
- Räckvidd: **868 pixlar**.
- Projektiltid till maxräckvidd: cirka **0,63 sekunder**.
- Skada: **14–18**.
- Knockback: cirka **120 pixlar** bakåt, visuellt ungefär **3 meter**, över
  **0,25 sekunder** med mjuk inbromsning (`knockbackX: 16`, `knockbackY: -1`).
  Rörelseknappar och slow bromsar inte bort knuffen. Arenakanten begränsar
  sträckan; en ny knuff, pull, Blink eller dash/charge kan ersätta den.
- Vid träff på en fiende sänks målets rörelsefart med **40 % i 5 sekunder**
  (`speedMul: 0.6`). En ny Viper Bolt-träff förlänger effekten till 5 sekunder
  från den senaste träffen; slow-effekter staplas inte.
- Stannar vid första fiende eller solida terrängyta.
- Vid fiendeträff sitter bulten kvar i målet och följer dess auktoritativa
  position tills den återvänder eller målet dör.
- Vid miss faller den till närmaste markyta under slutpunkten.

Om bultens bärare dör faller bulten till marken vid dödspositionen och förblir giltig för
Recall och Boltstep. Den ger aldrig fortlöpande skada medan den sitter fast.

### 2 – Threading Shot

Corvin överladdar en bult och skjuter den rakt genom en rad av fiender.

- Förbrukar en laddad bult.
- Aktivering: **omedelbar**, utan upptakt.
- Räckvidd: **1 064 pixlar**.
- Projektiltid till maxräckvidd: cirka **0,84 sekunder**.
- Utseende: cirka en tredjedel större bult under flykten, ett bredare cyanvitt
  energispår samt tydligare mynningsblixt och cyan träffeffekt.
- Träffar högst två olika fiender.
- Skada: **11–15 per träffad fiende**.
- Samma fiende kan bara träffas en gång av skottet.
- Bulten faller till marken vid första solida terrängytan eller maxräckvidden.
- Ingen knockback; poängen är att skapa en lång, användbar returlinje.

Threading Shot går genom spelare men inte genom Cleos Power Shield eller
världsgeometri. En blockerad bult stannar vid blockeringspunkten och kan
fortfarande kallas hem.

### 3 – Rune Recall

Corvin slår till siktesarmbandet. Alla hans utplacerade bultar återvänder i
raka linjer från sina aktuella positioner.

- Kräver minst en `Lodged`-bult; annars avvisas kastet utan cooldown.
- Aktivering: **0,18 sekunders** tydlig armgest och ljudvarning.
- Returbultarna går genom terräng men kolliderar med fiender och skydd.
- Recall har ingen räckviddsgräns; alla egna utplacerade bultar kan kallas hem.
- Skada: **8–11 per bult**.
- Varje bult kan träffa varje fiende högst en gång.
- En fiende som bär en bult tar **5 skada** när bulten lossnar. Detta ersätter,
  och staplas inte med, den bultens vanliga returträff på samma fiende.
- Ingen crit, backstab, stun eller knockback på returskadan.
- En bult som når Corvin blir omedelbart `Loaded`.

Det möjliga grundtaket mot ett och samma mål är 55 skada från fem bra
returlinjer. Motståndaren kan minska det genom att byta plattform, gå runt
Corvin eller blockera en bult.

Cooldown börjar vid lyckad aktivering, inte när sista bulten kommer hem. Ett
nytt Recall kan inte aktiveras medan en tidigare returbult fortfarande färdas.

### 4 – Boltstep

Corvin löser upp sig i cyan runenergi och byggs upp intill en utplacerad bult.
Detta är hans enda specialförflyttning.

- Väljer den **senast placerade** giltiga bulten inom **1 560 pixlar**.
- Den valda bulten markeras för Corvin redan innan knappen trycks.
- Teleporten sker efter **0,22 sekunders** upptakt.
- Corvin placeras på närmaste fria ståyta inom 48 pixlar från bulten.
- Om ingen säker punkt finns avvisas kastet utan cooldown.
- Den använda bulten återförs direkt till magasinet och gör ingen returskada.
- Om bulten sitter i en levande fiende tar bäraren **6 lossningsskada** och
  Corvin placeras på den sida av målet som vetter mot bultens ursprungliga
  skjutriktning, förutsatt att positionen är fri.
- Boltstep ger ingen osårbarhet, rensar inga statusar och bryter inte stun,
  harpun, Panacea-länk eller pågående knockback.

Boltstep får passera terräng, precis som Cleos Blink, men kräver ett tidigare
skott och förbrukar den utplacerade bulten. Det gör flykten läsbar och möjlig
att förebygga.

### 5 – Constellation Break

Corvin öppnar armborstets runkammare och skapar tre tillfälliga spektralbultar.
Ultin förstärker kärnloopen i stället för att ersätta den.

#### Aktivering

- Alla fysiska bultar snappar först tillbaka ofarligt och magasinet fylls.
- Tre spektralbultar läggs till, så Corvin har **åtta skott** totalt.
- Aktiveringslås: **0,35 sekunder**.
- Fasen varar i **7 sekunder**.
- Rörelsehastigheten ökar med **30 %** under fasen.
- Quick Shot, Viper Bolt och Threading Shot använder de åtta bultarna med sina vanliga
  skador och cooldowns.
- Rune Recall är låst under fasen. Boltstep kan användas och offrar då en av
  de möjliga slutlinjerna.

#### Break

Efter minst 0,8 sekunder kan knapp 5 tryckas igen för att avsluta fasen. Om
spelaren inte gör det utlöses Break automatiskt när tiden tar slut.

- Alla utplacerade fysiska och spektrala bultar får en **0,25 sekunders** stark
  cyan varning och återvänder samtidigt.
- Skada: **10–14 per returträff**.
- Varje bult går genom alla fiender på returvägen och varje fiende kan träffas
  av alla bultarna. Samma bult kan bara träffa samma fiende en gång.
- För varje fiende en bult passerat minskar den bultens följande träffskada
  med **30 %**: 100 %, 70 %, 49 % och så vidare.
- Break kan inte göra crit eller backstab och ger ingen knockback.
- Efter Break är de fem fysiska bultarna laddade och spektralbultarna upplöses.

Stun avbryter inte själva sjusekundersfasen men hindrar Corvin från att skjuta
medan han är bedövad. Om Corvin dör upphör fasen utan Break-skada. Det förhindrar
en svårläst eliminering efter hans död.

## Spelloop

1. Skjut vanliga Q-skott och placera en Viper Bolt i en fiende eller bakom striden.
2. Använd Threading Shot när två motståndare står på samma höjd.
3. Byt plattform eller sida så att bultarna och Corvin bildar korsande linjer.
4. Använd Rune Recall när fienden hamnar mellan ankaren och Corvin.
5. Behåll gärna en bult som reträttpunkt för Boltstep i stället för att alltid
   maximera Recall-skadan.
6. Under Constellation Break: sprid bultarna, tvinga fram rörelse och välj
   manuellt Break när flera riktigt bra linjer finns. Fler skott är inte
   automatiskt bättre än bättre vinklar.

Det centrala beslutet är alltså **skada nu, returskada senare eller säker
förflyttning**. Samma begränsade bultar används till alla tre.

## Motspel

- Pressa Corvin när magasinet är tomt; hans melee är normal och han saknar
  defensiv bonus.
- Byt vertikal nivå. Alla utgående skott är horisontella.
- Läs de cyan bultmarkörerna och undvik linjen mellan dem och Corvin när
  Recall är redo.
- Tvinga fram Boltstep tidigt. Den senast placerade bulten visar vart Corvin
  kan ta vägen.
- Power Shield, Deflect och andra giltiga skydd kan neka returskadan, även om
  själva bulten fortsätter hem.
- Under Constellation Break lyser kammaren starkt och en särskild ljudloop
  spelas. Stun och knockback minskar hur många linjer Corvin hinner skapa.

Corvin ska aldrig få ett osynligt hitscan-skott. Både ut- och returresan har
projektiltid och tydliga spår.

## Interaktioner och kantfall

### Lag och mål

- Utgående och återvändande bultar passerar allierade utan skada eller
  resursförbrukning.
- I FFA räknas alla andra levande profiler som fiender.
- Två Corvin kan inte använda, återkalla eller teleportera till varandras
  bultar.
- En fighter som byter lag eller fighter under Training får alla gamla bultar
  rensade innan respawn.

### Skydd och avvärjning

- Spawn protection nekar skada men bulten får stanna vid målet eller
  blockeringspunkten.
- Cleos Power Shield blockerar en utgående eller återvändande bults skada och
  förbrukar en sköldladdning. Bulten fortsätter hem vid Recall.
- Kaidas Deflect kan avvärja en bult under pareringsfönstret. Bultens ägarskap
  som ammunition byts inte; bulten skickas tillbaka mot angriparen och dess
  skada och träffeffekt tillskrivs Kaida och Deflect. Det gäller även Recall,
  lossningsskada och Break. Bulten kan sedan laddas om hos sin ursprungliga ägare.
- Dioras barriär absorberar skada genom det vanliga skadesystemet.
- Areaattacker förstör inte bultar. Bara ägarens livscykel eller timers flyttar
  dem mellan resurstillstånden.

### Skademodifierare

- Utgående Viper Bolt och Threading Shot följer spelets vanliga crit,
  backstab, mushrooms och powerup-regler.
- Rune Recall, lossningsskada och Break kan inte critta eller få
  backstab-multiplikator. Generella aktiva skadebuffar får däremot påverka dem.
- Varje faktisk skadeträff skickar ett generiskt ability-hit-event med rätt
  ability-ID. Flerskott får inte räknas som en enda träff i statistiken.
- En eliminering tillskrivs den Corvin som äger bulten, även om bulten
  avfyrades före en teleport eller retur. Efter Deflect tillskrivs den i
  stället den fighter som senast avvärjde bulten.

### Avbrott och livscykel

- Stun och pull avbryter upptakten för Recall och Boltstep innan returen eller
  förflyttningen skapats. Viper Bolt och Threading Shot saknar upptakt men kan
  inte aktiveras medan Corvin är stunned eller dragen.
- Ett avbrutet kast får **35 procent av förmågans ordinarie cooldown**, avrundat
  till närmaste 50 ms. Ingen ammunition förbrukas.
- Redan avfyrade och återvändande bultar fortsätter efter att Corvin blir
  stunned, men rensas vid hans död.
- Sen anslutning och reconnect måste få bultarnas aktuella tillstånd i första
  snapshoten; klienten får inte återskapa dem från lokala timers.

## Visuell design

### Silhuett och kropp

Corvin är en mänsklig man omkring 38 år med smidig, atletisk kroppsbyggnad.
Han har kort mörkt hår med grå tinningar, kort välskött skägg och ett lugnt,
observerande uttryck. Kroppen ska kännas tränad för precision och vandring,
inte som Vikingens tunga styrkesilhuett.

Den stora horisontella armborstprofilen gör honom omedelbart läsbar. Vapnet
hålls med båda händerna i idle, löpning och skott. Vänster underarm har ett
förstärkt siktesarmband som används för Recall-gesten.

### Kläder och palett

- Kort asymmetrisk rock i oxiderat blågrönt, utan lång mantel eller lösa
  rockskört.
- Mörk undertröja, kroppsnära kolgrå byxor och robusta mörka stövlar.
- Åldrad mässing på spännen, runkammare och vapnets förstärkningar.
- En kort vinröd halsduk som sitter nära halsen och inte blir en separat lång
  animationsdel.
- Inga huvor, hjälmar, axelplymer eller extra vapen.

| Funktion | Färg |
|---|---|
| Kolgrå bas | `#29313A` |
| Oxiderat blågrönt | `#2B6F70` |
| Åldrad mässing | `#C99B45` |
| Runenergi | `#6FF4E8` |
| Halsduk/accent | `#8F3F52` |

Teamfärg används endast som en smal yttre kontur på siktesarmbandet och
bultarnas ägarmarkör. Runenergin förblir cyan så att förmågetypen känns igen.

### Armborst och låst kontinuitet

Armborstet är ett fantasiarmborst, inte ett gevär. Silhuetten måste alltid visa
båge, sträng, kort trästock och den krokade laddspaken. En cylindrisk
runkammare visar fem ritade cyan symboler i normalläget. Källspriten har tre
äldre symboler som maskas innan de fem aktuella tillståndsmarkörerna ritas.

Alla källsprites produceras vända åt höger. Vänstervända spelbilder skapas
genom att hela spriten speglas. Händernas placering, kammarens sida och
siktesarmbandet får därför inte ritas om separat för vänstervy.

Under Constellation Break ska tre spektralbultar visas som separata
effektobjekt runt kammaren; vapnets fysiska modell ska inte plötsligt få åtta
permanenta fack.

## Effekter och läsbarhet

- Fysisk bult: mörk kärna, mässingsspets och en cyan rombformad svansruna.
- Viper Bolt: grön venom-beläggning på spetsen och ett kort grönt spår med
  några små partiklar under utresan och efter Deflect. Svansrunan är fortsatt
  cyan. Ikonen visar samma gröna spets och gröna fartstreck.
- Viper-träff: målet får en svag grön ton, en diskret streckad grön fotring
  och några stigande gröna partiklar medan Viper-slowen varar. Effekten tonar
  bort mot slutet. Detta är visuell markering, utan extra giftskada.
- Allierad Corvin-bult: dämpad cyan med en liten lagfärgad ring.
- Fientlig bult: cyan kärna plus rödbruten taggig yttermarkör; information får
  inte kommuniceras enbart med färg.
- Vald Boltstep-bult: dubbel roterande romb endast för ägaren.
- Recall redo: ägaren ser tunna, högst 20 procent opaka streck från bultarna
  mot Corvin. Motståndare ser inte permanenta linjer, bara bultarnas riktning.
- Rune Recall: 0,18 sekunders sammandragning av bultens svansruna före rörelse.
- Break: större sexuddig varningsform och 0,25 sekunders ljud/ljusvarning.
- Auto-return: smal, mjuk linje utan skadans skarpa kärna.
- Boltstep: Corvin löses upp i tre horisontella runsegment och byggs upp i
  omvänd ordning. Ingen helskärmsblixt.

Effekterna ska förbli läsbara när fyra lokala spelare använder samma skärm.
Ägarmarkören är därför viktigare än stora partikelsvärmar.

## HUD och information

- Fem romber ovanför förmågeraden visar de fysiska bultarna.
- Fylld romb = Loaded, kontur = Lodged, animerad pil = Returning.
- Under ultin visas tre mindre, stjärnformade spektralmarkörer bredvid dem.
- Quick Shot, Viper Bolt och Threading Shot blir visuellt otillgängliga vid noll laddade
  bultar men visar sin ordinarie cooldown separat.
- Rune Recall visar antalet möjliga returlinjer, exempelvis `RECALL ×2`.
- Boltstep-ikonen visar ett litet ankare när en säker destination finns och ett
  kryss när den senast placerade bulten saknar säker position.
- Ultins återstående fas visas som en ring runt förmåga 5.

Lobby- och infosidetext:

> Fire five reusable rune bolts with Q, 1 or 2. At close range, Q and E form
> combos. Reposition, then call your bolts home through enemies.

## Animationer

### Kroppsanimationer

| Animation | Minsta innehåll |
|---|---|
| Idle | Stabil tvåhandsfattning, svag cyan kammarpuls |
| Run | Vapnet nära kroppen, inga handbyten |
| Jump / fall | Separata tydliga silhuetter med vapnet framför kroppen |
| Quick Shot | Delad avfyrningspose med kort återhämtning |
| Lever Hook | Lågt till högt kroksvep |
| Shared combo finishers | Crusher, Flurry, Skyfall och Executioner |
| Fire | Delad grundpose för Quick Shot, Viper Bolt och Threading Shot |
| Recall | Vänster siktesarmband slås mot vapnets kammare |
| Boltstep out / in | Två korta poser som effekten kan läggas över |
| Ultimate activate | Kammaren öppnas, tre spektralbultar frigörs |
| Ultimate Break | Vapnet lyfts och vänsterhanden sluts |
| Hurt / stun | Armborstet behålls i händerna |
| KO | Vapnet följer kroppen och blir inte ett separat pickup-objekt |
| Victory | En återvändande bult fångas i kammaren |

Fire-posen får återanvändas mellan förmåga 1 och 2. Projektil, lodgement,
returspår, Boltstep-segment och ultbultar ska vara separata effektlager.

### Föreslagen assetstruktur

```text
public/assets/corvin/
  manifest.json
  movement/
  melee/
  abilities/
  effects/
  icons/
  audio/
```

Manifestet behöver minst idle, run, jump, fall, en melee, en avfyrningspose, fyra combo-finishers,
fire, recall, boltstep-out, boltstep-in, ultimate-activate, ultimate-break,
hurt, stun, KO och victory. Baslinje, beskärning, alfa och högervänd orientering
ska valideras i webbläsare, inte bara genom filkontroll.

## Ljud och personlighet

Corvin är tålmodig, torr och metodisk. Han räknar vinklar snarare än att skryta.
Rösten är varm baryton med lågmäld humor.

- Karaktärsval: “Every path returns.”
- Rune Recall: “Come home.”
- Constellation Break: “Now—cross the lines.”
- Låg ammunition: “One line left.”
- Eliminering: “Exactly where I left it.”

Ljudpaletten består av mekaniskt trä- och mässingsklick, kort strängslag och ren
cyan runresonans. Viper Bolt har ett torrt avfyrningsljud. Threading Shot får
en längre ton. Recall använder tre tydligt separerbara stigande klick beroende
på antal bultar, följt av ett mjukt kammarlås när de återkommer. Fientlig Break
måste ha ett eget varnande ljud som hörs över vanlig strid.

## Föreslagna balansvärden

Alla värden är implementationsklara startvärden, men fortfarande förslag som
ska testas. De är inte godkända balansbeslut.

| Parameter | Startvärde | Primär justeringsriktning |
|---|---:|---|
| Fysiska bultar | 5 | Gemensam resurs för Q, 1 och 2 |
| Quick Shot | 5–9, 868 px | Justera om Q dominerar eller magasinet töms för fort |
| Automatisk retur | 7,5 s | Kortare om tommagasin känns för straffande |
| Viper Bolt skada | 14–18 | Sänk före räckvidden om poke dominerar |
| Viper Bolt cooldown | 1,25 s | Höj om bultar kommer ut utan motfönster |
| Viper/Threading upptakt | 0 s | Omedelbar avfyrning; projektiltiden ger motspel |
| Viper/Threading räckvidd | 868/1 064 px | 40 % längre än ursprungskonceptet |
| Viper Bolt slow | 40 % i 5 s | Sänk effekten eller varaktigheten om träffkedjor låser fast mål |
| Threading Shot skada | 11–15 per mål | Sänk mål två först vid lagdominans |
| Threading Shot cooldown | 7 s | Höj om raka lagformationer straffas för hårt |
| Recall skada | 8–11 per bult | Sänk före projektilhastigheten; geometri ska löna sig |
| Recall cooldown | 4,5 s | Höj om auto-return sällan används |
| Boltstep räckvidd | 1 560 px | Sänk om den ersätter vanlig plattformsrörelse |
| Boltstep cooldown | 11 s | Höj om Corvin är för säker på långt håll |
| Ultimate fas | 7 s, +30 % rörelsefart | Kortare om åtta placeringar blir rutinmässiga |
| Break skada | 10–14, ×0,7 per passerad fiende | Alla bultar får träffa samma mål |
| Ultimate cooldown | 60 s | Följ övriga matchavgörande förmågor |

### Balansrisker

1. **För mycket säker poke:** börja med att sänka Viper Bolt-skadan, inte att
   göra projektilen oläsbart snabb eller kort.
2. **Recall från skärmen utanför spelarens uppmärksamhet:** håll alla bultar
   synliga i den gemensamma världsvyn och använd förvarningen.
3. **Boltstep som gratis engage:** lossningsskadan är låg och Corvin kommer
   fram utan skydd. Öka upptakten om offensiv teleport saknar motspel.
4. **Ultimate i trånga lagstrider:** åtta returlinjer kan träffa samma mål;
   testa både total skada och 30-procentigt falloff genom flera fiender.
5. **Noll ammunition känns passivt:** auto-return och E-melee finns alltid.
   Sänk auto-returntiden innan en fristående reload läggs till.

## Implementationens systemgränser

Detta avsnitt beskriver designens systemgränser. Den genomförda implementationen
och dess verifiering dokumenteras i länken överst i dokumentet.

### Delad data

- Lägg till `corvin` i `FIGHTERS`; skapa inte en separat rosterlista.
- Lägg till Q-skottet, E-melee och alla fem förmågorna.
- Lägg balansvärden under `ABILITY_TUNING.corvin` och bygg numeriska
  beskrivningar från dem.
- Förmåga 5 behöver tvåstegsinput: första trycket aktiverar, andra trycket
  utlöser Break. Servern äger fasens timer.

### Server

- Implementera `server/corvin.js` med `useCorvin(game, player, abilityId, time)`
  och registrera den i `server/fighters.js`.
- Bultar bör vara auktoritativa världsobjekt med unikt bult-ID, ägar-ID,
  typ (`physical`/`spectral`), tillstånd, position, bärare, skapad tid,
  auto-returtid och redan träffade mål.
- En generell update-hook måste fortsätta uppdatera Returning-bultar även om
  ägaren tillfälligt spelar en annan animation. Cleanup hör till död,
  fighterbyte, reconnect-ersättning och rondslut.
- Säker Boltstep-position ska använda samma världs- och plattformskollision
  som spawn/blink, inte klientens uppskattning.
- Klienten skickar endast avsikt. Skott, träff, vald bult, retur, teleport och
  ultfas avgörs på servern.

### Snapshot och rendering

Snapshot behöver bära aktiva bultars ID, ägare, typ, tillstånd, position,
eventuell bärare och återstående ultfas. Kompakta fältnamn kan väljas först
när protokollet implementeras; dokumentet låser inte en förkortning.

Renderaren interpolerar fria och återvändande bultar men fäster en `Lodged`
bult med bärare till den auktoritativa spelarsnapshoten. Teleport är ett
diskontinuerligt positionshopp och får inte interpoleras genom väggen.

### Bots

- Performance-bot skjuter Viper Bolt när en fiende är på samma höjd.
- Den använder Threading Shot när två mål ligger i en smal horisontell korridor.
- Recall används när minst en returlinje korsar en fiende, eller när magasinet
  är tomt och äldsta auto-return är mer än två sekunder bort.
- Boltstep används defensivt till en bult som ökar avståndet till närmaste
  fiende.
- Ultin aktiveras med minst en synlig fiende och bryts när tre linjer kan
  träffa eller fasen nästan löpt ut.

## Statistik och achievements

Ingen databasmigration föreslås.

- Speltid lagras i befintliga `teamPlayMs`/`fighter_play_ms_json` genom
  registry-ID:t `corvin`.
- Vinster och förluster fortsätter använda `battleTeam`; FFA använder vinnande
  profil.
- Generiska ability-use, hit och kill-events räcker för första versionen.
- Ability-ID:n måste bevaras separat: `quickBolt`, `threadingShot`,
  `runeRecall`, `boltstep` och `constellationBreak`.
- Ingen Corvin-specifik achievement krävs för release. En framtida “Cross the
  Lines” för tre Recall-träffar med samma cast kan läggas till först om ett
  särskilt räknat event och dess schema-sanering beslutas.

## Verifieringsplan enligt fighter-checklistan

### Stridstester

- Magasinet avvisar sjätte skottet och auto-return återställer exakt rätt bult.
- Q räknas i combos enbart på närstridsavstånd, och Viper/Threading avfyras omedelbart.
- Viper Bolt fäster vid fiende, terräng och maxräckvidd.
- Threading Shot träffar högst två unika fiender och stannar vid skydd/terräng.
- Recall träffar varje fiende högst en gång per bult och dubbelträffar inte en
  bärare vid lossning.
- Samtidiga bultar återvänder deterministiskt oberoende av arrayordning.
- Boltstep väljer senaste bult, hittar säker position och förbrukar ingen
  cooldown vid ogiltig destination.
- Åtta ultimatereturer får träffa samma mål och varje bult tappar 30 % skada
  för varje tidigare passerad fiende. Fartbonusen upphör vid fasens slut.
- Stun, harpun, sköld, Deflect, spawn protection, död och respawn följer
  reglerna ovan.
- Samma-fighter-fiender och olika-fighter-allierade testas i både Team Battle
  och FFA.

### Lägen och nätverk

- Team Battle, FFA, Shared Screen, Training och Performance bots.
- Sen anslutning, reconnect och första snapshot mitt under Recall/ultimate.
- Lagkompisar blockeras aldrig och motståndare kan skilja ägare åt.
- Hög latens får inte ge klienten lokal ammo som servern redan förbrukat.
- Resultatpodium, favoritfighter och profiler accepterar `corvin`.

### Assets och webbläsare

- Lobby, Training-val, HUD, info, kontroller, ability-ordning och resultatsida.
- Manifest, alla animationstillstånd, ikoner, ljud och effekter.
- Alfa, baslinje, högervänd källorientering, spegling och webbläsarladdning.
- Fyra lokala Corvin med åtta bultar var ska ingå i ett läsbarhets- och
  prestandatest.

### Regression

När implementation finns ska minst följande köras:

```text
node test/fighter-modules.mjs
node test/fighter-profiles.mjs
node test/sqlite-profile-store.mjs
node test/round-stats.mjs
npm test
```

Fighter behavior-baselinen ska följas om befintlig gemensam projektil-,
skade-, rörelse- eller snapshotkod behöver flyttas. Testerna ska använda
isolerade temporära datakataloger. Produktionsdata och produktionsserver ingår
inte i verifieringen.

## Leveransstatus och kvarvarande checklistpunkter

Implementationen beställdes efter att pixelvarianten godkänts. Corvin finns i
`server/corvin.js` och är integrerad med fighterregistret, klienten, alla
förmågor, botlogik, animationer, ikoner, ljud, profiler och statistik.

Verifieringen omfattar 30 grupper av Corvin-stridstester, befintliga 174
beteendescenarier, riktiga WebSocket-sessioner, lagspel/FFA, träning,
återanslutning, fyra lokala Corvin med 32 bultar, browser- och assetkontroller
samt hela `npm test` med 56 godkända testgrupper inklusive smoke.

Kvarvarande arbete är längre balansering i multiplayer och eventuell visuell
finslipning. Produktionsdriftsättning och serveromstart ingick inte i uppdraget.
Ingen ny databasmigration behövs. Se den separata verifieringsrapporten för
kontroller, avgränsningar och lokala granskningsbilder.

