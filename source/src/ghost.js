import * as THREE from 'three';

/**
 * The original GBU Campus “Listener” ghost, ported from
 * night/src/main.js: a torn robe, hood, black face, amber eyes, long empty
 * sleeves, pointed hands and a ground ring. Behaviour lives in game.js.
 */
export function createGhost(scene, spec = {}) {
  const group = new THREE.Group();
  group.name = spec.name ?? 'white-ghost';
  group.scale.setScalar(spec.scale ?? 1.02);

  const robeMat = new THREE.MeshStandardMaterial({
    color: 0xd7e0e2,
    emissive: 0x9bc5c7,
    emissiveIntensity: 0.28,
    roughness: 0.96,
    side: THREE.DoubleSide,
  });

  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.84, 2.65, 24, 9, true), robeMat);
  robe.position.y = 1.8;
  group.add(robe);
  const positions = robe.geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const y = positions.getY(i);
    const a = Math.atan2(x, z);
    const f = 1 + Math.cos(a * 12) * 0.09;
    positions.setX(i, x * f);
    positions.setZ(i, z * f);
    if (y < -1.2) positions.setY(i, y + (0.5 + 0.5 * Math.sin(a * 7)) * 0.32);
  }
  robe.geometry.computeVertexNormals();

  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.79),
    robeMat,
  );
  hood.scale.set(1, 1.17, 1);
  hood.rotation.x = -0.23;
  hood.position.set(0, 3.23, 0);
  group.add(hood);

  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 20),
    new THREE.MeshBasicMaterial({ color: 0x071720, side: THREE.DoubleSide }),
  );
  face.scale.set(0.86, 1.17, 1);
  face.position.set(0, 3.23, 0.415);
  group.add(face);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf4bd7c });
  for (const x of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.031, 6, 4), eyeMat);
    eye.position.set(x, 3.28, 0.442);
    group.add(eye);
  }

  const sleeves = [];
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.3, 1.35, 10, 3, true),
      robeMat,
    );
    sleeve.position.set(side * 0.52, 2.3, 0.06);
    sleeve.rotation.z = side * 0.35;
    group.add(sleeve);
    sleeves.push(sleeve);

    const hand = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.55, 6),
      new THREE.MeshStandardMaterial({ color: 0x8ca6ab, roughness: 1 }),
    );
    hand.rotation.z = side * 0.18;
    hand.rotation.x = Math.PI;
    hand.position.set(side * 0.75, 1.47, 0.08);
    group.add(hand);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.12, 24),
    new THREE.MeshBasicMaterial({
      color: 0x80babe,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.045;
  group.add(ring);

  scene.add(group);

  const home = new THREE.Vector3(spec.x ?? -50, 0, spec.z ?? 26);
  const pos = home.clone();
  group.position.copy(pos);
  const baseSpeed = spec.baseSpeed ?? 3.2;
  const chaseRange = spec.chaseRange ?? 18;
  let cooldown = 0;
  let phase = 0;

  function reset() {
    pos.copy(home);
    group.position.copy(pos);
    group.rotation.set(0, 0, 0);
    group.visible = true;
    cooldown = 0;
  }

  function update(dt, player, night, lit, game, range = Infinity) {
    group.visible = true;
    cooldown = Math.max(0, cooldown - dt);
    if (!player) return;

    group.position.set(pos.x, Math.sin(game.clockTime * 1.4) * 0.12, pos.z);

    const dx = player.pos.x - pos.x;
    const dz = player.pos.z - pos.z;
    const distance = Math.hypot(dx, dz) || 1;
    if (distance > range) {
      group.rotation.z = 0;
      return;
    }
    if (lit) {
      group.rotation.z = Math.sin(game.clockTime * 22) * 0.04;
      robeMat.emissiveIntensity = 1.15;
      return;
    }
    robeMat.emissiveIntensity = 0.28;
    if (cooldown > 0) {
      group.rotation.z = 0;
      return;
    }
    group.rotation.z = 0;
    if (distance > 0.72) {
      const speed = baseSpeed * (night ? 2.5 : 2.15) * (game.hardMode ? 1.1 : 1);
      const step = Math.min(distance - 0.65, speed * dt);
      const nx = pos.x + (dx / distance) * step;
      const nz = pos.z + (dz / distance) * step;
      if (!game._insideAnySolid(new THREE.Vector3(nx, 0.9, nz))) {
        pos.x = nx;
        pos.z = nz;
      }
    }
    group.position.set(pos.x, Math.sin(game.clockTime * 1.4) * 0.12, pos.z);
    group.rotation.y = Math.atan2(dx, dz);
    phase += dt * 2.2;
    sleeves[0].rotation.z = -0.35 + Math.sin(phase) * 0.035;
    sleeves[1].rotation.z = 0.35 - Math.sin(phase) * 0.035;
  }

  function distanceTo(player) {
    return Math.hypot(pos.x - player.pos.x, pos.z - player.pos.z);
  }

  return {
    group,
    pos,
    reset,
    update,
    distanceTo,
    chaseRange,
    get cooldown() { return cooldown; },
    set cooldown(value) { cooldown = value; },
    debug() {
      return { position: [Number(pos.x.toFixed(1)), Number(pos.z.toFixed(1))], cooldown: Number(cooldown.toFixed(2)) };
    },
  };
}
