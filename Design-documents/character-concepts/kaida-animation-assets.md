# Assetlista: Kaida - The Exiled Ronin

> Status: Alla 71 listade bilder är levererade. De 34 ursprungliga
> kroppsrutorna används redan i spelet; `stunned.png` är kopplad via manifestet.
> Separata FX-bilder och de 11 valfria polish-rutorna finns som filer och
> manifestreferenser, men saknar ännu särskild uppspelning i renderaren.

## Mål och kataloger

Listan utgår från spelets nuvarande manifeststyrda spritepipeline. Kaidas
karaktärsbilder bör produceras som stora källbilder och sedan beskäras,
förankras och skalas ned av samma typ av verktyg som används för Cleo och
Vikingen.

- Källbilder: `source-images/kaida/`
- Färdiga karaktärssprites: `public/assets/kaida/`
- Färdiga effektbilder: `public/assets/kaida/fx/`
- Färdiga HUD-bilder: `public/assets/kaida/icons/`
- Manifest: `public/assets/kaida/manifest.json`

De ursprungliga animationskällorna finns i
`source-images/kaida/animation-sheets-v1/`. Källbilderna till `stunned`, hopp,
hurt, KO och seger finns i `source-images/kaida/additional-v1/`. Kör
`npm run sprites:kaida` för att återskapa runtime-bilderna, de separata
effekterna, ikonbilderna och manifestet. De befintliga spelrutorna har kvar
sina interna `run_1.png`/`m1_1.png`-namn; filerna med namnen i denna lista
finns också som kopior för export och framtida användning.

## Gemensam bildspecifikation

Alla källrutor ska följa dessa regler:

- Transparent PNG med riktig alfakanal; ingen enfärgad bakgrund.
- Rekommenderad arbetsyta: `1024x1024` per källruta.
- Kaida är vänd åt höger i samtliga källbilder.
- Samma ansikte, frisyr, kläder, svärd, proportioner, ljus och kameravinkel i
  hela setet.
- Hel figur ska finnas med. Svärd, skida och kläder får inte kapas av bildytan.
- Fötternas kontaktpunkt ska ligga på samma marklinje i markbundna rutor.
- Ingen målad markskugga, bakgrund, text, UI eller träffyta i spritesen.
- Svärdsspår, vind, blixtar och andra stora effekter ska normalt vara separata
  FX-bilder, inte inbakade i kroppsspriten.
- Grundhöjd i spelvärlden: cirka `56` pixlar, i linje med Cleo och Vikingen.
- Färdig runtime-export bör vara 3x spelstorlek för skärpa.
- Alla rutor inom samma animation måste få identiska yttermått efter export.
- Markankare: `anchorY: 1`. Rotpunkten får glida högst 2 exporterade pixlar
  mellan löprutorna.

Kaidas neutrala dräkt använder indigo, stål och rött. Lagfärg ska främst ligga
i separata svärdsspår och på en liten maskbar tygdetalj, så att två kompletta
uppsättningar kroppssprites inte behöver produceras.

## 1. Grundanimationer

| Prioritet | Runtime-fil | Antal | Innehåll |
|---|---|---:|---|
| Måste | `idle.png` | 1 | Neutral låg stance, vänster hand nära skidan |
| Måste | `run1.png`-`run8.png` | 8 | Komplett sömlös löpcykel |
| Måste | `stunned.png` | 1 | Bakåtlutad, tappad gard, svärdet kvar i handen |

### Löprutornas åtta faser

1. Höger fotkontakt.
2. Kroppen sjunker ned över höger ben.
3. Vänster ben passerar kroppen.
4. Högsta punkten före vänster landning.
5. Vänster fotkontakt.
6. Kroppen sjunker ned över vänster ben.
7. Höger ben passerar kroppen.
8. Högsta punkten före höger landning.

Rekommenderad uppspelning är `85 ms` per ruta. Huvud och höft ska röra sig
kontrollerat; Kaida springer lågt och precist snarare än studsigt.

## 2. Närstridsanimationer

| Slot | Runtime-filer | Antal | Rutor |
|---|---|---:|---|
| Q / m1 | `katana_cut1.png`-`katana_cut3.png` | 3 | Upptakt, träffögonblick, återgång |
| E / m2 | `scabbard_strike1.png`-`scabbard_strike3.png` | 3 | Upptakt, skidslag, återgång |

Varje ruta visas normalt i `80 ms`. Träffögonblicket ska ligga i ruta 2 så att
bilden följer spelets nuvarande melee-windup.

### Katana Cut

- Ruta 1: höften vrids och klingan börjar lämna skidan.
- Ruta 2: horisontellt hugg med fullt utsträckt arm.
- Ruta 3: klingan fortsätter förbi kroppen och Kaida återtar balansen.

### Scabbard Strike

- Ruta 1: Kaida tar ett kort steg fram med skidan nära kroppen.
- Ruta 2: skidan slår snett uppåt mot motståndaren.
- Ruta 3: skidan dras tillbaka till grundställningen.

Combo-finishers kan återanvända dessa kroppsrutor och förstärkas med
procedurgenererade spår, skakning och partiklar. Unika finisher-rutor är därför
inte ett krav i första produktionen.

## 3. Ability-animationer för kroppen

### A1 - Crescent Cut

| Runtime-fil | Funktion |
|---|---|
| `crescent_cast1.png` | Handen på svärdet, kroppen komprimeras |
| `crescent_cast2.png` | Snabbt diagonalt hugg som släpper vindvågen |
| `crescent_cast3.png` | Kort återgång med klingan framför kroppen |

Antal kroppsrutor: **3**.

### A2 - Deflect

| Runtime-fil | Funktion |
|---|---|
| `deflect_enter.png` | Kaida lyfter klingan till pareringslinjen |
| `deflect_hold.png` | Stabil pose som kan hållas under pareringsfönstret |
| `deflect_success.png` | Klingorna möts; kroppen absorberar kraften |
| `deflect_recover.png` | Missad parering eller återgång efter block |

Antal kroppsrutor: **4**. `deflect_hold.png` måste fungera som en fryst pose
utan att se ut som en delvis avslutad rörelse.

### A3 - Wind Step

| Runtime-fil | Funktion |
|---|---|
| `wind_step1.png` | Låg upptakt med vikten på bakre benet |
| `wind_step2.png` | Utsträckt dash-pose, båda fötterna från marken |
| `wind_step3.png` | Bromsning och vändbar landningspose |

Antal kroppsrutor: **3**. Mittrutan ska ha en kompakt silhuett som fortfarande
är läsbar när en genomskinlig efterbild ritas bakom den.

### A4 - Falling Star

| Runtime-fil | Funktion |
|---|---|
| `falling_star1.png` | Avstamp eller indragen luftpose |
| `falling_star2.png` | Kroppen roterar mot den diagonala fallriktningen |
| `falling_star3.png` | Full dykpose med klingan först |
| `falling_star4.png` | Låg landning med klingan mot marken |

Antal kroppsrutor: **4**. Luftbilderna ska förankras kring kroppens centrum i
stället för fötterna när förmågan implementeras, men samma bildskala ska
behållas.

### A5 - Silent Horizon

| Runtime-fil | Funktion |
|---|---|
| `silent_horizon1.png` | Upprätt startpose med svärdet helt i skidan |
| `silent_horizon2.png` | Djupare fokuspose under telegraph-tiden |
| `silent_horizon3.png` | Första ögonblicket när klingan dras |
| `silent_horizon4.png` | Lång, låg genomskärande dash-pose |
| `silent_horizon5.png` | Slutpose bakom målet med klingan utsträckt |

Antal kroppsrutor: **5**. Ruta 2 kan hållas tills den `0,9 s` långa
förberedelsen är klar. Själva draget mellan ruta 3 och 5 ska vara mycket
snabbare än upptakten.

## 4. Separata ability-effekter

Effekterna ska vara vita eller ljust cyan i grundmaterialet med separerbar
alfakanal. Renderaren kan då färga dem med Cleos eller Vikingens lagaccent.

| Ability | Runtime-filer | Antal | Användning |
|---|---|---:|---|
| Crescent Cut | `fx/crescent_projectile.png` | 1 | Själva vindprojektilen |
| Crescent Cut | `fx/crescent_hit1.png`-`crescent_hit3.png` | 3 | Kort träffexplosion |
| Deflect | `fx/deflect_flash1.png`-`deflect_flash3.png` | 3 | Metallisk pareringsblixt |
| Wind Step | `fx/wind_trail1.png`-`wind_trail3.png` | 3 | Dash-spår bakom kroppen |
| Falling Star | `fx/falling_impact1.png`-`falling_impact3.png` | 3 | Smal markstöt vid landning |
| Silent Horizon | `fx/horizon_telegraph.png` | 1 | Mjuk linjemask för varningsområdet |
| Silent Horizon | `fx/horizon_slash1.png`-`horizon_slash4.png` | 4 | Det stora genomskärande spåret |

Totalt separata FX-bilder: **18**.

`horizon_telegraph.png` ska vara en enkel mask utan text eller fast färg.
Längd, tjocklek, lagfärg och transparens bestäms av renderaren. Mindre damm,
gnistor, efterbilder och skärmblänk kan ritas procedurmässigt och behöver inte
beställas som bilder.

## 5. HUD- och menybilder

Dessa är inte animationsrutor men behövs för att Kaidas färdigheter ska kunna
visas konsekvent i HUD, instruktioner och kontrollinställningar.

| Runtime-fil | Motiv |
|---|---|
| `icons/katana_cut.png` | Katana i horisontell rörelse |
| `icons/scabbard_strike.png` | Svärdsskida med uppåtriktad rörelse |
| `icons/crescent_cut.png` | Halvmåneformad vindklinga |
| `icons/deflect.png` | Två korsande klingor och en gnista |
| `icons/wind_step.png` | Fotsteg med tunt vindspår |
| `icons/falling_star.png` | Nedåtriktad klinga med stjärnformad spets |
| `icons/silent_horizon.png` | En tunn horisontell linje genom en cirkel |

Totalt ikoner: **7**. Ikonerna bör produceras transparenta och läsbara vid
`48x48` pixlar. Rekommenderad master är minst `256x256`.

Karaktärsporträtt, lobbybild och resultatskärm kan i första versionen använda
`idle.png`, precis som spelet redan återanvänder fightersprites. Ett separat
porträtt är polish, inte ett blockerande krav.

## 6. Valfria polish-animationer

De här rutorna kräver nytt renderstöd och ingår inte i minsta spelbara paket.

| Runtime-filer | Antal | Syfte |
|---|---:|---|
| `jump_up.png`, `jump_apex.png`, `fall.png` | 3 | Separata luftlägen |
| `hurt1.png`, `hurt2.png` | 2 | Kort träffreaktion |
| `ko1.png`-`ko3.png` | 3 | Utslagen före respawn |
| `victory1.png`-`victory3.png` | 3 | Resultatskärmens vinnarloop |

Totalt valfria kroppsrutor: **11**.

## 7. Omfattning

### Minsta kompletta animationspaket

- Grundanimationer: 10 bilder
- Melee: 6 bilder
- Ability-poser: 19 bilder
- Separata ability-effekter: 18 bilder
- HUD-ikoner: 7 bilder
- **Totalt: 60 bilder**

Av dessa är **35 karaktärsrutor**, **18 effektbilder** och **7 ikoner**.

### Paket inklusive polish

- Minsta paket: 60 bilder
- Valfria luft-, hurt-, KO- och victory-rutor: 11 bilder
- **Totalt med all polish: 71 bilder**

## 8. Föreslagen manifeststruktur

Mått och ankare ska räknas fram från de färdiga bilderna och värdena nedan är
därför avsiktligt utelämnade.

```json
{
  "facing": "right",
  "idle": "idle.png",
  "stunned": {
    "file": "stunned.png"
  },
  "run": {
    "files": [
      "run1.png",
      "run2.png",
      "run3.png",
      "run4.png",
      "run5.png",
      "run6.png",
      "run7.png",
      "run8.png"
    ],
    "frameMs": 85,
    "facing": "right"
  },
  "attack": {
    "m1": [
      "katana_cut1.png",
      "katana_cut2.png",
      "katana_cut3.png"
    ],
    "m2": [
      "scabbard_strike1.png",
      "scabbard_strike2.png",
      "scabbard_strike3.png"
    ],
    "a1": [
      "crescent_cast1.png",
      "crescent_cast2.png",
      "crescent_cast3.png"
    ],
    "a2": [
      "deflect_enter.png",
      "deflect_hold.png",
      "deflect_success.png",
      "deflect_recover.png"
    ],
    "a3": [
      "wind_step1.png",
      "wind_step2.png",
      "wind_step3.png"
    ],
    "a4": [
      "falling_star1.png",
      "falling_star2.png",
      "falling_star3.png",
      "falling_star4.png"
    ],
    "a5": [
      "silent_horizon1.png",
      "silent_horizon2.png",
      "silent_horizon3.png",
      "silent_horizon4.png",
      "silent_horizon5.png"
    ]
  }
}
```

Deflect, Falling Star och Silent Horizon behöver tillståndsstyrd uppspelning
och kan inte enbart använda den nuvarande fasta `80 ms`-timern för alla rutor.
Det påverkar implementationen, inte själva bildleveransen.

## 9. Godkännandekontroll för varje leverans

- [ ] Transparent bakgrund och ren alfakant.
- [ ] Samma karaktärsdesign och utrustning i samtliga rutor.
- [ ] Rätt riktning: höger.
- [ ] Inga kapade svärd, fötter, hår eller klädesdelar.
- [ ] Samma visuella skala mellan alla animationer.
- [ ] Markbundna rutor delar fotlinje och rotpunkt.
- [ ] Löprutorna bildar en sömlös cykel utan fotglidning.
- [ ] Träffögonblicket är tydligt i melee-ruta 2.
- [ ] Ability-effekter är separerade från kroppsspriten.
- [ ] Effekterna kan färgas utan att förlora högdagrar och läsbarhet.
- [ ] Ikonerna går att avläsa vid 48x48 pixlar.
- [ ] Kontaktkarta och spelvy granskas innan bilderna kopplas till manifestet.
