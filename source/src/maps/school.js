/**
 * 樱花学园 — 主地图（滑索 + 逃脱）。
 *
 * 现状（与《地图制作要求》v1.0 对齐）：
 *   体量    x ∈ [-40, 40]，z ∈ [-30, 42]，高差 13.6 m（地面 → 钟楼顶），6+ 个可辨认区域
 *   楼层    1F 走廊 + 4 间教室；2F 走廊 + 4 间教室；天台（6.8）；钟楼（13.6）
 *   外墙楼梯 南立面直跑楼梯，0 → 3.4（2F）→ 6.8（天台）
 *   钟楼    天台西北角，16 级直跑梯 6.8 → 13.6，顶部开阔平台 + 灯笼
 *   滑索    2 条：钟楼顶 13.6 → 操场西、2F 阳台 → 操场东
 *   门禁卡  3 张：1F 西教室、2F 东教室、钟楼顶（逼玩家上到最高点）
 *   出口    南侧校门，requires = 3
 *
 * 几何约定的两点提醒（详见 地图制作要求.md §1.4）：
 *   1. slabs 的碰撞体向下有 3 m 实心，所以楼板一律用 walls 里的薄盒，
 *      只有地面/天台/台阶这类不需要下方空间的平面才用 slabs。
 *   2. walls 的 y 是盒子底面，不是中心。
 */

/* ------------------------------------------------------------ dimensions */

const FLOOR_2 = 3.4;        // 2F 地面高度
const FLOOR_3 = 6.8;        // 天台地面高度
const WALL_H = 3.1;         // 房间净高（每层墙高）
const T = 0.3;              // 墙厚

/* 钟楼：天台西北角的制高点。地图最高可站立面 = 13.6 m，
   与地面高差 13.6 m，满足《地图制作要求》§2.1 的「垂直高差 ≥ 12 m」。 */
const TOWER_Y = 13.6;       // 钟楼平台高度
const TOWER_X0 = -22.6;
const TOWER_X1 = -16.6;
const TOWER_Z0 = -23.5;
const TOWER_Z1 = -16.5;
const STAIR_TOP_X = -5.6;   // 登塔楼梯起点（天台一侧）
const STAIR_Z = -19.8;      // 登塔楼梯中心线

const X0 = -26;             // 教学楼 西边界
const X1 = 26;              // 教学楼 东边界
const ZN = -26;             // 教学楼 北墙
const ZC = -3;              // 走廊与教室之间的隔墙
const ZS = 0;               // 教学楼 南墙（面向操场）

const DOORS = [
  { at: -19.5, w: 2.0 },
  { at: -6.5, w: 2.0 },
  { at: 6.5, w: 2.0 },
  { at: 19.5, w: 2.0 },
];

/* --------------------------------------------------------------- helpers */

/** 沿 X 方向的一段墙，可挖多个门洞（门洞上方补过梁）。 */
function segX(x0, x1, y, z, gaps = [], { h = WALL_H, t = T, style = 'wall' } = {}) {
  const out = [];
  const list = [...gaps].sort((a, b) => a.at - b.at);
  let cursor = x0;
  for (const gap of list) {
    const g0 = gap.at - gap.w / 2;
    const g1 = gap.at + gap.w / 2;
    if (g0 > cursor) out.push({ x: (cursor + g0) / 2, y, z, w: g0 - cursor, h, d: t, style });
    if (h > 2.2) out.push({ x: gap.at, y: y + 2.2, z, w: gap.w, h: h - 2.2, d: t, style });
    cursor = Math.max(cursor, g1);
  }
  if (x1 > cursor) out.push({ x: (cursor + x1) / 2, y, z, w: x1 - cursor, h, d: t, style });
  return out;
}

/** 沿 Z 方向的一段墙。 */
function segZ(z0, z1, y, x, gaps = [], { h = WALL_H, t = T, style = 'wall' } = {}) {
  const out = [];
  const list = [...gaps].sort((a, b) => a.at - b.at);
  let cursor = z0;
  for (const gap of list) {
    const g0 = gap.at - gap.w / 2;
    const g1 = gap.at + gap.w / 2;
    if (g0 > cursor) out.push({ x, y, z: (cursor + g0) / 2, w: t, h, d: g0 - cursor, style });
    if (h > 2.2) out.push({ x, y: y + 2.2, z: gap.at, w: t, h: h - 2.2, d: gap.w, style });
    cursor = Math.max(cursor, g1);
  }
  if (z1 > cursor) out.push({ x, y, z: (cursor + z1) / 2, w: t, h, d: z1 - cursor, style });
  return out;
}

/** 薄楼板（碰撞体只有 h 厚，不会像 slab 那样向下吃掉 3 m）。 */
function slabBox(x0, x1, yTop, z0, z1, style = 'floor', h = 0.3) {
  return { x: (x0 + x1) / 2, y: yTop - h, z: (z0 + z1) / 2, w: x1 - x0, h, d: z1 - z0, style };
}

/** 一段楼梯：从 (xStart, z) 沿 -X 向上爬，每级 rise 高度。 */
function stairFlight({ xStart, z, width = 2.4, steps = 8, rise = 0.425, run = 0.7, fromY = 0 }) {
  const out = [];
  for (let i = 0; i < steps; i += 1) {
    const top = fromY + rise * (i + 1);
    const xEnd = xStart - run * i;
    const xBegin = xStart - run * (i + 1);
    out.push({
      x: (xBegin + xEnd) / 2,
      y: 0,
      z,
      w: run,
      h: top,
      d: width,
      style: 'step',
    });
  }
  return out;
}

/**
 * 一段「架在已有平面上」的楼梯：每级实心柱体从 fromY 起，不会像
 * stairFlight 那样一直落到地面（否则会把下层房间塞死）。
 * 方向固定沿 -X 向上爬。
 */
function stairAbove({ xStart, z, width = 2.6, steps = 16, rise = 0.425, run = 0.7, fromY = 0 }) {
  const out = [];
  for (let i = 0; i < steps; i += 1) {
    out.push({
      x: xStart - run * (i + 0.5),
      y: fromY,
      z,
      w: run,
      h: rise * (i + 1),
      d: width,
      style: 'step',
    });
  }
  return out;
}

/** 教室里的一组课桌 + 讲台黑板（纯数据，代码生成的盒子）。 */
function classroomFurniture(y, cx) {
  const out = [];
  for (let col = -1; col <= 1; col += 1) {
    for (let row = 0; row < 3; row += 1) {
      out.push({
        x: cx + col * 3.4,
        y: y + 0.07,
        z: -9 - row * 4.2,
        w: 1.3,
        h: 0.74,
        d: 0.62,
        style: 'desk',
      });
    }
  }
  // 黑板贴在北墙上
  out.push({ x: cx, y: y + 1.2, z: ZN + 0.2, w: 7.2, h: 1.7, d: 0.12, style: 'board' });
  // 讲台
  out.push({ x: cx, y: y + 0.07, z: -21.5, w: 2.6, h: 0.95, d: 0.9, style: 'desk' });
  return out;
}

/** 一排窗户：贴在墙外侧，玻璃材质。 */
function windowRow(y, { skip = () => false } = {}) {
  const out = [];
  for (let x = -24; x <= 24; x += 4) {
    if (skip(x)) continue;
    out.push({ x, y: y + 0.95, z: 0.24, w: 2.4, h: 1.45, d: 0.08, style: 'glass' });
  }
  return out;
}

/* ------------------------------------------------------- 每层的室内结构 */

function interiorWalls(y, southGaps) {
  return [
    // 北墙 / 东墙 / 西墙
    ...segX(X0, X1, y, ZN),
    ...segZ(ZN, ZS, y, X1),
    ...segZ(ZN, ZS, y, X0),
    // 南墙（每层门洞不同）
    ...segX(X0, X1, y, ZS, southGaps),
    // 走廊墙：四间教室各一个门洞
    ...segX(X0, X1, y, ZC, DOORS),
    // 教室之间的隔墙
    ...segZ(ZN, ZC, y, -13),
    ...segZ(ZN, ZC, y, 0),
    ...segZ(ZN, ZC, y, 13),
  ];
}

/* ------------------------------------------------------------------ map */

export const schoolMap = {
  id: 'school',
  name: '樱花学园 · 逃脱',
  goal: 'escape',
  sky: 'day',

  // 菜单文案跟着地图走：这张图不是「收 5 个核心回信标」的原版玩法
  menu: {
    eyebrow: 'Five Nights · Level 1 · Sakura Campus',
    title: '五夜机器人',
    tagline: 'The bell tower is locked down and your courier body is failing. '
      + 'Three key cards are stashed across the campus — one classroom on the ground floor, '
      + 'one on the second floor, one at the top of the bell tower. '
      + 'Gather all three, ride the zip line down, and get out of the south gate before the battery dies.',
    objective: 'Objective: find 3 key cards, then escape through the south gate.',
  },

  spawn: { x: 0, y: 0, z: 27 },
  spawnHeading: Math.PI,
  fallLimit: -20,

  // 逃生图比原版大得多（室外→1F→2F→天台→钟楼→滑索→校门），
  // 用原版的默认掉电速度会在 2 分多钟前就死，够不到「3–6 分钟通关」。
  battery: { baseDrain: 0.26, sprintDrain: 0.30 },

  beacon: null,

  slabs: [
    { x: 0, top: 0, z: 6, w: 80, d: 72, style: 'grass' },
    { x: 0, top: 0.02, z: 19, w: 52, d: 26, style: 'track' },
    // 滑索 1 的落点平台
    { x: -12, top: 0.7, z: 26, w: 5, d: 5, style: 'platform' },
    // 天台西南侧的楼梯口平台（同时是天台与室外楼梯的接合面）
    { x: -12, top: FLOOR_3, z: 1.2, w: 6, d: 2.4, style: 'roof' },
    // 校门外的“跑出去”地带
    { x: 0, top: 0, z: 40, w: 14, d: 6, style: 'road' },
  ],

  walls: [
    /* ---------------- 1F ---------------- */
    // 1F 室内地面：铺在草地之上，别让走廊看起来是草坪
    slabBox(X0, X1, 0.07, ZN, ZS, 'floor', 0.07),
    ...interiorWalls(0, [{ at: 0, w: 3.0 }]),
    // 教室家具（1F）
    ...[-19.5, -6.5, 6.5, 19.5].flatMap((cx) => classroomFurniture(0.07, cx)),
    // 南立面窗户（1F）：避开大门
    ...windowRow(0, { skip: (x) => Math.abs(x) < 2.2 }),

    /* ---------------- 2F 楼板 ---------------- */
    slabBox(X0, X1, FLOOR_2, ZN, ZS),

    /* ---------------- 2F 墙体 ---------------- */
    ...interiorWalls(FLOOR_2, [
      { at: 1.35, w: 2.0 },   // 通往室外楼梯的门
      { at: 23, w: 2.0 },     // 通往东侧阳台的门（滑索 2）
    ]),
    // 南立面窗户（2F）：避开楼梯门和阳台门
    ...windowRow(FLOOR_2, { skip: (x) => Math.abs(x - 1.35) < 2.2 || Math.abs(x - 23) < 2.2 }),
    // 教室家具（2F）
    ...[-19.5, -6.5, 6.5, 19.5].flatMap((cx) => classroomFurniture(FLOOR_2, cx)),

    /* ---------------- 天台楼板（薄盒，不能用 slab：slab 向下 3 m 会把 2F 塞死） ---------------- */
    slabBox(X0, X1, FLOOR_3, ZN, ZS, 'roof'),

    /* ---------------- 天台女儿墙 ---------------- */
    { x: (X0 + X1) / 2, y: FLOOR_3, z: ZN, w: X1 - X0, h: 1.05, d: T, style: 'rail' },
    { x: X0, y: FLOOR_3, z: (ZN + ZS) / 2, w: T, h: 1.05, d: ZS - ZN, style: 'rail' },
    { x: X1, y: FLOOR_3, z: (ZN + ZS) / 2, w: T, h: 1.05, d: ZS - ZN, style: 'rail' },
    // 南侧女儿墙：只在地面楼梯上到天台的那段（x ≈ -15..-9）开口
    ...segX(X0, X1, FLOOR_3, ZS, [{ at: -12, w: 6.2 }], { h: 1.05, style: 'rail' }),

    /* ---------------- 室外楼梯：地面 → 2F → 天台 ---------------- */
    ...stairFlight({ xStart: 6.6, z: 1.35, steps: 8, fromY: 0 }),
    ...stairFlight({ xStart: -4.2, z: 1.35, steps: 8, fromY: FLOOR_2 }),
    // 2F 楼梯口与「2F → 天台」那段楼梯之间的休息平台：一直铺到第一段楼梯顶（x≈1.0），
    // 否则中间会留 1.7 m 空档，玩家必须靠跳跃才能继续上楼
    { x: -1.7, y: FLOOR_2 - 0.28, z: 1.35, w: 5.0, h: 0.28, d: 2.4, style: 'step' },

    /* ---------------- 东侧 2F 阳台（滑索 2 起点） ---------------- */
    { x: 23, y: FLOOR_2 - 0.28, z: 1.35, w: 6, h: 0.28, d: 2.4, style: 'step' },
    { x: 23, y: FLOOR_2, z: 2.4, w: 6, h: 1.05, d: 0.16, style: 'rail' },
    { x: 26, y: FLOOR_2, z: 1.35, w: 0.16, h: 1.05, d: 2.4, style: 'rail' },

    /* ---------------- 钟楼（天台西北角，全图制高点 13.6 m） ---------------- */
    // 四根柱子从天台面（6.8）撑到平台（13.6）
    { x: TOWER_X0 + 0.6, y: FLOOR_3, z: TOWER_Z0 + 0.6, w: 0.6, h: TOWER_Y - FLOOR_3, d: 0.6, style: 'pillar' },
    { x: TOWER_X1 - 0.6, y: FLOOR_3, z: TOWER_Z0 + 0.6, w: 0.6, h: TOWER_Y - FLOOR_3, d: 0.6, style: 'pillar' },
    { x: TOWER_X0 + 0.6, y: FLOOR_3, z: TOWER_Z1 - 0.6, w: 0.6, h: TOWER_Y - FLOOR_3, d: 0.6, style: 'pillar' },
    { x: TOWER_X1 - 0.6, y: FLOOR_3, z: TOWER_Z1 - 0.6, w: 0.6, h: TOWER_Y - FLOOR_3, d: 0.6, style: 'pillar' },
    // 钟楼平台（薄盒，别用 slab：slab 向下 3 m 会挡住塔下天台）
    slabBox(TOWER_X0, TOWER_X1, TOWER_Y, TOWER_Z0, TOWER_Z1, 'roof', 0.3),
    // 平台护栏：东侧留登塔梯口，南侧留滑索取跳口
    { x: (TOWER_X0 + TOWER_X1) / 2, y: TOWER_Y, z: TOWER_Z0, w: TOWER_X1 - TOWER_X0, h: 1.05, d: T,
      style: 'rail' },
    { x: TOWER_X0, y: TOWER_Y, z: (TOWER_Z0 + TOWER_Z1) / 2, w: T, h: 1.05, d: TOWER_Z1 - TOWER_Z0,
      style: 'rail' },
    ...segZ(TOWER_Z0, TOWER_Z1, TOWER_Y, TOWER_X1, [{ at: STAIR_Z, w: 2.6 }], { h: 1.05, style: 'rail' }),
    ...segX(TOWER_X0, TOWER_X1, TOWER_Y, TOWER_Z1, [{ at: -21.4, w: 2.2 }], { h: 1.05, style: 'rail' }),
    // 登塔楼梯：天台 6.8 → 平台 13.6（16 级），西端接平台东沿
    ...stairAbove({ xStart: STAIR_TOP_X, z: STAIR_Z, width: 2.6, steps: 16, fromY: FLOOR_3 }),
    // 南侧悬挑跳台（滑索 1 的起跳点，伸出平台外，缆绳不会穿护栏）
    slabBox(-22.4, -20.4, TOWER_Y, TOWER_Z1, -14.0, 'step', 0.25),
    { x: -22.4, y: TOWER_Y, z: -15.25, w: 0.16, h: 1.05, d: 2.5, style: 'rail' },
    { x: -20.4, y: TOWER_Y, z: -15.25, w: 0.16, h: 1.05, d: 2.5, style: 'rail' },
    // 塔顶灯笼柱：直接立在西北角柱上，既是地标又不挡通道
    { x: -22.0, y: TOWER_Y, z: -22.9, w: 0.36, h: 2.8, d: 0.36, style: 'pillar' },
    { x: -22.0, y: TOWER_Y + 2.8, z: -22.9, w: 1.15, h: 1.0, d: 1.15, style: 'glass' },

    /* ---------------- 校门 ---------------- */
    { x: -5.2, y: 0, z: 36, w: 0.8, h: 4.6, d: 0.8, style: 'pillar' },
    { x: 5.2, y: 0, z: 36, w: 0.8, h: 4.6, d: 0.8, style: 'pillar' },
    { x: 0, y: 4.4, z: 36, w: 11.2, h: 0.45, d: 0.8, style: 'pillar' },
    // 校门两侧的围墙
    { x: -22, y: 0, z: 36, w: 33, h: 2.2, d: 0.5, style: 'wall' },
    { x: 22, y: 0, z: 36, w: 33, h: 2.2, d: 0.5, style: 'wall' },

    /* ---------------- 操场看台 ---------------- */
    { x: -30, y: 0, z: 19, w: 4, h: 1.0, d: 20, style: 'wall' },
    { x: -30, y: 1.0, z: 19, w: 3, h: 0.9, d: 20, style: 'wall' },
    { x: -30, y: 1.9, z: 19, w: 2, h: 0.9, d: 20, style: 'wall' },
  ],

  cores: [
    { x: -19.5, y: 0.95, z: -14, kind: 'key', label: '1F 西教室 门禁卡' },
    { x: 19.5, y: FLOOR_2 + 0.95, z: -14, kind: 'key', label: '2F 东教室 门禁卡' },
    { x: -21.6, y: TOWER_Y + 0.95, z: -17.9, kind: 'key', label: '钟楼顶 门禁卡' },
  ],

  /* 白天只有巡逻：三只分别绕三张门禁卡转圈，半径 1.0 m 小于碰撞半径 1.05 m，
     所以站在卡上一会被扫到，玩家得等它转到另一侧再伸手。 */
  sentries: [
    { orbit: { x: -19.5, y: 0.95, z: -14, radius: 1.0, speed: 0.7 }, phase: 0.2 },
    { orbit: { x: 19.5, y: FLOOR_2 + 0.95, z: -14, radius: 1.0, speed: 0.65 }, phase: 1.4 },
    { orbit: { x: -21.6, y: TOWER_Y + 0.95, z: -17.9, radius: 1.0, speed: 0.6 }, phase: 2.6 },
  ],

  ziplines: [
    {
      // 从钟楼顶的悬挑跳台出发，横跨天台落到操场西侧
      a: { x: -21.4, y: TOWER_Y, z: -14.0 },
      b: { x: -12, y: 0.7, z: 26 },
      speed: 11,
      sag: 0.45,
      label: '钟楼顶 → 操场西',
    },
    {
      // 阳台地板南沿就是挂载点，缆绳一离开阳台就下沉，不会穿过地板
      a: { x: 23, y: FLOOR_2, z: 2.55 },
      b: { x: 23, y: 0, z: 16 },
      speed: 9,
      sag: 0.35,
      label: '2F 阳台 → 操场东',
    },
  ],

  exit: {
    x: 0,
    y: 0,
    z: 39,
    w: 9,
    d: 3,
    requires: 3,
    label: '校门',
  },

  lights: [
    { x: 0, y: 2.7, z: -14, color: 0xffe6c8, intensity: 14, distance: 26 },
    { x: -19.5, y: 2.7, z: -14, color: 0xffe6c8, intensity: 9, distance: 16 },
    { x: 19.5, y: 2.7, z: -14, color: 0xffe6c8, intensity: 9, distance: 16 },
    { x: 0, y: 2.7, z: -1.5, color: 0xd8f0ff, intensity: 8, distance: 18 },
    { x: 0, y: 6.1, z: -1.5, color: 0xd8f0ff, intensity: 8, distance: 18 },
    { x: 0, y: 6.1, z: -14, color: 0xbfe0ff, intensity: 8, distance: 20 },
    // 钟楼灯笼：白天也能把塔顶点亮，让玩家在操场上就看得到目标
    { x: -22.0, y: TOWER_Y + 3.3, z: -22.9, color: 0xffd7a0, intensity: 9, distance: 26 },
  ],

  shards: [],

  props: [
    { type: 'tree', x: -34, y: 0, z: 34, scale: 1.3 },
    { type: 'tree', x: -33, y: 0, z: 28, scale: 1.0 },
    { type: 'tree', x: 34, y: 0, z: 34, scale: 1.4 },
    { type: 'tree', x: 33, y: 0, z: 27, scale: 1.1 },
    { type: 'tree', x: -15, y: 0, z: 32, scale: 0.9 },
    { type: 'tree', x: 15, y: 0, z: 32, scale: 1.0 },
    { type: 'tree', x: -36, y: 0, z: 8, scale: 1.2 },
    { type: 'tree', x: 36, y: 0, z: 8, scale: 1.2 },
  ],

  objective: {
    initial: '找到 3 张门禁卡，从南侧校门逃出去',
    unlocked: '校门已解锁 —— 跑到南边校门！',
  },

  /* 通关页文案（按关写，别再让第 1 关显示"五颗能量核心"） */
  ending: {
    eyebrow: 'Sakura Campus cleared',
    title: 'South gate open',
    text: 'All three key cards are in hand and the south gate swings open — you are out of Sakura Campus.',
  },
};
