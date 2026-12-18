/**
 * Procedural GBU student with five detachable limb groups.
 *
 * Deliberately no skinned mesh, no physics and no external texture: the torso is
 * a normal group, while head / left arm / right arm / left leg / right leg are
 * independent groups at the natural joint positions. A kick only blends those
 * groups between their rest transform and an authored scatter transform.
 */
import * as THREE from 'three';
import {
  REASSEMBLY_SECONDS,
  REASSEMBLY_RISING_SECONDS,
  reassemblyMotion,
} from './reassembly-motion.js';

const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const smooth = (n) => { n = clamp(n); return n * n * (3 - 2 * n); };

const mat = (color, roughness = 0.82, metalness = 0.02) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });

const MATERIALS = {
  skin: mat(0xc99b76, 0.72),
  skinDark: mat(0x9d6f52, 0.8),
  shirt: mat(0x3b6c86, 0.88),
  shirtDark: mat(0x2c5368, 0.9),
  trousers: mat(0x2b303c, 0.92),
  shoe: mat(0x14161c, 0.7, 0.08),
  hair: mat(0x221b17, 0.95),
  eye: mat(0x0a0c10, 0.45),
  wound: new THREE.MeshStandardMaterial({
    color: 0x6d1f2a, roughness: 0.38, metalness: 0.05,
    emissive: 0x2a0508, emissiveIntensity: 0.5, flatShading: true,
  }),
  shadow: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
};

const BOX = new THREE.BoxGeometry(1, 1, 1);
const SPHERE = new THREE.SphereGeometry(1, 12, 9);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const CIRCLE = new THREE.CircleGeometry(1, 18);

function box(parent, w, h, d, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(BOX, material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function sphere(parent, r, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(SPHERE, material);
  mesh.scale.set(r * sx, r * sy, r * sz);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, radius, height, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(CYLINDER, material);
  mesh.scale.set(radius * 2, height, radius * 2);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const SCATTER = [
  { x: 0.48, y: 0.18, z: -1.10, rx: -1.05, ry: 0.45, rz: 0.20 }, // head
  { x: -1.20, y: 0.11, z: -0.26, rx: 0.15, ry: 0.45, rz: 1.25 }, // left arm
  { x: 1.28, y: 0.11, z: 0.06, rx: -0.18, ry: -0.55, rz: -1.18 }, // right arm
  { x: -0.91, y: 0.12, z: 0.71, rx: 1.35, ry: 0.25, rz: 0.18 }, // left leg
  { x: 0.94, y: 0.12, z: 0.89, rx: -1.28, ry: -0.30, rz: -0.16 }, // right leg
];

export class Student {
  constructor(scene, spec = {}, index = 0) {
    this.scene = scene;
    this.index = index;
    this.name = spec.name ?? `学生 ${String(index + 1).padStart(2, '0')}`;
    this.home = new THREE.Vector3(spec.x ?? 0, 0, spec.z ?? 0);
    this.heading = spec.heading ?? Math.PI;
    this.state = 'idle';
    this.timer = 0;
    this.phase = index * 1.7;
    this.hitFlash = 0;
    this.shove = new THREE.Vector3();
    this.pieces = [];
    this._build();
    this.reset();
    scene.add(this.root);
  }

  _build() {
    this.root = new THREE.Group();
    this.root.name = `student-${this.index}`;

    // Torso / hips: the only non-detachable core. Pivot at the hips so the whole
    // trunk can fall without dragging the detached limbs with it.
    this.body = new THREE.Group();
    this.body.position.y = 0.9;
    this.root.add(this.body);
    box(this.body, 0.38, 0.22, 0.24, MATERIALS.trousers, 0, 0, 0); // hips
    box(this.body, 0.46, 0.56, 0.26, MATERIALS.shirt, 0, 0.27, 0); // torso
    box(this.body, 0.40, 0.10, 0.24, MATERIALS.shirtDark, 0, 0.53, 0); // collar
    box(this.body, 0.12, 0.10, 0.12, MATERIALS.skin, 0, 0.59, 0); // neck
    box(this.body, 0.10, 0.10, 0.02, MATERIALS.shirtDark, 0, 0.25, 0.14); // badge
    box(this.body, 0.22, 0.06, 0.02, MATERIALS.skinDark, 0, 0.40, 0.135); // pocket line

    this._piece('head', new THREE.Vector3(0, 1.49, 0), 0, (g) => {
      sphere(g, 0.15, MATERIALS.skin, 0, 0.08, 0, 0.92, 1.02, 0.98);
      sphere(g, 0.155, MATERIALS.hair, 0, 0.13, -0.015, 1.0, 0.62, 1.0);
      sphere(g, 0.055, MATERIALS.skin, 0, 0.06, 0.135, 1.0, 0.62, 0.55); // nose
      box(g, 0.035, 0.025, 0.012, MATERIALS.eye, -0.052, 0.095, 0.137);
      box(g, 0.035, 0.025, 0.012, MATERIALS.eye, 0.052, 0.095, 0.137);
      box(g, 0.065, 0.012, 0.012, MATERIALS.skinDark, 0, 0.015, 0.137); // mouth
      box(g, 0.15, 0.14, 0.05, MATERIALS.hair, 0, 0.10, -0.12); // back hair
    });

    this._piece('leftArm', new THREE.Vector3(-0.28, 1.39, 0), 1, (g) => {
      g.rotation.z = 0.07;
      box(g, 0.12, 0.30, 0.14, MATERIALS.shirt, 0, -0.14, 0);
      cylinder(g, 0.055, 0.27, MATERIALS.skin, 0, -0.41, 0);
      sphere(g, 0.07, MATERIALS.skin, 0, -0.57, 0.01, 1.0, 0.8, 1.2);
      box(g, 0.09, 0.05, 0.12, MATERIALS.skin, 0, -0.64, 0.03); // hand
      box(g, 0.05, 0.018, 0.05, MATERIALS.skinDark, -0.03, -0.665, 0.09);
    }, true);

    this._piece('rightArm', new THREE.Vector3(0.28, 1.39, 0), 2, (g) => {
      g.rotation.z = -0.07;
      box(g, 0.12, 0.30, 0.14, MATERIALS.shirt, 0, -0.14, 0);
      cylinder(g, 0.055, 0.27, MATERIALS.skin, 0, -0.41, 0);
      sphere(g, 0.07, MATERIALS.skin, 0, -0.57, 0.01, 1.0, 0.8, 1.2);
      box(g, 0.09, 0.05, 0.12, MATERIALS.skin, 0, -0.64, 0.03);
      box(g, 0.05, 0.018, 0.05, MATERIALS.skinDark, 0.03, -0.665, 0.09);
    }, true);

    this._piece('leftLeg', new THREE.Vector3(-0.11, 0.88, 0), 3, (g) => {
      box(g, 0.16, 0.40, 0.17, MATERIALS.trousers, 0, -0.20, 0);
      box(g, 0.14, 0.34, 0.15, MATERIALS.trousers, 0, -0.57, 0);
      box(g, 0.16, 0.10, 0.27, MATERIALS.shoe, 0, -0.82, 0.055);
      box(g, 0.17, 0.035, 0.29, MATERIALS.skinDark, 0, -0.875, 0.06);
    }, true);

    this._piece('rightLeg', new THREE.Vector3(0.11, 0.88, 0), 4, (g) => {
      box(g, 0.16, 0.40, 0.17, MATERIALS.trousers, 0, -0.20, 0);
      box(g, 0.14, 0.34, 0.15, MATERIALS.trousers, 0, -0.57, 0);
      box(g, 0.16, 0.10, 0.27, MATERIALS.shoe, 0, -0.82, 0.055);
      box(g, 0.17, 0.035, 0.29, MATERIALS.skinDark, 0, -0.875, 0.06);
    }, true);

    this.shadow = new THREE.Mesh(CIRCLE, MATERIALS.shadow.clone());
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.012;
    this.shadow.scale.setScalar(0.42);
    this.root.add(this.shadow);
  }

  _piece(name, rest, index, build, wound = false) {
    const group = new THREE.Group();
    group.name = `${this.name}-${name}`;
    group.position.copy(rest);
    build(group);
    this.root.add(group);

    const s = SCATTER[index];
    const piece = {
      name,
      index,
      group,
      rest: rest.clone(),
      restQuat: group.quaternion.clone(),
      scatter: new THREE.Vector3(s.x, s.y, s.z),
      scatterQuat: new THREE.Quaternion().setFromEuler(new THREE.Euler(s.rx, s.ry, s.rz, 'YXZ')),
      separation: 0,
      wound: null,
      shadow: null,
    };

    if (wound) {
      piece.wound = new THREE.Mesh(SPHERE, MATERIALS.wound);
      piece.wound.scale.set(0.075, 0.045, 0.075);
      piece.wound.position.y = 0.015;
      piece.wound.visible = false;
      group.add(piece.wound);
    }

    const shadow = new THREE.Mesh(CIRCLE, new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: 0, depthWrite: false,
    }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.016;
    shadow.scale.setScalar(name === 'head' ? 0.18 : 0.14);
    this.root.add(shadow);
    piece.shadow = shadow;

    this.pieces.push(piece);
  }

  get canKick() {
    return this.state === 'idle';
  }

  get center() {
    return new THREE.Vector3(this.root.position.x, this.root.position.y + 1.12, this.root.position.z);
  }

  distanceTo(point) {
    return Math.hypot(point.x - this.root.position.x, point.z - this.root.position.z);
  }

  reset() {
    this.state = 'idle';
    this.timer = 0;
    this.hitFlash = 0;
    this.root.position.copy(this.home);
    this.root.rotation.set(0, this.heading, 0);
    this.root.scale.set(1, 1, 1);
    this.body.position.y = 0.9;
    this.body.rotation.set(0, 0, 0);
    this.root.visible = true;
    this.shadow.material.opacity = 0.32;
    for (const piece of this.pieces) {
      piece.group.position.copy(piece.rest);
      piece.group.quaternion.copy(piece.restQuat);
      piece.separation = 0;
      if (piece.wound) piece.wound.visible = false;
      piece.shadow.material.opacity = 0;
    }
  }

  kick(fromX, fromZ) {
    if (!this.canKick) return false;
    this.state = 'down';
    this.timer = 0;
    this.hitFlash = 0.32;
    const dx = this.root.position.x - fromX;
    const dz = this.root.position.z - fromZ;
    const length = Math.hypot(dx, dz) || 1;
    this.root.position.x += (dx / length) * 0.55;
    this.root.position.z += (dz / length) * 0.55;
    this.root.rotation.y = Math.atan2(fromX - this.root.position.x, fromZ - this.root.position.z);
    this._applyMotion(0.001);
    return true;
  }

  update(dt, time, player) {
    this.hitFlash = Math.max(0, this.hitFlash - dt);

    if (this.state === 'idle') {
      this.timer = 0;
      this.body.position.y = 0.9;
      this.body.rotation.x = 0;
      this.body.rotation.z = Math.sin(time * 1.7 + this.phase) * 0.012;
      this.root.position.y = Math.sin(time * 2.1 + this.phase) * 0.008;
      if (player) {
        const dx = player.pos.x - this.root.position.x;
        const dz = player.pos.z - this.root.position.z;
        if (Math.hypot(dx, dz) < 14) {
          const target = Math.atan2(dx, dz);
          const delta = Math.atan2(Math.sin(target - this.root.rotation.y), Math.cos(target - this.root.rotation.y));
          this.root.rotation.y += delta * Math.min(1, dt * 2.2);
        }
      }
      this.shadow.material.opacity = 0.32;
      return;
    }

    this.timer += dt;

    if (this.state === 'down') {
      this.root.position.y = 0;
      this._applyMotion(this.timer);
      this.shadow.material.opacity = 0.22;
      if (this.timer >= REASSEMBLY_SECONDS) {
        this._applyMotion(REASSEMBLY_SECONDS);
        this.state = 'rising';
        this.timer = 0;
      }
      return;
    }

    // rising: one final 1.4 s beat before the student can be kicked again.
    const k = clamp(this.timer / REASSEMBLY_RISING_SECONDS);
    this.body.position.y = 0.9;
    this.body.rotation.x = 0;
    this.body.rotation.z = 0;
    this.root.scale.y = 0.96 + smooth(k) * 0.04;
    this.root.position.y = 0;
    for (const piece of this.pieces) {
      piece.group.position.copy(piece.rest);
      piece.group.quaternion.copy(piece.restQuat);
      piece.separation = 0;
      if (piece.wound) piece.wound.visible = false;
      piece.shadow.material.opacity = 0;
    }
    this.shadow.material.opacity = 0.32 * smooth(k);
    if (k >= 1) {
      this.state = 'idle';
      this.timer = 0;
      this.root.scale.y = 1;
    }
  }

  _applyMotion(t) {
    const m0 = reassemblyMotion(t, 0);
    const ground = m0.ground;
    this.body.position.y = 0.9 - ground * 0.52;
    this.body.rotation.x = -ground * 1.32;
    this.body.rotation.z = ground * 0.10;

    for (const piece of this.pieces) {
      const m = reassemblyMotion(t, piece.index);
      const separation = clamp(m.separation);
      // Keep the pieces on the floor through the crawl, then lift them only for
      // the final docking beat. A plain rest->scatter lerp makes them levitate.
      const grounded = clamp(separation * 3);
      piece.separation = separation;
      const pos = piece.rest.clone().lerp(piece.scatter, separation);
      pos.y = piece.rest.y + (piece.scatter.y - piece.rest.y) * grounded;
      pos.y += m.lift + m.twitch * 0.008;
      pos.x += Math.sin(m.phase * Math.PI * 2 + piece.index) * 0.018 * m.working * (1 - m.docking);
      piece.group.position.copy(pos);
      piece.group.quaternion.copy(piece.restQuat).slerp(piece.scatterQuat, grounded);
      if (separation > 0.04) {
        piece.group.rotateOnAxis(new THREE.Vector3(0, 0, 1), m.twitch * 0.035 * separation);
      }
      if (piece.wound) {
        piece.wound.visible = separation > 0.03;
        const pulse = 1 + Math.sin(t * 11 + piece.index) * 0.06;
        piece.wound.scale.set(0.075 * separation * pulse, 0.045 * separation, 0.075 * separation * pulse);
      }
      piece.shadow.position.set(pos.x, 0.016, pos.z);
      piece.shadow.material.opacity = 0.26 * separation;
    }
  }

  debug() {
    return {
      name: this.name,
      state: this.state,
      timer: Number(this.timer.toFixed(2)),
      stage: reassemblyMotion(this.state === 'down' ? this.timer : 0, 0).stage,
      pieces: this.pieces.map((p) => ({ name: p.name, separation: Number(p.separation.toFixed(3)) })),
      position: [Number(this.root.position.x.toFixed(2)), Number(this.root.position.z.toFixed(2))],
    };
  }
}

export default Student;
