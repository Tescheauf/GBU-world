/**
 * 颤栗森林 — 第 2 关（《五夜机器人》）。
 *
 * 和第 1 关「樱花校园」的区别（同一套引擎，只换数据）：
 *   形态   室外废墟 + 树冠栈道 + 瞭望塔，而不是完整教学楼 + 钟楼
 *   路线   出生点(西北) → 废墟一层 → 室内楼梯 → 二层 → 树冠栈道 → 塔外长梯
 *          → 高空走道 → 塔顶 → 滑索降到东南门 → 穿栅栏缺口
 *   门禁卡 三个高度：1F 室内 0.95 / 栈道 4.35 / 塔顶 11.95（第 1 关是 0.95 / 4.35 / 14.55）
 *   出口   东南角栅栏缺口（第 1 关是正南校门）
 *
 * 几何约定（详见 地图制作要求.md）：
 *   1. slabs 的碰撞体向下 3 m 实心，楼板一律用 walls 里的薄盒。
 *   2. walls 的 y 是盒子底面。
 *   3. 楼梯上方不能有楼板——本图把「塔外长梯」和「高空走道」错开 2 m 布置，
 *      否则爬到最后几级会撞到走道底面。
 */

/* ------------------------------------------------------------ 尺寸常量 */

const RMINX = -32;          // 废墟 西界
const RMAXX = -8;           // 废墟 东界
const RMINZ = -18;          // 废墟 北界
const RMAXZ = 2;            // 废墟 南界

const F1 = 0.12;            // 一层地面
const F2 = 3.4;             // 二层地面
const ROOF_H = 3.0;         // 每层墙高

const TX0 = 8;              // 瞭望塔 西界
const TX1 = 18;             // 瞭望塔 东界
const TZ0 = -10;            // 瞭望塔 北界
const TZ1 = 0;              // 瞭望塔 南界
const DECK = 12.4;          // 塔顶平台高度（全图高差 12.4 m，满足地图规范 ≥ 12 m）

const T = 0.3;              // 墙厚
const STAIR_Z = -12;        // 废墟内楼梯所在的 z
const STAIR_X0 = -14.4;     // 废墟内楼梯起点（向南走向二层开口）

const TOWER_STAIR_X = 13;   // 塔外长梯中线（宽 2.6 → 11.7..14.3）
const WALKWAY_X = 16.4;     // 高空走道中线（宽 2.6 → 15.1..17.7，与长梯错开）

/* --------------------------------------------------------------- helpers */

/** 沿 X 的墙，可留门洞（门洞上方自动补过梁）。 */
function segX(x0, x1, y, z, gaps = [], { h = ROOF_H, t = T, style = 'wall' } = {}) {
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

/** 沿 Z 的墙。 */
function segZ(z0, z1, y, x, gaps = [], { h = ROOF_H, t = T, style = 'wall' } = {}) {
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

/** 薄板（楼板 / 平台 / 栈道），不会像 slab 那样向下吃 3 m。 */
function deck(x0, x1, yTop, z0, z1, style = 'roof', h = 0.3) {
  return { x: (x0 + x1) / 2, y: yTop - h, z: (z0 + z1) / 2, w: x1 - x0, h, d: z1 - z0, style };
}

/** 沿 Z 的长梯：从 zStart 起按 dir(+1 南 / -1 北) 爬升 steps 级。 */
function stairZ({ x, zStart, dir, steps, rise, run, width, baseY, style = 'step' }) {
  const out = [];
  for (let i = 0; i < steps; i += 1) {
    const zA = zStart + dir * run * i;
    const zB = zStart + dir * run * (i + 1);
    out.push({ x, y: baseY, z: (zA + zB) / 2, w: width, h: rise * (i + 1), d: run, style });
  }
  return out;
}

/** 沿 X 的长梯。 */
function stairX({ z, xStart, dir, steps, rise, run, width, baseY, style = 'step' }) {
  const out = [];
  for (let i = 0; i < steps; i += 1) {
    const xA = xStart + dir * run * i;
    const xB = xStart + dir * run * (i + 1);
    out.push({ x: (xA + xB) / 2, y: baseY, z, w: run, h: rise * (i + 1), d: width, style });
  }
  return out;
}

/* ------------------------------------------------------------------ map */

export const forestMap = {
  id: 'forest',
  name: '颤栗森林 · 第 2 关',
  goal: 'escape',
  sky: 'day',

  // 昼夜循环（只有本关有）。
  // 时间尺度：1 现实秒 = 0.5 游戏小时（secondsPerHour: 2 → 2 秒 = 1 小时）。
  //   一整天 24 小时 = 48 秒；黄昏(18:00)与黎明(06:00)相隔 12 小时 = 24 秒，所以每 24 秒变一次天。
  // 变天速度（现实秒）：天黑 2 秒内完成并从第一秒开始亮灯；天亮 5 秒内完成，灯在头 3 秒内关掉。
  cycle: {
    secondsPerHour: 2,
    startHour: 17,      // 进图 2 秒后进入黄昏过渡
    duskStart: 18,
    duskSeconds: 2,
    dawnStart: 6,
    dawnSeconds: 5,
    lightsOffSeconds: 3,
  },

  spawn: { x: -20, y: 0, z: -30 },
  spawnHeading: 0.7,
  fallLimit: -20,

  battery: { baseDrain: 0.26, sprintDrain: 0.30 },

  menu: {
    eyebrow: 'Five Nights · Level 2 · Trembling Forest',
    title: '五夜机器人',
    tagline: 'The campus is gone — only a ruined hall, a canopy walkway and a watchtower remain. '
      + 'Three runes sit at three different heights. Bring them to the fence gap in the south-east '
      + 'before the battery dies.',
    objective: 'Objective: find 3 runes — ruined hall, canopy walkway, watchtower top.',
  },

  /* --------------------------------------------------------------- 地面 */
  slabs: [
    { x: 0, top: 0, z: 5, w: 90, d: 80, style: 'grass' },
    // 出生点 → 废墟东门的土路
    { x: -14, top: 0.03, z: -24, w: 4, d: 12, style: 'road' },
    { x: -2, top: 0.03, z: -10, w: 6, d: 24, style: 'road' },
    { x: 9, top: 0.03, z: 10, w: 5, d: 40, style: 'road' },
    // 滑索落点平台（东南）
    { x: 22, top: 0.7, z: 30, w: 6, d: 6, style: 'platform' },
    // 出口前的空地
    { x: 22, top: 0.04, z: 39, w: 12, d: 9, style: 'road' },
  ],

  /* --------------------------------------------------------------- 墙体 */
  walls: [
    /* ---------- 废墟：一层 ---------- */
    deck(RMINX, RMAXX, F1, RMINZ, RMAXZ, 'floor', 0.12),
    ...segX(RMINX, RMAXX, F1, RMINZ),                        // 北墙
    ...segX(RMINX, RMAXX, F1, RMAXZ, [{ at: -26, w: 3.2 }]), // 南墙（西侧缺口）
    ...segZ(RMINZ, RMAXZ, F1, RMINX),                        // 西墙
    ...segZ(RMINZ, RMAXZ, F1, RMAXX, [{ at: -14, w: 3.2 }]), // 东墙（正门）
    ...segZ(RMINZ, RMAXZ, F1, -20, [{ at: -6, w: 3.0 }]),    // 内隔墙

    /* ---------- 废墟：室内楼梯（东半边，上到二层） ---------- */
    ...stairX({ z: STAIR_Z, xStart: STAIR_X0, dir: -1, steps: 8, rise: 0.41, run: 0.7, width: 2.2, baseY: F1 }),

    /* ---------- 废墟：二层（只剩西半边，东半边塌了） ---------- */
    deck(RMINX, -20, F2, RMINZ, RMAXZ, 'roof', 0.3),
    ...segX(RMINX, -20, F2, RMINZ),
    ...segX(RMINX, -20, F2, RMAXZ, [{ at: -26, w: 2.4 }]),
    ...segZ(RMINZ, RMAXZ, F2, RMINX),
    // 二层东墙：楼梯口 + 栈道口两个缺口
    ...segZ(RMINZ, RMAXZ, F2, -20, [
      { at: STAIR_Z, w: 2.6 },
      { at: -5, w: 2.4 },
    ]),

    /* ---------- 树冠栈道：二层 → 瞭望塔 ---------- */
    deck(-20, TX0, F2, -6, -4, 'bridge', 0.3),
    { x: -6, y: F2, z: -6, w: 28, h: 1.0, d: 0.14, style: 'rail' },
    { x: -6, y: F2, z: -4, w: 28, h: 1.0, d: 0.14, style: 'rail' },

    /* ---------- 瞭望塔 ---------- */
    { x: TX0 + 0.3, y: 0, z: TZ0 + 0.3, w: 0.6, h: DECK, d: 0.6, style: 'pillar' },
    { x: TX1 - 0.3, y: 0, z: TZ0 + 0.3, w: 0.6, h: DECK, d: 0.6, style: 'pillar' },
    { x: TX0 + 0.3, y: 0, z: TZ1 - 0.3, w: 0.6, h: DECK, d: 0.6, style: 'pillar' },
    { x: TX1 - 0.3, y: 0, z: TZ1 - 0.3, w: 0.6, h: DECK, d: 0.6, style: 'pillar' },
    deck(TX0, TX1, DECK, TZ0, TZ1, 'roof', 0.3),
    // 塔顶护栏：南侧留滑索跳台口，北侧留高空走道口
    ...segX(TX0, TX1, DECK, TZ1, [{ at: TOWER_STAIR_X, w: 4.0 }], { h: 1.05, t: 0.14, style: 'rail' }),
    ...segX(TX0, TX1, DECK, TZ0, [{ at: WALKWAY_X, w: 2.6 }], { h: 1.05, t: 0.14, style: 'rail' }),
    { x: TX0, y: DECK, z: (TZ0 + TZ1) / 2, w: 0.14, h: 1.05, d: TZ1 - TZ0, style: 'rail' },
    { x: TX1, y: DECK, z: (TZ0 + TZ1) / 2, w: 0.14, h: 1.05, d: TZ1 - TZ0, style: 'rail' },

    /* ---------- 塔外长梯：地面 → 塔顶（26 级，沿 -Z 爬升，塔北侧） ---------- */
    ...stairZ({ x: TOWER_STAIR_X, zStart: TZ0, dir: -1, steps: 26, rise: 0.4769, run: 0.7, width: 2.6, baseY: 0 }),
    // 梯顶平台（与长梯错开，避免走道压住楼梯）
    deck(TOWER_STAIR_X - 1.3, WALKWAY_X + 1.3, DECK, -30.5, -28.2, 'step', 0.25),
    // 高空走道：梯顶 → 塔顶北侧缺口
    deck(WALKWAY_X - 1.3, WALKWAY_X + 1.3, DECK, -28.2, TZ0, 'bridge', 0.25),
    { x: WALKWAY_X - 1.3, y: DECK, z: (-28.2 + TZ0) / 2, w: 0.14, h: 1.0, d: TZ0 - -28.2, style: 'rail' },
    { x: WALKWAY_X + 1.3, y: DECK, z: (-28.2 + TZ0) / 2, w: 0.14, h: 1.0, d: TZ0 - -28.2, style: 'rail' },

    /* ---------- 塔顶滑索跳台（向南伸出） ---------- */
    deck(11, 15, DECK, TZ1, TZ1 + 2.6, 'step', 0.25),
    { x: 11, y: DECK, z: TZ1 + 1.3, w: 0.14, h: 1.0, d: 2.6, style: 'rail' },
    { x: 15, y: DECK, z: TZ1 + 1.3, w: 0.14, h: 1.0, d: 2.6, style: 'rail' },

    /* ---------- 南侧栅栏（东南留出口缺口） ---------- */
    { x: -13, y: 0, z: 34, w: 54, h: 2.4, d: 0.4, style: 'wall' },
    { x: 34, y: 0, z: 34, w: 12, h: 2.4, d: 0.4, style: 'wall' },
  ],

  /* ------------------------------------------------------------- 可拾取 */
  cores: [
    { x: -11, y: F1 + 0.95, z: -14, kind: 'key', label: '废墟一层 符文' },
    { x: -2, y: F2 + 0.95, z: -5, kind: 'key', label: '树冠栈道 符文' },
    { x: 13, y: DECK + 0.95, z: -5, kind: 'key', label: '瞭望塔顶 符文' },
  ],

  /* ------------------------------------------------------------- 巡逻哨兵 */
  /* 白天只守三个符文点位：1F 和塔顶绕圈，栈道只有 2 m 宽所以用直线来回扫桥面，
     让玩家没法轻松靠近符文。夜里（18:00 之后）全部改为追玩家；被手电筒照住会定住。 */
  sentries: [
    // 绕圈半径 1.0 m 小于哨兵碰撞半径 1.05 m：站在符文上一定会被扫到，
    // 玩家必须贴着拾取半径边缘、等它转到另一侧再伸手。周期约 9 s，留得出空档。
    { orbit: { x: -11, y: F1 + 0.95, z: -14, radius: 1.0, speed: 0.7 }, phase: 0.2 },
    { a: { x: -5.6, y: F2 + 0.95, z: -5 }, b: { x: 1.6, y: F2 + 0.95, z: -5 }, speed: 2.4, phase: 1.4 },
    { orbit: { x: 13, y: DECK + 0.95, z: -5, radius: 1.0, speed: 0.65 }, phase: 2.6 },
  ],

  /* --------------------------------------------------------------- 滑索 */
  ziplines: [
    {
      a: { x: 13, y: DECK, z: TZ1 + 2.5 },
      b: { x: 22, y: 0.7, z: 30 },
      speed: 10,
      sag: 0.5,
      label: '瞭望塔 → 东南门',
    },
  ],

  /* --------------------------------------------------------------- 出口 */
  exit: { x: 22, y: 0, z: 36.5, w: 11, d: 3, requires: 3, label: '森林出口' },

  /* --------------------------------------------------------------- 灯光 */
  lights: [
    { x: -26, y: 2.6, z: -8, color: 0xffc98a, intensity: 12, distance: 22 },
    { x: -14, y: 2.6, z: -8, color: 0xffc98a, intensity: 10, distance: 20 },
    { x: 13, y: DECK + 1.4, z: -5, color: 0xbfe0ff, intensity: 14, distance: 26 },
    { x: 22, y: 3, z: 34, color: 0xffe0a0, intensity: 10, distance: 22 },
    // 塔外长梯的照明：夜里爬 18 m 不至于全黑
    { x: 13, y: 4.2, z: -15, color: 0xffd9a0, intensity: 10, distance: 16 },
    { x: 13, y: 8.4, z: -22, color: 0xffd9a0, intensity: 10, distance: 16 },
    { x: 13, y: DECK + 1.0, z: -28, color: 0xbfe0ff, intensity: 10, distance: 18 },
    // 栈道中段
    { x: -6, y: F2 + 2.2, z: -5, color: 0xd8f0ff, intensity: 8, distance: 18 },
  ],

  shards: [],

  /* --------------------------------------------------------------- 装饰 */
  props: [
    { type: 'tree', x: -40, y: 0, z: -24, scale: 1.4 },
    { type: 'tree', x: -34, y: 0, z: -4, scale: 1.1 },
    { type: 'tree', x: -30, y: 0, z: 14, scale: 1.3 },
    { type: 'tree', x: -24, y: 0, z: 26, scale: 1.0 },
    { type: 'tree', x: -6, y: 0, z: 20, scale: 1.2 },
    { type: 'tree', x: 2, y: 0, z: 12, scale: 1.0 },
    { type: 'tree', x: 4, y: 0, z: -22, scale: 1.3 },
    { type: 'tree', x: 22, y: 0, z: -20, scale: 1.5 },
    { type: 'tree', x: 30, y: 0, z: -8, scale: 1.2 },
    { type: 'tree', x: 34, y: 0, z: 16, scale: 1.4 },
    { type: 'tree', x: 32, y: 0, z: 32, scale: 1.1 },
    { type: 'tree', x: -32, y: 0, z: 32, scale: 1.2 },
  ],

  objective: {
    initial: '找到 3 张发光符文（废墟 / 栈道 / 塔顶），从东南栅栏缺口逃出去',
    unlocked: '出口已解锁 —— 往东南栅栏缺口跑！',
  },

  /* 通关页文案（按关写） */
  ending: {
    eyebrow: 'Trembling Forest cleared',
    title: 'Past the fence',
    text: 'Three runes lit the way to the eastern fence gap — you slipped out of the Trembling Forest before dawn.',
  },
};
