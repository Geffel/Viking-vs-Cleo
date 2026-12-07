import { wideMap } from './wide-map.js';

// Low temple courtyard in the west, open river/raft in the middle, timber
// harbour and isolated capitals in the east. No central mirrored pyramid.
export const NILE_DELTA_MAP = wideMap({
  theme: 'nile-delta',
  floorRegions: [[-32, 702, 'ground'], [670, 700, 'quay-ground'], [1370, 590, 'ground'], [1960, 860, 'quay-ground'], [2820, 412, 'ground']],
  ledges: [
    ['west-quay', 130, 760, 410, 'deck', 143],
    ['broken-stair', 450, 625, 170, 'column', 278],
    ['west-lintel', 670, 670, 620, 'gate', 233],
    ['sun-step', 730, 535, 125, 'column', 138],
    ['temple-crown', 900, 400, 440, 'obelisk', 145, true],
    ['river-altar', 1400, 790, 480, 'raft', 70],
    ['middle-lintel', 1730, 650, 320, 'deck', 253],
    ['east-shrine', 2030, 505, 175, 'column', 398],
    ['obelisk-step', 2250, 365, 180, 'lintel', 80],
    ['colonnade', 2310, 640, 530, 'gate', 263, true],
    ['east-quay', 2720, 760, 300, 'raft', 65],
    ['harbour-step', 2800, 630, 180, 'column', 273],
  ],
  spawns: {
    cleo: [['ground', 140], ['ground', 620], ['west-quay', 290], ['broken-stair', 510]],
    viking: [['ground', 3030], ['ground', 2490], ['east-quay', 2840], ['harbour-step', 2870]],
  },
  pickups: [
    ['ground', 800], ['west-quay', 340], ['west-lintel', 1140], ['sun-step', 790],
    ['temple-crown', 1120], ['river-altar', 1580], ['middle-lintel', 1890],
    ['east-shrine', 2120], ['obelisk-step', 2340], ['colonnade', 2530],
    ['harbour-step', 2890], ['ground', 2690],
  ],
});
