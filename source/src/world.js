/**
 * Core Run — the world.
 *
 * Everything here is generated in code: no model, texture or audio files are
 * loaded from outside the submitted folder. The level is a small "sky vault":
 * a hub platform with a beacon, two side platforms and one high platform,
 * linked by bridges and stairs.
 *
 * The module returns a plain data/entity object that the game loop drives:
 *   solids   — axis-aligned boxes used for player collision
 *   cores    — five collectible power cores
 *   sentries — patrolling hazards
 *   beacon   — the return point that wins the run
 */

import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createStalker } from './stalker.js';

/* ------------------------------------------------------------- helpers */

const rand = (min, max) => min + Math.random() * (max - min);

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeSoftTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeSkyTexture(tone = 'dusk') {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 512, 0, 0);
  const stops = tone === 'day'
    ? [[0.0, '#e8f4ff'], [0.3, '#c6e2ff'], [0.55, '#9ccbf7'], [0.78, '#77b0ea'], [1.0, '#5a97dd']]
    : [
      [0.0, '#f0a267'], [0.12, '#d97f6b'], [0.3, '#8a4f72'], [0.52, '#3d2a5c'], [0.75, '#161a3c'], [1.0, '#080b20'],
    ];
  for (const [stop, color] of stops) grad.addColorStop(stop, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Jittered low-poly rock, used for platform undersides and scenery. */
function makeRockGeometry(radius, detail = 1, jitter = 0.22) {
  const geometry = new THREE.IcosahedronGeometry(radius, detail);
  const position = geometry.attributes.position;
  const vertex = new THREE.Vector3();
  const seen = new Map();
  for (let i = 0; i < position.count; i += 1) {
    vertex.fromBufferAttribute(position, i);
    // Weld duplicates so shared corners move together and stay watertight.
    const key = `${vertex.x.toFixed(3)}|${vertex.y.toFixed(3)}|${vertex.z.toFixed(3)}`;
    let offset = seen.get(key);
    if (!offset) {
      offset = new THREE.Vector3(rand(-jitter, jitter), rand(-jitter, jitter), rand(-jitter, jitter)).multiplyScalar(radius);
      seen.set(key, offset);
    }
    position.setXYZ(i, vertex.x + offset.x, vertex.y + offset.y, vertex.z + offset.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Push vertices around a little so primitives look hand-cut rather than CAD. */
function jitterGeometry(geometry, amount) {
  const position = geometry.attributes.position;
  const vertex = new THREE.Vector3();
  const seen = new Map();
  for (let i = 0; i < position.count; i += 1) {
    vertex.fromBufferAttribute(position, i);
    const key = `${vertex.x.toFixed(2)}|${vertex.y.toFixed(2)}|${vertex.z.toFixed(2)}`;
    let offset = seen.get(key);
    if (!offset) {
      offset = new THREE.Vector3(rand(-amount, amount), rand(-amount, amount), rand(-amount, amount));
      seen.set(key, offset);
    }
    position.setXYZ(i, vertex.x + offset.x, vertex.y + offset.y, vertex.z + offset.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/* --------------------------------------------------------- level layout */

// Map data lives in src/maps/*.js. This module only turns that data into
// geometry + collision boxes. See 地图制作要求.md for the data contract.

/* ---------------------------------------------------------------- world */

export function createWorld(scene, map) {
  if (!map) throw new Error('createWorld(scene, map) needs a map definition (see src/maps/index.js)');
  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);

  const solids = [];
  const glowTexture = makeGlowTexture();
  const softTexture = makeSoftTexture();

  const materials = {
    top: new THREE.MeshStandardMaterial({ color: 0x6f7a95, roughness: 0.86, metalness: 0.08, flatShading: true }),
    panel: new THREE.MeshStandardMaterial({ color: 0x515b73, roughness: 0.9, metalness: 0.06, flatShading: true }),
    rock: new THREE.MeshStandardMaterial({ color: 0x5c6683, roughness: 0.94, metalness: 0.05, flatShading: true }),
    rockDark: new THREE.MeshStandardMaterial({ color: 0x3d465f, roughness: 0.98, metalness: 0.02, flatShading: true }),
    trim: new THREE.MeshStandardMaterial({
      color: 0x0b2733,
      emissive: 0x3fe6ff,
      emissiveIntensity: 1.6,
      roughness: 0.35,
      metalness: 0.2,
      flatShading: true,
    }),
    trimWarm: new THREE.MeshStandardMaterial({
      color: 0x2a1d10,
      emissive: 0xffa94d,
      emissiveIntensity: 1.35,
      roughness: 0.4,
      metalness: 0.2,
      flatShading: true,
    }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2b3242, roughness: 0.42, metalness: 0.85, flatShading: true }),
    coreCrystal: new THREE.MeshStandardMaterial({
      color: 0x1ba8d8,
      emissive: 0x37e8ff,
      emissiveIntensity: 2.4,
      roughness: 0.15,
      metalness: 0.1,
      flatShading: true,
    }),
    beaconDim: new THREE.MeshStandardMaterial({
      color: 0x123a4a,
      emissive: 0x1f7f96,
      emissiveIntensity: 0.55,
      roughness: 0.4,
      metalness: 0.3,
    }),
    beaconHot: new THREE.MeshStandardMaterial({
      color: 0x1a4c5c,
      emissive: 0x6ff2ff,
      emissiveIntensity: 2.6,
      roughness: 0.3,
      metalness: 0.3,
    }),
    shard: new THREE.MeshStandardMaterial({
      color: 0x6d4fa8,
      emissive: 0x9b7bff,
      emissiveIntensity: 1.2,
      roughness: 0.3,
      metalness: 0.1,
      flatShading: true,
    }),

    /* ---- surfaces added with the map system (see 地图制作要求.md) ---- */
    grass: new THREE.MeshStandardMaterial({ color: 0x2f6b3f, roughness: 0.98, metalness: 0.0, flatShading: true }),
    track: new THREE.MeshStandardMaterial({ color: 0x8a3b3b, roughness: 0.94, metalness: 0.02, flatShading: true }),
    road: new THREE.MeshStandardMaterial({ color: 0x3b3f47, roughness: 0.95, metalness: 0.02, flatShading: true }),
    roof: new THREE.MeshStandardMaterial({ color: 0x6d7482, roughness: 0.9, metalness: 0.05, flatShading: true }),
    floor: new THREE.MeshStandardMaterial({ color: 0x9a938a, roughness: 0.88, metalness: 0.04, flatShading: true }),
    wood: new THREE.MeshStandardMaterial({ color: 0xa97a4f, roughness: 0.82, metalness: 0.02, flatShading: true }),
    wall: new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.92, metalness: 0.02, flatShading: true }),
    classroom: new THREE.MeshStandardMaterial({ color: 0x6f9bc8, roughness: 0.9, metalness: 0.02, flatShading: true }),
    pillar: new THREE.MeshStandardMaterial({ color: 0xc3c8d2, roughness: 0.85, metalness: 0.05, flatShading: true }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x9fd8ff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.15,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
    rail: new THREE.MeshStandardMaterial({ color: 0x8fa3b8, roughness: 0.45, metalness: 0.6, flatShading: true }),
    desk: new THREE.MeshStandardMaterial({ color: 0x9c7748, roughness: 0.85, metalness: 0.02, flatShading: true }),
    board: new THREE.MeshStandardMaterial({ color: 0x22453a, roughness: 0.9, metalness: 0.02, flatShading: true }),
    cable: new THREE.MeshBasicMaterial({ color: 0xe8f4ff, toneMapped: false }),
  };

  /* ------------------------------------------------------------- sky/light */

  // Sky tone is per-map: the vault is dusk/night, the school campus is daylight.
  const skyTone = map.sky ?? 'dusk';
  const isDay = skyTone === 'day';

  // The sky sphere used to be a fixed 400 m. That is fine for the 100 m campus
  // maps but leaves a 2 km map (GBU) outside its own sky. Scale every celestial
  // layer by the map's horizontal extent, and keep the old numbers exactly for
  // maps that fit inside the old sphere.
  let extentRadius = 0;
  for (const slab of map.slabs ?? []) {
    extentRadius = Math.max(extentRadius, Math.hypot(Math.abs(slab.x) + slab.w / 2, Math.abs(slab.z) + slab.d / 2));
  }
  for (const wall of map.walls ?? []) {
    extentRadius = Math.max(extentRadius, Math.hypot(Math.abs(wall.x) + wall.w / 2, Math.abs(wall.z) + wall.d / 2));
  }
  const skyRadius = Math.max(400, extentRadius * 1.35);
  const skyScale = skyRadius / 400;

  /* ---------------------------------------------------------- 昼夜循环
   * 只有声明了 map.cycle 的关卡才跑（目前只有第 2 关《颤栗森林》）。
   * 时间尺度：cycle.secondsPerHour 个现实秒 = 1 个游戏小时（现在是 1 秒 = 1 小时）。
   * 天黑：duskStart 起 duskSeconds 秒内变暗，室内灯同步亮起。
   * 天亮：dawnStart 起 dawnSeconds 秒内变亮，室内灯在头 lightsOffSeconds 秒内关掉。
   */
  const cycle = map.cycle ?? null;
  const DAY_BASE = { hemi: 1.5, ambient: 0.55, key: 2.6, fill: 1.0 };
  const NIGHT_BASE = { hemi: 0.46, ambient: 0.2, key: 0.8, fill: 0.25 };
  const SKY_DAY = new THREE.Color(0xffffff);
  const SKY_NIGHT = new THREE.Color(0x2b3550);
  const FOG_DAY = new THREE.Color(0x7a5068);
  const FOG_NIGHT = new THREE.Color(0x0f1726);
  let nightAmount = 0;
  let lightsAmount = 0;
  let difficultySpeed = 1;
  let forcedHour = null;
  let currentHour = cycle ? (cycle.startHour ?? 8) : 0;
  let nightIndex = 0;
  let wasNight = false;
  // 1 现实秒 = hoursPerSecond 个游戏小时（secondsPerHour 是「多少现实秒 = 1 游戏小时」）
  const hoursPerSecond = cycle ? 1 / (cycle.secondsPerHour ?? 1) : 1;

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(skyRadius, 32, 20),
    new THREE.MeshBasicMaterial({ map: makeSkyTexture(skyTone), side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }),
  );

  root.add(sky);

  const starPositions = new Float32Array(1200 * 3);
  for (let i = 0; i < 1200; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(rand(0.1, 1));
    const r = rand(240, 340) * skyScale;
    starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPositions[i * 3 + 1] = Math.cos(phi) * r;
    starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, color: 0xd8ecff, transparent: true, opacity: 0.85, fog: false }),
  );
  stars.visible = cycle ? false : !isDay;
  root.add(stars);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(16 * skyScale, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffeedd, fog: false, toneMapped: false }),
  );
  moon.position.set(-120, 78, -210).multiplyScalar(skyScale);
  moon.visible = cycle ? false : !isDay;
  root.add(moon);

  const moonGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture, color: 0xffd9b8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  moonGlow.scale.setScalar(150 * skyScale);
  moonGlow.position.copy(moon.position);
  moonGlow.visible = cycle ? false : !isDay;
  root.add(moonGlow);

  const hemi = new THREE.HemisphereLight(isDay ? 0xdcecff : 0xa9c4ff, isDay ? 0x8a9a7a : 0x4a3550, isDay ? 1.5 : 1.05);
  root.add(hemi);

  const ambient = new THREE.AmbientLight(isDay ? 0xbfd4ec : 0x6b7cb0, isDay ? 0.55 : 0.3);
  root.add(ambient);

  const keyLight = new THREE.DirectionalLight(isDay ? 0xfff4e0 : 0xffd9b8, isDay ? 2.6 : 2.2);
  keyLight.position.set(34, 52, 26);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -46;
  keyLight.shadow.camera.right = 46;
  keyLight.shadow.camera.top = 46;
  keyLight.shadow.camera.bottom = -46;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 160;
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.normalBias = 0.03;
  root.add(keyLight);
  root.add(keyLight.target);

  const fillLight = new THREE.DirectionalLight(0x8fb0ff, 1.0);
  fillLight.position.set(-40, 18, -30);
  root.add(fillLight);

  /* ------------------------------------------------------------- platforms */

  function addSolids(slab) {
    const halfW = slab.w / 2;
    const halfD = slab.d / 2;
    // Interior floors use a thin structural slab so the storey below has
    // usable headroom; outdoor platforms keep the original deep base.
    const thickness = slab.thickness ?? 3;
    const bottom = slab.top - thickness;
    solids.push({
      min: new THREE.Vector3(slab.x - halfW, bottom, slab.z - halfD),
      max: new THREE.Vector3(slab.x + halfW, slab.top, slab.z + halfD),
    });
  }

  // Thin surfaces: no rock base under them, thin slab, no glowing edge strips.
  // Used for indoor floors, roofs, roads, grass and steps.
  const THIN_STYLES = new Set(['step', 'floor', 'roof', 'grass', 'track', 'road', 'wood']);

  /** Wall boxes carry an explicit height, so their collision is exact. */
  function addBoxSolid(box) {
    solids.push({
      min: new THREE.Vector3(box.x - box.w / 2, box.y, box.z - box.d / 2),
      max: new THREE.Vector3(box.x + box.w / 2, box.y + box.h, box.z + box.d / 2),
    });
  }

  function makeWall(box) {
    const style = box.style ?? 'wall';
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(box.w, box.h, box.d),
      materials[style] ?? materials.wall,
    );
    mesh.position.set(box.x, box.y + box.h / 2, box.z);
    mesh.castShadow = style !== 'glass';
    mesh.receiveShadow = true;
    return mesh;
  }

  function makePlatform(slab) {
    const style = slab.style ?? 'platform';
    const group = new THREE.Group();
    const thin = THIN_STYLES.has(style);
    const thickness = slab.thickness ?? (thin ? 0.35 : 0.6);
    const trim = style === 'step' ? materials.trimWarm : materials.trim;

    const top = new THREE.Mesh(new THREE.BoxGeometry(slab.w, thickness, slab.d), materials[style] ?? materials.top);
    top.position.set(slab.x, slab.top - thickness / 2, slab.z);
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    if (!thin) {
      // One tapered rock mass under the slab plus a couple of small boulders.
      // Everything is anchored so its top stays below the walkable surface.
      const small = Math.min(slab.w, slab.d);
      const coneDepth = Math.max(2.4, small * 0.42);
      const coneGeometry = new THREE.CylinderGeometry(small * 0.46, small * 0.12, coneDepth, 9, 2);
      const cone = new THREE.Mesh(jitterGeometry(coneGeometry, small * 0.03), materials.rock);
      cone.position.set(slab.x, slab.top - thickness - coneDepth / 2 + 0.05, slab.z);
      cone.castShadow = true;
      cone.receiveShadow = true;
      group.add(cone);

      const rockCount = slab.style === 'bridge' ? 2 : 3;
      for (let i = 0; i < rockCount; i += 1) {
        const radius = rand(0.55, 1.15) * Math.min(1, small / 10);
        const scale = rand(1.0, 1.5);
        const rock = new THREE.Mesh(makeRockGeometry(radius, 1, 0.3), materials.rockDark);
        rock.scale.set(rand(1.1, 1.6), scale, rand(1.1, 1.6));
        rock.position.set(
          slab.x + rand(-slab.w * 0.3, slab.w * 0.3),
          slab.top - thickness - radius * scale - 0.25,
          slab.z + rand(-slab.d * 0.3, slab.d * 0.3),
        );
        rock.castShadow = true;
        group.add(rock);
      }

      // Glowing edge strips make the walkable surface readable from a distance.
      const inset = 0.06;
      const railY = slab.top - 0.03;
      const strips = [
        { w: slab.w, d: 0.09, x: slab.x, z: slab.z - slab.d / 2 + inset },
        { w: slab.w, d: 0.09, x: slab.x, z: slab.z + slab.d / 2 - inset },
        { w: 0.09, d: slab.d, x: slab.x - slab.w / 2 + inset, z: slab.z },
        { w: 0.09, d: slab.d, x: slab.x + slab.w / 2 - inset, z: slab.z },
      ];
      for (const strip of strips) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(strip.w, 0.06, strip.d), trim);
        bar.position.set(strip.x, railY, strip.z);
        group.add(bar);
      }

      // Inset landing-pad frame: gives the large surfaces some readable detail.
      if (slab.w > 8 && slab.d > 8) {
        const inset = 1.6;
        const frameWidth = 0.12;
        const frameY = slab.top + 0.008;
        const innerW = slab.w - inset * 2;
        const innerD = slab.d - inset * 2;
        const bars = [
          { w: innerW, d: frameWidth, x: slab.x, z: slab.z - innerD / 2 },
          { w: innerW, d: frameWidth, x: slab.x, z: slab.z + innerD / 2 },
          { w: frameWidth, d: innerD, x: slab.x - innerW / 2, z: slab.z },
          { w: frameWidth, d: innerD, x: slab.x + innerW / 2, z: slab.z },
        ];
        for (const bar of bars) {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(bar.w, 0.014, bar.d), materials.panel);
          frame.position.set(bar.x, frameY, bar.z);
          frame.receiveShadow = true;
          group.add(frame);
        }
      } else if (style === 'bridge') {
        // Two cross seams along a walkway.
        for (const offset of [-slab.d * 0.22, slab.d * 0.22]) {
          const seam = new THREE.Mesh(new THREE.BoxGeometry(slab.w, 0.014, 0.1), materials.panel);
          seam.position.set(slab.x, slab.top + 0.008, slab.z + offset);
          group.add(seam);
        }
      }
    } else if (style === 'step') {
      const nose = new THREE.Mesh(new THREE.BoxGeometry(slab.w, 0.04, slab.d), trim);
      nose.position.set(slab.x, slab.top + 0.01, slab.z);
      group.add(nose);
    }

    return group;
  }

  for (const slab of map.slabs ?? []) {
    addSolids(slab);
    root.add(makePlatform(slab));
  }

  for (const box of map.walls ?? []) {
    addBoxSolid(box);
    root.add(makeWall(box));
  }

  // Simple code-generated props (trees, poles). No external models anywhere.
  const defaultCanopy = new THREE.MeshStandardMaterial({ color: 0x3f8a4f, roughness: 0.95, metalness: 0, flatShading: true });
  const defaultTrunk = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.95, metalness: 0, flatShading: true });

  for (const prop of map.props ?? []) {
    if (prop.type !== 'tree') continue;
    const scale = prop.scale ?? 1;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 1.9 * scale, 7), defaultTrunk);
    trunk.position.set(prop.x, prop.y + 0.95 * scale, prop.z);
    trunk.castShadow = true;
    root.add(trunk);

    const canopy = new THREE.Mesh(makeRockGeometry(0.95 * scale, 1, 0.26), defaultCanopy);
    canopy.position.set(prop.x, prop.y + 2.15 * scale, prop.z);
    canopy.scale.set(1, 1.15, 1);
    canopy.castShadow = true;
    root.add(canopy);
  }

  // Interior point lights so rooms are readable instead of pitch black.
  const lamps = [];
  for (const lamp of map.lights ?? []) {
    const light = new THREE.PointLight(lamp.color ?? 0xffffff, lamp.intensity ?? 8, lamp.distance ?? 18, 2);
    light.position.set(lamp.x, lamp.y, lamp.z);
    root.add(light);
    lamps.push({ light, base: lamp.intensity ?? 8 });
  }

  /* ------------------------------------------------------- 昼夜状态机 */
  function cycleState(hour) {
    if (!cycle) return { hour: 0, night: 0, lights: 0 };
    const h = ((hour % 24) + 24) % 24;
    const dusk0 = cycle.duskStart ?? 18;
    const dawn0 = cycle.dawnStart ?? 6;
    // 三个参数都是「现实秒」，先换算成游戏小时再和 hour 比较
    const duskH = (cycle.duskSeconds ?? 2) * hoursPerSecond;
    const dawnH = (cycle.dawnSeconds ?? 5) * hoursPerSecond;
    const offH = (cycle.lightsOffSeconds ?? 3) * hoursPerSecond;
    const dusk1 = dusk0 + duskH;
    const dawn1 = dawn0 + dawnH;

    if (h >= dusk0 && h < dusk1) {            // 黄昏过渡：变暗 + 开灯
      const t = (h - dusk0) / duskH;
      return { hour: h, night: t, lights: t };
    }
    if (h >= dawn0 && h < dawn1) {            // 黎明过渡：变亮 + 关灯
      const t = (h - dawn0) / dawnH;
      const off = Math.min(1, (h - dawn0) / offH);
      return { hour: h, night: 1 - t, lights: 1 - off };
    }
    if (h >= dusk1 || h < dawn0) return { hour: h, night: 1, lights: 1 };  // 夜
    return { hour: h, night: 0, lights: 0 };                              // 昼
  }

  function applyDayNight() {
    const n = nightAmount;
    sky.material.color.copy(SKY_DAY).lerp(SKY_NIGHT, n);
    stars.material.opacity = 0.85 * n;
    stars.visible = n > 0.02;
    moon.visible = n > 0.05;
    moon.material.transparent = true;
    moon.material.opacity = n;
    moonGlow.visible = n > 0.05;
    clouds.visible = n > 0.05;

    hemi.intensity = DAY_BASE.hemi + (NIGHT_BASE.hemi - DAY_BASE.hemi) * n;
    ambient.intensity = DAY_BASE.ambient + (NIGHT_BASE.ambient - DAY_BASE.ambient) * n;
    keyLight.intensity = DAY_BASE.key + (NIGHT_BASE.key - DAY_BASE.key) * n;
    fillLight.intensity = DAY_BASE.fill + (NIGHT_BASE.fill - DAY_BASE.fill) * n;

    const scene = root.parent;
    if (scene?.fog) scene.fog.color.copy(FOG_DAY).lerp(FOG_NIGHT, n);

    for (const lamp of lamps) lamp.light.intensity = lamp.base * lightsAmount;
  }

  /** 由 game.js 每帧调用：elapsed 是游戏内已过秒数（现实秒）。 */
  function updateCycle(elapsedSeconds) {
    if (!cycle) return;
    const start = cycle.startHour ?? 8;
    const hour = forcedHour != null ? forcedHour : start + elapsedSeconds * hoursPerSecond;
    currentHour = hour % 24;
    const state = cycleState(hour);
    if (state.night > 0.55 && !wasNight) nightIndex += 1;
    wasNight = state.night > 0.55;
    nightAmount = state.night;
    lightsAmount = state.lights;
    applyDayNight();
  }

  /* ------------------------------------------------------------- ziplines */

  const ZIP_CHEST = 1.05; // 缆绳位于脚底之上多高

  const ziplines = (map.ziplines ?? []).map((line, index) => {
    const a = new THREE.Vector3(line.a.x, line.a.y, line.a.z);
    const b = new THREE.Vector3(line.b.x, line.b.y, line.b.z);
    const length = a.distanceTo(b);
    const dir = new THREE.Vector3().subVectors(b, a).normalize();
    const speed = line.speed ?? 9;
    const sag = line.sag ?? 0.35;

    const SEG = 26;
    const pts = [];
    for (let i = 0; i <= SEG; i += 1) {
      const t = i / SEG;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y += ZIP_CHEST - Math.sin(Math.PI * t) * sag;
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, SEG, 0.035, 5, false), materials.cable));

    // 起点立柱 + 挂载光圈（玩家看到光圈就知道这里能按 E）
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.9, 8), materials.metal);
    post.position.set(a.x, a.y + 0.95, a.z);
    root.add(post);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 6, 24), materials.trim);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(a.x, a.y + 1.62, a.z);
    root.add(ring);

    return { index, a, b, length, dir, speed, sag, label: line.label ?? '', ring, curve };
  });

  /* ---------------------------------------------------------------- exit */

  let exit = null;
  if (map.exit) {
    const def = map.exit;
    const group = new THREE.Group();

    const padMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(def.w, 0.05, def.d), padMat);
    pad.position.set(def.x, def.y + 0.03, def.z);
    group.add(pad);

    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const beams = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6, 8, 1, true), beaconMat.clone());
        beam.position.set(def.x + sx * (def.w / 2 - 0.3), def.y + 3, def.z + sz * (def.d / 2 - 0.3));
        group.add(beam);
        beams.push(beam);
      }
    }
    root.add(group);

    exit = {
      x: def.x,
      y: def.y,
      z: def.z,
      w: def.w,
      d: def.d,
      requires: def.requires ?? 0,
      label: def.label ?? 'exit',
      group,
      pad,
      beams,
      unlocked: false,
      setUnlocked(value) {
        this.unlocked = value;
        padMat.color.setHex(value ? 0x6dffa8 : 0xffb347);
        for (const beam of beams) beam.material.color.setHex(value ? 0x6dffa8 : 0xffb347);
      },
      contains(pos) {
        return (
          Math.abs(pos.x - def.x) <= def.w / 2 &&
          Math.abs(pos.z - def.z) <= def.d / 2 &&
          pos.y >= def.y - 1.5 &&
          pos.y <= def.y + 3.0
        );
      },
    };
  }

  /* --------------------------------------------------------- scenery bits */

  // Distant floating islands for depth (void maps only — not over a campus).
  for (let i = 0; i < (isDay ? 0 : 16); i += 1) {
    const angle = rand(0, Math.PI * 2);
    const distance = rand(48, 150);
    const radius = rand(4, 13);
    const island = new THREE.Mesh(makeRockGeometry(radius, 1, 0.32), materials.rockDark);
    island.position.set(Math.cos(angle) * distance, rand(-24, 26), Math.sin(angle) * distance);
    island.scale.set(rand(1, 1.7), rand(0.8, 1.6), rand(1, 1.7));
    island.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    root.add(island);

    if (Math.random() > 0.55) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.22, 0), materials.shard);
      shard.position.copy(island.position).add(new THREE.Vector3(0, radius * 1.1, 0));
      shard.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      root.add(shard);
    }
  }

  // Small crystals scattered on the platforms (per-map decoration).
  for (const [x, top, z] of map.shards ?? []) {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(rand(0.22, 0.4), 0), materials.shard);
    shard.position.set(x, top + rand(0.3, 0.5), z);
    shard.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    shard.castShadow = true;
    root.add(shard);
  }

  // Cloud layer far below the vault (void maps only).
  const clouds = new THREE.Group();
  clouds.visible = !isDay;
  const cloudMat = new THREE.MeshBasicMaterial({
    map: softTexture,
    color: 0xd9b9d6,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    fog: false,
  });
  for (let i = 0; i < 18; i += 1) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(rand(50, 130), rand(40, 90)), cloudMat);
    plane.rotation.x = -Math.PI / 2;
    plane.rotation.z = rand(0, Math.PI);
    plane.position.set(rand(-150, 150), rand(-34, -18), rand(-150, 150));
    clouds.add(plane);
  }
  root.add(clouds);

  /* -------------------------------------------------------------- beacon */

  const BEACON_POS = new THREE.Vector3(
    map.beacon?.x ?? 0,
    map.beacon?.y ?? 0,
    map.beacon?.z ?? 0,
  );
  const beaconGroup = new THREE.Group();
  beaconGroup.position.copy(BEACON_POS);
  beaconGroup.visible = Boolean(map.beacon);
  root.add(beaconGroup);

  const beaconRingMat = materials.beaconDim.clone();
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.09, 10, 48), beaconRingMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.06;
  beaconGroup.add(beaconRing);

  const beaconDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.15, 48),
    new THREE.MeshBasicMaterial({
      color: 0x6ff2ff,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  beaconDisc.rotation.x = -Math.PI / 2;
  beaconDisc.position.y = 0.04;
  beaconGroup.add(beaconDisc);

  // Outer decal ring anchors the beacon to the floor.
  const beaconDecal = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.045, 6, 64), beaconRingMat);
  beaconDecal.rotation.x = -Math.PI / 2;
  beaconDecal.position.y = 0.035;
  beaconGroup.add(beaconDecal);

  const beaconPillars = [];
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2;
    const pillar = new THREE.Group();
    pillar.position.set(Math.cos(angle) * 1.95, 0, Math.sin(angle) * 1.95);
    pillar.rotation.y = -angle;

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.5, 0.2), materials.metal);
    post.position.y = 0.75;
    post.castShadow = true;
    pillar.add(post);

    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), beaconRingMat);
    cap.position.y = 1.62;
    pillar.add(cap);

    beaconGroup.add(pillar);
    beaconPillars.push(cap);
  }

  const beaconColumn = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 2.15, 14, 28, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x6ff2ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beaconColumn.position.y = 7;
  beaconGroup.add(beaconColumn);

  const beaconLight = new THREE.PointLight(0x6ff2ff, 0, 24, 2);
  beaconLight.position.y = 1.8;
  beaconGroup.add(beaconLight);

  const beaconHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture, color: 0x6ff2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  beaconHalo.scale.setScalar(9);
  beaconHalo.position.y = 1.6;
  beaconGroup.add(beaconHalo);

  const beaconRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.05, 8, 40), beaconRingMat);
  beaconRing2.position.y = 3.2;
  beaconRing2.rotation.x = Math.PI / 2;
  beaconGroup.add(beaconRing2);

  let beaconActive = false;
  function setBeaconActive(active) {
    beaconActive = active;
    beaconRingMat.color.setHex(active ? 0x1a4c5c : 0x123a4a);
    beaconRingMat.emissive.setHex(active ? 0x6ff2ff : 0x1f7f96);
    beaconRingMat.emissiveIntensity = active ? 2.6 : 0.55;
    beaconColumn.material.opacity = active ? 0.14 : 0;
    beaconHalo.material.opacity = active ? 0.6 : 0;
    beaconLight.intensity = active ? 22 : 0;
    beaconDisc.material.opacity = active ? 0.26 : 0.12;
  }
  setBeaconActive(false);

  /* --------------------------------------------------------------- cores */

  const cores = (map.cores ?? []).map((spot, index) => {
    const kind = spot.kind ?? 'core';
    const isKey = kind === 'key';
    const variant = spot.variant ?? (isKey ? 'gold' : 'core');
    const gold = isKey && variant === 'gold';
    const blue = isKey && variant === 'blue';
    const trueKey = isKey && (map.trueKeyIndex == null ? true : index === map.trueKeyIndex);

    const crystalMat = gold
      ? new THREE.MeshStandardMaterial({
        color: 0xd8a33a,
        emissive: 0xffc85a,
        emissiveIntensity: 2.2,
        roughness: 0.25,
        metalness: 0.35,
        flatShading: true,
      })
      : blue
        ? new THREE.MeshStandardMaterial({
          color: 0x2f8fd8,
          emissive: 0x4fc3ff,
          emissiveIntensity: 1.9,
          roughness: 0.28,
          metalness: 0.3,
          flatShading: true,
        })
        : materials.coreCrystal;
    const accent = gold ? 0xffc85a : blue ? 0x4fc3ff : 0x4fe8ff;
    const accentHot = gold ? 0xffe6a8 : blue ? 0x9fe6ff : 0x6ff2ff;

    const group = new THREE.Group();
    group.position.set(spot.x, spot.y, spot.z);
    group.name = `${kind}-${index}`;

    const crystal = new THREE.Mesh(
      isKey ? new THREE.BoxGeometry(0.42, 0.62, 0.06) : new THREE.OctahedronGeometry(0.34, 0),
      crystalMat,
    );
    crystal.castShadow = true;
    group.add(crystal);

    const inner = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 10),
      new THREE.MeshBasicMaterial({ color: gold ? 0xfff2cf : blue ? 0xd9f5ff : 0xeaffff, toneMapped: false }),
    );
    group.add(inner);

    // X-ray silhouettes are the second-level player's ability only.
    let outline = null;
    if (map.keyOutlines === true) {
      outline = new THREE.Mesh(
        crystal.geometry,
        new THREE.MeshBasicMaterial({
          color: gold ? 0xfff0b0 : 0xd8f7ff,
          transparent: true,
          opacity: 1,
          side: THREE.BackSide,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      outline.scale.setScalar(1.85);
      outline.renderOrder = 998;
      group.add(outline);

      const halo = new THREE.Mesh(
        crystal.geometry,
        new THREE.MeshBasicMaterial({
          color: gold ? 0xffc85a : 0x4fc3ff,
          transparent: true,
          opacity: 0.42,
          side: THREE.BackSide,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      halo.scale.setScalar(2.45);
      halo.renderOrder = 997;
      group.add(halo);
    }

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.024, 6, 28), materials.trim);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture, color: accent, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    glow.scale.setScalar(2.6);
    group.add(glow);

    const light = new THREE.PointLight(accent, 6, 8, 2);
    group.add(light);

    // Tall light beam so a player can spot the next core from across the vault.
    // Key cards are indoors, so their beam is short so it does not wash out a room.
    const beamHeight = isKey ? 3.0 : 7;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.22, beamHeight, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: accentHot,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        fog: false,
      }),
    );
    beam.position.y = beamHeight / 2 - 0.1;
    group.add(beam);

    root.add(group);

    return {
      index,
      kind,
      variant,
      trueKey,
      label: spot.label ?? '',
      group,
      crystal,
      ring,
      glow,
      light,
      beam,
      outline,
      base: new THREE.Vector3(spot.x, spot.y, spot.z),
      home: new THREE.Vector3(spot.x, spot.y, spot.z),
      collected: false,
      tested: false,
      destroyed: false,
      carrier: null,
      setCollected(value) {
        this.collected = value;
        this.group.visible = !value && !this.tested && !this.destroyed;
      },
      /** Put a dropped key back where the map authored it. */
      reset() {
        this.base.copy(this.home);
        this.group.position.copy(this.home);
        this.collected = false;
        this.tested = false;
        this.destroyed = false;
        this.carrier = null;
        this.group.visible = true;
        this.setCollected(false);
      },
      update(time) {
        const bob = Math.sin(time * 1.7 + index * 1.3) * 0.16;
        this.group.position.y = this.base.y + bob;
        this.crystal.rotation.y = time * 1.1 + index;
        this.crystal.rotation.x = Math.sin(time * 0.8 + index) * 0.15;
        this.ring.rotation.z = time * 1.8 + index;
        this.ring.rotation.x = Math.PI / 2 + Math.sin(time * 0.9 + index) * 0.25;
        this.glow.material.opacity = 0.65 + Math.sin(time * 2.4 + index) * 0.18;
        this.beam.material.opacity = 0.16 + Math.sin(time * 2 + index) * 0.05;
      },
    };
  });

  /* ------------------------------------------------------------- sentries */

  const sentries = (map.sentries ?? []).map((patrol, index) => {
    const group = new THREE.Group();
    group.name = `sentry-${index}`;

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 14), materials.metal);
    body.castShadow = true;
    group.add(body);

    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.055, 8, 30),
      new THREE.MeshStandardMaterial({ color: 0x3a0f18, emissive: 0xff3b57, emissiveIntensity: 2.0, roughness: 0.4, metalness: 0.3 }),
    );
    band.rotation.x = Math.PI / 2;
    group.add(band);

    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x40060f, emissive: 0xff2d4d, emissiveIntensity: 3, roughness: 0.3 }),
    );
    eye.position.set(0, 0.05, 0.34);
    group.add(eye);

    const eyeGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture, color: 0xff3b57, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    eyeGlow.scale.setScalar(1.5);
    eyeGlow.position.set(0, 0.05, 0.36);
    group.add(eyeGlow);

    const finGeometry = new THREE.BoxGeometry(0.5, 0.06, 0.18);
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(finGeometry, materials.metal);
      fin.position.set(side * 0.42, -0.06, 0);
      fin.rotation.z = side * 0.35;
      group.add(fin);
    }

    root.add(group);

    const a = new THREE.Vector3(patrol.a?.x ?? 0, patrol.a?.y ?? 1.05, patrol.a?.z ?? 0);
    const b = new THREE.Vector3(patrol.b?.x ?? 0, patrol.b?.y ?? 1.05, patrol.b?.z ?? 0);
    const length = Math.max(0.001, a.distanceTo(b));
    // 可选：白天绕圈守钥匙点位（绕圈半径 / 角速度）。没有 orbit 的哨兵走原来的直线巡逻。
    const orbit = patrol.orbit
      ? {
          x: patrol.orbit.x,
          y: patrol.orbit.y ?? 1.05,
          z: patrol.orbit.z,
          radius: patrol.orbit.radius ?? 2.4,
          speed: patrol.orbit.speed ?? 0.9,
        }
      : null;
    // 夜里追人速度：玩家基础速度 × 0.75 = 4.5 m/s
    const chaseSpeed = CONFIG.player.speed * (CONFIG.sentry.chaseSpeedFactor ?? 0.75) * difficultySpeed;
    const chaseHeight = CONFIG.sentry.chaseHeight ?? 0.95;
    // 夜里三只哨兵各占一个方位停在玩家周围（120° 分开），不会重合；
    // 天亮后飞回自己的守点；守点上的钥匙已被拿走，就直接转为追玩家。
    const standoff = CONFIG.sentry.standoff ?? 0.95;
    const separation = CONFIG.sentry.separation ?? 1.35;
    const returnSpeed = (CONFIG.sentry.returnSpeed ?? 7.0) * difficultySpeed;
    // 这只哨兵负责守哪一张钥匙卡（默认按顺序对应 cores[index]）；非逃脱图不启用"钥匙丢了就追人"。
    const guardKey = map.goal === 'escape' ? (patrol.guards ?? index) : -1;
    const pos = new THREE.Vector3().copy(a);
    const dir = new THREE.Vector3();
    const chaseTarget = new THREE.Vector3();
    let facing = 0;
    let hover = 0;
    let frozenNow = false;

    return {
      index,
      group,
      pos,
      phase: patrol.phase,
      get frozen() {
        return frozenNow;
      },
      reset() {
        hover = 0;
        frozenNow = false;
        pos.copy(a);
        group.position.copy(a);
      },
      /**
       * @param {*} ctx 白天/菜单传 null：按地图配置巡逻；
       *                { night, player, frozen }：夜里追人，被手电筒照住（frozen 含本 index）时完全静止。
       */
      update(dt, time, ctx = null) {
        const night = Boolean(ctx?.night);
        const player = ctx?.player ?? null;
        // 自己守的钥匙已经被拿走 → 白天也不再干站着守空点，直接追玩家。
        const keyGone = guardKey >= 0 && Boolean(cores[guardKey]?.collected);
        const chasing = Boolean(player) && (night || keyGone);
        // 手电筒只定住"正在追人"的哨兵；白天正常巡逻的不受影响。
        frozenNow = Boolean(ctx?.frozen?.has?.(index)) && chasing;

        if (frozenNow) {
          // 手电筒照住：位置完全不动，只留红光脉冲，让玩家看出它被定住了。
          group.position.set(pos.x, pos.y, pos.z);
          eyeGlow.material.opacity = 0.95 + Math.sin(time * 12) * 0.05;
          band.rotation.z = time * 0.4 + index;
          return;
        }

        let speed = 0;
        if (chasing) {
          // 追人：目标不是玩家的位置，而是玩家周围 0.95 m 环上的一个方位。
          // 三只各自错开 120°，并随时间缓慢绕圈，所以是"从不同方向包夹"，不会叠在一个点上。
          const slot = (index * Math.PI * 2) / 3 + (patrol.phase ?? 0) * 0.3 + time * 0.35;
          chaseTarget.set(
            player.pos.x + Math.cos(slot) * standoff,
            player.pos.y + chaseHeight,
            player.pos.z + Math.sin(slot) * standoff,
          );
          // 互相排斥：路线交叉时也不贴在一起。
          for (const other of sentries) {
            if (other.index === index) continue;
            const ox = pos.x - other.pos.x;
            const oz = pos.z - other.pos.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.001 && od < separation) {
              const push = (separation - od) / separation;
              chaseTarget.x += (ox / od) * push * separation;
              chaseTarget.z += (oz / od) * push * separation;
            }
          }
          speed = chaseSpeed;
        } else if (orbit) {
          // 白天：绕钥匙点位转圈。夜里追完人后，会以 returnSpeed 从玩家身边飞回来。
          const angle = time * orbit.speed + (patrol.phase ?? 0);
          chaseTarget.set(
            orbit.x + Math.cos(angle) * orbit.radius,
            orbit.y,
            orbit.z + Math.sin(angle) * orbit.radius,
          );
          const away = Math.hypot(pos.x - chaseTarget.x, pos.y - chaseTarget.y, pos.z - chaseTarget.z);
          speed = away > 1.6 ? returnSpeed : Math.max(1.8, orbit.radius * orbit.speed * 3 * difficultySpeed);
        } else {
          // 白天：直线来回巡逻。Phase offsets keep the drones out of sync.
          const cycle = (time * patrol.speed) / length + patrol.phase;
          const t = cycle % 2;
          const u = t < 1 ? t : 2 - t;
          chaseTarget.lerpVectors(a, b, u);
          const away = Math.hypot(pos.x - chaseTarget.x, pos.y - chaseTarget.y, pos.z - chaseTarget.z);
          speed = away > 1.6 ? returnSpeed : Math.max(1.8, patrol.speed * 1.6 * difficultySpeed);
        }

        // 统一按"朝目标点移动，不超过 speed"来走，白天巡逻也不会瞬移。
        const toX = chaseTarget.x - pos.x;
        const toY = chaseTarget.y - pos.y;
        const toZ = chaseTarget.z - pos.z;
        const distance = Math.hypot(toX, toY, toZ);
        if (distance > 0.0001) {
          const step = Math.min(distance, speed * dt);
          pos.x += (toX / distance) * step;
          pos.y += (toY / distance) * step;
          pos.z += (toZ / distance) * step;
          if (Math.hypot(toX, toZ) > 0.0001) dir.set(toX, 0, toZ).normalize();
        }

        hover += dt;
        const bob = Math.sin(time * 2.1 + (patrol.phase ?? 0)) * 0.16;
        group.position.set(pos.x, pos.y + bob + Math.sin(hover * 1.4) * 0.02, pos.z);

        facing = Math.atan2(dir.x, dir.z);
        group.rotation.y += (facing - group.rotation.y) * Math.min(1, dt * 6);
        band.rotation.z = time * 2.6 + index;
        band.rotation.x = Math.PI / 2 + Math.sin(time * 1.3 + index) * 0.4;
        eyeGlow.material.opacity = 0.6 + Math.sin(time * 5 + index) * 0.25;
      },
    };
  });

  /* ------------------------------------------------------------- stalker */
  const stalker = map.id === 'forest' ? createStalker(root, solids) : null;

  /* ----------------------------------------------------------- particles */

  const fx = createFx(root, glowTexture);

  /* -------------------------------------------------------------- update */

  function update(dt, time, sentryCtx = null) {
    for (const core of cores) if (!core.collected) core.update(time);
    for (const sentry of sentries) sentry.update(dt, time, sentryCtx);

    // Beacon idle motion; the column brightens when the beacon is online.
    beaconRing.rotation.z = time * 0.45;
    beaconRing2.rotation.z = -time * 0.7;
    beaconRing2.rotation.y = Math.sin(time * 0.6) * 0.3;
    for (let i = 0; i < beaconPillars.length; i += 1) {
      beaconPillars[i].rotation.y = time * 1.2 + i;
      beaconPillars[i].position.y = 1.62 + Math.sin(time * 2 + i) * 0.06;
    }
    if (beaconActive) {
      beaconColumn.material.opacity = 0.11 + Math.sin(time * 3) * 0.035;
      beaconHalo.material.opacity = 0.5 + Math.sin(time * 2.2) * 0.12;
      beaconRingMat.emissiveIntensity = 2.3 + Math.sin(time * 4) * 0.5;
    }

    // Moon glow breathes a little; clouds drift.
    moonGlow.material.opacity = (0.5 + Math.sin(time * 0.5) * 0.06) * nightAmount;
    clouds.position.x = Math.sin(time * 0.012) * 8;
    clouds.position.z = Math.cos(time * 0.009) * 8;
    stars.rotation.y = time * 0.004;

    // Zipline mount rings pulse so they read as interactive.
    for (const line of ziplines) {
      const pulse = 1 + Math.sin(time * 2.2 + line.index) * 0.08;
      line.ring.scale.setScalar(pulse);
      line.ring.rotation.z = time * 0.6 + line.index;
    }

    // Exit pad breathes; brighter once unlocked.
    if (exit) {
      const base = exit.unlocked ? 0.3 : 0.12;
      exit.pad.material.opacity = base + Math.sin(time * 2.6) * 0.05;
      for (let i = 0; i < exit.beams.length; i += 1) {
        exit.beams[i].material.opacity = base * 0.9 + Math.sin(time * 2.2 + i) * 0.05;
      }
    }

    fx.update(dt);
  }

  function reset() {
    nightIndex = 0;
    wasNight = false;
    for (const core of cores) core.reset();
    for (const sentry of sentries) sentry.reset();
    stalker?.reset?.();
    setBeaconActive(false);
    if (exit) exit.setUnlocked(false);
    fx.clear();
  }

  // 初始昼夜状态：白天进图时灯是关的
  updateCycle(0);

  const spawn = new THREE.Vector3(map.spawn?.x ?? 0, map.spawn?.y ?? 0, map.spawn?.z ?? 6);
  const spawnHeading = map.spawnHeading ?? Math.PI;

  return {
    mapId: map.id,
    name: map.name,
    goal: map.goal ?? 'beacon',
    coreTotal: cores.length,
    fallLimit: map.fallLimit ?? CONFIG.world.fallLimit,
    // 地图可选覆盖电池续航（大地图给更长的预算，见 maps/school.js）
    battery: map.battery ?? null,
    map,
    skyRadius,
    skyScale,
    objective: map.objective ?? { initial: 'Recover the power cores', unlocked: 'Objective complete' },
    exit,
    ziplines,
    root,
    solids,
    cores,
    sentries,
    stalker,
    setDifficulty(hardMode) {
      difficultySpeed = hardMode ? 1.1 : 1;
    },
    /** 当前夜晚强度 0（白天）～1（全黑）；没有昼夜循环的地图恒为 0。 */
    get nightLevel() {
      return nightAmount;
    },
    updateStalker(dt, player) {
      if (stalker) stalker.update(dt, player, nightAmount > 0.55, Math.max(1, nightIndex), difficultySpeed);
    },
    beacon: {
      position: BEACON_POS,
      group: beaconGroup,
      radius: CONFIG.beacon.radius,
      setActive: setBeaconActive,
      get active() {
        return beaconActive;
      },
    },
    fx,
    spawn,
    spawnHeading,
    update,
    reset,
    updateCycle,
    cycle: cycle
      ? {
          /** setHour(18.5) 跳到指定时刻；setHour(null) 恢复按 elapsed 走。 */
          setHour: (hour) => {
            forcedHour = hour == null ? null : hour;
            updateCycle(0);
          },
          debug: () => ({ hour: Number(currentHour.toFixed(3)), night: nightAmount, lights: lightsAmount, forcedHour }),
          /** 换算后的时间表：给验收脚本和文档引用。 */
          info: () => ({
            secondsPerHour: cycle.secondsPerHour ?? 1,
            hoursPerSecond: Number(hoursPerSecond.toFixed(4)),
            fullCycleSeconds: Number((24 / hoursPerSecond).toFixed(1)),
            secondsBetweenChanges: Number((12 / hoursPerSecond).toFixed(1)),
            duskWindowSeconds: cycle.duskSeconds ?? 2,
            dawnWindowSeconds: cycle.dawnSeconds ?? 5,
            lightsOffSeconds: cycle.lightsOffSeconds ?? 3,
          }),
          /** 灯光/天空的实测值，给验收脚本断言用。 */
          lights: () => ({
            hemi: Number(hemi.intensity.toFixed(3)),
            ambient: Number(ambient.intensity.toFixed(3)),
            key: Number(keyLight.intensity.toFixed(3)),
            fill: Number(fillLight.intensity.toFixed(3)),
            lamp0: lamps.length ? Number(lamps[0].light.intensity.toFixed(2)) : null,
            skyColor: `#${sky.material.color.getHexString()}`,
            starsOp: Number(stars.material.opacity.toFixed(2)),
            starsOn: stars.visible,
          }),
        }
      : null,
  };
}

/* ------------------------------------------------------------ particles */

function createFx(parent, glowTexture) {
  const MAX = 360;
  const positions = new Float32Array(MAX * 3);
  const colors = new Float32Array(MAX * 3);
  const particles = [];

  for (let i = 0; i < MAX; i += 1) {
    particles.push({ alive: false, x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, r: 0, g: 0, b: 0, gravity: -6, drag: 1.4 });
    positions[i * 3 + 1] = -9999;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.22,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false,
    }),
  );
  points.frustumCulled = false;
  parent.add(points);

  let cursor = 0;
  const color = new THREE.Color();

  function burst(position, hex, count = 18, speed = 3.4) {
    color.set(hex);
    for (let i = 0; i < count; i += 1) {
      const p = particles[cursor];
      cursor = (cursor + 1) % MAX;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(rand(-1, 1));
      const v = speed * rand(0.35, 1);
      p.alive = true;
      p.x = position.x;
      p.y = position.y;
      p.z = position.z;
      p.vx = Math.sin(phi) * Math.cos(theta) * v;
      p.vy = Math.abs(Math.cos(phi)) * v * 0.9 + 0.8;
      p.vz = Math.sin(phi) * Math.sin(theta) * v;
      p.life = 0;
      p.maxLife = rand(0.45, 1.05);
      p.r = color.r;
      p.g = color.g;
      p.b = color.b;
      p.gravity = rand(-7, -3);
      p.drag = rand(1.1, 2.2);
    }
  }

  function update(dt) {
    let dirty = false;
    for (let i = 0; i < MAX; i += 1) {
      const p = particles[i];
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.alive = false;
        p.y = -9999;
        positions[i * 3 + 1] = -9999;
        dirty = true;
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vz *= damp;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const fade = 1 - p.life / p.maxLife;
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
      colors[i * 3] = p.r * fade;
      colors[i * 3 + 1] = p.g * fade;
      colors[i * 3 + 2] = p.b * fade;
      dirty = true;
    }
    if (dirty) {
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    }
  }

  function clear() {
    for (let i = 0; i < MAX; i += 1) {
      particles[i].alive = false;
      particles[i].y = -9999;
      positions[i * 3 + 1] = -9999;
      colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  return { burst, update, clear };
}