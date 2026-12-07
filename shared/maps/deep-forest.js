import { wideMap } from './wide-map.js';

// A broad ruined sanctuary and a fallen-log lane replace the regular staircase.
// Tall rooted stumps anchor the edges; small fragments connect uneven clusters.
export const DEEP_FOREST_MAP = wideMap({
  theme: 'deep-forest',
  floorRegions: [[-32, 652, 'ground'], [620, 740, 'ruin-ground'], [1360, 900, 'ground'], [2260, 480, 'ruin-ground'], [2740, 492, 'ground']],
  ledges: [
    ['west-root', 180, 755, 300, 'stump', 148],
    ['west-bough', 430, 615, 220, 'branch', 65],
    ['ruin-step', 650, 590, 670, 'arch', 315],
    ['moon-bough', 1040, 315, 390, 'root-island', 145],
    ['canopy', 1260, 445, 240, 'branch', 75],
    ['ruin-chip', 840, 450, 145, 'slab', 95],
    ['middle-root', 1490, 780, 190, 'stump', 123],
    ['fallen-tree', 1440, 635, 520, 'log-deck', 78],
    ['ruin-altar', 1850, 495, 240, 'slab', 120, true],
    ['east-canopy', 2025, 355, 360, 'root-island', 145, true],
    ['broken-step', 2110, 510, 160, 'slab', 88],
    ['east-bough', 2240, 640, 440, 'branch', 95],
    ['east-root', 2480, 760, 240, 'stump', 143],
    ['east-low', 2860, 740, 160, 'slab', 160, true],
  ],
  spawns: {
    cleo: [['ground', 140], ['ground', 600], ['west-root', 310], ['west-bough', 500]],
    viking: [['ground', 3030], ['ground', 2570], ['east-low', 2920], ['east-root', 2550]],
  },
  pickups: [
    ['ground', 700], ['west-root', 360], ['ruin-step', 780], ['ruin-chip', 910],
    ['moon-bough', 1220], ['middle-root', 1580], ['fallen-tree', 1720],
    ['ruin-altar', 1960], ['east-canopy', 2200], ['east-bough', 2440],
    ['east-low', 2940], ['ground', 2740],
  ],
});
export const DEEP_FOREST_POWERUP_SPAWNS = DEEP_FOREST_MAP.powerupSpawns;
