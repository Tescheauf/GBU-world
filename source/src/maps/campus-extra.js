/**
 * Shared campus additions for the GBU story maps.
 * A water bridge, 2F/3F classroom decks and a walkable roof. Stair flights are
 * generated with overlapping treads so the player can walk up without needing
 * to jump into the underside of the next platform.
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

export const CAMPUS_CONNECT = [
  // Water-court bridge; water collision is lowered to 0.22 m in game.js.
  { x: -19, top: 0.4, z: 3.5, w: 4.4, d: 25, style: 'bridge' },

  // Central 2F/3F decks. The gold key now lives in the real teaching annex.
  { x: 20, top: 4.2, z: 26, w: 12, d: 6, style: 'platform' },
  ...flight(20, 33.4, 0.6, 4.2),
  { x: 20, top: 8.2, z: 16, w: 8, d: 6, style: 'platform' },
  ...flight(20, 23.4, 4.8, 8.2),

  // West and east 2F classrooms.
  { x: -60, top: 4.2, z: 26, w: 12, d: 6, style: 'platform' },
  ...flight(-60, 33.4, 0.6, 4.2),
  { x: 80, top: 4.2, z: 26, w: 12, d: 6, style: 'platform' },
  ...flight(80, 33.4, 0.6, 4.2),
];
