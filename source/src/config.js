/**
 * Core Run — tuning constants.
 * Everything a designer would want to tweak lives here.
 */

export const CONFIG = {
  player: {
    radius: 0.42,          // horizontal collision radius (m)
    height: 1.7,           // collision height (m)
    speed: 6.0,            // walk speed (m/s)
    sprintMultiplier: 1.5,
    accel: 46,             // ground acceleration (m/s^2)
    airAccel: 18,
    friction: 34,          // ground deceleration with no input
    jumpSpeed: 8.4,
    gravity: 26,
    maxFallSpeed: 34,
    stepHeight: 0.62,      // auto step-up (stairs)
    stepDown: 0.55,        // auto step-down so stairs feel smooth
    coyoteTime: 0.12,
    jumpBuffer: 0.12,
  },

  battery: {
    max: 100,
    baseDrain: 0.72,       // per second while alive
    sprintDrain: 1.05,     // extra per second while sprinting
    hitDamage: 20,         // 玩家碰到哨兵扣的电量
    fallCost: 8,
    lowThreshold: 25,
    critThreshold: 12,
  },

  sentry: {
    hitRadius: 1.05,
    // 撞人后是"踉跄一下"，不是被抛飞：原来的 7.5 / 3.0 会让人腾空，
    // 每 1.6 秒被抛一次，画面就像视角失控抖动。
    knockbackHorizontal: 2.8,
    knockbackVertical: 1.0,
    invulnerableTime: 1.6,
    // 夜里追人速度 = 玩家基础速度 × 该系数（0.75 → 4.5 m/s，跑步能甩开、走路甩不开）
    chaseSpeedFactor: 0.75,
    // 夜里追人时哨兵悬停高度（相对玩家脚底）
    chaseHeight: 0.95,
    // 夜里包夹半径：三只各占 120° 方位停在玩家周围，不再叠成一个点
    standoff: 0.95,
    // 哨兵之间互相推开的最小水平间距
    separation: 1.35,
    // 天亮后从玩家身边飞回守点的速度（比追击快，避免"赖在玩家旁边"）
    returnSpeed: 7.0,
  },

  flashlight: {
    drain: 0.72,          // 手电筒开启时额外增加一份耗电（base + flashlight + sprint）
    distance: 30,
    angle: 0.42,
    penumbra: 0.55,
    intensity: 8.5,
  },

  roar: {
    chargeMin: 0.5,
    chargeMax: 3.0,
    roarMin: 0.5,
    roarMax: 3.0,
    cooldownMin: 10,
    cooldownMax: 60,
    rangeMin: 10,
    rangeMax: 300,
    markerSeconds: 5,
    nearestMarkerSeconds: 10,
  },

  // 踢人散架 mod（仅本副本启用）。
  kick: {
    range: 2.55,
    coneDot: 0.45,
    hitTime: 0.28,
    duration: 0.78,
    cooldown: 1.05,
    downTime: 8,
    risingTime: 1.4,
    shove: 0.55,
  },

  core: {
    pickupRadius: 1.55,
  },

  beacon: {
    radius: 2.4,
  },

  zipline: {
    mountRadius: 2.6,      // 玩家中心到滑索起点的最大挂载距离（m）
  },

  camera: {
    fov: 62,
    distance: 6.8,
    minDistance: 4.0,
    maxDistance: 13,
    pitch: 0.32,
    firstPersonPitch: 0.02,   // 第一人称初始俯仰（0 = 平视）
    // 第一人称俯仰范围：±89.9°。往下到 89.9° 就能看脚底，往上到 89.9° 就是朝天。
    // 不能给到 ±179°：单轴俯仰一旦越过 ±90° 就会翻过去，看到颠倒的世界。
    firstPersonMinPitch: -1.569,
    firstPersonMaxPitch: 1.569,
    // 鼠标灵敏度（弧度/像素）。视角与鼠标 1:1 直连，没有加速度也没有惯性。
    lookSensitivityX: 0.0025,
    lookSensitivityY: 0.002,
    minPitch: 0.08,
    maxPitch: 1.05,
    height: 1.5,
    followLag: 2.6,
    zoomSpeed: 0.0016,
  },

  demo: {
    cameraDistance: 7.9,
    cameraPitch: 0.34,
    returnToMenuDelay: 4.5,
  },

  world: {
    fallLimit: -16,
    coreTotal: 5,
  },
};
