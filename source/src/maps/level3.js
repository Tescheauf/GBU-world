/**
 * 第三关（示例）
 *
 * 由 tools/svg2map.mjs 从 level3-sample.svg 生成（2026-10-30 00:26）。
 * 重新生成：node .tools/svg2map.mjs <你的.svg> src/maps/level3.js --id=level3 --name="第三关（示例）"
 */

export const level3Map = {
  id: "level3",
  name: "第三关（示例）",
  goal: "escape",
  sky: "day",
  spawn: {
    x: 5,
    y: 0,
    z: 24
  },
  spawnHeading: 0,
  fallLimit: -20,
  slabs: [
    {
      x: 20,
      top: 0,
      z: 15,
      w: 40,
      d: 30,
      style: "grass"
    },
    {
      x: 29,
      top: 0.6,
      z: 23,
      w: 6,
      d: 6,
      style: "platform"
    },
    {
      x: 20.5,
      top: 6.8,
      z: 13.5,
      w: 3,
      d: 3,
      style: "platform"
    }
  ],
  walls: [
    {
      x: 7.5,
      y: 3.1,
      z: 8,
      w: 7,
      h: 0.3,
      d: 8,
      style: "floor"
    },
    {
      x: 7,
      y: 0,
      z: 4.15,
      w: 6,
      h: 3.1,
      d: 0.3,
      style: "wall"
    },
    {
      x: 7,
      y: 0,
      z: 11.85,
      w: 6,
      h: 3.1,
      d: 0.3,
      style: "wall"
    },
    {
      x: 4.15,
      y: 0,
      z: 7.85,
      w: 0.3,
      h: 3.1,
      d: 7.7,
      style: "wall"
    },
    {
      x: 10.85,
      y: 0,
      z: 5,
      w: 0.3,
      h: 3.1,
      d: 2,
      style: "wall"
    },
    {
      x: 10.85,
      y: 0,
      z: 9.85,
      w: 0.3,
      h: 3.1,
      d: 3.7,
      style: "wall"
    },
    {
      x: 15.65,
      y: 0,
      z: 7,
      w: 0.7,
      h: 0.43,
      d: 2,
      style: "step"
    },
    {
      x: 14.95,
      y: 0,
      z: 7,
      w: 0.7,
      h: 0.85,
      d: 2,
      style: "step"
    },
    {
      x: 14.25,
      y: 0,
      z: 7,
      w: 0.7,
      h: 1.27,
      d: 2,
      style: "step"
    },
    {
      x: 13.55,
      y: 0,
      z: 7,
      w: 0.7,
      h: 1.7,
      d: 2,
      style: "step"
    },
    {
      x: 12.85,
      y: 0,
      z: 7,
      w: 0.7,
      h: 2.13,
      d: 2,
      style: "step"
    },
    {
      x: 12.15,
      y: 0,
      z: 7,
      w: 0.7,
      h: 2.55,
      d: 2,
      style: "step"
    },
    {
      x: 11.45,
      y: 0,
      z: 7,
      w: 0.7,
      h: 2.98,
      d: 2,
      style: "step"
    },
    {
      x: 10.75,
      y: 0,
      z: 7,
      w: 0.7,
      h: 3.4,
      d: 2,
      style: "step"
    }
  ],
  cores: [
    {
      x: 7,
      y: 4.35,
      z: 8,
      kind: "key",
      label: "core:key:4.35 卡片"
    },
    {
      x: 29,
      y: 1.55,
      z: 23,
      kind: "key",
      label: "core:key:1.55 卡片"
    },
    {
      x: 33,
      y: 0.95,
      z: 10,
      kind: "key",
      label: "core:key:0.95 卡片"
    }
  ],
  sentries: [],
  ziplines: [
    {
      a: {
        x: 20.5,
        y: 6.8,
        z: 13.5
      },
      b: {
        x: 29,
        y: 0.7,
        z: 23
      },
      speed: 10,
      sag: 0.4,
      label: "zipline:10:6.8:0.7 滑索"
    }
  ],
  exit: {
    x: 20,
    y: 0,
    z: 1,
    w: 8,
    d: 2,
    requires: 3,
    label: "北门"
  },
  lights: [
    {
      x: 7,
      y: 22,
      z: 8,
      color: 16770760,
      intensity: 12,
      distance: 20
    },
    {
      x: 29,
      y: 22,
      z: 23,
      color: 16770760,
      intensity: 12,
      distance: 20
    }
  ],
  shards: [],
  props: [
    {
      type: "tree",
      x: 36,
      y: 0,
      z: 4,
      scale: 1.1
    },
    {
      type: "tree",
      x: 2,
      y: 0,
      z: 2,
      scale: 1.1
    }
  ],
  objective: {
    initial: "找到 3 张门禁卡，然后从出口离开",
    unlocked: "出口已解锁 —— 快跑！"
  }
};
