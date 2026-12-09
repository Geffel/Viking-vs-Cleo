import {
  WORLD,
  PLAYER,
  MAP,
  TEAMS,
  BATTLE_TEAMS,
  FIGHTER_IDS,
  LOCAL_SEAT_IDS,
  COMBO,
  SPRITE_ANIM,
  POWERUP,
  POWERUP_KINDS,
  DAMAGE_BUFF,
  COLA_BUFF,
  CHILI_BUFF,
  ENRAGE,
  ABILITY_TUNING,
  MATCH_DURATION_MS,
  MATCH_MODES,
  MATCH_PHASES,
  platformSurfaceY,
} from '/shared/constants.js';
import {
  makeSakuraStorms,
  sakuraWeatherAt,
  sakuraTrainingWeatherAt,
  SAKURA_TRAINING_CLEAR_MS,
  SAKURA_TRAINING_CYCLE_MS,
} from '/js/sakura-weather.js';
import { corvinCastPose, drawCorvinBolts, drawCorvinPose, drawCorvinSpectralChamber, drawViperStatus, VIPER_FX } from '/js/corvin-render.js';
import { dioraCloudAtlas, drawDioraCloud } from '/js/diora-cloud.js';

// Filnamnen ar stabila mellan releaser. Versionsparametern hindrar en gammal
// manifest-/bildkombination fran att leva kvar i webblasar- eller proxycache.
const SPRITE_ASSET_VERSION = 3;
const DEFAULT_ARENA_ASSET = '/assets/arena_nordic.png';
const SAKURA_STORM_ASSET = '/assets/japan_sakura_storm.png';
const SAKURA_DARK_STORM_ASSET = '/assets/japan_sakura_storm_dark.png';

// Namnskylten: namnet overst, halsomataren under. Matten ar ~30 % storre an
// forsta versionen sa att den gar att lasa nar hela kartan ar nedskalad.
const PLATE = {
  height: 26, // total hojd, styr hur hogt over figuren skylten hamnar
  gap: 8, // luft mellan skylt och figur
  nameBaseline: 13,
  font: '700 16px "Segoe UI", system-ui, sans-serif',
  barTop: 18,
  barW: 55,
  barH: 8,
};

// Halsomatarens eftersladdning: hur snabbt den vita resten krymper (andel/s)
// och hur lange den star still forst.
const HP_TRAIL = { holdMs: 280, drainPerSec: 0.9 };

const READABILITY = {
  colors: ['#fff06a', '#79e5ff', '#ffb1e2', '#baff91'],
  allyAlpha: 0.45,
  clearAlpha: 0.78,
  outlineStartDistance: 220,
  outlineFullDistance: 75,
  outlineFadeInMs: 160,
  outlineFadeOutMs: 280,
};

// Only decoration may fade. Unlisted effects, projectiles and telegraphs keep
// their full contrast, including when their owner cannot be identified.
const DECORATIVE_FX = new Set([
  'flash', 'viking_flash', 'diora_flash', 'spark', 'viking_sparks',
  'cleo_sparks', 'kaida_sparks', 'diora_sparks', 'ring', 'streaks',
  'solar_seal', 'mushroom', 'berserk_runes', 'corvin_sheet',
]);
const DECORATIVE_DIORA_SHEETS = new Set(['life_ring', 'ampoule_cloud', 'staff_trail', 'scepter_pulse']);

// Plattformsmarkering. Arenabilden ar detaljrik och dess ledger ligger inte
// alltid dar kollisionen ligger, sa varje gabar yta far en egen markering
// ovanpa bakgrunden: ljust sken over ytan, morknad kant under och tydliga
// andmarkeringar sa att man ser var man kan halla pa att ramla av.
const GUIDE = {
  glowUp: 16, // hur hogt skenet over ytan nar
  plateH: 15, // minsta hojd pa den morknade plattan under kanten
  lineW: 4, // tjocklek pa sjalva kantlinjen
  capH: 12, // langd pa andmarkeringarna nedat
  inset: 2, // sa att de rundade andarna hamnar innanfor plattformen
  light: '255,251,235', // varmvit grundton, justeras per karta i renderingen
  pulseMs: 2600, // langsam andning, tillrackligt trog for att inte stora
};

// Finishern i en combo ska kannas. Skylten slar in i bild, skarmen skakar till
// och traffen far ett blixtras - allt hanger pa samma siffror har.
const COMBO_FX = {
  bannerMs: 1200,
  fontPx: 38,
  slamIn: 0.09, // andel av tiden skylten faller in pa
  settle: 0.17, // ... och ar framme och studsar klart
  holdTo: 0.6, // ... star still fram till
  shake: 13, // skarmskak hos finisherns angripare och offer
  shakeDecay: 0.86, // per bildruta a 16 ms
  liftHold: 12, // hur hogt skylten dras medan den star still
  liftOut: 40, // ... och nar den tonar bort
  edgePad: 190, // skylten halls innanfor kanterna
  topPad: 74,
  abovePlate: 76,
};

// Ice spikes ska lasa som en tung ultimate aven mot ljusa bakgrunder. Glodet
// ritas fran bildernas alfakontur och partiklarna ateranvands under hela
// attacken, sa effekten haller sig levande utan att skapa nya objekt per ruta.
const ICE_SPIKE_FX = {
  outline: '#2abfff',
  core: '#dffbff',
  glow: 'rgba(35, 179, 255, 0.9)',
  ground: 'rgba(40, 196, 255, 0.72)',
  mistCore: 'rgba(218, 250, 255, 0.9)',
  mistEdge: 'rgba(50, 185, 255, 0.38)',
  particlesPerSpike: 4,
  particleLifeMs: 720,
  casterGlowMs: 1000,
  casterBlinkMs: 180,
};

// Shield Charge far en egen fartprofil bakom vikingen. Effekten foljer
// spelaren under hela rusningen (sc i ognapsbilden) i stallet for att bara
// blinka till vid starten.
const SHIELD_CHARGE_FX = {
  length: 126,
  height: 36,
  glow: '#4dc3ff',
  core: '#f4fbff',
};

const AXE_THROW_FX = {
  swooshMs: 280,
  trailLength: 104,
  glow: '#4dc3ff',
  core: '#f4fbff',
  impact: '#bcefff',
};

// Vikings ovriga attacker delar materialkansla med yxkastet: kallt stal,
// isblatt sken och en varm accent dar skolden eller harpunkroken slar i.
// Varje attack har anda en egen silhuett sa Q och E gar att skilja pa direkt.
const VIKING_MELEE_FX = {
  axe: { life: 250, glow: '#45caff', core: '#f4fbff', impact: '#9fe8ff' },
  shield: { life: 220, glow: '#58bfff', core: '#ffffff', impact: '#ffd88a' },
};

const HARPOON_FX = {
  castMs: 280,
  glow: '#48c8ff',
  core: '#eafaff',
  hook: '#ffd38a',
};

const MUSHROOM_FX = {
  core: '#fff0c2',
  hot: '#ff6a32',
  rage: '#ff2d1f',
};

// Cleos effekter bygger pa ett annat formsprak an Vikings kalla stal: rosaguld,
// solskivor, lotusblad och fin sand. De ljusa karnorna gor attackerna tydliga
// mot arenorna medan den rosa konturen knyter dem till Cleos lagfarg.
const CLEO_FX = {
  rose: '#ff4d9d',
  deepRose: '#cf2f78',
  gold: '#ffd166',
  ivory: '#fff8d6',
  sand: '#e8b85d',
  dusk: '#9c3f78',
};

const CLEO_MELEE_FX = {
  punch: { life: 230, radius: 43, impact: 260 },
  kick: { life: 270, radius: 55, impact: 300 },
};

const KAIDA_FX = { wind: '#7de3df', core: '#f4ffff', steel: '#a8c4d4' };

const DIORA_FX = {
  life: '#72e58c',
  lifeCore: '#efffdc',
  gold: '#ffe27a',
  enemy: '#ff6b78',
  ampouleEnemy: '#ff783e',
};

const DIORA_LINK_FX = {
  travelMs: 300,
  pulseMs: 480,
  otherAlpha: 0.35,
  markerSize: 10,
};

// Panaceas langa stav pekar framat i kanalposen. Samma matt anvands av servern
// nar kloten skapas, sa lank och klot alltid lamnar stavens ornamenterade topp.
const DIORA_PANACEA_STAFF_TIP = {
  x: ABILITY_TUNING.diora.panaceaStaffTipForward,
  aboveFeet: ABILITY_TUNING.diora.panaceaStaffTipAboveFeet,
};

const SUN_FIRE_FX = {
  core: '#fffbd1',
  gold: '#ffd166',
  hot: '#ff8a1f',
  rose: '#ff4d9d',
};

const SUN_FIRE_CHANNEL_META = {
  worldWidth: 74,
  worldHeight: 74,
  anchorX: 0.34,
  anchorY: 0.91,
  facing: 'right',
};

const SMOKE_STACKS = [
  { x: 255, y: 236, rise: 155, drift: 28, size: 22, alpha: 0.18, speed: 0.00012, phase: 0.2 },
  { x: 1518, y: 120, rise: 175, drift: 34, size: 25, alpha: 0.2, speed: 0.0001, phase: 0.58 },
  { x: 1235, y: 710, rise: 86, drift: 18, size: 16, alpha: 0.14, speed: 0.00016, phase: 0.84 },
];

const BANNERS = [
  { x: 215, y: 348, w: 32, h: 130, tone: '#1c64a4', trim: '#d8f4ff', phase: 0.1 },
  { x: 1103, y: 338, w: 28, h: 106, tone: '#1d6ca8', trim: '#d8f4ff', phase: 1.6 },
  { x: 1418, y: 430, w: 34, h: 146, tone: '#194f91', trim: '#d8f4ff', phase: 2.4 },
];

const WARM_GLOWS = [
  { x: 153, y: 285, r: 58 },
  { x: 213, y: 328, r: 66 },
  { x: 1482, y: 178, r: 76 },
  { x: 1240, y: 735, r: 86 },
  { x: 762, y: 715, r: 38 },
  { x: 909, y: 699, r: 34 },
];

const FOREST_GLOWS = [
  { x: 112, y: 645, r: 68, color: '255,199,73' },
  { x: 450, y: 313, r: 46, color: '255,213,96' },
  { x: 792, y: 544, r: 64, color: '180,255,166' },
  { x: 1165, y: 700, r: 58, color: '255,196,72' },
  { x: 1436, y: 302, r: 52, color: '218,151,255' },
  { x: 1510, y: 690, r: 58, color: '218,151,255' },
];

const FOREST_VINES = [
  { x: 552, y: 188, len: 135, phase: 0.2 },
  { x: 690, y: 188, len: 160, phase: 1.4 },
  { x: 823, y: 188, len: 138, phase: 2.7 },
  { x: 1012, y: 188, len: 118, phase: 3.6 },
  { x: 426, y: 585, len: 120, phase: 1.9 },
  { x: 1180, y: 585, len: 118, phase: 0.8 },
  { x: 1358, y: 300, len: 160, phase: 2.2 },
];

// ------------------------------------------------------------ Ivory city
// Kartan ar en malning (arena_ivory_city.png). Allt harinne ar bara det som
// ror sig OVANPA den, och det maste sitta dar bilden sager: solen uppe till
// vanster, diset i dalen och vid stadens fot, lovtraden i bada forgrundshornen.
// Siffrorna nedan ar alltsa avlasta ur malningen, inte hittade pa.
const IVORY = {
  // Ljuskallan i bilden: bakom molnen uppe till vanster. Stralarna gar ut harifran.
  sun: { x: 118, y: 318, r: 340 },
  // Dimslojorna i malningen ligger i tva hojder: dalgangen bakom staden och
  // bandet langs stadens fot. Diset laggs i samma band sa att det smalter in.
  mistBands: [
    { y: 350, spread: 60 },
    { y: 470, spread: 70 },
    { y: 545, spread: 45 },
  ],
};

// Nazgul: en sallsynt overflygning. Den ska komma sa sallan att den fortfarande
// kanns nar den kommer.
const NAZGUL = {
  firstDelayMs: 70000,
  firstJitterMs: 40000,
  intervalMs: 150000,
  intervalJitterMs: 50000,
  durationMs: 13000,
  flapMs: 900,
  startX: -320,
  endX: WORLD.w + 320,
  baseY: 200,
  waveAmp: 46,
  scale: 1,
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.effects = [];
    this.behindEffects = []; // korta swooshes som ska ligga bakom spelarspriten
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.dt = 16;
    this.stars = makeStars(90);
    this.snow = {
      far: makeSnowflakes(140, 0.55),
      mid: makeSnowflakes(160, 0.85),
      near: makeSnowflakes(115, 1.25),
    };
    this.fogWisps = makeFogWisps(10);
    this.forest = {
      fog: makeForestFog(11),
      fireflies: makeFireflies(75),
      leaves: makeLeaves(42),
    };
    this.city = {
      mist: makeIvoryMist(7),
      leaves: makeIvoryLeaves(54),
      motes: makeIvoryMotes(40),
      flocks: makeCityFlocks(3),
      nazgul: { active: null, nextAt: Infinity },
    };
    this.sprites = {};
    this.spriteErrors = [];
    this.attackAnims = new Map(); // spelar-id -> { started, slot } for attackanimationen
    this.hurtAnims = new Map(); // kort traffreaktion efter en oblockerad traff
    this.deathAnims = new Map(); // KO-serien halls kvar tills respawn
    this.iceSpikeCasts = new Map(); // spelar-id -> starttid for den korta bla kastarglodden
    this.hpTrails = new Map(); // spelar-id -> eftersladdning pa halsomataren
    this.buffs = new Map(); // spelar-id -> starttid for upplocks-effekten (blink + vaxt)
    this.arena = null; // bakgrundsbilden, laddas asynkront
    this.stormArena = null;
    this.darkStormArena = null;
    this.sakuraWeather = {
      key: '', startedAt: 0, storms: [], wind: 0, windStartedAt: 0,
      cloud: 0, rain: 0, elapsedMs: 0,
      farDrops: makeSakuraDrops(460), nearDrops: makeSakuraDrops(210),
      petals: makeSakuraPetals(160),
      splashPoints: [],
    };
    this.arenaAsset = '';
    this.theme = ''; // satts av setArena, se MAPS[].theme
    this.arenaLoadId = 0;
    this.platforms = MAP.platforms;
    this.world = WORLD;
    this.layout = null;
    this.terrain = [];
    this.terrainImages = new Map();
    this.camera = null;
    this.platformGuides = true; // window.vvc.renderer.platformGuides = false stanger av markeringarna
    this.powerupSprites = {}; // sort -> bild, laddas asynkront
    this.axe = null; // Vikings kastade yxa
    this.harpoon = null; // Vikings kastade harpun (kroken pa a4)
    this.iceSpikes = []; // Vikings isspikar (a5), liten till stor
    this.sandBlast = []; // Cleos sandblast-animation
    this.shieldIcon = null; // Cleos Power shield-ikon
    this.sunFireBall = null; // Cleos laddade Sun fire-boll
    this.sunFireChanneling = null; // Cleos pose medan Sun fire laddas
    this.sunFireProjectile = null; // Cleos flygande Sun fire-projektil
    this.mushroom = null; // Vikings flugsvamp
    this.silhouettes = new Map(); // bild -> farg -> fardig rod hinna (byggs en gang)
    this.dioraScaledSprites = new WeakMap(); // Dioras statusbilder i faktisk ritstorlek
    this.dioraFlashSprites = new Map(); // farg -> fardigrastrerad radial ljusstot
    this.dioraLinkStates = new Map(); // Diora ID -> current target and acquisition time
    this.dioraLinks = []; // resolved links shared by the body and foreground passes
    this.cleoFxSprites = new Map(); // fardigrastrerade glod-, sigill- och partikelbilder
    this.cleoScaledSprites = new WeakMap(); // Cleos stora kallbilder i faktisk ritstorlek
    this.vikingFxSprites = new Map(); // Vikings statiska glod- och dimlager
    this.mapFxSprites = new Map(); // ateranvanda dim- och ljusgradienter for arenorna
    this.shake = { amp: 0, x: 0, y: 0, phase: 0 }; // skarmskak, se punch()
    this.selfId = 0; // satts vid varje draw()
    this.localPlayerIds = new Set();
    this.playersById = new Map();
    this.playerPlates = new Map();
    this.localFrames = new Map();
    this.localSeats = new Map();
    this.outlineSprites = new WeakMap();
    this.outlineOpacity = new Map();
    this.decorationLayer = document.createElement('canvas');
    this.comboHit = { id: 0, until: 0 }; // vems nasta skadesiffra som ar en finisher
    this.debug = false; // window.vvc.renderer.debug = true ritar ut traffytorna
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    // Bara manifest + idle ar ett startkrav. Resten laddas separat efterat, sa
    // en trasig animationsruta aldrig tar bort en redan fungerande fighter.
    this.ready = this.loadCoreSprites();
    this.animationsReady = this.ready.then(() => this.loadSpriteAnimations(), () => undefined);
    this.setArena(DEFAULT_ARENA_ASSET, 'nordic');
    for (const kind of Object.values(POWERUP_KINDS)) {
      loadImage(kind.sprite)
        .then((img) => (this.powerupSprites[kind.id] = img))
        .catch((err) => console.warn(`Kunde inte ladda ${kind.id}:`, err.message));
    }
    loadImage('/assets/viking/axe_throw.png')
      .then((img) => (this.axe = img))
      .catch((err) => console.warn('Kunde inte ladda yxa:', err.message));
    loadImage('/assets/viking_harpoon_projectile.png')
      .then((img) => (this.harpoon = img))
      .catch((err) => console.warn('Kunde inte ladda harpun:', err.message));
    Promise.all(
      Array.from({ length: ABILITY_TUNING.iceSpikes.count }, (_, i) => loadImage(`/assets/viking/ice_spikes/ice_spike_${i + 1}.png`)),
    )
      .then((imgs) => (this.iceSpikes = imgs))
      .catch((err) => console.warn('Kunde inte ladda isspikar:', err.message));
    Promise.all([1, 2, 3].map((n) => loadImage(`/assets/cleo/sand_blast${n}.png`)))
      .then((imgs) => (this.sandBlast = imgs))
      .catch((err) => console.warn('Kunde inte ladda sandblast:', err.message));
    loadImage('/assets/cleo_shield_icon.png')
      .then((img) => (this.shieldIcon = img))
      .catch((err) => console.warn('Kunde inte ladda shield-ikon:', err.message));
    loadImage('/assets/cleo/sun_fire_ball.png')
      .then((img) => (this.sunFireBall = img))
      .catch((err) => console.warn('Kunde inte ladda Sun fire-boll:', err.message));
    loadImage('/assets/cleo/sun_fire_channeling.png')
      .then((img) => (this.sunFireChanneling = img))
      .catch((err) => console.warn('Kunde inte ladda Sun fire-channeling:', err.message));
    loadImage('/assets/cleo/sun_fire_projectile.png')
      .then((img) => (this.sunFireProjectile = img))
      .catch((err) => console.warn('Kunde inte ladda Sun fire-projektil:', err.message));
    loadImage('/assets/mushroom.png')
      .then((img) => (this.mushroom = img))
      .catch((err) => console.warn('Kunde inte ladda flugsvamp:', err.message));
  }

  /**
   * Kartans bakgrund. `asset` ar bilden (tom strang for kartor som ritar hela
   * bakgrunden sjalva) och `theme` avgor vilka levande lager som laggs pa -
   * snon i fjorden, eldflugorna i skogen, faglarna over Ivory city. Anropas varje
   * bildruta, sa allt arbete ligger bakom en jamforelse.
   */
  setArena(asset = DEFAULT_ARENA_ASSET, theme = 'nordic') {
    if (asset === this.arenaAsset && theme === this.theme) return;
    const wasIvoryCity = this.isIvoryCityArena();
    const loadId = ++this.arenaLoadId;
    this.arenaAsset = asset;
    this.theme = theme;
    this.arena = null;
    this.stormArena = null;
    this.darkStormArena = null;
    this.resetSakuraWeather();

    if (this.isIvoryCityArena()) this.primeNazgul(performance.now(), wasIvoryCity);
    else this.city.nazgul.active = null;

    if (!asset) return;
    loadImage(asset)
      .then((img) => {
        if (loadId === this.arenaLoadId) this.arena = img;
      })
      .catch((err) => {
        if (loadId === this.arenaLoadId) console.warn('Kunde inte ladda arena:', err.message);
      });
    if (theme === 'sakura') {
      loadImage(SAKURA_STORM_ASSET)
        .then((img) => {
          if (loadId === this.arenaLoadId) this.stormArena = img;
        })
        .catch((err) => console.warn('Kunde inte ladda stormbakgrund:', err.message));
      loadImage(SAKURA_DARK_STORM_ASSET)
        .then((img) => {
          if (loadId === this.arenaLoadId) this.darkStormArena = img;
        })
        .catch((err) => console.warn('Kunde inte ladda mork stormbakgrund:', err.message));
    }
  }

  resetSakuraWeather() {
    const weather = this.sakuraWeather;
    weather.key = '';
    weather.startedAt = 0;
    weather.storms = [];
    weather.wind = 0;
    weather.windStartedAt = 0;
    weather.cloud = 0;
    weather.rain = 0;
    weather.elapsedMs = 0;
  }

  updateSakuraWeather(match, now = Date.now()) {
    if (this.theme !== 'sakura' || match?.phase !== MATCH_PHASES.playing) {
      this.resetSakuraWeather();
      return;
    }
    const weather = this.sakuraWeather;
    const key = `${match.id ?? 'legacy'}:${match.roundId ?? 0}`;
    const training = match.mode === MATCH_MODES.training;
    if (key !== weather.key) {
      weather.key = key;
      weather.startedAt = training && Number(match.countdownEndsAt) > 0
        ? Number(match.countdownEndsAt)
        : Number(match.matchEndsAt) > 0
          ? Number(match.matchEndsAt) - MATCH_DURATION_MS : now;
      weather.storms = training ? [] : makeSakuraStorms(key);
    }
    weather.elapsedMs = Math.max(0, now - weather.startedAt);
    const state = training
      ? sakuraTrainingWeatherAt(weather.elapsedMs)
      : sakuraWeatherAt(weather.storms, weather.elapsedMs);
    weather.wind = state.wind;
    if (training) {
      weather.windStartedAt = Math.floor(weather.elapsedMs / SAKURA_TRAINING_CYCLE_MS)
        * SAKURA_TRAINING_CYCLE_MS + SAKURA_TRAINING_CLEAR_MS;
    } else if (weather.wind > 0) {
      for (let i = weather.storms.length - 1; i >= 0; i--) {
        if (weather.storms[i].start <= weather.elapsedMs) {
          weather.windStartedAt = weather.storms[i].start;
          break;
        }
      }
    }
    weather.cloud = state.cloud;
    weather.rain = state.rain;
  }

  isNordicArena() {
    return this.theme === 'nordic';
  }

  isForestArena() {
    return this.theme === 'forest';
  }

  isIvoryCityArena() {
    return this.theme === 'ivoryCity';
  }

  setMapLayout(layout = MAP) {
    if (this.layout === layout) return;
    this.layout = layout;
    this.platforms = layout.platforms ?? MAP.platforms;
    this.world = layout.world ?? WORLD;
    this.terrain = layout.terrain ?? [];
    this.camera = null;
    this.sakuraWeather.splashPoints = this.theme === 'sakura'
      ? makeSakuraSplashPoints(this.platforms, this.world.w, 86) : [];
    for (const piece of this.terrain) {
      if (this.terrainImages.has(piece.asset)) continue;
      this.terrainImages.set(piece.asset, null);
      loadImage(piece.asset)
        .then((img) => this.terrainImages.set(piece.asset, img))
        .catch((err) => console.warn(`Kunde inte ladda terrang ${piece.asset}:`, err.message));
    }
  }

  updateCamera(players, dt) {
    if (!this.layout?.camera) return;
    const active = players.filter((p) => !p.d);
    const subjects = active.length ? active : players;
    let targetX = this.world.w / 2;
    let targetY = this.world.h / 2;
    let targetZoom = 1;
    let localX = targetX;
    let localY = targetY;
    let desiredFocus = 0;
    const visibleW = this.canvas.width / this.scale;
    const visibleH = this.canvas.height / this.scale;
    const edgePad = 2; // undvik tunna svarta rasterkanter vid avrundning
    // Vid delad skarm maste bada lokala spelarna kunna rymmas i bredd.
    // Da far korta staplar ovanfor och under kartan vara synliga.
    const sharedScreen = this.localPlayerIds.size > 1;
    const minZoom = Math.max(
      sharedScreen ? 0.5 : 0.85,
      (this.canvas.width + edgePad * 2) / (this.scale * this.world.w),
      sharedScreen ? 0 : (this.canvas.height + edgePad * 2) / (this.scale * this.world.h),
    );
    if (subjects.length) {
      const xs = subjects.map((p) => p.x + PLAYER.w / 2);
      const ys = subjects.map((p) => p.y + PLAYER.h / 2);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      targetX = (minX + maxX) / 2;
      targetY = (minY + maxY) / 2;
      // Zooma bara ut nar gruppen behover mer plats. Zoom in vid narstrid
      // gor varje liten positionskorrigering storre och ger sjosjuk kansla.
      targetZoom = Math.max(minZoom, Math.min(1, visibleW / (maxX - minX + 500), visibleH / (maxY - minY + 300)));
      const locals = subjects.filter((p) => this.localPlayerIds.has(p.i));
      if (locals.length) {
        localX = locals.reduce((sum, p) => sum + p.x + PLAYER.w / 2, 0) / locals.length;
        localY = locals.reduce((sum, p) => sum + p.y + PLAYER.h / 2, 0) / locals.length;
        // Byt gradvis fran gruppens mitt till lokal spelare nar alla inte
        // langre ryms bekvamt i bild. Smoothstep ger mjuka andpunkter.
        const followStart = visibleW / minZoom - 650;
        const followEnd = visibleW / minZoom - 150;
        const t = Math.max(0, Math.min(1, (maxX - minX - followStart) / (followEnd - followStart)));
        desiredFocus = t * t * (3 - 2 * t);
      }
    }
    const elapsed = Math.max(0, dt);
    const focus = 1 - Math.exp(-elapsed / 260);
    const currentFocus = this.camera ? this.camera.focus ?? desiredFocus : desiredFocus;
    const blendedFocus = currentFocus + (desiredFocus - currentFocus) * focus;
    targetX += (localX - targetX) * blendedFocus;
    targetY += (localY - targetY) * blendedFocus;
    // Om en spelare saknas under en ogonblicksbild ska kameran inte aka till
    // kartans mitt och tillbaka.
    if (!subjects.length && this.camera) {
      targetX = this.camera.x;
      targetY = this.camera.y;
      targetZoom = this.camera.zoom;
    }
    if (!this.camera) this.camera = { x: targetX, y: targetY, zoom: targetZoom, focus: blendedFocus };
    this.camera.focus = blendedFocus;
    // En liten fri zon tar bort natjitter. Den storre lodrata zonen later
    // figurer hoppa mellan plattformar utan att hela arenan guppar med.
    const horizontalSlack = Math.min(65, visibleW / this.camera.zoom * 0.045);
    const verticalSlack = Math.min(135, visibleH / this.camera.zoom * 0.15);
    const dx = targetX - this.camera.x;
    const dy = targetY - this.camera.y;
    const followX = this.camera.x + Math.sign(dx) * Math.max(0, Math.abs(dx) - horizontalSlack);
    const followY = this.camera.y + Math.sign(dy) * Math.max(0, Math.abs(dy) - verticalSlack);
    const moveX = 1 - Math.exp(-elapsed / 160);
    const moveY = 1 - Math.exp(-elapsed / 240);
    const zoom = 1 - Math.exp(-elapsed / 400);
    this.camera.x += (followX - this.camera.x) * moveX;
    this.camera.y += (followY - this.camera.y) * moveY;
    if (Math.abs(targetZoom - this.camera.zoom) > 0.015) {
      this.camera.zoom += (targetZoom - this.camera.zoom) * zoom;
    }
    this.camera.zoom = Math.max(minZoom, this.camera.zoom);
    const scale = this.scale * this.camera.zoom;
    const centerX = this.offsetX + 800 * this.scale;
    const centerY = this.offsetY + 450 * this.scale;
    const minX = (centerX + edgePad) / scale;
    const maxX = this.world.w - (this.canvas.width - centerX + edgePad) / scale;
    const minY = (centerY + edgePad) / scale;
    const maxY = this.world.h - (this.canvas.height - centerY + edgePad) / scale;
    this.camera.x = minX <= maxX ? Math.max(minX, Math.min(maxX, this.camera.x)) : (minX + maxX) / 2;
    this.camera.y = minY <= maxY ? Math.max(minY, Math.min(maxY, this.camera.y)) : (minY + maxY) / 2;
  }

  guideLight() {
    if (this.isForestArena()) return '185,255,190';
    if (this.isNordicArena()) return '210,245,255';
    if (this.isIvoryCityArena()) return '255,226,158'; // guld mot vit sten
    return GUIDE.light;
  }

  /**
   * En fargad kopia av en bild, klippt mot bildens egen form: allt som ar
   * genomskinligt forblir genomskinligt. Anvands for att lagga en rod hinna
   * over hela figuren utan att fargen smetar ut over bakgrunden. Resultatet
   * cachas - bilderna byts aldrig.
   */
  silhouette(img, color) {
    let byColor = this.silhouettes.get(img);
    if (!byColor) {
      byColor = new Map();
      this.silhouettes.set(img, byColor);
    }
    let canvas = byColor.get(color);
    if (canvas) return canvas;

    canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const g = canvas.getContext('2d');
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, canvas.width, canvas.height);
    byColor.set(color, canvas);
    return canvas;
  }

  async loadCoreSprites() {
    const entries = await Promise.all(
      FIGHTER_IDS.map(async (team) => {
        const dir = `/assets/${team}`;
        try {
          const response = await fetch(spriteAssetUrl(`${dir}/manifest.json`), { cache: 'no-cache' });
          if (!response.ok) throw new Error(`manifest HTTP ${response.status}`);
          const manifest = await response.json();
          if (!manifest?.idle) throw new Error('manifestet saknar idle');
          const idle = await loadImage(spriteAssetUrl(`${dir}/${manifest.idle}`));
          return [team, {
            manifest,
            idle,
            attackSets: {},
            fx: {},
            run: { frames: [], meta: null },
            stunned: null,
            stunnedAboveHead: null,
            shieldCharge: null,
          }];
        } catch (error) {
          throw new Error(`Kunde inte ladda grundsprite for ${team}: ${error.message}`, { cause: error });
        }
      }),
    );
    this.sprites = Object.fromEntries(entries);
  }

  async loadSpriteAnimations() {
    await Promise.all(
      Object.entries(this.sprites).map(([team, sprite]) => this.loadTeamSpriteAnimations(team, sprite)),
    );
  }

  async loadTeamSpriteAnimations(team, sprite) {
    const dir = `/assets/${team}`;
    const manifest = sprite.manifest;
    const attackSpec = manifest.attack;
    const attackEntries = (Array.isArray(attackSpec) ? [['default', attackSpec]] : Object.entries(attackSpec ?? {})).map(
      ([slot, spec]) => [slot, Array.isArray(spec) ? { files: spec, meta: null } : { files: spec.files, meta: spec }],
    );
    const attackJobs = attackEntries.map(async ([slot, { files, meta }]) => {
      try {
        const frames = await Promise.all((files ?? []).map((file) => loadImage(spriteAssetUrl(`${dir}/${file}`))));
        if (frames.length) sprite.attackSets[slot] = { frames, meta };
      } catch (error) {
        this.reportSpriteError(team, `attack ${slot}`, error);
      }
    });

    const runSpec = manifest.run;
    const runFiles = Array.isArray(runSpec) ? runSpec : runSpec?.files;
    const runJob = (async () => {
      if (!runFiles?.length) return;
      try {
        sprite.run = {
          frames: await Promise.all(runFiles.map((file) => loadImage(spriteAssetUrl(`${dir}/${file}`)))),
          meta: Array.isArray(runSpec) ? null : runSpec,
        };
      } catch (error) {
        this.reportSpriteError(team, 'run', error);
      }
    })();

    const optionalJobs = [
      ['stunned', manifest.stunned?.file],
      ['stunnedAboveHead', manifest.stunnedAboveHead],
      ['shieldCharge', manifest.shieldCharge?.file],
      ['chamberOff', manifest.chamberOff],
    ].map(async ([property, file]) => {
      if (!file) return;
      try {
        sprite[property] = await loadImage(spriteAssetUrl(`${dir}/${file}`));
      } catch (error) {
        this.reportSpriteError(team, property, error);
      }
    });

    const fxJobs = Object.entries(manifest.fx ?? {}).map(async ([name, file]) => {
      try {
        sprite.fx[name] = await loadImage(spriteAssetUrl(`${dir}/${file}`));
      } catch (error) {
        this.reportSpriteError(team, `fx ${name}`, error);
      }
    });

    const poseFiles = [...new Set(Object.values(manifest.polish ?? {}).flat())];
    const poseJobs = poseFiles.map(async (file) => {
      try {
        sprite.poses ??= {};
        sprite.poses[file] = await loadImage(spriteAssetUrl(`${dir}/${file}`));
      } catch (error) { this.reportSpriteError(team, file, error); }
    });

    await Promise.all([...attackJobs, runJob, ...optionalJobs, ...fxJobs, ...poseJobs]);
    if (team === 'diora') {
      for (let frame = 1; frame <= 3; frame++) {
        if (sprite.fx[`barrier${frame}`]) this.dioraScaledSprite(sprite.fx[`barrier${frame}`], 100, 110);
        if (sprite.fx[`tonic${frame}`]) this.dioraScaledSprite(sprite.fx[`tonic${frame}`], 32, 32);
      }
      for (const color of [DIORA_FX.lifeCore, DIORA_FX.gold, DIORA_FX.enemy, DIORA_FX.ampouleEnemy]) this.dioraFlashSprite(color);
      dioraCloudAtlas();
      dioraCloudAtlas(true);
    }
  }

  reportSpriteError(team, part, error) {
    const message = `Kunde inte ladda ${team} ${part}: ${error.message}`;
    this.spriteErrors.push({ team, part, message });
    console.error(message);
  }

  resize() {
    const cssW = Math.max(1, this.canvas.clientWidth || WORLD.w);
    const cssH = Math.max(1, this.canvas.clientHeight || WORLD.h);
    // Grundvyn ar 1600x900. Fler an 1920x1080 interna pixlar gor de stora
    // canvaslagren dyrbara utan att tillfora mycket detalj i den har 2D-grafiken.
    const maxPixels = 1920 * 1080;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(maxPixels / (cssW * cssH)));
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;

    this.scale = Math.min(w / WORLD.w, h / WORLD.h);
    this.offsetX = Math.round((w - WORLD.w * this.scale) / 2);

    const spareY = h - WORLD.h * this.scale;
    const portrait = cssH > cssW * 1.08;
    this.offsetY = Math.round(portrait ? Math.min(Math.max(spareY * 0.22, 0), 96 * dpr) : spareY / 2);
  }

  // --------------------------------------------------------------- effekter

  addFx(fx) {
    const t = performance.now();
    const color = fx.team ? TEAMS[fx.team].color : '#ffffff';
    const frontStart = this.effects.length;
    const behindStart = this.behindEffects.length;

    switch (fx.k) {
      case 'corvin_fire': {
        const threading = fx.abilityId === 'threadingShot';
        const slot = threading ? 'a2' : 'a1';
        this.attackAnims.set(fx.id, { started: t, slot });
        this.effects.push({ kind: 'corvin_sheet', file: 'muzzle', x: fx.x + fx.f * 25, y: fx.y, f: fx.f, born: t, life: threading ? 170 : 130, size: threading ? 52 : 38 });
        break;
      }
      case 'corvin_step':
        this.effects.push({ kind: 'corvin_sheet', file: 'stepOut', x: fx.fromX, y: fx.fromY, f: fx.f, born: t, life: 230, size: 86 });
        this.effects.push({ kind: 'corvin_sheet', file: 'stepIn', x: fx.x, y: fx.y, f: fx.f, born: t, life: 240, size: 86 });
        break;
      case 'corvin_reload':
        this.effects.push({ kind: 'corvin_sheet', file: 'returnLock', x: fx.x + fx.f * 20, y: fx.y, f: fx.f, born: t, life: 180, size: 32 });
        break;
      case 'lightning_warning':
        this.effects.push({ kind: 'lightning_warning', x: fx.x, y: fx.y, born: t, life: 1100 });
        break;
      case 'lightning_strike':
        this.effects.push({ kind: 'lightning_strike', x: fx.x, y: fx.y, born: t, life: 450 });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 580, r0: 8, r1: 105, color: '#b8eaff' });
        break;
      case 'lightning_hit':
        this.hurtAnims.set(fx.id, { started: t, frame: 0 });
        this.effects.push({ kind: 'float', x: fx.x, y: fx.y - 22, born: t, life: 800, text: `-${fx.dmg}`, size: 23, color: '#d8f6ff', pop: true });
        if (this.isLocalPlayer(fx.id)) this.punch(4);
        break;
      case 'diora_heal':
        if (fx.abilityId === 'lifeSerum' && fx.by) this.attackAnims.set(fx.by, { started: t, slot: 'a1' });
        this.effects.push({ kind: 'diora_sheet', x: fx.x, y: fx.y + 8, born: t, life: 1000, prefix: 'life_ring', count: 3, w: 105, h: 105 });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 520, r0: 8, r1: 52, color: DIORA_FX.life });
        this.effects.push({ kind: 'diora_flash', x: fx.x, y: fx.y, born: t, life: 260, r: 90, color: DIORA_FX.lifeCore });
        this.dioraBurst(fx.x, fx.y, 16, DIORA_FX.life, 3.5, 0, -2.8);
        if (fx.amount > 0) this.effects.push({ kind: 'float', x: fx.x, y: fx.y - 20, born: t, life: 850, text: `+${fx.amount}`, size: 22, color: DIORA_FX.lifeCore, pop: true });
        break;
      case 'diora_barrier':
        if (fx.by) this.attackAnims.set(fx.by, { started: t, slot: 'a2' });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 520, r0: 12, r1: 58, color: DIORA_FX.gold });
        this.dioraBurst(fx.x, fx.y, 14, DIORA_FX.gold, 3.2, 0, -1.6);
        this.effects.push({ kind: 'float', x: fx.x, y: fx.y - 25, born: t, life: 800, text: `BARRIER ${fx.amount}`, size: 17, color: DIORA_FX.gold });
        break;
      case 'diora_barrier_hit':
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 340, r0: 30, r1: 48, color: DIORA_FX.gold });
        this.dioraBurst(fx.x, fx.y, 10, DIORA_FX.gold, 4, 0, -1);
        break;
      case 'diora_tonic':
        if (fx.by) this.attackAnims.set(fx.by, { started: t, slot: 'a3' });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 600, r0: 7, r1: 60, color: DIORA_FX.life });
        this.dioraBurst(fx.x, fx.y, 18, DIORA_FX.gold, 3.8, 0, -3);
        this.effects.push({ kind: 'float', x: fx.x, y: fx.y - 28, born: t, life: 900, text: 'BATTLE TONIC', size: 17, color: DIORA_FX.lifeCore });
        break;
      case 'diora_powerup_store': {
        const powerup = POWERUP_KINDS[fx.powerup];
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 420, r0: 7, r1: 48, color: powerup?.ring ?? DIORA_FX.gold });
        this.dioraBurst(fx.x, fx.y, 14, powerup?.ring ?? DIORA_FX.gold, 3.2, 0, -2.5);
        this.effects.push({ kind: 'float', x: fx.x, y: fx.y - 12, born: t, life: 850, text: 'STORED', size: 18, color: DIORA_FX.lifeCore });
        break;
      }
      case 'diora_ampoule': {
        if (fx.by) this.attackAnims.set(fx.by, { started: t, slot: 'a4' });
        const hasTravel = Number.isFinite(fx.sx) && Number.isFinite(fx.sy) && Math.hypot(fx.x - fx.sx, fx.y - fx.sy) > 4;
        const travelMs = hasTravel ? 300 : 0;
        const impactAt = t + travelMs;
        if (hasTravel) {
          this.effects.push({ kind: 'diora_projectile', x: fx.sx, y: fx.sy, tx: fx.x, ty: fx.y, born: t, life: travelMs, prefix: 'ampoule', count: 1, w: 72, h: 72 });
        }
        this.effects.push({ kind: 'diora_cloud', x: fx.x, y: fx.y + PLAYER.h / 2, born: impactAt, life: fx.durationMs ?? 10000, r: fx.r ?? 105, essential: true });
        const ampouleColor = DIORA_FX.gold; // Resolved from the viewer's battle side when drawn.
        this.effects.push({ kind: 'diora_flash', x: fx.x, y: fx.y, born: impactAt, life: 320, r: fx.r ?? 105, color: ampouleColor });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: impactAt, life: 620, r0: 9, r1: fx.r ?? 105, color: ampouleColor });
        if (!hasTravel) this.dioraBurst(fx.x, fx.y, 22, ampouleColor, 5, 0, -2);
        break;
      }
      case 'diora_panacea_start':
        if (fx.id) this.attackAnims.set(fx.id, { started: t, slot: 'a5' });
        this.effects.push({ kind: 'diora_panacea_impact', x: fx.x, y: fx.y, born: t, life: 440, color: DIORA_FX.gold, start: true });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 650, r0: 8, r1: 76, color: DIORA_FX.gold });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t + 110, life: 620, r0: 8, r1: 62, color: DIORA_FX.life });
        this.effects.push({ kind: 'diora_flash', x: fx.x, y: fx.y, born: t, life: 240, r: 95, color: DIORA_FX.lifeCore });
        this.dioraBurst(fx.x, fx.y, 22, DIORA_FX.gold, 4.8, 0, -2.2);
        break;
      case 'diora_panacea_orb': {
        const travelMs = ABILITY_TUNING.diora.panaceaOrbTravelMs;
        const impactAt = t + travelMs;
        this.effects.push({ kind: 'diora_orb', x: fx.x, y: fx.y, tx: fx.tx, ty: fx.ty, born: t, life: travelMs, prefix: 'panacea_orb', count: 3, w: 84, h: 84, color: fx.hostile ? DIORA_FX.enemy : DIORA_FX.gold });
        this.effects.push({ kind: 'diora_sheet', x: fx.tx, y: fx.ty, born: impactAt, life: 420, prefix: 'panacea_hit', count: 3, w: 118, h: 118 });
        const orbColor = fx.hostile ? DIORA_FX.enemy : DIORA_FX.gold;
        this.effects.push({ kind: 'diora_panacea_impact', x: fx.tx, y: fx.ty, born: impactAt, life: 430, color: orbColor });
        this.effects.push({ kind: 'blink_line', x: fx.x, y: fx.y, tx: fx.tx, ty: fx.ty, born: t, life: travelMs, color: orbColor });
        this.effects.push({ kind: 'diora_flash', x: fx.tx, y: fx.ty, born: impactAt, life: 240, r: 110, color: orbColor });
        this.effects.push({ kind: 'ring', x: fx.tx, y: fx.ty, born: impactAt, life: 430, r0: 5, r1: 64, color: orbColor });
        this.dioraBurst(fx.tx, fx.ty, 18, orbColor, 5, 0, -2, travelMs);
        break;
      }
      case 'diora_panacea_end':
        if (fx.interrupted) this.effects.push({ kind: 'float', x: fx.x, y: fx.y - 20, born: t, life: 800, text: 'INTERRUPTED', size: 18, color: DIORA_FX.enemy });
        break;
      case 'kaida_cast': {
        if (fx.slot === 'a1') {
          this.effects.push({ kind: 'ring', x: fx.x + fx.f * 24, y: fx.y, born: t, life: 250, r0: 6, r1: 43, color: KAIDA_FX.wind });
          this.kaidaBurst(fx.x + fx.f * 22, fx.y, 13, KAIDA_FX.core, 4.2, fx.f * 2.2, -1.1);
        } else if (fx.slot === 'a2') {
          this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 420, r0: 12, r1: 42, color: KAIDA_FX.steel });
          this.effects.push({ kind: 'float', x: fx.x, y: Math.max(55, fx.y - 78), born: t, life: 900, text: 'Deflect', size: 24, color: KAIDA_FX.core, pop: true });
        } else if (fx.slot === 'a3') {
          this.behindEffects.push({ kind: 'kaida_sheet', x: fx.x - fx.f * 35, y: fx.y + 8, f: fx.f, born: t, life: 340, prefix: 'wind_trail', count: 3, w: 190, h: 95 });
          this.kaidaBurst(fx.x, fx.y + 12, 14, KAIDA_FX.wind, 4.5, -fx.f * 2.4, -0.9);
        } else if (fx.slot === 'a4') {
          this.effects.push({ kind: 'ring', x: fx.x, y: fx.y + 10, born: t, life: 360, r0: 8, r1: 48, color: KAIDA_FX.wind });
          this.kaidaBurst(fx.x, fx.y + 12, 13, KAIDA_FX.core, 3.8, 0, -3.5);
        } else {
          this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 260, r: 110, color: KAIDA_FX.wind });
          this.kaidaBurst(fx.x, fx.y, 16, KAIDA_FX.wind, 3.7, 0, -2);
        }
        break;
      }
      case 'kaida_deflect':
        this.effects.push({ kind: 'kaida_sheet', x: fx.x, y: fx.y, f: fx.f, born: t, life: 420, prefix: 'deflect_flash', count: 3, w: 170, h: 85 });
        this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 230, r: 145, color: KAIDA_FX.core });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 350, r0: 8, r1: 55, color: KAIDA_FX.wind });
        this.kaidaBurst(fx.x, fx.y, 18, KAIDA_FX.wind, 5.2, 0, -1.8);
        if (this.isLocalPlayer(fx.id)) this.punch(3);
        break;
      case 'kaida_crescent_hit':
        this.effects.push({ kind: 'kaida_sheet', x: fx.x, y: fx.y, f: fx.f, born: t, life: 380, prefix: 'crescent_hit', count: 3, w: 180, h: 90 });
        this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 180, r: 110, color: KAIDA_FX.wind });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 350, r0: 5, r1: 47, color: KAIDA_FX.core });
        this.kaidaBurst(fx.x, fx.y, 16, KAIDA_FX.wind, 5, fx.f, -1.5);
        if (this.isLocalPlayer(fx.by)) this.punch(2.5);
        break;
      case 'kaida_impact':
        // Bildens marklinje ligger vid pixel 118 av 128, nara nederkanten.
        // Med 118 px i varlden hamnar den pa fx.y nar bildcentrum ar 50 px ovanfor.
        this.effects.push({ kind: 'kaida_sheet', x: fx.x, y: fx.y - 50, f: fx.f, born: t, life: 470, prefix: 'falling_impact', count: 3, w: 235, h: 118 });
        this.effects.push({ kind: 'flash', x: fx.x, y: fx.y - 15, born: t, life: 250, r: 185, color: KAIDA_FX.wind });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y - 5, born: t, life: 500, r0: 12, r1: 90, color: KAIDA_FX.core });
        this.kaidaBurst(fx.x, fx.y - 10, 28, KAIDA_FX.wind, 6.2, 0, -3.1);
        this.kaidaBurst(fx.x, fx.y - 10, 12, KAIDA_FX.core, 4, 0, -4.3);
        if (this.isLocalPlayer(fx.id)) this.punch(5);
        break;
      case 'kaida_horizon':
        this.effects.push({ kind: 'kaida_sheet', x: fx.x + fx.f * 230, y: fx.y, f: fx.f, born: t, life: 600, prefix: 'horizon_slash', count: 4, w: 520, h: 130 });
        this.effects.push({ kind: 'blink_line', x: fx.x, y: fx.y, tx: fx.x + fx.f * 460, ty: fx.y, born: t, life: 400, color: KAIDA_FX.core });
        this.effects.push({ kind: 'flash', x: fx.x + fx.f * 220, y: fx.y, born: t, life: 280, r: 220, color: KAIDA_FX.wind });
        this.kaidaBurst(fx.x + fx.f * 30, fx.y, 24, KAIDA_FX.core, 6.3, fx.f * 3, -1.7);
        if (this.isLocalPlayer(fx.id)) this.punch(7);
        break;
      case 'swing':
        // Startar attackanimationen for den spelare som slog. Lag med egen
        // grafik svingar redan sitt vapen - da vore den ritade bagen dubbelt.
        if (fx.id) this.attackAnims.set(fx.id, { started: t, slot: fx.slot ?? 'default' });
        if (this.debug && fx.bw) {
          // Exakt den ruta servern provade traffen mot.
          this.effects.push({ kind: 'box', x: fx.bx, y: fx.by, w: fx.bw, h: fx.bh, born: t, life: 450, color: '#ff5f8f' });
        }
        if (!this.sprites[fx.team]) {
          this.effects.push({ kind: 'swing', x: fx.x, y: fx.y, f: fx.f, born: t, life: 170, color });
        }
        if (fx.team === 'viking') {
          const shield = fx.slot === 'm2';
          const cfg = shield ? VIKING_MELEE_FX.shield : VIKING_MELEE_FX.axe;
          this.behindEffects.push({
            kind: shield ? 'viking_shield_bash' : 'viking_axe_swing',
            x: fx.x,
            y: fx.y,
            f: fx.f,
            born: t,
            life: cfg.life,
          });
          if (shield) {
            this.effects.push({ kind: 'ring', x: fx.x + fx.f * 30, y: fx.y, born: t, life: 180, r0: 4, r1: 24, color: cfg.impact });
          } else {
            this.burst(fx.x + fx.f * 28, fx.y - 5, 7, cfg.glow, 2.8, fx.f * 1.3, -1.4);
          }
        }
        if (fx.team === 'cleo') {
          const kick = fx.slot === 'm2';
          const cfg = kick ? CLEO_MELEE_FX.kick : CLEO_MELEE_FX.punch;
          this.behindEffects.push({
            kind: kick ? 'cleo_kick_sweep' : 'cleo_punch_sweep',
            x: fx.x,
            y: fx.y,
            f: fx.f,
            born: t,
            life: cfg.life,
          });
          this.burst(
            fx.x + fx.f * (kick ? 36 : 27),
            fx.y + (kick ? 16 : -6),
            kick ? 9 : 7,
            kick ? CLEO_FX.rose : CLEO_FX.gold,
            kick ? 3.4 : 2.9,
            fx.f * 1.6,
            kick ? -0.5 : -1.6,
          );
        }
        if (fx.team === 'kaida') {
          const scabbard = fx.slot === 'm2';
          this.behindEffects.push({ kind: 'kaida_sheet', x: fx.x + fx.f * 20, y: fx.y, f: fx.f, born: t, life: 240, prefix: 'wind_trail', count: 3, w: scabbard ? 125 : 155, h: scabbard ? 62 : 78, alpha: scabbard ? 0.5 : 0.8 });
          this.burst(fx.x + fx.f * 22, fx.y, 8, scabbard ? KAIDA_FX.steel : KAIDA_FX.wind, 3.2, fx.f * 1.5, -1.3);
        }
        if (fx.team === 'diora') {
          this.effects.push({ kind: 'diora_sheet', x: fx.x + fx.f * 27, y: fx.y, f: fx.f, born: t, life: 240, prefix: fx.slot === 'm2' ? 'scepter_pulse' : 'staff_trail', count: 1, w: 85, h: 85 });
        }
        break;
      case 'axe_throw':
        if (fx.id) this.attackAnims.set(fx.id, { started: t, slot: fx.slot ?? 'default' });
        this.behindEffects.push({
          kind: 'axe_throw_swoosh',
          x: fx.x,
          y: fx.y,
          f: fx.f,
          born: t,
          life: AXE_THROW_FX.swooshMs,
        });
        this.effects.push({ kind: 'ring', x: fx.x + fx.f * 22, y: fx.y, born: t, life: 220, r0: 4, r1: 30, color: AXE_THROW_FX.impact });
        this.vikingBurst(fx.x + fx.f * 18, fx.y, 13, '#d8e2f0', 3.8, fx.f * 2.2, -1.2);
        this.vikingBurst(fx.x + fx.f * 14, fx.y, 6, AXE_THROW_FX.glow, 3, fx.f * 1.4, -1.8);
        break;
      case 'axe_hit':
        this.effects.push({ kind: 'viking_flash', x: fx.x, y: fx.y, born: t, life: 220, r: 105, color: AXE_THROW_FX.glow });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 220, r0: 3, r1: 34, color: AXE_THROW_FX.core });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 340, r0: 8, r1: 54, color: AXE_THROW_FX.glow });
        this.effects.push({
          kind: 'streaks',
          x: fx.x,
          y: fx.y,
          born: t,
          life: 280,
          color: AXE_THROW_FX.impact,
          lines: Array.from({ length: 7 }, (_, i) => ({
            a: (i / 7) * Math.PI * 2 + Math.random() * 0.24,
            r: 4 + Math.random() * 12,
            len: 14 + Math.random() * 28,
          })),
        });
        this.vikingBurst(fx.x, fx.y, 16, '#d8e2f0', 5.2, 0, -1.7);
        this.vikingBurst(fx.x, fx.y, 8, AXE_THROW_FX.glow, 3.8, 0, -2.1);
        break;
      case 'sun_fire_channel':
        this.effects.push({ kind: 'solar_seal', x: fx.x, y: fx.y, born: t, life: 520 });
        this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 260, r: 100, color: SUN_FIRE_FX.gold });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 420, r0: 6, r1: 48, color: SUN_FIRE_FX.rose });
        this.cleoBurst(fx.x, fx.y, 16, SUN_FIRE_FX.gold, 3.6, 0, -1.8);
        this.cleoBurst(fx.x, fx.y, 7, SUN_FIRE_FX.core, 2.8, 0, -2.6);
        break;
      case 'sun_fire_release':
        this.behindEffects.push({ kind: 'sun_fire_recoil', x: fx.x, y: fx.y, f: fx.f, born: t, life: 360, s: fx.s ?? 0 });
        this.effects.push({ kind: 'solar_seal', x: fx.x, y: fx.y, born: t, life: 380, s: fx.s ?? 0 });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 340, r0: 8, r1: 58 + (fx.s ?? 0) * 36, color: SUN_FIRE_FX.hot });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 460, r0: 14, r1: 82 + (fx.s ?? 0) * 42, color: SUN_FIRE_FX.rose });
        this.cleoBurst(fx.x + fx.f * 18, fx.y, 24, SUN_FIRE_FX.hot, 5.4, fx.f * 2.8, -1.4);
        this.cleoBurst(fx.x + fx.f * 14, fx.y, 10, SUN_FIRE_FX.core, 4, fx.f * 2, -2.3);
        break;
      case 'sun_fire_hit':
        this.effects.push({ kind: 'solar_burst', x: fx.x, y: fx.y, born: t, life: 520, s: fx.s ?? 0 });
        this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 300, r: 280 + (fx.s ?? 0) * 220, color: SUN_FIRE_FX.hot });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 320, r0: 8, r1: 54 + (fx.s ?? 0) * 52, color: SUN_FIRE_FX.core });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 520, r0: 18, r1: 102 + (fx.s ?? 0) * 78, color: SUN_FIRE_FX.rose });
        this.cleoBurst(fx.x, fx.y, 30, SUN_FIRE_FX.hot, 7.2, 0, -2.1);
        this.cleoBurst(fx.x, fx.y, 16, SUN_FIRE_FX.core, 4.8, 0, -3);
        break;
      case 'sand_blast':
        if (fx.id) this.attackAnims.set(fx.id, { started: t, slot: fx.slot ?? 'default' });
        this.effects.push({
          kind: 'sand_blast',
          x: fx.x,
          y: fx.y,
          f: fx.f,
          born: t,
          life: 260,
          range: fx.r,
          nearHalfHeight: fx.nh,
          farHalfHeight: fx.fh,
          motes: makeSandMotes(34),
        });
        this.effects.push({ kind: 'sand_crown', x: fx.x + fx.f * 34, y: fx.y, f: fx.f, born: t, life: 360 });
        this.cleoBurst(fx.x + fx.f * 24, fx.y + 18, 18, CLEO_FX.sand, 4.8, fx.f * 2.3, -1.2);
        this.cleoBurst(fx.x + fx.f * 18, fx.y + 4, 8, CLEO_FX.rose, 3.3, fx.f * 1.6, -2);
        break;
      case 'charged_uppercut':
        // Cleo ateranvander sin knytnavessprite, medan den egna solbagen gor
        // det tydligt att detta ar den laddade specialattacken.
        if (fx.id) this.attackAnims.set(fx.id, { started: t, slot: 'm1' });
        this.effects.push({ kind: 'uppercut_swoosh', x: fx.x, y: fx.y, f: fx.f, born: t, life: 340 });
        this.effects.push({ kind: 'cleo_lotus_impact', x: fx.x + fx.f * 25, y: fx.y - 14, f: fx.f, born: t, life: 380 });
        this.effects.push({ kind: 'ring', x: fx.x + fx.f * 22, y: fx.y - 12, born: t, life: 300, r0: 5, r1: 48, color: CLEO_FX.gold });
        this.cleoBurst(fx.x + fx.f * 24, fx.y - 8, 24, CLEO_FX.gold, 5.5, fx.f * 1.9, -4.2);
        this.cleoBurst(fx.x + fx.f * 20, fx.y - 5, 10, CLEO_FX.rose, 3.8, fx.f * 1.2, -5.2);
        if (this.debug && fx.bw) this.effects.push({ kind: 'box', x: fx.bx, y: fx.by, w: fx.bw, h: fx.bh, born: t, life: 400, color: '#ffd166' });
        break;
      case 'ice_spikes': {
        const cfg = ABILITY_TUNING.iceSpikes;
        const count = fx.n ?? cfg.count;
        const range = fx.r ?? cfg.range;
        const lastRise = (count - 1) * cfg.stepMs + cfg.riseMs;
        const life = lastRise + cfg.holdMs + (count - 1) * cfg.retractStepMs + cfg.retractMs;
        if (fx.id) {
          // Ultimate-kastet ateranvander Vikings offhand/skoldattack, men gor
          // ingen extra melee-traff - det har ar enbart klientanimationen.
          this.attackAnims.set(fx.id, { started: t, slot: 'm2' });
          this.iceSpikeCasts.set(fx.id, t);
        }
        this.effects.push({
          kind: 'ice_spikes',
          x: fx.x,
          y: fx.y,
          f: fx.f,
          born: t,
          life,
          range,
          count,
          motes: makeIceSpikeMotes(count),
          spikes: Array.from({ length: count }, (_, i) => ({
            i,
            visible: 0,
            height: lerp(cfg.minHeight, cfg.maxHeight, cfg.count <= 1 ? 1 : i / (cfg.count - 1)),
            x: fx.x + fx.f * (((i + 1) / cfg.count) * range),
          })),
        });
        this.effects.push({ kind: 'viking_flash', x: fx.x + fx.f * 42, y: fx.y - 8, born: t, life: 260, r: 105, color: '#35bdff' });
        this.effects.push({ kind: 'ring', x: fx.x + fx.f * 36, y: fx.y, born: t, life: 380, r0: 6, r1: 58, color: '#bcefff' });
        this.vikingBurst(fx.x + fx.f * 38, fx.y - 4, 20, '#45caff', 4.8, fx.f * 1.5, -2.7);
        this.vikingBurst(fx.x + fx.f * 38, fx.y - 8, 9, '#e8fcff', 3.3, fx.f, -3.5);
        break;
      }
      case 'mushrooms': {
        // Svampen sticker upp och tonar bort medan en varm runring och
        // eldsprickor slar ut under vikingen. Den kvarvarande buffen ritas i
        // drawRageGlow sa att den fortsatter leva efter sjalva kastogonblicket.
        this.behindEffects.push({ kind: 'berserk_eruption', x: fx.x, y: fx.y, born: t, life: 720 });
        this.effects.push({ kind: 'mushroom', x: fx.x, y: fx.y - 10, born: t, life: 900 });
        this.effects.push({ kind: 'berserk_runes', x: fx.x, y: fx.y + PLAYER.h * 0.5, born: t, life: 900 });
        this.effects.push({ kind: 'viking_flash', x: fx.x, y: fx.y, born: t, life: 300, r: 150, color: MUSHROOM_FX.hot });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 420, r0: 10, r1: 66, color: '#ff3c28' });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 620, r0: 14, r1: 96, color: '#ff7a4d' });
        this.vikingBurst(fx.x, fx.y, 26, MUSHROOM_FX.rage, 5.2, 0, -2.2);
        this.vikingBurst(fx.x, fx.y, 14, MUSHROOM_FX.core, 3.8, 0, -3.2);
        this.effects.push({
          kind: 'float',
          x: fx.x,
          y: fx.y - 26,
          born: t,
          life: 950,
          text: 'BERSERK',
          size: 22,
          color: '#ff5a3c',
        });
        break;
      }
      case 'power_shield':
        this.effects.push({ kind: 'power_shield_burst', x: fx.x, y: fx.y, born: t, life: 620, c: fx.c ?? 3 });
        this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 280, r: 145, color: CLEO_FX.rose });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 560, r0: 12, r1: 82, color: CLEO_FX.gold });
        this.cleoBurst(fx.x, fx.y, 22, CLEO_FX.gold, 4.1, 0, -2);
        this.cleoBurst(fx.x, fx.y, 10, CLEO_FX.rose, 3.1, 0, -3);
        break;
      case 'power_shield_hit':
        this.effects.push({ kind: 'cleo_shield_impact', x: fx.x, y: fx.y, born: t, life: 360, left: fx.left ?? 0 });
        this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 190, r: 95, color: CLEO_FX.gold });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 300, r0: 12, r1: 48, color: CLEO_FX.ivory });
        this.cleoBurst(fx.x, fx.y, 16, CLEO_FX.gold, 4.5, 0, -1.1);
        if (typeof fx.left === 'number') {
          this.effects.push({
            kind: 'float',
            x: fx.x,
            y: fx.y - 18,
            born: t,
            life: 720,
            text: `${fx.left}`,
            size: 18,
            color: '#ffe8a3',
          });
        }
        break;
      case 'stun':
        this.effects.push({ kind: 'stun', x: fx.x, y: fx.y, born: t, life: 2000, color: '#ffe08a' });
        break;
      case 'hit': {
        if (fx.id) {
          const previous = this.hurtAnims.get(fx.id);
          this.hurtAnims.set(fx.id, { started: t, frame: previous?.frame === 0 ? 1 : 0 });
        }
        // Kritisk traff far starkare farg, storre siffra och en egen etikett -
        // man ska se skillnaden utan att lasa siffran.
        const crit = !!fx.cr;
        const threadingHit = fx.cause === 'threadingShot';
        if (threadingHit) {
          this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 140, r: 54, color: '#91fff0' });
        }
        // Finishern i en combo skickas precis fore sin traff, sa siffran som
        // hor till den vaxer den ocksa.
        const finisher = this.comboHit.id === fx.id && t < this.comboHit.until;
        const vikingMelee = fx.team === 'viking' && fx.cause === 'melee';
        if (vikingMelee) {
          const shield = fx.meleeSlot === 'm2';
          const cfg = shield ? VIKING_MELEE_FX.shield : VIKING_MELEE_FX.axe;
          this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 180, r: shield ? 92 : 78, color: cfg.glow });
          this.effects.push({
            kind: shield ? 'shield_impact' : 'axe_impact',
            x: fx.x,
            y: fx.y,
            f: fx.f,
            born: t,
            life: shield ? 260 : 300,
          });
          this.burst(fx.x, fx.y, shield ? 12 : 15, cfg.impact, shield ? 4.2 : 5.1, fx.f * 1.2, -1.5);
          // Kamerastoten ar personlig feedback for den som slog. Offrets och
          // ovriga klienters kameror ska ligga still; pa shared screen ar
          // angriparen fortfarande lokal och den gemensamma kameran skakar.
          if (this.isLocalPlayer(fx.by)) this.punch(shield ? 3.2 : 2.4);
        }
        const cleoMelee = fx.team === 'cleo' && fx.cause === 'melee';
        if (cleoMelee) {
          const kick = fx.meleeSlot === 'm2';
          const cfg = kick ? CLEO_MELEE_FX.kick : CLEO_MELEE_FX.punch;
          this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 180, r: kick ? 88 : 72, color: CLEO_FX.rose });
          this.effects.push({
            kind: 'cleo_melee_impact',
            x: fx.x,
            y: fx.y,
            f: fx.f,
            born: t,
            life: cfg.impact,
            kick,
          });
          this.burst(fx.x, fx.y, kick ? 16 : 13, kick ? CLEO_FX.rose : CLEO_FX.gold, kick ? 5.4 : 4.7, fx.f * 1.5, -1.8);
          this.burst(fx.x, fx.y, 6, CLEO_FX.ivory, 3.4, fx.f, -2.5);
          if (this.isLocalPlayer(fx.by)) this.punch(kick ? 2.8 : 2.1);
        }
        if (fx.team === 'kaida') {
          const heavy = fx.abilityId === 'silentHorizon' || fx.abilityId === 'fallingStar';
          this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 170, r: heavy ? 135 : 82, color: KAIDA_FX.wind });
          this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 260, r0: 5, r1: heavy ? 58 : 32, color: KAIDA_FX.core });
          this.burst(fx.x, fx.y, heavy ? 18 : 10, KAIDA_FX.wind, heavy ? 5.8 : 4, fx.f, -1.4);
          if (this.isLocalPlayer(fx.by)) this.punch(heavy ? 4 : 1.8);
        }
        this.effects.push({
          kind: 'ring',
          x: fx.x,
          y: fx.y,
          born: t,
          life: crit ? 300 : 220,
          r0: 4,
          r1: threadingHit ? (crit ? 52 : 43) : crit ? 46 : 34,
          color: crit ? '#ff8a3c' : threadingHit ? '#c1fff8' : '#fff2a8',
        });
        this.burst(fx.x, fx.y, crit ? 18 : threadingHit ? 16 : 12, crit ? '#ff8a3c' : threadingHit ? '#7cf5e8' : '#ffd166', crit ? 6.5 : threadingHit ? 5.7 : 5, threadingHit ? 0 : fx.f);
        // Siffran gor det synligt att traffen faktiskt gick fram - viktigt nar
        // ett slag bara tar 10 av 100.
        if (fx.dmg) {
          this.effects.push({
            kind: 'float',
            x: fx.x + (Math.random() * 14 - 7),
            y: fx.y - 12,
            born: t,
            life: crit || finisher ? 850 : 750,
            text: `-${fx.dmg}`,
            size: finisher ? (crit ? 38 : 34) : crit ? 30 : 21,
            color: crit ? '#ffab3d' : finisher ? '#ffffff' : '#ffe08a',
            pop: finisher, // slar in stort och krymper pa plats
          });
          if (crit) {
            this.effects.push({
              kind: 'float',
              x: fx.x,
              y: fx.y - 40,
              born: t,
              life: 800,
              text: 'CRIT!',
              size: 18,
              color: '#ff7a3c',
            });
          }
        }
        break;
      }
      case 'combo': {
        if (fx.team === 'corvin' && fx.by) {
          const slot = COMBO.list.find(combo => combo.name === fx.name)?.id;
          if (slot) this.attackAnims.set(fx.by, { started: t, slot });
        }
        // Sista slaget i en combo landade. Det har ar kvallens hardaste traff -
        // den ska kannas i hela rutan, inte bara synas som en siffra. Var man
        // inte med sjalv racker en darring: annars skakar skarmen hela matchen.
        // Finishern kanns for bada som ar med i duellen: angriparen och offret.
        // Utomstaende klienter ser traffeffekten men deras kamera ligger still.
        if (this.isLocalPlayer(fx.by) || this.isLocalPlayer(fx.id)) this.punch(COMBO_FX.shake);
        // Skadesiffran som kommer strax efter far finisher-behandling.
        this.comboHit = { id: fx.id, until: t + 120 };

        this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 300, r: 460, color });
        this.effects.push({
          kind: 'streaks',
          x: fx.x,
          y: fx.y,
          born: t,
          life: 460,
          color,
          lines: Array.from({ length: 16 }, (_, i) => ({
            a: (i / 16) * Math.PI * 2 + Math.random() * 0.3,
            r: 40 + Math.random() * 70,
            len: 40 + Math.random() * 90,
          })),
        });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 340, r0: 8, r1: 58, color });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 480, r0: 12, r1: 84, color: '#ffffff' });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 620, r0: 16, r1: 150, color });
        this.burst(fx.x, fx.y, 26, color, 6.5, 0, -1.4);
        this.burst(fx.x, fx.y, 14, '#ffffff', 4.5, 0, -2);
        // Uppercut: gnistorna foljer med offret rakt upp.
        if (fx.up) {
          this.burst(fx.x, fx.y + 12, 16, '#ffffff', 3.2, 0, -7);
          this.burst(fx.x, fx.y + 12, 10, color, 2.4, 0, -9);
        }

        this.effects.push({
          kind: 'banner',
          // Skylten halls innanfor kanterna sa att namnet aldrig hamnar halvt
          // utanfor rutan nar combon landar i ett horn.
          x: clamp(fx.x, COMBO_FX.edgePad, this.world.w - COMBO_FX.edgePad),
          y: Math.max(COMBO_FX.topPad, fx.y - 160),
          playerId: fx.by,
          born: t,
          life: COMBO_FX.bannerMs,
          text: String(fx.name ?? 'combo').toUpperCase(),
          color,
        });
        break;
      }
      case 'block':
        // Traffade, men motstandaren hade kvar sitt spawnskydd.
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 300, r0: 8, r1: 30, color: '#a9bdd4' });
        this.effects.push({
          kind: 'float',
          x: fx.x,
          y: fx.y - 12,
          born: t,
          life: 700,
          text: 'BLOCKED',
          size: 15,
          color: '#cbd5e1',
        });
        break;
      case 'slam':
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 420, r0: 10, r1: fx.r, color });
        this.burst(fx.x, fx.y - 6, 22, '#cbd5e1', 6, 0, -3);
        break;
      case 'heal':
        this.burst(fx.x, fx.y, 16, '#7bf1a8', 2.5, 0, -4);
        break;
      case 'blink':
        this.effects.push({ kind: 'cleo_blink', x: fx.x, y: fx.y, tx: fx.tx, ty: fx.ty, f: fx.f, born: t, life: 360 });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 260, r0: 5, r1: 42, color: CLEO_FX.gold });
        this.effects.push({ kind: 'ring', x: fx.tx, y: fx.ty, born: t, life: 340, r0: 6, r1: 54, color: CLEO_FX.rose });
        this.cleoBurst(fx.x, fx.y, 18, CLEO_FX.sand, 4, -fx.f, -1.5);
        this.cleoBurst(fx.tx, fx.ty, 24, CLEO_FX.gold, 4.6, fx.f, -1.8);
        this.cleoBurst(fx.tx, fx.ty, 8, CLEO_FX.rose, 3.2, fx.f, -3);
        break;
      case 'pizza':
        // Startar blink/vaxt-effekten pa spelaren som at pizzan.
        if (fx.id) this.buffs.set(fx.id, t);
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 400, r0: 8, r1: 48, color: '#ffd166' });
        this.burst(fx.x, fx.y, 18, '#7bf1a8', 3.5, 0, -3);
        this.burst(fx.x, fx.y, 10, '#ffd166', 3, 0, -2);
        this.effects.push({
          kind: 'float',
          x: fx.x,
          y: fx.y - 10,
          born: t,
          life: 800,
          text: `+${POWERUP.heal}`,
          size: 22,
          color: '#7bf1a8',
        });
        break;
      case 'kebab':
        // Samma upplocks-puls som pizzan, men i kebabens fargton. Sjalva
        // skadebuffen syns sedan som ett blink pa figuren, styrt av db-faltet.
        if (fx.id) this.buffs.set(fx.id, t);
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 400, r0: 8, r1: 48, color: '#ff9f43' });
        this.burst(fx.x, fx.y, 18, '#ff9f43', 3.5, 0, -3);
        this.burst(fx.x, fx.y, 10, '#ffe8b0', 3, 0, -2);
        this.effects.push({
          kind: 'float',
          x: fx.x,
          y: fx.y - 10,
          born: t,
          life: 900,
          text: `+${Math.round((DAMAGE_BUFF.mul - 1) * 100)}% DAMAGE`,
          size: 20,
          color: '#ff9f43',
        });
        break;
      case 'cola':
        if (fx.id) this.buffs.set(fx.id, t);
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 420, r0: 8, r1: 54, color: '#ff4d4d' });
        this.burst(fx.x, fx.y, 20, '#ff4d4d', 4.4, 0, -2.2);
        this.burst(fx.x, fx.y, 9, '#ffffff', 3.1, 0, -3);
        this.effects.push({ kind: 'float', x: fx.x, y: fx.y - 10, born: t, life: 900, text: `+${Math.round((COLA_BUFF.mul - 1) * 100)}% SPEED`, size: 20, color: '#ff6b6b' });
        break;
      case 'chili':
        if (fx.id) this.buffs.set(fx.id, t);
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 440, r0: 8, r1: 58, color: '#ff5b26' });
        this.burst(fx.x, fx.y, 20, '#ff5b26', 4.2, 0, -2.2);
        this.burst(fx.x, fx.y, 10, '#ffd166', 3.2, 0, -3);
        this.effects.push({ kind: 'float', x: fx.x, y: fx.y - 10, born: t, life: 950, text: 'NEXT HIT: FIRE!', size: 18, color: '#ff7a26' });
        break;
      case 'burn':
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 460, r0: 10, r1: 54, color: '#ff4b16' });
        this.burst(fx.x, fx.y, 22, '#ff4b16', 4.7, 0, -2.4);
        this.burst(fx.x, fx.y, 12, '#ffd166', 3.4, 0, -3.2);
        this.effects.push({ kind: 'float', x: fx.x, y: fx.y - 24, born: t, life: 820, text: 'BURNING!', size: 20, color: '#ff5b26', pop: true });
        break;
      case 'enrage': {
        // Combo-dodsstot: angriparen gar in i ursinne. Eld slar ut ur figuren
        // och "ENRAGED!" stampas in - buffen syns sedan som ett blink och en
        // aura, styrt av rg-faltet.
        const c = ENRAGE.color;
        this.effects.push({ kind: 'flash', x: fx.x, y: fx.y, born: t, life: 320, r: 300, color: c });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 420, r0: 10, r1: 72, color: c });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 620, r0: 14, r1: 108, color: ENRAGE.spark });
        this.burst(fx.x, fx.y, 22, c, 5.4, 0, -1.5);
        this.burst(fx.x, fx.y, 12, ENRAGE.spark, 3.8, 0, -2.2);
        this.effects.push({
          kind: 'float',
          x: fx.x,
          y: fx.y - 30,
          born: t,
          life: 950,
          text: `ENRAGED! +${Math.round((ENRAGE.mul - 1) * 100)}%`,
          size: 22,
          color: c,
          pop: true,
        });
        break;
      }
      case 'death':
        if (fx.id) {
          this.deathAnims.set(fx.id, { started: t });
          this.hurtAnims.delete(fx.id);
        }
        this.burst(fx.x, fx.y, 34, color, 7, 0, -2);
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 380, r0: 6, r1: 70, color });
        break;
      case 'jump':
        this.burst(fx.x, fx.y, 6, '#9aa4bf', 2, 0, -1);
        break;
      case 'dash':
      case 'charge':
        this.effects.push({ kind: 'trail', x: fx.x, y: fx.y, f: fx.f, born: t, life: 280, color });
        break;
      case 'shield_charge':
        this.vikingBurst(fx.x - fx.f * 18, fx.y + PLAYER.h * 0.35, 10, '#d8e2f0', 2.8, -fx.f, -0.6);
        break;
      case 'lasso_throw':
        // Samma kastrorelse som yxan spelas nar harpunen slungas ivag. Sjalva
        // harpunen och repet ritas sedan lopande ur ognapsbilden.
        if (fx.id) this.attackAnims.set(fx.id, { started: t, slot: fx.slot ?? 'default' });
        this.behindEffects.push({ kind: 'harpoon_cast', x: fx.x, y: fx.y, f: fx.f, born: t, life: HARPOON_FX.castMs });
        this.effects.push({ kind: 'ring', x: fx.x + fx.f * 28, y: fx.y, born: t, life: 220, r0: 4, r1: 30, color: HARPOON_FX.hook });
        this.vikingBurst(fx.x + fx.f * 20, fx.y, 11, HARPOON_FX.core, 3.6, fx.f * 2, -1.4);
        break;
      case 'lasso_hit':
        // Kroken satt: en dubbel metall/iskall stot och fyra hakar som nyper
        // ihop runt traffpunkten innan repet borjar dra.
        this.effects.push({ kind: 'viking_flash', x: fx.x, y: fx.y, born: t, life: 220, r: 105, color: HARPOON_FX.glow });
        this.effects.push({ kind: 'harpoon_impact', x: fx.x, y: fx.y, born: t, life: 360 });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 260, r0: 4, r1: 34, color: HARPOON_FX.hook });
        this.effects.push({ kind: 'ring', x: fx.x, y: fx.y, born: t, life: 420, r0: 9, r1: 54, color: HARPOON_FX.glow });
        this.vikingBurst(fx.x, fx.y, 16, HARPOON_FX.hook, 4.4, 0, -1.3);
        this.vikingBurst(fx.x, fx.y, 8, HARPOON_FX.core, 3.2, 0, -2.1);
        break;
    }

    // `team` identifies the fighter, not the battle side. Preserve the actual
    // source ID and resolve alliances from the current snapshot when drawing.
    const ownerId = fx.by ?? fx.id ?? 0;
    for (const [effects, start] of [[this.effects, frontStart], [this.behindEffects, behindStart]]) {
      for (let i = start; i < effects.length; i++) {
        effects[i].ownerId = ownerId;
        if (fx.k === 'diora_ampoule') {
          effects[i].dioraAmpoule = true;
          effects[i].ownerBattleTeam = this.playersById.get(ownerId)?.bt;
        }
        effects[i].decorationIndex = i - start;
        if (effects[i].kind === 'ring' && (fx.k === 'diora_ampoule' || fx.k === 'slam')) {
          effects[i].essential = true;
        }
      }
    }
  }

  dioraAmpouleHostile(effect) {
    const owner = this.playersById.get(effect.ownerId);
    // Keep the last known side when the caster leaves before the cloud expires.
    if (owner?.bt) effect.ownerBattleTeam = owner.bt;
    for (const id of this.localPlayerIds) {
      const viewer = this.playersById.get(id);
      if (!viewer || id === effect.ownerId) continue;
      if (this.matchFreeForAll) return true;
      if (BATTLE_TEAMS[effect.ownerBattleTeam] && BATTLE_TEAMS[viewer.bt]
        && viewer.bt !== effect.ownerBattleTeam) return true;
    }
    // On a shared screen, red warns if the cloud threatens any local player.
    return false;
  }

  isDecorativeEffect(effect) {
    if (effect.essential) return false;
    if (effect.kind === 'diora_sheet') return DECORATIVE_DIORA_SHEETS.has(effect.prefix);
    if (effect.kind === 'kaida_sheet') return effect.prefix === 'wind_trail';
    return DECORATIVE_FX.has(effect.kind);
  }

  decorationAlpha(effect) {
    if (this.matchFreeForAll || this.isLocalPlayer(effect.ownerId)) return 1;
    const owner = this.playersById.get(effect.ownerId);
    const viewers = [...this.localPlayerIds].map(id => this.playersById.get(id)).filter(Boolean);
    return owner && BATTLE_TEAMS[owner.bt] && viewers.length
      && viewers.every(viewer => viewer.bt === owner.bt) ? READABILITY.allyAlpha : 1;
  }

  beginDecorationLayer(sceneCtx) {
    const layer = this.decorationLayer;
    if (layer.width !== this.canvas.width) layer.width = this.canvas.width;
    if (layer.height !== this.canvas.height) layer.height = this.canvas.height;
    const ctx = layer.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.setTransform(sceneCtx.getTransform());
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return ctx;
  }

  compositeDecorationLayer(sceneCtx) {
    const ctx = this.decorationLayer.getContext('2d');
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    for (const id of this.localPlayerIds) {
      const p = this.playersById.get(id);
      if (!p || p.d) continue;
      const manifest = this.sprites[p.tm]?.manifest;
      const size = p.bz > 0 ? ABILITY_TUNING.mushrooms.scale : 1;
      const height = manifest?.worldHeight ?? PLAYER.h;
      ctx.save();
      ctx.translate(p.x + PLAYER.w / 2, p.y + PLAYER.h - height * size * 0.5);
      ctx.scale(Math.max(38, (manifest?.worldWidth ?? PLAYER.w) * 0.5) * size,
        Math.max(40, height * 0.7) * size);
      const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      fade.addColorStop(0, `rgba(0,0,0,${READABILITY.clearAlpha})`);
      fade.addColorStop(0.55, `rgba(0,0,0,${READABILITY.clearAlpha})`);
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    ctx.restore();
    sceneCtx.save();
    sceneCtx.setTransform(1, 0, 0, 1, 0, 0);
    sceneCtx.globalAlpha = 1;
    sceneCtx.globalCompositeOperation = 'source-over';
    sceneCtx.drawImage(this.decorationLayer, 0, 0);
    sceneCtx.restore();
  }

  localStyle(id) {
    const seat = this.localSeats.get(id);
    const index = Math.max(0, seat ? LOCAL_SEAT_IDS.indexOf(seat) : [...this.localPlayerIds].indexOf(id));
    return { color: READABILITY.colors[index % READABILITY.colors.length], label: seat ?? `P${index + 1}` };
  }

  fighterOutline(image, color, width, height, border) {
    let cache = this.outlineSprites.get(image);
    if (!cache) this.outlineSprites.set(image, cache = new Map());
    // Quantized widths keep camera zoom from rebuilding a mask every frame.
    border = Math.max(0.5, Math.round(border * 2) / 2);
    const key = `${color}:${width}:${height}:${border}`;
    if (cache.has(key)) return cache.get(key);
    const pad = Math.ceil(border * 2) + 1;
    const mask = document.createElement('canvas');
    mask.width = Math.ceil((width + pad * 2) * 2);
    mask.height = Math.ceil((height + pad * 2) * 2);
    const g = mask.getContext('2d');
    g.scale(2, 2);
    g.drawImage(image, pad, pad, width, height);
    const ring = document.createElement('canvas');
    ring.width = mask.width;
    ring.height = mask.height;
    const r = ring.getContext('2d');
    const inner = document.createElement('canvas');
    inner.width = mask.width;
    inner.height = mask.height;
    const c = inner.getContext('2d');
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      r.drawImage(mask, Math.cos(angle) * border * 4, Math.sin(angle) * border * 4);
      c.drawImage(mask, Math.cos(angle) * border * 2, Math.sin(angle) * border * 2);
    }
    r.globalCompositeOperation = 'source-in';
    r.fillStyle = '#080e19';
    r.fillRect(0, 0, ring.width, ring.height);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = color;
    c.fillRect(0, 0, inner.width, inner.height);
    r.globalCompositeOperation = 'source-over';
    r.drawImage(inner, 0, 0);
    r.globalCompositeOperation = 'destination-out';
    r.drawImage(mask, 0, 0);
    const result = { image: ring, pad };
    if (cache.size >= 8) cache.delete(cache.keys().next().value);
    cache.set(key, result);
    return result;
  }

  updateOutlineVisibility(dt) {
    for (const id of this.outlineOpacity.keys()) {
      if (!this.isLocalPlayer(id) || !this.playersById.has(id) || this.playersById.get(id).d) {
        this.outlineOpacity.delete(id);
      }
    }
    for (const id of this.localPlayerIds) {
      const player = this.playersById.get(id);
      if (!player || player.d) continue;
      let nearest = Infinity;
      let secondNearest = Infinity;
      for (const other of this.playersById.values()) {
        if (other.i === id || other.d) continue;
        const distance = Math.hypot(player.x - other.x, player.y - other.y);
        if (distance < nearest) {
          secondNearest = nearest;
          nearest = distance;
        } else if (distance < secondNearest) secondNearest = distance;
      }
      // The second neighbour gates the contour: a duel stays clear, while
      // approaching two or more bodies gradually brings the outline forward.
      const proximity = clamp((READABILITY.outlineStartDistance - secondNearest)
        / (READABILITY.outlineStartDistance - READABILITY.outlineFullDistance), 0, 1);
      const target = proximity * proximity * (3 - 2 * proximity);
      const current = this.outlineOpacity.get(id) ?? 0;
      const fadeMs = target > current ? READABILITY.outlineFadeInMs : READABILITY.outlineFadeOutMs;
      const alpha = target + (current - target) * Math.exp(-Math.max(0, dt) / fadeMs);
      this.outlineOpacity.set(id, Math.abs(alpha - target) < 0.001 ? target : alpha);
    }
  }

  drawLocalReadability(ctx) {
    // Reuse the exact pose and transform selected during the body pass. No
    // second animation tick, full-body repaint or glow over incoming attacks.
    for (const [id, frame] of this.localFrames) {
      const alpha = this.outlineOpacity.get(id) ?? 0;
      if (alpha <= 0) continue;
      const { color } = this.localStyle(id);
      const deviceScale = this.canvas.width / (this.canvas.clientWidth || this.canvas.width);
      const scale = Math.hypot(frame.transform.a, frame.transform.b);
      const outline = this.fighterOutline(frame.image, color, frame.width, frame.height, 1.5 * deviceScale / scale);
      ctx.save();
      ctx.setTransform(frame.transform);
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(outline.image, frame.x - outline.pad, frame.y - outline.pad,
        frame.width + outline.pad * 2, frame.height + outline.pad * 2);
      ctx.restore();
    }
    for (const id of this.localPlayerIds) {
      const plate = this.playerPlates.get(id);
      if (!plate) continue;
      const { player: p, cx, top } = plate;
      ctx.save();
      if (p.st) this.drawStunMarker(ctx, p, cx, top + PLATE.height + PLATE.gap);
      this.drawNameplate(ctx, p, (this.matchFreeForAll ? null : BATTLE_TEAMS[p.bt]) ?? TEAMS[p.tm], cx, top, true);
      ctx.restore();
    }
  }

  comboBannerPosition(effect, ctx) {
    const plate = this.playerPlates.get(effect.playerId);
    const transform = ctx.getTransform();
    const left = Math.max(0, -transform.e / transform.a);
    const right = Math.min(this.world.w, (this.canvas.width - transform.e) / transform.a);
    const top = Math.max(0, -transform.f / transform.d);
    const pad = Math.min(COMBO_FX.edgePad, (right - left) / 2);
    return {
      ...effect,
      x: clamp(plate?.cx ?? effect.x, left + pad, right - pad),
      y: Math.max(top + COMBO_FX.topPad, plate ? plate.top - COMBO_FX.abovePlate : effect.y),
    };
  }

  burst(x, y, n, color, speed, dirX = 0, dirY = 0, delayMs = 0) {
    const t = performance.now();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      this.effects.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(a) * s + dirX * 2,
        vy: Math.sin(a) * s + dirY,
        born: t + delayMs,
        life: 330 + Math.random() * 320,
        color,
        size: 1.6 + Math.random() * 2.6,
      });
    }
  }

  // Vikings abilities kan slappa flera dussin gnistor samtidigt. Rorelsen och
  // lagerordningen ar densamma som i burst(), men de delar listpost och
  // save/restore sa kostnaden inte vaxer med ett helt objekt per gnista.
  vikingBurst(x, y, n, color, speed, dirX = 0, dirY = 0, delayMs = 0) {
    const t = performance.now();
    const particles = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s + dirX * 2,
        vy: Math.sin(a) * s + dirY,
        born: t + delayMs,
        life: 330 + Math.random() * 320,
        color,
        size: 1.6 + Math.random() * 2.6,
      });
    }
    this.effects.push({ kind: 'viking_sparks', born: t, life: delayMs + 650, particles });
  }

  // Samma partiklar, fysik och lagerordning som burst(), men ett enda
  // effects-objekt och ett Canvas-save per Kaida-skur i stallet for upp till 28.
  kaidaBurst(x, y, n, color, speed, dirX = 0, dirY = 0, delayMs = 0) {
    const t = performance.now();
    const particles = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s + dirX * 2,
        vy: Math.sin(a) * s + dirY,
        born: t + delayMs,
        life: 330 + Math.random() * 320,
        color,
        size: 1.6 + Math.random() * 2.6,
      });
    }
    this.effects.push({ kind: 'kaida_sparks', born: t, life: delayMs + 650, particles });
  }

  // Dioras kast slapper manga gnistor samtidigt. En batch bevarar varje
  // partikels rorelse men betalar bara ett effects-objekt och ett canvas-save
  // per bildruta i stallet for upp till 22 av vardera.
  dioraBurst(x, y, n, color, speed, dirX = 0, dirY = 0, delayMs = 0) {
    const t = performance.now();
    const particles = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s + dirX * 2,
        vy: Math.sin(a) * s + dirY,
        born: t + delayMs,
        life: 330 + Math.random() * 320,
        color,
        size: 1.6 + Math.random() * 2.6,
      });
    }
    this.effects.push({ kind: 'diora_sparks', born: t, life: delayMs + 650, particles });
  }

  // Cleos ability-partiklar behaller exakt samma slumpade rorelse som burst(),
  // men samlas i ett effektobjekt. Det tar bort upp till 50 save/restore-par
  // och lika manga listiterationer per bildruta under de storsta kasten.
  cleoBurst(x, y, n, color, speed, dirX = 0, dirY = 0, delayMs = 0) {
    const t = performance.now();
    const particles = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s + dirX * 2,
        vy: Math.sin(a) * s + dirY,
        born: t + delayMs,
        life: 330 + Math.random() * 320,
        color,
        size: 1.6 + Math.random() * 2.6,
      });
    }
    this.effects.push({ kind: 'cleo_sparks', born: t, life: delayMs + 650, particles });
  }

  // ------------------------------------------------------------------ rita

  /** Skakar bilden. Storsta smallen vinner - de staplas inte pa varandra. */
  punch(amp) {
    this.shake.amp = Math.max(this.shake.amp, amp);
  }

  /**
   * Skaket ligger i sjalva transformen, sa hela varlden rors med. Bakgrunden
   * ritas nagra pixlar for stor sa lange det pagar - annars skulle kanten den
   * lamnar efter sig synas som en svart remsa.
   */
  updateShake(dt) {
    const s = this.shake;
    if (s.amp < 0.4) {
      s.amp = 0;
      s.x = 0;
      s.y = 0;
      return 0;
    }
    if (this.layout?.camera) {
      // En sammanhangande, liten svang ger traffkansla utan slumpmassiga
      // hopp i den foljande kameran.
      s.phase += Math.min(Math.max(dt, 0), 50) * 0.045;
      s.x = Math.sin(s.phase) * s.amp * 0.35;
      s.y = Math.sin(s.phase * 1.3) * s.amp * 0.2;
    } else {
      s.x = (Math.random() * 2 - 1) * s.amp;
      s.y = (Math.random() * 2 - 1) * s.amp;
    }
    s.amp *= Math.pow(COMBO_FX.shakeDecay, Math.min(dt, 50) / 16.67);
    return s.amp;
  }

  draw(players, powerups, projectiles, localPlayerIds, dt, corvinView = {}) {
    const ctx = this.ctx;
    this.dt = dt;
    this.localPlayerIds = normalizeLocalPlayerIds(localPlayerIds);
    this.matchFreeForAll = !!corvinView.freeForAll;
    this.playersById = new Map(players.map(p => [p.i, p]));
    this.localSeats = new Map([...(corvinView.seats?.values() ?? [])].map(seat => [seat.playerId, seat.seatId]));
    this.localFrames.clear();
    this.playerPlates.clear();
    this.updateOutlineVisibility(dt);
    this.selfId = this.localPlayerIds.values().next().value ?? 0; // effekterna behover veta vem som ar man sjalv
    this.updateShake(dt);
    this.updateCamera(players, dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = this.layout?.camera ? '#31465b' : '#05070f';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.layout?.camera && this.camera) {
      const scale = this.scale * this.camera.zoom;
      ctx.setTransform(
        scale, 0, 0, scale,
        this.offsetX + 800 * this.scale - this.camera.x * scale + this.shake.x * scale,
        this.offsetY + 450 * this.scale - this.camera.y * scale + this.shake.y * scale,
      );
    } else {
      ctx.setTransform(
        this.scale, 0, 0, this.scale,
        this.offsetX + this.shake.x * this.scale,
        this.offsetY + this.shake.y * this.scale,
      );
    }
    const pad = this.shake.amp > 0 ? COMBO_FX.shake : 0;
    ctx.clearRect(-pad, -pad, this.world.w + pad * 2, this.world.h + pad * 2);

    // Animationer for spelare som hann lamna mitt i ett slag stadas har.
    if (this.attackAnims.size) {
      const cutoff = performance.now() - 2000;
      for (const [id, anim] of this.attackAnims) {
        const started = typeof anim === 'number' ? anim : anim.started;
        if (started < cutoff) this.attackAnims.delete(id);
      }
    }
    if (this.hurtAnims.size || this.deathAnims.size) {
      const playersById = new Map(players.map((p) => [p.i, p]));
      const now = performance.now();
      for (const [id, hurt] of this.hurtAnims) {
        if (!playersById.has(id) || now - hurt.started > 320) this.hurtAnims.delete(id);
      }
      for (const id of this.deathAnims.keys()) {
        if (!playersById.get(id)?.d) this.deathAnims.delete(id);
      }
    }
    if (this.hpTrails.size) {
      const live = new Set(players.map((p) => p.i));
      for (const id of this.hpTrails.keys()) {
        if (!live.has(id)) this.hpTrails.delete(id);
      }
    }
    if (this.buffs.size) {
      const t = performance.now();
      for (const [id, started] of this.buffs) {
        if (t - started > POWERUP.buffMs) this.buffs.delete(id);
      }
    }
    if (this.iceSpikeCasts.size) {
      const t = performance.now();
      for (const [id, started] of this.iceSpikeCasts) {
        if (t - started > ICE_SPIKE_FX.casterGlowMs) this.iceSpikeCasts.delete(id);
      }
    }

    this.drawBackground(ctx);
    if (this.theme === 'sakura') this.drawSakuraRain(ctx, this.sakuraWeather.farDrops, 0.34);
    if (!this.terrain.length && (!this.arena || this.solidPlatforms()) && !(this.debug && this.arena)) this.drawPlatforms(ctx, false);
    if (this.terrain.length) this.drawTerrain(ctx);
    if (this.theme === 'sakura') this.drawSakuraWeatherOverTerrain(ctx);
    if (this.debug && this.arena) this.drawPlatforms(ctx, true);
    if (this.platformGuides) {
      if (this.terrain.length) this.drawTerrainEdges(ctx);
      else this.drawPlatformGuides(ctx);
    }
    if (this.theme === 'sakura') this.drawSakuraGroundSplashes(ctx);
    this.drawPowerups(ctx, powerups);
    this.drawBehindEffects(ctx);
    this.drawDioraLinks(ctx, players);

    for (const p of players) {
      if (!p.d) this.drawPlayer(ctx, p, this.isLocalPlayer(p.i));
      else this.drawDefeated(ctx, p);
    }
    if (this.theme === 'sakura') this.drawSakuraCharacterSplashes(ctx, players);

    this.drawReelRopes(ctx, players, projectiles);
    this.drawProjectiles(ctx, projectiles);
    drawCorvinBolts(ctx, corvinView.bolts ?? [], players, this.localPlayerIds, corvinView, this.sprites.corvin, performance.now());
    this.drawEffects(ctx, dt);
    if (this.theme === 'sakura') {
      this.drawSakuraRain(ctx, this.sakuraWeather.nearDrops, 0.55);
      this.drawSakuraPetals(ctx);
    }
    if (this.isNordicArena()) this.drawSnowLayer(ctx, this.snow.near, performance.now(), 0.85);
    if (this.isForestArena()) this.drawForestForeground(ctx, performance.now());
    if (this.isIvoryCityArena()) this.drawIvoryCityForeground(ctx, performance.now());
    this.drawLocalReadability(ctx);
    this.drawDioraLinkHighlights(ctx);
  }

  drawBackground(ctx) {
    // Overskott medan skarmen skakar, sa att ingen tom kant blottas.
    const o = this.shake.amp > 0 ? COMBO_FX.shake : 0;
    const t = performance.now();
    if (this.arena) {
      ctx.drawImage(this.arena, -o, -o, this.world.w + o * 2, this.world.h + o * 2);
      if (this.theme === 'sakura') {
        const cloud = this.sakuraWeather.cloud;
        if (cloud > 0 && this.stormArena) {
          ctx.globalAlpha = Math.min(1, cloud * 2);
          ctx.drawImage(this.stormArena, -o, -o, this.world.w + o * 2, this.world.h + o * 2);
          ctx.globalAlpha = 1;
        }
        if (cloud > 0.5 && this.darkStormArena) {
          ctx.globalAlpha = cloud * 2 - 1;
          ctx.drawImage(this.darkStormArena, -o, -o, this.world.w + o * 2, this.world.h + o * 2);
          ctx.globalAlpha = 1;
        }
        if (cloud > 0) this.drawSakuraClouds(ctx, cloud);
      }
      if (this.isNordicArena()) this.drawNordicDepth(ctx, t);
      if (this.isForestArena()) this.drawForestDepth(ctx, t);
      if (this.isIvoryCityArena()) this.drawIvoryCityDepth(ctx, t);
      return;
    }

    const sky = ctx.createLinearGradient(0, 0, 0, this.world.h);
    sky.addColorStop(0, '#101a3a');
    sky.addColorStop(0.55, '#1b1030');
    sky.addColorStop(1, '#2a1126');
    ctx.fillStyle = sky;
    ctx.fillRect(-o, -o, this.world.w + o * 2, this.world.h + o * 2);

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const s of this.stars) {
      ctx.globalAlpha = s.a;
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
    ctx.globalAlpha = 1;

    // Manen
    ctx.fillStyle = 'rgba(255,244,214,0.9)';
    ctx.beginPath();
    ctx.arc(1340, 140, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,244,214,0.08)';
    ctx.beginPath();
    ctx.arc(1340, 140, 90, 0, Math.PI * 2);
    ctx.fill();

    // Berg i fjarran
    ctx.fillStyle = 'rgba(9,12,28,0.75)';
    ctx.beginPath();
    ctx.moveTo(-50, 900);
    const peaks = [
      [80, 620],
      [300, 760],
      [470, 560],
      [700, 730],
      [900, 590],
      [1150, 740],
      [1380, 600],
      [1650, 780],
    ];
    for (const [x, y] of peaks) ctx.lineTo(x, y);
    ctx.lineTo(1650, 900);
    ctx.closePath();
    ctx.fill();

    if (this.isForestArena()) this.drawForestDepth(ctx, t);
    else this.drawNordicDepth(ctx, t);
  }

  drawSakuraClouds(ctx, amount) {
    const drift = this.sakuraWeather.elapsedMs * 0.018;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.world.w, 410);
    ctx.clip();
    for (let i = 0; i < 5; i++) {
      const span = this.world.w + 1100;
      const x = ((i * 820 + 300 - drift) % span + span) % span - 550;
      const y = 55 + (i % 3) * 70;
      const gradient = ctx.createRadialGradient(x, y, 35, x, y, 540);
      gradient.addColorStop(0, `rgba(19, 34, 54, ${0.16 * amount})`);
      gradient.addColorStop(1, 'rgba(19, 34, 54, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - 540, y - 540, 1080, 1080);
    }
    ctx.restore();
  }

  drawSakuraWeatherOverTerrain(ctx) {
    const amount = this.sakuraWeather.cloud;
    if (amount <= 0) return;
    ctx.fillStyle = `rgba(13, 25, 42, ${0.24 * amount})`;
    ctx.fillRect(0, 0, this.world.w, this.world.h);
  }

  drawSakuraRain(ctx, drops, opacity) {
    const amount = this.sakuraWeather.rain;
    if (amount <= 0) return;
    const near = drops === this.sakuraWeather.nearDrops;
    const seconds = this.sakuraWeather.elapsedMs / 1000;
    ctx.save();
    ctx.strokeStyle = `rgba(213, 234, 246, ${opacity * amount})`;
    ctx.lineWidth = near ? 1.65 : 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const drop of drops) {
      const x = ((drop.x - seconds * drop.speed * 0.28) % this.world.w + this.world.w) % this.world.w;
      const y = (drop.y + seconds * drop.speed) % this.world.h;
      const length = near ? 22 + drop.size * 16 : 12 + drop.size * 9;
      const endY = near ? Math.min(y + length, sakuraSurfaceYAt(this.platforms, x)) : y + length;
      if (endY <= y) continue;
      ctx.moveTo(x, y);
      ctx.lineTo(x - (endY - y) * 0.3, endY);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawSakuraGroundSplashes(ctx) {
    const rain = this.sakuraWeather.rain;
    if (rain <= 0.08) return;
    const elapsed = this.sakuraWeather.elapsedMs;
    for (const point of this.sakuraWeather.splashPoints) {
      const age = (elapsed + point.phase) % point.period;
      if (age < 230) this.drawSakuraSplash(ctx, point.x, point.y, age / 230, rain, 1);
    }
  }

  drawSakuraCharacterSplashes(ctx, players) {
    const rain = this.sakuraWeather.rain;
    if (rain <= 0.15) return;
    const elapsed = this.sakuraWeather.elapsedMs;
    for (const player of players) {
      if (player.d) continue;
      const centerX = player.x + PLAYER.w / 2;
      for (let i = 0; i < 3; i++) {
        const period = 820 + i * 230;
        const age = (elapsed + player.i * 137 + i * 401) % period;
        if (age >= 190) continue;
        const x = centerX + (i - 1) * 11;
        const y = player.y + (i === 1 ? -7 : 4);
        this.drawSakuraSplash(ctx, x, y, age / 190, rain * 0.7, 0.68);
      }
    }
  }

  drawSakuraSplash(ctx, x, y, progress, rain, scale) {
    const opacity = rain * (1 - progress) * 0.72;
    const radius = (2 + progress * 3.5) * scale;
    ctx.save();
    ctx.strokeStyle = `rgba(218, 241, 252, ${opacity})`;
    ctx.fillStyle = `rgba(231, 248, 255, ${opacity})`;
    ctx.lineWidth = Math.max(0.7, scale);
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * 0.23, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - radius * 0.65, y - 2.5 * scale - progress * 3 * scale, 0.85 * scale, 0, Math.PI * 2);
    ctx.arc(x + radius * 0.55, y - 3.5 * scale - progress * 2 * scale, 0.7 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawSakuraPetals(ctx) {
    const amount = this.sakuraWeather.wind;
    if (amount <= 0.05) return;
    const seconds = Math.max(0, (this.sakuraWeather.elapsedMs - this.sakuraWeather.windStartedAt) / 1000);
    const travel = sakuraWindTravel(seconds);
    const gust = 0.8 + Math.sin(seconds * 0.85) * 0.15 + Math.sin(seconds * 1.7) * 0.07;
    ctx.save();
    for (const petal of this.sakuraWeather.petals) {
      if (seconds < petal.delay) continue;
      const distance = petal.speed * (travel - sakuraWindTravel(petal.delay));
      const cycle = this.world.w + petal.entryOffset + 120 + petal.speed * petal.gap;
      const x = this.world.w + petal.entryOffset - distance % cycle;
      if (x < -120 || x > this.world.w + 20) continue;
      const y = (petal.y + distance * 0.12) % this.world.h;
      ctx.save();
      ctx.translate(x, y + Math.sin(seconds * 3 + petal.phase) * 9);
      ctx.rotate(seconds * petal.spin + petal.phase);
      ctx.fillStyle = `rgba(${petal.color}, ${Math.min(1, amount * gust * (0.45 + petal.size * 0.3))})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.5 + petal.size * 5, 1.5 + petal.size * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  isLocalPlayer(playerId) {
    return this.localPlayerIds.has(Math.max(0, Number(playerId) || 0));
  }

  drawNordicDepth(ctx, t) {
    this.drawAuroraPulse(ctx, t);
    this.drawFjordMist(ctx, t);
    this.drawDistantLongship(ctx, t);
    this.drawWarmGlows(ctx, t);
    this.drawSmoke(ctx, t);
    this.drawBannerSway(ctx, t);
    this.drawSnowLayer(ctx, this.snow.far, t, 0.5);
    this.drawSnowLayer(ctx, this.snow.mid, t, 0.65);
  }

  drawForestDepth(ctx, t) {
    this.drawMoonbeamPulse(ctx, t);
    this.drawForestMist(ctx, t);
    this.drawForestGlows(ctx, t);
    this.drawFireflies(ctx, t, 0.48);
    this.drawVines(ctx, t, 0.42);
  }

  drawForestForeground(ctx, t) {
    this.drawLeafDrift(ctx, t);
    this.drawFireflies(ctx, t, 0.82);
    this.drawVines(ctx, t, 0.22);
  }

  drawMoonbeamPulse(ctx, t) {
    ctx.save();
    ctx.scale(this.world.w / WORLD.w, this.world.h / WORLD.h);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.18 + Math.sin(t * 0.00075) * 0.035;
    const beam = ctx.createLinearGradient(700, 90, 920, 660);
    beam.addColorStop(0, 'rgba(190,232,255,0.35)');
    beam.addColorStop(0.48, 'rgba(136,220,255,0.12)');
    beam.addColorStop(1, 'rgba(136,220,255,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(790, 66);
    ctx.lineTo(1010, 66);
    ctx.lineTo(900, 640);
    ctx.lineTo(620, 640);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawForestMist(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const w of this.forest.fog) {
      const x = wrap(w.x * this.world.w / WORLD.w + t * w.speed, -w.w, this.world.w + w.w);
      const y = w.y * this.world.h / WORLD.h + Math.sin(t * 0.00036 + w.phase) * 9;
      const mist = this.mapMistSprite(`forest:${w.alpha}`, [
        [0, 'rgba(165,230,210,0)'],
        [0.5, `rgba(165,230,210,${w.alpha})`],
        [1, 'rgba(165,230,210,0)'],
      ]);
      ctx.drawImage(mist, x - w.w, y - w.h, w.w * 2, w.h * 2);
    }
    ctx.restore();
  }

  drawForestGlows(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const glows = this.terrain.length ? this.platforms.filter(p => ['feature', 'slab', 'arch', 'stump', 'root-island'].includes(p.kind)).map(p => ({
      x: p.x + p.w * 0.75, y: p.y + 35, r: 80, color: '164,100,255',
    })) : FOREST_GLOWS;
    for (const g of glows) {
      const pulse = 0.82 + Math.sin(t * 0.0038 + g.x * 0.02) * 0.16 + Math.sin(t * 0.011 + g.y) * 0.05;
      const r = g.r * pulse;
      const glow = this.mapRadialSprite(`forest:${g.color}`, [
        [0, `rgba(${g.color},0.18)`],
        [0.38, `rgba(${g.color},0.075)`],
        [1, `rgba(${g.color},0)`],
      ]);
      ctx.drawImage(glow, g.x - r, g.y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  drawFireflies(ctx, t, alphaMul) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const f of this.forest.fireflies) {
      const x = wrap(f.x * this.world.w / WORLD.w + Math.sin(t * f.wobble + f.phase) * f.sway + t * f.drift, -30, this.world.w + 30);
      const y = f.y * this.world.h / WORLD.h + Math.sin(t * f.float + f.phase * 1.7) * f.bob;
      const pulse = 0.55 + Math.sin(t * f.pulse + f.phase) * 0.45;
      const r = f.r * (1 + pulse * 0.55);
      const glow = this.mapRadialSprite('forest-firefly', [
        [0, 'rgba(255,220,92,0.35)'],
        [0.28, 'rgba(180,255,152,0.18)'],
        [1, 'rgba(180,255,152,0)'],
      ]);
      ctx.globalAlpha = f.alpha * alphaMul;
      ctx.drawImage(glow, x - r * 5, y - r * 5, r * 10, r * 10);

      ctx.globalAlpha = f.alpha * alphaMul * pulse;
      ctx.fillStyle = '#fff2a6';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawVines(ctx, t, alphaMul) {
    ctx.save();
    ctx.lineCap = 'round';
    const vines = this.terrain.length ? this.platforms.filter(p => !p.ground && ['ledge', 'branch'].includes(p.kind)).map(p => ({
      x: p.x + p.w * 0.32, y: p.y + 35, len: 28 + p.w * 0.06, phase: p.x,
    })) : FOREST_VINES;
    for (const v of vines) {
      const sway = Math.sin(t * 0.0017 + v.phase) * 11;
      ctx.globalAlpha = alphaMul;
      ctx.strokeStyle = '#1b5f36';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(v.x, v.y);
      ctx.quadraticCurveTo(v.x + sway, v.y + v.len * 0.45, v.x + sway * 0.35, v.y + v.len);
      ctx.stroke();

      ctx.globalAlpha = alphaMul * 0.7;
      ctx.strokeStyle = '#76b86f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(v.x - 1.5, v.y + 8);
      ctx.quadraticCurveTo(v.x + sway - 1.5, v.y + v.len * 0.45, v.x + sway * 0.35 - 1.5, v.y + v.len - 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawLeafDrift(ctx, t) {
    ctx.save();
    for (const l of this.forest.leaves) {
      const x = wrap(l.x * this.world.w / WORLD.w + t * l.vx + Math.sin(t * l.wave + l.phase) * l.sway, -24, this.world.w + 24);
      const y = wrap(l.y * this.world.h / WORLD.h + t * l.vy, -30, this.world.h + 30);
      const rot = t * l.spin + l.phase;
      ctx.save();
      ctx.globalAlpha = l.alpha;
      ctx.fillStyle = l.color;
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, l.w, l.h, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  drawAuroraPulse(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.beginPath();
    ctx.rect(0, 0, this.world.w, 335);
    ctx.clip();

    for (let band = 0; band < 3; band++) {
      const baseY = 62 + band * 42 + Math.sin(t * 0.00055 + band) * 9;
      const grad = ctx.createLinearGradient(0, baseY - 45, 0, baseY + 210);
      grad.addColorStop(0, 'rgba(88,255,221,0)');
      grad.addColorStop(0.3, band === 1 ? 'rgba(117,98,255,0.12)' : 'rgba(85,255,220,0.16)');
      grad.addColorStop(0.64, 'rgba(81,224,255,0.08)');
      grad.addColorStop(1, 'rgba(88,255,221,0)');

      ctx.globalAlpha = 0.55 + Math.sin(t * 0.0008 + band * 1.7) * 0.1;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-80, baseY + 70);
      for (let x = -80; x <= this.world.w + 80; x += 70) {
        const wave = Math.sin(x * 0.012 + t * 0.00032 + band * 2) * 20;
        const curl = Math.sin(x * 0.026 - t * 0.00018 + band) * 8;
        ctx.lineTo(x, baseY + wave + curl);
      }
      ctx.lineTo(this.world.w + 80, baseY + 220);
      ctx.lineTo(-80, baseY + 220);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  drawFjordMist(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const w of this.fogWisps) {
      const x = wrap(w.x * this.world.w / WORLD.w + t * w.speed, -w.w, this.world.w + w.w);
      const y = w.y * this.world.h / WORLD.h + Math.sin(t * 0.00045 + w.phase) * 7;
      const mist = this.mapMistSprite(`fjord:${w.alpha}`, [
        [0, 'rgba(210,235,255,0)'],
        [0.5, `rgba(210,235,255,${w.alpha})`],
        [1, 'rgba(210,235,255,0)'],
      ]);
      ctx.drawImage(mist, x - w.w, y - w.h, w.w * 2, w.h * 2);
    }
    ctx.restore();
  }

  drawDistantLongship(ctx, t) {
    if (this.layout.nordic?.longship === false) return;
    const x = 612 + Math.sin(t * 0.00022) * 34;
    const y = 694 + Math.sin(t * 0.0004) * 2;

    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = '#061427';
    ctx.strokeStyle = 'rgba(170,210,235,0.35)';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(x - 76, y + 14);
    ctx.quadraticCurveTo(x - 46, y + 28, x + 45, y + 24);
    ctx.quadraticCurveTo(x + 70, y + 22, x + 86, y + 4);
    ctx.lineTo(x + 58, y + 14);
    ctx.lineTo(x - 58, y + 10);
    ctx.lineTo(x - 86, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(170,210,235,0.45)';
    strokeLine(ctx, x, y + 6, x, y - 46);
    ctx.fillStyle = 'rgba(185,216,236,0.22)';
    ctx.beginPath();
    ctx.moveTo(x + 4, y - 42);
    ctx.quadraticCurveTo(x + 38 + Math.sin(t * 0.0011) * 6, y - 24, x + 4, y - 6);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#c9ecff';
    ctx.fillRect(x - 72, y + 30, 130, 2);
    ctx.restore();
  }

  drawWarmGlows(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const g of this.layout.nordic?.warmGlows ?? WARM_GLOWS) {
      const pulse = 0.8 + Math.sin(t * 0.006 + g.x * 0.01) * 0.14 + Math.sin(t * 0.017 + g.y) * 0.06;
      const r = g.r * pulse;
      const glow = this.mapRadialSprite('fjord-warm', [
        [0, 'rgba(255,205,102,0.23)'],
        [0.36, 'rgba(255,133,50,0.09)'],
        [1, 'rgba(255,133,50,0)'],
      ]);
      ctx.drawImage(glow, g.x - r, g.y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  drawSmoke(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const stack of this.layout.nordic?.smokeStacks ?? SMOKE_STACKS) {
      for (let i = 0; i < 7; i++) {
        const age = (stack.phase + i / 7 + t * stack.speed) % 1;
        const x = stack.x + age * stack.drift + Math.sin(age * 7 + stack.phase * 8 + t * 0.001) * 13;
        const y = stack.y - age * stack.rise;
        const r = stack.size * (0.55 + age * 1.2);
        const alpha = stack.alpha * Math.pow(1 - age, 1.5);
        const puff = this.mapRadialSprite('fjord-smoke', [
          [0, 'rgba(225,237,246,1)'],
          [0.62, 'rgba(162,184,204,0.55)'],
          [1, 'rgba(162,184,204,0)'],
        ]);
        ctx.globalAlpha = alpha;
        ctx.drawImage(puff, x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.restore();
  }

  drawBannerSway(ctx, t) {
    ctx.save();
    for (const b of this.layout.nordic?.banners ?? BANNERS) {
      const sway = Math.sin(t * 0.002 + b.phase) * 4;
      const flutter = Math.sin(t * 0.006 + b.phase) * 2.2;
      const notch = b.h * 0.14;

      ctx.globalAlpha = 0.26;
      ctx.fillStyle = b.tone;
      ctx.strokeStyle = 'rgba(220,245,255,0.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.w, b.y + sway * 0.2);
      ctx.lineTo(b.x + b.w + sway + flutter, b.y + b.h - notch);
      ctx.lineTo(b.x + b.w / 2 + sway * 0.35, b.y + b.h);
      ctx.lineTo(b.x - sway * 0.2, b.y + b.h - notch);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.globalAlpha = 0.33;
      ctx.strokeStyle = b.trim;
      ctx.lineWidth = 2;
      strokeLine(ctx, b.x + b.w * 0.5 + sway * 0.15, b.y + 14, b.x + b.w * 0.5 + sway * 0.55, b.y + b.h - 24);
      strokeLine(ctx, b.x + 6, b.y + 14, b.x + b.w - 6 + sway * 0.45, b.y + 14);
    }
    ctx.restore();
  }

  drawSnowLayer(ctx, flakes, t, alphaMul) {
    ctx.save();
    ctx.fillStyle = '#f7fbff';
    for (const f of flakes) {
      const drift = t * f.vx + Math.sin(t * f.wave + f.phase) * f.sway;
      const x = wrap(f.x * this.world.w / WORLD.w + drift, -20, this.world.w + 20);
      const y = wrap(f.y * this.world.h / WORLD.h + t * f.vy, -30, this.world.h + 30);
      const twinkle = 0.75 + Math.sin(t * f.twinkle + f.phase) * 0.25;
      ctx.globalAlpha = f.alpha * alphaMul * twinkle;
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --------------------------------------------------------- Ivory city

  /**
   * Levande lager OVANPA arenamalningen. Malningen ager kompositionen; det har
   * ar bara det som ror sig. Darfor ar allt harinne placerat efter vad som
   * faktiskt finns i bilden - solen uppe till vanster, diset i dalen och vid
   * stadens fot, traden i for- och mellangrunden - och allt ligger pa lag
   * genomskinlighet. Blir nagot av det tydligt nog att marka som ett eget lager
   * har det gatt for langt.
   */
  drawIvoryCityDepth(ctx, t) {
    this.drawIvorySunGlow(ctx, t);
    this.drawIvoryLightShafts(ctx, t);
    this.drawIvoryMist(ctx, t);
    this.drawCityBirds(ctx, t);
    this.drawNazgul(ctx, t);
  }

  /** Framfor spelarna: lov som blaser forbi och pollen i motljuset. */
  drawIvoryCityForeground(ctx, t) {
    this.drawIvoryMotes(ctx, t);
    this.drawIvoryLeaves(ctx, t);
  }

  /**
   * Solen ligger bakom molnen uppe till vanster i malningen. Ett andande sken
   * pa samma stalle far ljuset i bilden att kannas levande i stallet for
   * intryckt. Det ar den enda effekt som ror bildens ljuskalla, sa den halls
   * svag - malningen har redan sin exponering.
   */
  drawIvorySunGlow(ctx, t) {
    const sun = IVORY.sun;
    const pulse = 0.82 + Math.sin(t * 0.00035) * 0.18;
    ctx.save();
    ctx.scale(this.world.w / WORLD.w, this.world.h / WORLD.h);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.5 * pulse;
    const glow = this.mapRadialSprite('ivory-sun', [
      [0, 'rgba(255,238,196,0.4)'],
      [0.35, 'rgba(255,212,150,0.14)'],
      [1, 'rgba(255,196,130,0)'],
    ]);
    const r = sun.r * pulse;
    ctx.drawImage(glow, sun.x - r, sun.y - r, r * 2, r * 2);
    ctx.restore();
  }

  /**
   * Ljusstralar ut ur solen, ned over dalen. Bilden har redan ljuset - det har
   * ska bara rora sig i det, sa vinklarna foljer malningens egen ljusriktning
   * (uppe till vanster, ned mot hoger).
   */
  drawIvoryLightShafts(ctx, t) {
    const sun = IVORY.sun;
    const len = 1700;
    ctx.save();
    ctx.scale(this.world.w / WORLD.w, this.world.h / WORLD.h);
    ctx.globalCompositeOperation = 'screen';
    ctx.translate(sun.x, sun.y);
    for (let i = 0; i < 4; i++) {
      const a = 0.12 + i * 0.17 + Math.sin(t * 0.00007 + i * 1.7) * 0.03;
      const spread = 0.028 + Math.sin(t * 0.00021 + i * 2.3) * 0.012;
      const alpha = Math.max(0, 0.05 + Math.sin(t * 0.0003 + i * 1.1) * 0.028);
      const g = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      g.addColorStop(0, `rgba(255,236,190,${alpha})`);
      g.addColorStop(0.45, `rgba(255,214,150,${alpha * 0.4})`);
      g.addColorStop(1, 'rgba(255,206,140,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - spread) * len, Math.sin(a - spread) * len);
      ctx.lineTo(Math.cos(a + spread) * len, Math.sin(a + spread) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Dis som driver i dalen och langs stadens fot. Malningen har redan
   * dimslojor pa just de hojderna, sa de har lagger sig i samma band och
   * smalter in - det ar darfor de placeras i hojdled och inte slumpas fritt.
   */
  drawIvoryMist(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const w of this.city.mist) {
      const x = wrap(w.x * this.world.w / WORLD.w + t * w.speed, -w.w, this.world.w + w.w);
      const y = w.y * this.world.h / WORLD.h + Math.sin(t * 0.0003 + w.phase) * 7;
      const mist = this.mapMistSprite(`ivory:${w.alpha}`, [
        [0, 'rgba(236,240,246,0)'],
        [0.5, `rgba(236,240,246,${w.alpha})`],
        [1, 'rgba(236,240,246,0)'],
      ]);
      ctx.drawImage(mist, x - w.w, y - w.h, w.w * 2, w.h * 2);
    }
    ctx.restore();
  }

  /**
   * Loven. Bilden har stora lovtrad i bada forgrundshornen, sa vinden bar loven
   * tvars over rutan. Djupet ligger i farten: de nara loven ar storre, snabbare
   * och mer genomskinliga an de bortre, vilket ar det som gor att de laser som
   * lov i luften och inte som prickar pa en skiva.
   */
  drawIvoryLeaves(ctx, t) {
    ctx.save();
    for (const l of this.city.leaves) {
      const x = wrap(l.x * this.world.w / WORLD.w + t * l.vx, -30, this.world.w + 30);
      const y = wrap(l.y * this.world.h / WORLD.h + t * l.vy + Math.sin(t * l.wave + l.phase) * l.sway, -30, this.world.h + 30);
      const rot = t * l.spin + l.phase;
      // Bladet vrider sig runt sin egen axel: bredden andas medan det snurrar.
      const flip = Math.abs(Math.cos(t * l.flip + l.phase));

      ctx.save();
      ctx.globalAlpha = l.alpha;
      ctx.fillStyle = l.color;
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, l.w * (0.25 + flip * 0.75), l.h, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Pollen och damm som star och lyser i motljuset. */
  drawIvoryMotes(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const m of this.city.motes) {
      const y = wrap(m.y * this.world.h / WORLD.h - t * m.rise, -20, this.world.h + 20);
      const x = wrap(m.x * this.world.w / WORLD.w + Math.sin(t * m.wobble + m.phase) * m.sway + t * m.drift, -20, this.world.w + 20);
      const pulse = 0.55 + Math.sin(t * m.pulse + m.phase) * 0.45;
      ctx.globalAlpha = m.alpha * pulse;
      ctx.fillStyle = '#fff0cd';
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Faglarna. Varje flock foljer en atta-formad bana och faglarna haller sina
   * platser i den - det ar sammanhanget som gor att de laser som faglar och
   * inte som prickar pa skarmen.
   */
  drawCityBirds(ctx, t) {
    ctx.save();
    ctx.strokeStyle = '#3d4152';
    ctx.lineCap = 'round';
    for (const flock of this.city.flocks) {
      const a = t * flock.speed + flock.phase;
      const fx = flock.cx * this.world.w / WORLD.w + Math.cos(a) * flock.rx;
      const fy = flock.cy * this.world.h / WORLD.h + Math.sin(a * 2) * flock.ry;
      const dir = Math.sin(a) > 0 ? -1 : 1;

      ctx.globalAlpha = flock.alpha;
      for (const b of flock.birds) {
        const x = fx + b.dx * dir;
        const y = fy + b.dy + Math.sin(t * 0.0009 + b.phase) * 5;
        const flap = Math.sin(t * b.flap + b.phase);
        const s = b.size;

        ctx.lineWidth = s * 0.36;
        ctx.beginPath();
        ctx.moveTo(x - s * dir, y + flap * s * 0.5);
        ctx.quadraticCurveTo(x - s * 0.35 * dir, y - flap * s * 0.35, x, y);
        ctx.quadraticCurveTo(x + s * 0.35 * dir, y - flap * s * 0.35, x + s * dir, y + flap * s * 0.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  primeNazgul(now, alreadyIvoryCity = false) {
    if (alreadyIvoryCity) return;
    this.city.nazgul.active = null;
    this.city.nazgul.nextAt = now + NAZGUL.firstDelayMs + Math.random() * NAZGUL.firstJitterMs;
  }

  spawnNazgul(now) {
    const fromLeft = Math.random() < 0.5;
    this.city.nazgul.active = {
      started: now,
      fromLeft,
      baseY: NAZGUL.baseY + Math.random() * 90,
      phase: Math.random() * Math.PI * 2,
    };
  }

  /**
   * Nazgulen. Sallsynt overflygning: den ska hinna glommas bort mellan gangerna
   * sa att den fortfarande skrammer.
   */
  drawNazgul(ctx, t) {
    const nz = this.city.nazgul;
    if (!nz.active && t >= nz.nextAt) this.spawnNazgul(t);
    if (!nz.active) return;

    const age = t - nz.active.started;
    if (age > NAZGUL.durationMs) {
      nz.active = null;
      nz.nextAt = t + NAZGUL.intervalMs + (Math.random() * 2 - 1) * NAZGUL.intervalJitterMs;
      return;
    }

    const p = clamp(age / NAZGUL.durationMs, 0, 1);
    const fade = clamp(Math.min(p / 0.1, (1 - p) / 0.15), 0, 1);
    const dir = nz.active.fromLeft ? 1 : -1;
    const endX = this.world.w + 320;
    const x = nz.active.fromLeft ? lerp(NAZGUL.startX, endX, p) : lerp(endX, NAZGUL.startX, p);
    const y = nz.active.baseY + Math.sin(p * Math.PI * 3 + nz.active.phase) * NAZGUL.waveAmp;
    const flap = Math.sin((age / NAZGUL.flapMs) * Math.PI * 2 + nz.active.phase);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * NAZGUL.scale, NAZGUL.scale);
    ctx.globalAlpha = 0.8 * fade;
    ctx.fillStyle = '#141119';

    // Vingarna: samma kurva speglad, med slaget i kontrollpunkten.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * 34, -18 - flap * 32, side * 84, -6 - flap * 40);
      ctx.quadraticCurveTo(side * 60, 10 - flap * 12, side * 30, 12);
      ctx.closePath();
      ctx.fill();
    }

    ctx.beginPath(); // kropp, hals och svans
    ctx.ellipse(0, 4, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.quadraticCurveTo(34, -2, 42, -12);
    ctx.lineTo(38, -2);
    ctx.quadraticCurveTo(30, 6, 14, 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-16, 2);
    ctx.quadraticCurveTo(-44, 10, -62, 22);
    ctx.lineTo(-52, 8);
    ctx.quadraticCurveTo(-34, 2, -16, -2);
    ctx.closePath();
    ctx.fill();

    ctx.fillRect(-6, -14, 9, 14); // ryttaren
    ctx.restore();
  }

  /**
   * Kartor med LJUS bakgrundsbild far solida plattformar, inte bara
   * markeringar. Mot fjordens morka bild racker en ljus kantlinje, men mot en
   * solbelyst malning forsvinner den i detaljerna - och var man kan sta far
   * aldrig vara en gissning.
   */
  solidPlatforms() {
    return this.isIvoryCityArena();
  }

  drawTerrain(ctx) {
    // Bildlagret ar oberoende av serverns kollisionsrutor. Fyll berget under
    // markbilderna sa att en bred skarm aldrig visar himmel under jordmassan.
    ctx.fillStyle = '#292a2b';
    for (const pl of this.platforms) {
      if (pl.ground && !pl.bridge) {
        const outerPad = pl.x === 0 || pl.x + pl.w === this.world.w ? 40 : 0;
        ctx.fillRect(pl.x - (pl.x === 0 ? outerPad : 0), pl.y + 175, pl.w + outerPad, this.world.h - pl.y);
      }
    }
    const bridge = this.platforms.find((pl) => pl.bridge);
    if (bridge) {
      const pit = ctx.createLinearGradient(0, bridge.y + 80, 0, this.world.h);
      pit.addColorStop(0, 'rgba(25,34,40,0.12)');
      pit.addColorStop(1, 'rgba(10,17,25,0.9)');
      ctx.fillStyle = pit;
      ctx.fillRect(bridge.x, bridge.y + 80, bridge.w, this.world.h - bridge.y - 80);
    }

    for (const piece of this.terrain) {
      const img = this.terrainImages.get(piece.asset);
      if (!img) continue;
      ctx.save();
      if (piece.flipX) {
        ctx.translate(piece.x + piece.w, piece.y);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, piece.w, piece.h);
      } else {
        ctx.drawImage(img, piece.x, piece.y, piece.w, piece.h);
      }
      ctx.restore();
    }
  }

  drawTerrainEdges(ctx) {
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(25, 30, 25, 0.6)';
    for (const pl of this.platforms) {
      if (pl.archRise) continue;
      strokeLine(ctx, pl.x, pl.y + 2, pl.x + pl.w, pl.y + 2);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(246, 236, 206, 0.8)';
    for (const pl of this.platforms) {
      if (pl.archRise) {
        ctx.beginPath();
        for (let x = pl.x; x <= pl.x + pl.w; x += 10) {
          const y = platformSurfaceY(pl, x);
          if (x === pl.x) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else {
        strokeLine(ctx, pl.x, pl.y, pl.x + pl.w, pl.y);
      }
    }
    ctx.restore();
  }

  drawPlatforms(ctx, overlay = false) {
    const stone = this.solidPlatforms();
    ctx.save();
    for (const pl of this.platforms) {
      if (overlay) {
        ctx.fillStyle = pl.ground ? 'rgba(255,209,102,0.16)' : 'rgba(77,195,255,0.18)';
        ctx.strokeStyle = pl.ground ? 'rgba(255,209,102,0.88)' : 'rgba(77,195,255,0.82)';
        ctx.lineWidth = 3;
        roundRect(ctx, pl.x, pl.y, pl.w, pl.h, pl.ground ? 0 : 4);
        ctx.fill();
        ctx.stroke();
        continue;
      }

      if (stone) {
        // Marken ar 114 px hog men bara ovankanten ar kollision. Som solid
        // skiva lagger den en blek vagg over hela forgrunden i malningen, sa
        // den tonar ut nedat - kanten man landar pa ar lika tydlig anda.
        const depth = pl.ground ? 34 : pl.h;
        const face = ctx.createLinearGradient(0, pl.y, 0, pl.y + depth);
        face.addColorStop(0, pl.ground ? '#c6bdac' : '#cdc5b4');
        face.addColorStop(0.45, pl.ground ? '#8b8375' : '#9d9587');
        face.addColorStop(1, pl.ground ? 'rgba(58,50,42,0)' : '#5d564b');
        ctx.fillStyle = face;
        roundRect(ctx, pl.x, pl.y, pl.w, pl.ground ? depth : pl.h, pl.ground ? 0 : 4);
        ctx.fill();

        ctx.fillStyle = 'rgba(255,250,236,0.85)';
        ctx.fillRect(pl.x, pl.y, pl.w, 3);
        if (!pl.ground) {
          ctx.fillStyle = 'rgba(28,22,18,0.45)';
          ctx.fillRect(pl.x, pl.y + pl.h - 3, pl.w, 3);
        }

        // Skarvar i murverket, sa att en 300 px lang avsats inte blir en list.
        ctx.strokeStyle = 'rgba(60,54,46,0.28)';
        ctx.lineWidth = 1.5;
        const seamTo = pl.y + (pl.ground ? 16 : pl.h);
        for (let x = pl.x + 34; x < pl.x + pl.w - 12; x += 40) strokeLine(ctx, x, pl.y + 4, x, seamTo);
        continue;
      }

      ctx.fillStyle = pl.ground ? '#2b2036' : '#332742';
      roundRect(ctx, pl.x, pl.y, pl.w, pl.h, pl.ground ? 0 : 6);
      ctx.fill();

      ctx.fillStyle = pl.ground ? '#4a3a5c' : '#584571';
      roundRect(ctx, pl.x, pl.y, pl.w, 5, pl.ground ? 0 : 3);
      ctx.fill();

      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(pl.x, pl.y + pl.h - 3, pl.w, 3);
    }
    ctx.restore();
  }

  /**
   * Markerar var man faktiskt kan sta. Ritas alltid ovanpa bakgrunden, aven
   * nar arenabilden ar laddad, eftersom kollisionsytorna annars gommer sig i
   * detaljerna. Den ljusa linjen ligger exakt pa den kant spelaren landar pa.
   */
  drawPlatformGuides(ctx) {
    const pulse = 0.86 + Math.sin((performance.now() / GUIDE.pulseMs) * Math.PI * 2) * 0.14;
    const light = this.guideLight();

    ctx.save();
    ctx.lineCap = 'round';

    for (const pl of this.platforms) {
      const y = pl.y + 0.5; // halv pixel: linjen blir skarp i stallet for suddig
      const x0 = pl.x + GUIDE.inset;
      const x1 = pl.x + pl.w - GUIDE.inset;

      if (pl.ground) {
        // Golvet gar inte att missa, det behover bara en tunn markering av
        // exakt var ytan borjar.
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 5;
        strokeLine(ctx, pl.x, y + 2.5, pl.x + pl.w, y + 2.5);
        ctx.strokeStyle = `rgba(${light},${0.5 * pulse})`;
        ctx.lineWidth = 2.5;
        strokeLine(ctx, pl.x, y, pl.x + pl.w, y);
        continue;
      }

      // Svagt sken ovanfor ytan - antyder att ytan ar upplyst uppifran.
      const up = ctx.createLinearGradient(0, y - GUIDE.glowUp, 0, y);
      up.addColorStop(0, `rgba(${light},0)`);
      up.addColorStop(1, `rgba(${light},${0.22 * pulse})`);
      ctx.fillStyle = up;
      ctx.fillRect(pl.x, y - GUIDE.glowUp, pl.w, GUIDE.glowUp);

      // Morknad platta over hela kollisionsrutan. Den ar det som gor att
      // plattformen loser ut sig ur bakgrunden var den an ligger - men pa
      // kartor med solida plattformar ar kroppen redan markeringen, och da
      // skulle plattan bara smutsa ned stenen.
      if (!this.solidPlatforms()) {
        ctx.fillStyle = 'rgba(14,9,26,0.42)';
        roundRect(ctx, pl.x, y, pl.w, Math.max(pl.h, GUIDE.plateH), 4);
        ctx.fill();
      }

      // Sjalva kanten: morkt streck underst, ljust ovanpa.
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = GUIDE.lineW + 3;
      strokeLine(ctx, x0, y + 2, x1, y + 2);
      ctx.strokeStyle = `rgba(${light},${0.95 * pulse})`;
      ctx.lineWidth = GUIDE.lineW;
      strokeLine(ctx, x0, y, x1, y);

      // Andmarkeringar: hakar nedat sa att man ser var kanten tar slut. De
      // hoppas over dar plattformen gar ut ur bilden - dar finns ingen kant.
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(${light},${0.8 * pulse})`;
      if (pl.x > 0) strokeLine(ctx, x0, y + 1, x0, y + GUIDE.capH);
      if (pl.x + pl.w < WORLD.w) strokeLine(ctx, x1, y + 1, x1, y + GUIDE.capH);
    }

    ctx.restore();
  }

  drawPowerups(ctx, powerups = []) {
    const t = performance.now();

    for (const pu of powerups) {
      const kind = POWERUP_KINDS[pu.k] ?? POWERUP_KINDS.pizza;
      const bob = Math.sin((t / POWERUP.bobMs + pu.i * 0.19) * Math.PI * 2) * POWERUP.bobAmp;
      const x = pu.x;
      const y = pu.y + bob;
      const size = POWERUP.w * 1.18;

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.ellipse(x, pu.y + POWERUP.hover, POWERUP.w * 0.42, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.45 + Math.sin(t / 180 + pu.i) * 0.12;
      ctx.strokeStyle = kind.ring;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      const sprite = this.powerupSprites[kind.id];
      if (sprite) {
        ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
      } else if (kind.id === 'kebab') {
        drawFallbackKebab(ctx, x, y);
      } else if (kind.id === 'cola') {
        drawFallbackCola(ctx, x, y);
      } else if (kind.id === 'chili') {
        drawFallbackChili(ctx, x, y);
      } else {
        drawFallbackPizza(ctx, x, y);
      }

      if (this.debug) {
        ctx.strokeStyle = '#7bf1a8';
        ctx.lineWidth = 2;
        ctx.strokeRect(pu.x - POWERUP.w / 2, pu.y - POWERUP.h / 2, POWERUP.w, POWERUP.h);
      }
      ctx.restore();
    }
  }

  drawKaidaImage(ctx, img, x, y, facing, w, h, alpha = 1) {
    if (!img) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing || 1, 1);
    ctx.globalAlpha *= alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  drawProjectiles(ctx, projectiles = []) {
    const cfg = ABILITY_TUNING.axeThrow;
    const t = performance.now();

    for (const pr of projectiles) {
      const vx = pr.vx ?? pr.f ?? 1;
      const vy = pr.vy ?? 0;
      const len = Math.hypot(vx, vy) || 1;
      const nx = vx / len;
      const ny = vy / len;
      const dir = pr.f || Math.sign(vx) || 1;
      const spin = (pr.a ?? 0) + (t / 48) * dir;

      if (pr.k === 'sun_fire') {
        this.drawSunFireProjectile(ctx, pr);
        continue;
      }

      if (pr.k === 'crescent') {
        const image = this.sprites.kaida?.fx.crescent_projectile;
        if (image) {
          for (let ghost = 3; ghost >= 1; ghost--) {
            this.drawKaidaImage(ctx, image, pr.x - dir * ghost * 15, pr.y, dir, 98, 49, 0.1 + (3 - ghost) * 0.07);
          }
          this.drawKaidaImage(ctx, image, pr.x, pr.y, dir, 112, 56, 1);
        } else {
          ctx.save();
          ctx.translate(pr.x, pr.y);
          ctx.scale(dir, 1);
          ctx.fillStyle = KAIDA_FX.wind;
          for (let y = -12; y <= 12; y += 4) {
            const x = 12 - Math.round(Math.abs(y) / 4) * 4;
            ctx.fillRect(x - 8, y, 8, 4);
          }
          ctx.restore();
        }
        continue;
      }

      if (pr.k === 'harpoon') {
        this.drawHarpoonProjectile(ctx, pr);
        continue;
      }

      this.drawAxeTrail(ctx, pr, nx, ny, spin, t);

      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(spin);
      if (this.axe) {
        const h = 70;
        const w = h * (this.axe.width / this.axe.height);
        ctx.drawImage(this.axe, -w / 2, -h / 2, w, h);
      } else {
        drawFallbackAxe(ctx);
      }
      ctx.restore();

      if (this.debug) {
        ctx.save();
        ctx.strokeStyle = '#d8e2f0';
        ctx.lineWidth = 2;
        ctx.strokeRect(pr.x - cfg.w / 2, pr.y - cfg.h / 2, cfg.w, cfg.h);
        ctx.restore();
      }
    }
  }

  drawAxeTrail(ctx, pr, nx, ny, spin, t) {
    const cfg = AXE_THROW_FX;
    const px = -ny;
    const py = nx;
    const tailX = pr.x - nx * cfg.trailLength;
    const tailY = pr.y - ny * cfg.trailLength;
    const wave = Math.sin(t / 55 + (pr.i ?? 0) * 1.7) * 4;
    const trail = ctx.createLinearGradient(tailX, tailY, pr.x, pr.y);
    trail.addColorStop(0, 'rgba(77, 195, 255, 0)');
    trail.addColorStop(0.48, 'rgba(77, 195, 255, 0.24)');
    trail.addColorStop(0.82, 'rgba(190, 235, 255, 0.62)');
    trail.addColorStop(1, 'rgba(244, 251, 255, 0.18)');

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = trail;
    ctx.shadowColor = cfg.glow;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(pr.x - nx * 10 + px * 9, pr.y - ny * 10 + py * 9);
    ctx.quadraticCurveTo(
      pr.x - nx * 58 + px * (wave + 6),
      pr.y - ny * 58 + py * (wave + 6),
      tailX + px * 1.5,
      tailY + py * 1.5,
    );
    ctx.quadraticCurveTo(
      pr.x - nx * 58 + px * (wave - 6),
      pr.y - ny * 58 + py * (wave - 6),
      pr.x - nx * 10 - px * 9,
      pr.y - ny * 10 - py * 9,
    );
    ctx.closePath();
    ctx.fill();

    ctx.lineCap = 'round';
    ctx.strokeStyle = cfg.core;
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.moveTo(pr.x - nx * 18, pr.y - ny * 18);
    ctx.quadraticCurveTo(
      pr.x - nx * 60 + px * wave,
      pr.y - ny * 60 + py * wave,
      tailX,
      tailY,
    );
    ctx.stroke();

    // Tva tunnare strimmor delar upp sparet och far yxan att se snabbare ut.
    ctx.strokeStyle = cfg.glow;
    ctx.shadowBlur = 6;
    ctx.lineWidth = 1.5;
    for (const side of [-1, 1]) {
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.moveTo(pr.x - nx * 26 + px * side * 12, pr.y - ny * 26 + py * side * 12);
      ctx.quadraticCurveTo(
        pr.x - nx * 58 + px * (side * 13 + wave),
        pr.y - ny * 58 + py * (side * 13 + wave),
        pr.x - nx * 82 + px * side * 5,
        pr.y - ny * 82 + py * side * 5,
      );
      ctx.stroke();
    }

    // En roterande ljusbage runt bladet binder sparet till yxans snurr.
    ctx.translate(pr.x, pr.y);
    ctx.rotate(spin);
    ctx.globalAlpha = 0.62;
    ctx.strokeStyle = cfg.core;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 32, -0.82, 0.72);
    ctx.stroke();
    ctx.restore();
  }

  drawSunFireProjectile(ctx, pr) {
    const vx = pr.vx ?? pr.f ?? 1;
    const vy = pr.vy ?? 0;
    const len = Math.hypot(vx, vy) || 1;
    const nx = vx / len;
    const ny = vy / len;
    const dir = pr.f || Math.sign(vx) || 1;
    const strength = clamp(pr.s ?? 0, 0, 1);
    const hitW = pr.w ?? lerp(ABILITY_TUNING.sunFire.wMin, ABILITY_TUNING.sunFire.wMax, strength);
    const hitH = pr.h ?? lerp(ABILITY_TUNING.sunFire.hMin, ABILITY_TUNING.sunFire.hMax, strength);
    const spriteSize = Math.max(hitW * 2.05, hitH * 1.85);
    const t = performance.now();
    const px = -ny;
    const py = nx;
    const tail = spriteSize * (1.05 + strength * 0.55);

    // Den breda, blurrade eldsvansen ar statisk i projektilens lokala rum.
    // Rastrera den en gang och transformera bilden i stallet for att skapa en
    // ny gradient och stor blur-yta for varje projektil och bildruta.
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(Math.atan2(ny, nx));
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.74 + strength * 0.2;
    ctx.drawImage(this.cleoSunTrailSprite(), -tail, -spriteSize * 0.55, tail + spriteSize * 0.22, spriteSize * 1.1);
    ctx.restore();

    // Tva rosa sidoband flatar sig runt solkarnan och skiljer Cleos eld fran
    // vanliga orange projektiler.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2 + strength * 1.8;
    ctx.strokeStyle = SUN_FIRE_FX.rose;
    for (const side of [-1, 1]) {
      const wave = Math.sin(t / 58 + side * Math.PI * 0.5) * spriteSize * 0.11;
      ctx.beginPath();
      ctx.moveTo(pr.x - nx * 12 + px * side * spriteSize * 0.2, pr.y - ny * 12 + py * side * spriteSize * 0.2);
      ctx.quadraticCurveTo(
        pr.x - nx * tail * 0.48 + px * (side * spriteSize * 0.12 + wave),
        pr.y - ny * tail * 0.48 + py * (side * spriteSize * 0.12 + wave),
        pr.x - nx * tail * 0.9,
        pr.y - ny * tail * 0.9,
      );
      ctx.globalAlpha = 0.12 + strength * 0.08;
      ctx.lineWidth = 10 + strength * 3;
      ctx.stroke();
      ctx.globalAlpha = 0.52 + strength * 0.22;
      ctx.lineWidth = 2.2 + strength * 1.8;
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.2 + strength * 0.18;
    const glowSize = spriteSize * 1.5;
    ctx.drawImage(this.cleoGlowSprite('sunProjectile'), pr.x - glowSize / 2, pr.y - glowSize / 2, glowSize, glowSize);
    ctx.restore();

    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(t / 330);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.62 + strength * 0.28;
    const crownSize = spriteSize * (1.05 + strength * 0.2 + Math.sin(t / 90) * 0.03);
    ctx.drawImage(this.cleoSunCrownSprite(SUN_FIRE_FX.core, 8), -crownSize / 2, -crownSize / 2, crownSize, crownSize);
    ctx.restore();

    ctx.save();
    ctx.translate(pr.x, pr.y);
    if (dir > 0) ctx.scale(-1, 1);
    if (this.sunFireProjectile) {
      ctx.drawImage(this.cleoScaledSprite(this.sunFireProjectile, 192), -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
    } else {
      drawFallbackSunFireProjectile(ctx, spriteSize);
    }
    ctx.restore();

    if (this.debug) {
      ctx.save();
      ctx.strokeStyle = '#ff9f1c';
      ctx.lineWidth = 2;
      ctx.strokeRect(pr.x - hitW / 2, pr.y - hitH / 2, hitW, hitH);
      ctx.restore();
    }
  }

  /**
   * Vikings kastade harpun. Bilden pekar hoger; spegla nar den flyger vanster.
   * Repet ritas i drawReelRopes sa att det kan folja aven efter traffen.
   */
  drawHarpoonProjectile(ctx, pr) {
    const dir = pr.f || Math.sign(pr.vx ?? 0) || 1;
    const len = HARPOON_LEN;
    const h = len * (HARPOON_SPRITE.sh / HARPOON_SPRITE.sw);
    const t = performance.now();
    const wake = 0.72 + Math.sin(t / 62 + (pr.i ?? 0)) * 0.16;

    // En smal kometsvans gor det langsammare kastet latt att lasa utan att
    // forvandla hamprepet till ett energivapen.
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.scale(dir, 1);
    ctx.globalCompositeOperation = 'screen';
    const trail = ctx.createLinearGradient(-112, 0, -12, 0);
    trail.addColorStop(0, 'rgba(72, 200, 255, 0)');
    trail.addColorStop(0.62, 'rgba(72, 200, 255, 0.28)');
    trail.addColorStop(1, 'rgba(234, 250, 255, 0.78)');
    ctx.globalAlpha = wake;
    ctx.strokeStyle = trail;
    ctx.shadowColor = HARPOON_FX.glow;
    ctx.shadowBlur = 9;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-108, Math.sin(t / 90) * 3);
    ctx.quadraticCurveTo(-62, -7, -18, 0);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.globalAlpha *= 0.55;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-82, side * 7);
      ctx.quadraticCurveTo(-46, side * 4, -10, side * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(pr.x, pr.y);
    if (dir < 0) ctx.scale(-1, 1);
    if (this.harpoon) {
      const s = HARPOON_SPRITE;
      ctx.drawImage(this.harpoon, s.sx, s.sy, s.sw, s.sh, -len / 2, -h / 2, len, h);
    } else {
      drawFallbackHarpoon(ctx, len, h);
    }
    ctx.restore();

    if (this.debug) {
      const cfg = ABILITY_TUNING.lasso;
      ctx.save();
      ctx.strokeStyle = '#c9a36a';
      ctx.lineWidth = 2;
      ctx.strokeRect(pr.x - cfg.w / 2, pr.y - cfg.h / 2, cfg.w, cfg.h);
      ctx.restore();
    }
  }

  /**
   * Harpunrepet i tva skeden. Medan harpunen flyger spanns repet fran vikingens
   * hand ut till projektilens bakande (o = agarens id i ognapsbilden). Nar kroken
   * sitter forsvinner projektilen och offret bar i stallet fangarens id (gb) - da
   * slapas det in, och repet foljer bada kropparna hela vagen.
   */
  drawReelRopes(ctx, players, projectiles = []) {
    let byId = null;
    const lookup = (id) => {
      if (!byId) {
        byId = new Map();
        for (const q of players) byId.set(q.i, q);
      }
      return byId.get(id);
    };

    for (const pr of projectiles) {
      if (pr.k !== 'harpoon') continue;
      const owner = lookup(pr.o);
      if (!owner) continue;
      const dir = pr.f || Math.sign(pr.vx ?? 0) || 1;
      const hx = owner.x + PLAYER.w / 2 + owner.f * (PLAYER.w * 0.42);
      const hy = owner.y + PLAYER.h * 0.42;
      // Fast i harpunens bakande sa att repet moter skaftet, inte spetsen.
      const rx = pr.x - dir * (HARPOON_LEN * 0.42);
      drawRope(ctx, hx, hy, rx, pr.y, 0.95);
      this.drawHarpoonPulse(ctx, hx, hy, rx, pr.y, pr.i ?? 0, 0.55);
    }

    for (const p of players) {
      if (!p.gb) continue;
      const puller = lookup(p.gb);
      if (!puller) continue;
      const hx = puller.x + PLAYER.w / 2 + puller.f * (PLAYER.w * 0.42);
      const hy = puller.y + PLAYER.h * 0.42;
      const tx = p.x + PLAYER.w / 2;
      const ty = p.y + PLAYER.h * 0.45;
      drawRope(ctx, hx, hy, tx, ty, 0.95);
      this.drawHarpoonPulse(ctx, hx, hy, tx, ty, p.i, 0.88);

      // Den fangade spelaren far en liten roterande lasring. Den sitter vid
      // kroppen och gor det tydligt vem repet faktiskt har fatt tag i.
      const spin = performance.now() / 170 + p.i;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(spin);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.64;
      ctx.strokeStyle = HARPOON_FX.hook;
      ctx.shadowColor = HARPOON_FX.glow;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.ellipse(0, 0, PLAYER.w * 0.68, PLAYER.h * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawHarpoonPulse(ctx, x0, y0, x1, y1, seed, alpha) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 8) return;
    const phase = ((performance.now() * 0.00125 + seed * 0.173) % 1 + 1) % 1;
    const px = x0 + dx * phase;
    const py = y0 + dy * phase;
    const nx = -dy / len;
    const ny = dx / len;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = alpha * Math.sin(phase * Math.PI);
    ctx.strokeStyle = HARPOON_FX.core;
    ctx.shadowColor = HARPOON_FX.glow;
    ctx.shadowBlur = 9;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - dx / len * 8 + nx * 1.5, py - dy / len * 8 + ny * 1.5);
    ctx.lineTo(px + dx / len * 8 - nx * 1.5, py + dy / len * 8 - ny * 1.5);
    ctx.stroke();
    ctx.restore();
  }

  drawDioraLinks(ctx, players) {
    const lookup = new Map(players.filter((p) => !p.d).map((p) => [p.i, p]));
    const now = performance.now();
    const sources = players.filter(p => !p.d && p.tm === 'diora');
    const ownDiora = sources.some(p => this.isLocalPlayer(p.i));
    const liveIds = new Set(sources.map(p => p.i));
    for (const id of this.dioraLinkStates.keys()) {
      if (!liveIds.has(id)) this.dioraLinkStates.delete(id);
    }
    this.dioraLinks = [];
    // Keep our link above other Dioras when several connections overlap.
    sources.sort((a, b) => Number(this.isLocalPlayer(a.i)) - Number(this.isLocalPlayer(b.i)));
    for (const p of sources) {
      // Panacea keeps its actual recipient even if the ordinary link changes.
      const target = lookup.get(p.dp > 0 ? p.dpt : p.dt);
      const targetId = target?.i ?? 0;
      let state = this.dioraLinkStates.get(p.i);
      if (!state || state.targetId !== targetId) {
        state = { targetId, changedAt: now };
        this.dioraLinkStates.set(p.i, state);
      }
      if (!target) continue;
      const owned = this.isLocalPlayer(p.i);
      const emphasis = ownDiora && !owned ? DIORA_LINK_FX.otherAlpha : 1;
      const color = p.dp > 0 ? DIORA_FX.gold : p.dl === 2 ? DIORA_FX.enemy : DIORA_FX.life;
      const feetY = p.y + PLAYER.h;
      const x0 = p.dp > 0
        ? p.x + PLAYER.w / 2 + p.f * DIORA_PANACEA_STAFF_TIP.x
        : p.x + PLAYER.w / 2;
      const y0 = p.dp > 0
        ? feetY - DIORA_PANACEA_STAFF_TIP.aboveFeet
        : p.y + PLAYER.h * 0.5;
      const x1 = target.x + PLAYER.w / 2;
      const y1 = target.y + PLAYER.h * 0.5;
      this.dioraLinks.push({ source: p, target, owned, emphasis, color, changedAt: state.changedAt, x0, y0, x1, y1 });
      if (target.i === p.i) continue;
      const pulse = (owned ? 0.86 : 0.58) + Math.sin(now / 180 + p.i) * 0.06;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      if (owned) {
        // A dark edge preserves contrast against bright arenas and spell effects.
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = '#081a14';
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = p.dp > 0 ? 10 : 8;
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'screen';
      if (p.dp > 0) {
        // Canvas shadowBlur pa en lang, rorlig lank ar mycket dyrt pa aldre
        // integrerade GPU:er. Tre vanliga streck ger samma mjuka silhuett utan
        // att webblasaren maste blurra en stor mellanbuffer varje bildruta.
        strokeDioraGlow(ctx, color, 0.76 * emphasis, 7, 18);
        // A bright moving core makes the channel read as active power.
        ctx.setLineDash([19, 32]);
        ctx.lineDashOffset = -now / 22;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        strokeDioraGlow(ctx, DIORA_FX.lifeCore, (0.5 + Math.sin(now / 95) * 0.16) * emphasis, 2.5, 9);
        ctx.setLineDash([]);
        fillDioraGlow(ctx, x0, y0, 5 + Math.sin(now / 95) * 1.5, DIORA_FX.lifeCore, 0.85 * emphasis, 9);
      } else {
        strokeDioraGlow(ctx, color, pulse * emphasis, owned ? 5 : 3, owned ? 12 : 8);
        if (owned) strokeDioraGlow(ctx, DIORA_FX.lifeCore, 0.8, 1.5, 3);
      }
      ctx.beginPath();
      ctx.arc(x1, y1, 23 + Math.sin(now / 130) * 2, 0, Math.PI * 2);
      if (p.dp > 0) strokeDioraGlow(ctx, DIORA_FX.lifeCore, 0.85 * emphasis, 2.5, 10);
      else strokeDioraGlow(ctx, color, pulse * emphasis, owned ? 4 : 2.5, 10);
      ctx.restore();
    }
  }

  drawDioraLinkHighlights(ctx) {
    if (!this.dioraLinks.length) return;
    const now = performance.now();
    const targets = new Map();
    const transform = ctx.getTransform();
    const deviceScale = this.canvas.width / (this.canvas.clientWidth || this.canvas.width);
    // Keep the symbol legible at camera zoom and on a scaled shared screen.
    const unit = deviceScale / Math.max(0.01, Math.hypot(transform.a, transform.b));
    for (const link of this.dioraLinks) {
      const group = targets.get(link.target.i) ?? [];
      group.push(link);
      targets.set(link.target.i, group);
      const elapsed = now - link.changedAt;
      if (elapsed < 0 || elapsed >= DIORA_LINK_FX.travelMs || link.source.i === link.target.i) continue;
      const progress = elapsed / DIORA_LINK_FX.travelMs;
      const x = link.x0 + (link.x1 - link.x0) * progress;
      const y = link.y0 + (link.y1 - link.y0) * progress;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = link.emphasis;
      ctx.fillStyle = '#081a14';
      ctx.beginPath();
      ctx.arc(x, y, 6 * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'screen';
      fillDioraGlow(ctx, x, y, 4 * unit, link.color, link.emphasis, 6 * unit);
      fillDioraGlow(ctx, x, y, 2 * unit, DIORA_FX.lifeCore, link.emphasis, 2 * unit);
      ctx.restore();
    }
    const groups = [...targets.values()].sort((a, b) => Number(a.some(link => link.owned)) - Number(b.some(link => link.owned)));
    for (const group of groups) {
      // One symbol per target; a local connection takes priority over remote ones.
      const own = group.filter(link => link.owned);
      const links = own.length ? own : group;
      const link = links[0];
      const plate = this.playerPlates.get(link.target.i);
      if (!plate) continue;
      const pop = Math.max(...links.map(item => {
        const progress = clamp((now - item.changedAt) / DIORA_LINK_FX.pulseMs, 0, 1);
        return Math.sin(progress * Math.PI);
      }));
      const radius = DIORA_LINK_FX.markerSize * (1 + pop * 0.45);
      // Local-player arrows and seat labels already occupy the space above names.
      const localGap = this.isLocalPlayer(link.target.i) ? (this.localPlayerIds.size > 1 ? 40 : 22) : 0;
      const x = plate.cx;
      const y = plate.top - localGap - 18 * unit;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(unit, unit);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = link.emphasis;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#081a14';
      ctx.lineWidth = 5;
      ctx.fillStyle = link.color;
      ctx.beginPath();
      ctx.moveTo(0, -radius);
      ctx.lineTo(radius * 0.8, 0);
      ctx.lineTo(0, radius);
      ctx.lineTo(-radius * 0.8, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = DIORA_FX.lifeCore;
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.45);
      ctx.lineTo(radius * 0.3, 0);
      ctx.lineTo(0, radius * 0.45);
      ctx.lineTo(-radius * 0.3, 0);
      ctx.closePath();
      ctx.fill();
      if (this.localPlayerIds.size > 1 && own.length) {
        ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const label = own.map(item => this.localStyle(item.source.i).label).join('/');
        ctx.lineWidth = 4;
        ctx.strokeText(label, radius + 6, 0);
        ctx.fillText(label, radius + 6, 0);
      }
      ctx.restore();
    }
  }

  drawDioraBarrier(ctx, p, cx, cy) {
    const now = performance.now();
    const pulse = 0.7 + Math.sin(now / 150 + p.i) * 0.18;
    const image = this.sprites.diora?.fx[`barrier${1 + Math.floor(now / 180) % 3}`];
    if (image) {
      this.drawKaidaImage(ctx, this.dioraScaledSprite(image, 100, 110), cx, cy, 1, 100, 110, pulse);
      return;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = pulse * 0.16;
    ctx.fillStyle = DIORA_FX.gold;
    ctx.beginPath();
    ctx.ellipse(cx, cy, PLAYER.w * 1.02, PLAYER.h * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy, PLAYER.w * 0.92, PLAYER.h * 0.8, 0, 0, Math.PI * 2);
    strokeDioraGlow(ctx, DIORA_FX.gold, pulse, 2.5, 9);
    ctx.restore();
  }

  drawDioraTonic(ctx, p, cx, feetY) {
    const now = performance.now();
    const image = this.sprites.diora?.fx[`tonic${1 + Math.floor(now / 180) % 3}`];
    if (image) {
      this.drawKaidaImage(ctx, this.dioraScaledSprite(image, 32, 32), cx, feetY - PLAYER.h * 0.5, 1, 32, 32, 0.85);
      return;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.setLineDash([6, 7]);
    ctx.lineDashOffset = -now / 45;
    ctx.beginPath();
    ctx.ellipse(cx, feetY + 1, PLAYER.w * 0.85, 9, 0, 0, Math.PI * 2);
    strokeDioraGlow(ctx, DIORA_FX.life, 0.55 + Math.sin(now / 120 + p.i) * 0.16, 2, 6);
    ctx.restore();
  }

  dioraScaledSprite(image, width, height, tint = '') {
    let sizes = this.dioraScaledSprites.get(image);
    if (!sizes) {
      sizes = new Map();
      this.dioraScaledSprites.set(image, sizes);
    }
    const key = `${width}x${height}:${tint}`;
    let canvas = sizes.get(key);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, 0, 0, width, height);
    if (tint) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, width, height);
    }
    sizes.set(key, canvas);
    return canvas;
  }

  dioraFlashSprite(color) {
    let canvas = this.dioraFlashSprites.get(color);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.35, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
    this.dioraFlashSprites.set(color, canvas);
    return canvas;
  }

  vikingFxSprite(key, width, height, paint) {
    let canvas = this.vikingFxSprites.get(key);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext('2d'), width, height);
    this.vikingFxSprites.set(key, canvas);
    return canvas;
  }

  vikingFlashSprite(color) {
    return this.vikingFxSprite(`flash:${color}`, 256, 256, (ctx) => {
      const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.35, color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
    });
  }

  vikingIceMistSprite() {
    return this.vikingFxSprite('ice-mist', 128, 128, (ctx) => {
      const mist = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      mist.addColorStop(0, ICE_SPIKE_FX.mistCore);
      mist.addColorStop(0.48, ICE_SPIKE_FX.mistEdge);
      mist.addColorStop(1, 'rgba(20, 132, 210, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, 128, 128);
    });
  }

  mapFxSprite(key, width, height, paint) {
    let canvas = this.mapFxSprites.get(key);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext('2d'), width, height);
    this.mapFxSprites.set(key, canvas);
    return canvas;
  }

  mapRadialSprite(key, stops) {
    return this.mapFxSprite(`radial:${key}`, 256, 256, (ctx) => {
      const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (const [offset, color] of stops) gradient.addColorStop(offset, color);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
    });
  }

  mapMistSprite(key, stops) {
    return this.mapFxSprite(`mist:${key}`, 256, 128, (ctx) => {
      const gradient = ctx.createLinearGradient(0, 64, 256, 64);
      for (const [offset, color] of stops) gradient.addColorStop(offset, color);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(128, 64, 128, 64, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  cleoFxSprite(key, width, height, paint) {
    let canvas = this.cleoFxSprites.get(key);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext('2d'), width, height);
    this.cleoFxSprites.set(key, canvas);
    return canvas;
  }

  cleoScaledSprite(image, width, height = width) {
    if (!image) return image;
    let sizes = this.cleoScaledSprites.get(image);
    if (!sizes) {
      sizes = new Map();
      this.cleoScaledSprites.set(image, sizes);
    }
    const key = `${width}x${height}`;
    let canvas = sizes.get(key);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, width, height);
    sizes.set(key, canvas);
    return canvas;
  }

  cleoGlowSprite(kind) {
    const specs = {
      sunChannel: [
        [0, '#fff8c7'],
        [0.42, 'rgba(255, 196, 38, 0.72)'],
        [1, 'rgba(255, 126, 0, 0)'],
      ],
      sunProjectile: [
        [0, '#fff6bf'],
        [0.42, '#ff9f1c'],
        [1, 'rgba(255, 159, 28, 0)'],
      ],
      shieldAura: [
        [0, 'rgba(255, 209, 102, 0.8)'],
        [0.55, 'rgba(255, 77, 157, 0.5)'],
        [1, 'rgba(255, 77, 157, 0)'],
      ],
      shieldOrb: [
        [0, 'rgba(255, 248, 214, 0.95)'],
        [0.38, 'rgba(255, 209, 102, 0.72)'],
        [1, 'rgba(255, 77, 157, 0)'],
      ],
    };
    const stops = specs[kind];
    return this.cleoFxSprite(`glow:${kind}`, 256, 256, (ctx) => {
      const gradient = ctx.createRadialGradient(128, 128, kind === 'sunChannel' ? 24 : 0, 128, 128, 128);
      for (const [offset, color] of stops) gradient.addColorStop(offset, color);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
    });
  }

  cleoSunCrownSprite(color, rays) {
    return this.cleoFxSprite(`sun-crown:${color}:${rays}`, 192, 192, (ctx) => {
      ctx.translate(96, 96);
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = color;
      ctx.shadowColor = SUN_FIRE_FX.hot;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let ray = 0; ray < rays; ray++) {
        const a = (ray / rays) * Math.PI * 2;
        const r0 = 50;
        const r1 = 61 + (ray % 2) * 7;
        strokeLine(ctx, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1);
      }
    });
  }

  cleoSunTrailSprite() {
    return this.cleoFxSprite('sun-trail', 256, 128, (ctx) => {
      const flame = ctx.createLinearGradient(18, 64, 242, 64);
      flame.addColorStop(0, 'rgba(255, 77, 157, 0)');
      flame.addColorStop(0.35, 'rgba(255, 77, 157, 0.28)');
      flame.addColorStop(0.72, 'rgba(255, 138, 31, 0.68)');
      flame.addColorStop(1, 'rgba(255, 251, 209, 0.92)');
      ctx.strokeStyle = flame;
      ctx.shadowColor = SUN_FIRE_FX.hot;
      ctx.shadowBlur = 20;
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(238, 64);
      ctx.quadraticCurveTo(136, 45, 18, 64);
      ctx.stroke();
    });
  }

  cleoSolarBurstSprite() {
    return this.cleoFxSprite('sun-burst', 320, 320, (ctx) => {
      ctx.translate(160, 160);
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      ctx.shadowColor = SUN_FIRE_FX.hot;
      ctx.shadowBlur = 16;
      for (let ray = 0; ray < 14; ray++) {
        const a = (ray / 14) * Math.PI * 2;
        const inner = 24;
        const outer = 106 + (ray % 3) * 11;
        ctx.globalAlpha = ray % 2 ? 0.62 : 0.9;
        ctx.strokeStyle = ray % 3 === 0 ? CLEO_FX.rose : ray % 2 ? SUN_FIRE_FX.gold : SUN_FIRE_FX.core;
        ctx.lineWidth = ray % 2 ? 4.5 : 7;
        strokeLine(ctx, Math.cos(a) * inner, Math.sin(a) * inner, Math.cos(a) * outer, Math.sin(a) * outer);
      }
    });
  }

  cleoPowerShieldSigilSprite() {
    return this.cleoFxSprite('power-shield-sigil', 192, 192, (ctx) => {
      ctx.translate(96, 96);
      ctx.globalCompositeOperation = 'screen';
      ctx.shadowColor = CLEO_FX.rose;
      ctx.shadowBlur = 9;
      ctx.strokeStyle = CLEO_FX.gold;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, 45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([3, 10]);
      ctx.strokeStyle = CLEO_FX.ivory;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 53, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = CLEO_FX.gold;
      ctx.lineWidth = 2;
      for (let petal = 0; petal < 6; petal++) {
        ctx.save();
        ctx.rotate((petal / 6) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.quadraticCurveTo(9, -19, 0, -30);
        ctx.quadraticCurveTo(-9, -19, 0, -8);
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  cleoSandConeSprite(width, nearH, farH) {
    const pad = 16;
    const height = Math.ceil(farH * 2.5 + pad * 2);
    return this.cleoFxSprite(`sand-cone:${width}:${nearH}:${farH}`, Math.ceil(width + pad * 2), height, (ctx, canvasW, canvasH) => {
      ctx.translate(pad, canvasH / 2);
      const cone = ctx.createLinearGradient(0, 0, width, 0);
      cone.addColorStop(0, 'rgba(255, 248, 214, 0.06)');
      cone.addColorStop(0.28, 'rgba(255, 209, 102, 0.25)');
      cone.addColorStop(0.78, 'rgba(232, 184, 93, 0.16)');
      cone.addColorStop(1, 'rgba(255, 77, 157, 0)');
      ctx.fillStyle = cone;
      ctx.shadowColor = CLEO_FX.gold;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(5, -nearH * 0.72);
      ctx.quadraticCurveTo(width * 0.5, -farH * 1.18, width, -farH * 0.56);
      ctx.lineTo(width, farH * 0.56);
      ctx.quadraticCurveTo(width * 0.5, farH * 1.18, 5, nearH * 0.72);
      ctx.closePath();
      ctx.fill();
    });
  }

  cleoSandMoteSprite(kind, tilt = 0) {
    const tiltStep = Math.round(clamp(tilt, -0.65, 0.65) / 0.26);
    const color = kind === 'rose' ? CLEO_FX.rose : kind === 'light' ? CLEO_FX.ivory : CLEO_FX.gold;
    const glow = kind === 'rose' ? CLEO_FX.rose : CLEO_FX.sand;
    return this.cleoFxSprite(`sand-mote:${kind}:${tiltStep}`, 32, 24, (ctx) => {
      ctx.fillStyle = color;
      ctx.shadowColor = glow;
      ctx.shadowBlur = kind === 'rose' ? 7 : 4;
      ctx.beginPath();
      ctx.ellipse(16, 12, 6.5, 2.8, tiltStep * 0.26, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  drawDioraChannel(ctx, p, cx, feetY) {
    const now = performance.now();
    const radius = 34 + Math.sin(now / 110) * 3;
    const cy = feetY - PLAYER.h * 0.48;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.dp);
    strokeDioraGlow(ctx, DIORA_FX.gold, 0.85, 4, 13);
    ctx.setLineDash([9, 13]);
    ctx.lineDashOffset = -now / 35;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 10, 0, Math.PI * 2);
    strokeDioraGlow(ctx, DIORA_FX.life, 0.55, 2, 8);
    ctx.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const angle = now / 490 + i * Math.PI / 2;
      fillDioraGlow(
        ctx,
        cx + Math.cos(angle) * (radius + 10),
        cy + Math.sin(angle) * (radius + 10),
        2.8,
        i % 2 ? DIORA_FX.lifeCore : DIORA_FX.gold,
        0.42 + 0.15 * Math.sin(now / 120 + i),
        6,
      );
    }
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = DIORA_FX.life;
    ctx.beginPath();
    ctx.ellipse(cx, feetY + 2, 40, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.38;
    ctx.beginPath();
    ctx.ellipse(cx, feetY + 2, 32, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawDefeated(ctx, p) {
    const sprite = this.sprites[p.tm];
    const frames = sprite?.manifest.polish?.ko;
    if (!frames?.length || !sprite.poses) return;
    const death = this.deathAnims.get(p.i);
    const elapsed = death ? performance.now() - death.started : Infinity;
    const frame = Math.min(frames.length - 1, Math.floor(elapsed / 170));
    const img = sprite.poses[frames[frame]] ?? sprite.poses[frames.at(-1)];
    if (!img) return;
    const m = { ...sprite.manifest, ...sprite.manifest.ko };
    const cx = p.x + PLAYER.w / 2;
    const feetY = p.y + PLAYER.h;
    const dw = m.worldWidth;
    const dh = m.worldHeight;
    const flip = (m.facing === 'left') === (p.f > 0);
    ctx.save();
    if (flip) {
      ctx.translate(cx, 0);
      ctx.scale(-1, 1);
      ctx.translate(-cx, 0);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, cx - m.anchorX * dw, feetY - m.anchorY * dh, dw, dh);
    ctx.restore();
  }

  drawDioraDefeated(ctx, p) {
    this.drawDefeated(ctx, p);
  }

  drawPlayer(ctx, p, isSelf) {
    const team = TEAMS[p.tm];
    const cx = p.x + PLAYER.w / 2;
    const feetY = p.y + PLAYER.h;
    const sprite = this.sprites[p.tm];
    // Renderer.ready garanterar bada lagens grundsprites innan spelvyn ritas.
    // Ett okant lag hoppas over i stallet for att maskeras av gammal reservgrafik.
    if (!team || !sprite) return;

    if (p.ka?.preparing) {
      const rangeX = p.f > 0 ? cx : cx - 460;
      const now = performance.now();
      const pulse = 0.65 + Math.sin(now / 75) * 0.16;
      ctx.save();
      ctx.globalAlpha = pulse;
      const warning = ctx.createLinearGradient(rangeX, 0, rangeX + 460, 0);
      warning.addColorStop(0, 'rgba(125,227,223,0.08)');
      warning.addColorStop(0.5, 'rgba(125,227,223,0.24)');
      warning.addColorStop(1, 'rgba(125,227,223,0.08)');
      ctx.fillStyle = warning;
      ctx.fillRect(rangeX, p.y, 460, PLAYER.h);
      ctx.strokeStyle = KAIDA_FX.wind;
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 9]);
      ctx.lineDashOffset = -now / 45;
      ctx.strokeRect(rangeX, p.y, 460, PLAYER.h);
      this.drawKaidaImage(ctx, sprite.fx.horizon_telegraph, rangeX + 230, p.y + PLAYER.h / 2, p.f, 510, 74, 0.9);
      ctx.restore();
    }

    ctx.save();

    const buffStarted = this.buffs.get(p.i);
    if (buffStarted !== undefined) {
      const elapsed = performance.now() - buffStarted;
      if (elapsed <= POWERUP.buffMs) {
        const pulse = (Math.sin(elapsed / 55) + 1) / 2;
        const scale = 1 + POWERUP.buffScale * pulse;
        ctx.translate(cx, feetY);
        ctx.scale(scale, scale);
        ctx.translate(-cx, -feetY);
        if (Math.floor(elapsed / 90) % 2 === 0) ctx.globalAlpha *= 0.58;
      }
    }

    // Kebab-buffen: figuren blinkar lugnt sa lange den varar, och snabbare de
    // sista sekunderna sa att man hinner se att den haller pa att ta slut.
    if (p.db > 0) {
      const period = p.db <= DAMAGE_BUFF.warnMs ? DAMAGE_BUFF.warnBlinkMs : DAMAGE_BUFF.blinkMs;
      const pulse = (Math.sin((performance.now() / period) * Math.PI * 2) + 1) / 2;
      ctx.globalAlpha *= DAMAGE_BUFF.minAlpha + (1 - DAMAGE_BUFF.minAlpha) * pulse;
    }

    // Combo-ursinnet: figuren blinkar argt sa lange buffen varar, och snabbare
    // de sista sekunderna - samma sprak som kebaben, men i eldfargen.
    if (p.rg > 0) {
      const period = p.rg <= ENRAGE.warnMs ? ENRAGE.warnBlinkMs : ENRAGE.blinkMs;
      const pulse = (Math.sin((performance.now() / period) * Math.PI * 2) + 1) / 2;
      ctx.globalAlpha *= ENRAGE.minAlpha + (1 - ENRAGE.minAlpha) * pulse;
    }

    if (p.iv) {
      ctx.globalAlpha *= 0.55 + Math.sin(performance.now() / 90) * 0.25;
    }

    // Skugga
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, feetY + 3, PLAYER.w * 0.45, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.ka?.slot === 'a3' && p.ka.frame === 1) {
      const image = sprite.fx[`wind_trail${1 + Math.floor(performance.now() / 85) % 3}`];
      this.drawKaidaImage(ctx, image, cx - p.f * 75, p.y + PLAYER.h / 2 + 8, p.f, 210, 105, 0.8);
    }
    if (p.ka?.slot === 'a4' && p.ka.frame === 2) {
      ctx.save();
      ctx.strokeStyle = KAIDA_FX.wind;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 3;
      for (let side = -1; side <= 1; side++) {
        ctx.beginPath();
        ctx.moveTo(cx + side * 18, p.y - 42);
        ctx.lineTo(cx + side * 12 - p.f * 16, p.y - 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Ritas fore figuren sa att vindbagen verkligen ligger bakom Viking och
    // skold-charge-spriten skar rent framfor den.
    if (p.sc) this.drawShieldChargeSwoosh(ctx, p, cx, feetY);

    if (p.ps > 0) this.drawPowerShield(ctx, p, cx, p.y + PLAYER.h * 0.54);
    if (p.dh > 0) this.drawDioraBarrier(ctx, p, cx, p.y + PLAYER.h * 0.54);
    if (p.du > 0) this.drawDioraTonic(ctx, p, cx, feetY);
    if (p.dp > 0) this.drawDioraChannel(ctx, p, cx, feetY);

    // Combo-ursinnet: en pulserande eldaura bakom figuren sa att man ser vem
    // som ar enraged aven pa avstand. Ligger som ett sken runtom, till skillnad
    // fran berserkens tunga roda hinna over hela kroppen.
    if (p.rg > 0) this.drawEnrageAura(ctx, cx, feetY);

    // Ice spikes lämnar en kall ring runt fotterna medan slow-effekten varar.
    if (p.is > 0) {
      const pulse = 0.72 + Math.sin(performance.now() / 150) * 0.18;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#8fe8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, feetY + 1, PLAYER.w * 0.72, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawViperStatus(ctx, p, cx, feetY, performance.now());

    // Flugsvampen: figuren vaxer och far ett rasande sken. Skenet ligger under
    // figuren, sjalva hinnan laggs ovanpa inne i drawSprite.
    const rage = ABILITY_TUNING.mushrooms;
    const berserk = p.bz > 0;
    if (berserk) {
      this.drawRageGlow(ctx, p, cx, feetY, rage);
      ctx.translate(cx, feetY);
      ctx.scale(rage.scale, rage.scale);
      ctx.translate(-cx, -feetY);
    }

    const iceCastAlpha = this.iceSpikeCasterAlpha(p.i);
    if (iceCastAlpha > 0) this.drawIceSpikeCasterAura(ctx, cx, feetY, iceCastAlpha);

    let plateTop = this.drawSprite(ctx, p, sprite, cx, feetY, iceCastAlpha);
    if (p.br > 0) this.drawBurningTexture(ctx, p, cx, feetY);
    if (p.sf > 0) this.drawSunFireChannel(ctx, p, cx);
    // Skylten ritas utanfor transformen, sa den maste folja med uppforstoringen.
    if (berserk) plateTop = feetY + (plateTop - feetY) * rage.scale;

    ctx.restore();

    this.playerPlates.set(p.i, { player: p, cx, top: plateTop });
    if (!isSelf) {
      if (p.st) this.drawStunMarker(ctx, p, cx, plateTop + PLATE.height + PLATE.gap);
      this.drawNameplate(ctx, p, (this.matchFreeForAll ? null : BATTLE_TEAMS[p.bt]) ?? team, cx, plateTop, false);
    }
  }

  drawShieldChargeSwoosh(ctx, p, cx, feetY) {
    const cfg = SHIELD_CHARGE_FX;
    const t = performance.now();
    const pulse = 0.88 + Math.sin(t / 58 + p.i) * 0.12;
    const flutter = Math.sin(t / 82 + p.i * 1.7) * 3;

    ctx.save();
    ctx.translate(cx, feetY - PLAYER.h * 0.48);
    ctx.scale(p.f || 1, 1);
    ctx.globalCompositeOperation = 'screen';

    // Bred, avsmalnande vindbaga. Den transparenta svansen gor att effekten
    // laser som fart och inte som en fast skiva bakom spelaren.
    const ribbon = ctx.createLinearGradient(-cfg.length, 0, 20, 0);
    ribbon.addColorStop(0, 'rgba(77, 195, 255, 0)');
    ribbon.addColorStop(0.38, 'rgba(77, 195, 255, 0.16)');
    ribbon.addColorStop(0.78, 'rgba(190, 235, 255, 0.42)');
    ribbon.addColorStop(1, 'rgba(244, 251, 255, 0.12)');
    ctx.globalAlpha = pulse;
    ctx.fillStyle = ribbon;
    ctx.beginPath();
    ctx.moveTo(20, -cfg.height * 0.52);
    ctx.bezierCurveTo(-24, -cfg.height, -86, -cfg.height * 0.72 + flutter, -cfg.length, -6);
    ctx.bezierCurveTo(-83, -12 + flutter * 0.35, -36, 2, 14, cfg.height * 0.35);
    ctx.quadraticCurveTo(2, 0, 20, -cfg.height * 0.52);
    ctx.closePath();
    ctx.fill();

    // En ljus egg langs huvudbogen ger en tydlig swoosh-silhuett aven mot
    // kartornas ljusa partier.
    ctx.globalAlpha = 0.72 * pulse;
    ctx.strokeStyle = cfg.core;
    ctx.shadowColor = cfg.glow;
    ctx.shadowBlur = 12;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(18, -cfg.height * 0.48);
    ctx.bezierCurveTo(-27, -cfg.height * 0.93, -88, -cfg.height * 0.7 + flutter, -cfg.length + 5, -7);
    ctx.stroke();

    // Tunnare fartstrak ror sig genom svansen och gor rusningen levande utan
    // att skymma motspelaren eller hitboxen framfor skolden.
    ctx.shadowBlur = 7;
    ctx.lineWidth = 2;
    ctx.strokeStyle = cfg.glow;
    for (let i = 0; i < 3; i++) {
      const phase = ((t * (0.28 + i * 0.035) + p.i * 31 + i * 43) % 100) / 100;
      const tail = -cfg.length + phase * 70 - i * 8;
      const y = -15 + i * 15 + Math.sin(t / 95 + i * 2.1) * 3;
      const len = 34 + i * 8;
      ctx.globalAlpha = (0.24 + phase * 0.35) * pulse;
      ctx.beginPath();
      ctx.moveTo(tail, y);
      ctx.quadraticCurveTo(tail + len * 0.55, y - 5 - i, tail + len, y + 1);
      ctx.stroke();
    }

    ctx.restore();
  }

  iceSpikeCasterAlpha(playerId) {
    const started = this.iceSpikeCasts.get(playerId);
    if (started === undefined) return 0;
    const elapsed = performance.now() - started;
    if (elapsed >= ICE_SPIKE_FX.casterGlowMs) {
      this.iceSpikeCasts.delete(playerId);
      return 0;
    }

    const pulse = (Math.sin((elapsed / ICE_SPIKE_FX.casterBlinkMs) * Math.PI * 2) + 1) / 2;
    const fade = elapsed < 820 ? 1 : (ICE_SPIKE_FX.casterGlowMs - elapsed) / 180;
    return (0.08 + pulse * 0.72) * clamp(fade, 0, 1);
  }

  drawIceSpikeCasterAura(ctx, cx, feetY, alpha) {
    const cy = feetY - PLAYER.h * 0.52;
    const radius = PLAYER.h * 0.92;
    const glow = ctx.createRadialGradient(cx, cy, radius * 0.14, cx, cy, radius);
    glow.addColorStop(0, `rgba(174, 241, 255, ${alpha * 0.34})`);
    glow.addColorStop(0.48, `rgba(37, 167, 255, ${alpha * 0.2})`);
    glow.addColorStop(1, 'rgba(20, 111, 255, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawSunFireChannel(ctx, p, cx) {
    const cfg = ABILITY_TUNING.sunFire;
    const strength = clamp(p.sf ?? 0, 0, 1);
    const eased = easeOut(strength);
    const size = lerp(cfg.wMin, cfg.wMax, eased) * 1.45;
    const bx = cx + p.f * (cfg.channelForward + size * 0.08);
    const by = p.y + PLAYER.h * 0.4 + cfg.channelUp;
    const t = performance.now();
    const pulse = 0.78 + Math.sin(t / 115) * 0.12 + strength * 0.12;

    ctx.save();
    ctx.globalAlpha = 0.55 + strength * 0.25;
    const glowSize = size * pulse * 2;
    ctx.drawImage(this.cleoGlowSprite('sunChannel'), bx - glowSize / 2, by - glowSize / 2, glowSize, glowSize);
    ctx.restore();

    // Solkrona och tva omloppsgnistor gor laddningsnivan lasbar aven om
    // bollspriten ar delvis dold av figuren.
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(t / 620);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.48 + strength * 0.42;
    const crownSize = size * (1.4 + strength * 0.14);
    const crownColor = strength > 0.72 ? SUN_FIRE_FX.rose : SUN_FIRE_FX.gold;
    ctx.drawImage(this.cleoSunCrownSprite(crownColor, 10), -crownSize / 2, -crownSize / 2, crownSize, crownSize);
    ctx.rotate(-t / 620);
    for (const side of [-1, 1]) {
      const a = side * t / (360 - strength * 80) + side * 0.9;
      const ox = Math.cos(a) * size * 0.62;
      const oy = Math.sin(a) * size * 0.29;
      ctx.globalAlpha = 0.62 + strength * 0.25;
      ctx.fillStyle = side > 0 ? CLEO_FX.rose : CLEO_FX.ivory;
      ctx.beginPath();
      ctx.arc(ox, oy, 1.8 + strength * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate((t / 260) * (p.f || 1));
    if (this.sunFireBall) {
      ctx.drawImage(this.cleoScaledSprite(this.sunFireBall, 128), -size / 2, -size / 2, size, size);
    } else {
      drawFallbackSunFireBall(ctx, size);
    }
    ctx.restore();
  }

  /** Pulserande rott sken runt en berserk figur. */
  drawRageGlow(ctx, p, cx, feetY, cfg) {
    const cy = feetY - PLAYER.h * 0.55;
    const t = performance.now();
    const pulse = 0.72 + Math.sin((t / cfg.pulseMs) * Math.PI * 2) * 0.28;
    const r = PLAYER.h * 1.05;

    const g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    g.addColorStop(0, `${cfg.glow} ${0.4 * pulse})`);
    g.addColorStop(0.55, `${cfg.glow} ${0.16 * pulse})`);
    g.addColorStop(1, `${cfg.glow} 0)`);

    ctx.save();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // En runring vid fotterna och sma uppatstigande glodflagor ger buffen en
    // permanent, men latt, rorelse under hela dess tolv sekunder.
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.28 + pulse * 0.3;
    ctx.strokeStyle = MUSHROOM_FX.hot;
    ctx.shadowColor = MUSHROOM_FX.rage;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -(t / 55 + p.i * 9);
    ctx.beginPath();
    ctx.ellipse(cx, feetY + 1, PLAYER.w * 0.78, 8, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    for (let i = 0; i < 7; i++) {
      const phase = ((t / (720 + i * 47) + i * 0.137 + p.i * 0.071) % 1 + 1) % 1;
      const side = Math.sin(i * 4.31 + p.i) * (PLAYER.w * 0.58);
      const ex = cx + side + Math.sin(t / 120 + i) * 3;
      const ey = feetY - 4 - phase * (PLAYER.h * 1.15);
      const size = 1.3 + (i % 3) * 0.65;
      ctx.globalAlpha = (1 - phase) * (0.38 + pulse * 0.26);
      ctx.fillStyle = i % 3 === 0 ? MUSHROOM_FX.core : MUSHROOM_FX.hot;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(ex, ey - size * 2.2);
      ctx.lineTo(ex + size, ey + size);
      ctx.lineTo(ex - size, ey + size * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Pulserande eldaura runt en enraged figur. Ligger som ett sken plus en tunn
   * eldring, sa att den laser sig ur berserkens heltackande roda hinna.
   */
  drawEnrageAura(ctx, cx, feetY) {
    const cy = feetY - PLAYER.h * 0.5;
    const t = performance.now();
    const pulse = 0.7 + Math.sin((t / ENRAGE.pulseMs) * Math.PI * 2) * 0.3;
    const r = PLAYER.h * 0.95;

    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r);
    g.addColorStop(0, `${ENRAGE.glow} ${0.32 * pulse})`);
    g.addColorStop(0.6, `${ENRAGE.glow} ${0.12 * pulse})`);
    g.addColorStop(1, `${ENRAGE.glow} 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Tunn eldring som andas med pulsen.
    ctx.globalAlpha *= 0.45 + 0.55 * pulse;
    ctx.strokeStyle = ENRAGE.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * (0.6 + 0.06 * pulse), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Hur stark den roda hinnan ar just nu. Full styrka hela raseriet igenom,
   * men de sista sekunderna pulserar den sa att man hinner se att den slocknar.
   */
  rageTintAlpha(p, cfg) {
    if (p.bz > cfg.warnMs) return 1;
    const pulse = (Math.sin((performance.now() / cfg.warnBlinkMs) * Math.PI * 2) + 1) / 2;
    return 0.35 + 0.65 * pulse;
  }

  drawStunMarker(ctx, p, cx, spriteTop) {
    if (this.sprites.viking?.stunnedAboveHead) {
      this.drawImageStunMarker(ctx, cx, spriteTop - 14);
      return;
    }

    const t = performance.now() / 220;
    const y = spriteTop - 4;
    ctx.save();
    ctx.fillStyle = '#ffe08a';
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const a = t + (i * Math.PI * 2) / 3;
      const x = cx + Math.cos(a) * 14;
      const dotY = y + Math.sin(a) * 4;
      ctx.beginPath();
      ctx.arc(x, dotY, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
    }
    ctx.restore();
  }

  drawImageStunMarker(ctx, cx, y) {
    const img = this.sprites.viking.stunnedAboveHead;
    const w = 58;
    const h = w * (img.height / img.width);

    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(performance.now() / 240);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  drawPowerShield(ctx, p, cx, cy) {
    const cfg = ABILITY_TUNING.powerShield;
    const t = performance.now();
    const spin = t / 900;
    const pulse = 0.78 + Math.sin(t / 210) * 0.12;
    const radius = cfg.orbitRadius;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const auraSize = radius * 3.4;
    ctx.globalAlpha = 0.18 * pulse;
    ctx.drawImage(this.cleoGlowSprite('shieldAura'), cx - auraSize / 2, cy - auraSize / 2, auraSize, auraSize);

    // Ringarna och lotusformen ar oforandrade men rastreras en gang. Rotation
    // ersatter dash-offseten och haller den langlivade skolden rorlig.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-spin * 0.32);
    ctx.globalAlpha = 0.38 + pulse * 0.24;
    const sigilSize = (radius + 22) * 2;
    ctx.drawImage(this.cleoPowerShieldSigilSprite(), -sigilSize / 2, -sigilSize / 2, sigilSize, sigilSize);
    ctx.restore();

    for (let i = 0; i < p.ps; i++) {
      const a = spin + (i / p.ps) * Math.PI * 2;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * (radius * 0.62);
      const size = 22 + Math.sin(t / 150 + i) * 1.8;
      ctx.globalAlpha = 0.3 + pulse * 0.34;
      const orbSize = size * 2.15;
      ctx.drawImage(this.cleoGlowSprite('shieldOrb'), x - orbSize / 2, y - orbSize / 2, orbSize, orbSize);
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      this.drawShieldIcon(ctx, x, y, size);
      ctx.restore();
    }
    ctx.restore();
  }

  drawShieldIcon(ctx, x, y, size) {
    if (this.shieldIcon) {
      const w = size;
      const h = w * (this.shieldIcon.height / this.shieldIcon.width);
      ctx.drawImage(this.cleoScaledSprite(this.shieldIcon, 48), x - w / 2, y - h / 2, w, h);
      return;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#ffe8a3';
    ctx.strokeStyle = 'rgba(41, 23, 8, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.55);
    ctx.lineTo(size * 0.42, -size * 0.28);
    ctx.lineTo(size * 0.34, size * 0.16);
    ctx.quadraticCurveTo(0, size * 0.58, -size * 0.34, size * 0.16);
    ctx.lineTo(-size * 0.42, -size * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** Ritar en bildruta ur spritesetet, fotterna forankrade i spelarens underkant. */
  drawSprite(ctx, p, sprite, cx, feetY, iceCastAlpha = 0) {
    const m = sprite.manifest;
    let img = sprite.idle;
    let frameMeta = m;
    const corvin = p.tm === 'corvin';
    const castPose = corvin ? corvinCastPose(p, sprite) : null;
    let stepProgress = 0;

    const stunned = p.st && sprite.stunned && m.stunned;
    const shieldCharging = !stunned && p.sc && sprite.shieldCharge && m.shieldCharge;
    const sunFireChanneling = !stunned && !shieldCharging && p.tm === 'cleo' && p.sf > 0 && this.sunFireChanneling;
    const hurt = p.tm === 'diora' || corvin ? this.hurtAnims.get(p.i) : null;
    const hurtActive = !!hurt && performance.now() - hurt.started < 280;
    const activeAttack = stunned || shieldCharging || sunFireChanneling || hurtActive ? undefined : this.attackAnims.get(p.i);
    if (stunned) {
      img = sprite.stunned;
      frameMeta = m.stunned;
      if (corvin && m.polish?.stun?.length) {
        const frames = m.polish.stun;
        img = sprite.poses?.[frames[Math.floor(performance.now() / 160) % frames.length]] ?? img;
      }
    } else if (shieldCharging) {
      img = sprite.shieldCharge;
      frameMeta = m.shieldCharge;
    } else if (sunFireChanneling) {
      img = this.cleoScaledSprite(this.sunFireChanneling, 128);
      frameMeta = SUN_FIRE_CHANNEL_META;
    } else if (hurtActive && sprite.poses) {
      img = sprite.poses[m.polish?.hurt?.[hurt.frame]] ?? sprite.idle;
    } else if (castPose) {
      img = castPose.image;
      frameMeta = castPose.meta ?? m;
      if (p.cv.cast === 'boltstep') stepProgress = castPose.progress;
      else if (p.cv.cast === 'boltstepIn') stepProgress = 1 - castPose.progress;
    } else if (p.ka && sprite.attackSets[p.ka.slot]?.frames[p.ka.frame]) {
      const set = sprite.attackSets[p.ka.slot];
      img = set.frames[p.ka.frame];
      frameMeta = set.meta ?? m;
    } else if (p.tm === 'diora' && p.dp > 0 && sprite.attackSets.a5?.frames.length) {
      const set = sprite.attackSets.a5;
      // The two channel poses preserve the same staff/scepter grips as idle.
      img = set.frames[1 + Math.floor(performance.now() / (m.channel?.frameMs ?? 240)) % 2];
      frameMeta = set.meta ?? m;
    } else if (activeAttack !== undefined) {
      const started = typeof activeAttack === 'number' ? activeAttack : activeAttack.started;
      const slot = typeof activeAttack === 'number' ? 'default' : activeAttack.slot;
      const set = sprite.attackSets?.[slot] ?? sprite.attackSets?.default;
      const attackFrames = set?.frames ?? [];
      const frame = Math.floor((performance.now() - started) / (set?.meta?.frameMs ?? SPRITE_ANIM.attackFrameMs));
      if (frame < attackFrames.length) {
        img = attackFrames[frame];
        // Har slaget en egen duk gar dess matt fore lagets - resten arvs.
        if (set.meta) frameMeta = set.meta;
      } else this.attackAnims.delete(p.i);
    } else if (p.g && Math.abs(p.vx ?? 0) >= SPRITE_ANIM.runMinSpeed && sprite.run?.frames.length) {
      // Spelaren saknar en separat inputflagga i ogonblicksbilden, sa fart plus
      // markkontakt ar den stabila signalen for spring. Id-offseten hindrar ett
      // helt lag fran att springa i perfekt synk.
      const frameMs = sprite.run.meta?.frameMs ?? SPRITE_ANIM.runFrameMs;
      const frame = (Math.floor(performance.now() / frameMs) + p.i * 2) % sprite.run.frames.length;
      img = sprite.run.frames[frame];
      if (sprite.run.meta) frameMeta = sprite.run.meta;
    } else if (corvin && !p.g && sprite.poses) {
      const frames = p.vy > 1 ? m.polish.fall : m.polish.jump;
      const frame = p.vy < -1 ? 0 : p.vy > 1 ? Number(p.vy > 4) : 1;
      img = sprite.poses[frames?.[frame]] ?? sprite.idle;
    } else if (p.tm === 'diora' && !p.g && sprite.poses) {
      const file = p.vy < -1 ? 'jump_up.png' : p.vy > 1 ? 'fall.png' : 'jump_apex.png';
      img = sprite.poses[file] ?? sprite.idle;
    }

    const dw = frameMeta.worldWidth ?? m.worldWidth;
    const dh = frameMeta.worldHeight ?? m.worldHeight;
    const anchorX = frameMeta.anchorX ?? m.anchorX;
    const anchorY = frameMeta.anchorY ?? m.anchorY;
    const facing = frameMeta.facing ?? m.facing;
    const top = feetY - anchorY * dh;

    // Grafiken vetter at ett hall; spegla runt fotpunkten nar spelaren vander.
    const flip = (facing === 'left') === (p.f > 0);
    if (flip) {
      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(-1, 1);
      ctx.translate(-cx, 0);
    }
    if (p.tm === 'kaida' || p.tm === 'diora' || corvin) ctx.imageSmoothingEnabled = false;
    if (this.isLocalPlayer(p.i)) {
      this.localFrames.set(p.i, {
        image: img, transform: ctx.getTransform(), x: cx - anchorX * dw, y: top,
        width: dw, height: dh,
      });
    }
    if (corvin) drawCorvinPose(ctx, img, cx - anchorX * dw, top, dw, dh, sprite, p.cv?.chamber, stepProgress);
    else ctx.drawImage(img, cx - anchorX * dw, top, dw, dh);

    if (p.viperSlowMs > 0 && stepProgress <= 0) {
      ctx.save();
      ctx.globalAlpha *= Math.min(1, p.viperSlowMs / 450) * (0.14 + Math.sin(performance.now() / 230 + p.i) * 0.025);
      ctx.drawImage(this.silhouette(img, VIPER_FX.green), cx - anchorX * dw, top, dw, dh);
      ctx.restore();
    }

    // Rod hinna over exakt samma bildruta - klippt mot figurens egen form, sa
    // att bara Viking blir rod och inte rutan runt honom.
    if (p.bz > 0) {
      const cfg = ABILITY_TUNING.mushrooms;
      ctx.save();
      ctx.globalAlpha *= this.rageTintAlpha(p, cfg);
      ctx.drawImage(this.silhouette(img, cfg.tint), cx - anchorX * dw, top, dw, dh);
      ctx.restore();
    }

    // Brinnande offer blinkar rott. Hinnan ar klippt mot exakt samma sprite
    // som syns just nu, inklusive attack- och stun-rutor.
    if (p.br > 0) {
      const pulse = 0.22 + (Math.sin((performance.now() / CHILI_BUFF.blinkMs) * Math.PI * 2) + 1) * 0.22;
      ctx.save();
      ctx.globalAlpha *= pulse;
      ctx.drawImage(this.silhouette(img, '#ff2d1f'), cx - anchorX * dw, top, dw, dh);
      ctx.restore();
    }

    if (iceCastAlpha > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha *= iceCastAlpha;
      ctx.shadowColor = ICE_SPIKE_FX.outline;
      ctx.shadowBlur = 9;
      ctx.drawImage(this.silhouette(img, ICE_SPIKE_FX.outline), cx - anchorX * dw, top, dw, dh);
      ctx.restore();
    }

    if (flip) ctx.restore();
    if (corvin) drawCorvinSpectralChamber(ctx, p, cx, feetY, sprite, performance.now());

    return top - PLATE.height - PLATE.gap;
  }

  /** Animerade eldflisor ritas over kroppen, sa branden laser som en textur och inte bara en aura. */
  drawBurningTexture(ctx, p, cx, feetY) {
    const t = performance.now();
    const pulse = 0.82 + Math.sin(t / 95 + p.i) * 0.16;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < 6; i++) {
      const phase = t / 170 + p.i * 0.73 + i * 1.91;
      const x = cx + (i - 2.5) * 6 + Math.sin(phase * 1.7) * 2;
      const baseY = feetY - 8 - (i % 3) * 10;
      const h = 15 + ((Math.sin(phase) + 1) * 0.5) * 13;
      const color = i % 2 ? '#ff4b16' : '#ff8a18';
      ctx.beginPath();
      ctx.moveTo(x - 4, baseY + 4);
      ctx.quadraticCurveTo(x - 6, baseY - h * 0.25, x + Math.sin(phase) * 3, baseY - h);
      ctx.quadraticCurveTo(x + 7, baseY - h * 0.3, x + 4, baseY + 4);
      ctx.closePath();

      // Skiktade konturer ger samma varma glod utan Canvas shadowBlur. Blur
      // skapar en temporar raster-yta for varje fill och blev mycket dyr vid
      // hog DPR; vanliga strokes ar stabila aven pa integrerad laptopgrafik.
      ctx.strokeStyle = color;
      ctx.globalAlpha = pulse * 0.12;
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.globalAlpha = pulse * 0.3;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = color;
      ctx.fill();

      const coreY = baseY - h * 0.38;
      const coreH = Math.max(4, h * 0.32);
      ctx.globalAlpha = pulse * 0.24;
      ctx.fillStyle = '#ff8a18';
      ctx.fillRect(x - 3, coreY - 2, 6, coreH + 4);
      ctx.globalAlpha = pulse * 0.86;
      ctx.fillStyle = '#ffe08a';
      ctx.fillRect(x - 1.5, coreY, 3, coreH);
    }
    ctx.restore();
  }

  drawNameplate(ctx, p, team, cx, top, isSelf) {
    // Namn overst
    ctx.font = PLATE.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(p.n, cx, top + PLATE.nameBaseline);
    ctx.fillStyle = isSelf ? '#ffffff' : team.color;
    ctx.fillText(p.n, cx, top + PLATE.nameBaseline);

    // Halsomatare under namnet
    const frac = Math.max(0, p.hp) / PLAYER.maxHp;
    const x = cx - PLATE.barW / 2;
    const y = top + PLATE.barTop;
    const inner = PLATE.barW - 2;

    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    roundRect(ctx, x, y, PLATE.barW, PLATE.barH, PLATE.barH / 2);
    ctx.fill();

    // Vit rest som slapar efter visar hur mycket senaste traffen tog.
    const trail = this.hpTrail(p, frac);
    if (trail > frac + 0.001) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      roundRect(ctx, x + 1 + inner * frac, y + 1, inner * (trail - frac), PLATE.barH - 2, 1.5);
      ctx.fill();
    }

    if (frac > 0) {
      ctx.fillStyle = frac > 0.55 ? '#4ade80' : frac > 0.25 ? '#fbbf24' : '#f87171';
      roundRect(ctx, x + 1, y + 1, Math.max(2, inner * frac), PLATE.barH - 2, (PLATE.barH - 2) / 2);
      ctx.fill();
    }

    if (isSelf) {
      const { color, label } = this.localStyle(p.i);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      roundRect(ctx, x - 1, y - 1, PLATE.barW + 2, PLATE.barH + 2, PLATE.barH / 2);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.strokeStyle = '#080e19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, top - 4);
      ctx.lineTo(cx - 9, top - 19);
      ctx.lineTo(cx + 9, top - 19);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      if (this.localPlayerIds.size > 1) {
        ctx.font = '900 14px "Segoe UI", system-ui, sans-serif';
        ctx.strokeText(label, cx, top - 25);
        ctx.fillText(label, cx, top - 25);
      }
    }
  }

  /**
   * Halsomatarens hogra kant slapar efter en kort stund efter en traff, sa att
   * ett slag pa 10 av 100 syns aven om man tittar bort en tiondel.
   */
  hpTrail(p, frac) {
    const t = performance.now();
    let g = this.hpTrails.get(p.i);
    if (!g) {
      g = { shown: frac, hp: frac, holdUntil: 0 };
      this.hpTrails.set(p.i, g);
      return frac;
    }

    if (frac > g.hp) g.shown = frac; // lakning eller respawn: folj med direkt
    else if (frac < g.hp) g.holdUntil = t + HP_TRAIL.holdMs;
    g.hp = frac;

    if (g.shown < frac) g.shown = frac;
    if (t > g.holdUntil) {
      g.shown = Math.max(frac, g.shown - (Math.min(this.dt, 100) / 1000) * HP_TRAIL.drainPerSec);
    }
    return g.shown;
  }

  drawDioraSheet(ctx, effect, progress) {
    if (progress < 0) return;
    const frame = Math.min(effect.count - 1, Math.floor(progress * effect.count));
    const key = effect.count === 1 ? effect.prefix : `${effect.prefix}${frame + 1}`;
    let image = this.sprites.diora?.fx[key];
    if (image && effect.dioraAmpoule && this.dioraAmpouleHostile(effect)) {
      image = this.dioraScaledSprite(image, effect.w, effect.h, DIORA_FX.ampouleEnemy);
    }
    const moving = effect.kind === 'diora_orb' || effect.kind === 'diora_projectile';
    const x = moving ? effect.x + (effect.tx - effect.x) * progress : effect.x;
    const y = moving ? effect.y + (effect.ty - effect.y) * progress : effect.y;
    const facing = moving ? Math.sign(effect.tx - effect.x) || 1 : effect.f ?? 1;
    if (effect.kind === 'diora_orb') {
      const dx = effect.tx - effect.x;
      const dy = effect.ty - effect.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 1) {
        const trail = Math.min(43, distance * progress);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - dx / distance * trail, y - dy / distance * trail);
        ctx.lineTo(x, y);
        const trailAlpha = 0.5 * (1 - progress * 0.35);
        strokeDioraGlow(ctx, effect.color, trailAlpha, 13, 12);
        strokeDioraGlow(ctx, DIORA_FX.lifeCore, trailAlpha * 0.8, 3, 6);
        ctx.restore();
      }
    }
    this.drawKaidaImage(ctx, image, x, y, facing, effect.w, effect.h, (effect.alpha ?? 1) * Math.min(1, (1 - progress) * 4));
  }

  drawKaidaSheet(ctx, effect, progress) {
    const frame = Math.min(effect.count - 1, Math.floor(progress * effect.count));
    const image = this.sprites.kaida?.fx[`${effect.prefix}${frame + 1}`];
    this.drawKaidaImage(
      ctx, image, effect.x, effect.y, effect.f,
      effect.w, effect.h,
      (effect.alpha ?? 1) * Math.min(1, (1 - progress) * 3),
    );
  }

  drawBehindEffects(sceneCtx) {
    if (!this.behindEffects.length) return;
    const ctx = this.beginDecorationLayer(sceneCtx);
    const t = performance.now();

    for (let i = this.behindEffects.length - 1; i >= 0; i--) {
      const e = this.behindEffects[i];
      const k = (t - e.born) / e.life;
      if (k < 0) continue;
      if (k >= 1) {
        this.behindEffects.splice(i, 1);
        continue;
      }
      const effectAlpha = this.decorationAlpha(e);
      ctx.globalAlpha = effectAlpha;
      if (e.kind === 'kaida_sheet') {
        this.drawKaidaSheet(ctx, e, k);
        continue;
      }
      if (e.kind === 'cleo_punch_sweep' || e.kind === 'cleo_kick_sweep') {
        const kick = e.kind === 'cleo_kick_sweep';
        const sweep = easeOut(k);
        const fade = (1 - k) * (1 - k);
        ctx.save();
        ctx.translate(e.x, e.y + (kick ? 14 : -4));
        ctx.scale(e.f || 1, 1);
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        ctx.shadowColor = kick ? CLEO_FX.rose : CLEO_FX.gold;
        ctx.shadowBlur = 13;
        ctx.globalAlpha = effectAlpha * (fade * 0.88);
        ctx.strokeStyle = CLEO_FX.ivory;
        ctx.lineWidth = (kick ? 10 : 7) * (1 - k) + 2;
        ctx.beginPath();
        if (kick) ctx.arc(2, 0, 49 + sweep * 12, -0.82, 1.08);
        else ctx.arc(1, -2, 38 + sweep * 9, -1.18, 0.78);
        ctx.stroke();

        ctx.globalAlpha = effectAlpha * (fade * 0.5);
        ctx.strokeStyle = kick ? CLEO_FX.rose : CLEO_FX.gold;
        ctx.lineWidth = kick ? 18 - k * 11 : 13 - k * 8;
        ctx.beginPath();
        if (kick) ctx.arc(-3, 1, 45 + sweep * 16, -0.92, 1.18);
        else ctx.arc(-2, -1, 35 + sweep * 13, -1.3, 0.9);
        ctx.stroke();

        // Tre tunna lotusblad foljer huvudbogen och ger Cleos slag en latt,
        // smyckad silhuett i stallet for Vikings tunga stalspar.
        ctx.shadowBlur = 6;
        ctx.lineWidth = 1.7;
        for (let petal = 0; petal < 3; petal++) {
          const radius = (kick ? 61 : 48) + petal * 7 + sweep * 5;
          ctx.globalAlpha = effectAlpha * (fade * (0.42 - petal * 0.08));
          ctx.strokeStyle = petal === 1 ? CLEO_FX.rose : CLEO_FX.gold;
          ctx.beginPath();
          ctx.arc(0, 0, radius, (kick ? -0.7 : -1.08) + petal * 0.07, (kick ? 0.72 : 0.56) + petal * 0.1);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      if (e.kind === 'sun_fire_recoil') {
        const strength = clamp(e.s ?? 0, 0, 1);
        const spread = easeOut(k);
        const fade = (1 - k) * (1 - k);
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.scale(e.f || 1, 1);
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        ctx.shadowColor = SUN_FIRE_FX.hot;
        ctx.shadowBlur = 16;
        for (let ray = 0; ray < 7; ray++) {
          const a = Math.PI + (ray - 3) * (0.13 + strength * 0.025);
          const inner = 12 + ray % 2 * 5;
          const outer = 42 + spread * (42 + strength * 34) + ray % 3 * 7;
          ctx.globalAlpha = effectAlpha * (fade * (0.72 - Math.abs(ray - 3) * 0.065));
          ctx.strokeStyle = ray % 2 ? SUN_FIRE_FX.rose : SUN_FIRE_FX.gold;
          ctx.lineWidth = 7 - k * 4 - Math.abs(ray - 3) * 0.45;
          strokeLine(ctx, Math.cos(a) * inner, Math.sin(a) * inner, Math.cos(a) * outer, Math.sin(a) * outer);
        }
        ctx.restore();
        continue;
      }
      if (e.kind === 'viking_axe_swing') {
        const cfg = VIKING_MELEE_FX.axe;
        const sweep = easeOut(k);
        const fade = (1 - k) * (1 - k);
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.scale(e.f || 1, 1);
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        ctx.shadowColor = cfg.glow;
        ctx.shadowBlur = 13;
        // En bred halvmane foljer yxeggen uppifran och ned genom malet.
        ctx.globalAlpha = effectAlpha * (fade * 0.9);
        ctx.strokeStyle = cfg.core;
        ctx.lineWidth = 8 - k * 5;
        ctx.beginPath();
        ctx.arc(8, 1, 47 + sweep * 9, -1.38, 0.93);
        ctx.stroke();
        ctx.globalAlpha = effectAlpha * (fade * 0.48);
        ctx.strokeStyle = cfg.glow;
        ctx.lineWidth = 15 - k * 9;
        ctx.beginPath();
        ctx.arc(5, 2, 42 + sweep * 12, -1.48, 1.03);
        ctx.stroke();
        for (let streak = 0; streak < 3; streak++) {
          ctx.globalAlpha = effectAlpha * (fade * (0.42 - streak * 0.08));
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(4, 3, 58 + streak * 8 + sweep * 5, -1.24 + streak * 0.08, 0.66 + streak * 0.11);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      if (e.kind === 'viking_shield_bash') {
        const cfg = VIKING_MELEE_FX.shield;
        const drive = easeOut(k);
        const fade = (1 - k) * (1 - k);
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.scale(e.f || 1, 1);
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        ctx.shadowColor = cfg.glow;
        ctx.shadowBlur = 11;
        // Komprimerade bagar ror sig framat som en fysisk tryckvag fran skolden.
        for (let wave = 0; wave < 3; wave++) {
          const x = 13 + drive * (28 + wave * 11);
          ctx.globalAlpha = effectAlpha * (fade * (0.75 - wave * 0.16));
          ctx.strokeStyle = wave === 0 ? cfg.core : cfg.glow;
          ctx.lineWidth = 6 - wave * 1.6;
          ctx.beginPath();
          ctx.ellipse(x, 1, 13 + wave * 6, 29 + wave * 7, 0, -1.05, 1.05);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      if (e.kind === 'harpoon_cast') {
        const cast = easeOut(k);
        const fade = (1 - k) * (1 - k);
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.scale(e.f || 1, 1);
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        ctx.shadowColor = HARPOON_FX.glow;
        ctx.shadowBlur = 12;
        ctx.globalAlpha = effectAlpha * (fade * 0.88);
        ctx.strokeStyle = HARPOON_FX.core;
        ctx.lineWidth = 6 - k * 3;
        ctx.beginPath();
        ctx.moveTo(-46, 25);
        ctx.quadraticCurveTo(-17, -34, 46 + cast * 20, -2);
        ctx.stroke();
        ctx.globalAlpha = effectAlpha * (fade * 0.42);
        ctx.strokeStyle = HARPOON_FX.glow;
        ctx.lineWidth = 12 - k * 6;
        ctx.beginPath();
        ctx.moveTo(-50, 29);
        ctx.quadraticCurveTo(-18, -40, 53 + cast * 21, 0);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (e.kind === 'berserk_eruption') {
        const rise = easeOut(k);
        const fade = (1 - k) * (1 - k);
        ctx.save();
        ctx.translate(e.x, e.y + PLAYER.h * 0.5);
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        ctx.shadowColor = MUSHROOM_FX.rage;
        ctx.shadowBlur = 16;
        for (let flame = 0; flame < 9; flame++) {
          const a = (flame / 9) * Math.PI * 2;
          const radius = 12 + rise * (30 + (flame % 3) * 8);
          const x = Math.cos(a) * radius;
          const y = Math.sin(a) * radius * 0.32;
          ctx.globalAlpha = effectAlpha * (fade * (0.5 + (flame % 2) * 0.2));
          ctx.strokeStyle = flame % 3 === 0 ? MUSHROOM_FX.core : MUSHROOM_FX.hot;
          ctx.lineWidth = 5 - k * 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 3);
          ctx.quadraticCurveTo(x * 0.72, y - 18 * rise, x, y - 7 * rise);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      if (e.kind !== 'axe_throw_swoosh') continue;

      const sweep = easeOut(k);
      const fade = (1 - k) * (1 - k);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.scale(e.f || 1, 1);
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      ctx.shadowColor = AXE_THROW_FX.glow;
      ctx.shadowBlur = 14;

      // Huvudbogen foljer kastarmen fran bakom axeln och fram till slappet.
      ctx.globalAlpha = effectAlpha * (fade * 0.92);
      ctx.strokeStyle = AXE_THROW_FX.core;
      ctx.lineWidth = 8 * (1 - k) + 2;
      ctx.beginPath();
      ctx.moveTo(-58, 18);
      ctx.bezierCurveTo(-44, -38 - sweep * 6, 7, -48 - sweep * 4, 39 + sweep * 12, -8);
      ctx.stroke();

      // En bredare bla skuggbage ger volym men halls bakom figuren.
      ctx.globalAlpha = effectAlpha * (fade * 0.5);
      ctx.strokeStyle = AXE_THROW_FX.glow;
      ctx.lineWidth = 14 * (1 - k) + 4;
      ctx.beginPath();
      ctx.moveTo(-64, 24);
      ctx.bezierCurveTo(-48, -29, 3, -55, 45 + sweep * 10, -3);
      ctx.stroke();

      ctx.shadowBlur = 6;
      ctx.lineWidth = 2;
      for (let streak = 0; streak < 3; streak++) {
        ctx.globalAlpha = effectAlpha * (fade * (0.48 - streak * 0.09));
        ctx.beginPath();
        ctx.moveTo(-72 - streak * 8, 13 + streak * 7);
        ctx.quadraticCurveTo(-28, -22 - streak * 8, 19 + sweep * (18 + streak * 4), -22 + streak * 4);
        ctx.stroke();
      }
      ctx.restore();
    }
    this.compositeDecorationLayer(sceneCtx);
  }

  drawEffects(sceneCtx, dt) {
    const t = performance.now();
    const step = Math.min(dt, 50) / 16.67;
    const banners = [];
    const tactical = [];
    let decorationCtx = null;
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      const k = (t - e.born) / e.life;
      if (k < 0) continue;
      if (k >= 1) {
        this.effects.splice(i, 1);
        continue;
      }
      if (e.kind === 'banner') banners.push([e, k]);
      else if (!this.isDecorativeEffect(e)) tactical.push([e, k]);
      else {
        decorationCtx ??= this.beginDecorationLayer(sceneCtx);
        this.drawEffect(decorationCtx, e, k, t, step, this.decorationAlpha(e));
      }
    }
    if (decorationCtx) this.compositeDecorationLayer(sceneCtx);
    // Attack shapes and warnings stay above the decorative layer, unmasked.
    for (const [e, k] of tactical) this.drawEffect(sceneCtx, e, k, t, step);
    for (const [e, k] of banners) {
      sceneCtx.save();
      drawComboBanner(sceneCtx, this.comboBannerPosition(e, sceneCtx), k);
      sceneCtx.restore();
    }
  }

  drawEffect(ctx, e, k, t, step, effectAlpha = 1) {
    ctx.save();
    ctx.globalAlpha = effectAlpha;
    const ampouleHostile = e.dioraAmpoule && this.dioraAmpouleHostile(e);
    if (e.dioraAmpoule) e.color = ampouleHostile ? DIORA_FX.ampouleEnemy : DIORA_FX.gold;
    if (e.kind === 'corvin_sheet') {
      const image = this.sprites.corvin?.fx[e.file];
      if (image) {
        const scale = 0.8 + k * 0.3;
        const w = e.size * scale;
        const h = w * image.naturalHeight / image.naturalWidth;
        ctx.globalAlpha *= 1 - k;
        ctx.imageSmoothingEnabled = false;
        ctx.translate(e.x, e.y);
        ctx.scale(e.f || 1, 1);
        ctx.drawImage(image, -w / 2, -h / 2, w, h);
      }
    } else if (e.kind === 'lightning_warning') {
      ctx.globalAlpha = effectAlpha * (0.3 + 0.4 * Math.sin(k * Math.PI * 6) ** 2);
      ctx.strokeStyle = '#b7eaff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, 36 + k * 8, 11 + k * 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.kind === 'lightning_strike') {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = effectAlpha * (Math.max(0, 1 - k * 1.4));
      const path = [
        [e.x - 65, -30], [e.x + 30, e.y * 0.18], [e.x - 25, e.y * 0.35],
        [e.x + 35, e.y * 0.52], [e.x - 18, e.y * 0.72], [e.x + 14, e.y * 0.87], [e.x, e.y],
      ];
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const [width, color, blur] of [[30, '#6bc5ff', 24], [13, '#d5f3ff', 12], [5, '#ffffff', 0]]) {
        ctx.beginPath();
        ctx.moveTo(...path[0]);
        for (const point of path.slice(1)) ctx.lineTo(...point);
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = blur;
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#d7f6ff';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, 36 + k * 45, 13 + k * 13, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'diora_cloud') {
      drawDioraCloud(ctx, e, t - e.born, ampouleHostile);
    } else if (e.kind === 'diora_sheet' || e.kind === 'diora_orb' || e.kind === 'diora_projectile') {
      this.drawDioraSheet(ctx, e, k);
    } else if (e.kind === 'kaida_sheet') {
      this.drawKaidaSheet(ctx, e, k);
    } else if (e.kind === 'spark') {
      e.x += e.vx * step;
      e.y += e.vy * step;
      e.vy += 0.28 * step;
      e.vx *= 0.98;
      ctx.globalAlpha = effectAlpha * (1 - k);
      ctx.fillStyle = e.color;
      if (effectAlpha === 1 || (e.decorationIndex ?? 0) % 2 === 0) ctx.fillRect(e.x, e.y, e.size, e.size);
    } else if (e.kind === 'diora_sparks' || e.kind === 'kaida_sparks' || e.kind === 'cleo_sparks' || e.kind === 'viking_sparks') {
      // Baklanges ordning bevarar samma lagerordning som de tidigare
      // separata spark-objekten, eftersom effects-listan ritas baklanges.
      for (let particle = e.particles.length - 1; particle >= 0; particle--) {
        const spark = e.particles[particle];
        const sparkProgress = (t - spark.born) / spark.life;
        if (sparkProgress < 0 || sparkProgress >= 1) continue;
        spark.x += spark.vx * step;
        spark.y += spark.vy * step;
        spark.vy += 0.28 * step;
        spark.vx *= 0.98;
        // Keep simulating omitted particles so a perspective/side change can
        // restore them in the right place without flicker or frozen trails.
        if (effectAlpha < 1 && particle % 2 === 1) continue;
        ctx.globalAlpha = effectAlpha * (1 - sparkProgress);
        ctx.fillStyle = e.dioraAmpoule ? e.color : spark.color;
        ctx.fillRect(spark.x, spark.y, spark.size, spark.size);
      }
    } else if (e.kind === 'ring') {
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.9);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r0 + (e.r1 - e.r0) * easeOut(k), 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.kind === 'diora_panacea_impact') {
      const burst = easeOut(k);
      ctx.translate(e.x, e.y);
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      for (let ray = 0; ray < 10; ray++) {
        const angle = ray * Math.PI / 5 + (e.start ? 0 : Math.PI / 10);
        const inner = 8 + burst * 10;
        const outer = 20 + burst * (e.start ? 51 : 64) + (ray % 2) * 10;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        strokeDioraGlow(
          ctx,
          ray % 3 === 0 ? DIORA_FX.lifeCore : e.color,
          (1 - k) * (ray % 2 ? 0.58 : 0.9),
          (ray % 2 ? 3 : 5) * (1 - k) + 1,
          10,
        );
      }
      ctx.beginPath();
      ctx.arc(0, 0, 12 + burst * (e.start ? 44 : 55), 0, Math.PI * 2);
      strokeDioraGlow(ctx, DIORA_FX.lifeCore, (1 - k) * 0.75, 3 * (1 - k) + 1, 10);
    } else if (e.kind === 'blink_line') {
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.55);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 5 * (1 - k) + 1;
      ctx.lineCap = 'round';
      ctx.setLineDash([10, 12]);
      ctx.lineDashOffset = -k * 40;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.tx, e.ty);
      ctx.stroke();
    } else if (e.kind === 'swing') {
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.85);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 7 * (1 - k) + 2;
      ctx.lineCap = 'round';
      const a0 = e.f > 0 ? -0.9 : Math.PI + 0.9;
      const a1 = e.f > 0 ? 0.9 : Math.PI - 0.9;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 34 + k * 12, a0, a1, e.f < 0);
      ctx.stroke();
    } else if (e.kind === 'uppercut_swoosh') {
      const lift = easeOut(k);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.96);
      ctx.strokeStyle = CLEO_FX.ivory;
      ctx.shadowColor = CLEO_FX.gold;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 10 * (1 - k) + 2;
      ctx.lineCap = 'round';
      const x = e.x + e.f * 22;
      const y = e.y + 12 - lift * 32;
      const start = e.f > 0 ? 0.1 : Math.PI - 0.1;
      const end = e.f > 0 ? -2.05 : Math.PI + 2.05;
      ctx.beginPath();
      ctx.arc(x, y, 23 + lift * 18, start, end, e.f < 0);
      ctx.stroke();
      ctx.globalAlpha *= 0.58;
      ctx.strokeStyle = CLEO_FX.rose;
      ctx.lineWidth = 17 * (1 - k) + 3;
      ctx.beginPath();
      ctx.arc(x, y + 3, 20 + lift * 22, start + e.f * 0.12, end + e.f * 0.15, e.f < 0);
      ctx.stroke();
    } else if (e.kind === 'cleo_melee_impact') {
      const burst = easeOut(k);
      const kick = !!e.kick;
      ctx.translate(e.x, e.y);
      ctx.scale(e.f || 1, 1);
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      ctx.shadowColor = kick ? CLEO_FX.rose : CLEO_FX.gold;
      ctx.shadowBlur = 12;
      for (let ray = 0; ray < (kick ? 7 : 5); ray++) {
        const a = (ray - (kick ? 3 : 2)) * (kick ? 0.25 : 0.32);
        const r0 = 5 + burst * 7;
        const r1 = 22 + burst * (kick ? 42 : 31) + (ray % 2) * 7;
        ctx.globalAlpha = effectAlpha * ((1 - k) * (0.9 - Math.abs(a) * 0.35));
        ctx.strokeStyle = ray % 2 ? CLEO_FX.rose : CLEO_FX.ivory;
        ctx.lineWidth = (kick ? 6 : 5) * (1 - k) + 1;
        strokeLine(ctx, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1);
      }
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.7);
      ctx.strokeStyle = CLEO_FX.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(8 + burst * 18, 0, 10 + burst * 14, 22 + burst * 12, 0, -1.08, 1.08);
      ctx.stroke();
    } else if (e.kind === 'cleo_lotus_impact') {
      const open = easeOut(k);
      ctx.translate(e.x, e.y);
      ctx.scale(e.f || 1, 1);
      ctx.globalCompositeOperation = 'screen';
      ctx.shadowColor = CLEO_FX.rose;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = CLEO_FX.gold;
      ctx.lineWidth = 3.5 * (1 - k) + 1;
      for (let petal = 0; petal < 7; petal++) {
        const a = -Math.PI / 2 + (petal - 3) * 0.22;
        const len = 16 + open * (25 + (3 - Math.abs(petal - 3)) * 5);
        ctx.save();
        ctx.rotate(a);
        ctx.globalAlpha = effectAlpha * ((1 - k) * (0.82 - Math.abs(petal - 3) * 0.07));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(8, -len * 0.55, 0, -len);
        ctx.quadraticCurveTo(-8, -len * 0.55, 0, 0);
        ctx.stroke();
        ctx.restore();
      }
    } else if (e.kind === 'solar_seal') {
      const open = easeOut(k);
      const strength = clamp(e.s ?? 0.35, 0, 1);
      ctx.translate(e.x, e.y);
      ctx.rotate(-k * 0.9);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = effectAlpha * ((1 - k) * (0.68 + strength * 0.22));
      const radius = 12 + open * (34 + strength * 14);
      const sealSize = radius * 2.7;
      ctx.drawImage(this.cleoSunCrownSprite(CLEO_FX.gold, 8), -sealSize / 2, -sealSize / 2, sealSize, sealSize);
    } else if (e.kind === 'solar_burst') {
      const open = easeOut(k);
      const strength = clamp(e.s ?? 0, 0, 1);
      ctx.translate(e.x, e.y);
      ctx.rotate(k * 0.35);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = effectAlpha * (1 - k);
      const burstRadius = 38 + open * (68 + strength * 55);
      ctx.drawImage(this.cleoSolarBurstSprite(), -burstRadius, -burstRadius, burstRadius * 2, burstRadius * 2);
    } else if (e.kind === 'sand_crown') {
      const open = easeOut(k);
      ctx.translate(e.x, e.y);
      ctx.scale(e.f || 1, 1);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.78);
      ctx.strokeStyle = CLEO_FX.gold;
      ctx.shadowColor = CLEO_FX.rose;
      ctx.shadowBlur = 9;
      ctx.lineWidth = 2.4;
      for (let arc = 0; arc < 3; arc++) {
        ctx.beginPath();
        ctx.ellipse(12 + open * (18 + arc * 11), 0, 10 + arc * 7, 22 + arc * 10, 0, -1.05, 1.05);
        ctx.stroke();
      }
    } else if (e.kind === 'power_shield_burst') {
      const open = easeOut(k);
      ctx.translate(e.x, e.y);
      ctx.rotate(k * 0.65);
      ctx.globalCompositeOperation = 'screen';
      ctx.shadowColor = CLEO_FX.rose;
      ctx.shadowBlur = 14;
      const count = Math.max(1, e.c ?? 3);
      for (let shield = 0; shield < count; shield++) {
        const a = (shield / count) * Math.PI * 2;
        const radius = 12 + open * 58;
        ctx.save();
        ctx.rotate(a);
        ctx.translate(radius, 0);
        ctx.rotate(Math.PI / 2);
        ctx.globalAlpha = effectAlpha * ((1 - k) * 0.82);
        ctx.strokeStyle = shield % 2 ? CLEO_FX.rose : CLEO_FX.gold;
        ctx.lineWidth = 4 - k * 2;
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(10, -5);
        ctx.lineTo(8, 6);
        ctx.quadraticCurveTo(0, 16, -8, 6);
        ctx.lineTo(-10, -5);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    } else if (e.kind === 'cleo_shield_impact') {
      const crack = easeOut(k);
      ctx.translate(e.x, e.y);
      ctx.rotate(k * 0.5);
      ctx.globalCompositeOperation = 'screen';
      ctx.shadowColor = CLEO_FX.gold;
      ctx.shadowBlur = 11;
      ctx.lineCap = 'round';
      for (let shard = 0; shard < 8; shard++) {
        const a = (shard / 8) * Math.PI * 2;
        const r0 = 10 + crack * 12;
        const r1 = 18 + crack * (25 + (shard % 3) * 7);
        ctx.globalAlpha = effectAlpha * ((1 - k) * (0.86 - shard * 0.035));
        ctx.strokeStyle = shard % 2 ? CLEO_FX.rose : CLEO_FX.ivory;
        ctx.lineWidth = 3.5 - k * 2;
        strokeLine(ctx, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1);
      }
    } else if (e.kind === 'cleo_blink') {
      const fade = (1 - k) * (1 - k);
      const dx = e.tx - e.x;
      const dy = e.ty - e.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;
      const px = -ny;
      const py = nx;
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      ctx.shadowColor = CLEO_FX.rose;
      ctx.shadowBlur = 12;
      for (const side of [-1, 1]) {
        ctx.globalAlpha = effectAlpha * (fade * 0.72);
        ctx.strokeStyle = side > 0 ? CLEO_FX.gold : CLEO_FX.rose;
        ctx.lineWidth = 5 - k * 3;
        ctx.beginPath();
        ctx.moveTo(e.x + px * side * 8, e.y + py * side * 8);
        ctx.bezierCurveTo(
          e.x + dx * 0.32 + px * side * 25,
          e.y + dy * 0.32 + py * side * 25,
          e.x + dx * 0.68 - px * side * 25,
          e.y + dy * 0.68 - py * side * 25,
          e.tx + px * side * 8,
          e.ty + py * side * 8,
        );
        ctx.stroke();
      }
      for (const [gx, gy, direction] of [[e.x, e.y, -1], [e.tx, e.ty, 1]]) {
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(direction * k * 0.8);
        ctx.globalAlpha = effectAlpha * (fade * 0.82);
        ctx.strokeStyle = direction > 0 ? CLEO_FX.gold : CLEO_FX.rose;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 5]);
        ctx.lineDashOffset = direction * k * 24;
        ctx.beginPath();
        ctx.ellipse(0, 0, 20 + k * 25, 33 + k * 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (e.kind === 'float') {
      // Skadesiffror och liknande: stiger och tonar ut pa slutet.
      ctx.globalAlpha = effectAlpha * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
      ctx.font = `800 ${e.size}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      const fy = e.y - 30 * easeOut(k);
      // Finishersiffran slar in for stor och krymper pa plats.
      if (e.pop) {
        const s = k < 0.14 ? 1.9 - 0.9 * easeOut(k / 0.14) : 1;
        ctx.translate(e.x, fy);
        ctx.scale(s, s);
        ctx.translate(-e.x, -fy);
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 6;
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.strokeText(e.text, e.x, fy);
      ctx.fillStyle = e.color;
      ctx.fillText(e.text, e.x, fy);
    } else if (e.kind === 'diora_flash' || e.kind === 'viking_flash') {
      const kk = easeOut(k);
      ctx.globalAlpha = effectAlpha * ((1 - k) * (1 - k) * 0.55);
      const r = e.r * (0.35 + kk * 0.65);
      const sprite = e.kind === 'viking_flash' ? this.vikingFlashSprite(e.color) : this.dioraFlashSprite(e.color);
      ctx.drawImage(sprite, e.x - r, e.y - r, r * 2, r * 2);
    } else if (e.kind === 'flash') {
      // Kort ljusstot ur traffpunkten.
      const kk = easeOut(k);
      ctx.globalAlpha = effectAlpha * ((1 - k) * (1 - k) * 0.55);
      const r = e.r * (0.35 + kk * 0.65);
      const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, e.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'streaks') {
      // Fartstreck rakt ut fran smallen.
      const kk = easeOut(k);
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.8);
      ctx.strokeStyle = e.color;
      ctx.lineCap = 'round';
      for (const l of e.lines) {
        const r0 = l.r + kk * 130;
        const r1 = r0 + l.len * (1 - k);
        ctx.lineWidth = 4 * (1 - k) + 0.5;
        strokeLine(ctx, e.x + Math.cos(l.a) * r0, e.y + Math.sin(l.a) * r0, e.x + Math.cos(l.a) * r1, e.y + Math.sin(l.a) * r1);
      }
    } else if (e.kind === 'axe_impact') {
      const cut = easeOut(k);
      ctx.translate(e.x, e.y);
      ctx.scale(e.f || 1, 1);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.92);
      ctx.strokeStyle = VIKING_MELEE_FX.axe.core;
      ctx.shadowColor = VIKING_MELEE_FX.axe.glow;
      ctx.shadowBlur = 12;
      ctx.lineCap = 'round';
      ctx.lineWidth = 7 * (1 - k) + 1;
      ctx.beginPath();
      ctx.moveTo(-20 + cut * 8, -37 - cut * 8);
      ctx.quadraticCurveTo(3, -8, 31 + cut * 18, 27 + cut * 8);
      ctx.stroke();
      ctx.globalAlpha *= 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-31, -28);
      ctx.lineTo(38 + cut * 24, 35);
      ctx.stroke();
    } else if (e.kind === 'shield_impact') {
      const slam = easeOut(k);
      ctx.translate(e.x, e.y);
      ctx.scale(e.f || 1, 1);
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      ctx.shadowColor = VIKING_MELEE_FX.shield.glow;
      ctx.shadowBlur = 11;
      for (let wave = 0; wave < 3; wave++) {
        ctx.globalAlpha = effectAlpha * ((1 - k) * (0.86 - wave * 0.2));
        ctx.strokeStyle = wave === 0 ? VIKING_MELEE_FX.shield.impact : VIKING_MELEE_FX.shield.glow;
        ctx.lineWidth = 5 - wave;
        ctx.beginPath();
        ctx.ellipse(8 + slam * (20 + wave * 8), 0, 10 + slam * (10 + wave * 5), 28 + wave * 8, 0, -1.15, 1.15);
        ctx.stroke();
      }
    } else if (e.kind === 'harpoon_impact') {
      const snap = easeOut(k);
      ctx.translate(e.x, e.y);
      ctx.rotate(k * Math.PI * 0.35);
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = HARPOON_FX.core;
      ctx.shadowColor = HARPOON_FX.glow;
      ctx.shadowBlur = 10;
      ctx.lineCap = 'round';
      for (let hook = 0; hook < 4; hook++) {
        ctx.save();
        ctx.rotate((hook * Math.PI) / 2);
        ctx.globalAlpha = effectAlpha * ((1 - k) * (0.9 - hook * 0.08));
        ctx.lineWidth = 4 - k * 2;
        ctx.beginPath();
        ctx.moveTo(7 + snap * 4, 0);
        ctx.quadraticCurveTo(18 + snap * 13, -10, 27 + snap * 19, 2);
        ctx.lineTo(21 + snap * 15, 8);
        ctx.stroke();
        ctx.restore();
      }
    } else if (e.kind === 'berserk_runes') {
      const spread = easeOut(k);
      ctx.translate(e.x, e.y);
      ctx.rotate(k * 0.7);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.78);
      ctx.strokeStyle = MUSHROOM_FX.hot;
      ctx.shadowColor = MUSHROOM_FX.rage;
      ctx.shadowBlur = 13;
      ctx.lineWidth = 2.5;
      const radius = 18 + spread * 54;
      ctx.setLineDash([9, 8]);
      ctx.lineDashOffset = -k * 54;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, radius * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let rune = 0; rune < 6; rune++) {
        const a = (rune / 6) * Math.PI * 2;
        const x = Math.cos(a) * radius;
        const y = Math.sin(a) * radius * 0.3;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.strokeStyle = rune % 2 ? MUSHROOM_FX.core : MUSHROOM_FX.hot;
        ctx.beginPath();
        ctx.moveTo(-4, -5);
        ctx.lineTo(4, 0);
        ctx.lineTo(-4, 5);
        ctx.stroke();
        ctx.restore();
      }
    } else if (e.kind === 'box') {
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.9);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(e.x, e.y, e.w, e.h);
    } else if (e.kind === 'trail') {
      ctx.globalAlpha = effectAlpha * ((1 - k) * 0.5);
      ctx.fillStyle = e.color;
      for (let s = 1; s <= 4; s++) {
        ctx.globalAlpha = effectAlpha * (((1 - k) * 0.4) / s);
        roundRect(ctx, e.x - e.f * s * 13 - PLAYER.w / 2, e.y - PLAYER.h / 2, PLAYER.w, PLAYER.h, 6);
        ctx.fill();
      }
    } else if (e.kind === 'mushroom') {
      // Sjalva svampen stiger ur figuren nar den stoppas i munnen.
      const size = 46 + 22 * easeOut(k);
      ctx.globalAlpha = effectAlpha * (k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45);
      const my = e.y - 46 * easeOut(k);
      if (this.mushroom) {
        ctx.drawImage(this.mushroom, e.x - size / 2, my - size / 2, size, size);
      } else {
        ctx.fillStyle = '#ff3c28';
        ctx.beginPath();
        ctx.arc(e.x, my, size * 0.32, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#f3e3bd';
        ctx.fillRect(e.x - size * 0.12, my, size * 0.24, size * 0.26);
      }
    } else if (e.kind === 'sand_blast') {
      this.drawSandBlastEffect(ctx, e, k);
    } else if (e.kind === 'ice_spikes') {
      this.drawIceSpikesEffect(ctx, e);
    } else if (e.kind === 'stun') {
      const spin = performance.now() / 140;
      ctx.globalAlpha = effectAlpha * (1 - k * 0.35);
      ctx.fillStyle = e.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 2;
      for (let s = 0; s < 3; s++) {
        const a = spin + (s * Math.PI * 2) / 3;
        const x = e.x + Math.cos(a) * 14;
        const y = e.y + Math.sin(a) * 5 - k * 10;
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawSandBlastEffect(ctx, e, k) {
    const frame = Math.min(this.sandBlast.length - 1, Math.floor(k * this.sandBlast.length));
    const img = this.sandBlast[frame];
    const width = (e.range || ABILITY_TUNING.sandBlast.range) + 58;
    const alpha = k < 0.72 ? 0.92 : 0.92 * (1 - (k - 0.72) / 0.28);
    const nearH = e.nearHalfHeight || ABILITY_TUNING.sandBlast.nearHalfHeight;
    const farH = e.farHalfHeight || ABILITY_TUNING.sandBlast.farHalfHeight;

    // Sandkilen ar statisk under den korta attacken. Rastrera gradient och glow
    // en gang per geometri i stallet for att skapa bada pa nytt varje bildruta.
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.f || 1, 1);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = alpha * 0.9;
    const cone = this.cleoSandConeSprite(width, nearH, farH);
    ctx.drawImage(cone, -16, -cone.height / 2);
    ctx.restore();

    if (img) {
      const height = width * (img.height / img.width);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(e.x, e.y);
      if (e.f < 0) ctx.scale(-1, 1);
      ctx.translate(width - 32, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, -16, -height * 0.62, width, height);
      ctx.restore();
    } else {
      ctx.globalAlpha = alpha * 0.72;
      ctx.fillStyle = '#f7c66a';
      ctx.beginPath();
      ctx.moveTo(e.x, e.y - e.nearHalfHeight);
      ctx.lineTo(e.x + e.f * width, e.y - e.farHalfHeight);
      ctx.lineTo(e.x + e.f * width, e.y + e.farHalfHeight);
      ctx.lineTo(e.x, e.y + e.nearHalfHeight);
      ctx.closePath();
      ctx.fill();
    }

    // Sandkorn accelererar genom konen och bar Cleos rosa accent i vart sjatte
    // korn. De skapas en gang nar attacken startar, inte varje renderingsruta.
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.f || 1, 1);
    ctx.globalCompositeOperation = 'screen';
    for (const mote of e.motes ?? []) {
      const travel = clamp(k * mote.speed + mote.phase, 0, 1.18);
      if (travel > 1) continue;
      const x = 8 + travel * width * 0.94;
      const spread = lerp(nearH * 0.55, farH * 0.88, travel);
      const y = mote.side * spread + Math.sin(k * 18 + mote.phase * 11) * mote.wobble;
      ctx.globalAlpha = alpha * (1 - travel * 0.48) * mote.alpha;
      const kind = mote.rose ? 'rose' : mote.light ? 'light' : 'gold';
      const moteSprite = this.cleoSandMoteSprite(kind, mote.tilt);
      const moteW = 9 + mote.size * (2.2 + travel * 1.6);
      const moteH = 6 + mote.size * 1.25;
      ctx.drawImage(moteSprite, x - moteW / 2, y - moteH / 2, moteW, moteH);
    }
    ctx.restore();

    if (this.debug) {
      const range = e.range || ABILITY_TUNING.sandBlast.range;
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#f7c66a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y - nearH);
      ctx.lineTo(e.x + e.f * range, e.y - farH);
      ctx.lineTo(e.x + e.f * range, e.y + farH);
      ctx.lineTo(e.x, e.y + nearH);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawIceSpikesEffect(ctx, e) {
    const cfg = ABILITY_TUNING.iceSpikes;
    const elapsed = performance.now() - e.born;
    const count = e.count ?? cfg.count;
    const lastRise = (count - 1) * cfg.stepMs + cfg.riseMs;
    const retractBase = lastRise + cfg.holdMs;
    const pulse = 0.82 + Math.sin(elapsed / 105) * 0.18;
    const spikes = e.spikes;
    let visibleCount = 0;
    let farthest = e.x;
    let strongest = 0;

    for (let i = 0; i < count; i++) {
      const rise = clamp((elapsed - i * cfg.stepMs) / cfg.riseMs, 0, 1);
      const retract = clamp((elapsed - retractBase - i * cfg.retractStepMs) / cfg.retractMs, 0, 1);
      const visible = easeOut(rise) * (1 - retract * retract);
      const spike = spikes[i];
      spike.visible = visible;
      if (visible <= 0) continue;

      // Geometrin skapades nar effekten kom in. Bilden kan laddas under den
      // forsta attacken, sa sprite och bredd uppdateras utan nya objekt.
      const img = this.iceSpikes[i];
      spike.img = img;
      spike.width = img ? spike.height * (img.width / img.height) : spike.height * 0.72;
      visibleCount++;
      farthest = spike.x;
      if (visible > strongest) strongest = visible;
    }

    // En lag, pulserande frostspricka binder ihop raden och ger spikarna en
    // tydligare impactpunkt mot marken.
    if (visibleCount) {
      const gradient = ctx.createLinearGradient(e.x, e.y, farthest, e.y);
      gradient.addColorStop(0, 'rgba(211, 249, 255, 0.08)');
      gradient.addColorStop(0.2, ICE_SPIKE_FX.ground);
      gradient.addColorStop(1, 'rgba(38, 174, 255, 0.16)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = strongest * (0.72 + pulse * 0.2);
      ctx.strokeStyle = gradient;
      ctx.shadowColor = ICE_SPIKE_FX.outline;
      ctx.shadowBlur = 14 + pulse * 6;
      ctx.lineCap = 'round';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(e.x + e.f * 12, e.y + 1);
      ctx.lineTo(farthest + e.f * 10, e.y + 1);
      ctx.stroke();
      ctx.globalAlpha *= 0.7;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = ICE_SPIKE_FX.core;
      ctx.stroke();
      ctx.restore();
    }

    // Mjuka dimbankar fyller bara mellan intilliggande, synliga spikar. Varje
    // lager driver med egen fas sa att dimman ror sig utan att flytta fran
    // attackens faktiska yta.
    for (let i = 0; i < count - 1; i++) {
      const left = spikes[i];
      const right = spikes[i + 1];
      if (left.visible <= 0 || right.visible <= 0) continue;

      const strength = Math.min(left.visible, right.visible);
      const gap = Math.abs(right.x - left.x);
      const mistHeight = Math.min(left.height * left.visible, right.height * right.visible);
      for (let layer = 0; layer < 3; layer++) {
        const phase = elapsed * (0.0015 + layer * 0.00035) + i * 1.73 + layer * 2.11;
        const centerK = (layer + 0.5) / 3;
        const x = lerp(left.x, right.x, centerK) + Math.sin(phase) * gap * 0.13;
        const y = e.y - 10 - mistHeight * (0.1 + layer * 0.075) + Math.cos(phase * 1.3) * 4;
        const radiusX = gap * (0.46 + Math.sin(phase * 0.8) * 0.07);
        const radiusY = 10 + mistHeight * (0.16 + layer * 0.025);

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = strength * (0.34 + pulse * 0.16) * (1 - layer * 0.15);
        ctx.drawImage(this.vikingIceMistSprite(), x - radiusX, y - radiusY, radiusX * 2, radiusY * 2);
        ctx.restore();
      }
    }

    for (const spike of spikes) {
      if (spike.visible <= 0) continue;
      const { visible, height, width, x, img } = spike;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x - width * 0.95 - 8, e.y - height - 26, width * 1.9 + 16, height + 36);
      ctx.clip();
      ctx.translate(x, e.y + (1 - visible) * height * 0.92);
      if (e.f < 0) ctx.scale(-1, 1);

      // En fargad alfakopia bakom originalet skapar bade en skarp bla kant
      // och ett mjukare sken utan att farga om sjalva spikgrafiken.
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = visible * (0.54 + pulse * 0.22);
      ctx.shadowColor = ICE_SPIKE_FX.glow;
      ctx.shadowBlur = 11 + pulse * 8;
      if (img) {
        const outline = this.silhouette(img, ICE_SPIKE_FX.outline);
        const edge = 1.5;
        for (const [ox, oy] of [[-edge, 0], [edge, 0], [0, -edge], [0, edge]]) {
          ctx.drawImage(outline, -width / 2 + ox, -height + oy, width, height);
        }
      } else {
        drawFallbackIceSpike(ctx, width, height, ICE_SPIKE_FX.outline);
      }
      ctx.restore();

      ctx.globalAlpha = Math.min(1, visible * 1.35);
      if (img) ctx.drawImage(img, -width / 2, -height, width, height);
      else drawFallbackIceSpike(ctx, width, height);
      ctx.restore();
    }

    // Sma kristaller stiger, driver i sidled och nybildas sa lange respektive
    // spik ar synlig. De delar attackens livstid och forsvinner med spikarna.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const mote of e.motes ?? []) {
      const spike = spikes[mote.spike];
      if (!spike || spike.visible < 0.08) continue;
      const age = (elapsed + mote.phase * ICE_SPIKE_FX.particleLifeMs) % ICE_SPIKE_FX.particleLifeMs;
      const k = age / ICE_SPIKE_FX.particleLifeMs;
      const alpha = Math.sin(k * Math.PI) * Math.min(1, spike.visible * 2.2);
      const drift = Math.sin(elapsed * mote.wobble + mote.phase * Math.PI * 2) * spike.width * 0.18;
      const x = spike.x + e.f * mote.side * spike.width * 0.28 + drift;
      const y = e.y - spike.visible * spike.height * mote.height - k * mote.rise;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(k * mote.spin + mote.phase * Math.PI);
      ctx.globalAlpha = alpha * (0.55 + pulse * 0.35);
      ctx.fillStyle = mote.color;
      ctx.shadowColor = ICE_SPIKE_FX.outline;
      ctx.shadowBlur = 7 + mote.size * 2;
      ctx.beginPath();
      ctx.moveTo(0, -mote.size * 1.7);
      ctx.lineTo(mote.size * 0.72, 0);
      ctx.lineTo(0, mote.size * 1.7);
      ctx.lineTo(-mote.size * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    if (this.debug) {
      ctx.save();
      ctx.strokeStyle = '#8fe8ff';
      ctx.lineWidth = 2;
      const left = e.f > 0 ? e.x : e.x - e.range;
      ctx.strokeRect(left, e.y - cfg.hitHeight, e.range, cfg.hitHeight + cfg.groundTolerance);
      ctx.restore();
    }
  }
}

function drawFallbackIceSpike(ctx, width, height, color = '') {
  const gradient = ctx.createLinearGradient(0, -height, 0, 0);
  if (color) ctx.fillStyle = color;
  else {
    gradient.addColorStop(0, '#e8fbff');
    gradient.addColorStop(0.42, '#63d9ff');
    gradient.addColorStop(1, '#287cc4');
    ctx.fillStyle = gradient;
  }
  ctx.beginPath();
  ctx.moveTo(0, -height);
  ctx.lineTo(width / 2, 0);
  ctx.lineTo(-width / 2, 0);
  ctx.closePath();
  ctx.fill();
}

function makeIceSpikeMotes(count) {
  return Array.from({ length: count * ICE_SPIKE_FX.particlesPerSpike }, (_, index) => ({
    spike: index % count,
    phase: Math.random(),
    side: Math.random() * 2 - 1,
    height: 0.18 + Math.random() * 0.7,
    rise: 12 + Math.random() * 24,
    size: 1.2 + Math.random() * 1.7,
    spin: (Math.random() * 2 - 1) * Math.PI * 1.4,
    wobble: 0.0035 + Math.random() * 0.004,
    color: Math.random() < 0.32 ? ICE_SPIKE_FX.core : ICE_SPIKE_FX.outline,
  }));
}

function makeSandMotes(count) {
  return Array.from({ length: count }, (_, index) => ({
    phase: Math.random() * 0.34,
    speed: 0.82 + Math.random() * 0.68,
    side: Math.random() * 2 - 1,
    wobble: 2 + Math.random() * 6,
    size: 0.9 + Math.random() * 2.1,
    alpha: 0.42 + Math.random() * 0.5,
    tilt: (Math.random() * 2 - 1) * 0.65,
    rose: index % 6 === 0,
    light: index % 5 === 0,
  }));
}

function strokeLine(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

// Skiktad glod for Dioras rorliga Panacea-former. Canvas shadowBlur skapar en
// stor temporar yta for varje stroke/fill och ar en dokumenterad hetpunkt pa
// aldre datorer, i synnerhet vid 2x DPR. De har lagren ar vanliga rasterdrag
// och behaller en ljus karna, ett mellanlager och en mjuk yttre silhuett.
function strokeDioraGlow(ctx, color, alpha, width, glowWidth) {
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha * 0.12;
  ctx.lineWidth = width + glowWidth;
  ctx.stroke();
  ctx.globalAlpha = alpha * 0.28;
  ctx.lineWidth = width + glowWidth * 0.42;
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke();
}

function fillDioraGlow(ctx, x, y, radius, color, alpha, glowRadius) {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha * 0.1;
  ctx.beginPath();
  ctx.arc(x, y, radius + glowRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.24;
  ctx.beginPath();
  ctx.arc(x, y, radius + glowRadius * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function normalizeLocalPlayerIds(value) {
  const raw = Array.isArray(value) || value instanceof Set ? [...value] : [value];
  return new Set(raw.map((id) => Math.max(0, Number(id) || 0)).filter(Boolean));
}

// Harpunbilden ar en 1024x1024-duk dar sjalva harpunen sitter i detta utsnitt
// (uppmatt ur alfakanalen). Den pekar hoger och ritas HARPOON_LEN varldspixlar
// lang - andra langden har om harpunen ska se storre eller mindre ut.
const HARPOON_SPRITE = { sx: 35, sy: 409, sw: 950, sh: 164 };
const HARPOON_LEN = 76;

/** Enkel reservharpun nar bilden inte hunnit ladda. Pekar at hoger. */
function drawFallbackHarpoon(ctx, len, h) {
  ctx.fillStyle = '#b9863f';
  ctx.fillRect(-len / 2, -h * 0.16, len * 0.78, h * 0.32); // skaft
  ctx.fillStyle = '#e8ddc8';
  ctx.beginPath(); // spets
  ctx.moveTo(len / 2, 0);
  ctx.lineTo(len * 0.18, -h * 0.6);
  ctx.lineTo(len * 0.18, h * 0.6);
  ctx.closePath();
  ctx.fill();
}

/**
 * Ett tvinnat hamprep mellan tva punkter: morg kontur, ljust rep ovanpa och
 * korta tvarstreck sa att det laser sig som ett rep och inte en streckad linje.
 * Anvands av bade flygrepet (hand -> harpun) och indragningsrepet (hand -> offer).
 */
function drawRope(ctx, x0, y0, x1, y1, alpha = 1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';

  ctx.strokeStyle = 'rgba(40, 26, 12, 0.9)';
  ctx.lineWidth = 5;
  strokeLine(ctx, x0, y0, x1, y1);

  ctx.strokeStyle = '#c9a36a';
  ctx.lineWidth = 3;
  strokeLine(ctx, x0, y0, x1, y1);

  ctx.strokeStyle = 'rgba(92, 60, 28, 0.75)';
  ctx.lineWidth = 1.4;
  for (let d = 8; d < len - 2; d += 9) {
    const mx = x0 + (dx * d) / len;
    const my = y0 + (dy * d) / len;
    strokeLine(ctx, mx - nx * 2.4, my - ny * 2.4, mx + nx * 2.4, my + ny * 2.4);
  }

  // Kroken langst ut sa att anden pekar ut som en harpun, inte en avklippt lina.
  ctx.strokeStyle = '#e8ddc8';
  ctx.lineWidth = 2.4;
  const bx = x1 - (dx / len) * 7;
  const by = y1 - (dy / len) * 7;
  ctx.beginPath();
  ctx.arc(bx, by, 4.5, 0, Math.PI * 1.6);
  ctx.stroke();

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (r <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.roundRect(x, y, w, h, r);
}

function drawFallbackAxe(ctx) {
  ctx.fillStyle = '#9aa4bf';
  ctx.strokeStyle = '#2a2036';
  ctx.lineWidth = 3;
  roundRect(ctx, -5, -28, 10, 56, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#d8e2f0';
  ctx.beginPath();
  ctx.moveTo(-5, -28);
  ctx.lineTo(-30, -22);
  ctx.lineTo(-21, -6);
  ctx.lineTo(-5, -8);
  ctx.lineTo(4, -8);
  ctx.lineTo(25, -14);
  ctx.lineTo(20, -29);
  ctx.lineTo(3, -28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

// Reservgrafik nar sprite-bilderna inte hunnit laddas (eller saknas).
function drawFallbackPizza(ctx, x, y) {
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(x, y, POWERUP.w / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(x - 6, y - 4, 4, 0, Math.PI * 2);
  ctx.arc(x + 8, y + 5, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawFallbackKebab(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  ctx.fillStyle = '#e6bd7a';
  roundRect(ctx, -POWERUP.w / 2, -10, POWERUP.w, 20, 10);
  ctx.fill();
  ctx.fillStyle = '#8b4a24';
  roundRect(ctx, -POWERUP.w / 2 + 3, -6, 14, 12, 5);
  ctx.fill();
  ctx.fillStyle = '#7bf1a8';
  ctx.beginPath();
  ctx.arc(-POWERUP.w / 2 + 6, -6, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFallbackCola(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.16);
  ctx.fillStyle = '#d92323';
  roundRect(ctx, -11, -20, 22, 40, 5);
  ctx.fill();
  ctx.fillStyle = '#e8eef8';
  ctx.fillRect(-9, -17, 18, 4);
  ctx.fillRect(-9, 13, 18, 4);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('COLA', 0, 4);
  ctx.restore();
}

function drawFallbackChili(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.48);
  ctx.fillStyle = '#ff3b1c';
  ctx.beginPath();
  ctx.moveTo(-17, -4);
  ctx.quadraticCurveTo(5, -19, 19, -7);
  ctx.quadraticCurveTo(7, 15, -20, 11);
  ctx.quadraticCurveTo(-25, 4, -17, -4);
  ctx.fill();
  ctx.fillStyle = '#69c842';
  ctx.beginPath();
  ctx.ellipse(17, -9, 8, 4, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFallbackSunFireBall(ctx, size) {
  const g = ctx.createRadialGradient(0, 0, size * 0.08, 0, 0, size * 0.5);
  g.addColorStop(0, '#fffbd1');
  g.addColorStop(0.45, '#ffd166');
  g.addColorStop(1, '#ff7a00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 196, 38, 0.85)';
  ctx.lineWidth = Math.max(2, size * 0.05);
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.48, 0, Math.PI * 2);
  ctx.stroke();
}

function drawFallbackSunFireProjectile(ctx, size) {
  const grad = ctx.createLinearGradient(-size * 0.45, 0, size * 0.48, 0);
  grad.addColorStop(0, '#fffbd1');
  grad.addColorStop(0.3, '#ffd166');
  grad.addColorStop(1, 'rgba(255, 122, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.48, size * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Combo-skylten. Fyra skeden: namnet slar in ur ingenting och landar med en
 * studs, skakar till, star still en stund och lyfts sedan bort. Ritas i egen
 * transform sa att skalningen far vara vad den vill.
 */
function drawComboBanner(ctx, e, k) {
  const { slamIn, settle, holdTo, fontPx } = COMBO_FX;
  const out = k > holdTo ? (k - holdTo) / (1 - holdTo) : 0;

  let scale;
  if (k < slamIn) scale = 3 - 1.94 * easeOut(k / slamIn); // faller in ur bild
  else if (k < settle) scale = 1.06 - 0.06 * easeOut((k - slamIn) / (settle - slamIn)); // studsen
  else scale = 1 + 0.14 * out;

  const fadeIn = Math.min(1, k / (slamIn * 0.6));
  const alpha = out ? Math.max(0, 1 - Math.pow(out, 1.6)) : fadeIn;
  if (alpha <= 0) return;

  // Efterskalvet: skylten vibrerar tills studsen ar klar.
  const jitter = k < settle ? 3.2 * (1 - k / settle) : 0;
  const lift = out
    ? COMBO_FX.liftHold + COMBO_FX.liftOut * easeOut(out)
    : COMBO_FX.liftHold * easeOut(k / holdTo);

  ctx.translate(
    e.x + (Math.random() * 2 - 1) * jitter,
    e.y - lift + (Math.random() * 2 - 1) * jitter,
  );
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
  ctx.font = `900 ${fontPx}px "Segoe UI Black", "Segoe UI", system-ui, sans-serif`;

  const w = ctx.measureText(e.text).width;
  const halfH = fontPx * 0.78;

  // Morkt band bakom texten sa att namnet halls last mot vilken bakgrund som helst.
  ctx.globalAlpha = alpha * 0.55;
  ctx.fillStyle = 'rgba(6, 9, 18, 0.9)';
  roundRect(ctx, -w / 2 - 26, -halfH, w + 52, halfH * 2, 10);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = e.color;
  ctx.fillRect(-w / 2 - 26, -halfH, w + 52, 2);
  ctx.fillRect(-w / 2 - 26, halfH - 2, w + 52, 2);

  // Ekot: en kopia av ordet som far fortsatta utat nar det landat.
  if (k < 0.34) {
    const g = k / 0.34;
    ctx.save();
    ctx.globalAlpha = alpha * (1 - g) * 0.5;
    ctx.scale(1 + g * 1.1, 1 + g * 1.1);
    ctx.lineWidth = 3;
    ctx.strokeStyle = e.color;
    ctx.strokeText(e.text, 0, 0);
    ctx.restore();
  }

  ctx.globalAlpha = alpha;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
  ctx.strokeText(e.text, 0, 0);

  // Glodet ligger i en egen omgang: skuggan far bara folja fyllningen.
  ctx.shadowColor = e.color;
  ctx.shadowBlur = 28;
  const grad = ctx.createLinearGradient(0, -halfH, 0, halfH);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#fff6d8');
  grad.addColorStop(1, e.color);
  ctx.fillStyle = grad;
  ctx.fillText(e.text, 0, 0);
  ctx.fillText(e.text, 0, 0); // andra draget gor glodet tatare
  ctx.shadowBlur = 0;

  // Vinklarna vid sidorna glider utat medan skylten sitter.
  const slide = 12 * easeOut(Math.min(1, k / 0.4));
  ctx.globalAlpha = alpha * 0.9;
  ctx.fillStyle = e.color;
  ctx.font = `900 ${Math.round(fontPx * 0.8)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText('»', -w / 2 - 34 - slide, -1);
  ctx.fillText('«', w / 2 + 34 + slide, -1);

  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, k) {
  return a + (b - a) * k;
}

function easeOut(k) {
  return 1 - (1 - k) * (1 - k);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`kunde inte ladda ${src}`));
    img.src = src;
  });
}

function spriteAssetUrl(path) {
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}v=${SPRITE_ASSET_VERSION}`;
}

function makeStars(n) {
  const stars = [];
  for (let i = 0; i < n; i++) {
    stars.push({
      x: Math.random() * WORLD.w,
      y: Math.random() * WORLD.h * 0.6,
      s: Math.random() < 0.8 ? 1.5 : 2.5,
      a: 0.25 + Math.random() * 0.6,
    });
  }
  return stars;
}

function makeSnowflakes(n, depth) {
  const flakes = [];
  for (let i = 0; i < n; i++) {
    flakes.push({
      x: Math.random() * WORLD.w,
      y: Math.random() * (WORLD.h + 60) - 30,
      r: (0.7 + Math.random() * 1.7) * depth,
      vx: (0.004 + Math.random() * 0.012) * depth,
      vy: (0.028 + Math.random() * 0.035) * depth,
      sway: (12 + Math.random() * 30) * depth,
      wave: 0.0007 + Math.random() * 0.001,
      twinkle: 0.001 + Math.random() * 0.002,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.55 + Math.random() * 0.4,
    });
  }
  return flakes;
}

function makeFogWisps(n) {
  const wisps = [];
  for (let i = 0; i < n; i++) {
    wisps.push({
      x: Math.random() * WORLD.w,
      y: 500 + Math.random() * 190,
      w: 120 + Math.random() * 190,
      h: 10 + Math.random() * 18,
      speed: 0.004 + Math.random() * 0.006,
      alpha: 0.035 + Math.random() * 0.045,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return wisps;
}

function makeForestFog(n) {
  const wisps = [];
  for (let i = 0; i < n; i++) {
    wisps.push({
      x: Math.random() * WORLD.w,
      y: 350 + Math.random() * 390,
      w: 140 + Math.random() * 230,
      h: 12 + Math.random() * 24,
      speed: 0.0025 + Math.random() * 0.0045,
      alpha: 0.035 + Math.random() * 0.055,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return wisps;
}

function makeFireflies(n) {
  const fireflies = [];
  for (let i = 0; i < n; i++) {
    fireflies.push({
      x: Math.random() * WORLD.w,
      y: 190 + Math.random() * 570,
      r: 0.9 + Math.random() * 1.8,
      drift: (Math.random() - 0.42) * 0.006,
      sway: 16 + Math.random() * 38,
      bob: 8 + Math.random() * 22,
      wobble: 0.0008 + Math.random() * 0.0014,
      float: 0.0009 + Math.random() * 0.0018,
      pulse: 0.002 + Math.random() * 0.006,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.55,
    });
  }
  return fireflies;
}

function makeLeaves(n) {
  const palette = ['#6fa34a', '#8fbf55', '#497c3b', '#9fbd52'];
  const leaves = [];
  for (let i = 0; i < n; i++) {
    leaves.push({
      x: Math.random() * WORLD.w,
      y: Math.random() * (WORLD.h + 60) - 30,
      vx: 0.008 + Math.random() * 0.015,
      vy: 0.012 + Math.random() * 0.028,
      sway: 18 + Math.random() * 42,
      wave: 0.00055 + Math.random() * 0.0012,
      spin: (Math.random() - 0.5) * 0.003,
      phase: Math.random() * Math.PI * 2,
      w: 2.5 + Math.random() * 4.2,
      h: 1.1 + Math.random() * 2.2,
      alpha: 0.12 + Math.random() * 0.22,
      color: palette[Math.floor(Math.random() * palette.length)],
    });
  }
  return leaves;
}

/**
 * Diset. Det slumpas inte fritt over rutan utan laggs i malningens egna
 * dimhojder (IVORY.mistBands) - det ar det som gor att det ser ut att hora till
 * bilden i stallet for att ligga ovanpa den.
 */
function makeIvoryMist(n) {
  const mist = [];
  for (let i = 0; i < n; i++) {
    const band = IVORY.mistBands[i % IVORY.mistBands.length];
    mist.push({
      x: Math.random() * WORLD.w,
      y: band.y + (Math.random() * 2 - 1) * band.spread,
      w: 170 + Math.random() * 260,
      h: 14 + Math.random() * 26,
      speed: 0.003 + Math.random() * 0.009,
      alpha: 0.05 + Math.random() * 0.1,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return mist;
}

/**
 * Loven. Djupet ligger i FARTEN: ett lov nara betraktaren ar storre, faller
 * snabbare och ar mindre genomskinligt an ett langre bort. Utan den kopplingen
 * blir de en jamn dimma av prickar i stallet for lov pa olika avstand.
 *
 * De borjar forst en bit ned i bild - lov som seglar hogt uppe i himlen over
 * bergen skulle se fel ut. Traden i malningen star i for- och mellangrunden.
 */
function makeIvoryLeaves(n) {
  const palette = ['#6f8f3f', '#84a04a', '#a8b45c', '#c9a44e', '#8d6b32', '#5d7a38'];
  const leaves = [];
  for (let i = 0; i < n; i++) {
    const depth = Math.random(); // 0 = langt bort, 1 = alldeles framfor nasan
    leaves.push({
      x: Math.random() * WORLD.w,
      y: 320 + Math.random() * (WORLD.h - 300),
      vx: 0.012 + depth * 0.05, // vinden bar dem at hoger
      vy: 0.004 + depth * 0.022,
      sway: 14 + Math.random() * 46,
      wave: 0.0005 + Math.random() * 0.0013,
      spin: (Math.random() - 0.5) * 0.004,
      flip: 0.0008 + Math.random() * 0.0022,
      phase: Math.random() * Math.PI * 2,
      w: 2.6 + depth * 5.5,
      h: 1.4 + depth * 2.6,
      alpha: 0.3 + depth * 0.5,
      color: palette[Math.floor(Math.random() * palette.length)],
    });
  }
  return leaves;
}

/** Pollen och damm i motljuset. Stiger langsamt och driver med samma vind. */
function makeIvoryMotes(n) {
  const motes = [];
  for (let i = 0; i < n; i++) {
    motes.push({
      x: Math.random() * WORLD.w,
      y: Math.random() * WORLD.h,
      r: 0.8 + Math.random() * 1.8,
      rise: 0.004 + Math.random() * 0.016,
      drift: 0.002 + Math.random() * 0.008,
      sway: 8 + Math.random() * 22,
      wobble: 0.0004 + Math.random() * 0.0011,
      pulse: 0.001 + Math.random() * 0.0035,
      alpha: 0.16 + Math.random() * 0.32,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return motes;
}

/**
 * Faglarna flyger i FLOCKAR, inte var for sig. Enstaka prickar pa slumpade
 * banor laser som skrap pa skarmen; en flock som haller ihop laser som faglar.
 */
function makeCityFlocks(n) {
  const flocks = [];
  for (let i = 0; i < n; i++) {
    const birds = [];
    const count = 5 + Math.floor(Math.random() * 7);
    for (let b = 0; b < count; b++) {
      birds.push({
        dx: (Math.random() * 2 - 1) * 88,
        dy: (Math.random() * 2 - 1) * 32,
        size: 4 + Math.random() * 5,
        flap: 0.007 + Math.random() * 0.008,
        phase: Math.random() * Math.PI * 2,
      });
    }
    flocks.push({
      cx: 220 + Math.random() * (WORLD.w - 440),
      cy: 130 + Math.random() * 250,
      rx: 130 + Math.random() * 220,
      ry: 22 + Math.random() * 44,
      speed: 0.00013 + Math.random() * 0.00028,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.3 + Math.random() * 0.3,
      birds,
    });
  }
  return flocks;
}

function makeSakuraDrops(count) {
  return Array.from({ length: count }, () => ({
    x: Math.random() * 3200,
    y: Math.random() * 1100,
    speed: 740 + Math.random() * 460,
    size: Math.random(),
  }));
}

function makeSakuraPetals(count) {
  return Array.from({ length: count }, (_, index) => ({
    y: Math.random() * 1100,
    speed: 430 + Math.random() * 180,
    delay: ((index + Math.random()) / count) * 6.5,
    entryOffset: 40 + Math.random() * 220,
    gap: 0.1 + Math.random() * 0.8,
    size: Math.random(),
    spin: (Math.random() - 0.5) * 5,
    phase: Math.random() * Math.PI * 2,
    color: Math.random() < 0.22 ? '244, 166, 207' : '255, 212, 230',
  }));
}

function sakuraWindTravel(seconds) {
  return seconds + (0.22 / 0.85) * (1 - Math.cos(seconds * 0.85))
    + (0.09 / 1.7) * (1 - Math.cos(seconds * 1.7));
}

function sakuraSurfaceYAt(platforms, x) {
  let y = Infinity;
  for (const platform of platforms) {
    if (x >= platform.x && x <= platform.x + platform.w) {
      y = Math.min(y, platformSurfaceY(platform, x));
    }
  }
  return y;
}

function makeSakuraSplashPoints(platforms, width, count) {
  return Array.from({ length: count }, () => {
    const x = Math.random() * width;
    const y = sakuraSurfaceYAt(platforms, x);
    const period = 770 + Math.random() * 690;
    return { x, y, period, phase: Math.random() * period };
  }).filter((point) => Number.isFinite(point.y));
}

function wrap(v, min, max) {
  const span = max - min;
  return ((((v - min) % span) + span) % span) + min;
}
