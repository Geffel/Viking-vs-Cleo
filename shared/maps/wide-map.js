import { TERRAIN_PROFILES } from './terrain-profiles.js';

// Anchor the actual flat cap, not the sprite's outer bounds: roots and column
// bases are often much wider than the surface a fighter can stand on.
export function terrainPiece(theme, surface, kind, { height, flipX = false } = {}) {
  const sprite = TERRAIN_PROFILES[theme]?.[kind];
  if (!sprite) throw new Error(`Unknown terrain piece: ${theme}/${kind}`);
  const scale = surface.w / sprite.walkW;
  const w = Math.round(sprite.width * scale);
  const h = height ?? Math.round(sprite.height * scale);
  const walkX = flipX ? sprite.width - sprite.walkX - sprite.walkW : sprite.walkX;
  return {
    asset: sprite.asset, surfaceId: surface.id,
    x: Math.round(surface.x - walkX * w / sprite.width),
    y: Math.round(surface.y - sprite.walkY * h / sprite.height),
    w, h, flipX,
  };
}

// Explicit material regions give each courtyard its own ground composition.
// Subdivide long regions so roots and stones keep a useful visual scale.
export function terrainFloor(theme, ground, regions, depth = 224) {
  return regions.flatMap(([x, width, kind]) => {
    const count = Math.ceil(width / 640);
    return Array.from({ length: count }, (_, i) => {
      const start = Math.round(x + width * i / count);
      const end = Math.round(x + width * (i + 1) / count);
      return terrainPiece(theme, { ...ground, x: start, w: end - start }, kind, { height: depth });
    });
  });
}

// Raised surfaces stop upward movement and allow deliberate downward drops.
// Collision and spawn heights share the same
// named surfaces, while the artwork can have its own footprint and depth.
export function wideMap({ theme, ledges, spawns, pickups, groundY = 900, floorRegions }) {
  const ground = { id: 'ground', x: 0, y: groundY, w: 3200, h: 1100 - groundY, ground: true };
  const platforms = [ground, ...ledges.map(([id, x, y, w, kind]) => ({ id, x, y, w, h: 18, kind }))];
  const surface = (id) => platforms.find(p => p.id === id);
  return {
    world: { w: 3200, h: 1100 },
    camera: true,
    terrainTheme: theme,
    platforms,
    spawns: Object.fromEntries(Object.entries(spawns).map(([team, points]) => [team,
      points.map(([id, x]) => ({ x, y: surface(id).y - 44 })),
    ])),
    powerupSpawns: pickups.map(([id, x]) => ({ x, y: surface(id).y - 42 })),
    terrain: [
      ...terrainFloor(theme, ground, floorRegions ?? [[-32, 3264, 'ground']]),
      ...ledges.map(([, , , , kind, height, flipX], i) =>
        terrainPiece(theme, platforms[i + 1], kind, { height, flipX })),
    ],
  };
}
