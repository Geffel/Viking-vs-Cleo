import { terrainFloor, terrainPiece } from './wide-map.js';

const theme = 'ivory-city';
const ground = { id: 'ground', x: 0, y: 900, w: 3200, h: 200, ground: true };
// Stone viaduct in the west, timber market in the east. Both approaches use
// three ordinary jumps; the square stays open below the gatehouse.
const ledges = [
  { id: 'west-garden', x: 360, y: 760, w: 320, h: 18, kind: 'rubble' },
  { id: 'aqueduct', x: 720, y: 620, w: 440, h: 18, kind: 'arch' },
  { id: 'city-gate', x: 1100, y: 470, w: 1000, h: 18, kind: 'arch' },
  { id: 'market-roof', x: 2040, y: 620, w: 440, h: 18, kind: 'awning' },
  { id: 'east-garden', x: 2520, y: 760, w: 320, h: 18, kind: 'rubble' },
];
const surface = id => ledges.find(p => p.id === id);
const gatePieces = [
  { id: 'west-tower', x: 1100, y: 470, w: 200, kind: 'tower' },
  { id: 'east-terrace', x: 1300, y: 470, w: 600, kind: 'arch' },
  { id: 'watchtower', x: 1900, y: 470, w: 200, kind: 'tower' },
];
// All three caps share ONE collider: dropping across an artwork seam must
// not catch the fighter on a neighboring one-way platform at the same y.
function art(span, surfaceId = span.id, flipX = false) {
  return {
    ...terrainPiece(theme, span, span.kind, { flipX }),
    pieceId: span.id, surfaceId,
    walkSpan: { x: span.x, y: span.y, w: span.w },
  };
}
// Separate foundations and posts extend normally proportioned sprites to
// the street. These supports are artwork only, behind fighters/projectiles.
const supports = [
  ['west-garden', 'west-garden', 'garden-wall', 378, 790, 284, 900],
  ['east-garden', 'east-garden', 'garden-wall', 2538, 790, 284, 900],
  ['aqueduct', 'aqueduct', 'stone-pier', 728, 785, 84, 900],
  ['aqueduct', 'aqueduct', 'stone-pier', 1060, 785, 84, 900],
  ['west-tower', 'city-gate', 'tower-base', 1100, 720, 200, 900],
  ['east-terrace', 'city-gate', 'stone-pier', 1308, 706, 112, 900],
  ['east-terrace', 'city-gate', 'stone-pier', 1780, 706, 112, 900],
  ['watchtower', 'city-gate', 'tower-base', 1900, 720, 200, 900],
  ['market-roof', 'market-roof', 'timber-post', 2056, 730, 16, 900],
  ['market-roof', 'market-roof', 'timber-post', 2196, 730, 16, 900],
  ['market-roof', 'market-roof', 'timber-post', 2454, 730, 16, 900],
].map(([supportsPiece, supportFor, asset, x, y, w, bottom]) => ({
  asset: `/assets/arenas/ivory-city/v3/${asset}.svg`,
  supportsPiece, supportFor, restsOn: 'ground', x, y, w, h: bottom - y,
}));

export const IVORY_CITY_MAP = {
  world: { w: 3200, h: 1100 }, camera: true, terrainTheme: theme,
  platforms: [ground, ...ledges],
  spawns: {
    cleo: [{ x: 75, y: 856 }, { x: 135, y: 856 }, { x: 195, y: 856 }, { x: 255, y: 856 }],
    viking: [{ x: 3095, y: 856 }, { x: 3035, y: 856 }, { x: 2975, y: 856 }, { x: 2915, y: 856 }],
  },
  powerupSpawns: [
    { x: 520, y: 718 }, { x: 940, y: 578 },
    { x: 1600, y: 858 }, { x: 1600, y: 428 },
    { x: 2260, y: 578 }, { x: 2680, y: 718 },
  ],
  terrain: [
    ...terrainFloor(theme, ground, [[-32, 752, 'garden-ground'], [720, 1760, 'ground'], [2480, 752, 'garden-ground']]),
    ...supports,
    art(gatePieces[0], 'city-gate'),
    art(gatePieces[2], 'city-gate', true),
    art(gatePieces[1], 'city-gate'),
    art(surface('aqueduct')),
    art(surface('market-roof')),
    art(surface('west-garden')),
    art(surface('east-garden'), 'east-garden', true),
  ],
};
export const IVORY_CITY_POWERUP_SPAWNS = IVORY_CITY_MAP.powerupSpawns;
