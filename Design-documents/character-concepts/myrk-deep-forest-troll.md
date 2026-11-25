# Karaktarskoncept: Myrk - The Deep Forest Troll

> Status: Vilande designforslag. Inte godkant for implementation.

## Grundide

Myrk ar en langsammare, defensiv fighter som kontrollerar ett omrade i stallet
for att jaga motstandare. Konceptet bygger pa trollbilderna i
`source-images/concepts/deep_forest_troll/`, men ar inte del av den aktiva
spelplanen.

- Roll: tank, zonkontroll och latt lagstod
- Svarighetsgrad: 3/5
- Skada: 3/5
- Forsvar: 5/5
- Mobilitet: 1/5
- Kontroll: 5/5
- Halsa: 300
- Rorelse: cirka 10 procent langsammare an grundhastigheten
- Karaktarsdrag: tar 20 procent mindre horisontell knockback
- Normal hopphojd for att behalla tillgang till alla plattformar

Myrks identitet ar att bygga en position och tvinga motstandaren att hantera
den. Cleo undviker och overraskar, Vikingen rusar in och jagar, medan Myrk ager
en mindre del av arenan.

## Narstridsattacker

Myrk anvander spelets befintliga combo-system och grundskada.

### Q - Stone Fist

Ett tungt slag med den stenkladda naven. Slaget har tydlig upptakt, kraftig
horisontell knockback och visuella stenfragment. Det anvands framst for att
pressa en motstandare mot en vagg eller plattformskant.

### E - Root Sweep

Myrk sveper den rot- och mosskladda armen lagt framfor sig. Attacken har en bred
men lag traffyta och ar tankt som oppning for Root Snare eller en combo.

De befintliga combo-finishers far egna trollanimationer: stenuppercut,
tvahandsslag i marken och atervaxande mossa nar Executioner laker.

## Formagor

| Plats | Formaga | Effekt | Cooldown |
|---|---|---|---:|
| 1 | Boulder Toss | Kastad sten med bagformad bana | 5,5 s |
| 2 | Root Snare | Fordrojd rotfalla framfor Myrk | 9 s |
| 3 | Stonebark | Defensivt pansarlage | 42 s |
| 4 | Raise Wall | Skapar en forstorbar stenvagg | 15 s |
| 5 | Ancient Grove | Stor kontroll- och lakningszon | 60 s |

### 1 - Boulder Toss

Myrk sliter loss ett stenblock och kastar det i en kort bage.

- 18-28 skada
- Rackvidd omkring 460 pixlar
- Kraftig horisontell knockback
- Traffar en fiende och splittras
- Langsammare och mer forutsagbar an Vikingens yxa

### 2 - Root Snare

Marken framfor Myrk markeras av grona sprickor. Efter cirka 0,65 sekunder slar
rotter upp.

- 7-12 skada
- Laser traffade fienders rorelse och hopp i 1,2 sekunder
- Fienden kan fortfarande attackera och anvanda formagor
- Blink och Shield Charge kan bryta greppet
- Traffar endast fiender nara marken

### 3 - Stonebark

Myrks hud forstenas och sprickorna i kroppen lyser gront. Under 7 sekunder far
han 30 procent skadereduktion och 50 procent mindre knockback, men 25 procent
lagre rorelsehastighet. Formagan bryter inte stun.

### 4 - Raise Wall

Myrk reser en sten- och rotvagg strax framfor sig.

- Cirka 65 HP
- Varar maximalt 6 sekunder
- Blockerar spelare och projektiler fran bada lagen
- Kan hoppas over eller passeras med Blink
- Endast en vagg per Myrk kan existera
- Kan inte placeras pa spawnpunkter eller ovanpa spelare
- En fiende som knuffas in i vaggen tar 8 extra kollisionsskada, hogst en gang
  per vagg

### 5 - Ancient Grove

Myrk slar bada handerna i marken. Den inledande smallen gor 15-22 skada och
ger latt uppatriktad knockback. Darefter skapas en cirka 420 pixlar bred zon i
8 sekunder.

- Lagkamrater aterfar 4 HP per sekund
- Fiender far 25 procent lagre rorelsehastighet
- Flera zoner staplas inte
- Zonen stannar dar den skapades

## Spelloop

1. Begransa en flyktvag med Raise Wall.
2. Tvinga fram ett hopp med Boulder Toss.
3. Placera Root Snare dar motstandaren forvantas landa.
4. Anvand melee for att pressa motstandaren mot vaggen.
5. Hall positionen med Stonebark.
6. Skapa en samlingspunkt for laget med Ancient Grove.

## Visuell riktning

- Kropp av mork granit och sprucken skiffer
- Mossa, rotter och sma svampar langs rygg och axlar
- Ett sjalvlysande gront oga
- Stor overkropp, langa armar och framatlutad gangstil
- Stenfragment faller av vid rorelse och attacker

Fargpalett: stengra `#4D5652`, mork mossa `#50633A`, ljus mossa `#7DA95B`,
magiskt sken `#B8FF72` och jordbrun `#59452F`.

## Ljud och personlighet

Myrk talar sallan. Rosten ar djup och blandas med stenknak. Attackerna blandar
sprickande rotter, skrapande klippor och dova markslag.

- Karaktarsval: "The forest remembers."
- Ultimate: "Rise."
- Vid eliminering: "Be still."

## Rekommenderad plats i spelet

Myrk ar tankt som en neutral fighter som kan valjas av bada lagen och far
lagfarg pa runor, ogats kantljus och ett armband. Ett separat Team Troll skulle
krava ett betydligt storre trelagssystem och ingar inte i konceptet.
