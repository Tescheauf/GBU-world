/**
 * 开发用坐标拾取器（只在 `?dev=1` 时启用，不影响正常游玩）。
 *
 * 用途：在游戏里走到要改的位置，准星对准地面/墙面，屏幕上直接显示
 *   命中点坐标、命中的是哪个方块、以及可以直接粘进地图文件的代码行。
 *
 * 操作：F2 显示/隐藏，C 复制坐标点，V 复制命中方块的完整字段。
 *
 * 为什么要它：地图是纯数据（`src/maps/<id>.js`），改图的最小单位就是一行
 * `{ x, top, z, w, d, style }`。有了这个拾取器，你就可以“站到位置 → 按 C →
 * 把那一行发给我”，不用口述“差不多的位置”。
 */

import * as THREE from 'three';

const r2 = (n) => Math.round(n * 100) / 100;
const fmt = (n) => r2(n).toFixed(2);
const EPS = 0.01;

function sameBox(min, max, b) {
  return Math.abs(min.x - b.min.x) < EPS && Math.abs(min.y - b.min.y) < EPS && Math.abs(min.z - b.min.z) < EPS
    && Math.abs(max.x - b.max.x) < EPS && Math.abs(max.y - b.max.y) < EPS && Math.abs(max.z - b.max.z) < EPS;
}

/** 从地图数据里找回命中盒子的原始字段（slab 或 wall）。 */
function matchSource(map, min, max) {
  if (!map) return null;
  for (const slab of map.slabs ?? []) {
    const halfW = slab.w / 2;
    const halfD = slab.d / 2;
    const bmin = new THREE.Vector3(slab.x - halfW, slab.top - 3, slab.z - halfD);
    const bmax = new THREE.Vector3(slab.x + halfW, slab.top, slab.z + halfD);
    if (sameBox(min, max, { min: bmin, max: bmax })) return { kind: 'slab', data: slab };
  }
  for (const box of map.walls ?? []) {
    const bmin = new THREE.Vector3(box.x - box.w / 2, box.y, box.z - box.d / 2);
    const bmax = new THREE.Vector3(box.x + box.w / 2, box.y + box.h, box.z + box.d / 2);
    if (sameBox(min, max, { min: bmin, max: bmax })) return { kind: 'wall', data: box };
  }
  return null;
}

function snippetFor(hit, source) {
  if (!source) return `{ x: ${fmt(hit.x)}, y: ${fmt(hit.y)}, z: ${fmt(hit.z)} },`;
  const d = source.data;
  if (source.kind === 'slab') {
    return `{ x: ${fmt(d.x)}, top: ${fmt(d.top)}, z: ${fmt(d.z)}, w: ${fmt(d.w)}, d: ${fmt(d.d)}, style: '${d.style ?? 'platform'}' },`;
  }
  return `{ x: ${fmt(d.x)}, y: ${fmt(d.y)}, z: ${fmt(d.z)}, w: ${fmt(d.w)}, h: ${fmt(d.h)}, d: ${fmt(d.d)}, style: '${d.style ?? 'wall'}' },`;
}

export function createDevPicker({ camera, world }) {
  const overlay = document.createElement('div');
  overlay.id = 'devpick';
  overlay.style.cssText = [
    'position:fixed', 'left:12px', 'top:76px', 'z-index:9999',
    'font:12px/1.5 ui-monospace,Consolas,monospace', 'color:#eaf6ff',
    'background:rgba(6,14,24,.86)', 'border:1px solid rgba(120,220,255,.45)',
    'border-radius:8px', 'padding:10px 12px', 'white-space:pre', 'pointer-events:none',
    'max-width:min(560px,60vw)',
  ].join(';');
  document.body.appendChild(overlay);

  let visible = true;
  let lastSnippet = '';
  let lastLabel = '';

  const ray = new THREE.Raycaster();
  const center = new THREE.Vector2(0, 0);
  const tmpBox = new THREE.Box3();
  const hit = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;top:-1000px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok ? 'copied' : 'console';
      } catch {
        return 'console';
      }
    }
  };

  window.addEventListener('keydown', async (event) => {
    if (event.code === 'F2') {
      visible = !visible;
      overlay.style.display = visible ? 'block' : 'none';
      event.preventDefault();
      return;
    }
    if (!visible) return;
    if (event.code === 'KeyC' && lastSnippet) {
      const how = await copy(lastLabel + '\n' + lastSnippet);
      if (how === 'console') console.log('[devpick]', lastLabel, lastSnippet);
    }
    if (event.code === 'KeyV' && lastSnippet) {
      const how = await copy(lastSnippet);
      if (how === 'console') console.log('[devpick]', lastSnippet);
    }
  });

  function update() {
    if (!visible) return;
    ray.setFromCamera(center, camera);
    let best = null;
    for (const solid of world.solids) {
      tmpBox.min.copy(solid.min);
      tmpBox.max.copy(solid.max);
      const point = ray.ray.intersectBox(tmpBox, tmp);
      if (!point) continue;
      const dist = point.distanceTo(camera.position);
      if (!best || dist < best.dist) best = { dist, point: point.clone(), solid };
    }

    if (!best) {
      overlay.textContent = 'DEV 坐标拾取（F2 隐藏）\n准星没打到东西 —— 把视线对准地面或墙';
      lastSnippet = '';
      return;
    }

    hit.copy(best.point);
    const source = matchSource(world.map, best.solid.min, best.solid.max);
    const label = source
      ? `命中：${source.kind} [${source.data.style ?? '?'}]  ${(best.dist).toFixed(1)} m`
      : `命中：未匹配到地图字段（可能是道具/地标）  ${best.dist.toFixed(1)} m`;
    const snippet = snippetFor(hit, source);
    lastLabel = label;
    lastSnippet = snippet;

    overlay.textContent = [
      'DEV 坐标拾取  [F2 隐藏]',
      label,
      `点坐标  x=${fmt(hit.x)}  y=${fmt(hit.y)}  z=${fmt(hit.z)}`,
      '',
      snippet,
      '',
      '[C] 复制（带说明）   [V] 只复制这一行',
    ].join('\n');
  }

  return { enabled: true, update, get lastSnippet() { return lastSnippet; } };
}
