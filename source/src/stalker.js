import * as THREE from 'three';
import { CONFIG } from './config.js';

/** Programmatic humanoid stalker used only by the forest night cycle. */
export function createStalker(root, solids) {
  const group = new THREE.Group();
  group.name = 'forest-stalker';
  group.visible = false;
  const skin = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.7, metalness: 0.18, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111722, roughness: 0.5, metalness: 0.55, flatShading: true });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x09070b, emissive: 0x19000a, emissiveIntensity: 1.2 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff4968, toneMapped: false });
  const usbMat = new THREE.MeshStandardMaterial({ color: 0x161b28, emissive: 0xff375f, emissiveIntensity: 2.6, metalness: 0.8, roughness: 0.25 });
  const torso = new THREE.Group(); torso.position.y = 0.45; group.add(torso);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.9, 0.34), dark); chest.castShadow = true; torso.add(chest);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.22, 8), skin); neck.position.y = 0.57; torso.add(neck);
  const head = new THREE.Group(); head.position.set(0, 1.27, 0.03); torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 10), skin); skull.scale.set(0.92, 1.1, 0.78); skull.castShadow = true; head.add(skull);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.035), mouthMat); mouth.position.set(0, -0.1, 0.245); head.add(mouth);
  for (const x of [-0.11, 0.11]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eyeMat); eye.position.set(x, 0.065, 0.235); head.add(eye); }
  const arms = [];
  for (const side of [-1, 1]) { const arm = new THREE.Group(); arm.position.set(side * 0.42, 1.12, 0); const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.42, 4, 8), skin); upper.position.y = -0.27; arm.add(upper); const hand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), skin); hand.position.set(0, -0.53, 0.05); arm.add(hand); group.add(arm); arms.push(arm); }
  const legs = [];
  for (const side of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.5, 4, 8), dark); leg.position.set(side * 0.17, 0.28, 0); group.add(leg); legs.push(leg); }
  const usb = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.22, 0.045), usbMat); usb.position.set(0, 0.96, 0.35); usb.visible = false; group.add(usb);
  root.add(group);

  const pos = new THREE.Vector3(); const velocity = new THREE.Vector3();
  let active = false; let respawnTimer = 0; let nightSeen = false; let animTime = 0; let animating = false; let phase = 0; let spawnAngle = 0; let currentNight = 1; let speedScale = 1;
  function pointInsideSolid(x, y, z, height = CONFIG.player.height) {
    const r = CONFIG.player.radius;
    return solids.some((box) => box.max.y > y + 0.08 && box.min.y < y + height && x + r > box.min.x && x - r < box.max.x && z + r > box.min.z && z - r < box.max.z);
  }
  function supportY(x, z, currentY) {
    let best = currentY;
    for (const box of solids) {
      if (x + 0.28 <= box.min.x || x - 0.28 >= box.max.x || z + 0.28 <= box.min.z || z - 0.28 >= box.max.z) continue;
      const top = box.max.y;
      if (top >= currentY - 0.55 && top <= currentY + 0.62 && top > best) best = top;
    }
    return Math.max(0, best);
  }
  function tryGroundMove(player, dt) {
    const dx = player.pos.x - pos.x; const dz = player.pos.z - pos.z;
    const length = Math.hypot(dx, dz) || 1; const ux = dx / length; const uz = dz / length;
    const sideX = -uz; const sideZ = ux;
    const candidates = [
      [ux, uz], [sideX, sideZ], [-sideX, -sideZ],
      [ux + sideX * 0.8, uz + sideZ * 0.8], [ux - sideX * 0.8, uz - sideZ * 0.8],
    ];
    for (const [xDir, zDir] of candidates) {
      const dirLen = Math.hypot(xDir, zDir) || 1;
      const nx = pos.x + (xDir / dirLen) * 10.8 * speedScale * dt;
      const nz = pos.z + (zDir / dirLen) * 10.8 * speedScale * dt;
      const ny = supportY(nx, nz, pos.y);
      if (!pointInsideSolid(nx, ny, nz) && ny <= pos.y + 0.62) {
        pos.set(nx, ny, nz);
        return true;
      }
    }
    return false;
  }
  function tryFlyMove(player, dt) {
    const target = new THREE.Vector3(player.pos.x, player.pos.y + 0.9, player.pos.z);
    const desired = target.sub(pos); const distance = desired.length() || 1;
    desired.multiplyScalar(Math.min(1, 10.8 * speedScale * dt / distance));
    const side = new THREE.Vector3(-desired.z, 0, desired.x).normalize();
    const candidates = [
      pos.clone().add(desired),
      pos.clone().add(desired).addScaledVector(side, 1.4),
      pos.clone().add(desired).addScaledVector(side, -1.4),
      pos.clone().add(desired).setY(pos.y + 1.8),
      pos.clone().add(desired).setY(Math.max(0, pos.y - 1.2)),
    ];
    for (const candidate of candidates) {
      if (!pointInsideSolid(candidate.x, candidate.y, candidate.z)) { pos.copy(candidate); return true; }
    }
    return false;
  }
  function spawnNear(player) {
    const base = player.pos; let chosen = null;
    for (let i = 0; i < 8; i += 1) { const angle = spawnAngle + i * Math.PI / 4; const x = base.x + Math.sin(angle) * 10; const z = base.z + Math.cos(angle) * 10; if (!pointInsideSolid(x, 0, z)) { chosen = { x, z }; break; } }
    if (!chosen) chosen = { x: base.x + 10, z: base.z };
    pos.set(chosen.x, currentNight === 1 ? 0 : base.y, chosen.z); group.position.copy(pos); group.visible = true; active = true; animating = false; animTime = 0; usb.visible = false; spawnAngle = (spawnAngle + 1.7) % (Math.PI * 2);
  }
  function hideFor(seconds = 5) { active = false; group.visible = false; respawnTimer = seconds; animating = false; }
  function moveToward(player, dt) {
    const dx = player.pos.x - pos.x; const dz = player.pos.z - pos.z;
    if (currentNight === 1) tryGroundMove(player, dt);
    else tryFlyMove(player, dt);
    group.position.copy(pos); group.rotation.y = Math.atan2(dx, dz); phase += dt * 14;
    legs[0].rotation.x = currentNight === 1 ? Math.sin(phase) * 0.45 : 0;
    legs[1].rotation.x = currentNight === 1 ? -Math.sin(phase) * 0.45 : 0;
    arms[0].rotation.z = -0.18; arms[1].rotation.z = 0.18;
  }
  function abortElimination() { animating = false; animTime = 0; active = false; respawnTimer = 0; group.visible = false; usb.visible = false; }
  function update(dt, player, isNight, nightNumber = 1, difficulty = 1) {
    speedScale = difficulty;
    if (!player) return;
    currentNight = Math.max(1, nightNumber);
    if (!isNight) { nightSeen = false; abortElimination(); return; }
    if (!nightSeen) { nightSeen = true; respawnTimer = 0.8; active = false; animating = false; }
    if (animating) { animTime += dt; const t = Math.min(1, animTime / 4.0); group.position.lerp(player.pos, Math.min(1, dt * 5)); group.position.y = player.pos.y; group.rotation.y = Math.atan2(player.pos.x - group.position.x, player.pos.z - group.position.z); arms[0].rotation.set(-0.55 - t * 1.05, 0, -0.85 + t * 0.55); arms[1].rotation.set(-0.55 - t * 1.05, 0, 0.85 - t * 0.55); usb.visible = t > 0.5; usb.position.lerp(new THREE.Vector3(0, 1.56, 0.62), Math.min(1, dt * 6)); if (t >= 1) { animating = false; active = false; respawnTimer = 5; group.visible = false; } return; }
    if (!active) { if (respawnTimer > 0) respawnTimer = Math.max(0, respawnTimer - dt); else spawnNear(player); return; }
    moveToward(player, dt);
  }
  function triggerElimination() { if (!active || animating) return false; animating = true; active = false; animTime = 0; group.visible = true; return true; }
  function reset() { nightSeen = false; currentNight = 1; abortElimination(); }
  return { group, pos, get active() { return active; }, get animating() { return animating; }, reset, abortElimination, hideFor, spawnNear, update, triggerElimination, distanceToPlayer(player) { return pos.distanceTo(player.center); }, faceDot(player, yaw = player.heading) { const dx = pos.x - player.pos.x; const dz = pos.z - player.pos.z; const length = Math.hypot(dx, dz) || 1; const forwardX = -Math.sin(yaw); const forwardZ = -Math.cos(yaw); return (dx / length) * forwardX + (dz / length) * forwardZ; } };
}
