/**
 * GBU 大湾区大学 · 算力窃取（2000×500 稀疏测试图）
 *
 * 这张图只负责验证长啸、试钥匙、昼夜与长距离移动；完整校园几何
 * 到位后可只替换本文件，保留 GBU 专属字段与玩法契约。
 */

const KEY_ROOMS = [
  { x: -900, z: -120, label: '1 号楼' },
  { x: -450, z: 120, label: '2 号楼' },
  { x: 0, z: -150, label: '3 号楼' },
  { x: 450, z: 120, label: '4 号楼' },
  { x: 900, z: -120, label: '5 号楼' },
];

// Each room is 12×12, with a 3 m opening in its south wall.
const roomWalls = KEY_ROOMS.flatMap(({ x, z }) => [
  { x, y: 0, z: z - 6, w: 12, h: 3, d: 0.3, style: 'wall' },
  { x: x - 6, y: 0, z, w: 0.3, h: 3, d: 12, style: 'wall' },
  { x: x + 6, y: 0, z, w: 0.3, h: 3, d: 12, style: 'wall' },
  { x: x - 4.5, y: 0, z: z + 6, w: 3, h: 3, d: 0.3, style: 'wall' },
  { x: x + 4.5, y: 0, z: z + 6, w: 3, h: 3, d: 0.3, style: 'wall' },
]);

// The south wall is intentionally solid: the exit pad is a submission zone in
// front of the gate, not a doorway, so the 12 m gate remains an entity wall.
const gateWalls = [
  { x: 0, y: 0, z: -10, w: 20, h: 12, d: 0.6, style: 'wall' },
  { x: -10, y: 0, z: 0, w: 0.6, h: 12, d: 20, style: 'wall' },
  { x: 10, y: 0, z: 0, w: 0.6, h: 12, d: 20, style: 'wall' },
  { x: 0, y: 0, z: 10, w: 20, h: 12, d: 0.6, style: 'wall' },
];

export const gbuMap = {
  id: 'gbu',
  name: 'GBU 大湾区大学 · 算力中心',
  goal: 'escape',
  sky: 'day',

  spawn: { x: 0, y: 0, z: 220 },
  spawnHeading: Math.PI,
  fallLimit: -20,

  roar: true,
  keyTest: true,
  flashlight: true,
  // The sparse 2 km field is much darker than the indoor levels; the default
  // 8.5-intensity cone barely reads on grass, so GBU gets a wider budget.
  flashlightIntensity: 120,
  flashlightDistance: 55,
  cameraFar: 2500,
  // A 2 km, ~10-minute run: the default 4 points/second time penalty would
  // always floor the score at zero. 0.4/s keeps the run meaningful.
  score: { timeRate: 0.4 },
  // 2 km map: the default 0.0062 exponential fog would erase the far towers.
  fogDensity: 0.0009,

  battery: {
    baseDrain: 0.09,
    sprintDrain: 0.15,
    flashlightDrain: 0.09,
  },

  cycle: {
    secondsPerHour: 5,
    // Start at 09:00 so the run opens in full daylight. Dawn begins at 06:00
    // and dusk at 18:00, giving 12 h (~60 s) of day and 12 h (~60 s) of night.
    startHour: 9,
    duskStart: 18,
    duskSeconds: 2,
    dawnStart: 6,
    dawnSeconds: 3,
    lightsOffSeconds: 2,
  },

  menu: {
    eyebrow: 'Five Nights · GBU · 大湾区大学',
    title: '五夜机器人：算力窃取',
    tagline: '机器人总部侦测到大湾区大学的算力中心；5 把候选钥匙藏在 5 栋教学楼，只有 1 把能开算力机房门；长啸可以引发共振，让范围内的钥匙短暂显形。',
    objective: '找到 5 把候选钥匙，到算力机房门逐把试锁',
  },

  end: {
    eyebrow: 'Five Nights · GBU · 大湾区大学',
    winTitle: '算力到手',
    winText: '大门接受了这把钥匙。总部收到了你回传的算力坐标。',
    failTitle: '机体断电',
    failText: '电池耗尽，算力中心仍然锁着。',
  },

  hud: { coresLabel: '候选钥匙' },

  // One broad walkable test field, plus roads that make the sparse route legible.
  slabs: [
    { x: 0, top: 0, z: 0, w: 2000, d: 500, style: 'grass' },
    { x: 0, top: 0.02, z: 0, w: 18, d: 500, style: 'road' },
    { x: 0, top: 0.025, z: 0, w: 2000, d: 14, style: 'road' },
    { x: 0, top: 0.04, z: 0, w: 20, d: 20, style: 'floor' },
    ...KEY_ROOMS.map(({ x, z }) => ({ x, top: 0.04, z, w: 12, d: 12, style: 'floor' })),
  ],

  walls: [...roomWalls, ...gateWalls],

  cores: KEY_ROOMS.map(({ x, z, label }) => ({
    x,
    y: 0.95,
    z,
    kind: 'key',
    label,
  })),

  lights: [
    ...KEY_ROOMS.map(({ x, z }) => ({ x, y: 2.6, z, color: 0xffd37a, intensity: 12, distance: 20 })),
    { x: -6, y: 6, z: 0, color: 0x9fe8ff, intensity: 14, distance: 28 },
    { x: 6, y: 6, z: 0, color: 0x9fe8ff, intensity: 14, distance: 28 },
  ],

  // Six by three metres, immediately south of the solid gate wall.
  exit: {
    x: 0,
    y: 0,
    z: 13,
    w: 6,
    d: 3,
    requires: 1,
    label: '算力机房大门',
  },

  props: [
    { type: 'tree', x: -760, y: 0, z: 205, scale: 1.5 },
    { type: 'tree', x: 760, y: 0, z: 205, scale: 1.5 },
    { type: 'tree', x: -700, y: 0, z: -210, scale: 1.25 },
    { type: 'tree', x: 700, y: 0, z: -210, scale: 1.25 },
    { type: 'tree', x: -230, y: 0, z: -205, scale: 1.1 },
    { type: 'tree', x: 230, y: 0, z: -205, scale: 1.1 },
  ],

  // 踢人散架 mod：学生没有伤害，只是可被 Q 踢倒、8 秒后爬回来。
  students: [
    { x: 0, z: 200, name: '学生 01' },
    { x: -5, z: 150, name: '学生 02' },
    { x: 6, z: 90, name: '学生 03' },
    { x: -6, z: 30, name: '学生 04' },
    { x: 4, z: -40, name: '学生 05' },
    { x: -900, z: -90, name: '学生 06' },
  ],

  sentries: [],
  ziplines: [],
  shards: [],

  objective: {
    initial: '找 5 把候选钥匙，到算力门逐把试锁 · Q 踢学生',
    unlocked: '齿纹吻合——算力机房大门开启',
  },
};
