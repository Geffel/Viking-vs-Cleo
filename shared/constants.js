// Delas av server och klient. Servern importerar filen direkt,
// klienten hamtar den via /shared/constants.js som ES-modul.

export const TICK_RATE = 60;
export const TICK_MS = 1000 / TICK_RATE;

// Grundvyn ar 1600x900. Storre kartor kan anvanda en foljande kamera.
export const WORLD = { w: 1600, h: 900 };

export const PLAYER = {
  w: 30,
  h: 44,
  // Movement prototype: building speed and turning should have visible weight.
  // These values are deliberately centralized so the feel can be tuned without
  // touching the server simulation.
  accel: 0.75,
  airAccel: 0.42,
  reverseAccelMul: 0.75,
  maxSpeed: 5.0,
  groundFriction: 0.84,
  airFriction: 0.97,
  jumpVel: -16.5,
  jumpRecoveryMs: 70,
  dropThroughVel: 3.2,
  dropThroughMs: 260,
  gravity: 0.68,
  maxFall: 19,
  maxHp: 300,
  respawnMs: 3000,
  spawnProtectionMs: 1500,
};

export const TEAMS = {
  cleo: { id: 'cleo', name: 'Team Cleo', color: '#ff4d9d', dark: '#7a1746', accent: '#ffd166' },
  viking: { id: 'viking', name: 'Team Viking', color: '#4dc3ff', dark: '#123f63', accent: '#e8f6ff' },
};

export const TEAM_IDS = ['cleo', 'viking'];
// Battle teams keep the legacy side ids internally so score/spawn data stays
// compatible. They are presented as Team 1 and Team 2; fighters are separate.
export const BATTLE_TEAMS = {
  cleo: { id: 'cleo', name: 'Team 1', color: '#ff4d9d' },
  viking: { id: 'viking', name: 'Team 2', color: '#4dc3ff' },
};
export const BATTLE_TEAM_IDS = Object.keys(BATTLE_TEAMS);
// Fighters are independent from battle teams.
export const FIGHTERS = {
  cleo: { ...TEAMS.cleo, name: 'Cleo' },
  viking: { ...TEAMS.viking, name: 'Viking' },
  kaida: { id: 'kaida', name: 'Kaida', color: '#7de3df', dark: '#24304a', accent: '#d64a4a' },
  diora: { id: 'diora', name: 'Diora', color: '#8ee69a', dark: '#244a31', accent: '#ffe27a' },
};
export const FIGHTER_IDS = Object.keys(FIGHTERS);
// Legacy presentation consumers still read fighter colors from TEAMS.
for (const id of FIGHTER_IDS) TEAMS[id] ??= FIGHTERS[id];
export function fighterAvailable(id, match) {
  return FIGHTER_IDS.includes(id);
}

export const MATCH_PHASES = {
  globalLobby: 'globalLobby',
  matchLobby: 'matchLobby',
  mapVote: 'mapVote',
  countdown: 'countdown',
  playing: 'playing',
  results: 'results',
};

export const MATCH_PHASE_IDS = Object.values(MATCH_PHASES);
export const MATCH_MODES = {
  online: 'online',
  sharedScreen: 'sharedScreen',
  training: 'training',
  performance: 'performance',
};

// Matchens transportlage (online/shared screen) och stridsregler ar separata.
// Det gor att Free for All kan spelas bade online och lokalt utan att
// karaktarsvalet maste fortsatta fungera som lagtillhorighet.
export const GAME_MODES = {
  teamBattle: 'teamBattle',
  freeForAll: 'freeForAll',
};
export const GAME_MODE_IDS = Object.values(GAME_MODES);

// Traningslage: en ensam spelare mot en NPC som bara gar fram och tillbaka.
// Cooldownen kapas sa att formagorna gar att ova pa utan langa pauser - taket
// sanker bara det som ar langre an taket, korta formagor ar redan snabba nog.
export const TRAINING = {
  abilityCooldownMs: 5000,
  // Hur stor del av kartans bredd NPC:n patrullerar, centrerat i mitten.
  patrolWidthFrac: 0.5,
  // NPC:n gar i halv fart mot en riktig spelare - lattare att ova traffar pa.
  botSpeedMul: 0.5,
};

// Visuellt lasttest. Bottarna kors pa den auktoritativa servern och skickas
// genom samma snapshots/rendering som riktiga spelare.
export const PERFORMANCE_TEST = {
  minBots: 2,
  defaultBots: 10,
  maxBots: 50,
  // Kapa de langsta cooldownerna sa att tunga effekter faktiskt aterkommer
  // under ett kort lasttest. Kortare cooldowns behaller sina riktiga varden.
  abilityCooldownMs: 4000,
  attackDelayMinMs: 550,
  attackDelayMaxMs: 1500,
  abilityDelayMinMs: 900,
  abilityDelayMaxMs: 2200,
  sunFireChargeMinMs: 650,
  sunFireChargeMaxMs: 2200,
  engageDistance: 72,
};
export const LOCAL_SEAT_IDS = ['P1', 'P2', 'P3', 'P4'];
export const SHARED_SCREEN_MAX_SEATS = LOCAL_SEAT_IDS.length;
export const MAP_VOTE_MS = 30000;
export const MATCH_COUNTDOWN_MS = 5000;
export const MATCH_DURATION_MS = 6 * 60 * 1000;
export const CHAT_MAX_MESSAGE_LENGTH = 160;
export const CHAT_HISTORY_LIMIT = 50;

// Klienten ritar andra spelare sa har langt bakat i tiden och interpolerar
// mellan ognapsbilder, sa att rorelsen blir mjuk aven om ett paket kommer sent.
// Servern maste kanna till exakt samma siffra: nar den avgor om ett slag traffar
// spolar den tillbaka motstandarna hit, till den bild angriparen faktiskt sag.
export const INTERP_MS = 50;

// Traffkontrollen spolar tillbaka i tiden. For att kunna gora det sparar servern
// varje spelares position en stund bakat.
export const LAGCOMP = {
  historyMs: 700,
  maxRewindMs: 250,
  // Allow snapshot spacing (down to 10 Hz) and render/network jitter, within
  // maxRewindMs. The rest of the view budget comes from server-measured RTT.
  viewJitterMs: 100,
};

// Alla narstridsattacker delar samma tuning och cooldowngrupp. Q och E ar alltsa
// tva olika moves, men de dubblar inte attacktakten.
export const MELEE = {
  cooldown: 250,
  windupMs: 80,
  reach: 48,
  height: PLAYER.h,
  // Narstridsslag rullar en slumpad skada i det har spannet, precis som
  // formagorna (jfr sand/yxa). Rullningen gar via spelets seedbara rng.
  damageMin: 5,
  damageMax: 18,
  knockbackX: 4,
  knockbackY: -2.2,
};

export const MELEE_BINDS = [
  { slot: 'm1', code: 'KeyQ', keycap: 'Q' },
  { slot: 'm2', code: 'KeyE', keycap: 'E' },
];

export const MELEE_SLOTS = MELEE_BINDS.map((bind) => bind.slot);

export const MELEE_ATTACKS = {
  cleo: {
    m1: {
      id: 'punch',
      name: 'Punch',
      icon: '👊',
      cooldown: MELEE.cooldown,
      desc: 'A fast punch right in front of you.',
    },
    m2: {
      id: 'kick',
      name: 'Kick',
      icon: '🦶',
      cooldown: MELEE.cooldown,
      desc: 'A quick kick right in front of you.',
    },
  },
  viking: {
    m1: {
      id: 'axe',
      name: 'Axe',
      icon: '🪓',
      iconImage: '/assets/viking/axe_throw.png',
      cooldown: MELEE.cooldown,
      desc: 'A heavy axe swipe right in front of you.',
    },
    m2: {
      id: 'shield',
      name: 'Shield',
      icon: '🛡️',
      iconImage: '/assets/viking_shield_icon.png',
      cooldown: MELEE.cooldown,
      desc: 'A sharp shield bash right in front of you.',
    },
  },
};

export const BACKSTAB = { mul: 1.5 };
MELEE_ATTACKS.kaida = {
  m1: { id: 'katanaCut', name: 'Katana cut', icon: 'KC', iconImage: '/assets/kaida/icons/m1.png', cooldown: MELEE.cooldown, desc: 'A quick katana cut. Chains into the standard melee combos.' },
  m2: { id: 'scabbardStrike', name: 'Scabbard strike', icon: 'SS', iconImage: '/assets/kaida/icons/m2.png', cooldown: MELEE.cooldown, desc: 'Strike with the scabbard. Chains into the standard melee combos.' },
};
MELEE_ATTACKS.diora = {
  m1: { id: 'staffSweep', name: 'Staff sweep', icon: 'ST', iconImage: '/assets/diora/icons/staff_sweep.png', cooldown: MELEE.cooldown, desc: 'A broad sweep with the long staff.' },
  m2: { id: 'scepterJab', name: 'Scepter jab', icon: 'SJ', iconImage: '/assets/diora/icons/scepter_thrust.png', cooldown: MELEE.cooldown, desc: 'A quick close-range jab with the scepter.' },
};

// Kritisk traff: rak sannolikhet pa allt som gor skada - narstrid, formagor och
// kastad yxa. Ingen uppbyggnad, ingen tur som sparas: varje traff slar sin egen
// tarning.
export const CRIT = {
  chance: 0.15,
  mul: 1.5,
};

// Combos: kedjar man ihop sina tva narstridsslag i ratt ordning slar det sista
// slaget i kedjan mycket hardare.
//
// Kedjan raknas pa TRAFFAR, inte pa tangenttryck. Ett slag som gar i tomma
// luften (eller som blockeras) borjar om, och gar det langre an windowMs mellan
// tva traffar borjar den ocksa om - annars vore bonusen gratis.
//
// seq listar melee-platser i den ordning de ska landa. m1/m2 ar tangenterna ur
// MELEE_BINDS, alltsa Q och E. Utover skadan kan finishern ha en effekt till -
// falten ar valfria och den som saknas gor ingenting:
//
//   finisherMul     skadan pa sista slaget
//   knockback       ersatter melee-knuffen, t.ex. for att kasta upp nagon
//   healSelf        angriparen far tillbaka hp
//   refundCooldown  melee blir redo direkt, sa nasta kedja kan borja pa en gang
//   stunMs          offret star still en stund
//
// EN REGEL NAR DU LAGGER TILL EN COMBO: ingen combo far ligga i borjan av en
// annan. Kedjan nollstalls nar en combo gar av, sa en kort combo som dyker upp
// pa vagen in i en lang skulle gora den langa omojlig att na. test/combat.mjs
// vaktar det at dig.
export const COMBO = {
  windowMs: 1400,
  // Viking far 25 % mer av finisherns bonusskada. Exempel: 2x (100 % bonus)
  // blir 2.25x (125 % bonus), medan grundskadan fortfarande ar oforandrad.
  vikingBonusMul: 1.25,
  list: [
    {
      id: 'crusher',
      name: 'Crusher',
      seq: ['m1', 'm1', 'm2', 'm1'],
      finisherMul: 2, // sista slaget gor 100 % mer skada
    },
    {
      // Snabb vaxling fram och tillbaka. Blygsam bonus, men melee blir redo pa
      // en gang - belonigen ar takten, inte smallen.
      id: 'flurry',
      name: 'Flurry',
      seq: ['m1', 'm2', 'm1', 'm2'],
      finisherMul: 1.5,
      refundCooldown: true,
    },
    {
      // Avslutas med en uppercut: offret kastas rakt upp i luften i stallet for
      // bakat, hjalplos hela vagen ner.
      id: 'skyfall',
      name: 'Skyfall',
      seq: ['m2', 'm2', 'm1', 'm2'],
      finisherMul: 1.4,
      knockback: { x: 3, y: -13 },
    },
    {
      // Fem traffar i rad utan att bomma. Den langsta kedjan, och den enda som
      // ger nagot tillbaka.
      id: 'executioner',
      name: 'Executioner',
      seq: ['m2', 'm1', 'm1', 'm2', 'm2'],
      finisherMul: 2.5,
      healSelf: 25,
    },
  ],
};

// Sa manga slag bakat servern behover minnas for att kunna kanna igen den
// langsta combon.
export const COMBO_MAX_LEN = Math.max(...COMBO.list.map((combo) => combo.seq.length));

export const ABILITIES = {
  cleo: {
    a1: {
      id: 'sandBlast',
      name: 'Sand blast',
      icon: '🌪️',
      cooldown: 6500,
      desc: 'Spray of sand just ahead of you: 5-10 damage and freezes them for 2 seconds.',
    },
    a2: {
      id: 'blink',
      name: 'Blink',
      icon: '✨',
      cooldown: 7000,
      desc: 'Vanish and reappear a short way forward, straight through walls and enemies.',
    },
    a3: {
      id: 'powerShield',
      name: 'Power shield',
      icon: '🛡️',
      cooldown: 60000,
      desc: 'Summons 3 shields that block incoming melee hits and enemy abilities. They disappear after 3 blocks or 20 seconds, whichever comes first.',
    },
    a4: {
      id: 'sunFire',
      name: 'Sun fire',
      icon: 'SF',
      iconImage: '/assets/cleo/sun_fire_ball.png',
      cooldown: 30000,
      desc: 'Channels a ball of sunfire. Hold the hotkey to increase its strength, then release to launch it.',
    },
    a5: {
      id: 'chargedUppercut',
      name: 'Charged uppercut',
      icon: 'CU',
      iconImage: '/assets/cleo/punch2.png',
      cooldown: 50000,
      desc: 'Channel solar energy into your fists and unleash a devastating uppercut, dealing 20–35 damage and launching the enemy into the air. If the enemy collides with a solid object while airborne, they are stunned for 4 seconds.',
    },
  },
  viking: {
    a1: {
      id: 'axeThrow',
      name: 'Axe throw',
      icon: '🪓',
      iconImage: '/assets/viking/icons/axe_throw.png',
      cooldown: 3500,
      desc: 'Send your axe flying - 25-35 damage to the first enemy it hits.',
    },
    a2: {
      id: 'shieldCharge',
      name: 'Shield charge',
      icon: '🛡️',
      iconImage: '/assets/viking/icons/shield_charge.png',
      cooldown: 8000,
      desc: 'Barrel forward behind your shield: 25-35 damage and a 2 second stun.',
    },
    a3: {
      id: 'mushrooms',
      name: 'Mushrooms',
      icon: '🍄',
      iconImage: '/assets/mushroom.png',
      cooldown: 60000,
      desc: 'Consume a fly agaric which causes you to go berserk. Increasing damage dealt by 30% but takes 30% more damage.',
    },
    a4: {
      id: 'lasso',
      name: 'Harpoon',
      icon: '🪝',
      iconImage: '/assets/viking/icons/harpoon.png',
      cooldown: 9000,
      desc: 'Hook the first enemy ahead and reel them all the way in to you - 8-14 damage.',
    },
    a5: {
      id: 'iceSpikes',
      name: 'Ice spikes',
      icon: 'IS',
      iconImage: '/assets/viking/ice_spikes/ice_spike_8.png',
      cooldown: 60000,
      desc: 'Raise a tight line of ice spikes: 20-45 damage, an upward push and 25% slow for 7 seconds.',
    },
  },
};

// Getters read tuning when descriptions are displayed, after module setup.
// Damage/charge changes therefore reach both the HUD and lobby descriptions.
ABILITIES.kaida = {
  a1: {
    id: 'crescentCut', name: 'Crescent cut', icon: 'CC', iconImage: '/assets/kaida/ui-v2/crescent-cut.png', cooldown: 6000,
    get desc() {
      const cfg = ABILITY_TUNING.kaida.crescentCut;
      return `Launch a swift blade of wind that deals ${cfg.damageMin}–${cfg.damageMax} damage to the first enemy it hits.`;
    },
  },
  a2: {
    id: 'deflect', name: 'Deflect', icon: 'DF', iconImage: '/assets/kaida/ui-v2/deflect.png', cooldown: 9000,
    get desc() {
      const cfg = ABILITY_TUNING.kaida.deflect;
      return `Deflect an incoming attack and counter nearby enemies for ${cfg.damageMin}–${cfg.damageMax} damage. Area attacks cannot be deflected.`;
    },
  },
  a3: {
    id: 'windStep', name: 'Wind step', icon: 'WS', iconImage: '/assets/kaida/ui-v2/wind-step.png', cooldown: 30000, charges: 3,
    get desc() {
      const cfg = ABILITY_TUNING.kaida.windStep;
      return `Dash forward, dealing ${cfg.damageMin}–${cfg.damageMax} damage to the first enemy in your path. Holds ${this.charges} charges that recharge over time.`;
    },
  },
  a4: {
    id: 'fallingStar', name: 'Falling star', icon: 'FS', iconImage: '/assets/kaida/ui-v2/falling-star.png', cooldown: 13000,
    get desc() {
      const cfg = ABILITY_TUNING.kaida.fallingStar;
      return `Leap forward and dive into your enemies. Direct hits deal ${cfg.damageMin}–${cfg.damageMax} damage, and the landing deals ${cfg.landingDamageMin}–${cfg.landingDamageMax} damage. Longer falls deal more damage.`;
    },
  },
  a5: {
    id: 'silentHorizon', name: 'Silent horizon', icon: 'SH', iconImage: '/assets/kaida/ui-v2/silent-horizon.png', cooldown: 30000,
    get desc() {
      const cfg = ABILITY_TUNING.kaida.silentHorizon;
      return `Focus briefly, then slash through enemies ahead for ${cfg.damageMin}–${cfg.damageMax} damage. Being stunned interrupts the attack.`;
    },
  },
};

ABILITIES.diora = {
  a1: { id: 'lifeSerum', name: 'Life serum', icon: 'LS', iconImage: '/assets/diora/icons/life_serum.png', cooldown: 7000, desc: 'Heal the linked ally for 50 HP, or heal Diora when no ally is linked.' },
  a2: { id: 'barrierBlend', name: 'Barrier blend', icon: 'BB', iconImage: '/assets/diora/icons/barrier_blend.png', cooldown: 10000, desc: 'Give the linked ally, or Diora, a temporary 30 HP barrier.' },
  a3: { id: 'battleTonic', name: 'Battle tonic', icon: 'BT', iconImage: '/assets/diora/icons/battle_tonic.png', cooldown: 14000, desc: 'Give the linked ally, or Diora, 10% more speed and damage for 5 seconds. A stored powerup is delivered with the tonic.' },
  a4: { id: 'shockAmpoule', name: 'Shock ampoule', icon: 'SA', iconImage: '/assets/diora/icons/shock_ampoule.png', cooldown: 12000, desc: 'Pulse around the linked target: damage enemies and protect a friendly anchor.' },
  a5: { id: 'panacea', name: 'Panacea', icon: 'PA', iconImage: '/assets/diora/icons/panacea.png', cooldown: 60000, desc: 'Channel four light orbs over 5 seconds. They heal allies or damage an enemy link.' },
};

export const ABILITY_BINDS = [
  { slot: 'a1', code: 'Digit1', keycap: '1' },
  { slot: 'a2', code: 'Digit2', keycap: '2' },
  { slot: 'a3', code: 'Digit3', keycap: '3' },
  { slot: 'a4', code: 'Digit4', keycap: '4' },
  { slot: 'a5', code: 'Digit5', keycap: '5' },
];

export const ABILITY_SLOTS = ABILITY_BINDS.map((bind) => bind.slot);
export const ACTION_SLOTS = [...MELEE_SLOTS, ...ABILITY_SLOTS];

export const DIORA_BINDS = [
  { slot: 'dioraSelfCast', code: 'ShiftLeft' },
  { slot: 'dioraCycleLink', code: 'KeyR' },
];

// Knapparna pa en handkontroll, i den ordning Gamepad API:t rapporterar dem
// ("standard mapping"). Index = platsen i gamepad.buttons, sa en bindning ar
// bara en siffra - namnen bor har.
export const PAD_BUTTONS = [
  { short: 'A', label: 'A / Cross' },
  { short: 'B', label: 'B / Circle' },
  { short: 'X', label: 'X / Square' },
  { short: 'Y', label: 'Y / Triangle' },
  { short: 'LB', label: 'LB / L1' },
  { short: 'RB', label: 'RB / R1' },
  { short: 'LT', label: 'LT / L2' },
  { short: 'RT', label: 'RT / R2' },
  { short: 'Back', label: 'Back / Share' },
  { short: 'Start', label: 'Start / Options' },
  { short: 'L3', label: 'L3 / left stick' },
  { short: 'R3', label: 'R3 / right stick' },
  { short: 'Up', label: 'D-pad up' },
  { short: 'Down', label: 'D-pad down' },
  { short: 'Left', label: 'D-pad left' },
  { short: 'Right', label: 'D-pad right' },
  { short: 'Guide', label: 'Guide' },
];

// Standardknappen for varje plats. Rorelsen sitter pa vanster spak och d-paden
// och gar inte att binda om - den ar en riktning, inte en knapp.
//
// drop har dessutom en axel: drar man vanster spak nedat droppar man ocksa.
// Det hanger ihop med spaken, sa den foljer inte med om man binder om knappen.
export const GAMEPAD_BINDS = {
  move: { label: 'Left stick / D-pad' },
  jump: { button: 0 },
  drop: { button: 13, axis: 1 },
  m1: { button: 2 },
  m2: { button: 3 },
  a1: { button: 5 },
  a2: { button: 4 },
  a3: { button: 6 },
  a4: { button: 7 },
  a5: { button: 11 },
  dioraSelfCast: { button: 1 },
  dioraCycleLink: { button: 12 },
};

// Rorelsen bodde tidigare hardkodad i input.js. Nu star den bredvid melee och
// formagorna sa att alla bindningar gar att rakna upp pa ett stalle - vanster
// och hoger blir ett rorelsemeddelande, hopp och drop ar vanliga handelser.
export const MOVE_BINDS = [
  { slot: 'left', code: 'ArrowLeft', keycap: '←' },
  { slot: 'right', code: 'ArrowRight', keycap: '→' },
  { slot: 'jump', code: 'Space', keycap: 'Space' },
  { slot: 'drop', code: 'ArrowDown', keycap: '↓' },
];

export const MOVE_SLOTS = MOVE_BINDS.map((bind) => bind.slot);
export const BIND_SLOTS = [...MOVE_SLOTS, ...ACTION_SLOTS, ...DIORA_BINDS.map((bind) => bind.slot)];

// Kategorierna pa kontrollsidan - samma indelning som HUD:en och info-fliken
// redan anvander: rorelse, narstrid, formagor. Farg per kategori sa att raden,
// ikonen och tangentbordskartan far samma ton.
export const KEYBIND_CATEGORIES = [
  { id: 'movement', name: 'Movement', color: TEAMS.viking.color, binds: MOVE_BINDS },
  { id: 'melee', name: 'Melee', color: TEAMS.cleo.color, binds: MELEE_BINDS },
  { id: 'abilities', name: 'Abilities', color: TEAMS.cleo.accent, binds: ABILITY_BINDS },
  { id: 'diora', name: 'Diora', color: TEAMS.diora.color, binds: DIORA_BINDS },
];

export const ABILITY_TUNING = {
  dash: { speed: 17, durationMs: 190 },
  heal: { amount: 40 },
  blink: { distance: 260 },
  powerShield: {
    charges: 3,
    durationMs: 20000,
    orbitRadius: 38,
  },
  sandBlast: {
    range: 150,
    nearHalfHeight: 18,
    farHalfHeight: 58,
    damageMin: 5,
    damageMax: 10,
    stunMs: 2000,
    knockbackX: 4.5,
    knockbackY: -1.5,
  },
  sunFire: {
    channelMaxMs: 2200,
    moveSpeedMul: 0.7,
    speedMin: 12,
    speedMax: 21,
    lifeMs: 1550,
    maxRangeMin: 430,
    maxRangeMax: 820,
    wMin: 34,
    wMax: 78,
    hMin: 30,
    hMax: 70,
    damageMin: 10,
    damageMax: 80,
    damageSpread: 8,
    knockbackXMin: 2,
    knockbackXMax: 25,
    knockbackY: -4.5,
    spawnForward: 42,
    channelForward: 40,
    channelUp: -10,
    rotationSpeed: 0.18,
  },
  chargedUppercut: {
    // Nara range som ett vanligt slag, men en aning bredare for att den stora
    // uppercut-rorelsen ska kannas rattvis vid kanten av figuren.
    reach: 54,
    hitH: 54,
    damageMin: 20,
    damageMax: 35,
    // 150 % av den ursprungliga uppercut-kraften. Med gravitation 0.68 blir
    // lyftet cirka 165 px, alltsa klart hogre an den ursprungliga 1,5 ganger
    // figurens 44 px hoga kollisionskropp.
    launchVelocity: -16,
    platformStunMs: 3200,
    // Skyddsnat ifall offret kastas ut fran kartan; normalt slapps laset direkt
    // nar de landar, sa hela luftfarden ar alltid hjalplos.
    launchWindowMs: 2500,
  },
  charge: { speed: 14.5, durationMs: 430, damage: 28, knockbackX: 11, knockbackY: -6 },
  shieldCharge: {
    speed: 7,
    durationMs: 720,
    range: 300,
    damageMin: 25,
    damageMax: 35,
    stunMs: 2500,
    hitW: 58,
    hitH: 52,
    knockbackX: 6.5,
    knockbackY: -2.5,
  },
  axeThrow: {
    speed: 18,
    lifeMs: 1100,
    maxRange: 650,
    w: 42,
    h: 32,
    damageMin: 25,
    damageMax: 35,
    knockbackX: 8.5,
    knockbackY: -4.5,
    spawnForward: 32,
    rotationSpeed: 0.45,
  },
  slam: { fallSpeed: 26, radius: 130, damage: 34, knockbackX: 10, knockbackY: -9 },
  mushrooms: {
    durationMs: 12000,
    dealtMul: 1.3,
    takenMul: 1.3,
    scale: 1.1,
    tint: 'rgba(255, 38, 24, 0.42)',
    glow: 'rgba(255, 60, 40,',
    pulseMs: 900,
    warnMs: 3000,
    warnBlinkMs: 220,
  },
  // Harpunen kastas som en projektil (samma system som yxan) och far kroken att
  // sitta forst nar den traffar. Den ar med flit LANGSAMMARE an yxan (18) sa att
  // den gar att hinna undan - skruva speed/maxRange for att andra hur dodgebar
  // den ar, w/h for traffytan. Traffar den: ingen knuff (knockback 0), i stallet
  // slapas offret in enligt reel-vardena nedan.
  lasso: {
    speed: 11, // px/tick - lagre = latare att undvika
    maxRange: 520, // hur langt harpunen nar innan den faller
    lifeMs: 1400,
    w: 40, // traffytans bredd
    h: 26, // traffytans hojd
    spawnForward: 30,
    knockbackX: 0, // ingen knuff - reprisen ager farten nar kroken sitter
    knockbackY: 0,
    rotationSpeed: 0, // harpunen snurrar inte, den pekar dit den flyger
    damageMin: 8,
    damageMax: 14,
    // Indragningen nar kroken sitter i offret:
    reelSpeed: 10, // farten offret slapas in med
    releaseDist: 46, // slapps nar offret ar sa har nara (px, mitt till mitt)
    pullerMoveMul: 0.5, // Viking springer med halva farten medan han drar nagon
    durationMs: 900, // fornyas medan offret dras; skydd vid avbruten uppdatering
  },
  iceSpikes: {
    range: 450,
    // En spik far skjutas upp om den har ens lite stod inom den har bredden.
    groundProbeHalfWidth: 10,
    groundLevelTolerance: 2,
    hitHeight: 110,
    groundTolerance: 18,
    damageMin: 20,
    damageMax: 45,
    knockbackX: 0,
    knockbackY: -13.0,
    slowMul: 0.35,
    slowMs: 5000,
    count: 8,
    stepMs: 70,
    riseMs: 140,
    holdMs: 500,
    retractStepMs: 35,
    retractMs: 180,
    minHeight: 29,
    maxHeight: 86,
  },
  kaida: {
    actionLockMs: 20,
    sweepPadding: 8,
    dashRecoveryMs: 140,
    crescentCut: {
      durationMs: 240, frameMs: 80,
      spawnForward: 25, speed: 14, lifeMs: 900, maxRange: 360,
      w: 22, h: 28, damageMin: 12, damageMax: 20,
      knockbackX: 3, knockbackY: -1,
    },
    deflect: {
      durationMs: 770, windupMs: 80, parryMs: 420, recoveryMs: 160,
      counterRange: 90, stunMs: 180, damageMin: 10, damageMax: 16,
      knockbackX: 3, knockbackY: -1,
      blockableCauses: ['melee', 'axeThrow', 'lasso', 'harpoon', 'shieldCharge', 'sunFire', 'crescentCut', 'katanaCut', 'scabbardStrike'],
    },
    windStep: {
      durationMs: 300, range: 190, speed: 14, windupMs: 50,
      damageMin: 8, damageMax: 12, knockbackX: 2, knockbackY: -2,
    },
    fallingStar: {
      durationMs: 1800, groundJumpVelocity: -9, airJumpVelocity: -3,
      anticipationMs: 90, windupMs: 180, speed: 8, fallSpeed: 16,
      damageMin: 18, damageMax: 28, fallBonusPerPx: 12,
      knockbackX: 2, knockbackY: 7,
      landingRadius: 70, landingDamageMin: 6, landingDamageMax: 10,
      landingKnockbackX: 2, landingKnockbackY: -1, recoveryMs: 240,
    },
    silentHorizon: {
      durationMs: 1450, range: 460, speed: 38,
      prepareMs: 900, preparePoseMs: 180, releasePoseMs: 40,
      damageMin: 45, damageMax: 60, knockbackX: 14, knockbackY: -2,
      interruptedCooldownMs: 15000,
    },
  },
  diora: {
    linkRange: 280,
    lifeSerumHeal: 50,
    barrierHp: 30,
    barrierMs: 5000,
    tonicMs: 5000,
    tonicMul: 1.1,
    ampouleRadius: 105,
    ampouleDamage: 18,
    ampouleFriendlyBarrier: 18,
    panaceaDurationMs: 5000,
    panaceaOrbTimes: [500, 1800, 3100, 4400],
    panaceaOrbTravelMs: 430,
    panaceaHeal: 30,
    panaceaDamage: 21,
    // Measured from the ornamental head of the horizontal staff in the two
    // Panacea channel frames. The horizontal offset follows Diora's facing.
    panaceaStaffTipForward: 32,
    panaceaStaffTipAboveFeet: 42,
  },
};

export const MAP = {
  platforms: [
    { x: 0, y: 793, w: 1600, h: 107, ground: true },
    { x: 0, y: 630, w: 96, h: 18 },
    { x: 164, y: 688, w: 92, h: 18 },
    { x: 0, y: 478, w: 208, h: 18 },
    { x: 286, y: 455, w: 174, h: 18 },
    { x: 0, y: 383, w: 790, h: 18 },
    { x: 676, y: 607, w: 120, h: 16 },
    { x: 680, y: 152, w: 252, h: 18 },
    { x: 1030, y: 311, w: 570, h: 20 },
    { x: 1376, y: 478, w: 224, h: 18 },
    { x: 1052, y: 573, w: 166, h: 16 },
    { x: 1360, y: 651, w: 118, h: 16 },
    { x: 1522, y: 651, w: 70, h: 14 },
  ],
  spawns: {
    cleo: [
      { x: 90, y: 749 },
      { x: 205, y: 644 },
      { x: 75, y: 434 },
      { x: 230, y: 339 },
    ],
    viking: [
      { x: 1460, y: 749 },
      { x: 1400, y: 607 },
      { x: 1450, y: 434 },
      { x: 1240, y: 267 },
    ],
  },
};

// theme styr vilken levande bakgrund klienten ritar ovanpa arenabilden - se
// render.js. Kartor utan asset lanar fjordens bild, darav theme: 'nordic' pa dem.
//
// thumb ar den lilla forhandsbilden i kartrostningen. Utan den skulle lobbyn
// ladda alla arenabilder i full storlek (~2,5 MB styck) for att visa dem i en
// ruta pa nagra hundra pixlar. Byggs med `npm run thumbs`.
export const MAPS = [
  {
    id: 'fjord',
    name: 'Frozen Fjord',
    asset: '/assets/arena_nordic.png',
    thumb: '/assets/thumbs/fjord.jpg?v=2',
    theme: 'nordic',
    layout: 'classic',
  },
  {
    id: 'deep_forest',
    name: 'Deep Forest',
    asset: '/assets/arena_deep_forest.png',
    thumb: '/assets/thumbs/deep_forest.jpg?v=2',
    theme: 'forest',
    layout: 'deepForest',
    soundtrack: {
      id: 'deepForestFireflyGrove',
      url: '/assets/audio/soundtracks/Firefly Grove.mp3',
      volume: 0.58,
      fadeInMs: 900,
      fadeOutMs: 700,
      resume: true,
    },
  },
  {
    id: 'ivory_city',
    name: 'Ivory city',
    asset: '/assets/arena_ivory_city.png',
    thumb: '/assets/thumbs/ivory_city.jpg?v=2',
    theme: 'ivoryCity',
    layout: 'ivoryCity',
  },
  {
    id: 'arena_01',
    name: 'Nile Delta',
    asset: '/assets/arena_01.png',
    thumb: '/assets/thumbs/arena_01.jpg?v=2',
    theme: 'plain',
    layout: 'classic',
  },
  {
    id: 'sakura_bridge',
    name: 'Sakura Bridge',
    asset: '/assets/japan_sakura_background.png',
    thumb: '/assets/thumbs/sakura_bridge.jpg?v=2',
    theme: 'sakura',
    layout: 'sakuraBridge',
  },
];

export const POWERUP = {
  heal: 45,
  spawnIntervalMs: 25000,
  lifetimeMs: 40000,
  maxActive: 6,
  firstSpawnMs: 5000,
  w: 46,
  h: 46,
  hover: 42,
  bobAmp: 7,
  bobMs: 1400,
  buffMs: 2500,
  buffScale: 0.15,
};

export const POWERUP_KINDS = {
  pizza: { id: 'pizza', sprite: '/assets/pizza.png', ring: '#ffd166' },
  kebab: { id: 'kebab', sprite: '/assets/kebab.png', ring: '#ff9f43' },
  cola: { id: 'cola', sprite: '/assets/cola.png', ring: '#ff4d4d' },
  chili: { id: 'chili', sprite: '/assets/chili.png', ring: '#ff5b26' },
};

export const POWERUP_KIND_IDS = ['pizza', 'kebab', 'cola', 'chili'];

export const COLA_BUFF = {
  mul: 1.4,
  durationMs: 10000,
  blinkMs: 260,
};

export const CHILI_BUFF = {
  totalDamage: 55,
  durationMs: 6000,
  tickMs: 1000,
  tickCount: 6,
  blinkMs: 150,
};

export const DAMAGE_BUFF = {
  mul: 1.15,
  durationMs: 15000,
  blinkMs: 440,
  warnMs: 3000,
  warnBlinkMs: 190,
  minAlpha: 0.55,
};

// Ursinne (ENRAGED): landar man dodsstoten med en combo-finisher gar man in i
// raseri och delar ut mer skada en kort stund. En GLOBAL buff - den galler
// bada lagen och sitter inte pa nagon formaga, precis som kebaben. Den raknas
// in i damage() och staplas multiplikativt med kebaben och berserken.
// Forsvinner nar man dor, och en ny combo-dodsstot laddar om tiden.
export const ENRAGE = {
  mul: 1.5, // +50 % utdelad skada
  durationMs: 5000, // i 5 sekunder
  // Figuren blinkar rasande sa lange buffen varar, snabbare de sista sekunderna
  // sa att man ser att den haller pa att ta slut - samma monster som kebaben.
  blinkMs: 320,
  warnMs: 1500,
  warnBlinkMs: 150,
  minAlpha: 0.5,
  color: '#ff4d2d', // eldrott, skilt fran kebabens orange och berserkens rott
  spark: '#ffd166', // guldgnistor, samma ton som combons finisher
  glow: 'rgba(255, 77, 45,', // aura runt figuren, avslutas med " <alpha>)" i render
  pulseMs: 520, // argt pulserande aura
};

export const POWERUP_SPAWNS = [
  { x: 800, y: 751 },
  { x: 210, y: 646 },
  { x: 1419, y: 609 },
  { x: 736, y: 565 },
  { x: 136, y: 436 },
  { x: 1494, y: 436 },
  { x: 490, y: 341 },
  { x: 1175, y: 531 },
  { x: 814, y: 110 },
];

export const DEEP_FOREST_MAP = {
  platforms: [
    { x: 0, y: 780, w: 1600, h: 120, ground: true },
    { x: 0, y: 684, w: 435, h: 22 },
    { x: 1160, y: 684, w: 440, h: 22 },
    { x: 350, y: 560, w: 860, h: 24 },
    { x: 500, y: 465, w: 122, h: 18 },
    { x: 990, y: 465, w: 122, h: 18 },
    { x: 670, y: 394, w: 265, h: 18 },
    { x: 120, y: 272, w: 350, h: 22 },
    { x: 1135, y: 280, w: 360, h: 22 },
    { x: 548, y: 154, w: 505, h: 20 },
  ],
  spawns: {
    cleo: [
      { x: 90, y: 736 },
      { x: 120, y: 640 },
      { x: 245, y: 228 },
      { x: 645, y: 110 },
    ],
    viking: [
      { x: 1460, y: 736 },
      { x: 1360, y: 640 },
      { x: 1250, y: 236 },
      { x: 905, y: 110 },
    ],
  },
};

export const DEEP_FOREST_POWERUP_SPAWNS = [
  { x: 800, y: 738 },
  { x: 220, y: 642 },
  { x: 1375, y: 642 },
  { x: 800, y: 518 },
  { x: 560, y: 423 },
  { x: 1050, y: 423 },
  { x: 800, y: 352 },
  { x: 300, y: 230 },
  { x: 1320, y: 238 },
  { x: 800, y: 112 },
];

// Ivory city: stadens nedersta ringar, byggda som en trappa fran bada sidor
// upp mot citadellet i mitten. Till skillnad fran de andra kartorna ar den helt
// SPEGELSYMMETRISK kring x = 800 - staden ar en belagringsplats, ingen sida ska
// ha battre lage. Lagg till en plattform pa ena sidan och du maste lagga
// spegelbilden pa den andra (x_spegel = 1600 - x - w).
//
// Hojderna ar satta mot hoppet: jumpVel 16.5 och gravity 0.68 ger ~200 px, sa
// varje steg ligger pa 80-170 px. Vagen upp gar via flankerna, och den sista
// avsatsen (tornet, y 234) nas BARA fran citadellterrassen rakt under - den ar
// menad som en omstridd hojd, inte ett gomstalle.
export const IVORY_CITY_MAP = {
  platforms: [
    { x: 0, y: 786, w: 1600, h: 114, ground: true }, // Pelennor-slatten
    { x: 352, y: 700, w: 150, h: 18 }, // laga steg in mot porten
    { x: 1098, y: 700, w: 150, h: 18 },
    { x: 0, y: 672, w: 250, h: 20 }, // yttre bastioner vid spawnarna
    { x: 1350, y: 672, w: 250, h: 20 },
    { x: 660, y: 620, w: 280, h: 18 }, // bron over Stora porten
    { x: 250, y: 576, w: 330, h: 22 }, // ringmurarna
    { x: 1020, y: 576, w: 330, h: 22 },
    { x: 0, y: 466, w: 210, h: 20 }, // ovre flanker
    { x: 1390, y: 466, w: 210, h: 20 },
    { x: 430, y: 452, w: 150, h: 18 }, // trappsteg upp mot citadellet
    { x: 1020, y: 452, w: 150, h: 18 },
    { x: 620, y: 400, w: 360, h: 22 }, // citadellterrassen
    { x: 236, y: 318, w: 180, h: 18 }, // hoga utkiksposter
    { x: 1184, y: 318, w: 180, h: 18 },
    { x: 700, y: 234, w: 200, h: 18 }, // toppen av Vita tornet
  ],
  spawns: {
    cleo: [
      { x: 96, y: 742 },
      { x: 60, y: 628 },
      { x: 320, y: 532 },
      { x: 70, y: 422 },
    ],
    viking: [
      { x: 1474, y: 742 },
      { x: 1510, y: 628 },
      { x: 1250, y: 532 },
      { x: 1500, y: 422 },
    ],
  },
};

export const IVORY_CITY_POWERUP_SPAWNS = [
  { x: 800, y: 744 },
  { x: 125, y: 630 },
  { x: 1475, y: 630 },
  { x: 800, y: 578 },
  { x: 330, y: 534 },
  { x: 1270, y: 534 },
  { x: 505, y: 410 },
  { x: 1095, y: 410 },
  { x: 800, y: 358 },
  { x: 326, y: 276 },
  { x: 1274, y: 276 },
  { x: 800, y: 192 }, // toppen - vard att slass om
];

// En bred arena med en enda passage mellan halvorna. Sidoplattformarna slutar
// fore ravinen; bron ar den enda kollisionsytan som korsar mitten.
export const SAKURA_BRIDGE_MAP = {
  world: { w: 3200, h: 1100 },
  camera: true,
  platforms: [
    { x: 0, y: 820, w: 1350, h: 280, ground: true },
    { x: 1350, y: 820, w: 500, h: 20, ground: true, bridge: true, archRise: 25 },
    { x: 1850, y: 820, w: 1350, h: 280, ground: true },
    { x: 160, y: 680, w: 260, h: 18 },
    { x: 485, y: 560, w: 270, h: 18 },
    { x: 820, y: 670, w: 280, h: 18 },
    { x: 1050, y: 545, w: 260, h: 18 },
    { x: 2780, y: 680, w: 260, h: 18 },
    { x: 2445, y: 560, w: 270, h: 18 },
    { x: 2100, y: 670, w: 280, h: 18 },
    { x: 1890, y: 545, w: 260, h: 18 },
  ],
  spawns: {
    cleo: [
      { x: 130, y: 776 },
      { x: 640, y: 776 },
      { x: 225, y: 636 },
      { x: 550, y: 516 },
    ],
    viking: [
      { x: 3040, y: 776 },
      { x: 2530, y: 776 },
      { x: 2945, y: 636 },
      { x: 2620, y: 516 },
    ],
  },
  powerupSpawns: [
    { x: 250, y: 638 },
    { x: 620, y: 518 },
    { x: 960, y: 628 },
    { x: 1600, y: 754 },
    { x: 2240, y: 628 },
    { x: 2580, y: 518 },
    { x: 2950, y: 638 },
  ],
  terrain: [
    { asset: '/assets/japan/ground.png', x: -40, y: 665, w: 1420, h: 330 },
    { asset: '/assets/japan/ground.png', x: 1820, y: 665, w: 1420, h: 330, flipX: true },
    { asset: '/assets/japan/bridge.png', x: 1295, y: 795, w: 610, h: 55 },
    { asset: '/assets/japan/platform.png', x: 160, y: 672, w: 260, h: 38 },
    { asset: '/assets/japan/platform.png', x: 485, y: 552, w: 270, h: 39 },
    { asset: '/assets/japan/platform.png', x: 820, y: 662, w: 280, h: 40 },
    { asset: '/assets/japan/platform.png', x: 1050, y: 537, w: 260, h: 38 },
    { asset: '/assets/japan/platform.png', x: 2780, y: 672, w: 260, h: 38, flipX: true },
    { asset: '/assets/japan/platform.png', x: 2445, y: 552, w: 270, h: 39, flipX: true },
    { asset: '/assets/japan/platform.png', x: 2100, y: 662, w: 280, h: 40, flipX: true },
    { asset: '/assets/japan/platform.png', x: 1890, y: 537, w: 260, h: 38, flipX: true },
  ],
};

export function platformSurfaceY(platform, centerX) {
  if (!platform.archRise) return platform.y;
  const t = Math.max(0, Math.min(1, (centerX - platform.x) / platform.w));
  return platform.y - platform.archRise * 4 * t * (1 - t);
}

export const MAP_LAYOUTS = {
  classic: {
    platforms: MAP.platforms,
    spawns: MAP.spawns,
    powerupSpawns: POWERUP_SPAWNS,
  },
  deepForest: {
    platforms: DEEP_FOREST_MAP.platforms,
    spawns: DEEP_FOREST_MAP.spawns,
    powerupSpawns: DEEP_FOREST_POWERUP_SPAWNS,
  },
  ivoryCity: {
    platforms: IVORY_CITY_MAP.platforms,
    spawns: IVORY_CITY_MAP.spawns,
    powerupSpawns: IVORY_CITY_POWERUP_SPAWNS,
  },
  sakuraBridge: SAKURA_BRIDGE_MAP,
};

export function mapConfigFor(mapId) {
  return MAPS.find((map) => map.id === mapId) ?? MAPS[0];
}

export function mapSoundtrackFor(mapId) {
  return mapConfigFor(mapId)?.soundtrack ?? null;
}

export function mapThemeFor(mapId) {
  return mapConfigFor(mapId)?.theme ?? 'plain';
}

export function mapLayoutFor(mapId) {
  const layoutId = mapConfigFor(mapId)?.layout ?? 'classic';
  return MAP_LAYOUTS[layoutId] ?? MAP_LAYOUTS.classic;
}

export const NAME_MAX = 14;

export const SPRITE_ANIM = {
  attackFrameMs: 80,
  runFrameMs: 85,
  runMinSpeed: 0.35,
};
