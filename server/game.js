import {
  WORLD,
  PLAYER,
  MELEE,
  ABILITIES,
  ACTION_SLOTS,
  ABILITY_SLOTS,
  ABILITY_TUNING,
  MELEE_SLOTS,
  GAME_MODES,
  BATTLE_TEAM_IDS,
  TEAM_IDS,
  INTERP_MS,
  LAGCOMP,
  POWERUP,
  POWERUP_SPAWNS,
  POWERUP_KIND_IDS,
  mapLayoutFor,
  DAMAGE_BUFF,
  COLA_BUFF,
  CHILI_BUFF,
  ENRAGE,
  BACKSTAB,
  CRIT,
  COMBO,
  COMBO_MAX_LEN,
  PERFORMANCE_TEST,
  TRAINING,
} from '../shared/constants.js';
import { extrapolatePlayer, samplePlayer, validView } from '../shared/netcode.js';
import { useKaida, updateKaida, parryKaida } from './kaida.js';
import { useDiora, updateDiora, updateDioraImpacts } from './diora.js';

let nextId = 1;
let nextGameId = 1;
const baseCooldowns = () => Object.fromEntries(ACTION_SLOTS.map((slot) => [slot, 0]));
const LOW_HP_FRAC = 0.25;
const QUICK_DAMAGE_MS = 5000;
const RECENT_HIT_MS = 5000;
const HARPOON_SETUP_MS = 5000;
const LONG_RANGE_FRAC = 0.8;
const FULL_CHARGE_FRAC = 0.9;

const freshMatchStats = () => ({
  kills: 0,
  deaths: 0,
  hits: 0,
  critHits: 0,
  backstabHits: 0,
  damageDealt: 0,
  damageTaken: 0,
  powerups: 0,
  abilityUses: {},
  comboFinishers: 0,
  firstDamageAt: 0,
  quickDamageHits: 0,
});

export class Game {
  // clock och rng gar att byta ut i tester sa att tiden kan stegas exakt och
  // kritiska traffar kan tvingas fram eller stangas av.
  constructor({ clock = () => Date.now(), rng = Math.random, layout = mapLayoutFor(), mapId = null, abilityCooldownCap = 0, gameMode = GAME_MODES.teamBattle } = {}) {
    this.now = clock;
    this.gameId = nextGameId++;
    this.snapshotSeq = 0;
    this.viewHistory = new Map();
    this.rng = rng;
    this.layout = layout;
    this.mapId = mapId;
    this.gameMode = gameMode === GAME_MODES.freeForAll ? GAME_MODES.freeForAll : GAME_MODES.teamBattle;
    // Traningslaget kapar langa cooldowns. 0 = inget tak, spelet som vanligt.
    this.abilityCooldownCap = Math.max(0, Number(abilityCooldownCap) || 0);
    this.startedAt = this.now();
    this.powerupSpawns = layout.powerupSpawns ?? POWERUP_SPAWNS;
    this.players = new Map();
    // Unlike players, this list keeps fighters who disconnect before the
    // result screen so their contribution can still be considered for MVP.
    this.roundPlayers = [];
    this.tick = 0;
    this.score = { cleo: 0, viking: 0 };
    this.fx = []; // visuella effekter, toms vid varje broadcast
    this.feed = []; // kill-handelser, toms vid varje broadcast
    this.events = []; // rena statistikhandelser, toms vid varje broadcast
    this.powerups = []; // powerups pa kartan just nu: { id, kind, spawn, x, y, expiresAt }
    this.projectiles = []; // kastade vapen: { id, ownerId, team, x, y, vx, vy, born }
    this.iceSpikeWaves = []; // aktiva Ice spikes-vagor; varje spik traffar nar den skjuter upp
    this.dioraPanaceaImpacts = []; // avfyrade klot som delar ut effekt vid visuell traff
    this.nextPowerupId = 1;
    this.nextProjectileId = 1;
    this.nextPowerupAt = this.now() + POWERUP.firstSpawnMs;
    this.firstKillDone = false;
  }

  reset() {
    this.gameId = nextGameId++;
    this.snapshotSeq = 0;
    this.viewHistory.clear();
    this.players.clear();
    this.roundPlayers = [];
    this.tick = 0;
    this.score = { cleo: 0, viking: 0 };
    this.fx = [];
    this.feed = [];
    this.events = [];
    this.powerups = [];
    this.projectiles = [];
    this.iceSpikeWaves = [];
    this.dioraPanaceaImpacts = [];
    this.nextPowerupId = 1;
    this.nextProjectileId = 1;
    this.nextPowerupAt = this.now() + POWERUP.firstSpawnMs;
    this.startedAt = this.now();
    this.firstKillDone = false;
  }

  markStarted(t = this.now()) {
    this.startedAt = t;
  }

  // ---------------------------------------------------------------- spelare

  isEnemy(source, target) {
    if (!source || !target || source.id === target.id) return false;
    return this.gameMode === GAME_MODES.freeForAll || source.battleTeam !== target.battleTeam;
  }

  canHit(ownerId, ownerTeam, target) {
    if (!target || target.id === ownerId) return false;
    const owner = this.players.get(ownerId);
    const ownerBattleTeam = owner?.battleTeam ?? ownerTeam;
    return this.gameMode === GAME_MODES.freeForAll || target.battleTeam !== ownerBattleTeam;
  }

  addPlayer(name, team, identity = {}) {
    const id = nextId++;
    const p = {
      id,
      name,
      clientId: identity.clientId ?? null,
      profileId: identity.profileId ?? 0,
      team,
      battleTeam: BATTLE_TEAM_IDS.includes(identity.battleTeam)
        ? identity.battleTeam
        : BATTLE_TEAM_IDS.includes(team) ? team : this.suggestTeam(),
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: false,
      nextJumpAt: 0,
      dropThroughPlatform: null,
      dropThroughUntil: 0,
      hp: PLAYER.maxHp,
      dead: false,
      respawnAt: 0,
      kills: 0,
      deaths: 0,
      input: { left: false, right: false },
      cd: baseCooldowns(), // absoluta tidsstamplar (ms) nar formagan ar redo
      windStepRecharges: [], // en sluttid per anvand charge
      swingUntil: 0, // bara for grafiken - sager att en attack pagar
      swing: null, // slag i luften: { resolveAt, viewTime, box }
      halfRtt: 0, // halva rundtursstiden, matt med WebSocket-ping
      history: [], // { t, x, y } bakat i tiden, for traffkontrollen
      dashUntil: 0,
      chargeUntil: 0,
      chargeHits: null,
      chargeType: null,
      slamming: false,
      // Satt endast av Charged uppercut. Medan offret skjuts upp kan det sla i
      // undersidan av en plattform och bli stunnat.
      uppercutLaunchUntil: 0,
      uppercutLaunchedBy: 0,
      stunnedUntil: 0,
      stunnedBy: 0,
      stunnedCause: '',
      pulledUntil: 0, // slapas in av en harpun sa lange detta ligger i framtiden
      pulledBy: 0, // id pa vikingen som drar - reprisen siktar mot honom
      lastHarpoonedBy: 0,
      lastHarpoonedAt: 0,
      invulnUntil: 0,
      shieldCharges: 0,
      shieldSetBlocks: 0,
      shieldUntil: 0,
      channel: null, // pagaende hold-to-release-formaga, t.ex. Cleos Sun fire
      dmgBuffUntil: 0, // kebab-buffen: skadan multipliceras sa lange den varar
      colaUntil: 0, // Cola: +40 % rorelsefart under en kort stund
      chiliArmed: false, // Chili: nasta traffande attack tander motstandaren
      burn: null, // { until, nextTick, tick, totalDamage, source }
      berserkUntil: 0, // flugsvampen: mer utdelad OCH mer mottagen skada
      rageUntil: 0, // combo-ursinnet: en combo-dodsstot ger mer utdelad skada
      iceSlowUntil: 0, // Ice spikes: 25 % lagre rorelsefart sa lange tiden ar kvar
      dioraTargetId: 0,
      dioraLink: 'none',
      dioraShieldHp: 0,
      dioraShieldUntil: 0,
      dioraBuffUntil: 0,
      dioraStoredPowerup: '',
      dioraChannel: null,
      lastHitBy: 0,
      lastHitAt: 0,
      comboSeq: [], // melee-platser som traffat i rad, senaste sist
      comboAt: 0, // nar den senaste traffen i kedjan landade
      bot: false, // serverstyrd traningsdocka eller prestandabot
      botMode: 'patrol',
      nextBotActionAt: 0,
      nextBotAbilityAt: 0,
      botAbilityIndex: 0,
      botChannelReleaseAt: 0,
      patrol: null, // { minX, maxX, dir } - bandet boten gar fram och tillbaka i
      speedMul: 1, // permanent fartfaktor - traningsdockan gar i halvfart
      stats: freshMatchStats(),
    };
    p.facing = p.battleTeam === 'viking' ? -1 : 1;
    this.spawn(p);
    this.players.set(id, p);
    this.roundPlayers.push(p);
    return p;
  }

  removePlayer(id) {
    this.players.delete(id);
    this.projectiles = this.projectiles.filter((pr) => pr.ownerId !== id);
    this.iceSpikeWaves = this.iceSpikeWaves.filter((wave) => wave.ownerId !== id);
  }

  /** Cooldownen som faktiskt galler - traningslaget kapar de langa. */
  abilityCooldown(ability) {
    if (!this.abilityCooldownCap) return ability.cooldown;
    return Math.min(ability.cooldown, this.abilityCooldownCap);
  }

  /**
   * Traningsdockan. Den slass aldrig tillbaka - servern satter bara gangriktning
   * varje tick sa att den vandrar fram och tillbaka i mitten av kartan.
   */
  addBot(team, { widthFrac = TRAINING.patrolWidthFrac, combat = false, stationary = false, index = 0, battleTeam = null, name = null } = {}) {
    name ??= combat ? `Perf Bot ${index + 1}` : stationary ? 'Friendly dummy' : TRAINING_BOT_NAME;
    const p = this.addPlayer(name, team, { clientId: null, profileId: 0, battleTeam });
    p.bot = true;
    p.botMode = combat ? 'combat' : stationary ? 'stationary' : 'patrol';
    p.nextBotActionAt = this.now() + this.botAttackDelay();
    p.nextBotAbilityAt = this.now() + this.botAbilityDelay() + (index % 6) * 180;
    p.botAbilityIndex = index;
    p.patrol = stationary ? null : patrolBand(widthFrac);
    p.speedMul = stationary ? 0 : combat ? 1 : TRAINING.botSpeedMul;
    // Boten borjar mitt i bandet i stallet for pa lagets spawn, sa att den
    // syns direkt dar man ska ova.
    if (p.patrol) p.x = (p.patrol.minX + p.patrol.maxX) / 2;
    p.history.length = 0;
    return p;
  }

  /** Gar mot bandets kant, vander, och gor ingenting annat. */
  driveBot(p, t) {
    if (p.botMode === 'combat') {
      this.driveCombatBot(p, t);
      return;
    }
    if (p.botMode === 'stationary') {
      p.input.left = false;
      p.input.right = false;
      return;
    }
    if (!p.patrol) return;
    if (t < p.stunnedUntil || t < p.pulledUntil) {
      p.input.left = false;
      p.input.right = false;
      return;
    }
    if (p.x <= p.patrol.minX) p.patrol.dir = 1;
    else if (p.x >= p.patrol.maxX) p.patrol.dir = -1;
    p.input.left = p.patrol.dir < 0;
    p.input.right = p.patrol.dir > 0;
  }

  /** Enkel avsiktligt billig AI: jagar narmaste fiende och slar sporadiskt. */
  driveCombatBot(p, t) {
    if (t < p.stunnedUntil || t < p.pulledUntil || t < p.uppercutLaunchUntil) {
      p.input.left = false;
      p.input.right = false;
      return;
    }

    let target = null;
    let bestDistance = Infinity;
    for (const other of this.players.values()) {
      if (!this.isEnemy(p, other) || other.dead) continue;
      const distance = Math.hypot(other.x - p.x, other.y - p.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        target = other;
      }
    }
    if (!target) {
      p.input.left = false;
      p.input.right = false;
      return;
    }

    const dx = target.x - p.x;
    const closeEnough = Math.abs(dx) <= PERFORMANCE_TEST.engageDistance;
    p.facing = dx < 0 ? -1 : 1;
    p.input.left = !closeEnough && dx < 0;
    p.input.right = !closeEnough && dx > 0;

    // Sun fire ar en hold/release-formaga. Lat AI:n kanalisera olika lange sa
    // bade den levande laddningseffekten och projektilvarianterna belastas.
    if (p.channel?.id === 'sunFire') {
      if (t >= p.botChannelReleaseAt) this.releaseAction(p, p.channel.slot);
    } else if (t >= p.nextBotAbilityAt) {
      this.useNextBotAbility(p, t);
    }

    // Hopp gor att bottarna sprider sig over plattformarna i stallet for att
    // alltid bilda en enda klump pa marken.
    if (p.onGround && (target.y < p.y - PLAYER.h || this.rng() < 0.003)) this.action(p, 'jump');

    if (!p.channel && closeEnough && Math.abs(target.y - p.y) <= PLAYER.h * 1.35 && t >= p.nextBotActionAt) {
      this.action(p, this.rng() < 0.5 ? MELEE_SLOTS[0] : MELEE_SLOTS[1]);
      p.nextBotActionAt = t + this.botAttackDelay();
    }
  }

  /** Roterar genom lagets formagor sa att aven dyra effekter alltid provas. */
  useNextBotAbility(p, t) {
    const slots = Object.keys(ABILITIES[p.team] ?? {});
    if (!slots.length) return false;

    for (let offset = 0; offset < slots.length; offset++) {
      const index = (p.botAbilityIndex + offset) % slots.length;
      const slot = slots[index];
      if (t < p.cd[slot]) continue;

      const ability = ABILITIES[p.team][slot];
      const usesBefore = p.stats.abilityUses[ability.id] ?? 0;
      this.action(p, slot);
      const used = (p.stats.abilityUses[ability.id] ?? 0) > usesBefore;
      if (!used) continue;

      p.botAbilityIndex = (index + 1) % slots.length;
      p.nextBotAbilityAt = t + this.botAbilityDelay();
      if (p.channel?.id === 'sunFire') {
        const range = PERFORMANCE_TEST.sunFireChargeMaxMs - PERFORMANCE_TEST.sunFireChargeMinMs;
        p.botChannelReleaseAt = t + PERFORMANCE_TEST.sunFireChargeMinMs + this.rng() * range;
      }
      return true;
    }

    // Alla slots ar pa cooldown. Prova snart igen utan att spinna varje tick.
    p.nextBotAbilityAt = t + 250;
    return false;
  }

  botAttackDelay() {
    const range = PERFORMANCE_TEST.attackDelayMaxMs - PERFORMANCE_TEST.attackDelayMinMs;
    return PERFORMANCE_TEST.attackDelayMinMs + this.rng() * range;
  }

  botAbilityDelay() {
    const range = PERFORMANCE_TEST.abilityDelayMaxMs - PERFORMANCE_TEST.abilityDelayMinMs;
    return PERFORMANCE_TEST.abilityDelayMinMs + this.rng() * range;
  }

  stat(kind, data = {}) {
    this.events.push({ k: kind, t: this.now(), ...data });
  }

  playerRef(p) {
    return {
      playerId: p?.id ?? 0,
      profileId: p?.profileId ?? 0,
      team: p?.team ?? null,
      battleTeam: p?.battleTeam ?? null,
      name: p?.name ?? '',
    };
  }

  noteAbilityUse(p, abilityId, t, extra = {}) {
    p.stats.abilityUses[abilityId] = (p.stats.abilityUses[abilityId] ?? 0) + 1;
    this.stat('ability_use', {
      player: this.playerRef(p),
      abilityId,
      slot: extra.slot ?? null,
      hpBefore: Math.round(extra.hpBefore ?? p.hp),
      lowHp: (extra.hpBefore ?? p.hp) <= PLAYER.maxHp * LOW_HP_FRAC,
      ...extra,
    });
  }

  /** Valjer den spawnpunkt som ligger langst fran narmaste fiende. */
  spawn(p) {
    const points = this.gameMode === GAME_MODES.freeForAll
      ? [...(this.layout.spawns.cleo ?? []), ...(this.layout.spawns.viking ?? [])]
      : (this.layout.spawns[p.battleTeam] ?? this.layout.spawns.cleo);
    const enemies = [...this.players.values()].filter((o) => this.isEnemy(p, o) && !o.dead);
    if (!enemies.length) {
      this.resetPlayerAt(p, points[0]);
      return;
    }

    let best = points[0];
    let bestScore = -Infinity;
    for (const pt of points) {
      let nearest = Infinity;
      for (const e of enemies) nearest = Math.min(nearest, Math.hypot(e.x - pt.x, e.y - pt.y));
      if (nearest > bestScore) {
        bestScore = nearest;
        best = pt;
      }
    }
    this.resetPlayerAt(p, best);
  }

  resetPlayerAt(p, pt) {
    p.kaida = null;
    p.life = (p.life ?? 0) + 1;
    p.x = pt.x;
    p.y = pt.y;
    p.vx = 0;
    p.vy = 0;
    p.hp = PLAYER.maxHp;
    p.dead = false;
    p.onGround = false;
    p.nextJumpAt = 0;
    p.dropThroughPlatform = null;
    p.dropThroughUntil = 0;
    p.slamming = false;
    p.uppercutLaunchUntil = 0;
    p.uppercutLaunchedBy = 0;
    p.dashUntil = 0;
    p.chargeUntil = 0;
    p.chargeType = null;
    p.chargeHits = null;
    p.stunnedUntil = 0;
    p.stunnedBy = 0;
    p.stunnedCause = '';
    p.pulledUntil = 0; // ett rep som satt i offret slapper nar det respawnar
    p.pulledBy = 0;
    p.lastHarpoonedBy = 0;
    p.lastHarpoonedAt = 0;
    p.shieldCharges = 0;
    p.shieldSetBlocks = 0;
    p.shieldUntil = 0;
    p.channel = null;
    p.swingUntil = 0;
    p.swing = null;
    this.breakCombo(p); // en pagaende kedja overlever inte doden
    // Kebaben overlever inte doden - buffen far erovras pa nytt. Detsamma
    // galler berserken och combo-ursinnet: man vaknar nykter och lugn.
    p.dmgBuffUntil = 0;
    p.colaUntil = 0;
    p.chiliArmed = false;
    p.burn = null;
    p.berserkUntil = 0;
    p.rageUntil = 0;
    p.iceSlowUntil = 0;
    p.dioraTargetId = 0;
    p.dioraLink = 'none';
    p.dioraShieldHp = 0;
    p.dioraShieldUntil = 0;
    p.dioraBuffUntil = 0;
    p.dioraStoredPowerup = '';
    p.dioraChannel = null;
    // Historiken nollstalls: en spawn ar ett hopp i rummet, och att interpolera
    // over det skulle ge traffkontrollen positioner spelaren aldrig varit pa.
    p.history.length = 0;
    p.invulnUntil = this.now() + PLAYER.spawnProtectionMs;
  }

  // ------------------------------------------------------------------ input

  setMove(p, left, right) {
    p.input.left = !!left;
    p.input.right = !!right;
  }

  action(p, kind, view = null, localPlayerIds = [p.id]) {
    if (p.dead) return;
    if (p.dioraChannel && this.now() < p.dioraChannel.until) return;
    if (p.kaida && this.now() < p.kaida.until) return;
    if (kind === 'melee') kind = MELEE_SLOTS[0];
    const t = this.now();
    // Blink och Shield charge ar avsedda som utvagar ur stun. Ovriga actions
    // (och en uppercut-lansering, som inte ar en stun) ar fortfarande lasta.
    const actionAbility = ABILITY_SLOTS.includes(kind) ? ABILITIES[p.team][kind] : null;
    const breaksStun = actionAbility?.id === 'blink' || actionAbility?.id === 'shieldCharge';
    if ((t < p.stunnedUntil && !breaksStun) || t < p.uppercutLaunchUntil) return;
    if (kind === 'jump') {
      if (p.onGround && t >= p.nextJumpAt) {
        p.vy = PLAYER.jumpVel;
        p.onGround = false;
        this.fx.push({ k: 'jump', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h });
      }
      return;
    }
    if (kind === 'drop') {
      this.dropThrough(p, t);
      return;
    }
    if (MELEE_SLOTS.includes(kind)) {
      if (t < p.cd[kind]) return;
      const rendered = view ? this.attackView(p, view, localPlayerIds, t) : null;
      // Invalid/stale views cannot fall back to a different, more favourable hit.
      if (view && !rendered) return;
      for (const slot of MELEE_SLOTS) p.cd[slot] = t + MELEE.cooldown;
      p.swingUntil = t + MELEE.windupMs;

      // Modern clients identify the actual rendered snapshots. Coordinates are
      // reconstructed here, never accepted from the client. The bounded RTT
      // estimate remains only for older clients without view metadata.
      const rewind = Math.min(INTERP_MS + 2 * p.halfRtt, LAGCOMP.maxRewindMs);
      const from = rendered?.self ?? this.positionAt(p, t - Math.min(2 * p.halfRtt, LAGCOMP.maxRewindMs));
      const facing = rendered?.self.f ?? p.facing;
      const box = meleeBox(from.x, from.y, facing);
      p.swing = { resolveAt: t + MELEE.windupMs, viewTime: rendered?.time ?? t - rewind,
        viewPlayers: rendered?.players, facing, box, slot: kind };
      const swingAudio = this.meleeSwingAudioMeta(p, kind, t);

      this.fx.push({
        k: 'swing',
        id: p.id,
        x: from.x + PLAYER.w / 2,
        y: from.y + PLAYER.h / 2,
        f: facing,
        team: p.team,
        slot: kind,
        comboStep: swingAudio.comboStep,
        axeStep: swingAudio.axeStep,
        // Traffytan foljer med sa att felsokningslaget kan rita ut den.
        bx: round(box.x),
        by: round(box.y),
        bw: round(box.w),
        bh: round(box.h),
      });
      return;
    }
    if (ABILITY_SLOTS.includes(kind)) {
      // Alla lag har inte alla rutor - saknas formagan gor tangenten ingenting.
      const ability = ABILITIES[p.team][kind];
      if (!ability) return;
      if (ability.id === 'windStep') {
        p.windStepRecharges = p.windStepRecharges.filter((readyAt) => readyAt > t);
        if (p.windStepRecharges.length >= ability.charges) return;
      } else if (t < p.cd[kind]) return;
      if (ability.id === 'sunFire') {
        if (this.startSunFire(p, kind, t)) this.noteAbilityUse(p, ability.id, t, { slot: kind, phase: 'start' });
        return;
      }
      const used = this.useAbility(p, ability.id, t);
      if (!used) return;
      this.noteAbilityUse(p, ability.id, t, { slot: kind, ...(used === true ? {} : used) });
      if (ability.id === 'windStep') {
        p.windStepRecharges.push(t + this.abilityCooldown(ability));
        p.cd[kind] = p.windStepRecharges.length === ability.charges ? Math.min(...p.windStepRecharges) : 0;
      } else p.cd[kind] = t + this.abilityCooldown(ability);
    }
  }

  releaseAction(p, kind) {
    if (p.dead) return;
    if (!ABILITY_SLOTS.includes(kind)) return;
    const ability = ABILITIES[p.team][kind];
    if (ability?.id !== 'sunFire') return;

    const t = this.now();
    const channel = p.channel;
    if (!channel || channel.id !== 'sunFire' || channel.slot !== kind) return;
    p.channel = null;

    if (t < p.stunnedUntil || t < p.uppercutLaunchUntil) return;
    this.releaseSunFire(p, channel, t);
    p.cd[kind] = t + this.abilityCooldown(ability);
  }

  dropThrough(p, t) {
    if (!p.onGround) return;
    const pl = this.platformAtFeet(p);
    if (!pl || pl.ground) return;

    p.dropThroughPlatform = pl;
    p.dropThroughUntil = t + PLAYER.dropThroughMs;
    p.onGround = false;
    p.vy = Math.max(p.vy, PLAYER.dropThroughVel);
  }

  platformAtFeet(p) {
    const feet = p.y + PLAYER.h;
    for (const pl of this.layout.platforms) {
      if (!this.overlapsPlatformX(p, pl)) continue;
      if (Math.abs(feet - pl.y) <= 1.5) return pl;
    }
    return null;
  }

  overlapsPlatformX(p, pl) {
    return p.x + PLAYER.w > pl.x && p.x < pl.x + pl.w;
  }

  ignoresLandingOn(p, pl, t, prevBottom) {
    if (p.dropThroughPlatform !== pl) return false;
    if (t < p.dropThroughUntil || prevBottom <= pl.y + pl.h + 1) return true;
    this.clearDropThrough(p);
    return false;
  }

  clearDropThroughIfDone(p) {
    const pl = p.dropThroughPlatform;
    if (!pl) return;
    if (!this.overlapsPlatformX(p, pl) || p.y + PLAYER.h > pl.y + pl.h + 1 || p.onGround) this.clearDropThrough(p);
  }

  clearDropThrough(p) {
    p.dropThroughPlatform = null;
    p.dropThroughUntil = 0;
  }

  useAbility(p, id, t) {
    if (p.team === 'kaida') return useKaida(this, p, id, t);
    if (p.team === 'diora') return useDiora(this, p, id, t);
    const cfg = ABILITY_TUNING[id];
    const hpBefore = p.hp;
    switch (id) {
      case 'dash':
        p.vx = p.facing * cfg.speed;
        p.dashUntil = t + cfg.durationMs;
        this.fx.push({ k: 'dash', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, f: p.facing, team: p.team });
        return true;

      case 'heal':
        if (p.hp >= PLAYER.maxHp) return false;
        p.hp = Math.min(PLAYER.maxHp, p.hp + cfg.amount);
        this.fx.push({ k: 'heal', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2 });
        return { hpBefore, hpAfter: p.hp };

      case 'blink':
        this.clearStun(p);
        return this.blink(p, cfg);

      case 'powerShield':
        p.shieldCharges = cfg.charges;
        p.shieldSetBlocks = 0;
        p.shieldUntil = t + cfg.durationMs;
        this.fx.push({ k: 'power_shield', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, team: p.team, c: p.shieldCharges });
        return { charges: p.shieldCharges };

      case 'sandBlast':
        this.sandBlast(p, cfg, t);
        return true;

      case 'chargedUppercut':
        this.chargedUppercut(p, cfg, t);
        return true;

      case 'charge':
        p.vx = p.facing * cfg.speed;
        p.chargeUntil = t + cfg.durationMs;
        p.chargeHits = new Set();
        p.chargeType = 'charge';
        this.fx.push({ k: 'charge', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, f: p.facing, team: p.team });
        return true;

      case 'shieldCharge':
        this.clearStun(p);
        p.vx = p.facing * cfg.speed;
        p.chargeUntil = t + cfg.durationMs;
        p.chargeHits = new Set();
        p.chargeType = 'shield';
        this.fx.push({ k: 'shield_charge', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, f: p.facing, team: p.team });
        return true;

      case 'axeThrow':
        this.throwAxe(p, cfg, t);
        return true;

      case 'mushrooms':
        p.berserkUntil = t + cfg.durationMs;
        this.fx.push({ k: 'mushrooms', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, team: p.team });
        return { durationMs: cfg.durationMs };

      case 'lasso':
        this.lasso(p, cfg, t);
        return true;

      case 'iceSpikes':
        this.iceSpikes(p, cfg, t);
        return true;

      case 'slam':
        if (p.onGround) return false; // maste vara i luften
        p.vy = cfg.fallSpeed;
        p.vx *= 0.3;
        p.slamming = true;
        return true;

      default:
        return false;
    }
  }

  // ------------------------------------------------------------------- loop

  update() {
    const t = this.now();
    this.tick++;

    for (const p of this.players.values()) {
      if (p.dead) {
        if (t >= p.respawnAt) this.spawn(p);
        continue;
      }
      this.expirePowerShield(p, t);
      if (p.bot) this.driveBot(p, t);
      updateDiora(this, p, t);
      updateKaida(this, p, t);
      this.movePlayer(p, t);
      updateKaida(this, p, t, true);
    }

    // Historiken skrivs efter forflyttningen men fore traffkontrollen, sa att
    // bakatspolningen har med sig den har ticken.
    for (const p of this.players.values()) this.recordHistory(p, t);

    for (const p of this.players.values()) {
      if (p.dead) continue;
      this.resolveSwing(p, t);
      this.resolveCharge(p, t);
    }

    updateDioraImpacts(this, t);
    this.updateProjectiles(t);
    this.updateIceSpikes(t);
    this.updatePowerups(t);
    this.updateBurns(t);
  }

  // -------------------------------------------------------------- formagor

  blink(p, cfg) {
    const fromX = p.x;
    const fromY = p.y;
    const wantedX = p.x + p.facing * cfg.distance;
    const resolved = this.resolveBlinkX(p, clamp(wantedX, 0, WORLD.w - PLAYER.w), p.facing);
    p.x = resolved.x;
    p.vx = 0;
    p.history.length = 0;

    this.fx.push({
      k: 'blink',
      id: p.id,
      x: fromX + PLAYER.w / 2,
      y: fromY + PLAYER.h / 2,
      tx: p.x + PLAYER.w / 2,
      ty: p.y + PLAYER.h / 2,
      f: p.facing,
      team: p.team,
    });
    return {
      hpBefore: p.hp,
      fromX: round(fromX),
      toX: round(p.x),
      distance: round(Math.abs(p.x - fromX)),
      throughPlayer: resolved.throughPlayer,
      clamped: resolved.clamped,
    };
  }

  resolveBlinkX(p, x, facing) {
    const gap = 0.5;
    const requested = x;
    let throughPlayer = false;

    for (let guard = 0; guard < this.players.size; guard++) {
      const blocker = this.playerOverlappingAt(p, x, p.y);
      if (!blocker) return { x, throughPlayer, clamped: x !== requested };

      throughPlayer = true;
      const nextX = facing > 0 ? blocker.x + PLAYER.w + gap : blocker.x - PLAYER.w - gap;
      const clamped = clamp(nextX, 0, WORLD.w - PLAYER.w);
      if (clamped === x) return { x: clamped, throughPlayer, clamped: clamped !== requested };
      x = clamped;
    }
    return { x, throughPlayer, clamped: x !== requested };
  }

  playerOverlappingAt(p, x, y) {
    const box = { x, y, w: PLAYER.w, h: PLAYER.h };
    for (const o of this.players.values()) {
      if (o.id === p.id || o.dead) continue;
      if (overlaps(box, { x: o.x, y: o.y, w: PLAYER.w, h: PLAYER.h })) return o;
    }
    return null;
  }

  sandBlast(p, cfg, t) {
    const cx = p.x + PLAYER.w / 2;
    const cy = p.y + PLAYER.h * 0.55;
    this.fx.push({
      k: 'sand_blast',
      id: p.id,
      x: cx,
      y: cy,
      f: p.facing,
      team: p.team,
      r: cfg.range,
      nh: cfg.nearHalfHeight,
      fh: cfg.farHalfHeight,
    });

    const target = this.findSandBlastTarget(p, cfg, cx, cy);
    if (!target) return;

    const meta = { cause: 'sandBlast', abilityId: 'sandBlast' };
    if (this.negateIncomingAttack(target, p, t, meta)) return;

    const dmg = randInt(cfg.damageMin, cfg.damageMax);
    this.stun(target, cfg.stunMs, t, { source: p, cause: 'sandBlast' });
    this.damage(target, p, dmg, p.facing * cfg.knockbackX, cfg.knockbackY, t, meta);
    this.fx.push({ k: 'stun', id: target.id, x: target.x + PLAYER.w / 2, y: target.y + PLAYER.h * 0.18 });
  }

  /** Cleos tunga narstridsformaga. Bara den narmaste fienden i slagytan traffas. */
  chargedUppercut(p, cfg, t) {
    const box = uppercutBox(p, cfg);
    const cx = p.x + PLAYER.w / 2;
    const cy = p.y + PLAYER.h * 0.46;
    this.fx.push({
      k: 'charged_uppercut',
      id: p.id,
      x: cx,
      y: cy,
      f: p.facing,
      team: p.team,
      bx: round(box.x),
      by: round(box.y),
      bw: round(box.w),
      bh: round(box.h),
    });

    let target = null;
    let bestDist = Infinity;
    for (const o of this.players.values()) {
      if (!this.isEnemy(p, o) || o.dead) continue;
      if (!overlaps(box, { x: o.x, y: o.y, w: PLAYER.w, h: PLAYER.h })) continue;
      const distance = Math.abs(o.x + PLAYER.w / 2 - cx);
      if (distance < bestDist) {
        target = o;
        bestDist = distance;
      }
    }
    if (!target) return;

    const meta = { cause: 'chargedUppercut', abilityId: 'chargedUppercut' };
    if (this.negateIncomingAttack(target, p, t, meta)) return;

    // rng i tester kan medvetet vara exakt 1; clampen haller det dokumenterade
    // skadespannet aven da (Math.random() ar annars alltid mindre an 1).
    const damage = Math.min(cfg.damageMax, this.rollDamage(cfg.damageMin, cfg.damageMax));
    this.damage(target, p, damage, 0, cfg.launchVelocity, t, meta);
    if (!target.dead) {
      target.uppercutLaunchUntil = t + cfg.launchWindowMs;
      target.uppercutLaunchedBy = p.id;
      // Offret ar hjalplost under hela flygturen - inga kvarvarande rusningar,
      // kanaler eller redan startade slag far fortsatta i luften.
      target.dashUntil = 0;
      target.chargeUntil = 0;
      target.chargeHits = null;
      target.chargeType = null;
      target.channel = null;
      target.swing = null;
      target.swingUntil = 0;
    }
  }

  iceSpikes(p, cfg, t) {
    const cx = p.x + PLAYER.w / 2;
    const groundY = p.y + PLAYER.h;
    const count = this.iceSpikeGroundCount(cx, groundY, p.facing, cfg);
    if (count <= 0) return;
    this.fx.push({
      k: 'ice_spikes',
      id: p.id,
      x: cx,
      y: groundY,
      f: p.facing,
      team: p.team,
      r: cfg.range,
      n: count,
    });
    this.iceSpikeWaves.push({ ownerId: p.id, team: p.team, x: cx, y: groundY, f: p.facing, born: t, next: 0, count, hit: new Set() });
  }

  iceSpikeGroundCount(cx, groundY, facing, cfg) {
    const spacing = cfg.range / cfg.count;
    let count = 0;

    for (let i = 0; i < cfg.count; i++) {
      const x = cx + facing * (i + 1) * spacing;
      const left = x - cfg.groundProbeHalfWidth;
      const right = x + cfg.groundProbeHalfWidth;
      const supported = this.layout.platforms.some(
        (pl) =>
          Math.abs(pl.y - groundY) <= cfg.groundLevelTolerance &&
          right > pl.x &&
          left < pl.x + pl.w,
      );
      if (!supported) break;
      count++;
    }

    return count;
  }

  updateIceSpikes(t) {
    const cfg = ABILITY_TUNING.iceSpikes;
    const spacing = cfg.range / cfg.count;

    for (let w = this.iceSpikeWaves.length - 1; w >= 0; w--) {
      const wave = this.iceSpikeWaves[w];
      const source = this.players.get(wave.ownerId);
      if (!source) {
        this.iceSpikeWaves.splice(w, 1);
        continue;
      }

      while (wave.next < wave.count && t - wave.born >= wave.next * cfg.stepMs) {
        const index = wave.next++;
        const bandMin = index * spacing;
        const bandMax = (index + 1) * spacing;

        for (const target of this.players.values()) {
          if (!this.isEnemy(source, target) || target.dead || wave.hit.has(target.id)) continue;
          const tx = target.x + PLAYER.w / 2;
          const forward = (tx - wave.x) * wave.f;
          const targetBottom = target.y + PLAYER.h;
          const inBand = forward >= bandMin && forward <= bandMax;
          const nearGround = targetBottom >= wave.y - cfg.hitHeight && target.y <= wave.y + cfg.groundTolerance;
          if (!inBand || !nearGround) continue;

          wave.hit.add(target.id);
          const meta = {
            cause: 'iceSpikes',
            abilityId: 'iceSpikes',
            range: round(forward),
            longRange: forward >= cfg.range * LONG_RANGE_FRAC,
          };
          if (this.negateIncomingAttack(target, source, t, meta)) continue;

          this.damage(target, source, this.rollDamage(cfg.damageMin, cfg.damageMax), cfg.knockbackX, cfg.knockbackY, t, meta);
          if (!target.dead) target.iceSlowUntil = Math.max(target.iceSlowUntil, t + cfg.slowMs);
        }
      }

      if (wave.next >= wave.count) this.iceSpikeWaves.splice(w, 1);
    }
  }

  findSandBlastTarget(p, cfg, cx, cy) {
    let target = null;
    let best = Infinity;

    for (const o of this.players.values()) {
      if (!this.isEnemy(p, o) || o.dead) continue;
      const ox = o.x + PLAYER.w / 2;
      const oy = o.y + PLAYER.h / 2;
      if (!inSandCone(ox, oy, cx, cy, p.facing, cfg)) continue;

      const d = Math.abs(ox - cx);
      if (d < best) {
        best = d;
        target = o;
      }
    }
    return target;
  }

  stun(target, durationMs, t, meta = {}) {
    target.stunnedUntil = Math.max(target.stunnedUntil, t + durationMs);
    target.stunnedBy = meta.source?.id ?? target.stunnedBy ?? 0;
    target.stunnedCause = meta.cause ?? target.stunnedCause ?? '';
    target.dashUntil = 0;
    target.chargeUntil = 0;
    target.chargeHits = null;
    target.chargeType = null;
    target.slamming = false;
    target.channel = null;
  }

  clearStun(p) {
    p.stunnedUntil = 0;
    p.stunnedBy = 0;
    p.stunnedCause = '';
  }

  /**
   * Harpunen kastas som en projektil rakt fram (kind 'harpoon'). Repet foljer
   * med ut, och forst nar harpunen traffar nagon satts kroken - da tar
   * updateProjectiles/harpoonConnect vid och slapar in offret. Bommar den blir
   * det bara ett kast, sa den langsamma harpunen gar att hinna undan.
   */
  lasso(p, cfg, t) {
    const cx = p.x + PLAYER.w / 2;
    const cy = p.y + PLAYER.h * 0.42;
    const dx = p.facing;
    const spawnX = cx + dx * cfg.spawnForward;

    this.projectiles.push({
      id: this.nextProjectileId++,
      kind: 'harpoon',
      ownerId: p.id,
      team: p.team,
      x: spawnX,
      y: cy,
      sx: spawnX,
      sy: cy,
      px: cx,
      py: cy,
      vx: dx * cfg.speed,
      vy: 0,
      f: Math.sign(dx) || p.facing,
      born: t,
      angle: 0,
    });
    this.fx.push({ k: 'lasso_throw', id: p.id, x: cx, y: cy, f: Math.sign(dx) || p.facing, team: p.team });
  }

  /** Kroken traffade: lite skada, och sedan indragning om offret overlever. */
  harpoonConnect(target, source, pr, cfg, t) {
    this.fx.push({ k: 'lasso_hit', x: pr.x, y: pr.y, team: pr.team });
    const traveled = Math.hypot(pr.x - pr.sx, pr.y - pr.sy);
    this.damage(target, source, randInt(cfg.damageMin, cfg.damageMax), 0, 0, t, {
      cause: 'harpoon',
      abilityId: 'lasso',
      range: round(traveled),
      longRange: traveled >= cfg.maxRange * LONG_RANGE_FRAC,
    });
    if (!target.dead) this.grab(target, source, t);
  }

  /** Faster repet i offret och bryter dess egna utfall - nu slapas det. */
  grab(target, source, t) {
    const cfg = ABILITY_TUNING.lasso;
    target.pulledUntil = t + cfg.durationMs;
    target.pulledBy = source.id;
    target.lastHarpoonedBy = source.id;
    target.lastHarpoonedAt = t;
    target.dashUntil = 0;
    target.chargeUntil = 0;
    target.chargeHits = null;
    target.chargeType = null;
    target.slamming = false;
    target.channel = null;
    this.stat('harpoon_pull', {
      player: this.playerRef(source),
      target: this.playerRef(target),
      durationMs: cfg.durationMs,
    });
  }

  /**
   * Drar ett fangat offer mot vikingen. Kors varje tick sa lange repet sitter i:
   * farten pekas om mot fangaren tills offret ar framme eller repet slapper
   * (fangaren borta, dod eller sjalv stunnad). Returnerar true sa lange offret
   * fortfarande dras - da later movePlayer reprisen aga farten.
   */
  applyPull(p, t) {
    const puller = this.players.get(p.pulledBy);
    const cfg = ABILITY_TUNING.lasso;
    if (!puller || puller.dead || t < puller.stunnedUntil) {
      p.pulledUntil = 0;
      return false;
    }
    const dx = puller.x + PLAYER.w / 2 - (p.x + PLAYER.w / 2);
    if (Math.abs(dx) <= cfg.releaseDist) {
      p.pulledUntil = 0;
      return false;
    }
    p.vx = Math.sign(dx) * cfg.reelSpeed;
    p.facing = Math.sign(dx) || p.facing; // slapas med ansiktet mot fangaren
    return true;
  }

  // -------------------------------------------------------------- projektiler

  startSunFire(p, slot, t) {
    if (p.channel?.id === 'sunFire') return false;
    const cfg = ABILITY_TUNING.sunFire;
    const cx = p.x + PLAYER.w / 2;
    const cy = p.y + PLAYER.h * 0.4 + cfg.channelUp;
    p.channel = { id: 'sunFire', slot, started: t };
    this.fx.push({ k: 'sun_fire_channel', id: p.id, x: cx + p.facing * cfg.channelForward, y: cy, f: p.facing, team: p.team });
    return true;
  }

  releaseSunFire(p, channel, t) {
    const cfg = ABILITY_TUNING.sunFire;
    const strength = clamp((t - channel.started) / cfg.channelMaxMs, 0, 1);
    const cx = p.x + PLAYER.w / 2;
    const cy = p.y + PLAYER.h * 0.4 + cfg.channelUp;
    const dx = p.facing;
    const dy = 0;
    const speed = lerp(cfg.speedMin, cfg.speedMax, strength);
    const w = lerp(cfg.wMin, cfg.wMax, strength);
    const h = lerp(cfg.hMin, cfg.hMax, strength);
    const damage = Math.round(lerp(cfg.damageMin, cfg.damageMax, strength));
    const knockbackX = lerp(cfg.knockbackXMin, cfg.knockbackXMax, strength);
    const spawnX = cx + dx * cfg.spawnForward;

    this.projectiles.push({
      id: this.nextProjectileId++,
      kind: 'sun_fire',
      ownerId: p.id,
      team: p.team,
      x: spawnX,
      y: cy,
      sx: spawnX,
      sy: cy,
      px: cx,
      py: cy,
      vx: dx * speed,
      vy: dy * speed,
      f: Math.sign(dx) || p.facing,
      born: t,
      angle: 0,
      strength,
      w,
      h,
      lifeMs: cfg.lifeMs,
      maxRange: lerp(cfg.maxRangeMin, cfg.maxRangeMax, strength),
      damageMin: damage,
      damageMax: damage,
      knockbackX,
      knockbackY: cfg.knockbackY,
      rotationSpeed: cfg.rotationSpeed,
    });
    this.fx.push({ k: 'sun_fire_release', id: p.id, x: cx, y: cy, f: Math.sign(dx) || p.facing, team: p.team, s: strength });
    this.stat('ability_release', {
      player: this.playerRef(p),
      abilityId: 'sunFire',
      chargeMs: Math.max(0, t - channel.started),
      strength: round(strength),
      fullCharge: strength >= FULL_CHARGE_FRAC,
    });
  }

  throwAxe(p, cfg, t) {
    const cx = p.x + PLAYER.w / 2;
    const cy = p.y + PLAYER.h * 0.42;
    const dx = p.facing;
    const dy = 0;
    const projectileId = this.nextProjectileId++;

    this.projectiles.push({
      id: projectileId,
      ownerId: p.id,
      team: p.team,
      x: cx + dx * cfg.spawnForward,
      y: cy + dy * cfg.spawnForward,
      sx: cx + dx * cfg.spawnForward,
      sy: cy + dy * cfg.spawnForward,
      px: cx,
      py: cy,
      vx: dx * cfg.speed,
      vy: dy * cfg.speed,
      f: Math.sign(dx) || p.facing,
      born: t,
      angle: 0,
    });
    this.fx.push({ k: 'axe_throw', id: p.id, pr: projectileId, x: cx, y: cy, f: Math.sign(dx) || p.facing, team: p.team });
  }

  updateProjectiles(t) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const cfg = projectileConfig(pr);
      const source = this.players.get(pr.ownerId);
      if (!source) {
        this.projectiles.splice(i, 1);
        continue;
      }

      pr.px = pr.x;
      pr.py = pr.y;
      pr.x += pr.vx;
      pr.y += pr.vy;
      pr.angle += (cfg.rotationSpeed ?? 0) * (Math.sign(pr.vx) || pr.f || 1);
      const traveled = Math.hypot(pr.x - pr.sx, pr.y - pr.sy);

      const expired =
        t - pr.born > cfg.lifeMs ||
        traveled >= cfg.maxRange ||
        pr.x < -cfg.w ||
        pr.x > WORLD.w + cfg.w ||
        pr.y < -cfg.h ||
        pr.y > WORLD.h + cfg.h;
      if (expired) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const hit = this.projectileHit(pr, cfg);
      if (!hit) continue;

      this.projectiles.splice(i, 1);
      const projectileMeta = {
        cause: pr.kind === 'crescent' ? 'crescentCut' : pr.kind === 'sun_fire' ? 'sunFire' : pr.kind === 'harpoon' ? 'harpoon' : 'axeThrow',
        abilityId: pr.kind === 'crescent' ? 'crescentCut' : pr.kind === 'sun_fire' ? 'sunFire' : pr.kind === 'harpoon' ? 'lasso' : 'axeThrow',
        range: round(traveled),
        longRange: traveled >= cfg.maxRange * LONG_RANGE_FRAC,
        strength: pr.strength ? round(pr.strength) : 0,
        fullCharge: (pr.strength ?? 0) >= FULL_CHARGE_FRAC,
      };

      if (this.negateIncomingAttack(hit, source, t, projectileMeta)) continue;

      // Harpunen skadar inte bara - den satter kroken och slapar in offret.
      if (pr.kind === 'harpoon') {
        this.harpoonConnect(hit, source, pr, cfg, t);
        continue;
      }

      const dmg = randInt(cfg.damageMin, cfg.damageMax);
      const hitFx =
        pr.kind === 'crescent'
          ? { k: 'kaida_crescent_hit', id: hit.id, by: pr.ownerId, x: pr.x, y: pr.y, f: pr.f, team: pr.team }
          : pr.kind === 'sun_fire'
          ? { k: 'sun_fire_hit', x: pr.x, y: pr.y, team: pr.team, s: pr.strength ?? 0 }
          : { k: 'axe_hit', id: hit.id, by: pr.ownerId, pr: pr.id, x: pr.x, y: pr.y, team: pr.team };
      this.fx.push(hitFx);
      this.damage(hit, source, dmg, Math.sign(pr.vx) * cfg.knockbackX, cfg.knockbackY, t, projectileMeta);
    }
  }

  projectileHit(pr, cfg) {
    const box = sweptProjectileBox(pr, cfg);
    let target = null;
    let shielded = null;
    let best = Infinity;

    for (const o of this.players.values()) {
      if (!this.canHit(pr.ownerId, pr.team, o) || o.dead) continue;
      if (!overlaps(box, { x: o.x, y: o.y, w: PLAYER.w, h: PLAYER.h })) continue;

      const d = Math.hypot(o.x + PLAYER.w / 2 - pr.px, o.y + PLAYER.h / 2 - pr.py);
      if (this.now() < o.invulnUntil) {
        if (d < best) {
          best = d;
          shielded = o;
        }
        continue;
      }
      if (d < best) {
        best = d;
        target = o;
      }
    }
    return target ?? shielded;
  }

  // ----------------------------------------------------------------- powerups

  /** Spawnar nya powerups i takt och delar ut effekten till den som springer in. */
  updatePowerups(t) {
    // En utgangen powerup ersatts direkt, men aldrig pa samma spawnpunkt.
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      if (t < pu.expiresAt) continue;
      this.powerups.splice(i, 1);
      this.spawnPowerup(pu.spawn, t);
    }

    while (t >= this.nextPowerupAt) {
      if (this.powerups.length < POWERUP.maxActive) this.spawnPowerup(null, t);
      this.nextPowerupAt += POWERUP.spawnIntervalMs;
    }

    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      const box = { x: pu.x - POWERUP.w / 2, y: pu.y - POWERUP.h / 2, w: POWERUP.w, h: POWERUP.h };
      for (const p of this.players.values()) {
        if (p.dead || !this.wantsPowerup(p, pu)) continue;
        if (!overlaps(box, { x: p.x, y: p.y, w: PLAYER.w, h: PLAYER.h })) continue;
        this.applyPowerup(p, pu, t);
        this.powerups.splice(i, 1);
        break;
      }
    }
  }

  /** Alla powerups kan plockas upp, aven Pizza vid full halsa. */
  wantsPowerup(p, pu) {
    return true;
  }

  applyPowerup(p, pu, t, { allowDioraStorage = true, trackPickup = true } = {}) {
    const hpBefore = p.hp;
    const notePickup = (details = {}) => {
      if (!trackPickup) return;
      p.stats.powerups++;
      this.stat('powerup', {
        player: this.playerRef(p),
        kind: pu.kind,
        spawn: pu.spawn,
        x: pu.x,
        y: pu.y,
        hpBefore: Math.round(hpBefore),
        hpAfter: Math.round(p.hp),
        lowHp: hpBefore <= PLAYER.maxHp * LOW_HP_FRAC,
        center: isCenterPowerup(pu),
        ...details,
      });
    };

    // Battle tonic fungerar som en enda transportplats. Diora lagrar bara nar
    // tonicen ar redo och det finns en levande medspelare i matchen; annars far
    // hon powerup-effekten direkt precis som alla andra.
    if (allowDioraStorage && p.team === 'diora' && this.canStoreDioraPowerup(p, t)) {
      p.dioraStoredPowerup = pu.kind;
      this.fx.push({ k: 'diora_powerup_store', id: p.id, x: pu.x, y: pu.y, powerup: pu.kind, team: p.team });
      notePickup({ stored: true });
      return;
    }

    if (pu.kind === 'kebab') {
      p.dmgBuffUntil = t + DAMAGE_BUFF.durationMs;
      this.fx.push({ k: 'kebab', id: p.id, x: pu.x, y: pu.y });
      notePickup({ durationMs: DAMAGE_BUFF.durationMs });
      return;
    }
    if (pu.kind === 'cola') {
      p.colaUntil = t + COLA_BUFF.durationMs;
      this.fx.push({ k: 'cola', id: p.id, x: pu.x, y: pu.y });
      notePickup({ durationMs: COLA_BUFF.durationMs });
      return;
    }
    if (pu.kind === 'chili') {
      p.chiliArmed = true;
      this.fx.push({ k: 'chili', id: p.id, x: pu.x, y: pu.y });
      notePickup({ armed: true });
      return;
    }
    p.hp = Math.min(PLAYER.maxHp, p.hp + POWERUP.heal);
    this.fx.push({ k: 'pizza', id: p.id, x: pu.x, y: pu.y });
    notePickup({ healed: Math.round(p.hp - hpBefore) });
  }

  canStoreDioraPowerup(p, t) {
    if (p.dioraStoredPowerup || t < p.cd.a3 || this.gameMode === GAME_MODES.freeForAll) return false;
    return [...this.players.values()].some((other) =>
      other.id !== p.id && !other.dead && other.battleTeam === p.battleTeam);
  }

  deliverDioraPowerup(source, target, kind, t) {
    if (!kind || !target || target.dead) return false;
    const x = target.x + PLAYER.w / 2;
    const y = target.y + PLAYER.h / 2;
    this.applyPowerup(target, { kind, spawn: -1, x, y }, t, { allowDioraStorage: false, trackPickup: false });
    return true;
  }

  /** Valjer en ledig spawnpunkt sa att tva powerups aldrig hamnar pa samma stalle. */
  spawnPowerup(excludeSpawn = null, t = this.now()) {
    const taken = new Set(this.powerups.map((p) => p.spawn));
    const free = this.powerupSpawns
      .map((_, i) => i)
      .filter((i) => !taken.has(i) && i !== excludeSpawn);
    if (!free.length) return;
    const idx = free[Math.floor(Math.random() * free.length)];
    const pt = this.powerupSpawns[idx];
    const kind = POWERUP_KIND_IDS[Math.floor(Math.random() * POWERUP_KIND_IDS.length)];
    this.powerups.push({ id: this.nextPowerupId++, kind, spawn: idx, x: pt.x, y: pt.y, expiresAt: t + POWERUP.lifetimeMs });
  }

  /** Chiliens skada lases nar den traffande attacken tander offret. */
  chiliDamage(source, t) {
    let total = CHILI_BUFF.totalDamage;
    if (t < source.dmgBuffUntil) total = Math.round(total * DAMAGE_BUFF.mul);
    if (t < source.rageUntil) total = Math.round(total * ENRAGE.mul);
    if (t < source.berserkUntil) total = Math.round(total * ABILITY_TUNING.mushrooms.dealtMul);
    return total;
  }

  ignite(target, source, t) {
    const totalDamage = this.chiliDamage(source, t);
    target.burn = {
      until: t + CHILI_BUFF.durationMs,
      nextTick: t + CHILI_BUFF.tickMs,
      tick: 0,
      totalDamage,
      source,
    };
    this.fx.push({ k: 'burn', id: target.id, by: source.id, x: target.x + PLAYER.w / 2, y: target.y + PLAYER.h / 2 });
  }

  /** Sex sekundtickar, med heltalsfor delning som alltid summerar till exakt totalskada. */
  updateBurns(t) {
    for (const target of this.players.values()) {
      const burn = target.burn;
      if (!burn || target.dead) continue;
      while (target.burn === burn && t >= burn.nextTick && burn.tick < CHILI_BUFF.tickCount && !target.dead) {
        const base = Math.floor(burn.totalDamage / CHILI_BUFF.tickCount);
        const extra = burn.totalDamage % CHILI_BUFF.tickCount;
        const damage = base + (burn.tick < extra ? 1 : 0);
        burn.tick++;
        burn.nextTick += CHILI_BUFF.tickMs;
        this.damage(target, burn.source, damage, 0, 0, t, { cause: 'burn', isBurnTick: true, noDamageModifiers: true, noKnockback: true });
      }
      if (target.burn === burn && (burn.tick >= CHILI_BUFF.tickCount || t >= burn.until)) target.burn = null;
    }
  }

  recordHistory(p, t) {
    const h = p.history;
    h.push({ t, x: p.x, y: p.y });
    while (h.length > 1 && t - h[0].t > LAGCOMP.historyMs) h.shift();
  }

  // The client selects a view, not positions. All samples must belong to this
  // game and fit the server's rewind budget. A frame may bracket the requested
  // time, but the interpolated view itself may never exceed maxRewindMs.
  attackView(p, view, localPlayerIds, now) {
    if (!validView(view) || view.game !== this.gameId) return null;
    const a = this.viewHistory.get(view.a);
    const b = this.viewHistory.get(view.b);
    const latest = this.viewHistory.get(view.self);
    if (!a || !b || !latest || (view.b !== view.a && view.b !== view.a + 1)) return null;
    const time = a.time + (b.time - a.time) * view.alpha;
    const budget = Math.min(LAGCOMP.maxRewindMs, INTERP_MS + 2 * p.halfRtt + LAGCOMP.viewJitterMs);
    if (time > now || now - time > budget || latest.time + view.extrapMs > now + 0.001 || now - latest.time > budget) return null;
    const self = extrapolatePlayer(latest.players.get(p.id), view.extrapMs);
    if (!self || self.d || self.life !== p.life) return null;
    const local = new Set(localPlayerIds);
    const players = new Map();
    for (const current of this.players.values()) {
      const sampled = local.has(current.id)
        ? extrapolatePlayer(latest.players.get(current.id), view.extrapMs)
        : a.players.has(current.id) ? samplePlayer(a.players.get(current.id), b.players.get(current.id), view.alpha) : null;
      if (sampled && !sampled.d && sampled.life === current.life) players.set(current.id, sampled);
    }
    return { self, players, time };
  }

  /** Var spelaren stod vid en given tidpunkt. Grunden i traffkontrollen. */
  positionAt(p, when) {
    const h = p.history;
    if (!h.length) return { x: p.x, y: p.y };
    if (when >= h[h.length - 1].t) return { x: p.x, y: p.y };
    if (when <= h[0].t) return { x: h[0].x, y: h[0].y };

    for (let i = h.length - 1; i > 0; i--) {
      const a = h[i - 1];
      if (when < a.t) continue;
      const b = h[i];
      const span = b.t - a.t;
      const k = span > 0 ? (when - a.t) / span : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    return { x: h[0].x, y: h[0].y };
  }

  movePlayer(p, t) {
    const wasOnGround = p.onGround;
    const dashing = t < p.dashUntil;
    const charging = t < p.chargeUntil;
    const stunned = t < p.stunnedUntil;
    const uppercutLaunched = t < p.uppercutLaunchUntil;
    const dioraChanneling = !!p.dioraChannel && t < p.dioraChannel.until;
    // Reprisen satter farten mot fangaren och gar fore allt annat: den som
    // slapas in kan varken springa emot eller bromsas av stun-friktionen.
    const pulled = t < p.pulledUntil && this.applyPull(p, t);
    const locked = dashing || charging || stunned || uppercutLaunched || pulled || dioraChanneling;

    if (pulled) {
      // applyPull har redan satt vx och facing mot fangaren - ror dem inte.
    } else if (!locked) {
      const dir = (p.input.right ? 1 : 0) - (p.input.left ? 1 : 0);
      const channelMul = p.channel?.id === 'sunFire' ? ABILITY_TUNING.sunFire.moveSpeedMul : 1;
      const iceSlowMul = t < p.iceSlowUntil ? ABILITY_TUNING.iceSpikes.slowMul : 1;
      const colaMul = t < p.colaUntil ? COLA_BUFF.mul : 1;
      const dioraMul = t < p.dioraBuffUntil ? ABILITY_TUNING.diora.tonicMul : 1;
      const speedMul = channelMul * iceSlowMul * colaMul * dioraMul * (p.speedMul ?? 1);
      const maxSpeed = PLAYER.maxSpeed * speedMul;
      if (dir !== 0) {
        const baseAccel = p.onGround ? PLAYER.accel : PLAYER.airAccel;
        const reversing = p.vx !== 0 && Math.sign(p.vx) !== dir;
        const turnMul = reversing ? PLAYER.reverseAccelMul : 1;
        p.vx += dir * baseAccel * turnMul * speedMul;
        p.vx = Math.max(-maxSpeed, Math.min(maxSpeed, p.vx));
        p.facing = dir;
      } else {
        p.vx *= p.onGround ? PLAYER.groundFriction : PLAYER.airFriction;
        if (Math.abs(p.vx) < 0.05) p.vx = 0;
      }
    } else if (dioraChanneling) {
      p.vx = 0;
    } else if (stunned) {
      p.vx *= p.onGround ? 0.5 : 0.88;
      if (Math.abs(p.vx) < 0.05) p.vx = 0;
    }

    if (!p.slamming) {
      p.vy += PLAYER.gravity;
      if (p.vy > PLAYER.maxFall) p.vy = PLAYER.maxFall;
    }

    // X
    p.x += p.vx;
    if (p.x < 0) {
      p.x = 0;
      p.vx = 0;
    }
    if (p.x + PLAYER.w > WORLD.w) {
      p.x = WORLD.w - PLAYER.w;
      p.vx = 0;
    }

    // Y - alla plattformar ar one-way, man landar bara uppifran. Det enda
    // undantaget ar Charged uppercut: ett offer som skjuts upp i en plattform
    // slar i undersidan, faller ner igen och stunnas.
    const prevTop = p.y;
    const prevBottom = p.y + PLAYER.h;
    p.y += p.vy;
    const bottom = p.y + PLAYER.h;
    p.onGround = false;

    if (p.uppercutLaunchUntil > t && p.vy < 0) {
      const platform = this.uppercutPlatformHit(p, prevTop);
      if (platform) {
        p.y = platform.y + platform.h;
        p.vy = 0;
        p.uppercutLaunchUntil = 0;
        const source = this.players.get(p.uppercutLaunchedBy);
        this.stun(p, ABILITY_TUNING.chargedUppercut.platformStunMs, t, { source, cause: 'chargedUppercutPlatform' });
        this.fx.push({ k: 'stun', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h * 0.18 });
      }
    } else if (p.uppercutLaunchUntil && t >= p.uppercutLaunchUntil) {
      p.uppercutLaunchUntil = 0;
      p.uppercutLaunchedBy = 0;
    }

    if (p.vy >= 0) {
      for (const pl of this.layout.platforms) {
        if (!this.overlapsPlatformX(p, pl)) continue;
        if (this.ignoresLandingOn(p, pl, t, prevBottom)) continue;
        if (prevBottom <= pl.y + 0.5 && bottom >= pl.y) {
          p.y = pl.y - PLAYER.h;
          p.vy = 0;
          p.onGround = true;
          if (!wasOnGround) p.nextJumpAt = t + PLAYER.jumpRecoveryMs;
          this.clearDropThrough(p);
          if (p.slamming) this.landSlam(p, t);
          break;
        }
      }
    }

    // Utan plattformstraff slapper uppercutens las forst vid markkontakt
    // (eller vid den defensiva tidsgransen ovan), inte nar offret borjar falla.
    if (p.uppercutLaunchUntil && p.onGround) {
      p.uppercutLaunchUntil = 0;
      p.uppercutLaunchedBy = 0;
    }

    this.clearDropThroughIfDone(p);

    if (p.y > WORLD.h + 200) {
      this.kill(p, p.lastHitBy && t - p.lastHitAt < 5000 ? p.lastHitBy : 0);
    }
  }

  /** Returnerar den forsta plattformsundersidan en uppercut-offer korsar uppat. */
  uppercutPlatformHit(p, prevTop) {
    let hit = null;
    for (const pl of this.layout.platforms) {
      if (pl.ground || !this.overlapsPlatformX(p, pl)) continue;
      const underside = pl.y + pl.h;
      if (prevTop >= underside && p.y <= underside && (!hit || underside > hit.y + hit.h)) hit = pl;
    }
    return hit;
  }

  landSlam(p, t) {
    p.slamming = false;
    const cfg = ABILITY_TUNING.slam;
    const cx = p.x + PLAYER.w / 2;
    const cy = p.y + PLAYER.h;
    this.fx.push({ k: 'slam', id: p.id, x: cx, y: cy, r: cfg.radius, team: p.team });

    for (const o of this.players.values()) {
      if (!this.isEnemy(p, o) || o.dead) continue;
      const ox = o.x + PLAYER.w / 2;
      const oy = o.y + PLAYER.h / 2;
      const d = Math.hypot(ox - cx, oy - cy);
      if (d > cfg.radius) continue;
      const dir = ox < cx ? -1 : 1;
      const meta = { cause: 'slam', abilityId: 'slam', range: round(d) };
      if (this.negateIncomingAttack(o, p, t, meta)) continue;
      this.damage(o, p, cfg.damage, dir * cfg.knockbackX, cfg.knockbackY, t, meta);
    }
  }

  /**
   * Slaget landar. Traffytan och tidpunkten bestamdes redan nar tangenten
   * trycktes, sa det som avgors har ar bara vem som stod i vagen - matt pa
   * angriparens bild av spelet, inte pa nuet.
   */
  resolveSwing(p, t) {
    const s = p.swing;
    if (!s || t < s.resolveAt) return;
    p.swing = null;

    const cx = s.box.x + s.box.w / 2;
    let target = null;
    let bestDist = Infinity;
    let shielded = null;

    for (const o of this.players.values()) {
      if (!this.isEnemy(p, o) || o.dead) continue;
      const at = s.viewPlayers ? s.viewPlayers.get(o.id) : this.positionAt(o, s.viewTime);
      if (!at || (at.life !== undefined && at.life !== o.life)) continue;
      if (!overlaps(s.box, { x: at.x, y: at.y, w: PLAYER.w, h: PLAYER.h })) continue;

      // Nyss respawnad motstandare gar inte att skada. Visa det i stallet for
      // att sluka slaget tyst - annars ser det ut som en missad traff.
      if (t < o.invulnUntil || this.hasPowerShield(o, t)) {
        shielded = o;
        continue;
      }
      const d = Math.abs(at.x + PLAYER.w / 2 - cx);
      if (d < bestDist) {
        bestDist = d;
        target = o;
      }
    }

    if (target) {
      if (parryKaida(this, target, p, t, { cause: 'melee' })) {
        this.breakCombo(p);
        return;
      }
      // Kedjan raknas forst - blev det har slaget finishern i en combo far det
      // sin bonus innan resten av multiplikatorerna laggs pa i damage().
      const combo = this.advanceCombo(p, s.slot, t);
      let amount = this.rollDamage(MELEE.damageMin, MELEE.damageMax);
      let kx = s.facing * MELEE.knockbackX;
      let ky = MELEE.knockbackY;

      if (combo) {
        const bonusMul = p.team === 'viking' ? COMBO.vikingBonusMul : 1;
        const finisherMul = 1 + (combo.finisherMul - 1) * bonusMul;
        amount = Math.round(amount * finisherMul);
        if (combo.knockback) {
          kx = s.facing * combo.knockback.x;
          ky = combo.knockback.y;
        }
        this.finisherEffects(p, target, combo, t);
      }
      const meleeAudio = this.meleeAudioMeta(p, s.slot, combo, t);
      const hitMeta = {
        cause: 'melee',
        meleeSlot: s.slot,
        comboId: combo?.id ?? null,
        comboName: combo?.name ?? null,
        comboStep: meleeAudio.comboStep,
        axeStep: meleeAudio.axeStep,
      };
      this.damage(target, p, amount, kx, ky, t, hitMeta);
      if (combo) this.noteCombo(p, target, combo, t, target.dead);
      // Blev finishern en dodsstot gar angriparen in i ursinne. Kollas efter
      // damage() - da har target.dead just satts om slaget tog livet av offret.
      if (combo && target.dead) this.enrage(p, t);
      return;
    }

    // Bommat eller blockerat slag - kedjan borjar om.
    this.breakCombo(p);
    if (shielded) this.negateIncomingAttack(shielded, p, t, { cause: 'melee', meleeSlot: s.slot });
  }

  // ----------------------------------------------------------------- combos

  /**
   * Allt utom skadan som en finisher gor. Skadan sjalv delas ut direkt efterat
   * av resolveSwing - offret ar redan bortsorterat om det ar oskadbart, sa det
   * som gors har kan inte hamna i tomma luften.
   */
  finisherEffects(p, target, combo, t) {
    if (combo.stunMs) {
      this.stun(target, combo.stunMs, t, { source: p, cause: `combo:${combo.id}` });
      this.fx.push({ k: 'stun', id: target.id, x: target.x + PLAYER.w / 2, y: target.y + PLAYER.h * 0.18 });
    }

    if (combo.healSelf && p.hp < PLAYER.maxHp) {
      p.hp = Math.min(PLAYER.maxHp, p.hp + combo.healSelf);
      this.fx.push({ k: 'heal', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2 });
    }

    // Melee redo direkt: kedjan nollstalls anda, sa det ar nasta kedja man far
    // borja pa - inte en gratis finisher till.
    if (combo.refundCooldown) for (const slot of MELEE_SLOTS) p.cd[slot] = t;

    this.fx.push({
      k: 'combo',
      // Offrets id, precis som 'hit': da fordrojs effekten lika mycket som
      // kroppen den ska sitta pa. Angriparen skickas med separat sa att bada
      // tva kan fa den fulla smallen pa sin skarm.
      id: target.id,
      by: p.id,
      x: target.x + PLAYER.w / 2,
      y: target.y + PLAYER.h / 2,
      team: p.team,
      name: combo.name,
      up: combo.knockback && combo.knockback.y < MELEE.knockbackY ? 1 : 0, // kastad uppat
    });
  }

  noteCombo(p, target, combo, t, killed) {
    p.stats.comboFinishers = (p.stats.comboFinishers ?? 0) + 1;
    this.stat('combo', {
      player: this.playerRef(p),
      target: this.playerRef(target),
      comboId: combo.id,
      comboName: combo.name,
      length: combo.seq.length,
      exact: !!combo.exact,
      killed: !!killed,
      healed: combo.healSelf ?? 0,
      refundedCooldown: !!combo.refundCooldown,
      launched: !!(combo.knockback && combo.knockback.y < MELEE.knockbackY),
    });
  }

  meleeAudioMeta(p, slot, combo, t) {
    const progress = combo ? { steps: combo.seq.length, seq: combo.seq } : this.comboProgress(p, t);
    const seq = combo ? combo.seq : progress ? COMBO.list[progress.index]?.seq.slice(0, progress.steps) : [slot];
    return {
      comboStep: progress?.steps ?? 1,
      axeStep: slot === 'm1' ? Math.min(3, seq.filter((item) => item === 'm1').length || 1) : 0,
    };
  }

  meleeSwingAudioMeta(p, slot, t) {
    const recent = p.comboSeq.length && t - p.comboAt <= COMBO.windowMs ? [...p.comboSeq] : [];
    recent.push(slot);
    if (recent.length > COMBO_MAX_LEN) recent.splice(0, recent.length - COMBO_MAX_LEN);

    let best = null;
    for (let i = 0; i < COMBO.list.length; i++) {
      const combo = COMBO.list[i];
      const steps = matchedSteps(recent, combo.seq);
      if (!steps) continue;
      const left = combo.seq.length - steps;
      if (!best || steps > best.steps || (steps === best.steps && left < best.left)) best = { index: i, steps, left };
    }

    const seq = best ? COMBO.list[best.index].seq.slice(0, best.steps) : [slot];
    return {
      comboStep: best?.steps ?? 1,
      axeStep: slot === 'm1' ? Math.min(3, seq.filter((item) => item === 'm1').length || 1) : 0,
    };
  }

  /**
   * Lagger till en landad traff i spelarens kedja. Returnerar combon om just
   * det har slaget avslutade en - da ar slaget finishern.
   */
  advanceCombo(p, slot, t) {
    if (!slot) {
      this.breakCombo(p);
      return null;
    }
    // For lang paus sedan forra traffen: kedjan hann rinna ut.
    if (p.comboSeq.length && t - p.comboAt > COMBO.windowMs) p.comboSeq.length = 0;

    p.comboSeq.push(slot);
    p.comboAt = t;
    if (p.comboSeq.length > COMBO_MAX_LEN) p.comboSeq.splice(0, p.comboSeq.length - COMBO_MAX_LEN);

    // Skulle tva combos ga av pa samma slag vinner den langsta - den var svarast
    // att fa till.
    let done = null;
    for (const combo of COMBO.list) {
      if (matchedSteps(p.comboSeq, combo.seq) !== combo.seq.length) continue;
      if (!done || combo.seq.length > done.seq.length) done = combo;
    }
    if (done) {
      const exact = p.comboSeq.length === done.seq.length && matchedSteps(p.comboSeq, done.seq) === done.seq.length;
      this.breakCombo(p); // klart - nasta slag borjar en ny kedja
      return { ...done, exact };
    }
    return null;
  }

  breakCombo(p) {
    p.comboSeq.length = 0;
    p.comboAt = 0;
  }

  /**
   * Ursinne: angriparen blir enraged och delar ut ENRAGE.mul mer skada i
   * ENRAGE.durationMs. En ny combo-dodsstot laddar om tiden. Global buff -
   * galler bada lagen, raknas in i damage() och forsvinner nar man dor.
   */
  enrage(p, t) {
    p.rageUntil = t + ENRAGE.durationMs;
    this.fx.push({ k: 'enrage', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, team: p.team });
    this.stat('enrage', {
      player: this.playerRef(p),
      durationMs: ENRAGE.durationMs,
    });
  }

  /**
   * Vilken combo HUD:en ska visa just nu: den som sitter langst in, och vid
   * lika den som har minst kvar till sin finisher.
   */
  comboProgress(p, t) {
    if (!p.comboSeq.length || t - p.comboAt > COMBO.windowMs) return null;

    let best = null;
    for (let i = 0; i < COMBO.list.length; i++) {
      const combo = COMBO.list[i];
      const steps = matchedSteps(p.comboSeq, combo.seq);
      if (!steps) continue;
      const left = combo.seq.length - steps;
      if (!best || steps > best.steps || (steps === best.steps && left < best.left)) {
        best = { index: i, steps, left };
      }
    }
    return best && { index: best.index, steps: best.steps };
  }

  resolveCharge(p, t) {
    if (!p.chargeHits) return;
    if (t < p.stunnedUntil) {
      p.chargeUntil = 0;
      p.chargeHits = null;
      p.chargeType = null;
      return;
    }
    if (t > p.chargeUntil) {
      p.chargeHits = null;
      p.chargeType = null;
      return;
    }
    const shield = p.chargeType === 'shield';
    const cfg = shield ? ABILITY_TUNING.shieldCharge : ABILITY_TUNING.charge;
    const box = shield ? shieldChargeBox(p, cfg) : { x: p.x, y: p.y, w: PLAYER.w, h: PLAYER.h };

    for (const o of this.players.values()) {
      if (!this.isEnemy(p, o) || o.dead || p.chargeHits.has(o.id)) continue;
      if (!overlaps(box, { x: o.x, y: o.y, w: PLAYER.w, h: PLAYER.h })) continue;
      p.chargeHits.add(o.id);
      const damage = shield ? randInt(cfg.damageMin, cfg.damageMax) : cfg.damage;
      const meta = { cause: shield ? 'shieldCharge' : 'charge', abilityId: shield ? 'shieldCharge' : 'charge' };
      if (shield) {
        if (this.negateIncomingAttack(o, p, t, meta)) {
          p.chargeUntil = 0;
          p.chargeHits = null;
          p.chargeType = null;
          p.vx *= 0.35;
          break;
        }
        this.stun(o, cfg.stunMs, t, { source: p, cause: 'shieldCharge' });
        this.damage(o, p, damage, p.facing * cfg.knockbackX, cfg.knockbackY, t, meta);
        this.fx.push({ k: 'stun', id: o.id, x: o.x + PLAYER.w / 2, y: o.y + PLAYER.h * 0.18 });
        p.chargeUntil = 0;
        p.chargeHits = null;
        p.chargeType = null;
        p.vx *= 0.35;
        break;
      }
      this.damage(o, p, damage, p.facing * cfg.knockbackX, cfg.knockbackY, t, meta);
    }

  }

  negateIncomingAttack(target, source, t, meta = {}) {
    if (target.dead) return true;
    if (t < target.invulnUntil) {
      this.fx.push({ k: 'block', id: target.id, x: target.x + PLAYER.w / 2, y: target.y + PLAYER.h / 2 });
      this.stat('protected_hit', {
        player: this.playerRef(source),
        target: this.playerRef(target),
        cause: meta.cause ?? 'unknown',
        abilityId: meta.abilityId ?? null,
      });
      return true;
    }
    if (parryKaida(this, target, source, t, meta)) return true;
    if (!this.isEnemy(source, target) || !this.hasPowerShield(target, t)) return false;

    target.shieldCharges--;
    target.shieldSetBlocks++;
    this.fx.push({
      k: 'power_shield_hit',
      id: target.id,
      x: target.x + PLAYER.w / 2,
      y: target.y + PLAYER.h / 2,
      team: target.team,
      left: target.shieldCharges,
    });
    this.stat('shield_block', {
      player: this.playerRef(target),
      source: this.playerRef(source),
      cause: meta.cause ?? 'unknown',
      abilityId: meta.abilityId ?? null,
      blocksInSet: target.shieldSetBlocks,
      fullSet: target.shieldSetBlocks >= ABILITY_TUNING.powerShield.charges,
      left: target.shieldCharges,
    });
    return true;
  }

  /** Power shield kan inte leva vidare mellan tickar eller pa en sen traff. */
  hasPowerShield(p, t) {
    this.expirePowerShield(p, t);
    return p.shieldCharges > 0;
  }

  expirePowerShield(p, t) {
    if (p.shieldCharges <= 0 || t < p.shieldUntil) return;
    p.shieldCharges = 0;
    p.shieldSetBlocks = 0;
    p.shieldUntil = 0;
  }

  // Slumpad skada i [min, max] via den seedbara rng:n, sa att tester kan pinna
  // utfallet. Rullas bara nar ett slag faktiskt landar - blockerade och bommade
  // slag konsumerar ingen slump.
  rollDamage(min, max) {
    return Math.floor(min + this.rng() * (max - min + 1));
  }

  damage(target, source, amount, kx, ky, t, meta = {}) {
    if (!source) return;
    if (this.negateIncomingAttack(target, source, t, meta)) return;

    const hpBefore = target.hp;
    const noDamageModifiers = !!meta.noDamageModifiers;
    const targetWasStunned = t < target.stunnedUntil;
    const sourceHadKebab = !noDamageModifiers && t < source.dmgBuffUntil;
    const sourceHadEnrage = !noDamageModifiers && t < source.rageUntil;
    const sourceHadBerserk = !noDamageModifiers && t < source.berserkUntil;
    const sourceHadDioraBuff = !noDamageModifiers && t < source.dioraBuffUntil;
    const targetHadBerserk = !noDamageModifiers && t < target.berserkUntil;
    const retaliation = source.lastHitBy === target.id && t - source.lastHitAt <= RECENT_HIT_MS;

    // Kebab-buffen: allt angriparen delar ut gor 15% mer skada sa lange den varar.
    if (sourceHadKebab) amount = Math.round(amount * DAMAGE_BUFF.mul);

    // Combo-ursinnet: en combo-dodsstot gor angriparen enraged - all utdelad
    // skada okar en kort stund. Global buff, staplas ovanpa kebaben.
    if (sourceHadEnrage) amount = Math.round(amount * ENRAGE.mul);

    // Flugsvampen: den som ar berserk slar hardare - och tar mer stryk sjalv.
    const berserk = ABILITY_TUNING.mushrooms;
    if (sourceHadBerserk) amount = Math.round(amount * berserk.dealtMul);
    if (sourceHadDioraBuff) amount = Math.round(amount * ABILITY_TUNING.diora.tonicMul);
    if (targetHadBerserk) amount = Math.round(amount * berserk.takenMul);

    // Traff i ryggen (angriparen ar pa targetens baksida) gor extra skada.
    const fromBehind = !noDamageModifiers && (source.x - target.x) * target.facing < 0;
    if (fromBehind) amount = Math.round(amount * BACKSTAB.mul);

    // Kritisk traff sist av allt, sa att den forstarker allt annat.
    const crit = !noDamageModifiers && this.rng() < CRIT.chance;
    if (crit) amount = Math.round(amount * CRIT.mul);

    if (target.dioraShieldHp > 0 && t < target.dioraShieldUntil) {
      const absorbed = Math.min(target.dioraShieldHp, amount);
      target.dioraShieldHp -= absorbed;
      amount -= absorbed;
      this.fx.push({
        k: 'diora_barrier_hit',
        id: target.id,
        by: source.id,
        x: target.x + PLAYER.w / 2,
        y: target.y + PLAYER.h / 2,
        amount: absorbed,
        left: target.dioraShieldHp,
        team: target.team,
      });
      if (target.dioraShieldHp <= 0) target.dioraShieldUntil = 0;
      if (amount <= 0) return;
    }

    target.hp -= amount;
    const hpAfter = Math.max(0, target.hp);
    const actualDamage = Math.max(0, Math.min(hpBefore, amount));
    const killed = target.hp <= 0;
    const buffCount = [sourceHadKebab, sourceHadEnrage, sourceHadBerserk, sourceHadDioraBuff].filter(Boolean).length;
    const quickDamage = t - this.startedAt <= QUICK_DAMAGE_MS;
    const harpoonSetupKill = killed && target.lastHarpoonedBy === source.id && t - target.lastHarpoonedAt <= HARPOON_SETUP_MS;

    source.stats.hits++;
    source.stats.damageDealt += actualDamage;
    if (crit) source.stats.critHits++;
    if (fromBehind) source.stats.backstabHits++;
    if (!source.stats.firstDamageAt) source.stats.firstDamageAt = t;
    if (quickDamage) source.stats.quickDamageHits++;
    target.stats.damageTaken += actualDamage;

    if (!meta.noKnockback) {
      target.vx = kx;
      target.vy = ky;
      target.onGround = false;
      target.slamming = false;
    }
    target.lastHitBy = source.id;
    target.lastHitAt = t;

    // Chili forbrukas bara av en verklig, oblockerad traff. DOT-tickar kan
    // aldrig tanda om offret, och en dod motstandare behover inte en burn.
    if (source.chiliArmed && !meta.isBurnTick) {
      source.chiliArmed = false;
      if (!killed) this.ignite(target, source, t);
    }

    this.fx.push({
      k: 'hit',
      id: target.id,
      by: source.id,
      x: target.x + PLAYER.w / 2,
      y: target.y + PLAYER.h / 2,
      f: Math.sign(kx) || 1,
      team: source.team,
      dmg: amount, // klienten visar siffran sa att man ser att traffen gick fram
      cr: crit ? 1 : 0,
      cause: meta.cause ?? 'unknown',
      abilityId: meta.abilityId ?? null,
      meleeSlot: meta.meleeSlot ?? null,
      comboId: meta.comboId ?? null,
      comboName: meta.comboName ?? null,
      comboStep: meta.comboStep ?? 0,
      axeStep: meta.axeStep ?? 0,
    });

    this.stat('hit', {
      player: this.playerRef(source),
      target: this.playerRef(target),
      cause: meta.cause ?? 'unknown',
      abilityId: meta.abilityId ?? null,
      meleeSlot: meta.meleeSlot ?? null,
      amount,
      actualDamage,
      hpBefore: Math.round(hpBefore),
      hpAfter: Math.round(hpAfter),
      killed,
      crit,
      backstab: fromBehind,
      targetWasStunned,
      targetStunnedBy: target.stunnedBy,
      targetStunnedCause: target.stunnedCause,
      sourceHadKebab,
      sourceHadEnrage,
      sourceHadBerserk,
      targetHadBerserk,
      buffStack: buffCount >= 2,
      retaliation,
      quickDamage,
      surviveUnder10Hp: !killed && hpAfter <= 10,
      lowHpKill: killed && source.hp <= 10,
      harpoonSetupKill,
      range: meta.range ?? 0,
      longRange: !!meta.longRange,
      strength: meta.strength ?? 0,
      fullCharge: !!meta.fullCharge,
      comboId: meta.comboId ?? null,
      comboName: meta.comboName ?? null,
    });

    if (killed) {
      this.kill(target, source.id, {
        cause: meta.cause ?? 'unknown',
        abilityId: meta.abilityId ?? null,
        meleeSlot: meta.meleeSlot ?? null,
        targetWasStunned,
        targetStunnedBy: target.stunnedBy,
        targetStunnedCause: target.stunnedCause,
        sourceHadKebab,
        sourceHadEnrage,
        sourceHadBerserk,
        targetHadBerserk,
        retaliation,
        lowHpKill: source.hp <= 10,
        harpoonSetupKill,
        comboId: meta.comboId ?? null,
        comboName: meta.comboName ?? null,
      });
    }
  }

  kill(victim, killerId, meta = {}) {
    if (victim.dead) return;
    const t = this.now();
    const victimHadBerserk = t < victim.berserkUntil;
    victim.dead = true;
    victim.kaida = null;
    victim.hp = 0;
    victim.deaths++;
    victim.stats.deaths++;
    victim.respawnAt = this.now() + PLAYER.respawnMs;
    victim.slamming = false;
    victim.uppercutLaunchUntil = 0;
    victim.uppercutLaunchedBy = 0;
    victim.swing = null;
    victim.stunnedUntil = 0;
    victim.iceSlowUntil = 0;
    victim.burn = null;
    victim.channel = null;

    const killer = killerId ? this.players.get(killerId) : null;
    this.fx.push({ k: 'death', id: victim.id, x: victim.x + PLAYER.w / 2, y: victim.y + PLAYER.h / 2, team: victim.team });

    if (this.isEnemy(killer, victim)) {
      killer.kills++;
      killer.stats.kills++;
      if (this.gameMode !== GAME_MODES.freeForAll && Object.hasOwn(this.score, killer.battleTeam)) this.score[killer.battleTeam]++;
    }
    const credited = this.isEnemy(killer, victim);
    const firstInMatch = credited && !this.firstKillDone;
    if (firstInMatch) this.firstKillDone = true;
    this.feed.push({
      killer: killer ? killer.name : null,
      killerTeam: killer ? killer.team : null,
      killerProfileId: killer ? killer.profileId : 0,
      cause: meta.cause ?? null,
      abilityId: meta.abilityId ?? null,
      meleeSlot: meta.meleeSlot ?? null,
      comboId: meta.comboId ?? null,
      victim: victim.name,
      victimTeam: victim.team,
      victimProfileId: victim.profileId ?? 0,
    });
    this.stat('kill', {
      player: this.playerRef(killer),
      victim: this.playerRef(victim),
      credited,
      firstInMatch,
      cause: meta.cause ?? 'unknown',
      abilityId: meta.abilityId ?? null,
      targetWasStunned: !!meta.targetWasStunned,
      targetStunnedBy: meta.targetStunnedBy ?? 0,
      targetStunnedCause: meta.targetStunnedCause ?? '',
      sourceHadKebab: !!meta.sourceHadKebab,
      sourceHadEnrage: !!meta.sourceHadEnrage,
      sourceHadBerserk: !!meta.sourceHadBerserk,
      victimHadBerserk,
      retaliation: !!meta.retaliation,
      lowHpKill: !!meta.lowHpKill,
      harpoonSetupKill: !!meta.harpoonSetupKill,
      comboId: meta.comboId ?? null,
      comboName: meta.comboName ?? null,
    });
  }

  // ------------------------------------------------------------- ognapsbild

  snapshot() {
    const t = this.now();
    const players = [];
    for (const p of this.players.values()) {
      const combo = p.dead ? null : this.comboProgress(p, t);
      players.push({
        i: p.id,
        life: p.life,
        n: p.name,
        tm: p.team,
        bt: p.battleTeam,
        x: round(p.x),
        y: round(p.y),
        vx: round(p.vx),
        vy: round(p.vy),
        f: p.facing,
        hp: Math.max(0, Math.round(p.hp)),
        d: p.dead ? 1 : 0,
        g: p.onGround ? 1 : 0,
        sw: p.swingUntil > t ? 1 : 0,
        iv: p.invulnUntil > t ? 1 : 0,
        sl: p.slamming ? 1 : 0,
        st: p.stunnedUntil > t ? 1 : 0,
        gb: p.pulledUntil > t ? p.pulledBy : 0, // slapas in av harpun: id pa den som drar
        ps: this.hasPowerShield(p, t) ? p.shieldCharges : 0,
        sc: p.chargeType === 'shield' && p.chargeUntil > t ? 1 : 0,
        ka: p.kaida ? { slot:p.kaida.slot, frame:p.kaida.frame, preparing:p.kaida.id==='silentHorizon' && t-p.kaida.started<900 } : null,
        wc: p.team === 'kaida' ? ABILITIES.kaida.a3.charges - p.windStepRecharges.filter((readyAt) => readyAt > t).length : undefined,
        ds: p.dashUntil > t || p.chargeUntil > t ? 1 : 0,
        db: Math.max(0, Math.round(p.dmgBuffUntil - t)), // ms kvar pa kebab-buffen, 0 = ingen
        cl: Math.max(0, Math.round(p.colaUntil - t)), // ms kvar pa cola-farten
        ch: p.chiliArmed ? 1 : 0, // nasta traff tander fienden
        br: p.burn ? Math.max(0, Math.round(p.burn.until - t)) : 0, // ms kvar pa branden
        bz: Math.max(0, Math.round(p.berserkUntil - t)), // ms kvar pa flugsvampen, 0 = nykter
        rg: Math.max(0, Math.round(p.rageUntil - t)), // ms kvar pa combo-ursinnet, 0 = lugn
        is: Math.max(0, Math.round(p.iceSlowUntil - t)), // ms kvar pa Ice spikes-slow, 0 = normal fart
        dh: t < p.dioraShieldUntil ? Math.max(0, Math.round(p.dioraShieldHp)) : 0,
        du: Math.max(0, Math.round(p.dioraBuffUntil - t)),
        dpu: p.team === 'diora' ? p.dioraStoredPowerup : undefined,
        dt: p.team === 'diora' ? p.dioraTargetId : 0,
        dl: p.team === 'diora' ? (p.dioraLink === 'green' ? 1 : p.dioraLink === 'red' ? 2 : 0) : 0,
        dp: p.dioraChannel ? Math.max(0.01, clamp((t - p.dioraChannel.started) / ABILITY_TUNING.diora.panaceaDurationMs, 0, 1)) : 0,
        dpt: p.dioraChannel?.targetId ?? 0,
        sf: p.channel?.id === 'sunFire' ? Math.max(0.01, clamp((t - p.channel.started) / ABILITY_TUNING.sunFire.channelMaxMs, 0, 1)) : 0,
        cb: combo ? combo.index : -1, // pagaende combo, index i COMBO.list
        cs: combo ? combo.steps : 0, // hur manga steg som sitter
        cw: combo ? Math.max(0, Math.round(p.comboAt + COMBO.windowMs - t)) : 0, // ms kvar att fortsatta
        k: p.kills,
        de: p.deaths,
        rs: p.dead ? Math.max(0, p.respawnAt - t) : 0,
        cd: cooldownSnapshot(p, t),
      });
    }

    const pu = this.powerups.map((p) => ({ i: p.id, x: p.x, y: p.y, k: p.kind }));
    const pr = this.projectiles.map((p) => ({
      i: p.id,
      k: p.kind ?? 'axe',
      o: p.ownerId,
      tm: p.team,
      x: round(p.x),
      y: round(p.y),
      vx: round(p.vx),
      vy: round(p.vy),
      f: p.f,
      a: round(p.angle),
      w: p.w ? round(p.w) : undefined,
      h: p.h ? round(p.h) : undefined,
      s: p.strength ? round(p.strength) : undefined,
    }));
    const seq = ++this.snapshotSeq;
    this.viewHistory.set(seq, { time: t, players: new Map(players.map((p) => [p.i, {
      i: p.i, life: p.life, x: p.x, y: p.y, vx: p.vx, vy: p.vy, f: p.f, d: p.d,
    }])) });
    for (const [id, frame] of this.viewHistory) {
      if (t - frame.time <= LAGCOMP.historyMs) break;
      this.viewHistory.delete(id);
    }
    const individualScore = this.gameMode === GAME_MODES.freeForAll
      ? players.map((p) => ({ id: p.i, name: p.n, team: p.tm, kills: p.k, deaths: p.de }))
          .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.name.localeCompare(b.name))
      : [];
    const snap = { t: 'state', gameId: this.gameId, seq, simTime: t, tick: this.tick, players, score: this.score, individualScore, fx: this.fx, feed: this.feed, events: this.events, pu, pr };
    this.fx = [];
    this.feed = [];
    this.events = [];
    return snap;
  }

  teamCounts() {
    const counts = { cleo: 0, viking: 0 };
    for (const p of this.players.values()) {
      if (Object.hasOwn(counts, p.battleTeam)) counts[p.battleTeam]++;
    }
    return counts;
  }

  /** Lag med farre spelare, for "auto"-valet i lobbyn. */
  suggestTeam() {
    const c = this.teamCounts();
    if (c.cleo === c.viking) return TEAM_IDS[Math.floor(Math.random() * 2)];
    return c.cleo < c.viking ? 'cleo' : 'viking';
  }
}

/**
 * Traffytan for ett slag. Stracker sig MELEE.reach framat fran kroppens mitt -
 * ungefar sa langt som yxan syns na - och bakat till egen bakkant, sa att nagon
 * som star mitt ovanpa en alltid raknas. Hojden ar hela kroppen: traffar man
 * kroppen sa traffar man.
 */
function meleeBox(x, y, facing) {
  const cx = x + PLAYER.w / 2;
  const front = cx + facing * MELEE.reach;
  const back = cx - facing * (PLAYER.w / 2);
  return {
    x: Math.min(front, back),
    y: y + (PLAYER.h - MELEE.height) / 2,
    w: Math.abs(front - back),
    h: MELEE.height,
  };
}

function uppercutBox(p, cfg) {
  const cx = p.x + PLAYER.w / 2;
  const front = cx + p.facing * cfg.reach;
  const back = cx - p.facing * (PLAYER.w / 2);
  return {
    x: Math.min(front, back),
    y: p.y + (PLAYER.h - cfg.hitH) / 2,
    w: Math.abs(front - back),
    h: cfg.hitH,
  };
}

function sweptProjectileBox(pr, cfg) {
  const halfW = cfg.w / 2;
  const halfH = cfg.h / 2;
  return {
    x: Math.min(pr.px, pr.x) - halfW,
    y: Math.min(pr.py, pr.y) - halfH,
    w: Math.abs(pr.x - pr.px) + cfg.w,
    h: Math.abs(pr.y - pr.py) + cfg.h,
  };
}

function projectileConfig(pr) {
  const base =
    pr.kind === 'sun_fire' ? ABILITY_TUNING.sunFire : pr.kind === 'harpoon' ? ABILITY_TUNING.lasso : ABILITY_TUNING.axeThrow;
  return {
    lifeMs: pr.lifeMs ?? base.lifeMs,
    maxRange: pr.maxRange ?? base.maxRange,
    w: pr.w ?? base.w,
    h: pr.h ?? base.h,
    damageMin: pr.damageMin ?? base.damageMin,
    damageMax: pr.damageMax ?? base.damageMax,
    knockbackX: pr.knockbackX ?? base.knockbackX,
    knockbackY: pr.knockbackY ?? base.knockbackY,
    rotationSpeed: pr.rotationSpeed ?? base.rotationSpeed ?? 0,
  };
}

function isCenterPowerup(pu) {
  return Math.abs(pu.x - WORLD.w / 2) <= 90 && Math.abs(pu.y - WORLD.h / 2) <= 360;
}

function shieldChargeBox(p, cfg) {
  const cx = p.x + PLAYER.w / 2;
  const front = cx + p.facing * cfg.hitW;
  const back = cx - p.facing * (PLAYER.w / 2);
  return {
    x: Math.min(front, back),
    y: p.y + (PLAYER.h - cfg.hitH) / 2,
    w: Math.abs(front - back),
    h: cfg.hitH,
  };
}

function inSandCone(x, y, cx, cy, facing, cfg) {
  const forward = (x - cx) * facing;
  if (forward < 0 || forward > cfg.range) return false;
  const k = forward / cfg.range;
  const halfH = cfg.nearHalfHeight + (cfg.farHalfHeight - cfg.nearHalfHeight) * k;
  return Math.abs(y - cy) <= halfH;
}

/**
 * Hur manga steg av combon som sitter just nu. Matchar bakifran: de senaste
 * traffarna jamfors mot combons borjan, sa att en kedja som inleds med nagra
 * "fel" slag anda kan bli en combo langre fram.
 */
function matchedSteps(recent, seq) {
  for (let k = Math.min(recent.length, seq.length); k > 0; k--) {
    let ok = true;
    for (let i = 0; i < k; i++) {
      if (recent[recent.length - k + i] !== seq[i]) {
        ok = false;
        break;
      }
    }
    if (ok) return k;
  }
  return 0;
}

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function round(v) {
  return Math.round(v * 100) / 100;
}

const TRAINING_BOT_NAME = 'Training dummy';

/** Bandet mitt pa kartan som traningsdockan patrullerar i. */
function patrolBand(widthFrac) {
  const width = clamp(widthFrac, 0.1, 1) * WORLD.w;
  const half = width / 2;
  const center = WORLD.w / 2;
  return {
    minX: Math.max(0, center - half),
    maxX: Math.min(WORLD.w - PLAYER.w, center + half),
    dir: 1,
  };
}

function cooldownSnapshot(p, t) {
  const out = {};
  for (const slot of ACTION_SLOTS) {
    const left = Math.max(0, Math.round(p.cd[slot] - t));
    if (left > 0) out[slot] = left;
  }
  if (p.team === 'kaida') {
    const next = Math.min(...p.windStepRecharges.filter((readyAt) => readyAt > t));
    if (Number.isFinite(next)) out.a3 = Math.max(0, Math.round(next - t));
  }
  return out;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, k) {
  return a + (b - a) * k;
}

function randInt(min, max) {
  return Math.floor(min + Math.random() * (max - min + 1));
}
