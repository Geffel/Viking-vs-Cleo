import { terrainFloor, terrainPiece } from './wide-map.js';

// Separate backdrop, foreground sprites and collision data, as on Sakura Bridge.
// Stone belongs to the courtyard; timber belongs to the longhouse structure.
// The longhouse retains its v1 roof anchor. Raised surfaces have solid
// undersides and still allow deliberate downward drops.
const ASSET = '/assets/fjord/v1/';
const ground = { id: 'courtyard', x: 0, y: 900, w: 3200, h: 200, ground: true };
const ledges = [
  { id: 'west-low', x: 460, y: 760, w: 360, h: 18, kind: 'rock', artH: 142 },
  { id: 'house-west-high', x: 850, y: 630, w: 280, h: 18, kind: 'walkway' },
  { id: 'roof-west-upper', x: 1260, y: 420, w: 250, h: 18, kind: 'walkway' },
  { id: 'fortress-summit', x: 1480, y: 270, w: 240, h: 18, kind: 'walkway' },
  { id: 'roof-east-upper', x: 1690, y: 420, w: 250, h: 18, kind: 'walkway' },
  { id: 'house-east-high', x: 2070, y: 630, w: 280, h: 18, kind: 'walkway' },
  { id: 'east-low', x: 2380, y: 760, w: 360, h: 18, kind: 'rock', artH: 142 },
];
const house = { asset: `${ASSET}longhouse.png`, x: 1100, y: 533, w: 1000, h: 367 };
const roof = { id: 'longhouse-roof', x: 1200, y: 575, w: 800, h: 18, roof: true };
// Posts are separate artwork behind fighters, never collision walls. Their
// ends rest on the ground, roof or inner ends of the upper galleries.
const supports = [
  ['house-west-high', 'courtyard', 870, 646, 18, 900],
  ['house-west-high', 'courtyard', 1106, 646, 18, 900],
  ['house-east-high', 'courtyard', 2076, 646, 18, 900],
  ['house-east-high', 'courtyard', 2312, 646, 18, 900],
  ['roof-west-upper', 'longhouse-roof', 1276, 436, 16, 575],
  ['roof-west-upper', 'longhouse-roof', 1478, 436, 16, 575],
  ['roof-east-upper', 'longhouse-roof', 1706, 436, 16, 575],
  ['roof-east-upper', 'longhouse-roof', 1908, 436, 16, 575],
  ['fortress-summit', 'roof-west-upper', 1492, 286, 16, 420],
  ['fortress-summit', 'roof-east-upper', 1692, 286, 16, 420],
].map(([supportFor, restsOn, x, y, w, bottom]) => ({
  asset: '/assets/fjord/v2/timber-post.svg', supportFor, restsOn,
  x, y, w, h: bottom - y,
}));

export const FROZEN_FJORD_MAP = {
  world: { w: 3200, h: 1100 },
  camera: true,
  terrainTheme: 'fjord',
  platforms: [ground, ...ledges, roof],
  spawns: {
    cleo: [
      { x: 75, y: 856 }, { x: 135, y: 856 },
      { x: 195, y: 856 }, { x: 255, y: 856 },
    ],
    viking: [
      { x: 3095, y: 856 }, { x: 3035, y: 856 },
      { x: 2975, y: 856 }, { x: 2915, y: 856 },
    ],
  },
  powerupSpawns: [
    { x: 640, y: 718 }, { x: 920, y: 858 },
    { x: 1600, y: 858 }, { x: 1600, y: 533 },
    { x: 2280, y: 858 }, { x: 2560, y: 718 },
  ],
  terrain: [
    ...terrainFloor('fjord', ground, [[-32,452,'quay-ground'],[420,2360,'ground'],[2780,452,'quay-ground']]),
    ...supports,
    house,
    ...ledges.map(ledge => terrainPiece('fjord', ledge, ledge.kind, {height: ledge.artH})),
  ],
  // The old baked-in arena had smoke, banners and a ship at fixed coordinates.
  // The wide background already contains these distant details; retain snow,
  // mist and aurora without drawing those old decorations over empty scenery.
  nordic: { longship: false, warmGlows: [], smokeStacks: [], banners: [] },
};
