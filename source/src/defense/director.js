import * as THREE from 'three';
import { Student } from '../kick/student.js';
import { createRobot } from './robot.js';
import { DestroyTerminal } from './terminal.js';
import { Inventory, ITEM_DEFS } from './inventory.js';
import { createNavGrid } from './navigation.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MAX_ROBOTS = 12;
const MAX_MINIS = 6;

export function createDefenseDirector(game, map, world) {
  const config = map.defense ?? {};
  const trueIndex = map.trueKeyIndex ?? 0;
  const bounds = game.campus?.bounds ?? { minX: -145, maxX: 145, minZ: -58, maxZ: 63 };
  const nav = createNavGrid(world.solids, bounds, 2);
  const exit = world.exit;
  const terminalZones = [];

  function makeTerminals() {
    for (const [index, spot] of (map.terminals ?? []).entries()) {
      const group = new THREE.Group();
      group.position.set(spot.x, 0, spot.z);
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.08, 4.2),
        new THREE.MeshStandardMaterial({ color: 0x2c2018, emissive: 0xff9a3c, emissiveIntensity: 0.45, roughness: 0.45, metalness: 0.25 }),
      );
      pad.position.y = 0.06;
      group.add(pad);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.0, 0.05, 6, 32),
        new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.7, toneMapped: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.14;
      group.add(ring);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.3, 4.2, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
      );
      beam.position.y = 2.1;
      group.add(beam);
      game.scene.add(group);
      terminalZones.push({ ...spot, index, group, ring });
    }
  }

  const teacher = new Student(game.scene, {
    x: map.teacher?.x ?? 114,
    z: map.teacher?.z ?? 26,
    name: map.teacher?.name ?? '潘老师',
    heading: map.teacher?.heading ?? -Math.PI / 2,
    friendly: true,
  }, 1);
  teacher.root.visible = false;

  const terminal = new DestroyTerminal({
    seconds: config.destroySeconds ?? 60,
    checkpointSeconds: config.checkpointSeconds ?? 10,
    trueKeyIndex: trueIndex,
  });
  const inventory = new Inventory(3, 3);
  const robots = [];
  const itemPickups = [];
  let initialRobot = null;

  let threatHighWater = 0;
  let threatFlags = { run: false, addOne: false, addTwo: false, explode: false, rain: false };
  let theftMode = false;
  let theftTarget = null;
  let theftStarted = false;
  let teacherStallCooldown = 0.8;
  let teacherStallCharges = config.stall?.charges ?? 2;
  let assistUsed = false;
  let playerDown = 0;
  let speedBoost = 0;
  let storyIndex = 0;
  let goldDestroyed = false;
  let teacherLockCooldown = 0;
  let swarmToast = false;
  let kickGrace = 0;
  let npcItemUseCooldown = 0;
  let lastObjective = '';

  function isActive() {
    return game.state === 'playing' || game.state === 'demo';
  }

  function makeRobot(spec = {}) {
    const kind = spec.kind ?? 'normal';
    if (robots.length >= MAX_ROBOTS) return null;
    if (kind === 'mini' && robots.filter((robot) => robot.kind === 'mini').length >= MAX_MINIS) return null;
    const robot = createRobot(game.scene, {
      x: spec.x ?? 102,
      z: spec.z ?? 26,
      speed: spec.speed ?? 5.2,
      scale: spec.scale ?? 1.06,
      canExplode: Boolean(spec.canExplode),
      kind,
      name: spec.name ?? map.robot?.name ?? '总部机器人',
    });
    robots.push(robot);
    robot.setActive(true);
    robot.setTask('seek');
    if (theftMode) robot.setTask('theft');
    robot.kickCooldown = 0;
    robot.baseSpeed = spec.speed ?? 5.2;
    if (threatFlags.run) robot.setSpeed(robot.baseSpeed * 1.45);
    if (threatFlags.explode && (spec.kind ?? 'normal') !== 'mini') robot.canExplode = true;
    return robot;
  }

  function dropRobotKey(robot) {
    const core = robot.heldKey;
    if (!core) return;
    core.collected = false;
    core.carrier = null;
    core.base.set(robot.pos.x, 0.95, robot.pos.z);
    core.group.position.copy(core.base);
    core.group.visible = !core.tested && !core.destroyed;
    robot.assignKey(null);
  }

  function uncollectedKeys() {
    return world.cores.filter((core) => !core.collected && !core.tested && !core.destroyed && !core.carrier);
  }

  function assignSeek(robot) {
    const candidates = uncollectedKeys().filter((core) => core !== game.heldKey && core !== theftTarget);
    if (!candidates.length) {
      robot.targetKey = null;
      robot.setTask('chase');
      return;
    }
    const core = candidates[Math.floor(Math.random() * candidates.length)];
    robot.targetKey = core;
    robot.setTask('seek');
  }

  function chooseOtherKeys() {
    const candidates = uncollectedKeys().filter((core) => core !== game.heldKey && core !== theftTarget);
    return candidates;
  }

  function assignPostTheft(successful) {
    const free = robots.filter((robot) => robot !== successful && robot.active && !robot.heldKey);
    free.sort((a, b) => a.distanceToPlayer(game.player) - b.distanceToPlayer(game.player));
    const cap = game.hardMode ? 2 : 1;
    free.forEach((robot, index) => {
      if (index < cap) robot.setTask('chase');
      else assignSeek(robot);
    });
  }

  function finishTheft(robot, core, fromPlayer = false) {
    if (!theftMode) return;
    theftMode = false;
    theftTarget = null;
    core.collected = true;
    core.carrier = robot;
    core.group.visible = false;
    if (game.heldKey === core) game.heldKey = null;
    robot.assignKey(core);
    robot.targetKey = null;
    robot.setTask('gate');
    assignPostTheft(robot);
    game.hud.toast(fromPlayer ? '机器人抢到了钥匙，正送往机房！' : '机器人捡走了钥匙，正送往机房！', { warn: true, duration: 2400 });
    game.audio.hit?.();
  }

  function beginTheft() {
    if (theftMode) return;
    const key = game.heldKey ?? (terminal.activeKey != null ? world.cores[terminal.activeKey] : null);
    if (!key) return;
    theftStarted = true;
    theftMode = true;
    theftTarget = key;
    for (const robot of robots) {
      dropRobotKey(robot);
      robot.setTask('theft');
      robot.targetKey = null;
    }
    game.hud.toast('机器人丢下钥匙，朝你扑过来了！', { warn: true, duration: 2600 });
  }

  function spawnInitial() {
    const spec = map.robot ?? {};
    initialRobot = makeRobot({
      x: spec.x ?? 102,
      z: spec.z ?? 26,
      speed: spec.speed ?? 5.2,
      kind: 'normal',
      name: spec.name,
    });
    assignSeek(initialRobot);
  }

  function spawnReinforcement(count = 1) {
    for (let i = 0; i < count; i += 1) {
      const robot = makeRobot({
        x: 92 + i * 6,
        z: 26,
        speed: 5.0,
        kind: 'reinforcement',
        canExplode: threatHighWater >= (config.threat?.explodeAt ?? 50),
      });
      if (!robot) continue;
      if (theftMode) robot.setTask('theft');
      else assignSeek(robot);
    }
  }

  function spawnRain() {
    for (let i = 0; i < 4; i += 1) {
      const angle = i * Math.PI / 2 + 0.4;
      const x = clamp(game.player.pos.x + Math.sin(angle) * (6 + i * 1.5), bounds.minX + 2, bounds.maxX - 2);
      const z = clamp(game.player.pos.z + Math.cos(angle) * (6 + i * 1.5), bounds.minZ + 2, bounds.maxZ - 2);
      const robot = makeRobot({ x, z, speed: 6.0, kind: 'rain', canExplode: true });
      if (!robot) break;
      robot.startRain(x, z);
      robot.setTask(theftMode ? 'theft' : 'chase');
    }
    game.hud.toast('总部投放机器人雨！', { warn: true, duration: 3000 });
    game.audio.hit?.();
  }

  function updateThreat() {
    let max = 0;
    for (const value of terminal.progress.values()) max = Math.max(max, value);
    threatHighWater = Math.max(threatHighWater, max);
    const threat = config.threat ?? {};
    if (!threatFlags.run && threatHighWater >= (threat.runAt ?? 10)) {
      threatFlags.run = true;
      for (const robot of robots) robot.setSpeed(robot.baseSpeed * 1.45);
      game.hud.toast('机器人学会跑动了！', { warn: true, duration: 2200 });
    }
    if (!threatFlags.addOne && threatHighWater >= (threat.addOneAt ?? 20)) {
      threatFlags.addOne = true;
      spawnReinforcement(1);
      game.hud.toast('总部增援 1 台机器人！', { warn: true, duration: 2200 });
    }
    if (!threatFlags.addTwo && threatHighWater >= (threat.addTwoAt ?? 40)) {
      threatFlags.addTwo = true;
      spawnReinforcement(2);
      game.hud.toast('总部再增援 2 台机器人！', { warn: true, duration: 2200 });
    }
    if (!threatFlags.explode && threatHighWater >= (threat.explodeAt ?? 50)) {
      threatFlags.explode = true;
      for (const robot of robots) if (robot.kind !== 'mini') robot.canExplode = true;
      game.hud.toast('机器人获得自爆能力！', { warn: true, duration: 2600 });
    }
    if (!threatFlags.rain && threatHighWater >= (threat.rainAt ?? 60)) {
      threatFlags.rain = true;
      spawnRain();
    }
  }

  function testRobotKey(robot) {
    if (!robot.heldKey || theftMode) return;
    const core = robot.heldKey;
    if (Math.hypot(robot.pos.x - exit.x, robot.pos.z - exit.z) > 2.2) return;
    if (core.trueKey) {
      game.hud.toast('机器人把金钥匙插进了算力机房！', { warn: true, duration: 2400 });
      game._fail('机器人用正确钥匙打开了算力机房的门。', '算力机房失守');
      return;
    }
    core.tested = true;
    core.collected = true;
    core.carrier = null;
    core.group.visible = false;
    robot.assignKey(null);
    robot.targetKey = null;
    assignSeek(robot);
    game.hud.toast(`机器人试过「${core.label}」——这把钥匙消失了。`, { warn: true, duration: 2200 });
  }

  function handleRobotPickup(robot) {
    if (theftTarget && !theftTarget.carrier && !theftTarget.destroyed && !theftTarget.tested
      && Math.hypot(robot.pos.x - theftTarget.base.x, robot.pos.z - theftTarget.base.z) < 1.35) {
      if (robot.heldKey) dropRobotKey(robot);
      finishTheft(robot, theftTarget, false);
      return true;
    }
    if (theftMode) return false;
    if (!robot.targetKey) return false;
    const core = robot.targetKey;
    if (core.collected || core.tested || core.destroyed || core.carrier) return false;
    if (Math.hypot(robot.pos.x - core.base.x, robot.pos.z - core.base.z) > 1.35) return false;
    core.collected = true;
    core.carrier = robot;
    core.group.visible = false;
    robot.assignKey(core);
    robot.setTask('gate');
    return true;
  }

  function kickPlayer(robot) {
    if (playerDown > 0 || kickGrace > 0 || game.player.invulnerable > 0) return;
    if (robot.kickCooldown > 0) return;
    playerDown = config.kick?.downSeconds ?? 4;
    robot.kickCooldown = 2.2;
    game.player.invulnerable = 1.2;
    kickGrace = 1.8;
    game.hud.flashHit?.();
    game.hud.toast('你被机器人踢倒了——4 秒不能起身，钥匙掉了！', { warn: true, duration: 2400 });
    game.shake = 0.65;
    game.audio.hit?.();
    game._dropKey(true);
    if (theftTarget) {
      // Force the dropped key to be the theft target even if _dropKey rebuilt it.
      theftTarget = game.lastDroppedKey ?? theftTarget;
    }
  }

  function explodeRobot(robot) {
    const x = robot.pos.x;
    const z = robot.pos.z;
    world.fx.burst(new THREE.Vector3(x, 1.0, z), 0xff5533, 45, 4.8);
    game.hud.flashHit?.();
    game.hud.toast('机器人自爆了！', { warn: true, duration: 2200 });
    game.audio.hit?.();
    game.shake = 0.95;
    game._knockPlayer(robot, 8.5, 4.8);
    if (game.heldKey) game._dropKey(true);
    terminal.interrupt('explosion');
    const index = robots.indexOf(robot);
    if (index >= 0) robots.splice(index, 1);
    robot.dispose();
    for (let i = 0; i < (config.selfDestruct?.minis ?? 2); i += 1) {
      const mini = makeRobot({ x: x + (i ? 0.9 : -0.9), z: z + 0.4, speed: 4.2, scale: 0.65, kind: 'mini' });
      if (!mini) break;
      mini.canExplode = false;
      mini.setTask(theftMode ? 'theft' : 'chase');
    }
  }

  function updateRobots(dt) {
    for (const robot of robots.slice()) {
      if (!robot.active) continue;
      if (robot.kickCooldown > 0) robot.kickCooldown = Math.max(0, robot.kickCooldown - dt);
      if (theftMode) {
        const playerHas = game.heldKey === theftTarget;
        if (playerHas || !theftTarget || theftTarget.destroyed) robot.setTarget(game.player.pos.x, game.player.pos.z, 'player');
        else robot.setTarget(theftTarget.base.x, theftTarget.base.z, 'key');
        robot.setTask('theft');
        if (handleRobotPickup(robot)) continue;
        if (robot.distanceToPlayer(game.player) < 1.35 && playerDown <= 0) kickPlayer(robot);
      } else if (robot.heldKey) {
        robot.setTask('gate');
        robot.setTarget(exit.x, exit.z, 'gate');
        testRobotKey(robot);
      } else if (robot.task === 'chase') {
        robot.setTarget(game.player.pos.x, game.player.pos.z, 'player');
        if (robot.distanceToPlayer(game.player) < 1.35 && playerDown <= 0) kickPlayer(robot);
      } else {
        if (!robot.targetKey || robot.targetKey.collected || robot.targetKey.tested || robot.targetKey.destroyed) {
          assignSeek(robot);
        }
        if (robot.task === 'seek' && robot.targetKey) {
          robot.setTarget(robot.targetKey.base.x, robot.targetKey.base.z, 'key');
          handleRobotPickup(robot);
        } else {
          robot.setTarget(game.player.pos.x, game.player.pos.z, 'player');
        }
      }

      if (robot.canExplode && !robot.rain && robot.kind !== 'mini') {
        if (robot.distanceToPlayer(game.player) < (config.selfDestruct?.radius ?? 3)) {
          robot.explodeTimer += dt;
          if (robot.explodeTimer >= (config.selfDestruct?.delay ?? 3)) {
            explodeRobot(robot);
            continue;
          }
        } else {
          robot.explodeTimer = 0;
        }
      }

      robot.update(dt, game.player, game, nav);
    }
  }

  function updateTeacher(dt) {
    teacher.update(dt, game.clockTime, game.player, false, game);
    teacherLockCooldown = Math.max(0, teacherLockCooldown - dt);

    const nearestRobot = robots
      .filter((robot) => robot.active)
      .sort((a, b) => a.distanceToPlayer(game.player) - b.distanceToPlayer(game.player))[0];

    if (nearestRobot && nearestRobot.distanceToPlayer(game.player) < 20) {
      const dx = nearestRobot.pos.x - teacher.root.position.x;
      const dz = nearestRobot.pos.z - teacher.root.position.z;
      const distance = Math.hypot(dx, dz) || 1;
      if (distance > 1.35) {
        const step = Math.min(distance, 3.6 * dt);
        const nx = teacher.root.position.x + (dx / distance) * step;
        const nz = teacher.root.position.z + (dz / distance) * step;
        if (!game._insideAnySolid(new THREE.Vector3(nx, 0.9, nz))) {
          teacher.root.position.x = nx;
          teacher.root.position.z = nz;
        }
      }
      if (distance < 1.8 && teacherLockCooldown <= 0) {
        nearestRobot.stunFor(1.7);
        teacherLockCooldown = 4.2;
        world.fx.burst(nearestRobot.pos.clone().setY(1.0), 0x8dffb0, 22, 3.2);
        game.hud.toast('潘老师锁住了机器人！', { duration: 1800 });
      }
    } else if (game.player) {
      const dx = game.player.pos.x - teacher.root.position.x;
      const dz = game.player.pos.z - teacher.root.position.z;
      const distance = Math.hypot(dx, dz) || 1;
      if (distance > 3.0) {
        const step = Math.min(distance - 2.6, 3.2 * dt);
        const nx = teacher.root.position.x + (dx / distance) * step;
        const nz = teacher.root.position.z + (dz / distance) * step;
        if (!game._insideAnySolid(new THREE.Vector3(nx, 0.9, nz))) {
          teacher.root.position.x = nx;
          teacher.root.position.z = nz;
        }
      }
    }

    if (theftMode || teacherStallCharges <= 0) return;
    teacherStallCooldown -= dt;
    if (teacherStallCooldown > 0) return;
    if (!nearestRobot || nearestRobot.distanceToPlayer(game.player) > (config.stall?.range ?? 17)) return;
    nearestRobot.stunFor(config.stall?.freeze ?? 2.2);
    teacherStallCharges -= 1;
    teacherStallCooldown = config.stall?.cooldown ?? 6.5;
    world.fx.burst(nearestRobot.pos.clone().setY(1.0), 0x6fd8ff, 20, 3.2);
    game.hud.toast('潘老师：我来拖住它！', { duration: 1900 });
    game.audio.uiClick?.();
  }

  function updateStudents(dt) {
    const night = (game.world.nightLevel ?? 0) > 0.55;
    for (const student of game.students) {
      if (student.robotKickCooldown > 0) student.robotKickCooldown = Math.max(0, student.robotKickCooldown - dt);
      if (!student.spawned || student.state !== 'idle' || !night) {
        student.swarmTarget = null;
        continue;
      }
      const nearest = robots
        .filter((robot) => robot.active)
        .sort((a, b) => student.distanceTo(a.pos) - student.distanceTo(b.pos))[0];
      if (!nearest) {
        student.swarmTarget = null;
        continue;
      }
      student.swarmTarget = nearest.pos;
      if (student.distanceTo(nearest.pos) < 1.7) {
        student.controlTime += dt;
        nearest.stunFor(Math.max(0.9, nearest.stun || 0));
        if (!swarmToast) {
          swarmToast = true;
          game.hud.toast('学生们一拥而上，拖住了机器人！', { duration: 2200 });
        }
        if (student.controlTime >= 0.8 && student.robotKickCooldown <= 0) {
          student.robotKick();
          student.robotKickCooldown = 6;
          student.controlTime = 0;
          game.hud.toast('机器人把扑上来的学生踢倒了——天黑后才会复活。', { warn: true, duration: 2200 });
          world.fx.burst(new THREE.Vector3(student.root.position.x, 1.0, student.root.position.z), 0xff8866, 18, 3.0);
        }
      } else {
        student.controlTime = 0;
      }
    }
  }

  function updateItems(dt) {
    for (const item of itemPickups) {
      if (item.taken) {
        item.respawnIn -= dt;
        if (item.respawnIn > 0) continue;
        const spawn = (map.items ?? [])[Math.floor(Math.random() * Math.max(1, map.items?.length ?? 1))];
        if (!spawn) continue;
        item.type = ['emp', 'dash', 'repair'][Math.floor(Math.random() * 3)];
        item.group.position.set(spawn.x, 0.55, spawn.z);
        item.baseY = 0.55;
        item.taken = false;
        item.warned = false;
        item.group.visible = true;
        const def = ITEM_DEFS[item.type];
        const mesh = item.group.children[0];
        if (mesh?.material) {
          mesh.material.color.set(def.color);
          mesh.material.emissive.set(def.color);
        }
        continue;
      }
      item.group.position.y = item.baseY + Math.sin(game.clockTime * 2.2 + item.phase) * 0.08;
      item.group.rotation.y += dt * 1.6;
      const dist = Math.hypot(game.player.pos.x - item.group.position.x, game.player.pos.z - item.group.position.z);
      if (dist > 1.5) continue;
      if (!inventory.pickup(item.type)) {
        if (!item.warned) {
          item.warned = true;
          game.hud.toast('道具栏满了。', { warn: true, duration: 1200 });
        }
        continue;
      }
      item.taken = true;
      item.respawnIn = 9 + Math.random() * 8;
      item.group.visible = false;
      game.hud.setInventory?.(inventory);
      game.hud.toast(`拾取 ${ITEM_DEFS[item.type].name}`, { duration: 1200 });
    }
  }

  function makeItemPickups() {
    for (const [index, item] of (map.items ?? []).entries()) {
      const def = ITEM_DEFS[item.type];
      if (!def) continue;
      const group = new THREE.Group();
      group.position.set(item.x, 0.55, item.z);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.3, 0.3),
        new THREE.MeshStandardMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 0.9, roughness: 0.35 }),
      );
      group.add(mesh);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.02, 6, 24),
        new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.65, toneMapped: false }),
      );
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      game.scene.add(group);
      itemPickups.push({ type: item.type, group, baseY: 0.55, phase: index * 0.9, taken: false, warned: false, respawnIn: 0 });
    }
  }

  function resetItems() {
    for (const item of itemPickups) {
      item.taken = false;
      item.warned = false;
      item.respawnIn = 0;
      item.group.visible = true;
    }
  }

  function onKeyDestroyed(result) {
    const core = world.cores[result.completed];
    if (!core) return;
    core.destroyed = true;
    core.tested = false;
    core.carrier = null;
    core.collected = true;
    core.group.visible = false;
    if (game.heldKey === core) game.heldKey = null;
    if (theftTarget === core) {
      theftMode = false;
      theftTarget = null;
      assignPostTheft(null);
    }
    if (result.gold) {
      goldDestroyed = true;
      game.hud.setObjective('金钥匙已销毁——从校园任意一边跳入虚空', true);
      game.hud.toast('金钥匙彻底销毁！现在跳入虚空。', { duration: 3000 });
      game.audio.beaconOnline?.();
    } else {
      game.hud.toast(`「${core.label}」已销毁；机房仍然只认金钥匙。`, { duration: 2400 });
    }
  }

  function updateStory() {
    const intro = map.story?.intro ?? [];
    while (storyIndex < intro.length && game.elapsed >= intro[storyIndex].at) {
      game.hud.toast(intro[storyIndex].text, { duration: 3200 });
      storyIndex += 1;
    }
  }

  function updateObjective() {
    let text = map.objective?.initial ?? '销毁钥匙';
    if (goldDestroyed) text = '金钥匙已销毁——从校园任意一边跳入虚空';
    else if (theftMode) text = '机器人正在抢钥匙——甩开它，找机会继续销毁';
    else if (terminal.activeKey != null) {
      const progress = terminal.activeProgress;
      const checkpoint = terminal.activeCheckpoint;
      text = `销毁中 ${progress.toFixed(1)}/60s · 检查点 ${checkpoint}s`;
    } else if (!game.heldKey) text = '先找到金色钥匙（轮廓隔墙可见）';
    else text = `持有 ${game.heldKey.label}——到销毁台按住 E`;
    if (text !== lastObjective) {
      lastObjective = text;
      game.hud.setObjective(text, goldDestroyed);
    }
    game.hud.setDestroyBar?.(terminal, game.heldKey);
  }

  function update(dt) {
    if (!isActive()) return;
    if (kickGrace > 0) kickGrace = Math.max(0, kickGrace - dt);
    const wasDown = playerDown > 0;
    if (playerDown > 0) playerDown = Math.max(0, playerDown - dt);
    if (wasDown && playerDown <= 0) {
      game.player.invulnerable = Math.max(game.player.invulnerable, 2.2);
      kickGrace = 2.0;
    }
    if (speedBoost > 0) speedBoost = Math.max(0, speedBoost - dt);
    updateStory();
    updateTeacher(dt);

    const inside = terminalZones.some((zone) => (
      Math.abs(game.player.pos.x - zone.x) <= 2.2
      && Math.abs(game.player.pos.z - zone.z) <= 2.2
    ));
    const holdingE = game.keys.has('KeyE');
    const result = terminal.update(dt, {
      player: game.player,
      heldKey: game.heldKey,
      inside,
      holdingE,
      down: playerDown > 0,
    });
    if (terminal.activeKey != null && !theftMode) beginTheft();
    if (result?.completed != null) onKeyDestroyed(result);

    updateThreat();
    updateRobots(dt);
    updateStudents(dt);
    updateNPCItems(dt);
    updateItems(dt);
    updateObjective();
  }

  function reset(active = true) {
    terminal.reset();
    inventory.reset();
    resetItems();
    for (const robot of robots) robot.dispose();
    robots.length = 0;
    threatHighWater = 0;
    threatFlags = { run: false, addOne: false, addTwo: false, explode: false, rain: false };
    theftMode = false;
    theftTarget = null;
    theftStarted = false;
    teacherStallCooldown = 0.8;
    teacherStallCharges = config.stall?.charges ?? 2;
    assistUsed = false;
    playerDown = 0;
    kickGrace = 0;
    npcItemUseCooldown = 0;
    speedBoost = 0;
    storyIndex = 0;
    goldDestroyed = false;
    teacherLockCooldown = 0;
    swarmToast = false;
    lastObjective = '';
    teacher.reset();
    for (const npc of [teacher, ...game.students]) {
      npc.carriedItem = null;
      npc.itemCooldown = 0;
    }
    for (const zone of terminalZones) zone.group.visible = active;
    spawnInitial();
    if (!active) for (const robot of robots) robot.setActive(false);
    for (const core of world.cores) {
      core.tested = false;
      core.destroyed = false;
      core.carrier = null;
    }
    game.hud.setInventory?.(inventory);
    game.hud.setDestroyBar?.(terminal, null);
  }

  function interactE() {
    if (theftMode || assistUsed || playerDown > 0) return false;
    const console = map.teacherConsole;
    if (!console) return false;
    if (Math.hypot(game.player.pos.x - console.x, game.player.pos.z - console.z) > (console.r ?? 2.5)) return false;
    assistUsed = true;
    const nearest = robots.filter((r) => r.active).sort((a, b) => a.distanceToPlayer(game.player) - b.distanceToPlayer(game.player))[0];
    if (nearest) nearest.stunFor(config.assist?.freeze ?? 3.4);
    game.hud.toast('你拉下闸门，潘老师多拖住了机器人！', { duration: 2000 });
    game.audio.uiClick?.();
    return true;
  }

  function useItem() {
    const type = inventory.current()?.type;
    if (!type) {
      game.hud.toast('当前没有道具。', { duration: 1000 });
      return;
    }
    if (type === 'emp') {
      for (const robot of robots) if (robot.distanceToPlayer(game.player) <= 8) robot.stunFor(4);
      game.hud.toast('EMP 干扰了附近机器人 4 秒。', { duration: 1600 });
    } else if (type === 'dash') {
      speedBoost = 8;
      game.hud.toast('冲刺剂：移动速度提升 8 秒。', { duration: 1600 });
    } else if (type === 'repair') {
      playerDown = 0;
      game.player.invulnerable = Math.max(game.player.invulnerable, 2);
      game.hud.toast('维修包：立刻起身，2 秒无敌。', { duration: 1600 });
    }
    inventory.consume();
    game.hud.setInventory?.(inventory);
  }

  function giveItem() {
    const type = inventory.current()?.type;
    if (!type) {
      game.hud.toast('当前没有道具。', { duration: 1000 });
      return;
    }
    const candidates = [teacher, ...game.students].filter((npc) => npc && npc.root.visible && npc.state === 'idle');
    const nearest = candidates
      .map((npc) => ({ npc, d: Math.hypot(npc.root.position.x - game.player.pos.x, npc.root.position.z - game.player.pos.z) }))
      .sort((a, b) => a.d - b.d)[0];
    if (!nearest || nearest.d > 3.2) {
      game.hud.toast('靠近潘老师或学生再给道具。', { warn: true, duration: 1600 });
      return;
    }
    nearest.npc.carriedItem = type;
    nearest.npc.itemCooldown = 0;
    inventory.consume();
    game.hud.setInventory?.(inventory);
    game.hud.toast(`把${ITEM_DEFS[type].name}交给${nearest.npc === teacher ? '潘老师' : '学生'}，每 20 秒自动使用。`, { duration: 2400 });
  }

  function updateNPCItems(dt) {
    npcItemUseCooldown = Math.max(0, npcItemUseCooldown - dt);
    const nearRobot = robots
      .filter((robot) => robot.active)
      .sort((a, b) => a.distanceToPlayer(game.player) - b.distanceToPlayer(game.player))[0];
    const robotAtPlayer = nearRobot && nearRobot.distanceToPlayer(game.player) <= 1.05;
    const need = playerDown > 0
      ? 'repair'
      : (theftMode && robotAtPlayer)
        ? 'emp'
        : (nearRobot && nearRobot.distanceToPlayer(game.player) <= 2.4)
          ? 'dash'
          : null;

    for (const npc of [teacher, ...game.students]) {
      if (!npc?.carriedItem) continue;
      npc.itemCooldown = Math.max(0, (npc.itemCooldown ?? 0) - dt);
    }
    if (!need || npcItemUseCooldown > 0) return;

    const npc = [teacher, ...game.students]
      .filter((candidate) => candidate?.carriedItem === need
        && candidate.state === 'idle'
        && (candidate.itemCooldown ?? 0) <= 0
        && Math.hypot(candidate.root.position.x - game.player.pos.x, candidate.root.position.z - game.player.pos.z) <= 8)
      .sort((a, b) => Math.hypot(a.root.position.x - game.player.pos.x, a.root.position.z - game.player.pos.z)
        - Math.hypot(b.root.position.x - game.player.pos.x, b.root.position.z - game.player.pos.z))[0];
    if (!npc) return;

    npc.itemCooldown = 20;
    npcItemUseCooldown = 2;
    if (need === 'emp') {
      for (const robot of robots) robot.stunFor(4);
      game.hud.toast(`${npc === teacher ? '潘老师' : '学生'}在你被贴脸时释放 EMP：机器人冻结 4 秒。`, { duration: 1800 });
    } else if (need === 'dash') {
      if (nearRobot) nearRobot.stunFor(3);
      game.hud.toast(`${npc === teacher ? '潘老师' : '学生'}用冲刺剂拖住了机器人。`, { duration: 1800 });
    } else if (need === 'repair') {
      playerDown = 0;
      game.player.invulnerable = Math.max(game.player.invulnerable, 2);
      game.hud.toast(`${npc === teacher ? '潘老师' : '学生'}用维修包让你立刻起身。`, { duration: 1800 });
    }
  }

  function onKeyDropped(core) {
    if (!theftMode) return;
    if (terminal.activeKey != null && core.index === terminal.activeKey) theftTarget = core;
    else if (game.lastDroppedKey === core) theftTarget = core;
  }

  makeItemPickups();
  makeTerminals();
  reset();

  return {
    teacher,
    robots,
    terminal,
    inventory,
    nav,
    reset,
    update,
    interactE,
    useItem,
    giveItem,
    onKeyDropped,
    get playerDown() { return playerDown; },
    get speedBoost() { return speedBoost; },
    get theftMode() { return theftMode; },
    get theftTarget() { return theftTarget; },
    get threatHighWater() { return threatHighWater; },
    get goldDestroyed() { return goldDestroyed || terminal.goldDestroyed; },
    get teacherStallCharges() { return teacherStallCharges; },
    get assistUsed() { return assistUsed; },
    debug() {
      return {
        theftMode,
        theftTarget: theftTarget?.index ?? null,
        threatHighWater: Number(threatHighWater.toFixed(1)),
        flags: { ...threatFlags },
        goldDestroyed,
        teacherCharges: teacherStallCharges,
        assistUsed,
        playerDown: Number(playerDown.toFixed(2)),
        speedBoost: Number(speedBoost.toFixed(2)),
        inventory: inventory.debug(),
        items: itemPickups.map((item) => ({ type: item.type, taken: item.taken, respawnIn: Number(item.respawnIn.toFixed(1)), pos: [Number(item.group.position.x.toFixed(1)), Number(item.group.position.z.toFixed(1))] })),
        terminals: terminalZones.length,
        teacher: { x: Number(teacher.root.position.x.toFixed(1)), z: Number(teacher.root.position.z.toFixed(1)), visible: teacher.root.visible },
        terminal: terminal.debug(),
        robots: robots.map((robot) => robot.debug()),
      };
    },
  };
}
