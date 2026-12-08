# Diora karaktärsdesign och förmågor

Datum: 26 november 2026.

Diora är en supportkaraktär i Viking vs Cleo som healar, sköldar och buffar
lagkamrater genom automatisk mållänkning. Hon använder en lång stav i ena
handen och en kort spira i den andra. Hennes uttryck är ljusmagi med varm,
helig energi, grönt livssken och ljusgula skyddseffekter.

Den visuella designen nedan är godkänd. Länksystemet och förmågornas uttryck
följer den senaste inriktningen i designarbetet. Balansvärden och regler som
bara har föreslagits är samlade separat, så att de inte förväxlas med beslut.
Detta är ett designunderlag; Diora är inte implementerad genom detta dokument.

## Roll och identitet

Diora hjälper laget genom sin positionering. Länken väljs automatiskt utifrån
avståndet. Spelaren kan också växla mellan giltiga mål inom räckvidd.

Hon ska fylla en egen roll bredvid Vikingens tunga närstrid och kontroll,
Cleos magiska allroundspel och Kaidas snabba duellspel. Diora är framför allt
en healer och beskyddare. Högst två av hennes fem förmågor ska ha offensiv
funktion: Chockampull och Panacea. Förmåga 1 till 3 förblir rent stödjande.

Personlighetsförslaget är en lugn, fokuserad och självsäker magiker med varm
närvaro. Den slutliga bilden visar brunt uppsatt hår, ett koncentrerat uttryck
och en stabil stridsställning.

## Godkänd visuell design

### Godkänd pixelvariant och låst handfördelning

Den 26 november 2026 godkändes den första pixelvarianten:
`source-images/diora/approval-v1/diora-idle-pixel-v1.png`.
Den är huvudreferens för samtliga kommande sprites och bildserier.

**Obligatoriskt i varje animationsruta: den långa staven hålls i Dioras
högra hand och den korta spiran i hennes vänstra hand.** I referensbilden
syns staven på bildens vänstra sida och spiran på bildens högra sida.
Redskapen får aldrig byta hand mellan poser eller animationer. Staven
får inte bli en tvåhandsstav. Även kast, hopp, skada, KO och seger ska
behålla båda redskapen och samma greppfördelning. Vid Panacea riktas
stavhanden framåt och spirhanden uppåt. Vid Chockampull frigörs projektilen
från spiran, så att inget redskap behöver släppas.

Alla källrutor produceras i samma högervända vy. Vänstervända spelbilder
åstadkoms genom att hela spriten speglas i renderaren, aldrig genom att
generera en ny pose med omkastade redskap.

Fortsatt produktion och filförteckning beskrivs i
[Dioras animationsbilder](diora-animation-assets.md).

![Godkänd konceptbild av Diora med kort tunika och lång grön mantel](../../source-images/concepts/diora/diora-light-mage-concept-v1.png)

Konceptbild: [Diora ljusmagiker version 1](../../source-images/concepts/diora/diora-light-mage-concept-v1.png).

### Kläder och färgpalett

- Kort, relativt kroppsnära elfenbensvit tunika till ungefär mitten av låren.
- Smalare ärmar och mörkgröna byxor med bruna stövlar.
- Salviagrön mantel som går ned över överarmarna och är lång baktill.
- Manteln har mörkgrönt foder, ljusgul eller varm guldfärgad kant och ett
  litet spänne framtill.
- Midjebältet ligger nära kroppen. Inga långa lösa bältesändar eller många
  separata tygremsor.
- Diskreta bladmotiv och detaljer i varmt ljusguld.

Den korta tunikan från den förenklade bilden behålls, tillsammans med den
längre mantel och axeltäckning som uppskattades i första bilden. Manteln är
ett sammanhängande tygstycke. Den ursprungliga designens många långa
elfenbensvita kjolpaneler och vida hängande ärmar återinförs inte.

Syftet är att behålla magikerns silhuett och långa mantel, men minska antalet
separata kläddelar som måste röra sig i animationerna.

### Magiskt uttryck

Riktningen är mindre alkemi och mer ljusmagiker. Inspirationen från präst och
holy light finns i det helande skenet och de beskyddande förmågorna, men
Diora ska inte uttryckligen föreställa en präst. Kyrkliga symboler och tydliga
religiösa ämbetskläder ingår inte i konceptet.

Grönt signalerar livskraft och healing. Ljusgult och varmt guld används för
barriärer, buffs, kanaliserad energi och ljusglitter. Konceptbildens löv av
ljus knyter an till Livsserums effekt.

### Stav och spira

Diora bär en lång stav i ena handen och en kort spira, en scepter, i den
andra. Hon kontrollerar den långa staven med en hand. Den tidigare tanken
om en tvåhandsstav är ersatt.

Konceptbilden har en lång, smal stav med en öppen dekorativ topp runt ett
ljusklot. Spiran är betydligt kortare och har en lysande kristall. De två
redskapen ger en asymmetrisk silhuett och tydliga kastposer.

## Automatiskt länksystem

### Grön länk till lagkamrat

När en levande lagkamrat finns inom länkradien på **336 pixlar** väljs den
närmaste automatiskt. Räckvidden ökades med **20 procent**, från 280 pixlar,
den 7 december 2026. Samma räckvidd gäller för manuellt länkbyte och bottarnas stöd.
En grön linje dras mellan Diora och målet. Den egna Dioras länk har mörk
kant och ljus kärna; andra Dioras länkar tonas ned när en lokal Diora finns.
En grönvit diamant med mörk kant visas ovanför målets namn, framför figurer
och stridseffekter. Den personen tar emot Dioras healing, buffs och sköldar.

När länken får ett nytt mål förstoras diamanten kort och en ljuspuls färdas
från Diora till målet under 0,3 sekunder. Markeringen följer Panaceas låsta
mål under kanaliseringen. Vid delad skärm anges vilken lokal spelare länken
tillhör; flera lokala länkar till samma mål delar en diamant med spelaretiketter.

Det automatiska valet följer avståndet till målet.

### Röd länk till fiende

Om ingen lagkamrat är inom sin länkradie, men en fiende finns inom **280 pixlar**,
skapas i stället en röd linje till närmaste fiende. En rödvit diamant
och motsvarande målbytespuls visar fiendemålet. Under Panacea blir länken
och diamanten ljusgula.

Chockampull och Panacea kan då användas offensivt mot fienden. Förmågor utan
offensiv funktion används på Diora själv, även när den röda linjen syns.
Lagkamrater prioriteras alltid framför fiender inom radien. Bara en
targetinglinje visas åt gången.

### Ingen länk

Om varken lagkamrat eller fiende är inom räckvidd försvinner länken och
målmarkeringen. Förmågorna används då på Diora själv. Hur stora heal- och
sköldvärden Diora får vid användning på sig själv återstår att balansera.

### Manuellt länkval och självkast

- Håll vänster Shift (B/Cirkel på handkontroll) och använd valfri förmåga
  för att kasta den på Diora. Nästa kast efter att knappen släppts använder
  den aktuella länken.
- Tryck R (upp på styrkorset) för att växla mellan lagkamrater inom räckvidd.
  Fiender kan väljas när ingen lagkamrat är inom räckvidd.
- Ett manuellt valt mål behålls så länge det är giltigt och inom räckvidd.
  Om målet försvinner går länken till närmaste giltiga mål på samma sida.
  När hela sidan lämnar räckvidden nollställs det manuella valet för den
  sidan. En lagkamrat inom räckvidd tar alltid över länken från en fiende.
- Båda knapparna kan ändras under Controls → Diora.

### Förmågornas mål

| Förmåga | Grön länk | Röd länk | Ingen länk |
|---|---|---|---|
| Livsserum | Healar lagkamraten | Healar Diora | Healar Diora |
| Barriärblandning | Sköldar lagkamraten | Sköldar Diora | Sköldar Diora |
| Stridstonikum | Buffar lagkamraten | Buffar Diora | Buffar Diora |
| Chockampull | Fäster på lagkamraten och skyddar området | Fäster på fienden och detonerar | Fäster på Diora och skyddar området |
| Panacea | Fem läkande ljusklot | Fem skadande ljusklot | Fem läkande ljusklot på Diora |

## Förmågor och animationer

### 1 Livsserum

Livsserum healar målet för **50 HP**. Det senaste värdet ersätter de tidigare
förslagen om 20 till 28 eller 22 till 28 HP.

Diora lyfter upp båda armarna vid cast. En grön cirkel av livskraft med små
löv roterar runt målet under **en sekund** och löses sedan upp. Staven och
spiran följer med i armrörelsen; den exakta posen ska fungera med ett redskap
i vardera handen.

Förmågan har ingen offensiv variant. Vid röd länk eller utan länk healar
Diora sig själv. En eventuell reduktion av självläkningen är inte fastställd.

### 2 Barriärblandning

En ljusgul sköld omgärdar målet. Diora slår ut med ena armen när hon castar.
Den tidigare vapenfördelningen föreslog att den korta spiran används för
denna rörelse.

Skölden föreslogs vara halvtransparent och sfärisk med en svagt pulserande
yta. Minskad ljusstyrka eller sprickor när den tar skada är ytterligare
förslag. Dessa detaljer är ännu inte låsta.

Förmågan har ingen offensiv variant. Grön länk sköldar lagkamraten; röd länk
eller ingen länk sköldar Diora.

### 3 Stridstonikum

En liten ikon med ett **plus** placeras mitt på målet och blinkar lätt.
Diora slår ut med ena armen vid cast. Samma kastanimation som för
Barriärblandning ska återanvändas.

Grundförslaget är en tillfällig buff till rörelsehastighet och skada.
Exakta bonusar, varaktighet och cooldown är inte fastställda. En kort ljuspuls
över kroppen och en smalare energipuls från spiran föreslogs som ytterligare
visuell skillnad mot barriären.

Förmågan är en ren buff. Grön länk buffar lagkamraten; röd länk eller ingen
länk buffar Diora.

### 4 Chockampull

Diora gör en kastande rörelse med ena armen. En liten ampullmodell flyger
genom luften och fastnar på målet. Ampullen blinkar, först långsammare och
sedan snabbare och snabbare mot slutet. Ett ljusgult moln lägger sig längs
marken i ungefär knähöjd vid detonationen.

Grundförslaget är att molnet skadar och knuffar bort fiender i området.
Fäst på en lagkamrat blir det ett fördröjt skydd som kan mota bort angripare.
Vid röd länk fästs ampullen på fienden, och utan länk på Diora själv.

En liten omedelbar sköld vid fästning föreslogs också, men är inte fastställd.
Det finns ännu inget beslutat värde för skada, sköld, fördröjning, molnets
varaktighet eller knockback.

För att Diora ska kunna behålla båda redskapen i händerna föreslogs att
ampullen frigörs från spirans topp under kastet. Efter ändringen till
ljusmagiker återstår att avgöra om namn och projektil fortfarande ska vara
en bokstavlig ampull eller få en mer magisk gestaltning. Den beskrivna
flygbanan, fästningen, blinkningen och det låga ljusgula molnet är den
senaste specificerade effekten.

### 5 Panacea

Diora ställer sig och kanaliserar under **tre sekunder**. Under kanaliseringen
skickar hon ut **fem stora ljusgula klot** mot målet. Kanaliseringslängden
och antalet klot uppdaterades den 7 december 2026.

Hon riktar den långa staven utåt mot målet med ena handen och håller den
andra armen, med spiran, upp i luften. Posen hålls både vid aktivering och
under kanaliseringen.

En **ljusgul linje** ritas mellan Diora och målet. Efter **0,3 sekunder**
kommer det första klotet. Klotet färdas längs linjen och träffar målet.
Varje träff ger en tydlig show av ljusglitter.

- På lagkamrat healar varje klot cirka **30 HP**, totalt cirka **150 HP**.
- På fiende gör varje klot **70 procent av healvärdet**, alltså cirka
  **21 skada**, totalt cirka **105 skada**.
- Utan länk används förmågan på Diora enligt det gemensamma länksystemet.
  En eventuell reduktion av självläkningen är inte fastställd.

Den ljusgula linjen föreslogs tillfälligt ersätta den vanliga gröna eller
röda linjen under Panacea. Förmågan ska kännas som en tydlig, sammanhängande
kanalisering där kloten färdas mellan stav och mål.

Kloten avfyras efter **0,3 / 0,9 / 1,5 / 2,1 / 2,7 sekunder**.
Tidigare förslag om låsning av mål, räckvidd under kanaliseringen och
avbrottsregler finns i avsnittet om balans och regler nedan.

## Närstrid och återanvändning av animationer

Det senaste närstridsförslaget är **Q som ett brett svep med staven** och
**E som en snabb stöt med spiran med en kort ljusgul energipuls**. Dessa är
förslag, inte slutligt beslutade attacker eller skadevärden.

Följande grundposer behöver täckas av animationsarbetet:

| Animation | Användning |
|---|---|
| Båda armarna lyfts | Livsserum |
| Ena armen slås ut | Barriärblandning och Stridstonikum |
| Kastande armrörelse | Chockampull |
| Stav framåt och andra armen upp | Panacea aktivering och kanaliseringsloop |
| Brett stavsvep | Föreslagen Q attack |
| Kort stöt med spiran | Föreslagen E attack |

Effekter runt målet är separata från Dioras kroppspose: läkecirkel och löv,
barriär, blinkande plusikon, fäst projektil, moln samt Panaceas linje,
resande klot och träffglitter.

## Föreslagna balansvärden och regler

Värdena i detta avsnitt är arbetsförslag från diskussionen och behöver
testas eller beslutas. De ska inte läsas som fastställda krav.

### Länkens räckvidd och stabilitet

- Förvärvsradie omkring **260 pixlar**.
- Brytradie omkring **280 pixlar**, för att undvika blinkning vid gränsen.
- Behåll aktuellt mål tills ett annat giltigt mål är ungefär **25 pixlar
  närmare**, för att undvika snabba byten mellan två spelare.
- Linjeopacitet omkring **25 procent**.
- Lås målet för den enskilda casten när förmågan aktiveras.
- Samma regler för stabilitet bör gälla den röda länken.

Exakt samspel mellan brytradie och prioriteringen av gröna mål behöver
definieras, liksom hantering av lika avstånd, väggar och siktlinje.

### Förmågevärden

| Förmåga eller regel | Tidigare arbetsförslag | Beslutsstatus |
|---|---|---|
| Livsserum cooldown | Omkring 7 s | Inte fastställd efter höjningen till 50 HP |
| Livsserum på Diora | Omkring 70 procent av normal healing | Inte fastställt |
| Barriärblandning | 20 till 24 sköld HP under 5 s | Inte fastställt |
| Sköldstapling | Förnyas i stället för att staplas | Inte fastställt |
| Stridstonikum | Ökad fart och cirka 10 procent mer skada i 5 s | Inte fastställt |
| Egen Stridstonikum | Full effekt på Diora | Inte fastställt |
| Panacea cooldown | Omkring 60 s | Inte fastställd |
| Panacea avfyrningar | 0,5 / 1,8 / 3,1 / 4,4 s | Ersatt av fem klot vid 0,3 / 0,9 / 1,5 / 2,1 / 2,7 s |
| Panacea självläkning | 20 HP per klot | Inte fastställd |

### Kanaliseringsregler för Panacea

Följande föreslogs för att ge motståndarna möjlighet att besvara ultin:

- Diora står still och kan inte attackera under kanaliseringen.
- Stun och kraftig knockback avbryter återstående kanalisering.
- Redan avfyrade klot fortsätter efter avbrott.
- Målet låses vid aktivering, även om det lämnar den vanliga länkradien.
- Skadevarianten kan inte göra crit eller backstab.
- Överflödig healing omvandlas inte till sköld.

Målets död, bortkoppling eller ogiltighet behöver också få en regel. Det är
ännu inte bestämt om resterande klot då avbryts, byter mål eller går till
Diora. Projektilernas flygtid och eventuell kollision med omgivningen är
inte heller fastställda.

### Free for All och självläkning

Det gemensamma länksystemet ger Diora egna heals, sköldar och buffs även
utan lagkamrater. De två offensiva förmågorna kan användas genom den röda
länken. Det behövs inga extra offensiva varianter för förmåga 1 till 3.

Reducerad egen healing och sköld har föreslagits för att undvika att Diora
blir alltför svår att besegra i dueller. Hälsa, rörelsehastighet, samtliga
cooldowns och resurskostnader återstår att balansera.

## Designhistorik och ersatta förslag

### Tidiga karaktärsidéer

Nyra Stormtrummaren med stor trumma och rytmbaserad kontroll avfärdades.
Den är inte en del av Dioras design. Trollkonceptet användes inte som grund
för den nya karaktären.

Supportidén började som Nadiya Fältalkemisten med medicinväska och
injektionsstav. Namnet används nu som **Diora**, och den senare visuella
riktningen är ljusmagiker. Medicinväska, injektionsstav och en allmänt
alkemisk framtoning är ersatta av stav, spira och ljusmagi.

### Tidiga förmågeförslag

Ett första system valde lagkamrater i en kon framför Diora och tog viss
hänsyn till hälsa. Det ersattes av närmaste mål inom en radie, först med
grön länk och därefter kompletterat med röd fiendelänk.

Tidiga kit innehöll Läkelänk med en offensiv reservprojektil,
Adrenalinmoln, Fältstation och ultin Sista chansen. En senare version av
Akutprotokoll gav direkt heal och sköld följt av läkepulser. Dessa är ersatta
av det femdelade kitet och Panacea, som då hade fyra resande klot under
fem sekunder. Den 7 december 2026 ändrades Panacea till fem klot under tre sekunder.

Livsserums äldre lägre healvärden är ersatta av 50 HP. En offensiv variant
för varje förmåga avvisades till förmån för högst två offensiva förmågor.
En separat tvåhandsstav ersattes av lång stav och kort spira, ett redskap
i varje hand.

### Visuella iterationer

1. Första Diora bilden gav ljusmagikern elfenbensvita lager, grön mantel,
   lång stav, kort spira och gyllene ljus med löv. Färgpaletten och
   magikerkänslan uppskattades, men kläderna hade för många lösa delar.
2. Nästa version införde den korta tunikan, smalare ärmar och en liten
   axelkrage. Tunikan uppskattades, men mer av den första mantelns
   axeltäckning och längd önskades tillbaka.
3. Den godkända versionen kombinerar den korta tunikan med en mantel som
   går ned över överarmarna och är lång baktill. Bilden högst upp är
   referensen för fortsatt arbete.

## Kvar att besluta inför implementation

- Fastställ länkradie, målbytesregler och vilka hinder som bryter länken.
- Bestäm alla cooldowns, sköldvärden, buffvärden och regler för självläkning.
- Specificera Chockampulls skada, fördröjning, moln och eventuella sköld.
- Avgör Chockampulls slutliga visuella koppling till ljusmagin.
- Fastställ Panaceas målhantering, avbrott, avfyrningstider och flygtider.
- Bekräfta närstridsattacker och deras förhållande till befintliga combos.
- Producera rörelse-, strids- och förmågeanimationer utifrån den godkända
  bilden, med Barriärblandning och Stridstonikum som delad kastanimation.
- Testa läsbarheten hos grön och röd länk, outline och den ljusgula
  kanaliseringslinjen i både lagstrid och Free for All.
