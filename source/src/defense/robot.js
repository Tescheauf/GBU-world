import * as THREE from 'three';
import { buildPlayerModel } from '../player.js';

const ROBOT_PALETTE = {
  shellColor: 0x2a3038,
  darkColor: 0x090c12,
  accentColor: 0xff3b30,
  visorColor: 0xff5a3c,
  thrusterColor: 0xff4a3a,
  name: 'hq-robot',
};

/**
 * One hostile robot. The visual is the existing courier robot recoloured red;
 * navigation/pathfinding lives in the director so multiple robots can share it.
 */
export function createRobot(scene, spec = {}) {
  const parts = buildPlayerModel(ROBOT_PALETTE);
  const group = parts.group;
  group.name = spec.name ?? '总部机器人';
  group.visible = false;
  group.scale.setScalar(spec.scale ?? 1.06);
  scene.add(group);

  const keyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.32, 0.035),
    new THREE.MeshStandardMaterial({ color: 0xffc85a, emissive: 0xffb030, emissiveIntensity: 1.8 }),
  );
  keyMesh.position.set(0, 1.0, 0.42);
  keyMesh.visible = false;
  group.add(keyMesh);

  const home = new THREE.Vector3(spec.x ?? 0, spec.y ?? 0, spec.z ?? 0);
  const pos = home.clone();
  const target = new THREE.Vector3();
  let path = [];
  let pathTimer = 0;
  let active = false;
  let stun = 0;
  let rain = false;
  let explodeTimer = 0;
  let walkPhase = 0;
  let kind = spec.kind ?? 'normal';
  let heldKey = null;
  let task = 'idle';
  let speed = spec.speed ?? 5.2;
  let canExplode = Boolean(spec.canExplode);
  let targetKind = 'none';
  let stuckTime = 0;
  let lastX = home.x;
  let lastZ = home.z;

  function blockedAt(game, x, z, nav) {
    if (nav) {
      return nav.isBlocked(x, z)
        || nav.isBlocked(x + 0.44, z)
        || nav.isBlocked(x - 0.44, z)
        || nav.isBlocked(x, z + 0.44)
        || nav.isBlocked(x, z - 0.44);
    }
    if (game?._insideAnySolid?.(new THREE.Vector3(x, 0.9, z))) return true;
    const r = 0.44;
    return game?._insideAnySolid?.(new THREE.Vector3(x + r, 0.9, z))
      || game?._insideAnySolid?.(new THREE.Vector3(x - r, 0.9, z))
      || game?._insideAnySolid?.(new THREE.Vector3(x, 0.9, z + r))
      || game?._insideAnySolid?.(new THREE.Vector3(x, 0.9, z - r));
  }

  function setActive(value) {
    active = Boolean(value);
    group.visible = active;
    if (!active) {
      path = [];
      pathTimer = 0;
    }
  }

  function reset() {
    pos.copy(home);
    group.position.copy(pos);
    group.rotation.set(0, 0, 0);
    group.visible = false;
    active = false;
    stun = 0;
    rain = false;
    explodeTimer = 0;
    heldKey = null;
    keyMesh.visible = false;
    task = 'idle';
    targetKind = 'none';
    path = [];
    pathTimer = 0;
    canExplode = Boolean(spec.canExplode);
    speed = spec.speed ?? 5.2;
  }

  function setTarget(x, z, type = 'move') {
    target.set(x, 0, z);
    targetKind = type;
    pathTimer = 0;
  }

  function setTask(value) {
    task = value;
  }

  function assignKey(core) {
    heldKey = core || null;
    keyMesh.visible = Boolean(core);
    if (core) {
      keyMesh.material.color.setHex(core.trueKey ? 0xffc85a : 0x4fc3ff);
      keyMesh.material.emissive.setHex(core.trueKey ? 0xffb030 : 0x2f8fd8);
    }
  }

  function stunFor(seconds) {
    stun = Math.max(stun, seconds);
  }

  function startRain(x, z) {
    pos.set(x, 18, z);
    group.position.copy(pos);
    group.visible = true;
    active = true;
    rain = true;
    stun = 0;
    canExplode = true;
    kind = 'rain';
  }

  function moveToward(dt, game, nav) {
    if (!active || stun > 0) return;
    if (rain) {
      pos.y = Math.max(0, pos.y - 9 * dt);
      group.position.copy(pos);
      if (pos.y <= 0.001) {
        pos.y = 0;
        rain = false;
        group.position.copy(pos);
      }
      return;
    }

    const dist = Math.hypot(target.x - pos.x, target.z - pos.z);
    if (dist < 0.35) {
      path = [];
      return;
    }

    pathTimer -= dt;
    if (pathTimer <= 0) {
      pathTimer = 0.9;
      path = nav ? nav.findPath(pos.x, pos.z, target.x, target.z) : [];
      if (!path.length) path = [{ x: target.x, z: target.z }];
    }

    while (path.length && Math.hypot(path[0].x - pos.x, path[0].z - pos.z) < 0.55) path.shift();
    const next = path[0];
    if (!next) return;
    const dx = next.x - pos.x;
    const dz = next.z - pos.z;
    const length = Math.hypot(dx, dz) || 1;
    const hard = game?.hardMode ? 1.1 : 1;
    const step = Math.min(length, speed * hard * dt);
    const nx = pos.x + (dx / length) * step;
    const nz = pos.z + (dz / length) * step;
    let moved = false;
    if (!blockedAt(game, nx, nz, nav)) {
      pos.x = nx;
      pos.z = nz;
      moved = true;
    } else if (!blockedAt(game, nx, pos.z, nav)) {
      pos.x = nx;
      moved = true;
    } else if (!blockedAt(game, pos.x, nz, nav)) {
      pos.z = nz;
      moved = true;
    }
    if (moved) {
      stuckTime = 0;
      group.position.copy(pos);
      group.rotation.y = Math.atan2(dx, dz);
      walkPhase += dt * 9;
      parts.legs[0].rotation.x = Math.sin(walkPhase) * 0.42;
      parts.legs[1].rotation.x = -Math.sin(walkPhase) * 0.42;
      parts.arms[0].rotation.x = -Math.sin(walkPhase) * 0.3;
      parts.arms[1].rotation.x = Math.sin(walkPhase) * 0.3;
    } else {
      stuckTime += dt;
      path = [];
      pathTimer = 0;
    }

    if (Math.hypot(pos.x - lastX, pos.z - lastZ) > 0.04) {
      lastX = pos.x;
      lastZ = pos.z;
    } else {
      stuckTime += dt;
    }
    if (stuckTime > 1.6) {
      const open = nav?.nearestOpen?.(pos.x, pos.z);
      if (open) {
        pos.x = open.x;
        pos.z = open.z;
        group.position.copy(pos);
      }
      path = [];
      pathTimer = 0;
      stuckTime = 0;
      lastX = pos.x;
      lastZ = pos.z;
    }
  }

  function update(dt, player, game, nav) {
    if (!active) return;
    if (stun > 0) {
      stun = Math.max(0, stun - dt);
      if (parts.visor) parts.visor.material.emissiveIntensity = 0.15;
      group.position.copy(pos);
      return;
    }
    parts.visor.material.emissiveIntensity = canExplode ? 3.0 : 2.4;
    moveToward(dt, game, nav);
    if (!rain) group.position.copy(pos);
  }

  function distanceToPlayer(player) {
    return Math.hypot(pos.x - player.pos.x, pos.z - player.pos.z);
  }

  function dispose() {
    active = false;
    group.visible = false;
    scene.remove(group);
    group.traverse((object) => {
      if (!object.isMesh) return;
      object.geometry?.dispose?.();
      if (Array.isArray(object.material)) for (const mat of object.material) mat.dispose?.();
      else object.material?.dispose?.();
    });
  }

  return {
    group,
    pos,
    home,
    parts,
    keyMesh,
    setActive,
    reset,
    setTarget,
    setTask,
    assignKey,
    stunFor,
    startRain,
    update,
    dispose,
    distanceToPlayer,
    setSpeed(value) { speed = Math.max(0.1, Number(value) || speed); },
    get active() { return active; },
    get stun() { return stun; },
    get rain() { return rain; },
    get kind() { return kind; },
    get task() { return task; },
    get targetKind() { return targetKind; },
    get target() { return target; },
    get heldKey() { return heldKey; },
    get canExplode() { return canExplode; },
    get explodeTimer() { return explodeTimer; },
    set explodeTimer(value) { explodeTimer = value; },
    set canExplode(value) { canExplode = Boolean(value); },
    set kind(value) { kind = value; },
    debug() {
      return {
        kind,
        task,
        stun: Number(stun.toFixed(2)),
        canExplode,
        heldKey: heldKey ? heldKey.index : null,
        rain,
        position: [Number(pos.x.toFixed(2)), Number(pos.z.toFixed(2))],
        target: [Number(target.x.toFixed(2)), Number(target.z.toFixed(2))],
      };
    },
  };
}
