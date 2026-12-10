import { Net } from '/js/net.js';
import { Renderer } from '/js/render.js?v=18';
import { AudioManager } from '/js/audio.js';
import { Hud } from '/js/hud.js';
import { AchievementsUi } from '/js/achievements.js';
import { SettingsUi } from '/js/settings.js';
import { initInput } from '/js/input.js';
import { MatchChat } from '/js/chat.js';
import { initGamepadCursor } from '/js/gamepad-cursor.js';
import { initSharedScreenCursors, localSeatColor } from '/js/shared-screen-cursors.js';
import { abilityText, initLobbyInfo, powerupDetails } from '/js/info.js';
import { CORVIN_PLAYSTYLE, fighterAccent, fighterAsset, fighterPresentationAsset } from '/js/fighter-presentation.js';
import {
  ACTION_SLOTS,
  ABILITIES,
  ABILITY_BINDS,
  ABILITY_TUNING,
  BACKSTAB,
  BATTLE_TEAMS,
  COMBO,
  CRIT,
  GAME_MODES,
  GAMEPAD_BINDS,
  LOCAL_SEAT_IDS,
  MAPS,
  MAP_VOTE_MS,
  MATCH_DURATION_MS,
  MATCH_MODES,
  MATCH_PHASES,
  MELEE,
  MELEE_ATTACKS,
  MELEE_BINDS,
  PERFORMANCE_TEST,
  POWERUP_KINDS,
  TEAMS,
  FIGHTERS,
  FIGHTER_IDS,
  fighterAvailable,
  TRAINING,
  mapLayoutFor,
  mapSoundtrackFor,
  mapThemeFor,
} from '/shared/constants.js';
import { inputCap, keycapFor, onBindingsChange } from '/js/keybinds.js';
import { abilityForPosition, onAbilityOrderChange, setAbilityOrderOwner } from '/js/ability-layout.js';

const net = new Net();
const stage = document.getElementById('stage');
const renderer = new Renderer(document.getElementById('canvas'));
const audio = new AudioManager({ getListener: () => net.self() });
const hud = new Hud();
const input = initInput(net, (action) => {
  audio.prime();
  if (ACTION_SLOTS.includes(action)) hud.flash(action);
});

const migrationGate = document.getElementById('legacy-migration');
const migrationKicker = document.getElementById('migration-kicker');
const migrationTitle = document.getElementById('migration-title');
const migrationCopy = document.getElementById('migration-copy');
const migrationClaim = document.getElementById('migration-claim');
const migrationForm = document.getElementById('migration-form');
const migrationProfileName = document.getElementById('migration-profile-name');
const migrationProfileStats = document.getElementById('migration-profile-stats');
const migrationUsername = document.getElementById('migration-username');
const migrationNameHelp = document.getElementById('migration-name-help');
const migrationPassword = document.getElementById('migration-password');
const migrationPasswordConfirm = document.getElementById('migration-password-confirm');
const migrationUseLogin = document.getElementById('migration-use-login');
const migrationCreateNew = document.getElementById('migration-create-new');
const migrationCreateConfirm = document.getElementById('migration-create-confirm');
const migrationCreateConfirmButton = document.getElementById('migration-create-confirm-button');
const migrationCreateCancel = document.getElementById('migration-create-cancel');
const migrationLogin = document.getElementById('migration-login');
const migrationLoginUsername = document.getElementById('migration-login-username');
const migrationLoginPassword = document.getElementById('migration-login-password');
const migrationForgotPassword = document.getElementById('migration-forgot-password');
const migrationPasswordReset = document.getElementById('migration-password-reset');
const migrationResetUsername = document.getElementById('migration-reset-username');
const migrationResetCode = document.getElementById('migration-reset-code');
const migrationResetPassword = document.getElementById('migration-reset-password');
const migrationResetPasswordConfirm = document.getElementById('migration-reset-password-confirm');
const migrationResetBack = document.getElementById('migration-reset-back');
const migrationForcedPassword = document.getElementById('migration-forced-password');
const migrationForcedPasswordValue = document.getElementById('migration-forced-password-value');
const migrationForcedPasswordConfirm = document.getElementById('migration-forced-password-confirm');
const migrationBack = document.getElementById('migration-back');
const migrationUseRegister = document.getElementById('migration-use-register');
const migrationRegister = document.getElementById('migration-register');
const migrationRegisterName = document.getElementById('migration-register-name');
const migrationRegisterPassword = document.getElementById('migration-register-password');
const migrationRegisterPasswordConfirm = document.getElementById('migration-register-password-confirm');
const migrationRegisterBack = document.getElementById('migration-register-back');
const migrationRecovery = document.getElementById('migration-recovery');
const migrationRecoveryCodes = document.getElementById('migration-recovery-codes');
const migrationCopyCodes = document.getElementById('migration-copy-codes');
const migrationContinue = document.getElementById('migration-continue');
const migrationError = document.getElementById('migration-error');
const lobby = document.getElementById('lobby');
const lobbyPlayerName = document.getElementById('lobby-player-name');
const lobbyError = document.getElementById('lobby-error');
const globalLobby = document.getElementById('global-lobby');
const matchList = document.getElementById('match-list');
const createMatchBtn = document.getElementById('create-match');
const trainingModeBtn = document.getElementById('training-mode');
const performanceModeBtn = document.getElementById('performance-mode');
const performanceSetup = document.getElementById('performance-setup');
const performanceForm = document.getElementById('performance-form');
const performanceClose = document.getElementById('performance-close');
const performanceMaxBots = document.getElementById('performance-max-bots');
const openAchievementsBtn = document.getElementById('open-achievements');
const achievementsView = document.getElementById('achievements-view');
const openSettingsBtn = document.getElementById('open-settings');
const logoutBtn = document.getElementById('logout');
const adminPanelLink = document.getElementById('admin-panel-link');
const settingsView = document.getElementById('settings-view');
const matchRoom = document.getElementById('match-room');
const matchRoomTitle = document.getElementById('match-room-title');
const matchRoomPhase = document.getElementById('match-room-phase');
const matchPlayerList = document.getElementById('match-player-list');
const characterSelect = document.getElementById('character-select');
const gameModeSetting = document.getElementById('game-mode-setting');
const gameModeOwner = document.getElementById('game-mode-owner');
const battleTeamSelect = document.getElementById('battle-team-select');
const battleTeamSwap = document.getElementById('battle-team-swap');
const readyToggle = document.getElementById('ready-toggle');
const sharedScreenToggle = document.getElementById('shared-screen-toggle');
const startMatchBtn = document.getElementById('start-match');
const resetMatchBtn = document.getElementById('reset-match');
const mapVote = document.getElementById('map-vote');
const mapVoteList = document.getElementById('map-vote-list');
const mapVoteTimer = document.getElementById('map-vote-timer');
const mapVoteStep = document.getElementById('map-vote-step');
const mapVoteTitle = document.getElementById('map-vote-title');
const mapVoteClock = document.getElementById('map-vote-clock');
const mapVoteFoot = document.querySelector('.map-vote-foot');
const mapLockBtn = document.getElementById('map-lock');
const roundResults = document.getElementById('round-results');
const roundResultScore = document.getElementById('round-result-score');
const roundResultNote = document.getElementById('round-result-note');
const roundResultTitle = document.getElementById('round-result-title');
const roundResultPodium = document.getElementById('round-result-podium');
const leaveMatchBtn = document.getElementById('leave-match');
const viewAchievementsResultBtn = document.getElementById('view-achievements-result');
const leaveMatchFallback = document.getElementById('leave-match-fallback');
const fightOverlay = document.getElementById('fight-overlay');
const fightCopy = document.getElementById('fight-copy');
const spriteLoading = document.getElementById('sprite-loading');
const spriteLoadingCopy = document.getElementById('sprite-loading-copy');
const connEl = document.getElementById('conn');
const leaveBtn = document.getElementById('leave');
const matchClock = document.getElementById('match-clock');
const scoreboard = document.getElementById('scoreboard');
const boardBody = document.getElementById('lobby-board-body');
const playerCard = document.getElementById('player-card');
const fighterProfile = document.getElementById('fighter-profile');
const fighterProfileBack = document.getElementById('fighter-profile-back');
const fighterProfileImg = document.getElementById('fighter-profile-img');
const fighterProfileRank = document.getElementById('fighter-profile-rank');
const fighterProfileName = document.getElementById('fighter-profile-name');
const fighterProfileRating = document.getElementById('fighter-profile-rating');
const fighterProfileRatingLabel = document.getElementById('fighter-profile-rating-label');
const fighterProfileRecord = document.getElementById('fighter-profile-record');
const fighterProfileTabs = document.getElementById('fighter-profile-tabs');
const fighterProfileTiles = document.getElementById('fighter-profile-tiles');
const myProfileBtn = document.getElementById('my-profile');
const openInstructionsBtn = document.getElementById('open-instructions');
const gameInstructionsBtn = document.getElementById('game-instructions');
const trainingSwitch = document.getElementById('training-switch');
const trainingBotsForm = document.getElementById('training-bots-form');
const trainingBotCount = document.getElementById('training-bot-count');
const instructionsOverlay = document.getElementById('instructions-overlay');
const instructionsCloseBtn = document.getElementById('instructions-close');
const instructionsTabs = [...document.querySelectorAll('[data-help-team]')];
const instructionsSectionTabs = [...document.querySelectorAll('[data-help-section]')];
const instructionsPanels = [...document.querySelectorAll('.instructions-panel')];
const instructionsGameplay = document.getElementById('instructions-gameplay');
const instructionsBasics = document.getElementById('instructions-basics');
const instructionsAbilities = document.getElementById('instructions-abilities');
const instructionsPowerups = document.getElementById('instructions-powerups');
const instructionsComboGuide = document.getElementById('instructions-combo-guide');
const instructionsCombos = document.getElementById('instructions-combos');
const instructionsVideo = document.querySelector('.instructions-video');

const TRANSITION_MS = 620;
const DEBUG_PARAMS = new URLSearchParams(location.search);
const PERFORMANCE_PATH = location.pathname.replace(/\/+$/, '') === '/performance-test';
// Only the dedicated, locally opened performance page exposes this control.
if (performanceModeBtn) performanceModeBtn.hidden = !PERFORMANCE_PATH;
const AUDIO_DEBUG = DEBUG_PARAMS.has('audioDebug');
const NET_DEBUG = PERFORMANCE_PATH || DEBUG_PARAMS.has('netDebug') || localStorage.getItem('vvc.netDebug') === '1';
const LOCAL_PERFORMANCE_TEST = (PERFORMANCE_PATH || DEBUG_PARAMS.has('performanceTest'))
  && ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
const NET_LOG_SAMPLE_MS = 1000;
const NET_LOG_MAX_ROWS = 3600;
// The exported file is a test report, not just a packet trace. Keep a
// versioned description of the load-test setup in its first (meta) row so a
// result remains comparable after it has been moved away from the game UI.
const NET_LOG_VERSION = 2;
const renderFrameSamples = [];
const frameIntervalSamples = [];
let performanceSetupAutoOpened = false;
const ROW_ACCENTS = ['#ff4d9d', '#4dc3ff', '#ffd166', '#ff86bf'];
const MAP_TONES = {
  arena_01: '#ffd166',
  nile: '#ffd166',
  fjord: '#4dc3ff',
  deep_forest: '#7cf5b0',
  ivory_city: '#f0e6c8',
};
const WIPES = {
  lobby: { type: 'blade', a: '#0a0f1e', b: '#182238', vs: true },
  matchRoom: { type: 'blade', a: '#ff4d9d', b: '#4dc3ff', vs: true },
  mapVote: { type: 'blade', a: '#ffd166', b: '#ff9f43', vs: false },
  results: { type: 'blade', a: '#0a0f1e', b: '#151d34', vs: true },
  countdown: { type: 'flash', color: 'rgba(255,209,102,0.9)' },
};
const SCREEN_PROMPT_DELAY_MS = 1500;
const MENU_SOUNDTRACK = {
  id: 'mainMenuTheme',
  url: '/assets/audio/soundtracks/main_menu_theme.ogg',
  volume: 0.24,
  fadeInMs: 1400,
  fadeOutMs: 650,
  resume: true,
};
const MENU_MUSIC_PHASES = new Set([MATCH_PHASES.matchLobby, MATCH_PHASES.mapVote, MATCH_PHASES.results]);
const CHARACTER_IDS = FIGHTER_IDS;
characterSelect.querySelector('[data-character="corvin"]').title = CORVIN_PLAYSTYLE;
const availableFighters = () => CHARACTER_IDS.filter(id => fighterAvailable(id, net.match));
const HOST_SEAT_ID = LOCAL_SEAT_IDS[0] ?? 'P1';
const SHARED_PAD_WAKE_DEADZONE = 0.65;
const SHARED_PAD_BUTTON_DEADZONE = 0.5;
const SHARED_CONFIRM_BUTTON = GAMEPAD_BINDS.jump.button ?? 0;
const SHARED_CLICK_BUTTON = 2;
const SHARED_CANCEL_BUTTON = 1;
const SHARED_TEAM_ONE_BUTTON = 4;
const SHARED_TEAM_TWO_BUTTON = 5;
const SHARED_WAKE_BUTTONS = new Set([SHARED_CONFIRM_BUTTON, SHARED_CLICK_BUTTON, SHARED_CANCEL_BUTTON, 12, 13, 14, 15]);

const clientId = loadClientId();
let currentName = localStorage.getItem('vvc.name') ?? '';
let currentView = 'lobby';
let leaderboardEntries = new Map();
let hoverCardId = 0;
let openProfileId = 0;
let hideCardTimer = 0;
let lastMatchPhase = '';
let fightFlashUntil = 0;
let wiping = false;
let lastFightText = '';
let lastFightMode = '';
let achievementsReturnView = 'lobby';
let settingsReturnView = 'lobby';
let screenPromptTimer = 0;
let screenPromptKey = '';
let activeWipeSwap = null;
let activeWipeHasSwapped = false;
let fighterSpritesReady = false;
let fighterSpriteLoadError = null;
let renderedMatchIds = null;
let renderedMapVoteScope = '';
let renderedMapVoteKeys = new Set();
let instructionsTeam = 'cleo';
let instructionsSection = 'gameplay';
let instructionsFocusReturn = null;
let pendingLegacyMigration = false;
const sharedSeatInput = {
  frame: 0,
  lastFrame: 0,
  pads: new Map(),
  mapCursorBySeat: new Map(),
  pendingGamepads: new Set(),
  pendingConnections: new Set(),
};

renderer.ready
  .then(() => {
    fighterSpritesReady = true;
    syncSpriteLoading();
    if (currentView !== 'game') return;
    if (net.match) syncGameAccess(net.match);
    else input.enable(); // stod for den aldre direkta join-vagen
  })
  .catch((error) => {
    fighterSpriteLoadError = error;
    console.error('Fighter graphics failed to load:', error);
    syncSpriteLoading();
  });

const achievementsUi = new AchievementsUi({
  now: () => net.serverNow(),
  playerName: () => currentName,
  onBack: closeAchievements,
  onViewAll: openAchievements,
});

const settingsUi = new SettingsUi({ audio, onBack: closeSettings });
const gamepadCursor = initGamepadCursor();
const sharedScreenCursors = initSharedScreenCursors({
  initialTarget: (seat) => {
    if (net.match?.phase === MATCH_PHASES.mapVote) {
      const maps = net.match.mapVotes?.length ? net.match.mapVotes : net.match.maps ?? [];
      const map = mapAtSeatCursor(seat, maps);
      return mapVoteList.querySelector(`[data-map-id="${map?.id}"]`);
    }
    const fighters = availableFighters();
    const fighter = seat.character || fighters[defaultSeatCursor(seat.id)] || fighters[0];
    return characterSelect.querySelector(`[data-character="${fighter}"]`);
  },
  canActivate: canActivateSharedPointerTarget,
});
const sharedSeatLocks = document.getElementById('shared-seat-locks');
const sharedMapLocks = document.getElementById('shared-map-locks');
const sharedSeatHint = document.getElementById('shared-seat-hint');
const matchChat = new MatchChat({
  send: (text) => net.sendChat(text),
  selfId: () => net.sessionId,
  canUse: () => !wiping && (!instructionsOverlay || instructionsOverlay.hidden)
    && !trainingBotsForm?.contains(document.activeElement),
  onGameTypingChange: (typing) => input.setKeyboardEnabled(!typing),
});

initLobbyInfo();
initPlayerCard();
initInstructions();
initAudioDebug();
const netDebug = initNetDebug(NET_DEBUG);
initMenuClicks();
setView('lobby');
syncMatchMusic(null);

migrationForm?.addEventListener('submit', submitLegacyMigration);
migrationLogin?.addEventListener('submit', submitMigrationLogin);
migrationPasswordReset?.addEventListener('submit', submitPasswordReset);
migrationForcedPassword?.addEventListener('submit', submitForcedPasswordChange);
migrationRegister?.addEventListener('submit', submitRegistration);
migrationUseLogin?.addEventListener('click', () => showMigrationLogin(true));
migrationCreateNew?.addEventListener('click', showLegacyRegistrationConfirmation);
migrationCreateConfirmButton?.addEventListener('click', () => showRegistration(true));
migrationCreateCancel?.addEventListener('click', () => showMigrationLogin(false));
migrationForgotPassword?.addEventListener('click', showPasswordReset);
migrationResetBack?.addEventListener('click', () => showMigrationLogin(true));
migrationBack?.addEventListener('click', () => showMigrationLogin(false));
migrationUseRegister?.addEventListener('click', () => showRegistration(false));
migrationRegisterBack?.addEventListener('click', () => showMigrationLogin(!pendingLegacyMigration));
migrationCopyCodes?.addEventListener('click', async () => {
  await navigator.clipboard?.writeText(migrationRecoveryCodes.textContent).catch(() => {});
  migrationCopyCodes.textContent = 'Copied';
});
migrationContinue?.addEventListener('click', () => location.reload());
logoutBtn?.addEventListener('click', logout);

createMatchBtn.addEventListener('click', () => {
  lobbyError.textContent = '';
  net.createMatch();
});

trainingModeBtn?.addEventListener('click', () => {
  lobbyError.textContent = '';
  net.createMatch({ training: true });
});

performanceModeBtn?.addEventListener('click', openPerformanceSetup);
performanceClose?.addEventListener('click', closePerformanceSetup);
performanceSetup?.addEventListener('click', (event) => {
  if (event.target === performanceSetup) closePerformanceSetup();
});
performanceForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const maxBots = Math.max(
    PERFORMANCE_TEST.minBots,
    Math.min(PERFORMANCE_TEST.maxBots, Math.round(Number(performanceMaxBots?.value) || PERFORMANCE_TEST.defaultBots)),
  );
  if (performanceMaxBots) performanceMaxBots.value = String(maxBots);
  lobbyError.textContent = '';
  closePerformanceSetup();
  net.createMatch({ performance: true, maxBots });
});

function openPerformanceSetup() {
  if (!performanceSetup) return;
  performanceSetup.hidden = false;
  const saved = Number(localStorage.getItem('vvc.performanceBots'));
  const value = Number.isInteger(saved) ? saved : PERFORMANCE_TEST.defaultBots;
  if (performanceMaxBots) {
    performanceMaxBots.value = String(Math.max(PERFORMANCE_TEST.minBots, Math.min(PERFORMANCE_TEST.maxBots, value)));
    window.setTimeout(() => performanceMaxBots.focus(), 0);
  }
}

function closePerformanceSetup() {
  if (!performanceSetup) return;
  performanceSetup.hidden = true;
  const value = Math.round(Number(performanceMaxBots?.value));
  if (Number.isInteger(value)) localStorage.setItem('vvc.performanceBots', String(value));
}

function maybeOpenPerformanceSetup() {
  if (performanceSetupAutoOpened || !DEBUG_PARAMS.has('performanceTest') || net.match) return;
  performanceSetupAutoOpened = true;
  openPerformanceSetup();
}

trainingSwitch?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-training-character]');
  if (!btn || btn.disabled) return;
  net.trainingSwitchCharacter(btn.dataset.trainingCharacter);
});

// Panelens klick och siffertangenter ska inte utfora attacker i arenan.
for (const type of ['mousedown', 'mouseup']) {
  trainingSwitch?.addEventListener(type, (event) => event.stopPropagation());
}
trainingBotsForm?.addEventListener('focusin', () => input.setKeyboardEnabled(false));
trainingBotsForm?.addEventListener('focusout', (event) => {
  if (!trainingBotsForm.contains(event.relatedTarget)) input.setKeyboardEnabled(!matchChat.gameTyping);
});
trainingBotsForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const count = trainingBotCount.valueAsNumber;
  if (!isTrainingMatch(net.match) || !Number.isInteger(count) || count < 0 || count > TRAINING.maxBots) return;
  audio.playMenuClick();
  net.setTrainingBotCount(count);
  document.activeElement?.blur();
});

openAchievementsBtn?.addEventListener('click', () => openAchievements());
viewAchievementsResultBtn?.addEventListener('click', () => openAchievements());
openSettingsBtn?.addEventListener('click', () => openSettings());

matchList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-join-match]');
  if (!btn) return;
  lobbyError.textContent = '';
  net.joinMatch(btn.dataset.joinMatch);
});

characterSelect.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-character]');
  if (!btn || btn.disabled) return;
  lobbyError.textContent = '';
  if (isSharedScreenMatch(net.match)) net.setLocalSeatCharacter(HOST_SEAT_ID, btn.dataset.character);
  else net.setCharacter(btn.dataset.character);
});

gameModeSetting?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-game-mode]');
  if (!btn || btn.disabled || !net.match) return;
  lobbyError.textContent = '';
  net.setGameMode(btn.dataset.gameMode);
});

battleTeamSelect?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-battle-team]');
  if (!btn || btn.disabled || !net.match) return;
  lobbyError.textContent = '';
  if (isSharedScreenMatch(net.match)) net.setLocalSeatBattleTeam(HOST_SEAT_ID, btn.dataset.battleTeam);
  else net.setBattleTeam(btn.dataset.battleTeam);
});

battleTeamSwap?.addEventListener('click', () => {
  const match = net.match;
  if (!match) return;
  const source = isSharedScreenMatch(match) ? localSeatById(match, HOST_SEAT_ID) : currentMatchPlayer(match);
  const next = source?.battleTeam === 'viking' ? 'cleo' : 'viking';
  if (isSharedScreenMatch(match)) net.setLocalSeatBattleTeam(HOST_SEAT_ID, next);
  else net.setBattleTeam(next);
});

readyToggle.addEventListener('click', () => {
  const match = net.match;
  const sharedScreen = isSharedScreenMatch(match);
  const me = sharedScreen ? localSeatById(match, HOST_SEAT_ID) : currentMatchPlayer(match);
  if (!me) return;
  lobbyError.textContent = '';
  if (sharedScreen) net.setLocalSeatReady(HOST_SEAT_ID, !me.ready);
  else net.setReady(!me.ready);
});

sharedScreenToggle?.addEventListener('click', () => {
  const match = net.match;
  if (!match) return;
  lobbyError.textContent = '';
  net.setSharedScreenMode(!isSharedScreenMatch(match));
});

startMatchBtn.addEventListener('click', () => {
  lobbyError.textContent = '';
  net.startMatch();
});

resetMatchBtn.addEventListener('click', () => {
  lobbyError.textContent = '';
  net.resetMatch();
});

mapLockBtn?.addEventListener('click', () => {
  const match = net.match;
  if (match?.phase !== MATCH_PHASES.mapVote) return;
  if (isSharedScreenMatch(match)) {
    const seat = localSeatById(match, HOST_SEAT_ID);
    const mapId = seat && mapAtSeatCursor(seat, match.mapVotes?.length ? match.mapVotes : match.maps ?? [])?.id;
    if (mapId) net.voteLocalSeatMap(HOST_SEAT_ID, mapId);
    return;
  }

  const me = currentMatchPlayer(match);
  const mapId = me?.mapVote ?? match.mapVotes?.[0]?.id ?? match.maps?.[0]?.id;
  if (mapId) net.voteMap(mapId);
});

mapVoteList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-map-id]');
  if (!btn || btn.disabled) return;
  lobbyError.textContent = '';
  if (isSharedScreenMatch(net.match)) selectSharedSeatMap(HOST_SEAT_ID, btn.dataset.mapId);
  else net.voteMap(btn.dataset.mapId);
});

for (const group of [sharedSeatLocks, sharedMapLocks]) {
  group?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-lock-seat]');
    if (!button || button.disabled || button.dataset.lockSeat !== HOST_SEAT_ID) return;
    lockSharedSeat(HOST_SEAT_ID);
  });
}

leaveBtn.addEventListener('click', leaveCurrentMatch);

function leaveCurrentMatch() {
  const keepMenuMusic = net.match?.phase !== MATCH_PHASES.playing;
  if (net.match) net.leaveMatch();
  else net.leave();
  clearScreenPrompt();
  audio.stopAllLoops({ keepMusicIntent: keepMenuMusic, preserveMusic: keepMenuMusic });
  playWipe(WIPES.lobby, () => {
    renderMatchRoom(null);
    setView('lobby');
    syncMatchMusic(null);
  });
}

leaveMatchFallback?.addEventListener('click', leaveCurrentMatch);

leaveMatchBtn.addEventListener('click', leaveCurrentMatch);

// ---------------------------------------------------------------- natverk

net.on('welcome', (msg) => {
  renderMatches(msg.matches ?? []);
});

net.on('identified', (msg) => {
  setAbilityOrderOwner(msg.profileId);
  currentName = msg.name;
  localStorage.setItem('vvc.name', currentName);
  renderMatches(msg.matches ?? []);
  applyMatchUpdate(msg.match ?? null);
  maybeOpenPerformanceSetup();
});

net.on('lobby', (msg) => {
  setAbilityOrderOwner(msg.me?.profileId ?? net.profileId);
  if (msg.me?.name) currentName = msg.me.name;
  if (msg.lb) renderLeaderboard(msg.lb);
  renderMatches(msg.matches ?? []);
  // Lobby-paket ar globala sammanfattningar som alla anslutna klienter far.
  // Matchens egna `match`/`gameReady`-paket ager routing och transitions; annars
  // skulle en orelaterad lobbyandring animera om varenda klients aktuella vy.
});

net.on('match', (match) => {
  const previousPhase = lastMatchPhase;
  applyMatchUpdate(match, previousPhase);
});
net.on('chat', (message) => matchChat.receive(message));

net.on('appError', (msg) => {
  const target = migrationGate && !migrationGate.hidden ? migrationError : lobbyError;
  target.textContent = msg.message ?? 'Something went wrong.';
});

net.on('leaderboard', renderLeaderboard);
net.on('profile', (profile) => {
  achievementsUi.setProfile(profile);
  if (myProfileBtn) myProfileBtn.hidden = !profile?.id;
  if (openProfileId && openProfileId === profile?.id) renderProfile(openProfileId);
});
net.on('achievementStats', (stats) => achievementsUi.setAchievementStats(stats));
net.on('achievementUnlocked', (msg) => achievementsUi.unlock(msg.achievements ?? [], msg.profile ?? null));

// Legacy-vagen finns kvar tills matchlobbyn faktiskt startar spelet.
net.on('joined', ({ team, profileId }) => {
  setAbilityOrderOwner(profileId ?? net.profileId);
  setView('game');
  hud.setTeam(team);
  leaveBtn.hidden = false;
  if (fighterSpritesReady) input.enable();
  document.activeElement?.blur();
});

net.on('gameReady', ({ team, match, localPlayers }) => {
  setAbilityOrderOwner(net.profileId);
  achievementsUi.clearMatch();
  const previousPhase = lastMatchPhase;
  applyMatchUpdate(match, previousPhase, () => {
    // Taket forst: setTeam laser av det nar rutornas nedrakning byggs.
    hud.setCooldownCap(isTrainingMatch(match) ? TRAINING.abilityCooldownMs : 0);
    if (localPlayers?.length) hud.setSharedMode(true);
    else hud.setTeam(team);
    syncGameAccess(match);
    document.activeElement?.blur();
  });
});

net.on('fx', (fx) => {
  renderer.addFx(fx);
  audio.playFx(fx);
  if (AUDIO_DEBUG && isAudioDebugFx(fx)) console.log('audio fx', fx, audio.status());
});
net.on('kill', (kill) => hud.addKill(kill));

net.on('open', () => {
  connEl.hidden = true;
  if (currentName) net.identify(currentName, clientId);
});

net.on('close', () => {
  connEl.hidden = false;
  connEl.textContent = 'Lost connection - reconnecting...';
  input.disable();
  audio.stopAllLoops();
  hud.hide();
});

if (await initLegacyMigration()) net.connect();

// ------------------------------------------------------------- renderloop

let lastFrame = performance.now();
let lastMenuUpdate = 0;

function frame(now) {
  // Menyerna tacker arenan helt. Att rita den dar belastar datorn utan att
  // spelaren ser en enda pixel, och kan stora videouppspelning i andra fonster.
  if (document.hidden) {
    requestAnimationFrame(frame);
    return;
  }
  if (currentView !== 'game') {
    audio.syncSakuraWeather();
    if (now - lastMenuUpdate >= 100) {
      lastMenuUpdate = now;
      const arena = currentArena();
      renderer.setArena(arena.asset, arena.theme); // ladda kartan fore matchstart
      renderer.setMapLayout(arena.layout);
      audio.sync([]);
      updatePhaseTimers();
      netDebug.update(now);
    }
    requestAnimationFrame(frame);
    return;
  }

  // Visa aldrig spelare innan bada lagens riktiga idle-sprites finns. Det ar
  // just i detta korta fonster som den gamla reservfiguren tidigare blinkade.
  if (!fighterSpritesReady) {
    audio.syncSakuraWeather();
    updatePhaseTimers();
    netDebug.update(now);
    requestAnimationFrame(frame);
    return;
  }

  // Ett ofokuserat spelfonster far fortsatt visa matchen, men behover inte
  // konkurrera med t.ex. en video i det aktiva fonstret om 60 bildrutor/s.
  if (!document.hasFocus() && now - lastFrame < 50) {
    requestAnimationFrame(frame);
    return;
  }
  const dt = Math.min(now - lastFrame, 100);
  lastFrame = now;
  const frameWorkStarted = performance.now();

  const players = net.sample();
  audio.sync(players);
  const arena = currentArena();
  renderer.setArena(arena.asset, arena.theme);
  renderer.setMapLayout(arena.layout);
  renderer.updateSakuraWeather(net.match);
  audio.syncSakuraWeather(renderer.sakuraWeather);
  renderer.draw(players, net.powerups, net.sampleProjectiles(), net.localPlayerIds(), dt, {
    bolts: net.sampleCorvinBolts(),
    freeForAll: isFreeForAllMatch(net.match),
    seats: net.localPlayers,
  });

  hud.updateScore(net.score, isFreeForAllMatch(net.match) ? net.individualScore : null);
  if (isSharedScreenMatch(net.match) && net.localPlayers.size) {
    hud.updateShared(net.localSelfPlayers(), sharedSeatsFor(net.match), input.isSelfCasting);
  } else {
    const me = net.self();
    if (me) {
      hud.sync(me, input.isSelfCasting());
      hud.updateSelf(me);
    }
  }
  hud.update(dt);
  updatePhaseTimers();
  noteRenderFrame(now, performance.now() - frameWorkStarted, dt);
  netDebug.update(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function noteRenderFrame(now, durationMs, intervalMs) {
  renderFrameSamples.push({ t: now, value: durationMs });
  frameIntervalSamples.push({ t: now, value: intervalMs });
  trimFrameSamples(now);
}

function trimFrameSamples(now) {
  while (renderFrameSamples.length && now - renderFrameSamples[0].t > 5000) renderFrameSamples.shift();
  while (frameIntervalSamples.length && now - frameIntervalSamples[0].t > 5000) frameIntervalSamples.shift();
}

function frameSampleStats(samples) {
  const values = samples.map((sample) => sample.value).sort((a, b) => a - b);
  const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  const percentile = (fraction) => values[Math.max(0, Math.ceil(values.length * fraction) - 1)] ?? 0;
  return { average, p95: percentile(0.95), p99: percentile(0.99), count: values.length };
}

function clientMetricsSnapshot(now = performance.now()) {
  trimFrameSamples(now);
  const render = frameSampleStats(renderFrameSamples);
  const interval = frameSampleStats(frameIntervalSamples);
  return {
    ...net.metricsSnapshot(),
    fps: interval.average > 0 ? 1000 / interval.average : 0,
    frameMsAvg: render.average,
    frameMsP95: render.p95,
    frameMsP99: render.p99,
    frameIntervalMsAvg: interval.average,
    frameIntervalMsP95: interval.p95,
    frameSamples: render.count,
  };
}

// ------------------------------------------------------------------ vyer

async function initLegacyMigration() {
  if (!migrationGate) return false;
  if (LOCAL_PERFORMANCE_TEST) {
    currentName = 'Performance observer';
    migrationGate.hidden = true;
    setView('lobby');
    return true;
  }
  try {
    const state = await authRequest('/api/auth/state', { clientId });
    if (state.authenticated) {
      if (state.session.mustChangePassword) {
        showForcedPasswordChange();
        return false;
      }
      currentName = state.session.username;
      if (adminPanelLink) adminPanelLink.hidden = state.session.role !== 'admin';
      localStorage.setItem('vvc.name', currentName);
      migrationGate.hidden = true;
      setView('lobby');
      return true;
    }
    if (!state.migration) {
      pendingLegacyMigration = false;
      setMigrationPresentation(false);
      migrationTitle.textContent = 'Sign in';
      migrationCopy.textContent = '';
      showMigrationLogin(true);
      return false;
    }
    const profile = state.migration;
    pendingLegacyMigration = true;
    setMigrationPresentation(true);
    migrationTitle.textContent = 'Protect your existing fighter';
    migrationCopy.textContent = 'This browser contains an older profile. Migration is required before that profile can be used again.';
    migrationProfileName.textContent = profile.displayName;
    migrationProfileStats.textContent = [
      `${profile.points} points`, `${profile.kills} kills`, `${profile.deaths} deaths`,
      `${profile.matches} matches`, `${profile.achievements} achievements`, formatPlayTime(profile.playMs),
    ].join(' · ');
    migrationUsername.value = profile.displayName;
    migrationUsername.readOnly = profile.nameAvailable;
    migrationNameHelp.hidden = profile.nameAvailable;
    migrationNameHelp.textContent = profile.nameIssue === 'taken'
      ? 'Another account already uses this player name. Choose a new name to migrate this profile.'
      : 'This old name cannot be used for sign-in. Choose a new player name to migrate this profile.';
    migrationClaim.hidden = false;
    (profile.nameAvailable ? migrationPassword : migrationUsername).focus();
    return false;
  } catch (error) {
    setMigrationPresentation(false);
    migrationTitle.textContent = 'Profile check failed';
    migrationCopy.textContent = 'The server could not safely check your old profile. Reload the page to try again.';
    migrationCopy.hidden = false;
    migrationError.textContent = error.message;
    return false;
  }
}

async function submitLegacyMigration(event) {
  event.preventDefault();
  migrationError.textContent = '';
  if (migrationPassword.value !== migrationPasswordConfirm.value) {
    migrationError.textContent = 'The passwords do not match.';
    migrationPasswordConfirm.focus();
    return;
  }
  setFormBusy(migrationForm, true);
  try {
    const result = await authRequest('/api/auth/migrate', {
      clientId, name: migrationUsername.value, password: migrationPassword.value,
    });
    currentName = result.displayName;
    localStorage.setItem('vvc.name', currentName);
    migrationForm.reset();
    migrationClaim.hidden = true;
    migrationCreateConfirm.hidden = true;
    migrationLogin.hidden = true;
    migrationPasswordReset.hidden = true;
    migrationRegister.hidden = true;
    migrationRecoveryCodes.textContent = result.recoveryCodes.join('\n');
    migrationRecovery.hidden = false;
    migrationTitle.textContent = 'Migration complete';
    migrationCopy.textContent = 'Your fighter is now connected to your new account.';
    migrationCopyCodes.focus();
  } catch (error) {
    if (error.code === 'USERNAME_TAKEN') {
      migrationUsername.readOnly = false;
      migrationNameHelp.hidden = false;
      migrationNameHelp.textContent = 'Another account just claimed this player name. Choose a new name to continue.';
      migrationUsername.focus();
    }
    migrationError.textContent = error.message;
  } finally {
    setFormBusy(migrationForm, false);
  }
}

async function submitMigrationLogin(event) {
  event.preventDefault();
  migrationError.textContent = '';
  setFormBusy(migrationLogin, true);
  try {
    await authRequest('/api/auth/login', {
      username: migrationLoginUsername.value, password: migrationLoginPassword.value,
    });
    location.reload();
  } catch (error) {
    migrationError.textContent = error.message;
    setFormBusy(migrationLogin, false);
  }
}

async function submitPasswordReset(event) {
  event.preventDefault();
  migrationError.textContent = '';
  if (migrationResetPassword.value !== migrationResetPasswordConfirm.value) {
    migrationError.textContent = 'The passwords do not match.';
    migrationResetPasswordConfirm.focus();
    return;
  }
  setFormBusy(migrationPasswordReset, true);
  try {
    await authRequest('/api/auth/reset-password', {
      username: migrationResetUsername.value,
      recoveryCode: migrationResetCode.value,
      newPassword: migrationResetPassword.value,
    });
    migrationLoginUsername.value = migrationResetUsername.value;
    migrationLoginPassword.value = '';
    migrationPasswordReset.reset();
    showMigrationLogin(true);
    migrationTitle.textContent = 'Password reset';
    migrationCopy.textContent = 'Your password has been changed. Sign in with your new password.';
    migrationCopy.hidden = false;
    migrationLoginPassword.focus();
  } catch (error) {
    migrationError.textContent = error.message;
  } finally {
    setFormBusy(migrationPasswordReset, false);
  }
}

async function submitForcedPasswordChange(event) {
  event.preventDefault();
  migrationError.textContent = '';
  if (migrationForcedPasswordValue.value !== migrationForcedPasswordConfirm.value) {
    migrationError.textContent = 'The passwords do not match.';
    migrationForcedPasswordConfirm.focus();
    return;
  }
  setFormBusy(migrationForcedPassword, true);
  try {
    const result = await authRequest('/api/auth/change-temporary-password', {
      newPassword: migrationForcedPasswordValue.value,
    });
    migrationForcedPassword.reset();
    migrationForcedPassword.hidden = true;
    showRecoveryCodes(result.recoveryCodes, 'Password changed', 'Save your new recovery codes before continuing.');
  } catch (error) {
    migrationError.textContent = error.message;
  } finally {
    setFormBusy(migrationForcedPassword, false);
  }
}

function showForcedPasswordChange() {
  migrationClaim.hidden = true;
  migrationCreateConfirm.hidden = true;
  migrationLogin.hidden = true;
  migrationPasswordReset.hidden = true;
  migrationRegister.hidden = true;
  migrationRecovery.hidden = true;
  migrationForcedPassword.hidden = false;
  setMigrationPresentation(false);
  migrationTitle.textContent = 'Choose a new password';
  migrationCopy.textContent = 'An administrator issued a temporary password for this account.';
  migrationCopy.hidden = false;
  migrationForcedPasswordValue.focus();
}

async function submitRegistration(event) {
  event.preventDefault();
  migrationError.textContent = '';
  if (migrationRegisterPassword.value !== migrationRegisterPasswordConfirm.value) {
    migrationError.textContent = 'The passwords do not match.';
    migrationRegisterPasswordConfirm.focus();
    return;
  }
  setFormBusy(migrationRegister, true);
  try {
    const result = await authRequest('/api/auth/register', {
      name: migrationRegisterName.value,
      password: migrationRegisterPassword.value,
    });
    currentName = result.displayName;
    localStorage.setItem('vvc.name', currentName);
    migrationRegister.reset();
    migrationRegister.hidden = true;
    showRecoveryCodes(result.recoveryCodes, 'Account created', 'Your new fighter is ready.');
  } catch (error) {
    migrationError.textContent = error.message;
  } finally {
    setFormBusy(migrationRegister, false);
  }
}

async function logout() {
  logoutBtn.disabled = true;
  try {
    await authRequest('/api/auth/logout', {});
    location.reload();
  } catch (error) {
    lobbyError.textContent = error.message;
    logoutBtn.disabled = false;
  }
}

function showMigrationLogin(show) {
  migrationError.textContent = '';
  migrationClaim.hidden = show;
  migrationCreateConfirm.hidden = true;
  migrationLogin.hidden = !show;
  migrationPasswordReset.hidden = true;
  migrationForcedPassword.hidden = true;
  migrationRegister.hidden = true;
  migrationTitle.textContent = show
    ? pendingLegacyMigration ? 'Sign in to another account' : 'Sign in'
    : 'Protect your existing fighter';
  migrationCopy.hidden = !pendingLegacyMigration || show;
  if (pendingLegacyMigration && show) {
    migrationCopy.textContent = 'Your old profile will remain locked until you migrate it.';
  }
  if (migrationBack) migrationBack.hidden = show && !pendingLegacyMigration;
  if (migrationUseRegister) migrationUseRegister.hidden = pendingLegacyMigration;
  (show ? migrationLoginUsername : migrationUsername.readOnly ? migrationPassword : migrationUsername).focus();
}

function showPasswordReset() {
  migrationError.textContent = '';
  migrationClaim.hidden = true;
  migrationCreateConfirm.hidden = true;
  migrationLogin.hidden = true;
  migrationPasswordReset.hidden = false;
  migrationRegister.hidden = true;
  migrationRecovery.hidden = true;
  setMigrationPresentation(false);
  migrationTitle.textContent = 'Reset password';
  migrationCopy.textContent = 'Enter one of the recovery codes you saved when the account was created.';
  migrationCopy.hidden = false;
  migrationResetUsername.value = migrationLoginUsername.value;
  (migrationResetUsername.value ? migrationResetCode : migrationResetUsername).focus();
}

function showLegacyRegistrationConfirmation() {
  migrationError.textContent = '';
  migrationClaim.hidden = true;
  migrationCreateConfirm.hidden = false;
  migrationLogin.hidden = true;
  migrationPasswordReset.hidden = true;
  migrationForcedPassword.hidden = true;
  migrationRegister.hidden = true;
  migrationRecovery.hidden = true;
  setMigrationPresentation(true);
  migrationTitle.textContent = 'Create new account';
  migrationCopy.textContent = '';
  migrationCopy.hidden = true;
  migrationCreateConfirmButton.focus();
}

function showRegistration(fromLegacyProfile = false) {
  if (pendingLegacyMigration && !fromLegacyProfile) return;
  migrationError.textContent = '';
  migrationClaim.hidden = true;
  migrationCreateConfirm.hidden = true;
  migrationLogin.hidden = true;
  migrationPasswordReset.hidden = true;
  migrationRegister.hidden = false;
  setMigrationPresentation(false);
  migrationTitle.textContent = 'Create account';
  migrationCopy.textContent = '';
  migrationCopy.hidden = true;
  migrationRegisterBack.textContent = pendingLegacyMigration ? 'Back to profile migration' : 'Back to sign in';
  migrationRegisterName.focus();
}

function showRecoveryCodes(codes, title, copy) {
  migrationClaim.hidden = true;
  migrationLogin.hidden = true;
  migrationPasswordReset.hidden = true;
  migrationRegister.hidden = true;
  migrationRecoveryCodes.textContent = codes.join('\n');
  migrationRecovery.hidden = false;
  migrationTitle.textContent = title;
  migrationCopy.textContent = copy;
  migrationCopy.hidden = false;
  migrationCopyCodes.focus();
}

function setMigrationPresentation(isMigration) {
  migrationKicker.hidden = !isMigration;
  migrationCopy.hidden = !isMigration;
}

async function authRequest(url, body) {
  const response = await fetch(url, {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || 'The request failed.');
    error.code = data.error;
    throw error;
  }
  return data;
}

function setFormBusy(form, busy) {
  for (const control of form?.elements ?? []) control.disabled = busy;
}

function setView(view) {
  const changedView = currentView !== view;
  currentView = view;
  if (changedView && view === 'game') renderer.camera = null;

  lobby.classList.toggle('hidden', view === 'game');
  globalLobby.hidden = view !== 'lobby';
  matchRoom.hidden = view !== 'matchRoom';
  if (achievementsView) achievementsView.hidden = view !== 'achievements';
  if (settingsView) settingsView.hidden = view !== 'settings';
  // Installningarna lyssnar efter tangenter medan man binder om - de maste fa
  // veta nar de inte langre ar framme.
  if (view !== 'settings') settingsUi.close();
  leaveBtn.hidden = view !== 'game';
  if (changedView) closeInstructions({ restoreFocus: false });

  // Profil-overlayen hor bara hemma i globala lobbyn.
  if (view !== 'lobby' && openProfileId) closeProfile();

  if (view !== 'game') {
    input.disable();
    hud.hide();
    if (fightOverlay) fightOverlay.hidden = true;
    resetFightCopy();
  }

  if (view === 'lobby' || view === 'matchRoom' || view === 'achievements' || view === 'settings') {
    lobbyPlayerName.textContent = currentName ? `Connected as ${currentName}` : 'Global lobby';
  }

  if (view === 'matchRoom') {
    syncScreenPrompt(net.match);
    syncSharedSeatScanner(net.match);
  } else {
    clearScreenPrompt();
    syncSharedSeatScanner(null);
  }

  syncSpriteLoading();
  syncTrainingOverlay();
  matchChat.setView(view, net.match);
  if (changedView) markViewEntry(view);
  syncGamepadCursor();
}

function syncSpriteLoading() {
  if (!spriteLoading) return;
  const show = currentView === 'game' && !fighterSpritesReady;
  spriteLoading.hidden = !show;
  spriteLoading.classList.toggle('error', !!fighterSpriteLoadError);
  if (!show || !spriteLoadingCopy) return;
  spriteLoadingCopy.textContent = fighterSpriteLoadError
    ? 'Fighter graphics could not load. Return to the menu and reload the page.'
    : 'Loading fighters...';
}

function openAchievements() {
  achievementsReturnView = currentView === 'matchRoom' ? 'matchRoom' : 'lobby';
  hidePlayerCard();
  if (openProfileId) closeProfile();
  achievementsUi.renderPage();
  setView('achievements');
}

function closeAchievements() {
  const backTo = achievementsReturnView === 'matchRoom' && net.match ? 'matchRoom' : 'lobby';
  setView(backTo);
}

function openSettings(section) {
  settingsReturnView = currentView === 'matchRoom' ? 'matchRoom' : 'lobby';
  hidePlayerCard();
  if (openProfileId) closeProfile();
  settingsUi.open(section);
  setView('settings');
}

function closeSettings() {
  const backTo = settingsReturnView === 'matchRoom' && net.match ? 'matchRoom' : 'lobby';
  setView(backTo);
}

function initInstructions() {
  if (!openInstructionsBtn || !instructionsOverlay) return;

  openInstructionsBtn.addEventListener('click', openInstructions);
  gameInstructionsBtn?.addEventListener('click', openInstructions);
  instructionsCloseBtn?.addEventListener('click', () => closeInstructions());
  instructionsOverlay.addEventListener('click', (e) => {
    const sectionTab = e.target.closest('[data-help-section]');
    if (sectionTab) {
      instructionsSection = sectionTab.dataset.helpSection;
      renderInstructions();
      document.getElementById(`instructions-panel-${instructionsSection}`)?.scrollTo(0, 0);
      return;
    }
    const tab = e.target.closest('[data-help-team]');
    if (!tab) return;
    instructionsTeam = CHARACTER_IDS.includes(tab.dataset.helpTeam) ? tab.dataset.helpTeam : 'cleo';
    renderInstructions();
    document.getElementById(`instructions-panel-${instructionsSection}`)?.scrollTo(0, 0);
  });
  instructionsOverlay.querySelector('.instructions-nav')?.addEventListener('keydown', (e) => {
    const currentIndex = instructionsSectionTabs.indexOf(document.activeElement);
    if (currentIndex < 0) return;
    let nextIndex = currentIndex;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % instructionsSectionTabs.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + instructionsSectionTabs.length) % instructionsSectionTabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = instructionsSectionTabs.length - 1;
    else return;
    e.preventDefault();
    instructionsSection = instructionsSectionTabs[nextIndex].dataset.helpSection;
    renderInstructions();
    instructionsSectionTabs[nextIndex].focus();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || instructionsOverlay.hidden) return;
    e.preventDefault();
    closeInstructions();
  });
  onBindingsChange(() => {
    if (!instructionsOverlay.hidden) renderInstructions();
  });
  onAbilityOrderChange(() => {
    if (!instructionsOverlay.hidden) renderInstructions();
  });

  renderInstructions();
}

function openInstructions() {
  if (!instructionsOverlay) return;
  hidePlayerCard();
  instructionsFocusReturn = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  // I spelvyn ligger overlayen over arenan i stallet for over lobbypanelen, och
  // tangenterna far inte lacka igenom till figuren bakom.
  instructionsOverlay.classList.toggle('in-game', currentView === 'game');
  if (currentView === 'game') input.disable();
  instructionsOverlay.hidden = false;
  renderInstructions();
  window.setTimeout(() => instructionsCloseBtn?.focus(), 0);
}

function closeInstructions({ restoreFocus = true } = {}) {
  if (!instructionsOverlay || instructionsOverlay.hidden) return;
  instructionsOverlay.hidden = true;
  instructionsOverlay.classList.remove('in-game');
  instructionsVideo?.pause();
  if (restoreFocus) instructionsFocusReturn?.focus?.();
  instructionsFocusReturn = null;
  syncGameAccess();
}

function renderInstructions() {
  if (!instructionsOverlay || !instructionsGameplay || !instructionsBasics || !instructionsAbilities || !instructionsPowerups || !instructionsCombos) return;

  const team = CHARACTER_IDS.includes(instructionsTeam) ? instructionsTeam : 'cleo';
  const accent = TEAMS[team]?.color ?? '#ff4d9d';
  instructionsOverlay.style.setProperty('--instructions-accent', accent);

  for (const tab of instructionsSectionTabs) {
    const on = tab.dataset.helpSection === instructionsSection;
    tab.classList.toggle('on', on);
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
    tab.tabIndex = on ? 0 : -1;
  }
  for (const panel of instructionsPanels) {
    panel.hidden = panel.id !== `instructions-panel-${instructionsSection}`;
  }
  if (instructionsSection !== 'rearrange') instructionsVideo?.pause();

  for (const tab of instructionsTabs) {
    const on = tab.dataset.helpTeam === team;
    tab.classList.toggle('on', on);
    tab.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  const critChance = Math.round(CRIT.chance * 100);
  const critBonus = Math.round((CRIT.mul - 1) * 100);
  const backstabBonus = Math.round((BACKSTAB.mul - 1) * 100);
  const stackedBonus = Math.round((CRIT.mul * BACKSTAB.mul - 1) * 100);
  instructionsGameplay.innerHTML = `
    <article class="instructions-gameplay-card crit">
      <div class="instructions-gameplay-badge" aria-hidden="true">CRIT</div>
      <div class="instructions-gameplay-copy">
        <div class="instructions-gameplay-kicker">Every damaging hit rolls</div>
        <h3>Critical hits</h3>
        <p>Each hit has a <strong>${critChance}% chance</strong> to become a critical hit and deal <strong>${critBonus}% extra damage</strong>. Crits can trigger on melee attacks, abilities, and thrown weapons.</p>
      </div>
      <div class="instructions-gameplay-stat"><strong>${critChance}%</strong><span>chance</span></div>
    </article>
    <article class="instructions-gameplay-card backstab">
      <div class="instructions-gameplay-badge" aria-hidden="true">BACK</div>
      <div class="instructions-gameplay-copy">
        <div class="instructions-gameplay-kicker">Position matters</div>
        <h3>Attacking from behind</h3>
        <p>Land a hit while you are behind an opponent who is facing away from you to deal <strong>${backstabBonus}% extra damage</strong>. It works with melee attacks, abilities, and thrown weapons.</p>
      </div>
      <div class="instructions-gameplay-stat"><strong>+${backstabBonus}%</strong><span>damage</span></div>
    </article>
    <aside class="instructions-gameplay-stack">
      <b>The bonuses stack</b>
      <span>A hit from behind can also crit. Together they deal ${stackedBonus}% extra damage before rounding, and crit is applied after the behind bonus and other damage bonuses.</span>
    </aside>`;

  instructionsBasics.innerHTML = [
    { slots: ['left', 'right'], name: 'Move' },
    { slots: ['jump'], name: 'Jump' },
    { slots: ['drop'], name: 'Drop' },
  ]
    .map(
      ({ slots, name }) => `<div class="instructions-movement-item"><b>${name}</b><span class="instructions-keychain">${keyChainMarkup(slotTokens(slots, '/'))}</span></div>`,
    )
    .join('');

  const moves = [
    ...MELEE_BINDS.map(({ slot }) => ({ slot, info: MELEE_ATTACKS[team][slot], kind: team === 'corvin' && slot === 'm1' ? 'Ranged' : 'Melee' })),
    ...ABILITY_BINDS.map(({ slot }) => ({ slot, info: ABILITIES[team][abilityForPosition(team, slot)], kind: 'Ability' })),
  ];
  const dioraLinkGuide = team === 'diora' ? `
    <aside class="instructions-diora-links" aria-labelledby="instructions-diora-links-title">
      <div class="instructions-diora-links-heading">
        <h3 id="instructions-diora-links-title">How Diora's links work</h3>
        <p>Diora automatically links to the nearest teammate in range. If no teammate is close enough, she links to the nearest enemy instead.</p>
      </div>
      <p class="instructions-diora-link-note"><b>Self-cast</b> (${escapeHtml(inputCap('dioraSelfCast'))}) Hold while casting an ability to target Diora.</p>
      <p class="instructions-diora-link-note"><b>Cycle link</b> (${escapeHtml(inputCap('dioraCycleLink'))}) Switch to the next valid link. The chosen target stays linked while in range and on the side with priority. If it leaves range, Diora links to the nearest valid target.</p>
      <div class="instructions-diora-link green">
        <span class="instructions-diora-link-line" aria-hidden="true"></span>
        <div><b>Green link</b><span>Support goes to your teammate: healing, barriers and buffs. Shock Ampoule bursts around them, and Panacea heals them.</span></div>
      </div>
      <div class="instructions-diora-link red">
        <span class="instructions-diora-link-line" aria-hidden="true"></span>
        <div><b>Red link</b><span>Shock Ampoule bursts around the enemy and Panacea damages them. Your healing, barrier and tonic affect Diora instead.</span></div>
      </div>
      <p class="instructions-diora-link-note"><b>No link:</b> Diora targets herself until someone comes into range. Teammates always take priority over enemies.</p>
    </aside>` : '';

  const corvinGuide = team === 'corvin' ? `
    <aside class="instructions-corvin-guide">
      <h3>Five-bolt Chamber</h3>
      <p>${CORVIN_PLAYSTYLE}</p>
      <p>Filled diamonds are loaded bolts. Outlined diamonds track travelling or lodged bolts. Bolts that miss fall to the ground. An animated arrow marks a returning bolt. A double diamond in the arena marks your Boltstep anchor.</p>
    </aside>` : '';
  const meleeMul = team === 'kaida' ? ABILITY_TUNING.kaida.meleeDamageMul : 1;
  instructionsAbilities.innerHTML = dioraLinkGuide + corvinGuide + moves.map(({ slot, info, kind }) => {
    const description = kind === 'Ranged'
      ? `${info.desc} Deals ${ABILITY_TUNING.corvin.basicBolt.damageMin}-${ABILITY_TUNING.corvin.basicBolt.damageMax} damage over ${ABILITY_TUNING.corvin.basicBolt.range} px and uses one bolt. Q and E share a cooldown.`
      : kind === 'Melee'
      ? `${info.desc} Deals ${Math.round(MELEE.damageMin * meleeMul)}-${Math.round(MELEE.damageMax * meleeMul)} damage. Q and E share the same cooldown.`
      : abilityText(info.id) || info.desc;
    const image = instructionMoveArt(team, info.id) || info.iconImage;
    return `<article class="instructions-ability-card">
      <div class="instructions-ability-art">${image ? `<img src="${image}" alt="" />` : `<span>${info.icon}</span>`}</div>
      <div class="instructions-ability-copy">
        <div class="instructions-ability-topline"><span>${kind}</span><span>${secondsText(info.cooldown)} cooldown</span></div>
        <h3>${escapeHtml(info.name)}</h3>
        <p>${escapeHtml(description)}</p>
      </div>
      <kbd class="instructions-ability-key">${escapeHtml(keycapFor(slot))}</kbd>
    </article>`;
  }).join('');

  instructionsPowerups.innerHTML = powerupDetails().map((powerup) => `
    <article class="instructions-powerup-card" style="--powerup-color:${POWERUP_KINDS[powerup.kind].ring}">
      <div class="instructions-powerup-art">
        <span class="instructions-powerup-glow" aria-hidden="true"></span>
        <img src="${POWERUP_KINDS[powerup.kind].sprite}" alt="${escapeHtml(powerup.name)}" />
      </div>
      <div class="instructions-powerup-copy">
        <div class="instructions-powerup-label">Powerup</div>
        <h3>${escapeHtml(powerup.name)}</h3>
        <strong>${escapeHtml(powerup.effect)}</strong>
        <p>${escapeHtml(powerup.text)}</p>
      </div>
    </article>`).join('');

  instructionsComboGuide.innerHTML = `<div><h3>How to land a combo</h3><p>Hit an opponent with Q and E in the exact order shown below. Corvin's Q shot counts only when fired from melee range; distant shots do not affect the chain. Other fighters use two melee attacks. Every hit must connect within ${secondsText(COMBO.windowMs)} of the previous hit. A missed or blocked combo attempt resets the chain. Viking gets ${Math.round((COMBO.vikingBonusMul - 1) * 100)}% more of each finisher's bonus damage. The HUD shows your progress and the next button.</p></div>`;
  instructionsCombos.innerHTML = COMBO.list.map((combo, index) => {
    const bonus = comboBonus(combo);
    return `
      <article class="instructions-combo" style="--combo-delay:${(index * 0.05).toFixed(2)}s">
        <div class="instructions-combo-head">
          <b>${escapeHtml(combo.name)}</b>
          <span class="instructions-combo-bonus">${escapeHtml(bonus)}<small>finisher</small></span>
        </div>
        <div class="instructions-keychain combo">${keyChainFromSlots(combo.seq)}</div>
        <div class="instructions-combo-moves">${combo.seq.map((slot) => team === 'corvin' ? slot === 'm1' ? 'Close Q shot' : 'Lever Hook' : slot === 'm1' ? 'Melee 1' : 'Melee 2').join(' &rarr; ')}</div>
        <p>${escapeHtml(comboTip(combo))}</p>
      </article>`;
  }).join('');
}

function instructionMoveArt(team, id) {
  const art = {
    cleo: {
      punch: '/assets/cleo/punch2.png', kick: '/assets/cleo/kick2.png',
      sandBlast: '/assets/cleo/sand_blast3.png', blink: fighterPresentationAsset('cleo'),
      powerShield: '/assets/cleo_shield_icon.png', sunFire: '/assets/cleo/sun_fire_ball.png',
      chargedUppercut: '/assets/cleo/punch2.png',
    },
    viking: {
      axe: '/assets/viking/attack2.png', shield: '/assets/viking/shield1.png',
      axeThrow: '/assets/viking/icons/axe_throw.png', shieldCharge: '/assets/viking/icons/shield_charge.png',
      mushrooms: '/assets/mushroom.png', lasso: '/assets/viking/icons/harpoon.png',
      iceSpikes: '/assets/viking/ice_spikes/ice_spike_8.png',
    },
  };
  return art[team]?.[id];
}

function slotTokens(slots, joiner = null) {
  return slots.flatMap((slot, index) => {
    const token = { type: 'key', value: keycapFor(slot) };
    if (!joiner || index === 0) return [token];
    return [{ type: 'join', value: joiner }, token];
  });
}

function keyChainFromSlots(slots) {
  return keyChainMarkup(slotTokens(slots, '->'), true);
}

function keyChainMarkup(tokens, arrows = false) {
  return tokens
    .map((token) => {
      if (token.type === 'join') {
        const label = arrows && token.value === '->' ? '&rarr;' : escapeHtml(token.value);
        return `<span class="instructions-joiner">${label}</span>`;
      }
      return `<kbd>${escapeHtml(token.value)}</kbd>`;
    })
    .join('');
}

function comboBonus(combo) {
  if (!combo.finisherMul || combo.finisherMul === 1) return 'Ready';
  return `+${Math.round((combo.finisherMul - 1) * 100)}%`;
}

function comboTip(combo) {
  const parts = [];
  if (combo.finisherMul && combo.finisherMul !== 1) parts.push(`Final hit deals ${comboBonus(combo)} damage`);
  if (combo.refundCooldown) parts.push('melee cooldown refreshes instantly');
  if (combo.knockback && combo.knockback.y < MELEE.knockbackY) parts.push('launches the target upward');
  if (combo.stunMs) parts.push(`stuns for ${secondsText(combo.stunMs)}`);
  if (combo.healSelf) parts.push(`heals you ${combo.healSelf} HP`);
  return `${parts.join('. ')}.`;
}

function secondsText(ms) {
  const seconds = ms / 1000;
  return `${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)} second${seconds === 1 ? '' : 's'}`;
}

function applyMatchUpdate(match, previousPhase = lastMatchPhase, after = null) {
  const wipe = selectMatchWipe(match, previousPhase);
  const apply = () => {
    renderMatchRoom(match ?? null);
    routeForMatch(match ?? null, previousPhase);
    after?.();
  };

  if (wipe) playWipe(wipe, apply);
  else apply();
}

function selectMatchWipe(match, previousPhase) {
  if (!currentName) return null;

  if (!match) {
    if (currentView === 'matchRoom' || currentView === 'game') return WIPES.lobby;
    return null;
  }

  if (previousPhase === MATCH_PHASES.mapVote && match.phase === MATCH_PHASES.countdown) {
    return isSoloTestMatch(match) ? null : WIPES.countdown;
  }
  if (match.phase === MATCH_PHASES.results && previousPhase !== MATCH_PHASES.results) return WIPES.results;
  if (match.phase === MATCH_PHASES.mapVote && previousPhase !== MATCH_PHASES.mapVote) return WIPES.mapVote;

  if (match.phase === MATCH_PHASES.matchLobby) {
    if (currentView === 'lobby' || previousPhase === MATCH_PHASES.results) return WIPES.matchRoom;
  }

  return null;
}

function playWipe(wipe, swap) {
  if (!wipe || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    swap();
    return;
  }

  if (wiping) {
    // Flera serverpaket kan beskriva samma fasbyte. Fore mittpunkten behaller
    // overlayen den senaste UI-snapshoten i stallet for att kapa animationen
    // eller lata en aldre, fordrojd callback skriva tillbaka gammalt state.
    if (!activeWipeHasSwapped) activeWipeSwap = swap;
    else swap();
    return;
  }

  wiping = true;
  activeWipeSwap = swap;
  activeWipeHasSwapped = false;
  const ov = document.createElement('div');
  ov.className = 'vvc-overlay';
  let showsVs = false;

  if (wipe.type === 'blade') {
    const bladeEase = 'cubic-bezier(0.16,0.9,0.2,1)';
    const bladeA = wipe.a || '#0a0f1e';
    const bladeB = wipe.b || '#182238';
    const blades = [
      ['vvc-blade-left', 'right', `linear-gradient(100deg, ${bladeA}, ${bladeB})`, 'vvc-bladeL'],
      ['vvc-blade-right', 'left', `linear-gradient(280deg, ${bladeA}, ${bladeB})`, 'vvc-bladeR'],
    ];

    blades.forEach(([bladeClass, edgeSide, background, animationName]) => {
      const blade = document.createElement('div');
      blade.className = bladeClass;
      blade.style.background = background;
      blade.style.animation = `${animationName} ${TRANSITION_MS}ms ${bladeEase} both`;
      blade.innerHTML = `<span class="vvc-blade-texture"></span><span class="vvc-blade-edge ${edgeSide}"></span>`;
      ov.appendChild(blade);
    });

    const seam = document.createElement('div');
    seam.className = 'vvc-blade-seam';
    seam.style.animation = `vvc-seamflash ${TRANSITION_MS}ms ease-out both`;
    ov.appendChild(seam);

    const impact = document.createElement('div');
    impact.className = 'vvc-impact';
    impact.style.animation = `vvc-impact ${TRANSITION_MS}ms ease-out both`;
    ov.appendChild(impact);

    [-38, -24, -12, -4, 6, 16, 28, 40].forEach((angle, i) => {
      const spark = document.createElement('div');
      spark.className = 'vvc-spark';
      spark.style.setProperty('--a', `${angle}deg`);
      spark.style.width = `${60 + (i % 3) * 34}px`;
      spark.style.background = `linear-gradient(90deg, #fff, ${i % 2 ? '#ffd166' : i % 3 ? '#ff4d9d' : '#4dc3ff'}, transparent)`;
      spark.style.animation = `vvc-spark ${TRANSITION_MS}ms cubic-bezier(0.2,0.7,0.3,1) both`;
      ov.appendChild(spark);
    });

    if (wipe.vs !== false) {
      showsVs = true;
      const vs = document.createElement('div');
      vs.className = 'vvc-vs';
      vs.innerHTML = '<span>VS</span>';
      vs.style.animation = `vvc-vspop ${TRANSITION_MS}ms cubic-bezier(0.3,1.5,0.5,1) both`;
      vs.querySelector('span').style.animation = `vvc-vsjitter ${TRANSITION_MS}ms ease-out both`;
      ov.appendChild(vs);
    }
  } else {
    const flash = document.createElement('div');
    flash.style.cssText = 'position:absolute;inset:0';
    flash.style.background = `radial-gradient(circle, ${wipe.color}, transparent 72%)`;
    flash.style.animation = `vvc-flash ${TRANSITION_MS}ms ease-out both`;
    ov.appendChild(flash);
  }

  document.body.appendChild(ov);
  if (showsVs) audio.playMenuTransition();
  window.setTimeout(() => {
    activeWipeHasSwapped = true;
    const latestSwap = activeWipeSwap;
    activeWipeSwap = null;
    latestSwap?.();
  }, TRANSITION_MS * 0.46);
  window.setTimeout(() => {
    ov.remove();
    wiping = false;
    activeWipeSwap = null;
    activeWipeHasSwapped = false;
  }, TRANSITION_MS * 1.04);
}

function markViewEntry(view) {
  const el =
    view === 'lobby'
        ? globalLobby
        : view === 'matchRoom'
          ? matchRoom
          : view === 'achievements'
            ? achievementsView
            : view === 'settings'
              ? settingsView
              : null;
  if (!el) return;
  el.classList.remove('vvc-enter');
  void el.offsetWidth;
  el.classList.add('vvc-enter');
}

function renderMatches(matches) {
  net.matches = matches;
  if (!matchList) return;

  const previousIds = renderedMatchIds;
  const nextIds = new Set(matches.map((match) => String(match.id)));

  if (!matches.length) {
    matchList.innerHTML = '<div class="empty">No matches yet.</div>';
    renderedMatchIds = nextIds;
    return;
  }

  matchList.innerHTML = matches
    .map((match, index) => {
      // Vanliga matcher kan fortfarande joinas sent; shared screen ar stangd.
      const inLobby = match.phase === MATCH_PHASES.matchLobby;
      const sharedScreen = isSharedScreenMatch(match);
      const freeForAll = isFreeForAllMatch(match);
      const closed = !!match.closed || sharedScreen;
      const mapLabel = match.selectedMap ? mapName(match, match.selectedMap) : '';
      const accent = ROW_ACCENTS[index % ROW_ACCENTS.length];
      const joinLabel = closed ? 'Closed' : inLobby ? 'Join' : 'Jump in';
      const joinTitle = closed ? 'Shared screen matches are local only.' : '';
      const isNew = !previousIds || !previousIds.has(String(match.id));
      return `
        <div class="match-row ${closed ? 'closed' : ''} ${isNew ? 'vvc-new-row' : ''}" data-match-id="${escapeHtml(match.id)}" style="--row-accent:${accent};--row-delay:${(index * 0.06).toFixed(2)}s">
          <div class="match-main">
            <span class="match-title">${escapeHtml(match.title)}</span>
            <span class="match-meta">
              <span>host <b>${escapeHtml(match.hostName)}</b></span>
              <span class="phase-badge ${inLobby ? '' : 'locked'}">${phaseLabel(match.phase)}</span>
              ${sharedScreen ? '<span class="phase-badge shared">Shared screen</span>' : ''}
              ${freeForAll ? '<span class="phase-badge ffa">Free for All</span>' : ''}
              ${closed ? '<span class="phase-badge closed">Closed</span>' : ''}
              ${mapLabel ? `<span class="match-map">🗺 ${escapeHtml(mapLabel)}</span>` : ''}
            </span>
          </div>
          <div class="match-side">
            <span class="match-count">${match.playerCount}</span>
            <button type="button" data-join-match="${escapeHtml(match.id)}" ${closed ? 'disabled' : ''} title="${escapeHtml(joinTitle)}">${joinLabel}</button>
          </div>
        </div>`;
    })
    .join('');
  renderedMatchIds = nextIds;
}

function renderMatchRoom(match) {
  net.match = match;
  matchChat.setMatch(match);
  if (!match || !matchRoom) {
    if (matchRoom) {
      matchRoom.dataset.phase = '';
      matchRoom.dataset.mode = '';
    }
    if (matchPlayerList) matchPlayerList.innerHTML = '';
    if (gameModeSetting) gameModeSetting.hidden = true;
    if (battleTeamSelect) battleTeamSelect.hidden = true;
    if (sharedScreenToggle) sharedScreenToggle.hidden = true;
    if (mapVote) mapVote.hidden = true;
    if (roundResults) roundResults.hidden = true;
    if (leaveMatchFallback) leaveMatchFallback.hidden = true;
    renderCharacterSeatMarkers(null);
    syncSharedSeatScanner(null);
    return;
  }

  const me = currentMatchPlayer(match);
  const isHost = me?.id === match.hostId;
  const inMatchLobby = match.phase === MATCH_PHASES.matchLobby;
  const sharedScreen = isSharedScreenMatch(match);
  const training = isTrainingMatch(match);
  const performanceTest = isPerformanceTestMatch(match);
  const soloTest = training || performanceTest;
  const localSeats = sharedScreen ? sharedSeatsFor(match) : [];
  const hostSeat = sharedScreen ? localSeatById(match, HOST_SEAT_ID) : null;
  const inResults = match.phase === MATCH_PHASES.results;
  // En sen anslutare som annu inte spawnats (ingen selfId, ingen karaktar) far
  // valja sida for att hoppa in i en match som redan startat.
  const preGame = [MATCH_PHASES.mapVote, MATCH_PHASES.countdown, MATCH_PHASES.playing].includes(match.phase);
  const joiningLive = preGame && !!me && !me.character && !net.selfId;
  const canPick = sharedScreen ? inMatchLobby && isHost : inMatchLobby || joiningLive;
  matchRoom.dataset.phase = match.phase;
  matchRoom.dataset.mode = performanceTest
    ? MATCH_MODES.performance
    : training ? MATCH_MODES.training : sharedScreen ? MATCH_MODES.sharedScreen : MATCH_MODES.online;
  matchRoomTitle.textContent = match.title;
  const selectedMap = mapName(match, match.selectedMap);
  const modeLabel = sharedScreen ? 'Shared screen - ' : '';
  const gameModeLabel = isFreeForAllMatch(match) ? 'Free for All - ' : '';
  const visibleReadyCount = sharedScreen ? match.localReadyCount ?? localSeats.filter((seat) => seat.ready).length : match.readyCount;
  const visiblePlayerCount = sharedScreen ? match.localSeatCount ?? localSeats.length : match.playerCount;
  const visiblePickedCount = sharedScreen ? match.localCharactersChosenCount ?? localSeats.filter((seat) => seat.character).length : 0;
  const progressLabel = sharedScreen ? `Picked ${visiblePickedCount}/${visiblePlayerCount} · Locked in ${visibleReadyCount}/${visiblePlayerCount}` : `Ready ${visibleReadyCount}/${visiblePlayerCount}`;
  matchRoomPhase.textContent = performanceTest
    ? `Visual load test with ${match.maxBots} bots` + (selectedMap ? ` - Map: ${selectedMap}` : '')
    : training
      ? 'Solo practice against a training dummy or combat bots' + (selectedMap ? ` - Map: ${selectedMap}` : '')
    : joiningLive
      ? 'Pick a character to jump into the match' + (selectedMap ? ` - Map: ${selectedMap}` : '')
      : `${modeLabel}${gameModeLabel}${phaseLabel(match.phase)} - Host ${match.hostName} - ${progressLabel}` +
        (selectedMap ? ` - Map: ${selectedMap}` : '');

  characterSelect.hidden = !canPick;
  const teamBattle = !isFreeForAllMatch(match);
  const teamChoiceSource = sharedScreen ? hostSeat : me;
  if (battleTeamSelect) {
    battleTeamSelect.hidden = !canPick || !teamBattle || soloTest;
    const teamHint = battleTeamSelect.querySelector('.select-kicker span');
    if (teamHint) teamHint.textContent = sharedScreen ? 'Choose with your pointer · LB / RB also works' : 'independent from fighter';
    const rosterForCounts = sharedScreen ? localSeats : match.players;
    for (const button of battleTeamSelect.querySelectorAll('[data-battle-team]')) {
      const selected = button.dataset.battleTeam === teamChoiceSource?.battleTeam;
      const count = rosterForCounts.filter((player) => player.battleTeam === button.dataset.battleTeam).length;
      button.classList.toggle('on', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
      button.disabled = !canPick;
      const label = button.querySelector('small');
      if (label) label.textContent = `${count} ${count === 1 ? 'player' : 'players'}`;
    }
  }

  if (gameModeSetting) {
    gameModeSetting.hidden = !inMatchLobby || soloTest;
    gameModeSetting.classList.toggle('readonly', !isHost);
    if (gameModeOwner) gameModeOwner.textContent = isHost ? 'Host chooses' : `${match.hostName} chooses`;
    for (const btn of gameModeSetting.querySelectorAll('[data-game-mode]')) {
      const selected = btn.dataset.gameMode === (match.gameMode ?? GAME_MODES.teamBattle);
      btn.classList.toggle('on', selected);
      btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
      btn.disabled = !isHost;
    }
  }

  for (const btn of characterSelect.querySelectorAll('[data-character]')) {
    const on = btn.dataset.character === (sharedScreen ? hostSeat?.character : me?.character);
    btn.hidden = !fighterAvailable(btn.dataset.character, match);
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.disabled = !canPick;
  }
  characterSelect.style.setProperty('--fighter-count', availableFighters().length);
  renderCharacterSeatMarkers(match);
  renderSharedSeatLocks(match);
  syncSharedSeatScanner(match);

  readyToggle.hidden = !inMatchLobby || sharedScreen || soloTest;
  const readySource = sharedScreen ? hostSeat : me;
  readyToggle.textContent = readySource?.ready ? 'Ready' : 'Ready up';
  readyToggle.classList.toggle('on', !!readySource?.ready);
  readyToggle.disabled = !inMatchLobby || sharedScreen || soloTest || !readySource?.character || (teamBattle && !readySource?.battleTeam);

  if (sharedScreenToggle) {
    const canToggleSharedScreen = isHost && inMatchLobby && !soloTest;
    const blockedByGuests = canToggleSharedScreen && !sharedScreen && match.playerCount > 1;
    sharedScreenToggle.hidden = !canToggleSharedScreen;
    sharedScreenToggle.disabled = blockedByGuests;
    sharedScreenToggle.classList.toggle('on', sharedScreen);
    sharedScreenToggle.setAttribute('aria-pressed', sharedScreen ? 'true' : 'false');
    const state = sharedScreenToggle.querySelector('small');
    if (state) state.textContent = sharedScreen ? 'On' : 'Off';
    sharedScreenToggle.title = blockedByGuests ? 'Only available when the host is the only online player.' : '';
  }

  const canStartMatch = sharedScreen ? sharedCanStartMatch(match, localSeats) : match.allCharactersChosen;
  startMatchBtn.hidden = !isHost || !inMatchLobby || soloTest;
  startMatchBtn.disabled = !canStartMatch;
  startMatchBtn.title = sharedScreen
    ? sharedStartTitle(match, localSeats)
    : match.allCharactersChosen
      ? ''
      : teamBattle ? 'Everyone must pick a team and fighter first.' : 'Everyone must pick a character first.';
  resetMatchBtn.hidden = !isHost || !inResults;
  if (leaveMatchFallback) leaveMatchFallback.hidden = inResults;
  if (leaveMatchBtn) leaveMatchBtn.hidden = !inResults;

  renderMapVote(match);
  renderRoundResults(match);

  const roster = sharedScreen ? localSeats : match.players;
  const rowMarkup = (player) => {
    const character = player.character ?? '';
    const accent = sharedScreen ? localSeatColor(player.id) : characterColor(character);
    const displayName = sharedScreen ? player.name ?? player.id : player.n;
    const avatar = character
      ? `<img src="${fighterPresentationAsset(character)}" alt="" />`
      : `<span class="avatar-empty">?</span>`;
    const isHostRow = sharedScreen ? player.id === HOST_SEAT_ID : player.id === match.hostId;
    const inputLabel = sharedScreen ? localSeatInputLabel(player) : '';
    const readyLabel = sharedScreen ? (player.ready ? 'Locked in' : player.character ? 'Picked' : 'Choosing') : player.ready ? 'Ready' : 'Not ready';
    const sideName = BATTLE_TEAMS[player.battleTeam]?.name ?? 'No team';
    return `
      <div class="match-player ${player.ready ? 'ready' : 'not-ready'} ${sharedScreen ? 'local-seat' : ''} ${
        sharedScreen && player.connected === false ? 'disconnected' : ''
      }" data-session-id="${player.id}" data-battle-team="${escapeHtml(player.battleTeam ?? '')}" style="--player-accent:${accent}">
        <span class="player-avatar ${escapeHtml(character)}">${avatar}</span>
        <span class="player-copy">
          <span class="player-name-line">
            <b>${escapeHtml(displayName)}</b>
            ${isHostRow ? '<span class="host-mark">&#9819; host</span>' : ''}
            ${inputLabel ? `<span class="host-mark local-device">${escapeHtml(inputLabel)}</span>` : ''}
          </span>
          <span class="player-character">${escapeHtml(sharedScreen ? localSeatStatus(player, match) : playerStatus(player, match))}${teamBattle ? ` · ${escapeHtml(sideName)}` : ''}</span>
        </span>
        <span class="ready-badge ${player.ready ? 'ready' : ''}">${readyLabel}</span>
      </div>`;
  };

  if (teamBattle) {
    matchPlayerList.innerHTML = ['cleo', 'viking'].map((battleTeam) => {
      const members = roster.filter((player) => player.battleTeam === battleTeam);
      const team = BATTLE_TEAMS[battleTeam];
      return `
        <section class="roster-team ${battleTeam}" data-roster-team="${battleTeam}">
          <header><b>${team.name}</b><span>${members.length} player${members.length === 1 ? '' : 's'}</span></header>
          <div class="roster-team-players">${members.map(rowMarkup).join('') || '<div class="empty-team">Choose this team</div>'}</div>
        </section>`;
    }).join('<div class="roster-vs">VS</div>');
  } else {
    matchPlayerList.innerHTML = roster.map(rowMarkup).join('');
  }
}

function routeForMatch(match, previousPhase = lastMatchPhase) {
  if (!currentName) return;
  if (!match) {
    syncMatchMusic(null);
    lastMatchPhase = '';
    fightFlashUntil = 0;
    resetFightCopy();
    setView('lobby');
    return;
  }

  const enteringFight = previousPhase === MATCH_PHASES.countdown && match.phase === MATCH_PHASES.playing;
  if (previousPhase === MATCH_PHASES.countdown && match.phase === MATCH_PHASES.playing) {
    fightFlashUntil = performance.now() + 1200;
  }
  lastMatchPhase = match.phase;
  syncMatchMusic(match);

  // Vanliga stateuppdateringar (karaktar, ready, kartrost) ska inte kasta ut
  // anvandaren ur Settings/Achievements. Ett faktiskt fasbyte far fortfarande
  // routa till den gemensamma matchvyn.
  const preserveAuxiliaryView =
    (currentView === 'achievements' || currentView === 'settings') && previousPhase === match.phase;

  // Sen anslutare som annu inte spawnats (ingen selfId) stannar i matchrummet
  // och valjer karaktar - forst nar de faktiskt ar med i arenan gar de till spelvyn.
  const live = match.phase === MATCH_PHASES.countdown || match.phase === MATCH_PHASES.playing;
  if (!preserveAuxiliaryView) {
    if (live && net.localPlayerIds().length) setView('game');
    else setView('matchRoom');
  }

  syncGameAccess(match);
  if (enteringFight) triggerFightSlam();
}

function syncMatchMusic(match) {
  let soundtrack = MENU_SOUNDTRACK;
  if (match?.phase === MATCH_PHASES.playing) soundtrack = mapSoundtrackFor(match.selectedMap);
  else if (match && !MENU_MUSIC_PHASES.has(match.phase)) soundtrack = null;
  audio.syncMusic(soundtrack);
}

function syncScreenPrompt(match) {
  const prompt = screenPromptFor(match);
  if (!prompt) {
    clearScreenPrompt();
    return;
  }
  if (screenPromptKey === prompt.key) return;

  clearScreenPrompt();
  screenPromptKey = prompt.key;
  screenPromptTimer = window.setTimeout(() => {
    screenPromptTimer = 0;
    if (screenPromptKey !== prompt.key || currentView !== 'matchRoom') return;

    const latest = screenPromptFor(net.match);
    if (latest?.key !== prompt.key) return;
    prompt.play();
  }, SCREEN_PROMPT_DELAY_MS);
}

function clearScreenPrompt() {
  if (screenPromptTimer) window.clearTimeout(screenPromptTimer);
  screenPromptTimer = 0;
  screenPromptKey = '';
}

function screenPromptFor(match) {
  const matchId = match?.id ?? 'match';
  if (match?.phase === MATCH_PHASES.matchLobby) {
    return { key: `${matchId}:fighter`, play: () => audio.playChooseYourFighter() };
  }
  if (match?.phase === MATCH_PHASES.mapVote) {
    return { key: `${matchId}:arena:${match.voteEndsAt ?? ''}`, play: () => audio.playSelectTheArena() };
  }
  return null;
}

function syncGameAccess(match = net.match) {
  const overlayOpen = !!instructionsOverlay && !instructionsOverlay.hidden;
  if (fighterSpritesReady && match?.phase === MATCH_PHASES.playing && net.localPlayerIds().length && !overlayOpen) input.enable();
  else input.disable();

  syncTrainingOverlay(match);
  updateFightOverlay(match);
  updateMatchClock(match);
  syncGamepadCursor(match);
}

/** Instruktionsknappen och karaktarsvaljaren hor bara till traningsvyn. */
function syncTrainingOverlay(match = net.match) {
  const show = currentView === 'game' && isTrainingMatch(match);
  if (gameInstructionsBtn) gameInstructionsBtn.hidden = !show;
  // Traningens installningar tar scoreboardens plats i den orankade rundan.
  if (scoreboard) scoreboard.hidden = show;
  if (!trainingSwitch) return;

  trainingSwitch.hidden = !show;
  if (!show) return;

  const count = match.trainingBotCount ?? 0;
  const settingsKey = `${match.id}:${count}`;
  if (trainingBotsForm && trainingBotCount && trainingBotsForm.dataset.settings !== settingsKey) {
    trainingBotsForm.dataset.settings = settingsKey;
    trainingBotCount.max = String(TRAINING.maxBots);
    trainingBotCount.value = String(count);
  }

  const myTeam = net.selfTeam;
  for (const btn of trainingSwitch.querySelectorAll('[data-training-character]')) {
    const on = btn.dataset.trainingCharacter === myTeam;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.disabled = on;
  }
}

function syncGamepadCursor(match = net.match) {
  const gameInputOwnsPad = currentView === 'game' && match?.phase === MATCH_PHASES.playing && net.localPlayerIds().length;
  // Shared-screen pointers own their gamepads and apply actions to their seats.
  const sharedSelectionOwnsPad = canUseSharedSeatScanner(match);
  gamepadCursor.setEnabled(!gameInputOwnsPad && !sharedSelectionOwnsPad);
}

function sharedCanStartMatch(match, seats = sharedSeatsFor(match)) {
  if (!isSharedScreenMatch(match)) return false;
  const needsTeam = !isFreeForAllMatch(match);
  return seats.length >= 2 && seats.every((seat) => !!seat.character && seat.ready && seat.connected !== false && (!needsTeam || !!seat.battleTeam));
}

function sharedStartTitle(match, seats = sharedSeatsFor(match)) {
  if (sharedCanStartMatch(match, seats)) return '';
  if (seats.length < 2) return 'Wake at least one gamepad so shared screen has two local players.';

  const missing = seats.filter((seat) => !seat.character).map((seat) => seat.id);
  if (missing.length) return `${missing.join(', ')} must pick a fighter first.`;
  const missingTeam = seats.filter((seat) => !seat.battleTeam).map((seat) => seat.id);
  if (!isFreeForAllMatch(match) && missingTeam.length) return `${missingTeam.join(', ')} must pick a team first.`;
  const disconnected = seats.filter((seat) => seat.connected === false).map((seat) => seat.id);
  if (disconnected.length) return `${disconnected.join(', ')} must reconnect first.`;
  return `${seats.filter((seat) => !seat.ready).map((seat) => seat.id).join(', ')} must lock in first.`;
}

function renderSharedSeatLocks(match) {
  const shared = isSharedScreenMatch(match);
  const choosing = shared && match.phase === MATCH_PHASES.matchLobby;
  const voting = shared && match.phase === MATCH_PHASES.mapVote;
  sharedSeatHint.hidden = !choosing;
  for (const [group, show, mapStage] of [[sharedSeatLocks, choosing, false], [sharedMapLocks, voting, true]]) {
    group.hidden = !show;
    if (!show) {
      group.innerHTML = '';
      continue;
    }
    group.innerHTML = sharedSeatsFor(match).map((seat) => {
      const locked = mapStage ? seat.mapVote === mapAtSeatCursor(seat, match.mapVotes?.length ? match.mapVotes : match.maps ?? [])?.id : !!seat.ready;
      const disabled = seat.connected === false || (!mapStage && (!seat.character || (!isFreeForAllMatch(match) && !seat.battleTeam)));
      const choice = mapStage
        ? mapName(match, mapAtSeatCursor(seat, match.mapVotes?.length ? match.mapVotes : match.maps ?? [])?.id)
        : characterLabel(seat.character);
      return `<button type="button" data-lock-seat="${seat.id}" class="${locked ? 'on' : ''}" style="--seat-accent:${localSeatColor(seat.id)}" aria-label="${escapeHtml(`${seat.id} ${locked ? 'locked in' : 'lock in'} ${choice}`)}" aria-pressed="${locked}" ${disabled ? 'disabled' : ''} title="${escapeHtml(`${seat.id}: ${choice}`)}"><b>${seat.id}</b><span>${locked ? '✓ Locked in' : 'Lock in'}</span></button>`;
    }).join('');
  }
}

function lockSharedSeat(seatId) {
  const match = net.match;
  const seat = localSeatById(match, seatId);
  if (!isSharedScreenMatch(match) || !seat || seat.connected === false) return;
  if (match.phase === MATCH_PHASES.matchLobby) net.setLocalSeatReady(seatId, !seat.ready);
  else if (match.phase === MATCH_PHASES.mapVote) {
    const map = mapAtSeatCursor(seat, match.mapVotes?.length ? match.mapVotes : match.maps ?? []);
    if (map) net.voteLocalSeatMap(seatId, map.id);
  }
}

function selectSharedSeatMap(seatId, mapId) {
  const match = net.match;
  if (match?.phase !== MATCH_PHASES.mapVote) return;
  const maps = match.mapVotes?.length ? match.mapVotes : match.maps ?? [];
  const index = maps.findIndex((map) => map.id === mapId);
  if (index < 0) return;
  sharedSeatInput.mapCursorBySeat.set(seatId, index);
  renderMapVote(match);
  renderSharedSeatLocks(match);
}

function canActivateSharedPointerTarget(seatId, target) {
  if (target.dataset.lockSeat) return target.dataset.lockSeat === seatId;
  if (net.match?.phase === MATCH_PHASES.mapVote) return !!target.dataset.mapId;
  if (net.match?.phase !== MATCH_PHASES.matchLobby) return false;
  if (target.dataset.character || target.dataset.battleTeam || target === battleTeamSwap) return true;
  return seatId === HOST_SEAT_ID;
}

function activateSharedPointer(seat) {
  const target = sharedScreenCursors.targetForSeat(seat.id);
  if (!target) return;
  audio.playMenuClick();
  lobbyError.textContent = '';
  if (target.dataset.lockSeat) lockSharedSeat(seat.id);
  else if (target.dataset.mapId) selectSharedSeatMap(seat.id, target.dataset.mapId);
  else if (target.dataset.character) net.setLocalSeatCharacter(seat.id, target.dataset.character);
  else if (target.dataset.battleTeam) net.setLocalSeatBattleTeam(seat.id, target.dataset.battleTeam);
  else if (target === battleTeamSwap) net.setLocalSeatBattleTeam(seat.id, seat.battleTeam === 'viking' ? 'cleo' : 'viking');
}

function syncSharedSeatScanner(match = net.match) {
  if (canUseSharedSeatScanner(match)) {
    const scope = `${match.id}:${match.roundId}:${match.phase}`;
    if (sharedSeatInput.scope !== scope) {
      sharedSeatInput.mapCursorBySeat.clear();
      sharedSeatInput.scope = scope;
    }
    syncSharedPointers(match);
    startSharedSeatScanner();
  }
  else stopSharedSeatScanner();
}

function syncSharedPointers(match, pads = [...(navigator.getGamepads?.() ?? [])]) {
  const connected = new Set(pads.flatMap((pad, index) => pad?.connected ? [Number.isInteger(pad.index) ? pad.index : index] : []));
  const maps = match.mapVotes?.length ? match.mapVotes : match.maps ?? [];
  sharedScreenCursors.sync(sharedSeatsFor(match)
    .filter((seat) => seat.inputDevice?.type !== 'gamepad' || connected.has(Number(seat.inputDevice.index)))
    .map((seat) => ({
      ...seat,
      ready: match.phase === MATCH_PHASES.mapVote ? seat.mapVote === mapAtSeatCursor(seat, maps)?.id : seat.ready,
    })), sharedSeatInput.scope);
}

function canUseSharedSeatScanner(match = net.match) {
  return (
    currentView === 'matchRoom' &&
    isSharedScreenMatch(match) &&
    [MATCH_PHASES.matchLobby, MATCH_PHASES.mapVote].includes(match?.phase) &&
    currentMatchPlayer(match)?.id === match.hostId &&
    !!navigator.getGamepads
  );
}

function startSharedSeatScanner() {
  if (sharedSeatInput.frame || !navigator.getGamepads) return;
  sharedSeatInput.frame = requestAnimationFrame(pollSharedSeatGamepads);
}

function stopSharedSeatScanner() {
  if (sharedSeatInput.frame) cancelAnimationFrame(sharedSeatInput.frame);
  sharedSeatInput.frame = 0;
  sharedSeatInput.lastFrame = 0;
  sharedSeatInput.pads.clear();
  sharedSeatInput.pendingGamepads.clear();
  sharedSeatInput.pendingConnections.clear();
  sharedScreenCursors.sync([], '');
}

function pollSharedSeatGamepads(now) {
  sharedSeatInput.frame = 0;
  const match = net.match;
  if (!canUseSharedSeatScanner(match)) {
    stopSharedSeatScanner();
    return;
  }

  const seen = new Set();
  const dt = sharedSeatInput.lastFrame ? Math.min(0.05, Math.max(0, (now - sharedSeatInput.lastFrame) / 1000)) : 1 / 60;
  sharedSeatInput.lastFrame = now;
  const pads = [...(navigator.getGamepads?.() ?? [])];
  syncSharedPointers(match, pads);
  for (const [fallbackIndex, pad] of pads.entries()) {
    if (!pad?.connected) continue;
    const index = Number.isInteger(pad.index) ? pad.index : fallbackIndex;
    seen.add(index);
    syncSharedSeatGamepad(match, pad, index, dt);
  }

  for (const index of [...sharedSeatInput.pads.keys()]) {
    if (seen.has(index)) continue;
    const seat = localSeatForGamepad(match, index);
    if (seat && seat.connected !== false && match.phase === MATCH_PHASES.matchLobby) {
      net.setLocalSeatConnected({ type: 'gamepad', index }, false);
    }
    sharedSeatInput.pads.delete(index);
    sharedSeatInput.pendingGamepads.delete(index);
    sharedSeatInput.pendingConnections.delete(index);
  }

  startSharedSeatScanner();
}

function syncSharedSeatGamepad(match, gamepad, index, dt) {
  const previous = sharedSeatInput.pads.get(index) ?? {
    buttons: new Set(),
    wakeX: 0,
    wakeY: 0,
  };
  const buttons = pressedPadButtons(gamepad);
  const wakeX = axisDirection(axis(gamepad, 0), SHARED_PAD_WAKE_DEADZONE);
  const wakeY = axisDirection(axis(gamepad, 1), SHARED_PAD_WAKE_DEADZONE);
  const seat = localSeatForGamepad(match, index);
  const confirm = [SHARED_CONFIRM_BUTTON, SHARED_CLICK_BUTTON].some((button) => buttons.has(button) && !previous.buttons.has(button));
  const clicking = buttons.has(SHARED_CONFIRM_BUTTON) || buttons.has(SHARED_CLICK_BUTTON);
  if (!sharedScreenCursors.isActive()) {
    sharedSeatInput.pads.set(index, { buttons, wakeX, wakeY });
    return;
  }

  if (!seat && match.phase === MATCH_PHASES.matchLobby) {
    const wakeButton = [...SHARED_WAKE_BUTTONS].some((buttonIndex) => buttons.has(buttonIndex) && !previous.buttons.has(buttonIndex));
    const wakeAxis = (wakeX && !previous.wakeX) || (wakeY && !previous.wakeY);
    if ((wakeButton || wakeAxis) && !sharedSeatInput.pendingGamepads.has(index)) {
      sharedSeatInput.pendingGamepads.add(index);
      net.wakeLocalSeat({ type: 'gamepad', index, label: gamepad.id ?? '' });
    }
  } else if (seat) {
    sharedSeatInput.pendingGamepads.delete(index);
    if (seat.connected === false && !sharedSeatInput.pendingConnections.has(index)) {
      sharedSeatInput.pendingConnections.add(index);
      net.setLocalSeatConnected({ type: 'gamepad', index, label: gamepad.id ?? '' }, true);
    } else if (seat.connected !== false) {
      sharedSeatInput.pendingConnections.delete(index);
    }
    const active = sharedScreenCursors.moveGamepad(seat, gamepad, dt, clicking);
    if (!active) {
      sharedSeatInput.pads.set(index, { buttons, wakeX, wakeY });
      return;
    }
    if (match.phase === MATCH_PHASES.matchLobby && !isFreeForAllMatch(match)) {
      if (buttons.has(SHARED_TEAM_ONE_BUTTON) && !previous.buttons.has(SHARED_TEAM_ONE_BUTTON)) {
        net.setLocalSeatBattleTeam(seat.id, 'cleo');
      }
      if (buttons.has(SHARED_TEAM_TWO_BUTTON) && !previous.buttons.has(SHARED_TEAM_TWO_BUTTON)) {
        net.setLocalSeatBattleTeam(seat.id, 'viking');
      }
    }
    if (confirm) activateSharedPointer(seat);
    if (match.phase === MATCH_PHASES.matchLobby && buttons.has(SHARED_CANCEL_BUTTON) && !previous.buttons.has(SHARED_CANCEL_BUTTON)) {
      if (seat.ready) net.setLocalSeatReady(seat.id, false);
      else if (seat.character) net.setLocalSeatCharacter(seat.id, null);
      else if (seat.id !== HOST_SEAT_ID) net.removeLocalSeat(seat.id);
    }
  }

  sharedSeatInput.pads.set(index, { buttons, wakeX, wakeY });
}

function renderCharacterSeatMarkers(match = net.match) {
  if (!characterSelect) return;
  for (const btn of characterSelect.querySelectorAll('[data-character]')) {
    btn.classList.remove('has-seat-markers');
    const markerWrap = btn.querySelector('.seat-markers');
    if (markerWrap) markerWrap.innerHTML = '';
  }

  if (!isSharedScreenMatch(match)) return;

  const seats = sharedSeatsFor(match);
  for (const seat of seats) {
    const character = seat.character;
    if (!character) continue;
    const btn = characterSelect.querySelector(`[data-character="${character}"]`);
    const markerWrap = btn?.querySelector('.seat-markers');
    if (!btn || !markerWrap) continue;

    const marker = document.createElement('span');
    marker.className = `seat-marker ${seat.character ? 'picked' : 'cursor'}`;
    marker.textContent = seat.id;
    marker.title = `${seat.id} ${seat.character ? 'picked' : 'selecting'} ${characterLabel(character)}`;
    marker.style.setProperty('--seat-accent', localSeatColor(seat.id));
    markerWrap.appendChild(marker);
    btn.classList.add('has-seat-markers');
  }
}

function pressedPadButtons(gamepad) {
  const buttons = new Set();
  for (let i = 0; i < (gamepad.buttons?.length ?? 0); i++) {
    if (padButton(gamepad, i)) buttons.add(i);
  }
  return buttons;
}

function padButton(gamepad, index) {
  const btn = gamepad?.buttons?.[index];
  return !!btn && (btn.pressed || btn.value > SHARED_PAD_BUTTON_DEADZONE);
}

function axisDirection(value, deadzone) {
  if (value < -deadzone) return -1;
  if (value > deadzone) return 1;
  return 0;
}

function axis(gamepad, index) {
  const value = Number(gamepad?.axes?.[index]);
  return Number.isFinite(value) ? value : 0;
}

function defaultSeatCursor(seatId) {
  const n = Math.max(1, Number(String(seatId ?? '').replace(/\D/g, '')) || 1);
  return (n - 1) % availableFighters().length;
}

function mapAtSeatCursor(seat, maps) {
  if (!maps.length) return null;
  if (!sharedSeatInput.mapCursorBySeat.has(seat?.id)) {
    const votedIndex = maps.findIndex((map) => map.id === seat?.mapVote);
    sharedSeatInput.mapCursorBySeat.set(seat.id, votedIndex >= 0 ? votedIndex : defaultMapCursor(seat?.id, maps));
  }
  return maps[sharedSeatInput.mapCursorBySeat.get(seat.id)] ?? maps[0];
}

function defaultMapCursor(seatId, maps) {
  const n = Math.max(1, Number(String(seatId ?? '').replace(/\D/g, '')) || 1);
  return maps.length ? (n - 1) % maps.length : 0;
}

function renderMapVote(match) {
  if (!mapVote || !mapVoteList) return;
  const voting = match.phase === MATCH_PHASES.mapVote;
  mapVote.hidden = !voting;
  if (!voting) {
    mapVoteList.innerHTML = '';
    renderedMapVoteScope = '';
    renderedMapVoteKeys = new Set();
    return;
  }

  const training = isTrainingMatch(match);
  const performanceTest = isPerformanceTestMatch(match);
  const soloTest = training || performanceTest;
  mapVote.dataset.mode = performanceTest ? MATCH_MODES.performance : training ? MATCH_MODES.training : '';
  if (mapVoteClock) mapVoteClock.hidden = soloTest;
  if (mapVoteFoot) mapVoteFoot.hidden = soloTest;
  if (mapVoteStep) mapVoteStep.textContent = performanceTest
    ? `Performance test - ${match.maxBots} bots`
    : training ? 'Training - pick a map' : 'Step 05 - Vote now';
  if (mapVoteTitle) mapVoteTitle.textContent = performanceTest
    ? 'Choose the test arena'
    : training ? 'Choose your practice arena' : 'Choose the arena';
  if (!soloTest) updateMapVoteTimer(match);
  const maps = match.mapVotes?.length ? match.mapVotes : match.maps ?? [];
  const sharedScreen = isSharedScreenMatch(match);
  const seats = sharedScreen ? sharedSeatsFor(match) : [];
  const myVote = sharedScreen ? localSeatById(match, HOST_SEAT_ID)?.mapVote ?? null : currentMatchPlayer(match)?.mapVote ?? null;
  const myDraft = sharedScreen ? mapAtSeatCursor(localSeatById(match, HOST_SEAT_ID), maps)?.id : null;
  if (mapLockBtn) {
    mapLockBtn.hidden = sharedScreen;
    mapLockBtn.disabled = !maps.length;
  }

  const voteScope = `${match.id}:${match.roundId ?? 0}`;
  const previousVoteKeys = renderedMapVoteScope === voteScope ? renderedMapVoteKeys : new Set();
  const nextVoteKeys = new Set();

  mapVoteList.innerHTML = maps
    .map((map, index) => {
      const voters = map.voters ?? [];
      const cursorSeats = sharedScreen
        ? seats.filter((seat) => seat.mapVote !== map.id && mapAtSeatCursor(seat, maps)?.id === map.id)
        : [];
      const chosen = (sharedScreen ? myDraft : myVote) === map.id;
      const tone = mapTone(map.id, index);
      // Forhandsbilden om den finns, annars arenabilden i full storlek.
      const image = map.thumb ?? map.asset;
      const hasImage = !!image;
      return `
        <button class="map-option ${hasImage ? 'has-image' : 'placeholder'} ${chosen ? 'on' : ''}" type="button" data-map-id="${escapeHtml(
          map.id,
        )}" aria-pressed="${chosen}" style="--map-tone:${tone};${hasImage ? `--map-image:url('${escapeHtml(image)}')` : ''}">
          <span class="map-name">${escapeHtml(map.name ?? map.id)}</span>
          <span class="map-count">${voters.length}</span>
          <span class="vote-pills">
            ${voters
              .map((voter) => {
                const voteKey = `${map.id}:${voter.seatId ?? voter.id}`;
                nextVoteKeys.add(voteKey);
                const fresh = !previousVoteKeys.has(voteKey);
                return `<span class="vote-pill ${fresh ? 'fresh' : ''} ${escapeHtml(voter.character ?? '')} ${sharedScreen ? 'local-seat-vote' : ''}" ${sharedScreen ? `style="--seat-accent:${localSeatColor(voter.seatId)}"` : ''} title="${escapeHtml(voter.n)}">${escapeHtml(voter.seatId ?? initials(voter.n))}</span>`;
              })
              .join('')}
            ${cursorSeats
              .map(
                (seat) =>
                  `<span class="vote-pill cursor local-seat-vote ${escapeHtml(seat.character ?? '')}" style="--seat-accent:${localSeatColor(seat.id)}" title="${escapeHtml(`${seat.id} selecting`)}">${escapeHtml(seat.id)}</span>`,
              )
              .join('')}
          </span>
        </button>`;
    })
    .join('');
  renderedMapVoteScope = voteScope;
  renderedMapVoteKeys = nextVoteKeys;
}

function renderRoundResults(match) {
  if (!roundResults || !roundResultScore || !roundResultNote || !roundResultTitle || !roundResultPodium) return;
  const showing = match.phase === MATCH_PHASES.results;
  roundResults.hidden = !showing;
  if (!showing) {
    roundResults.dataset.entryKey = '';
    return;
  }

  const cleo = Math.max(0, Number(match.finalScore?.cleo) || 0);
  const viking = Math.max(0, Number(match.finalScore?.viking) || 0);
  const freeForAll = isFreeForAllMatch(match);
  const ffaWinner = freeForAll ? match.roundResult?.winnerPlayer ?? null : null;
  const winner = freeForAll ? ffaWinner?.team ?? '' : cleo === viking ? '' : cleo > viking ? 'cleo' : 'viking';
  const winnerColor = (freeForAll ? FIGHTERS[winner] : BATTLE_TEAMS[winner])?.color ?? '#ffd166';
  const podium = Array.isArray(match.roundResult?.podium)
    ? match.roundResult.podium
    : match.roundResult?.mvp ? [{ ...match.roundResult.mvp, rank: 1 }] : [];
  const ffaTopKills = Math.max(0, Number((ffaWinner ?? podium[0])?.kills) || 0);

  roundResults.dataset.winner = winner || 'draw';
  roundResults.style.setProperty('--winner-bg', `color-mix(in srgb, ${winnerColor} 14%, transparent)`);
  roundResults.style.setProperty('--winner-border', `color-mix(in srgb, ${winnerColor} 40%, transparent)`);
  roundResultTitle.textContent = freeForAll
    ? ffaWinner ? `${ffaWinner.name} wins Free for All` : 'Free for All ends in a draw'
    : winner ? `${BATTLE_TEAMS[winner]?.name ?? 'Team'} is victorious` : 'The round ends in a draw';
  roundResultScore.classList.toggle('ffa', freeForAll);
  roundResultScore.innerHTML = freeForAll
    ? `<span>${ffaWinner ? 'Winner' : 'Top score'}</span><strong style="color:${characterColor((ffaWinner ?? podium[0])?.team)}">${ffaTopKills}</strong><span>Kills</span>`
    : `<span>Team 1</span><strong class="cleo-score">${cleo}</strong>
       <i>VS</i>
       <strong class="viking-score">${viking}</strong><span>Team 2</span>`;
  roundResultPodium.innerHTML = podium.length
    ? podium.map((player, index) => resultPodiumCard(player, index, freeForAll)).join('')
    : '<div class="podium-empty">No individual ranking — no kills or damage were recorded</div>';

  if (match.resultCounts === false) {
    roundResultNote.hidden = false;
    roundResultNote.innerHTML = `<b>Unranked</b><span>${escapeHtml(unrankedResultLabel(match.unrankedReason))}</span>`;
  } else {
    roundResultNote.hidden = true;
    roundResultNote.textContent = '';
  }
  if (viewAchievementsResultBtn) viewAchievementsResultBtn.hidden = match.statsEnabled === false;
  achievementsUi.renderSummary(match);
  const entryKey = `${match.id}:${match.roundId ?? 0}`;
  if (roundResults.dataset.entryKey !== entryKey) {
    roundResults.dataset.entryKey = entryKey;
    roundResults.classList.remove('vvc-enter');
    void roundResults.offsetWidth;
    roundResults.classList.add('vvc-enter');
  }
}

function resultPodiumCard(player, index, freeForAll = false) {
  const rank = Math.max(1, Math.min(3, Number(player?.rank) || index + 1));
  const team = CHARACTER_IDS.includes(player?.team) ? player.team : 'viking';
  const teamName = freeForAll ? characterLabel(team) : BATTLE_TEAMS[player?.battleTeam]?.name ?? 'Team';
  const label = rank === 1 ? (freeForAll ? 'Top fighter' : 'MVP') : rank === 2 ? 'Runner up' : 'Third place';
  const kills = Math.max(0, Number(player?.kills) || 0);
  const deaths = Math.max(0, Number(player?.deaths) || 0);
  const damage = Math.max(0, Number(player?.damageDealt) || 0);
  const points = Math.max(0, Number(player?.points) || 0);
  const healing = Math.max(0, Number(player?.contribution?.healing) || 0);
  const protection = Math.max(0, Number(player?.contribution?.protection) || 0);
  const buffDamage = Math.max(0, Number(player?.contribution?.buffDamage) || 0);
  return `
    <article class="podium-entry rank-${rank}" data-team="${team}">
      <div class="podium-card">
        <div class="podium-place"><b>#${rank}</b><span>${label}</span></div>
        <div class="podium-art">${podiumFighterArt(team, teamName)}</div>
        <div class="podium-identity"><small>${teamName}</small><strong>${escapeHtml(player?.name || 'Unknown fighter')}</strong></div>
        <div class="podium-stats">
          <div class="podium-stat"><b>${points}</b><span>Points</span></div>
          <div class="podium-stat"><b>${kills}</b><span>Kills</span></div>
          <div class="podium-stat"><b>${damage}</b><span>Damage</span></div>
          <div class="podium-stat" title="Healing ${healing} · Protection ${protection} · Buff ${buffDamage} · Deaths ${deaths}"><b>${healing + protection + buffDamage}</b><span>Support</span></div>
        </div>
      </div>
      <div class="podium-plinth" aria-hidden="true"><strong>${rank}</strong></div>
    </article>`;
}

function updatePhaseTimers() {
  const match = net.match;
  if (match?.phase === MATCH_PHASES.mapVote && !isSoloTestMatch(match)) updateMapVoteTimer(match);
  updateMatchClock(match);
  if (currentView === 'game') updateFightOverlay(match);
}

function updateMapVoteTimer(match) {
  if (!mapVoteTimer) return;
  const left = remainingMs(match.voteEndsAt);
  mapVoteTimer.textContent = formatClock(left);
  mapVote?.style.setProperty('--vote-progress', `${Math.max(0, Math.min(100, (left / MAP_VOTE_MS) * 100)).toFixed(1)}%`);
}

function updateFightOverlay(match = net.match) {
  if (!fightOverlay || !fightCopy) return;

  if (match?.phase === MATCH_PHASES.countdown && !isSoloTestMatch(match)) {
    fightOverlay.hidden = false;
    fightOverlay.classList.add('countdown-mode');
    fightOverlay.classList.remove('fight-mode');
    setFightCopy(String(Math.max(1, Math.ceil(remainingMs(match.countdownEndsAt) / 1000))), 'vvc-count');
    return;
  }

  if (match?.phase === MATCH_PHASES.playing && performance.now() < fightFlashUntil) {
    fightOverlay.hidden = false;
    fightOverlay.classList.remove('countdown-mode');
    fightOverlay.classList.add('fight-mode');
    setFightCopy('FIGHT', 'vvc-fight');
    return;
  }

  fightOverlay.hidden = true;
  fightOverlay.classList.remove('countdown-mode', 'fight-mode');
  resetFightCopy();
}

function updateMatchClock(match = net.match) {
  if (!matchClock) return;

  const live =
    (match?.phase === MATCH_PHASES.countdown || match?.phase === MATCH_PHASES.playing) && !isSoloTestMatch(match);
  matchClock.hidden = !live;
  if (!live) {
    matchClock.textContent = formatClock(MATCH_DURATION_MS);
    matchClock.classList.remove('low', 'critical');
    return;
  }

  const left =
    match.phase === MATCH_PHASES.playing && Number(match.matchEndsAt) > 0 ? remainingMs(match.matchEndsAt) : MATCH_DURATION_MS;
  matchClock.textContent = formatClock(left);
  matchClock.classList.toggle('low', match.phase === MATCH_PHASES.playing && left <= 60000 && left > 10000);
  matchClock.classList.toggle('critical', match.phase === MATCH_PHASES.playing && left <= 10000);
}

function setFightCopy(text, mode) {
  if (lastFightText === text && lastFightMode === mode) return;
  lastFightText = text;
  lastFightMode = mode;
  fightCopy.className = '';
  void fightCopy.offsetWidth;
  fightCopy.textContent = text;
  fightCopy.classList.add(mode);
}

function resetFightCopy() {
  lastFightText = '';
  lastFightMode = '';
  if (fightCopy) fightCopy.className = '';
}

function triggerFightSlam() {
  if (!stage || !fightOverlay || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  stage.classList.remove('vvc-shake');
  void stage.offsetWidth;
  stage.classList.add('vvc-shake');
  window.setTimeout(() => stage.classList.remove('vvc-shake'), 540);

  const whiteout = document.createElement('div');
  whiteout.className = 'fight-whiteout';
  fightOverlay.appendChild(whiteout);
  window.setTimeout(() => whiteout.remove(), 540);
}

function initAudioDebug() {
  if (!AUDIO_DEBUG) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.title = 'Test audio';
  btn.setAttribute('aria-label', 'Test audio');
  btn.textContent = '♪';
  btn.style.cssText = [
    'position:fixed',
    'right:14px',
    'bottom:14px',
    'z-index:99999',
    'width:44px',
    'height:44px',
    'border-radius:50%',
    'border:1px solid rgba(255,255,255,0.38)',
    'background:rgba(10,15,30,0.88)',
    'color:#ffd166',
    'font:700 24px/1 system-ui,sans-serif',
    'box-shadow:0 10px 30px rgba(0,0,0,0.34)',
    'cursor:pointer',
  ].join(';');
  btn.addEventListener('click', async () => {
    audio.setMuted(false);
    audio.setMasterVolume(1);
    audio.setSfxVolume(1);
    btn.textContent = '...';
    const beep = await audio.testBeep();
    console.log('audio beep status', beep);
    window.setTimeout(async () => {
      const sun = await audio.testSunFire();
      console.log('audio sunfire status', sun);
      btn.textContent = '♪';
    }, 420);
  });
  document.body.appendChild(btn);
}

function initNetDebug(enabled = false) {
  const el = document.createElement('div');
  el.id = 'net-debug';
  el.hidden = true;
  document.body.appendChild(el);

  const api = {
    enabled: false,
    lastUpdate: 0,
    lastLogAt: 0,
    rows: [],
    droppedRows: 0,
    lastExportName: '',
    statusText: '',
    lastPerformanceTestConditions: null,
    set(on) {
      this.enabled = !!on;
      el.hidden = !this.enabled;
      localStorage.setItem('vvc.netDebug', this.enabled ? '1' : '0');
      this.logEvent(this.enabled ? 'enabled' : 'disabled');
      if (this.enabled) this.sample(performance.now());
      if (this.enabled) this.update(performance.now(), true);
    },
    toggle() {
      this.set(!this.enabled);
    },
    sample(now = performance.now()) {
      const metrics = clientMetricsSnapshot(now);
      const conditions = netLogTestConditions();
      if (conditions.type === 'visual-performance-test') this.lastPerformanceTestConditions = conditions;
      this.lastLogAt = now;
      this.append({
        type: 'sample',
        ts: new Date().toISOString(),
        perfMs: Math.round(now),
        view: currentView,
        match: netLogMatchContext(),
        metrics: netLogMetrics(metrics),
      });
      return metrics;
    },
    logEvent(event, extra = {}) {
      this.append({
        type: 'event',
        event,
        ts: new Date().toISOString(),
        perfMs: Math.round(performance.now()),
        view: currentView,
        match: netLogMatchContext(),
        ...extra,
      });
    },
    append(row) {
      this.rows.push(row);
      while (this.rows.length > NET_LOG_MAX_ROWS) {
        this.rows.shift();
        this.droppedRows++;
      }
    },
    download() {
      if (this.enabled) this.sample(performance.now());
      const exportedAt = new Date();
      const currentConditions = netLogTestConditions();
      const meta = {
        type: 'meta',
        version: NET_LOG_VERSION,
        exportedAt: exportedAt.toISOString(),
        page: location.href,
        userAgent: navigator.userAgent,
        droppedRows: this.droppedRows,
        rowCount: this.rows.length,
        sampleMs: NET_LOG_SAMPLE_MS,
        // A test may have returned to the lobby before the operator exports
        // its log. Retain the last visual-test setup in that case.
        testConditions: currentConditions.type === 'visual-performance-test'
          ? currentConditions
          : this.lastPerformanceTestConditions ?? currentConditions,
      };
      const text = `${[meta, ...this.rows].map((row) => JSON.stringify(row)).join('\n')}\n`;
      const filename = netLogFilename(exportedAt);
      downloadTextFile(filename, text, 'application/x-ndjson');
      this.lastExportName = filename;
      this.statusText = `saved ${formatDebugTime(exportedAt)}`;
      this.update(performance.now(), true);
      return { filename, rows: this.rows.length, bytes: text.length };
    },
    clear() {
      this.rows = [];
      this.droppedRows = 0;
      this.lastPerformanceTestConditions = null;
      this.statusText = 'cleared';
      this.update(performance.now(), true);
    },
    update(now, force = false) {
      if (this.enabled && now - this.lastLogAt >= NET_LOG_SAMPLE_MS) this.sample(now);
      if (!this.enabled || (!force && now - this.lastUpdate < 250)) return;
      this.lastUpdate = now;
      renderNetDebug(el, clientMetricsSnapshot(now), this);
    },
  };

  window.addEventListener('keydown', (e) => {
    if (e.key === 'F8' && (e.ctrlKey || e.shiftKey)) {
      e.preventDefault();
      api.toggle();
    } else if (e.key === 'F9' && (e.ctrlKey || e.shiftKey)) {
      e.preventDefault();
      api.download();
    }
  });

  api.set(enabled);
  return api;
}

function renderNetDebug(el, m, log) {
  el.innerHTML = `
    <div class="net-debug-head">
      <span>NET</span>
      <b class="${m.connected ? 'ok' : 'bad'}">${m.connected ? 'online' : 'offline'}</b>
    </div>
    <div class="net-debug-grid">
      <span>FPS</span><b>${m.fps.toFixed(1)} <small>p95 gap ${fmtMs(m.frameIntervalMsP95)}</small></b>
      <span>render</span><b>${fmtMs(m.frameMsAvg)} <small>p95 ${fmtMs(m.frameMsP95)} · p99 ${fmtMs(m.frameMsP99)}</small></b>
      <span>RTT</span><b>${fmtMs(m.rttMs)} <small>last ${fmtMs(m.rttLastMs)}</small></b>
      <span>jitter</span><b>${fmtMs(m.rttJitterMs)}</b>
      <span>state</span><b>${fmtHz(m.stateHz)} <small>${fmtMs(m.stateIntervalMs)} gap</small></b>
      <span>state size</span><b>${fmtBytes(m.stateBytesAvg)} <small>last ${fmtBytes(m.stateBytesLast)}</small></b>
      <span>down</span><b>${fmtKbps(m.inKbps)} <small>${fmtRate(m.inMsgPs)} msg/s</small></b>
      <span>up</span><b>${fmtKbps(m.outKbps)} <small>${fmtRate(m.outMsgPs)} msg/s</small></b>
      <span>buffer</span><b>${fmtMs(m.bufferMs)} <small>${m.bufferFrames} frames</small></b>
      <span>ticks</span><b>${m.tick ?? '-'} <small>miss ${m.tickGaps}</small></b>
      <span>input-FX</span><b>${fmtMs(m.localFxDelayMs)} <small>last ${fmtMs(m.localFxDelayLastMs)}</small></b>
      <span>log</span><b>${log.rows.length} rows <small>${escapeHtml(log.statusText || 'ready')}</small></b>
    </div>
  `;
}

function netLogMatchContext() {
  const match = net.match;
  return {
    id: match?.id ?? null,
    phase: match?.phase ?? null,
    mode: match?.mode ?? null,
    maxBots: isPerformanceTestMatch(match) ? match.maxBots ?? null : null,
    sharedScreen: !!match?.sharedScreen,
    playerCount: match?.playerCount ?? match?.players?.length ?? null,
    localPlayerIds: net.localPlayerIds(),
  };
}

/**
 * Capture the conditions that produced an exported visual-load-test report.
 * These are configuration values, not live metrics: the latter stay in each
 * sampled row. Keeping them together in the meta row makes a saved report
 * self-describing even when it is viewed outside the game.
 */
function netLogTestConditions() {
  const match = net.match;
  const performanceTest = isPerformanceTestMatch(match);
  const latestPlayers = net.latest ? [...net.latest.players.values()] : [];
  const selectedMap = match?.selectedMap ?? null;
  const map = selectedMap ? MAPS.find((entry) => entry.id === selectedMap) : null;
  const observedBots = latestPlayers.filter((player) => String(player.n ?? '').startsWith('Perf Bot '));
  return {
    type: performanceTest ? 'visual-performance-test' : 'network-debug-session',
    mode: match?.mode ?? null,
    matchId: match?.id ?? null,
    phase: match?.phase ?? null,
    map: selectedMap ? { id: selectedMap, name: map?.name ?? selectedMap } : null,
    configuredBots: performanceTest ? match.maxBots ?? null : null,
    observedBots: performanceTest && net.latest ? observedBots.length : null,
    observedPlayers: net.latest ? latestPlayers.length : null,
    matchPlayers: match?.playerCount ?? match?.players?.length ?? null,
    botSetup: performanceTest ? {
      minBots: PERFORMANCE_TEST.minBots,
      maxBots: PERFORMANCE_TEST.maxBots,
      abilityCooldownCapMs: PERFORMANCE_TEST.abilityCooldownMs,
      attackDelayMs: [PERFORMANCE_TEST.attackDelayMinMs, PERFORMANCE_TEST.attackDelayMaxMs],
      abilityDelayMs: [PERFORMANCE_TEST.abilityDelayMinMs, PERFORMANCE_TEST.abilityDelayMaxMs],
      engageDistance: PERFORMANCE_TEST.engageDistance,
    } : null,
    client: {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      devicePixelRatio: window.devicePixelRatio || 1,
    },
  };
}

function netLogMetrics(m) {
  return {
    connected: m.connected,
    fps: roundMetric(m.fps),
    frameMsAvg: roundMetric(m.frameMsAvg),
    frameMsP95: roundMetric(m.frameMsP95),
    frameMsP99: roundMetric(m.frameMsP99),
    frameIntervalMsAvg: roundMetric(m.frameIntervalMsAvg),
    frameIntervalMsP95: roundMetric(m.frameIntervalMsP95),
    frameSamples: m.frameSamples,
    interpMs: roundMetric(m.interpMs),
    serverOffsetMs: roundMetric(m.serverOffsetMs),
    rttMs: roundMetric(m.rttMs),
    rttLastMs: roundMetric(m.rttLastMs),
    rttJitterMs: roundMetric(m.rttJitterMs),
    pingLost: m.pingLost,
    inKbps: roundMetric(m.inKbps),
    outKbps: roundMetric(m.outKbps),
    inMsgPs: roundMetric(m.inMsgPs),
    outMsgPs: roundMetric(m.outMsgPs),
    stateHz: roundMetric(m.stateHz),
    stateBytesAvg: roundMetric(m.stateBytesAvg),
    stateBytesLast: m.stateBytesLast,
    stateIntervalMs: roundMetric(m.stateIntervalMs),
    stateJitterMs: roundMetric(m.stateJitterMs),
    tick: m.tick,
    tickGaps: m.tickGaps,
    outOfOrderStates: m.outOfOrderStates,
    bufferMs: roundMetric(m.bufferMs),
    bufferFrames: m.bufferFrames,
    localFxDelayMs: roundMetric(m.localFxDelayMs),
    localFxDelayLastMs: roundMetric(m.localFxDelayLastMs),
    localFxDelayWindowMs: roundMetric(m.localFxDelayWindowMs),
    localFxSamples: m.localFxSamples,
    totals: m.totals,
    types: m.types,
  };
}

function roundMetric(value) {
  return Number.isFinite(value) ? Math.round(value * 10) / 10 : 0;
}

function netLogFilename(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `vvc-netlog-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(
    date.getMinutes(),
  )}${pad(date.getSeconds())}.jsonl`;
}

function downloadTextFile(filename, text, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatDebugTime(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function fmtMs(value) {
  return value > 0 ? `${Math.round(value)}ms` : '-';
}

function fmtHz(value) {
  return value > 0 ? `${value.toFixed(1)}Hz` : '-';
}

function fmtRate(value) {
  return value > 0 ? value.toFixed(1) : '-';
}

function fmtKbps(value) {
  if (value <= 0) return '-';
  return value >= 1000 ? `${(value / 1000).toFixed(2)}Mbps` : `${Math.round(value)}kbps`;
}

function fmtBytes(value) {
  if (value <= 0) return '-';
  return value >= 1024 ? `${(value / 1024).toFixed(1)}KB` : `${Math.round(value)}B`;
}

function initMenuClicks() {
  document.addEventListener(
    'click',
    (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      if (!btn.closest('.app-view, #overlay')) return;
      audio.playMenuClick();
    },
    true,
  );
}

function isAudioDebugFx(fx) {
  if (fx.k?.startsWith('sun_fire')) return true;
  if (fx.team === 'cleo' && (fx.k === 'sand_blast' || fx.k === 'blink' || fx.k === 'power_shield')) return true;
  if (fx.team !== 'viking') return false;
  return fx.k === 'swing' || fx.k === 'axe_throw' || fx.k === 'axe_hit' || fx.k === 'hit' || fx.k === 'combo';
}

function currentMatchPlayer(match = net.match) {
  return match?.players?.find((player) => player.id === net.sessionId) ?? null;
}

function sharedSeatsFor(match = net.match) {
  const seats = match?.localSeats ?? match?.seats ?? [];
  return [...seats].sort((a, b) => seatSortIndex(a.id) - seatSortIndex(b.id));
}

function seatSortIndex(seatId) {
  const index = LOCAL_SEAT_IDS.indexOf(seatId);
  return index < 0 ? LOCAL_SEAT_IDS.length : index;
}

function localSeatById(match, seatId) {
  return sharedSeatsFor(match).find((seat) => seat.id === seatId) ?? null;
}

function localSeatForGamepad(match, index) {
  const wanted = Number(index);
  return (
    sharedSeatsFor(match).find((seat) => seat.inputDevice?.type === 'gamepad' && Number(seat.inputDevice.index) === wanted) ?? null
  );
}

function isTrainingMatch(match) {
  return match?.mode === MATCH_MODES.training;
}

function isPerformanceTestMatch(match) {
  return match?.mode === MATCH_MODES.performance;
}

function isSoloTestMatch(match) {
  return isTrainingMatch(match) || isPerformanceTestMatch(match);
}

function isSharedScreenMatch(match) {
  return !!match?.sharedScreen || match?.mode === MATCH_MODES.sharedScreen;
}

function isFreeForAllMatch(match) {
  return match?.gameMode === GAME_MODES.freeForAll;
}

function mapName(match, mapId) {
  if (!mapId) return '';
  const map = match?.maps?.find((item) => item.id === mapId);
  return map?.name ?? mapId;
}

function currentArena(match = net.match) {
  const selectedId = match?.selectedMap ?? match?.maps?.find((map) => map.asset)?.id ?? MAPS.find((map) => map.asset)?.id;
  const config = MAPS.find((map) => map.id === selectedId) ?? MAPS.find((map) => map.asset) ?? MAPS[0];
  return {
    // Bildlosa kartor ar platshallare och lanar fjordens bild.
    asset: config?.asset ?? '/assets/arena_nordic.png',
    theme: mapThemeFor(config?.id),
    layout: mapLayoutFor(config?.id),
  };
}

function characterLabel(character) {
  return FIGHTERS[character]?.name ?? 'Unpicked';
}

function podiumFighterArt(character, label) {
  const frames = renderer.sprites[character]?.manifest.polish?.victory;
  if (frames?.length) {
    return frames
      .map((file, i) => `<img class="${character}-victory-frame frame-${i + 1}" src="/assets/${character}/${file}" alt="${i === 0 ? escapeHtml(label) : ''}" />`)
      .join('');
  }
  return `<img src="${fighterPresentationAsset(character)}" alt="${escapeHtml(label)}" />`;
}

function playerStatus(player, match) {
  const character = characterLabel(player.character);
  if (match.phase === MATCH_PHASES.matchLobby) return player.id === net.sessionId ? `${character} - you` : character;
  if (match.phase === MATCH_PHASES.mapVote) return `${character} - ${mapName(match, player.mapVote) || 'no vote'}`;
  if (match.phase === MATCH_PHASES.results) return `${character} - ready for next round`;
  return character;
}

function localSeatStatus(seat, match) {
  const character = characterLabel(seat.character);
  if (match.phase === MATCH_PHASES.matchLobby) return seat.character ? `${character} - local` : 'Choose a fighter';
  if (match.phase === MATCH_PHASES.mapVote) return `${character} - ${mapName(match, seat.mapVote) || 'no vote'}`;
  if (match.phase === MATCH_PHASES.results) return `${character} - ready for next round`;
  return character;
}

function localSeatInputLabel(seat) {
  const offline = seat.connected === false ? ' offline' : '';
  if (seat.inputDevice?.type === 'keyboard') return `keyboard${offline}`;
  if (seat.inputDevice?.type === 'gamepad') return `Pad ${Number(seat.inputDevice.index) + 1}${offline}`;
  return '';
}

function unrankedResultLabel(reason) {
  if (reason === 'sharedScreen') return 'Shared screen — no profile stats recorded';
  if (reason === 'soloTimeUp') return 'Solo timeout — no win rate or team points';
  return 'No win rate or team points';
}

function phaseLabel(phase) {
  switch (phase) {
    case 'globalLobby':
      return 'Global lobby';
    case 'matchLobby':
      return 'Lobby';
    case 'mapVote':
      return 'Map vote';
    case 'countdown':
      return 'Countdown';
    case 'playing':
      return 'In match';
    case 'results':
      return 'Results';
    default:
      return phase || 'Unknown';
  }
}

function remainingMs(endsAt) {
  return Math.max(0, Number(endsAt || 0) - net.serverNow());
}

function characterColor(character) {
  return FIGHTERS[character]?.color ?? 'rgba(255,255,255,0.22)';
}

function mapTone(mapId, index = 0) {
  return MAP_TONES[mapId] ?? ROW_ACCENTS[index % ROW_ACCENTS.length];
}

function initials(name) {
  const clean = String(name || '').trim();
  return (clean.match(/\b\w/g) ?? [clean[0] ?? '?']).slice(0, 2).join('').toUpperCase();
}

function formatClock(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

// ------------------------------------------------------------------ hjalp

window.vvc = { net, renderer, hud, audio, netDebug };

function formatPlayTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderLeaderboard(entries) {
  if (!boardBody) return;
  const seasonLabel = document.querySelector('.leaderboard-sub');
  if (seasonLabel) seasonLabel.textContent = entries[0]?.season ? `Season ${entries[0].season}` : 'Historical standings';
  leaderboardEntries = new Map(entries.map((entry, index) => [entry.id, { ...entry, rank: index + 1 }]));

  if (!entries.length) {
    boardBody.innerHTML = '<div class="lb-empty">No stats yet.</div>';
    hidePlayerCard();
    if (openProfileId && openProfileId !== net.profile?.id) closeProfile();
    return;
  }

  boardBody.innerHTML = entries
    .map((entry, index) => {
      const rank = index + 1;
      const kills = Number(entry.kills) || 0;
      const deaths = Number(entry.deaths) || 0;
      const avatar = fighterAsset(entry.fav);
      return `
        <div class="lb-row ${rank <= 3 ? 'top' : ''}" data-profile-id="${entry.id}" style="--row-accent:${fighterAccent(entry.fav)}">
          <span class="lb-rank">${rank}</span>
          <span class="lb-avatar">${avatar ? `<img src="${avatar}" alt="" />` : ''}</span>
          <span class="lb-id">
            <span class="lb-name">${escapeHtml(entry.n)}</span>
            <span class="lb-record">${kills}K &middot; ${deaths}D</span>
          </span>
          <span class="lb-score">
            <span class="lb-rating">${Number(entry.pts) || 0}</span>
            <span class="lb-pts">pts</span>
          </span>
        </div>`;
    })
    .join('');

  // Halla en oppen profil i synk med farsk leaderboard-data.
  if (openProfileId) {
    if (leaderboardEntries.has(openProfileId) || openProfileId === net.profile?.id) renderProfile(openProfileId);
    else closeProfile();
  }
}

function initPlayerCard() {
  if (!boardBody) return;
  myProfileBtn?.addEventListener('click', () => openProfile(net.profile?.id ?? net.profileId));

  boardBody.addEventListener('pointerover', (e) => {
    const row = e.target.closest('.lb-row');
    if (!row) return;
    clearHideCardTimer();
    showPlayerCard(Number(row.dataset.profileId), row);
  });

  boardBody.addEventListener('pointerout', (e) => {
    const row = e.target.closest('.lb-row');
    if (!row) return;
    if (row.contains(e.relatedTarget)) return;
    scheduleHidePlayerCard();
  });

  boardBody.addEventListener('click', (e) => {
    const row = e.target.closest('.lb-row');
    if (!row) return;
    openProfile(Number(row.dataset.profileId));
  });

  fighterProfileBack?.addEventListener('click', closeProfile);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openProfileId) closeProfile();
  });
  window.addEventListener('resize', () => {
    if (!hoverCardId || !playerCard || playerCard.hidden) return;
    const row = boardBody.querySelector(`[data-profile-id="${hoverCardId}"]`);
    if (row) positionPlayerCard(row);
  });
}

function killDeathRatio(kills, deaths) {
  if (deaths > 0) return (kills / deaths).toFixed(2);
  return kills > 0 ? '∞' : '0.00';
}

function showPlayerCard(profileId, row) {
  const entry = leaderboardEntries.get(profileId);
  if (!entry || !playerCard) return;

  clearHideCardTimer();
  hoverCardId = profileId;

  const kills = Number(entry.kills) || 0;
  const deaths = Number(entry.deaths) || 0;
  playerCard.style.setProperty('--card-accent', fighterAccent(entry.fav));
  playerCard.innerHTML = `
    <div class="pc-head">
      <span class="pc-name">${escapeHtml(entry.n)}</span>
      <span class="pc-tag">${killDeathRatio(kills, deaths)} K/D</span>
    </div>
    <div class="pc-stats">
      <div class="pc-stat"><div class="k">Points</div><div class="v">${Number(entry.pts) || 0}</div></div>
      <div class="pc-stat"><div class="k">Playtime</div><div class="v">${formatPlayTime(entry.ms)}</div></div>
      <div class="pc-stat"><div class="k">Kills</div><div class="v">${kills}</div></div>
      <div class="pc-stat"><div class="k">Deaths</div><div class="v">${deaths}</div></div>
    </div>
    <div class="pc-foot">Click for full profile &#9656;</div>`;
  playerCard.hidden = false;
  positionPlayerCard(row);
}

function hidePlayerCard() {
  clearHideCardTimer();
  hoverCardId = 0;
  if (playerCard) playerCard.hidden = true;
}

function scheduleHidePlayerCard() {
  clearHideCardTimer();
  hideCardTimer = window.setTimeout(hidePlayerCard, 90);
}

function clearHideCardTimer() {
  if (!hideCardTimer) return;
  clearTimeout(hideCardTimer);
  hideCardTimer = 0;
}

function positionPlayerCard(row) {
  if (!row || !playerCard) return;
  const rect = row.getBoundingClientRect();
  const margin = 12;
  const width = playerCard.offsetWidth || 212;
  const height = playerCard.offsetHeight || 160;

  // Ligger till vanster om raden (leaderboarden ar hogerkolumn), faller
  // tillbaka till hogersidan om det inte far plats.
  let left = rect.left - width - 10;
  if (left < margin) left = rect.right + 10;
  left = Math.min(Math.max(margin, left), window.innerWidth - width - margin);

  const top = Math.min(Math.max(margin, rect.top), window.innerHeight - height - margin);

  playerCard.style.left = `${left}px`;
  playerCard.style.top = `${top}px`;
}

function openProfile(profileId) {
  const entry = profileId === net.profile?.id ? net.profile : leaderboardEntries.get(profileId);
  if (!entry || !fighterProfile) return;

  hidePlayerCard();
  openProfileId = profileId;
  openProfilePeriod = 'total';
  renderProfile(profileId);
  fighterProfile.hidden = false;
  globalLobby.hidden = true;
}

let openProfilePeriod = 'total';

fighterProfileTabs?.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-profile-period]');
  if (!tab || !fighterProfileTabs.contains(tab)) return;
  openProfilePeriod = tab.dataset.profilePeriod;
  renderProfile(openProfileId);
});

fighterProfileTabs?.addEventListener('keydown', (event) => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tabs = [...fighterProfileTabs.querySelectorAll('[role="tab"]')];
  const index = tabs.indexOf(document.activeElement);
  if (index < 0) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
    : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  tabs[next].click();
  fighterProfileTabs.querySelector(`[data-profile-period="${openProfilePeriod}"]`)?.focus();
});

function renderProfile(profileId) {
  const entry = profileId === net.profile?.id ? net.profile : leaderboardEntries.get(profileId);
  if (!entry || !fighterProfile) return;

  const kills = Number(entry.allTimeKills ?? entry.kills) || 0;
  const deaths = Number(entry.allTimeDeaths ?? entry.deaths) || 0;

  fighterProfileName.textContent = entry.n;
  const allTimePoints = Number(entry.allTimePts ?? entry.pts) || 0;
  const seasons = entry.stats?.seasons ?? entry.seasons ?? {};
  const lifetimeSupport = Object.values(seasons).reduce((total, counters) => {
    for (const key of ['assists', 'healing', 'protection', 'buffDamage']) total[key] += Math.max(0, Number(counters?.[key]) || 0);
    return total;
  }, { assists: 0, healing: 0, protection: 0, buffDamage: 0 });
  const support = lifetimeSupport;
  const supportPeriod = 'all seasons';
  const seasonIds = [...new Set([entry.season, ...Object.keys(seasons), ...(entry.seasonHistory ?? []).map((season) => season.id)])]
    .filter((id) => /^\d+$/.test(String(id)) && Number(id) >= 2)
    .sort((a, b) => Number(b) - Number(a));
  const periods = ['total', ...seasonIds, ...(Number(entry.legacyPts) > 0 ? ['1'] : [])];
  if (!periods.includes(openProfilePeriod)) openProfilePeriod = 'total';
  const selectedSeason = (entry.seasonHistory ?? []).find((season) => season.id === openProfilePeriod);
  const allTimeFavorite = entry.allTimeFav ?? entry.fav ?? 'None yet';
  const useAllTimeFallback = openProfilePeriod === entry.season && selectedSeason?.fav == null;
  let favorite = selectedSeason?.fav ?? 'None yet';
  if (openProfilePeriod === 'total' || useAllTimeFallback) favorite = allTimeFavorite;
  if (openProfilePeriod === '1') favorite = 'Not tracked';
  const avatar = fighterAsset(favorite);
  fighterProfile.style.setProperty('--profile-accent', fighterAccent(favorite));
  if (avatar) fighterProfileImg.src = avatar;
  else fighterProfileImg.removeAttribute('src');
  fighterProfileRank.textContent = `Rank ${leaderboardEntries.get(profileId)?.rank ?? entry.rank ?? '-'} · ${favorite}`;
  const tabsHtml = periods.map((period) => `
    <button type="button" role="tab" data-profile-period="${period}" aria-selected="${period === openProfilePeriod}" tabindex="${period === openProfilePeriod ? 0 : -1}" class="${period === openProfilePeriod ? 'active' : ''}">${period === 'total' ? 'All time' : `Season ${period}`}</button>
  `).join('');
  if (fighterProfileTabs.innerHTML !== tabsHtml) fighterProfileTabs.innerHTML = tabsHtml;

  let tiles;
  if (openProfilePeriod === 'total') {
    fighterProfileRating.textContent = String(allTimePoints);
    fighterProfileRatingLabel.textContent = 'all-time pts';
    fighterProfileRecord.textContent = `${kills} kills · ${deaths} deaths`;
    tiles = [
    { k: 'All-time points', v: allTimePoints, sub: 'including historical kills' },
    { k: 'Assists', v: Number(support.assists) || 0, sub: supportPeriod },
    { k: 'Healing', v: Number(support.healing) || 0, sub: `effective HP · ${supportPeriod}` },
    { k: 'Protection', v: Number(support.protection) || 0, sub: `damage absorbed · ${supportPeriod}` },
    { k: 'Buff impact', v: Number(support.buffDamage) || 0, sub: `extra damage · ${supportPeriod}` },
    { k: 'Historical points', v: Number(entry.legacyPts) || 0, sub: 'before season 2 · 50 pts per kill' },
    { k: 'Kills', v: kills, sub: 'total' },
    { k: 'Deaths', v: deaths, sub: 'total' },
    { k: 'Damage', v: Number(entry.allTimeStats?.damage ?? entry.stats?.combat?.damageDealt ?? Object.values(seasons).reduce((sum, counters) => sum + (Number(counters.damage) || 0), 0)) || 0, sub: 'all time' },
    { k: 'Matches', v: Number(entry.allTimeStats?.matches ?? entry.stats?.matches?.played) || 0, sub: 'all time' },
    { k: 'Wins', v: Number(entry.allTimeStats?.wins ?? entry.stats?.matches?.wins) || 0, sub: 'all time' },
    { k: 'K/D', v: killDeathRatio(kills, deaths), sub: 'ratio' },
    { k: 'Play time', v: formatPlayTime(entry.allTimeMs ?? entry.ms), sub: 'in arena' },
    { k: 'Main', v: favorite, sub: 'favorite fighter' },
    { k: 'Prey', v: entry.prey?.name ?? '-', sub: entry.prey ? `${entry.prey.count} kills` : 'none yet' },
    { k: 'Nemesis', v: entry.nemesis?.name ?? '-', sub: entry.nemesis ? `${entry.nemesis.count} deaths` : 'none yet' },
    ];
  } else if (openProfilePeriod === '1') {
    const points = Number(entry.legacyPts) || 0;
    const historicalKills = Math.max(0, Number(entry.legacyKills) || Math.floor(points / 50));
    fighterProfileRating.textContent = String(points);
    fighterProfileRatingLabel.textContent = 'historical pts';
    fighterProfileRecord.textContent = `${historicalKills} historical kills`;
    tiles = [
      { k: 'Historical points', v: points, sub: 'before season 2' },
      { k: 'Historical kills', v: historicalKills, sub: '50 points per kill' },
      { k: 'Other statistics', v: '—', sub: 'not tracked by season before season 2' },
    ];
  } else {
    const id = openProfilePeriod;
    const counters = seasons[id] ?? (entry.season === id ? entry.contribution : null) ?? {};
    const points = Number(selectedSeason?.pts
      ?? (entry.season === id ? entry.seasonPts ?? entry.pts : 0)) || 0;
    const current = entry.season === id;
    const periodLabel = `season ${id}`;
    fighterProfileRating.textContent = String(points);
    fighterProfileRatingLabel.textContent = `${periodLabel} pts`;
    fighterProfileRecord.textContent = `${Number(counters.kills) || 0} kills · ${Number(counters.deaths) || 0} deaths`;
    tiles = [
      { k: 'Points', v: points, sub: current ? 'current season' : 'season total' },
      { k: 'Kills', v: Number(counters.kills) || 0, sub: periodLabel },
      { k: 'Deaths', v: Number(counters.deaths) || 0, sub: periodLabel },
      { k: 'K/D', v: killDeathRatio(Number(counters.kills) || 0, Number(counters.deaths) || 0), sub: periodLabel },
      { k: 'Assists', v: Number(counters.assists) || 0, sub: periodLabel },
      { k: 'Damage', v: Number(counters.damage) || 0, sub: 'effective HP' },
      { k: 'Healing', v: Number(counters.healing) || 0, sub: 'ally HP restored' },
      { k: 'Protection', v: Number(counters.protection) || 0, sub: 'ally damage absorbed' },
      { k: 'Buff impact', v: Number(counters.buffDamage) || 0, sub: 'extra ally damage' },
      { k: 'Matches', v: Number(counters.matches) || 0, sub: periodLabel },
      { k: 'Wins', v: Number(counters.wins) || 0, sub: periodLabel },
      { k: 'Main', v: favorite, sub: useAllTimeFallback ? 'all-time favorite' : 'favorite fighter' },
    ];
  }

  fighterProfileTiles.innerHTML = tiles
    .map(
      (t) => `
        <div class="profile-tile">
          <div class="k">${escapeHtml(t.k)}</div>
          <div class="v">${escapeHtml(String(t.v))}</div>
          <div class="sub">${escapeHtml(t.sub)}</div>
        </div>`,
    )
    .join('');
}

function closeProfile() {
  openProfileId = 0;
  if (fighterProfile) fighterProfile.hidden = true;
  if (currentView === 'lobby' && globalLobby) globalLobby.hidden = false;
}

function loadClientId() {
  const key = 'vvc.clientId';
  let id = localStorage.getItem(key);
  if (!id) {
    id = createClientId();
    localStorage.setItem(key, id);
  }
  return id;
}

function createClientId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  globalThis.crypto?.getRandomValues?.(bytes);
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex || `vvc-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
