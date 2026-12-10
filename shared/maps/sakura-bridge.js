// Original Sakura Bridge layout from 0536b8d, before the modular terrain kits.
// Surface IDs only connect the original artwork to current validation tools.
// The arched bridge remains the sole crossing between the two banks.
export const SAKURA_BRIDGE_MAP = {
  world: { w: 3200, h: 1100 },
  camera: true,
  platforms: [
    { id: 'west-bank', x: 0, y: 820, w: 1350, h: 280, ground: true },
    // Invisible collision depth follows the same arch below the walking deck.
    // The bridge artwork is positioned independently in terrain below.
    { id: 'bridge', x: 1350, y: 820, w: 500, h: 100, ground: true, bridge: true, archRise: 25 },
    { id: 'east-bank', x: 1850, y: 820, w: 1350, h: 280, ground: true },
    { id: 'west-low', x: 160, y: 680, w: 260, h: 18 },
    { id: 'west-step', x: 485, y: 560, w: 270, h: 18 },
    { id: 'west-garden', x: 820, y: 670, w: 280, h: 18 },
    { id: 'west-shrine', x: 1050, y: 545, w: 260, h: 18 },
    { id: 'east-low', x: 2780, y: 680, w: 260, h: 18 },
    { id: 'east-step', x: 2445, y: 560, w: 270, h: 18 },
    { id: 'east-garden', x: 2100, y: 670, w: 280, h: 18 },
    { id: 'east-shrine', x: 1890, y: 545, w: 260, h: 18 },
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
    // Keep the pickup exactly POWERUP.hover above the arch's y=795 crown.
    { x: 1600, y: 753 },
    { x: 2240, y: 628 },
    { x: 2580, y: 518 },
    { x: 2950, y: 638 },
  ],
  terrain: [
    { asset: '/assets/japan/ground.png', surfaceId: 'west-bank', x: -40, y: 665, w: 1420, h: 330 },
    { asset: '/assets/japan/ground.png', surfaceId: 'east-bank', x: 1820, y: 665, w: 1420, h: 330, flipX: true },
    { asset: '/assets/japan/bridge.png', surfaceId: 'bridge', x: 1295, y: 795, w: 610, h: 55 },
    { asset: '/assets/japan/platform.png', surfaceId: 'west-low', x: 160, y: 672, w: 260, h: 38 },
    { asset: '/assets/japan/platform.png', surfaceId: 'west-step', x: 485, y: 552, w: 270, h: 39 },
    { asset: '/assets/japan/platform.png', surfaceId: 'west-garden', x: 820, y: 662, w: 280, h: 40 },
    { asset: '/assets/japan/platform.png', surfaceId: 'west-shrine', x: 1050, y: 537, w: 260, h: 38 },
    { asset: '/assets/japan/platform.png', surfaceId: 'east-low', x: 2780, y: 672, w: 260, h: 38, flipX: true },
    { asset: '/assets/japan/platform.png', surfaceId: 'east-step', x: 2445, y: 552, w: 270, h: 39, flipX: true },
    { asset: '/assets/japan/platform.png', surfaceId: 'east-garden', x: 2100, y: 662, w: 280, h: 40, flipX: true },
    { asset: '/assets/japan/platform.png', surfaceId: 'east-shrine', x: 1890, y: 537, w: 260, h: 38, flipX: true },
  ],
};
