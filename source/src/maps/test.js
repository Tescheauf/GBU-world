/**
 * Original "Core Run" map — kept as the TEST map.
 *
 * This is the level that shipped in Week 05. It stays playable so any new
 * mechanic can be regression-tested against a level whose behaviour is known.
 * Do not add content here; new content belongs in a new map file.
 *
 * Format contract: see 地图制作要求.md §1.
 */

export const testMap = {
  id: 'test',
  name: 'Core Run (test map)',
  goal: 'beacon',

  spawn: { x: 0, y: 0, z: 6 },
  spawnHeading: Math.PI,
  fallLimit: -16,

  beacon: { x: 0, y: 0, z: 0 },

  slabs: [
    // hub
    { x: 0, top: 0, z: 0, w: 16, d: 16, style: 'platform' },
    // north wing
    { x: 0, top: 0, z: -11.75, w: 5, d: 7.5, style: 'bridge' },
    { x: 0, top: 0, z: -22, w: 13, d: 13, style: 'platform' },
    // east wing: four steps from the hub up to the east platform
    { x: 8.75, top: 0.4, z: 0, w: 1.5, d: 6, style: 'step' },
    { x: 10.25, top: 0.8, z: 0, w: 1.5, d: 6, style: 'step' },
    { x: 11.75, top: 1.2, z: 0, w: 1.5, d: 6, style: 'step' },
    { x: 13.25, top: 1.6, z: 0, w: 1.5, d: 6, style: 'step' },
    { x: 20, top: 1.6, z: 0, w: 12, d: 12, style: 'platform' },
    // high platform reached by a stair run going south from the east platform
    ...Array.from({ length: 8 }, (_, i) => ({
      x: 18,
      top: 1.6 + 0.45 * (i + 1),
      z: 6.4375 + 0.875 * i,
      w: 4,
      d: 0.875,
      style: 'step',
    })),
    { x: 18, top: 5.2, z: 18, w: 10, d: 10, style: 'platform' },
    // west wing
    { x: -11, top: 0, z: -3, w: 6, d: 5, style: 'bridge' },
    { x: -20, top: 0, z: -6, w: 12, d: 12, style: 'platform' },
  ],

  walls: [],

  cores: [
    { x: -3, y: 0.95, z: -19.5, kind: 'core' },
    { x: 2.4, y: 0.95, z: -25, kind: 'core' },
    { x: 21, y: 2.55, z: 0, kind: 'core' },
    { x: -20.5, y: 0.95, z: -7, kind: 'core' },
    { x: 18, y: 6.15, z: 18, kind: 'core' },
  ],

  // Patrol lanes are kept to the outside edges of each platform so the level has
  // a readable "safe lane" for the scripted demo while still being dangerous to
  // explore.
  sentries: [
    { a: { x: 5.6, y: 1.05, z: -17.5 }, b: { x: 5.6, y: 1.05, z: -26.5 }, speed: 3.4, phase: 0.0 },
    { a: { x: 15.5, y: 2.65, z: -4.8 }, b: { x: 24.5, y: 2.65, z: -4.8 }, speed: 4.0, phase: 1.3 },
    { a: { x: -5, y: 1.05, z: -4.6 }, b: { x: -13, y: 1.05, z: -4.6 }, speed: 3.2, phase: 0.6 },
    { a: { x: 14.2, y: 6.25, z: 14.5 }, b: { x: 14.2, y: 6.25, z: 21.5 }, speed: 4.2, phase: 2.1 },
  ],

  ziplines: [],

  // Decorative crystal placements (test map only).
  shards: [
    [-6.6, 0, -6.6], [6.6, 0, -6.6], [-6.6, 0, 6.6], [6.4, 0, 6.4],
    [-6.2, 0, -19], [6.2, 0, -25], [15.5, 1.6, 5], [24.5, 1.6, -5],
    [-25, 0, -11], [-24.5, 0, -1], [14, 5.2, 22], [22, 5.2, 14],
  ],

  exit: null,

  objective: {
    initial: 'Recover the five power cores',
    unlocked: 'Beacon online — return to the beacon',
  },
};
