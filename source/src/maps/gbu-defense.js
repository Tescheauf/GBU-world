/**
 * GBU 大湾区大学 · 殉葬（第二关）
 *
 * 校园是四边没有地面的孤岛。5 把钥匙中只有金色能开算力机房；玩家是学生，
 * 要在销毁台撑过 60 秒，再把金钥匙带进虚空。
 */

import { CAMPUS_CONNECT } from './campus-extra.js';
import { TEACHING_FLOORS, TEACHING_WALLS, TEACHING_STAIRS } from './campus-teaching.js';

export const gbuDefenseMap = {
  id: 'gbu-defense',
  name: 'GBU 大湾区大学 · 殉葬（第二关）',
  goal: 'destroy',
  sky: 'dusk',

  spawn: { x: 96, y: 0, z: 26 },
  spawnHeading: Math.PI / 2,
  fallLimit: -4,

  campusWorld: true,
  island: true,
  keyOutlines: true,
  roar: false,
  keyTest: true,
  flashlight: true,
  flashlightIntensity: 70,
  flashlightDistance: 38,
  cameraFar: 1200,
  fogDensity: 0.0018,
  score: { timeRate: 6 },

  battery: { enabled: false },

  cycle: {
    secondsPerHour: 1,
    startHour: 6,
    duskStart: 18,
    duskSeconds: 1,
    dawnStart: 5,
    dawnSeconds: 1,
    lightsOffSeconds: 1,
  },

  trueKeyIndex: 4,

  cores: [
    { x: -122, y: 0.95, z: -18.5, kind: 'key', variant: 'blue', label: '西塔楼钥匙' },
    { x: -60, y: 5.15, z: 26, kind: 'key', variant: 'blue', label: '西侧二楼教室钥匙' },
    { x: 20, y: 5.15, z: 26, kind: 'key', variant: 'blue', label: '中央二楼教室钥匙' },
    { x: 80, y: 5.15, z: 26, kind: 'key', variant: 'blue', label: '东侧二楼教室钥匙' },
    { x: 45, y: 5.15, z: 40, kind: 'key', variant: 'gold', label: '教学楼二楼金钥匙' },
  ],

  exit: {
    x: 128,
    y: 0,
    z: 26,
    w: 4,
    d: 4,
    label: '算力机房门',
  },

  slabs: [...CAMPUS_CONNECT, ...TEACHING_FLOORS, ...TEACHING_STAIRS],

  walls: [
    ...TEACHING_WALLS,
    // Three open-front classrooms on the 2F decks.
    { x: -60, y: 4.2, z: 23.2, w: 12, d: 0.2, h: 2.8, style: 'wall' },
    { x: -66, y: 4.2, z: 26, w: 0.2, d: 6, h: 2.8, style: 'wall' },
    { x: -54, y: 4.2, z: 26, w: 0.2, d: 6, h: 2.8, style: 'wall' },
    { x: 16.25, y: 4.2, z: 23.2, w: 4.5, d: 0.2, h: 2.8, style: 'wall' },
    { x: 23.75, y: 4.2, z: 23.2, w: 4.5, d: 0.2, h: 2.8, style: 'wall' },
    { x: 14, y: 4.2, z: 26, w: 0.2, d: 6, h: 2.8, style: 'wall' },
    { x: 26, y: 4.2, z: 26, w: 0.2, d: 6, h: 2.8, style: 'wall' },
    { x: 80, y: 4.2, z: 23.2, w: 12, d: 0.2, h: 2.8, style: 'wall' },
    { x: 74, y: 4.2, z: 26, w: 0.2, d: 6, h: 2.8, style: 'wall' },
    { x: 86, y: 4.2, z: 26, w: 0.2, d: 6, h: 2.8, style: 'wall' },
  ],

  terminals: [
    { x: -99, z: 26, label: '西塔楼销毁台' },
    { x: -60, z: 26, label: '西教学区销毁台' },
    { x: 40, z: 26, label: '中央广场销毁台' },
    { x: 80, z: 26, label: '东教学区销毁台' },
    { x: 110, z: -18, label: '宿舍区销毁台' },
  ],

  void: { fallY: -4, label: '虚空' },

  teacher: { x: 114, z: 26, name: '潘老师', heading: -Math.PI / 2 },
  teacherConsole: { x: 114, z: 26, r: 2.5 },
  robot: { x: 102, z: 26, name: '总部机器人' },
  ghost: { x: -50, z: 26, baseSpeed: 3.2, name: '白衣鬼' },
  fiveNightsHumanoid: true,

  defense: {
    destroySeconds: 60,
    checkpointSeconds: 10,
    stall: { initialFreeze: 2.4, freeze: 2.2, cooldown: 6.5, charges: 2, range: 17 },
    assist: { freeze: 3.4 },
    threat: { runAt: 10, addOneAt: 20, addTwoAt: 40, explodeAt: 50, rainAt: 60 },
    selfDestruct: { radius: 3, delay: 3, knockback: 8.5, lift: 4.8, minis: 2 },
    kick: { downSeconds: 4 },
    parTime: 90,
    bestKey: 'gbu-defense-best',
  },

  items: [
    { type: 'emp', x: 70, z: 26 },
    { type: 'dash', x: 38, z: 26 },
    { type: 'repair', x: -20, z: 28 },
    { type: 'emp', x: 104, z: -18 },
    { type: 'dash', x: 69, z: 19 },
    { type: 'repair', x: 128, z: 38 },
  ],

  story: {
    intro: [
      { at: 0.6, text: '潘老师：机器人来了，我拖住它！' },
      { at: 3.4, text: '潘老师：找到金钥匙，送进销毁台，撑 60 秒！' },
      { at: 6.8, text: '潘老师：销毁后从校园边上跳下去——别让它们把钥匙带走。' },
    ],
  },

  menu: {
    eyebrow: 'Five Nights · GBU · 第二关',
    title: '五夜机器人：殉葬',
    tagline: '你是大湾区大学的学生。总部机器人已经冲进校园，目标是算力机房的 5 把钥匙；只有金色那把能开门。潘老师用控制台拖住它——你必须在 60 秒销毁结束前保住金钥匙，然后跳入虚空。',
    objective: '拿金钥匙 → 到销毁台按住 E 60 秒 → 从校园任意一边跳入虚空',
  },

  end: {
    eyebrow: 'Five Nights · GBU · 第二关',
    winTitle: '与钥匙一同沉入虚空',
    winText: '销毁台吞掉了金钥匙。你从校园边缘跳下，机器人再也拿不到它。',
    failTitle: '算力机房失守',
    failText: '机器人用正确钥匙打开了算力机房的门。你没能拖住它。',
    failCaughtTitle: '被机器人抓住',
    failCaughtText: '机器人把你踢倒，钥匙被夺走了。',
  },

  hud: { coresLabel: '钥匙（金色=正确）' },

  lights: [
    { x: 114, y: 3.0, z: 26, color: 0xffd6a0, intensity: 18, distance: 20 },
    { x: 128, y: 3.0, z: 26, color: 0xffb070, intensity: 18, distance: 22 },
    { x: 104, y: 3.0, z: -25, color: 0xffd37a, intensity: 12, distance: 16 },
    { x: 69, y: 3.0, z: 19.5, color: 0xffd37a, intensity: 12, distance: 16 },
    { x: -21, y: 3.0, z: 24.5, color: 0xffd37a, intensity: 12, distance: 16 },
    { x: -77, y: 3.0, z: 14.5, color: 0xffd37a, intensity: 12, distance: 16 },
    { x: -122, y: 3.0, z: -18.5, color: 0xffd37a, intensity: 12, distance: 16 },
  ],

  students: [
    { x: -60, z: 31, name: '堵门学生 01', spawnAtHome: true },
    { x: 80, z: 31, name: '堵门学生 02', spawnAtHome: true },
    { x: 108, z: 33, name: '学生 03' },
    { x: 104, z: 18, name: '学生 04' },
  ],
  sentries: [],
  ziplines: [],
  shards: [],
  props: [],

  objective: {
    initial: '拿金钥匙 → 销毁台按住 E 60 秒 → 从校园任意一边跳入虚空',
    unlocked: '金钥匙已销毁——跳入虚空',
  },
};
