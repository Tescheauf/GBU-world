/**
 * A real two-storey teaching annex for the GBU campus: ground-floor rooms,
 * a 2F classroom wing and a walkable roof. Floors use a thin structural slab
 * so the storey below has headroom; the old floating roof deck was removed.
 */
const flight = (x, z0, top0, top1, count = 7, d = 1.2) => Array.from({ length: count }, (_, i) => {
  const t = i / (count - 1);
  return {
    x,
    top: Number((top0 + (top1 - top0) * t).toFixed(2)),
    z: Number((z0 - i * 0.6).toFixed(2)),
    w: 3,
    d,
    style: 'step',
  };
});

const W = 'wall';
const G = 'glass';
const C = 'classroom';
const FLOOR_2 = 4.2;
const ROOF = 8.2;

const wall = (x, z, w, d, y = 0, h = 3.8, style = W) => ({ x, y, z, w, d, h, style });

// x 22..48, z 35..49. Main door gap is x 33..37; the east stair door is x 43..47.
const southSegments = [
  wall(27.5, 48.85, 11, 0.3),
  wall(40, 48.85, 6, 0.3),
  wall(47.5, 48.85, 1, 0.3),
];
const north = wall(35, 35.15, 26, 0.3);
const west = [
  wall(22.15, 38.5, 0.3, 7),
  wall(22.15, 46.5, 0.3, 5),
];
const east = wall(47.85, 42, 0.3, 14);
const corridorWest = wall(27.5, 44, 11, 0.24, 0, 3.8, C);
const corridorEast = [
  wall(40, 44, 6, 0.24, 0, 3.8, C),
  wall(47.5, 44, 1, 0.24, 0, 3.8, C),
];

// Two classroom dividers with 2m door gaps at z 38..40.
const divider = (x) => [
  wall(x, 36.5, 0.24, 3, 0, 3.8, C),
  wall(x, 42, 0.24, 4, 0, 3.8, C),
];

const groundWalls = [
  north, ...west, east, ...southSegments,
  corridorWest, ...corridorEast,
  ...divider(30), ...divider(40),
];

const upperWalls = groundWalls.map((item) => ({ ...item, y: FLOOR_2, h: 3.45 }));

// Blue classroom panels on the 2F corridor, between the doors.
const upperBlue = [
  { ...wall(28.5, 43.85, 2.2, 0.1, FLOOR_2 + 0.15, 2.2, C) },
  { ...wall(37.5, 43.85, 2.2, 0.1, FLOOR_2 + 0.15, 2.2, C) },
];

// Window bands on the south facade and a few classroom desks.
const windows = [
  wall(25, 49.05, 4, 0.1, 1.1, 1.4, G),
  wall(40, 49.05, 4, 0.1, 1.1, 1.4, G),
  wall(25, 49.05, 4, 0.1, FLOOR_2 + 0.9, 1.4, G),
  wall(40, 49.05, 4, 0.1, FLOOR_2 + 0.9, 1.4, G),
];
const desks = [
  wall(25, 37.2, 1.5, 0.7, FLOOR_2 + 0.01, 0.55, 'wood'),
  wall(27.5, 40.4, 1.5, 0.7, FLOOR_2 + 0.01, 0.55, 'wood'),
  wall(32.5, 37.2, 1.5, 0.7, FLOOR_2 + 0.01, 0.55, 'wood'),
  wall(37.5, 39.0, 1.5, 0.7, FLOOR_2 + 0.01, 0.55, 'wood'),
  wall(43.0, 42.0, 1.5, 0.7, FLOOR_2 + 0.01, 0.55, 'wood'),
];

export const TEACHING_FLOORS = [
  { x: 35, top: FLOOR_2, z: 42, w: 26, d: 14, style: 'wood', thickness: 0.35 },
  { x: 35, top: ROOF, z: 42, w: 26, d: 14, style: 'roof', thickness: 0.35 },
];

export const TEACHING_WALLS = [
  ...groundWalls,
  ...upperWalls,
  ...upperBlue,
  ...windows,
  ...desks,
];

export const TEACHING_STAIRS = [
  // External south stair: ground -> 2F door.
  ...flight(45, 53.4, 0.6, FLOOR_2),
];
