/**
 * GBU 大湾区大学 · 算力窃取（正式版）
 *
 * 视觉/碰撞来自 campus-world.js（模型相对坐标的校园重建），玩法契约与
 * `gbu` 测试图完全一致：长啸、5 把候选钥匙 1 把真钥匙、实体门 + 门前试锁、
 * 昼夜/手电、踢人散架。
 */

import { CAMPUS_CONNECT } from './campus-extra.js';
import { TEACHING_FLOORS, TEACHING_WALLS, TEACHING_STAIRS } from './campus-teaching.js';

const KEYS = [
  { x: -122, y: 0.95, z: -18.5, label: '西塔楼' },
  { x: -77, y: 0.95, z: 14.5, label: '西教学楼' },
  { x: -21, y: 0.95, z: 24.5, label: '月牙楼' },
  { x: 69, y: 0.95, z: 19.5, label: '东教学楼' },
  { x: 104, y: 0.95, z: -25, label: '宿舍区' },
];

// East end of the front promenade: a solid gate wall across the walk, with the
// 6×6 test pad on its west (approach) side. The player starts at the west end.
const gateWalls = [
  { x: 134, y: 0, z: 26, w: 1.6, h: 8, d: 18, style: 'wall' },
  { x: 134, y: 0, z: 17, w: 2.4, h: 9, d: 2.4, style: 'pillar' },
  { x: 134, y: 0, z: 35, w: 2.4, h: 9, d: 2.4, style: 'pillar' },
  { x: 134, y: 8, z: 26, w: 3.2, h: 1.2, d: 20, style: 'pillar' },
];

export const gbuCampusMap = {
  id: 'gbu-campus',
  name: 'GBU 大湾区大学 · 算力中心（正式版）',
  goal: 'escape',
  sky: 'day',

  // campus-layout: model front is +Z; start west, gate east.
  spawn: { x: -129, y: 0, z: 26 },
  spawnHeading: Math.PI / 2,
  fallLimit: -20,

  campusWorld: true,
  studentDrain: true,
  fiveNightsHumanoid: true,
  fiveNightsAlways: true,
  ghost: { x: -80, z: 26, baseSpeed: 3.2, chaseRange: 18, name: '白衣鬼' },
  roar: true,
  keyTest: true,
  flashlight: true,
  flashlightIntensity: 90,
  flashlightDistance: 48,
  cameraFar: 1200,
  fogDensity: 0.0015,
  score: { timeRate: 1.0 },

  battery: {
    baseDrain: 0.09,
    sprintDrain: 0.15,
    flashlightDrain: 0.09,
  },

  cycle: {
    // 1 现实秒 = 1 游戏小时：06:00–18:00 白天（12 s），18:00–06:00 夜晚（12 s）。
    secondsPerHour: 1,
    startHour: 6,
    duskStart: 18,
    duskSeconds: 1,
    dawnStart: 5,
    dawnSeconds: 1,
    lightsOffSeconds: 1,
  },

  menu: {
    eyebrow: 'Five Nights · GBU · 第一关',
    title: '五夜机器人：算力窃取',
    tagline: '机器人总部侦测到大湾区大学的算力中心；5 把候选钥匙藏在校园各处，只有 1 把能开算力机房门。长啸可以引发共振，让范围内的钥匙短暂显形；Q 可以踢倒学生。',
    objective: '从校园西端出发，找到 5 把候选钥匙，到东端算力门逐把试锁',
  },

  end: {
    eyebrow: 'Five Nights · GBU · 第一关',
    winTitle: '算力到手',
    winText: '大门接受了这把钥匙。总部收到了你回传的算力坐标。下一关，视角切回大湾区大学学生——在机器人把钥匙送进机房前销毁它。',
    failTitle: '机体断电',
    failText: '电池耗尽，算力中心仍然锁着。',
  },

  hud: { coresLabel: '候选钥匙' },

  // No sparse test geometry: the campus reconstruction supplies the ground and
  // buildings; world.js still owns the gate boxes, cores, exit and lights.
  slabs: [...CAMPUS_CONNECT, ...TEACHING_FLOORS, ...TEACHING_STAIRS],
  walls: [...TEACHING_WALLS, ...gateWalls],

  cores: KEYS,

  exit: {
    x: 128,
    y: 0,
    z: 26,
    w: 6,
    d: 6,
    requires: 1,
    label: '算力机房大门',
  },

  // Pooled warm points keep the paths readable at night; the campus module is
  // built in day mode and does not add its own night lights.
  lights: [
    { x: 38, y: 3.2, z: 39, color: 0xffd9a0, intensity: 14, distance: 18 },
    { x: -20, y: 3.2, z: 28, color: 0xffd9a0, intensity: 12, distance: 16 },
    { x: -77, y: 3.2, z: 24, color: 0xffd9a0, intensity: 12, distance: 16 },
    { x: 69, y: 3.2, z: 26, color: 0xffd9a0, intensity: 12, distance: 16 },
    { x: 107, y: 3.2, z: 26, color: 0xffd9a0, intensity: 12, distance: 16 },
    { x: 104, y: 3.2, z: -18, color: 0xffd9a0, intensity: 12, distance: 16 },
    { x: 128, y: 3.2, z: 26, color: 0xbfe0ff, intensity: 16, distance: 18 },
  ],

  students: [
    { x: 38, z: 39, name: '学生 01' },
    { x: -20, z: 28, name: '学生 02' },
    { x: -77, z: 23, name: '学生 03' },
    { x: 69, z: 26, name: '学生 04' },
    { x: 104, z: -18, name: '学生 05' },
    { x: 128, z: 20, name: '学生 06' },
  ],

  sentries: [],
  ziplines: [],
  shards: [],

  objective: {
    initial: '找 5 把钥匙，到东端算力门试锁 · Q 踢学生',
    unlocked: '齿纹吻合——算力机房大门开启',
  },
};
