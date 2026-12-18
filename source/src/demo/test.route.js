/**
 * 演示路线：原版测试图（5 核心 → 回归用）。
 * 只放这一关的路线；别的关有自己的 route 文件，互不影响。
 */

export const DEMO_ROUTE = [
  // hub -> north wing, first two cores down the west lane
  { x: 0, z: 4.2 },
  { x: 0, z: -4 },
  { x: 0, z: -9.5 },
  { x: 0, z: -15 },
  { x: -3, z: -19.5, r: 1.25, label: 'core 1' },
  { x: -3, z: -24.5 },
  { x: 2.4, z: -25, r: 1.2, label: 'core 2' },
  // back through the north bridge
  { x: -3, z: -24 },
  { x: 0, z: -15 },
  { x: 0, z: -9 },
  { x: 0, z: -5 },
  // east stairs -> east platform core
  { x: 6, z: -0.6 },
  { x: 10.5, z: 0 },
  { x: 14.5, z: 0 },
  { x: 21, z: 0, r: 1.2, label: 'core 3' },
  // south stair run -> high platform core
  { x: 18, z: 6.5 },
  { x: 18, z: 12 },
  { x: 18, z: 16 },
  { x: 18, z: 18.4, r: 1.3, label: 'high core' },
  // back down to the hub
  { x: 18, z: 12 },
  { x: 18, z: 6 },
  { x: 18, z: 3 },
  { x: 12, z: 0 },
  { x: 6.5, z: 0 },
  { x: 0, z: -2.5 },
  // west wing core, along the south side of the bridge
  { x: -5, z: -2.2 },
  { x: -9.5, z: -2 },
  { x: -13, z: -2.2 },
  { x: -16, z: -4 },
  { x: -20.5, z: -7, r: 1.3, label: 'west core' },
  // back to the beacon
  { x: -16, z: -4 },
  { x: -13, z: -2.2 },
  { x: -9.5, z: -2 },
  { x: -4.5, z: -1.4 },
  { x: -1, z: 0.4 },
  { x: 0, z: 0, r: 0.9, label: 'beacon' },
];
