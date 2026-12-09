import { seasonAt } from './seasons.js';

export const ACHIEVEMENT_CATEGORIES = ['Combat', 'Progression', 'Collection', 'Social'];

export const ACHIEVEMENT_TONES = {
  Combat: '#ff4d9d',
  Progression: '#4dc3ff',
  Collection: '#ffd166',
  Social: '#7cf5b0',
};

// Every season gets the same complete set. Season 2 keeps its original IDs so
// existing unlocks survive the introduction of the recurring catalog.
export function seasonAchievements(seasonId) {
  const id = String(seasonId);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 2) return [];
  const season = `Season ${id}`;
  const definitions = [
    { key: 'debut', title: 'Debut', desc: `Complete your first match in ${season}.`, goal: 1, field: 'matches', pts: 15, icon: '/assets/arena_01.png' },
    { key: 'winner', title: 'Winner', desc: `Win 10 matches during ${season}.`, goal: 10, field: 'wins', pts: 35 },
    { key: 'slayer', title: 'Slayer', desc: `Score 50 kills during ${season}.`, goal: 50, field: 'kills', pts: 40, cat: 'Combat', icon: '/assets/kaida/icons/katana_cut.png' },
    { key: 'guardian', title: 'Guardian', desc: `Provide 500 effective support in ${season}.`, goal: 500, pts: 45, cat: 'Social', icon: '/assets/diora/icons/barrier_blend.png' },
    { key: 'regular', title: 'Regular', desc: `Play 25 matches during ${season}.`, goal: 25, field: 'matches', pts: 40, icon: '/assets/thumbs/fjord.jpg' },
    { key: 'champion', title: 'Champion', place: 1, pts: 100 },
    { key: 'runner_up', title: 'Runner-up', place: 2, pts: 75 },
    { key: 'bronze', title: 'Bronze', place: 3, pts: 50 },
  ];
  return definitions.map(({ key, field, place, ...definition }) => ({
    cat: 'Progression', icon: '/assets/thumbs/arena_01.jpg', goal: 1,
    ...definition,
    id: id === '2' ? (place ? `season_${key}` : `season_two_${key}`) : `season_${id}_${key}`,
    seasonId: id,
    title: `${season} ${definition.title}`,
    desc: definition.desc ?? `Finish ${['', '1st', '2nd', '3rd'][place]} in ${season} by total score.`,
    progress: place
      ? (p) => Number(p?.stats?.seasonPlacements?.[id] === place)
      : field ? (p) => seasonStat(p, id, field) : (p) => seasonSupport(p, id),
  }));
}

export const ACHIEVEMENTS = [
  {
    id: 'first_blood',
    title: 'First Blood',
    desc: 'Get your first kill.',
    cat: 'Progression',
    icon: '/assets/cleo/idle.png',
    pts: 10,
    pct: 82.4,
    goal: 1,
    progress: (p) => kills(p),
  },
  {
    id: 'back_again',
    title: 'Back Again',
    desc: 'Die and respawn for the first time.',
    cat: 'Progression',
    icon: '/assets/viking/idle.png',
    pts: 10,
    pct: 79.1,
    goal: 1,
    progress: (p) => deaths(p),
  },
  {
    id: 'struck_by_lightning',
    title: 'Lightning Rod',
    desc: 'Get struck by lightning on Sakura Bridge.',
    cat: 'Collection',
    icon: '/assets/japan_sakura_storm_dark.png',
    pts: 25,
    goal: 1,
    progress: (p) => stat(p, 'combat.lightningHits'),
  },
  {
    id: 'team_player',
    title: 'Team Player',
    desc: 'Win a match with your team.',
    cat: 'Progression',
    icon: '/assets/viking_shield_icon.png',
    pts: 15,
    pct: 55.6,
    goal: 1,
    progress: (p) => stat(p, 'matches.wins'),
  },
  {
    id: 'straight_into_fight',
    title: 'Straight Into the Fight',
    desc: 'Deal damage within 5 seconds of the match starting.',
    cat: 'Combat',
    icon: '/assets/viking/icons/axe_throw.png',
    pts: 15,
    pct: 46.8,
    goal: 1,
    progress: (p) => stat(p, 'combat.quickDamageHits'),
  },
  {
    id: 'not_today',
    title: 'Not Today',
    desc: 'Survive after dropping under 10 HP.',
    cat: 'Combat',
    icon: '/assets/pizza.png',
    pts: 20,
    pct: 28.7,
    goal: 1,
    progress: (p) => stat(p, 'combat.surviveUnder10Hp'),
  },
  {
    id: 'crit_happens',
    title: 'Crit Happens',
    desc: 'Land your first critical hit.',
    cat: 'Combat',
    icon: '/assets/cleo/sun_fire_ball.png',
    pts: 10,
    pct: 68.2,
    goal: 1,
    progress: (p) => stat(p, 'combat.critHits'),
  },
  {
    id: 'luck_or_skill',
    title: 'Luck or Skill?',
    desc: 'Land 3 critical hits in a single match.',
    cat: 'Combat',
    icon: '/assets/cleo/sun_fire_ball.png',
    pts: 25,
    pct: 18.9,
    goal: 3,
    progress: (p) => stat(p, 'matches.bestCritHits'),
  },
  {
    id: 'backstabber',
    title: 'Backstabber',
    desc: 'Hit an enemy from behind.',
    cat: 'Combat',
    icon: '/assets/cleo/kick1.png',
    pts: 15,
    pct: 34.1,
    goal: 1,
    progress: (p) => stat(p, 'combat.backstabHits'),
  },
  {
    id: 'no_mercy',
    title: 'No Mercy',
    desc: 'Reach 10 total kills.',
    cat: 'Combat',
    icon: '/assets/viking/icons/axe_throw.png',
    pts: 20,
    pct: 36.4,
    goal: 10,
    progress: (p) => kills(p),
  },
  {
    id: 'clean_round',
    title: 'Clean Round',
    desc: 'Win a match with at least 3 kills and no deaths.',
    cat: 'Combat',
    icon: '/assets/arena_01.png',
    pts: 35,
    pct: 9.4,
    goal: 1,
    progress: (p) => stat(p, 'matches.flawless3KillMatches'),
  },
  {
    id: 'last_word',
    title: 'Last Word',
    desc: 'Take revenge on a fighter who recently killed you.',
    cat: 'Combat',
    icon: '/assets/viking/attack1.png',
    pts: 20,
    pct: 21.8,
    goal: 1,
    progress: (p) => stat(p, 'combat.revengeKills'),
  },
  {
    id: 'protected_but_not',
    title: 'Protected, But Not for Long',
    desc: 'Strike an enemy while their spawn protection blocks the hit.',
    cat: 'Combat',
    icon: '/assets/cleo_shield_icon.png',
    pts: 10,
    pct: 40.2,
    goal: 1,
    progress: (p) => stat(p, 'combat.protectedHits'),
  },
  {
    id: 'crusher',
    title: 'Crusher',
    desc: 'Complete the Crusher combo.',
    cat: 'Combat',
    icon: '/assets/viking/attack2.png',
    pts: 20,
    pct: 24.3,
    goal: 1,
    progress: (p) => counter(p, 'combos.byId', 'crusher'),
  },
  {
    id: 'flurry',
    title: 'Flurry',
    desc: 'Complete the Flurry combo.',
    cat: 'Combat',
    icon: '/assets/cleo/punch2.png',
    pts: 20,
    pct: 23.9,
    goal: 1,
    progress: (p) => counter(p, 'combos.byId', 'flurry'),
  },
  {
    id: 'skyfall',
    title: 'Skyfall',
    desc: 'Complete the Skyfall combo.',
    cat: 'Combat',
    icon: '/assets/cleo/kick3.png',
    pts: 20,
    pct: 19.6,
    goal: 1,
    progress: (p) => counter(p, 'combos.byId', 'skyfall'),
  },
  {
    id: 'executioner',
    title: 'Executioner',
    desc: 'Complete the Executioner combo.',
    cat: 'Combat',
    icon: '/assets/viking/attack3.png',
    pts: 25,
    pct: 14.7,
    goal: 1,
    progress: (p) => counter(p, 'combos.byId', 'executioner'),
  },
  {
    id: 'combo_apprentice',
    title: 'Combo Apprentice',
    desc: 'Complete 5 combo finishers.',
    cat: 'Combat',
    icon: '/assets/cleo/punch1.png',
    pts: 25,
    pct: 20.4,
    goal: 5,
    progress: (p) => stat(p, 'combos.finishers'),
  },
  {
    id: 'combo_master',
    title: 'Combo Master',
    desc: 'Complete 25 combo finishers.',
    cat: 'Combat',
    icon: '/assets/viking/attack1.png',
    pts: 40,
    pct: 6.8,
    goal: 25,
    progress: (p) => stat(p, 'combos.finishers'),
  },
  {
    id: 'perfect_chain',
    title: 'Perfect Chain',
    desc: 'Finish 5 exact combo chains.',
    cat: 'Combat',
    icon: '/assets/cleo/punch3.png',
    pts: 35,
    pct: 8.7,
    goal: 5,
    progress: (p) => stat(p, 'combos.exactFinishers'),
  },
  {
    id: 'enraged',
    title: 'Enraged',
    desc: 'Trigger enrage from a combo finisher kill.',
    cat: 'Combat',
    icon: '/assets/kebab.png',
    pts: 25,
    pct: 16.1,
    goal: 1,
    progress: (p) => stat(p, 'combos.enrages'),
  },
  {
    id: 'five_seconds_fury',
    title: 'Five Seconds of Fury',
    desc: 'Get a kill while enraged.',
    cat: 'Combat',
    icon: '/assets/kebab.png',
    pts: 35,
    pct: 7.9,
    goal: 1,
    progress: (p) => stat(p, 'combat.killsWhileEnraged'),
  },
  {
    id: 'sand_eyes',
    title: 'Sand in Your Eyes',
    desc: 'Hit an enemy with Cleo\'s Sand blast.',
    cat: 'Combat',
    icon: '/assets/cleo/sand_blast1.png',
    pts: 15,
    pct: 39.8,
    goal: 1,
    progress: (p) => counter(p, 'abilities.hits', 'sandBlast'),
  },
  {
    id: 'stand_still',
    title: 'Stand Still',
    desc: 'Kill a fighter while they are stunned by you.',
    cat: 'Combat',
    icon: '/assets/cleo/stunned.png',
    pts: 25,
    pct: 17.6,
    goal: 1,
    progress: (p) => stat(p, 'combat.ownStunKills'),
  },
  {
    id: 'blink_miss',
    title: 'Blink and You\'ll Miss It',
    desc: 'Use Blink 10 times.',
    cat: 'Progression',
    icon: '/assets/cleo/idle.png',
    pts: 20,
    pct: 31.5,
    goal: 10,
    progress: (p) => counter(p, 'abilities.used', 'blink'),
  },
  {
    id: 'through_wall',
    title: 'Through the Wall',
    desc: 'Blink through an opponent.',
    cat: 'Progression',
    icon: '/assets/cleo/idle.png',
    pts: 25,
    pct: 11.9,
    goal: 1,
    progress: (p) => stat(p, 'abilities.blinkThroughPlayer'),
  },
  {
    id: 'sun_god_smiles',
    title: 'The Sun God Smiles',
    desc: 'Hit an enemy with Sun fire.',
    cat: 'Combat',
    icon: '/assets/cleo/sun_fire_ball.png',
    pts: 20,
    pct: 27.4,
    goal: 1,
    progress: (p) => counter(p, 'abilities.hits', 'sunFire'),
  },
  {
    id: 'full_charge',
    title: 'Full Charge',
    desc: 'Land a fully charged Sun fire hit.',
    cat: 'Combat',
    icon: '/assets/cleo/sun_fire_projectile.png',
    pts: 30,
    pct: 8.3,
    goal: 1,
    progress: (p) => counter(p, 'abilities.fullChargeHits', 'sunFire'),
  },
  {
    id: 'three_shields_later',
    title: 'Three Shields Later',
    desc: 'Block all 3 Power shield charges in one set.',
    cat: 'Combat',
    icon: '/assets/cleo_shield_icon.png',
    pts: 30,
    pct: 10.8,
    goal: 1,
    progress: (p) => stat(p, 'abilities.fullShieldSets'),
  },
  {
    id: 'axe_delivery',
    title: 'Axe Delivery',
    desc: 'Hit an enemy with Axe throw.',
    cat: 'Combat',
    icon: '/assets/viking/icons/axe_throw.png',
    pts: 15,
    pct: 42.7,
    goal: 1,
    progress: (p) => counter(p, 'abilities.hits', 'axeThrow'),
  },
  {
    id: 'long_throw',
    title: 'Long Throw',
    desc: 'Land a long-range Axe throw hit.',
    cat: 'Combat',
    icon: '/assets/viking/icons/axe_throw.png',
    pts: 25,
    pct: 15.8,
    goal: 1,
    progress: (p) => counter(p, 'abilities.longRangeHits', 'axeThrow'),
  },
  {
    id: 'shield_wall',
    title: 'Shield Wall',
    desc: 'Block 25 attacks with shields.',
    cat: 'Combat',
    icon: '/assets/viking_shield_icon.png',
    pts: 30,
    pct: 12.6,
    goal: 25,
    progress: (p) => stat(p, 'abilities.shieldBlocks'),
  },
  {
    id: 'run_over',
    title: 'Run Over',
    desc: 'Hit an enemy with Shield charge.',
    cat: 'Combat',
    icon: '/assets/viking/icons/shield_charge.png',
    pts: 15,
    pct: 33.2,
    goal: 1,
    progress: (p) => counter(p, 'abilities.hits', 'shieldCharge'),
  },
  {
    id: 'mushroom_might',
    title: 'Mushroom Might',
    desc: 'Get a kill while berserk from mushrooms.',
    cat: 'Combat',
    icon: '/assets/mushroom.png',
    pts: 25,
    pct: 14.1,
    goal: 1,
    progress: (p) => stat(p, 'combat.killsWhileBerserk'),
  },
  {
    id: 'expensive_buffet',
    title: 'Expensive Buffet',
    desc: 'Pick up 25 kebabs.',
    cat: 'Collection',
    icon: '/assets/kebab.png',
    pts: 25,
    pct: 18.2,
    goal: 25,
    progress: (p) => counter(p, 'powerups.byKind', 'kebab'),
  },
  {
    id: 'get_over_here',
    title: 'Get Over Here',
    desc: 'Pull an enemy with Harpoon.',
    cat: 'Combat',
    icon: '/assets/viking/icons/harpoon.png',
    pts: 15,
    pct: 29.6,
    goal: 1,
    progress: (p) => stat(p, 'abilities.harpoonPulls'),
  },
  {
    id: 'hooked',
    title: 'Hooked',
    desc: 'Kill an enemy shortly after harpooning them.',
    cat: 'Combat',
    icon: '/assets/viking/icons/harpoon.png',
    pts: 30,
    pct: 9.9,
    goal: 1,
    progress: (p) => stat(p, 'abilities.harpoonSetupKills'),
  },
  {
    id: 'crescent_strike',
    title: 'Crescent Strike',
    desc: 'Hit an enemy with Crescent Cut.',
    cat: 'Combat',
    icon: '/assets/kaida/icons/crescent_cut.png',
    pts: 15,
    goal: 1,
    progress: (p) => counter(p, 'abilities.hits', 'crescentCut'),
  },
  {
    id: 'turning_tide',
    title: 'Turning Tide',
    desc: 'Land 5 Deflect counterstrikes or reflected hits.',
    cat: 'Combat',
    icon: '/assets/kaida/icons/deflect.png',
    pts: 25,
    goal: 5,
    progress: (p) => counter(p, 'abilities.hits', 'deflect'),
  },
  {
    id: 'wind_walker',
    title: 'Wind Walker',
    desc: 'Use Wind Step 20 times.',
    cat: 'Progression',
    icon: '/assets/kaida/icons/wind_step.png',
    pts: 20,
    goal: 20,
    progress: (p) => counter(p, 'abilities.used', 'windStep'),
  },
  {
    id: 'falling_star',
    title: 'Falling Star',
    desc: 'Hit 5 enemies with Falling Star.',
    cat: 'Combat',
    icon: '/assets/kaida/icons/falling_star.png',
    pts: 25,
    goal: 5,
    progress: (p) => counter(p, 'abilities.hits', 'fallingStar'),
  },
  {
    id: 'silent_horizon',
    title: 'Silent Horizon',
    desc: 'Hit an enemy with Silent Horizon.',
    cat: 'Combat',
    icon: '/assets/kaida/icons/silent_horizon.png',
    pts: 30,
    goal: 1,
    progress: (p) => counter(p, 'abilities.hits', 'silentHorizon'),
  },
  {
    id: 'field_medic',
    title: 'Field Medic',
    desc: 'Restore 250 HP to allies with Life Serum.',
    cat: 'Social',
    icon: '/assets/diora/icons/life_serum.png',
    pts: 20,
    goal: 250,
    progress: (p) => counter(p, 'support.healingByAbility', 'lifeSerum'),
  },
  {
    id: 'safe_harbor',
    title: 'Safe Harbor',
    desc: 'Absorb 150 damage with ally barriers.',
    cat: 'Social',
    icon: '/assets/diora/icons/barrier_blend.png',
    pts: 25,
    goal: 150,
    progress: (p) => stat(p, 'support.barrierAbsorbed'),
  },
  {
    id: 'force_multiplier',
    title: 'Force Multiplier',
    desc: 'Grant 75 bonus damage with Battle Tonic.',
    cat: 'Social',
    icon: '/assets/diora/icons/battle_tonic.png',
    pts: 30,
    goal: 75,
    progress: (p) => stat(p, 'support.tonicBonusDamage'),
  },
  {
    id: 'shock_therapy',
    title: 'Shock Therapy',
    desc: 'Hit 5 enemies with Shock Ampoule.',
    cat: 'Combat',
    icon: '/assets/diora/icons/shock_ampoule.png',
    pts: 20,
    goal: 5,
    progress: (p) => counter(p, 'abilities.hits', 'shockAmpoule'),
  },
  {
    id: 'panacea',
    title: 'Panacea',
    desc: 'Restore 300 HP to allies with Panacea.',
    cat: 'Social',
    icon: '/assets/diora/icons/panacea.png',
    pts: 35,
    goal: 300,
    progress: (p) => counter(p, 'support.healingByAbility', 'panacea'),
  },
  {
    id: 'pizza_saves_lives',
    title: 'Pizza Saves Lives',
    desc: 'Pick up pizza while under 10 HP.',
    cat: 'Collection',
    icon: '/assets/pizza.png',
    pts: 25,
    pct: 16.9,
    goal: 1,
    progress: (p) => stat(p, 'powerups.pizzaLowHp'),
  },
  {
    id: 'hungry_warrior',
    title: 'Hungry Warrior',
    desc: 'Collect 10 powerups.',
    cat: 'Collection',
    icon: '/assets/pizza.png',
    pts: 15,
    pct: 43.3,
    goal: 10,
    progress: (p) => stat(p, 'powerups.total'),
  },
  {
    id: 'kebab_power',
    title: 'Kebab Power',
    desc: 'Pick up your first kebab.',
    cat: 'Collection',
    icon: '/assets/kebab.png',
    pts: 10,
    pct: 52.5,
    goal: 1,
    progress: (p) => counter(p, 'powerups.byKind', 'kebab'),
  },
  {
    id: 'buff_stacker',
    title: 'Buff Stacker',
    desc: 'Land a hit while multiple damage buffs overlap.',
    cat: 'Combat',
    icon: '/assets/mushroom.png',
    pts: 35,
    pct: 5.7,
    goal: 1,
    progress: (p) => stat(p, 'combat.buffStackHits'),
  },
  {
    id: 'center_field_mine',
    title: 'Center Field Is Mine',
    desc: 'Collect 5 center-field powerups.',
    cat: 'Collection',
    icon: '/assets/arena_01.png',
    pts: 20,
    pct: 24.8,
    goal: 5,
    progress: (p) => stat(p, 'powerups.centerPickups'),
  },
  {
    id: 'fjord_fighter',
    title: 'Fjord Fighter',
    desc: 'Win a match on Frozen Fjord.',
    cat: 'Collection',
    icon: '/assets/thumbs/fjord.jpg',
    pts: 20,
    pct: 26.2,
    goal: 1,
    progress: (p) => mapWins(p, 'fjord'),
  },
  {
    id: 'forest_terror',
    title: 'Forest Terror',
    desc: 'Win a match in Deep Forest.',
    cat: 'Collection',
    icon: '/assets/thumbs/deep_forest.jpg',
    pts: 20,
    pct: 22.5,
    goal: 1,
    progress: (p) => mapWins(p, 'deep_forest'),
  },
  {
    id: 'ivory_victor',
    title: 'Ivory Victor',
    desc: 'Win a match in Ivory City.',
    cat: 'Collection',
    icon: '/assets/thumbs/ivory_city.jpg',
    pts: 20,
    pct: 20.8,
    goal: 1,
    progress: (p) => mapWins(p, 'ivory_city'),
  },
  {
    id: 'nile_delta_lord',
    title: 'Lord of the Nile Delta',
    desc: 'Win a match on Nile Delta.',
    cat: 'Collection',
    icon: '/assets/thumbs/arena_01.jpg',
    pts: 20,
    pct: 25.7,
    goal: 1,
    progress: (p) => mapWins(p, 'arena_01'),
  },
  {
    id: 'tourist',
    title: 'Tourist',
    desc: 'Play on all 4 maps.',
    cat: 'Collection',
    icon: '/assets/arena_01.png',
    pts: 30,
    pct: 13.4,
    goal: 4,
    progress: (p) => uniquePlayedMaps(p),
  },
  {
    id: 'map_voter',
    title: 'Map Voter',
    desc: 'Cast 10 map votes.',
    cat: 'Social',
    icon: '/assets/arena_nordic.png',
    pts: 15,
    pct: 37.2,
    goal: 10,
    progress: (p) => totalCounter(stat(p, 'matches.mapVotes')),
  },
  {
    id: 'unanimous',
    title: 'Unanimous',
    desc: 'Be part of a unanimous map vote.',
    cat: 'Social',
    icon: '/assets/cleo_shield_icon.png',
    pts: 20,
    pct: 18.5,
    goal: 1,
    progress: (p) => stat(p, 'matches.unanimousMapVotes'),
  },
  {
    id: 'nemesis',
    title: 'Nemesis',
    desc: 'Have one rival defeat you 3 times.',
    cat: 'Social',
    icon: '/assets/viking/idle.png',
    pts: 15,
    pct: 35.5,
    goal: 3,
    progress: (p) => Math.max(0, Number(p?.nemesis?.count) || 0),
  },
  {
    id: 'vengeance_mine',
    title: 'Vengeance Is Mine',
    desc: 'Score 3 revenge kills.',
    cat: 'Combat',
    icon: '/assets/viking/attack3.png',
    pts: 30,
    pct: 11.2,
    goal: 3,
    progress: (p) => stat(p, 'combat.revengeKills'),
  },
  {
    id: 'prey_found',
    title: 'Prey Found',
    desc: 'Defeat the same rival 3 times.',
    cat: 'Social',
    icon: '/assets/cleo/idle.png',
    pts: 20,
    pct: 28.1,
    goal: 3,
    progress: (p) => Math.max(0, Number(p?.prey?.count) || 0),
  },
  {
    id: 'kd_proud',
    title: 'K/D Proud',
    desc: 'Reach 10 kills with a K/D ratio of 2.0 or higher.',
    cat: 'Progression',
    icon: '/assets/viking_shield_icon.png',
    pts: 40,
    pct: 6.1,
    goal: 10,
    progress: (p) => Math.min(10, kills(p)),
    unlocked: (p) => {
      const k = kills(p);
      const d = deaths(p);
      return k >= 10 && k / Math.max(1, d) >= 2;
    },
  },
  ...seasonAchievements('2'),
  {
    id: 'seasoned_veteran',
    title: 'Seasoned Veteran',
    desc: 'Play matches in 4 different seasons.',
    cat: 'Progression',
    icon: '/assets/arena_01.png',
    pts: 50,
    goal: 4,
    progress: (p) => playedSeasons(p),
  },
  {
    id: 'hundred_victories',
    title: 'Victory Lap',
    desc: 'Win 100 matches.',
    cat: 'Progression',
    icon: '/assets/viking/idle.png',
    pts: 60,
    goal: 100,
    progress: (p) => stat(p, 'matches.wins'),
  },
  {
    id: 'veteran',
    title: 'Veteran',
    desc: 'Play 50 matches.',
    cat: 'Progression',
    icon: '/assets/arena_01.png',
    pts: 50,
    pct: 3.9,
    goal: 50,
    progress: (p) => stat(p, 'matches.played'),
  },
];

// Generate through the active season on demand, so a running server can cross
// any future boundary without a release or restart. Old seasons stay visible.
export function visibleAchievements(now = Date.now()) {
  const activeId = Number(seasonAt(now)?.id ?? 1);
  const definitions = ACHIEVEMENTS.filter((def) => !def.seasonId || Number(def.seasonId) <= activeId);
  for (let id = 3; id <= activeId; id++) definitions.push(...seasonAchievements(id));
  return definitions;
}

export function achievementDefinition(id) {
  const existing = ACHIEVEMENTS.find((def) => def.id === id);
  if (existing) return existing;
  const match = /^season_([1-9]\d*)_(debut|winner|slayer|guardian|regular|champion|runner_up|bronze)$/.exec(String(id));
  if (!match || Number(match[1]) < 3) return null;
  return seasonAchievements(match[1]).find((def) => def.id === id) ?? null;
}

export function publicAchievement(def) {
  return {
    id: def.id,
    title: def.title,
    desc: def.desc,
    cat: def.cat,
    icon: def.icon,
    pts: def.pts,
    pct: def.pct,
    goal: def.goal,
    ...(def.seasonId ? { seasonId: def.seasonId } : {}),
  };
}

export function publicAchievements(defs = visibleAchievements()) {
  return defs.map(publicAchievement);
}

export function achievementUnlockStats(profiles = [], defs = visibleAchievements()) {
  const list = Array.from(typeof profiles?.values === 'function' ? profiles.values() : profiles ?? []);
  const totalProfiles = list.length;
  const unlocked = {};
  const pcts = {};

  for (const def of defs) {
    let count = 0;
    for (const profile of list) {
      if (isAchievementUnlocked(def, profile)) count++;
    }
    unlocked[def.id] = count;
    pcts[def.id] = totalProfiles ? Math.round((count / totalProfiles) * 1000) / 10 : 0;
  }

  return { totalProfiles, unlocked, pcts };
}

export function isAchievementUnlocked(def, profile) {
  if (!def?.id) return false;
  if (profile?.achievements?.unlocked?.[def.id]) return true;
  return achievementProgress(def, profile).unlocked;
}

export function rarityForPct(pct) {
  const n = Number(pct) || 0;
  if (n < 2) return { label: 'Legendary', tone: '#c58bff' };
  if (n < 10) return { label: 'Epic', tone: '#ff4d9d' };
  if (n < 35) return { label: 'Rare', tone: '#4dc3ff' };
  return { label: 'Common', tone: '#9fb0d0' };
}

export function achievementProgress(def, profile) {
  const raw = typeof def.progress === 'function' ? def.progress(profile ?? {}) : 0;
  const cur = Math.max(0, Number(raw?.cur ?? raw) || 0);
  const max = Math.max(1, Number(raw?.max ?? def.goal) || 1);
  const unlocked = typeof def.unlocked === 'function' ? !!def.unlocked(profile ?? {}) : cur >= max;
  return { cur, max, unlocked, pct: Math.min(100, (cur / max) * 100) };
}

export function evaluateAchievements(profile, now = Date.now()) {
  return visibleAchievements(now).map((def) => ({
    ...publicAchievement(def),
    ...achievementProgress(def, profile),
  }));
}

export function stat(profile, path) {
  return readPath(profile?.stats, path);
}

export function counter(profile, path, key) {
  return Math.max(0, Number(readPath(profile?.stats, `${path}.${key}`)) || 0);
}

function kills(profile) {
  return Math.max(stat(profile, 'combat.kills'), Math.max(0, Number(profile?.kills) || 0));
}

function deaths(profile) {
  return Math.max(stat(profile, 'combat.deaths'), Math.max(0, Number(profile?.deaths) || 0));
}

function mapWins(profile, mapId) {
  return Math.max(0, Number(readPath(profile?.stats, `matches.byMap.${mapId}.wins`)) || 0);
}

function uniquePlayedMaps(profile) {
  const byMap = readPath(profile?.stats, 'matches.byMap') ?? {};
  return ['fjord', 'deep_forest', 'ivory_city', 'arena_01'].filter((id) => Number(byMap[id]?.played) > 0).length;
}

function seasonStat(profile, seasonId, field) {
  return Math.max(0, Number(readPath(profile?.stats, `seasons.${seasonId}.${field}`)) || 0);
}

function seasonSupport(profile, seasonId) {
  return ['healing', 'protection', 'buffDamage']
    .reduce((total, field) => total + seasonStat(profile, seasonId, field), 0);
}

function playedSeasons(profile) {
  return Object.values(profile?.stats?.seasons ?? {})
    .filter((season) => Math.max(0, Number(season?.matches) || 0) > 0).length;
}

function totalCounter(obj) {
  let total = 0;
  for (const value of Object.values(obj ?? {})) total += Math.max(0, Number(value) || 0);
  return total;
}

function readPath(root, path) {
  let value = root;
  for (const part of String(path || '').split('.')) {
    if (!part) continue;
    value = value?.[part];
  }
  return value;
}
