/**
 * Core Run — game shell.
 *
 * Owns the state machine (menu / playing / demo / paused / win / fail), the
 * input layer, the chase camera, the HUD wiring and the run loop. The world and
 * the player are plain modules underneath it.
 */

import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createWorld } from './world.js';
import { getMap, resolveMapId } from './maps/index.js';
import { levelOfMap } from './levels.js';
import { Player, lerpAngle } from './player.js';
import { createDevPicker } from './devpick.js';
import { DemoBot, DEMO_ROUTE, DEMO_ROUTES } from './demo/index.js';
import { nextLevelAfter } from './levels.js';
import { Roar } from './roar.js';
import { Student, prepareStudentResources } from './kick/student.js';
import { STUDENT_TEXTURES } from './kick/student-textures.js';
import { build as buildCampusWorld } from './campus/campus-world.js';
import { createDefenseDirector } from './defense/director.js';
import { createGhost } from './ghost.js';
import { createStalker } from './stalker.js';
import { LEVELS } from './levels.js';

const STALKER_FRONT_DOT = 0.35;
const STALKER_HIT_DISTANCE = 1.05;

const STATE = {
  MENU: 'menu',
  PLAYING: 'playing',
  DEMO: 'demo',
  PAUSED: 'paused',
  WIN: 'win',
  FAIL: 'fail',
};

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

export class Game {
  constructor({ canvas, hud, audio, audioUi }) {
    this.canvas = canvas;
    this.hud = hud;
    this.audio = audio;
    this.audioUi = audioUi;

    this.state = STATE.MENU;
    this.mode = 'playing';
    this.elapsed = 0;
    this.clockTime = 0;
    this.battery = CONFIG.battery.max;
    this.coresCollected = 0;
    this.endTimer = 0;
    this.eliminationPending = 0;
    this._setFlashlight(false);
    this.shake = 0;
    this.manualLookTimer = 0;
    this.jumpLatch = 0;
    this.lastFocusLoss = 0;
    this.pointerLocked = false;
    this.pointerLockAt = 0;
    this.debugCounters = { hits: 0, falls: 0, jumps: 0, kicks: 0 };

    this.keys = new Set();
    this.camYaw = Math.PI;
    this.camPitch = CONFIG.camera.pitch;
    this.camDist = CONFIG.camera.distance;
    this.smoothTarget = new THREE.Vector3();
    this.cameraTarget = new THREE.Vector3();
    this.tmpVec = new THREE.Vector3();
    this.insideSolid = new THREE.Vector3();

    // Map selection: ?map=<id>, default from maps/index.js.
    this.mapId = resolveMapId();
    this.map = getMap(this.mapId);
    this.hardMode = readHardMode();
    this.playerDown = 0;
    this.playerPinned = 0;
    this.lastDroppedKey = null;
    this.defense = null;
    this.fiveNights = null;
    this.ghost = null;
    const level = levelOfMap(this.mapId);
    this.flashlightAvailable = Boolean((level && level.order >= 2 && level.order <= 5) || this.map.flashlight === true);
    this.flashlightOn = false;
    this.flashlight = null;
    this.zip = { active: false, line: null, t: 0 };
    this.zipHintCooldown = 0;

    this.roar = this.map.roar ? new Roar(CONFIG.roar) : null;
    this.roarMarkers = new Map();
    this.roarMarkerClock = 0;
    this.gbuRun = null;

    // 试钥匙规则：一次只能拿一枚；G 丢下后才能拿下一枚。
    this.heldKey = null;
    this.foundKeys = new Set();
    this.pickupCooldown = 0;

    // 踢人散架 mod：Q 起手 0.28 s 判定，0.78 s 动作，1.05 s 冷却。
    this.students = [];
    this.kickT = -1;
    this.kickHit = false;
    this.kickCooldown = 0;
    this.boot = null;
    this.studentsWarmed = false;
    this.studentNightAt = null;
  }

  /* ------------------------------------------------------------- bootstrap */

  init() {
    this._initRenderer();
    this._initScene();
    this._initInput();
    // A map without a scripted route cannot demo; every shipped map has one.
    // 按项目决定：只有第 1 关提供自动演示；没有演示的关卡直接把按钮藏起来，
    // 而不是留一个灰按钮让玩家点不出反应。
    if (!this.demoRoute) {
      const demoBtn = document.getElementById('btn-demo');
      if (demoBtn) {
        demoBtn.disabled = true;
        // 注意：.btn 在样式表里设了 display，[hidden] 会被它盖掉，必须用行内 display。
        demoBtn.style.display = 'none';
        demoBtn.hidden = true;
        demoBtn.title = 'This level has no scripted demo';
      }
    }
    this._applyMenuCopy();
    this._buildLevelSelect();
    document.body.classList.toggle('hard-mode', this.hardMode);
    document.body.classList.toggle('defense-mode', this.world.goal === 'destroy');
    this.hud.buildCores(this.world.coreTotal);
    this.hud.setCores(0, this.world.coreTotal);
    this.hud.setBattery(CONFIG.battery.max, CONFIG.battery.max);
    this.hud.setTimer(0);
    this._enterMenu();
    if (/[?&]autostart=1(?:&|$)/.test(location.search)) this.startRun();
    this._loop();
    this.ready = true;
  }

  /**
   * Menu copy follows the loaded map. The default map is the campus escape
   * level, so the original "five cores / beacon" blurb would describe the wrong
   * game to a first-time player.
   */
  _applyMenuCopy() {
    const menu = this.world.map?.menu;
    if (!menu) return;
    const setText = (selector, text) => {
      const element = document.querySelector(selector);
      if (element && text) element.textContent = text;
    };
    setText('#menu .eyebrow', menu.eyebrow);
    setText('#menu h1', menu.title);
    setText('#menu .tagline', menu.tagline);
    if (menu.objective) this.hud.setMenuNote(menu.objective);
  }

  _buildLevelSelect() {
    const container = document.getElementById('level-select');
    if (!container) return;
    const current = levelOfMap(this.mapId);
    container.innerHTML = '';
    const heading = document.createElement('p');
    heading.className = 'level-select-title';
    heading.textContent = '剧情关卡';
    container.appendChild(heading);

    const row = document.createElement('div');
    row.className = 'level-select-row';
    for (const level of LEVELS) {
      const link = document.createElement('a');
      link.className = `level-card${current?.order === level.order ? ' is-current' : ''}`;
      link.href = this._levelUrl(level.order);
      link.innerHTML = `<span class="level-order">第 ${level.order} 关</span><strong>${level.title}</strong><small>${level.subtitle ?? ''}</small>`;
      row.appendChild(link);
    }
    container.appendChild(row);

    const label = document.createElement('label');
    label.className = 'hard-toggle';
    label.innerHTML = '<input type="checkbox" id="hard-mode" /> <span>困难模式</span><small>敌人 +10% 速度，电池消耗 +15%；第二关追玩家上限 2</small>';
    const checkbox = label.querySelector('input');
    checkbox.checked = this.hardMode;
    checkbox.addEventListener('change', () => this.setHardMode(checkbox.checked));
    container.appendChild(label);
  }

  _levelUrl(order) {
    const url = new URL(window.location.href);
    url.searchParams.delete('map');
    url.searchParams.set('level', String(order));
    if (this.hardMode) url.searchParams.set('hard', '1');
    else url.searchParams.delete('hard');
    return url.toString();
  }

  setHardMode(value) {
    this.hardMode = Boolean(value);
    this.world?.setDifficulty?.(this.hardMode);
    document.body.classList.toggle('hard-mode', this.hardMode);
    try {
      localStorage.setItem('gbu-hard-mode', this.hardMode ? '1' : '0');
    } catch {
      /* optional */
    }
    try {
      const url = new URL(window.location.href);
      if (this.hardMode) url.searchParams.set('hard', '1');
      else url.searchParams.delete('hard');
      window.history.replaceState({}, '', url);
    } catch {
      /* optional */
    }
    const container = document.getElementById('level-select');
    if (container) {
      for (const link of container.querySelectorAll('.level-card')) {
        const order = Number(new URL(link.href).searchParams.get('level'));
        link.href = this._levelUrl(order);
      }
    }
  }

  _applyMapChrome() {
    document.body.classList.toggle('gbu-mode', this.world.mapId.startsWith('gbu'));
    document.body.classList.toggle('defense-mode', this.world.goal === 'destroy');
    document.body.classList.toggle('hard-mode', this.hardMode);
    const flashlightLabel = document.getElementById('flashlight-label');
    if (flashlightLabel) {
      flashlightLabel.textContent = this.world.mapId.startsWith('gbu') ? 'flashlight' : 'flashlight (Levels 2–5)';
    }
  }

  _initRenderer() {
    this.clock = new THREE.Clock();
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.map.fogColor ?? 0x7a5068, this.map.fogDensity ?? 0.0062);

    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, window.innerWidth / window.innerHeight, 0.1, this.map.cameraFar ?? 800);
    this.camera.position.set(0, 9, 20);
    const flashlightTarget = new THREE.Object3D();
    this.scene.add(flashlightTarget);
    this.flashlight = new THREE.SpotLight(0xdff3ff, 0, CONFIG.flashlight.distance, CONFIG.flashlight.angle, CONFIG.flashlight.penumbra, 1.5);
    this.flashlight.castShadow = false;
    this.scene.add(this.flashlight);
    this.flashlight.target = flashlightTarget;

    window.addEventListener('resize', () => this._onResize());
  }

  _initScene() {
    this.world = createWorld(this.scene, this.map);
    this.world.setDifficulty?.(this.hardMode);
    this.campus = null;
    if (this.map.campusWorld) {
      this.campus = buildCampusWorld(this.scene, this.renderer, { night: false, island: this.map.island === true });
      this.scene.add(this.campus.root);
      this._addCampusCollision();
      this.world.beacon.group.visible = false;
      this.world.beacon.position.set(38, 0, 39);
    }
    this.player = new Player(this.scene);
    this.player.reset(this.world);
    // 踢人散架 mod：学生是场景里的独立组，不参与 AABB 碰撞。
    this.students = (this.map.students ?? []).map((spec, index) => new Student(this.scene, spec, index));
    this.defense = this.map.goal === 'destroy'
      ? createDefenseDirector(this, this.map, this.world)
      : null;
    this.fiveNights = this.map.fiveNightsHumanoid ? createStalker(this.scene, this.world.solids) : null;
    this.ghost = this.map.ghost ? createGhost(this.scene, { ...this.map.ghost, name: this.map.ghost.name ?? '白衣鬼' }) : null;
    this.scene.add(this.camera);
    this.boot = this._createBoot();
    this.camera.add(this.boot);
    if (this.students.length || this.defense?.teacher) {
      prepareStudentResources(this.renderer)
        .then(() => this._warmupStudents())
        .catch(() => { /* textures fall back to untextured anatomy; game still runs */ });
    }
    // Each map ships its own scripted demo route (see src/demo.js).
    this.demoRoute = DEMO_ROUTES[this.world.mapId] ?? null;
    this.bot = new DemoBot(this.demoRoute ?? DEMO_ROUTE);
    this.smoothTarget.copy(this.player.pos).setY(this.player.pos.y + CONFIG.camera.height);
    this.camera.position.copy(this.world.spawn).add(new THREE.Vector3(0, 6, 12));
    this.camera.lookAt(this.smoothTarget);
    // 开发用坐标拾取器：只在 ?dev=1 时挂上，正常游玩零开销。
    if (/[?&]dev=1/.test(location.search)) {
      this.devPicker = createDevPicker({ camera: this.camera, world: this.world });
    }
  }

  /** Convert the campus 2D colliders into the engine's 3D AABB solids. */
  _addCampusCollision() {
    const solids = this.world.solids;
    const island = this.map.island === true;
    solids.push({
      min: new THREE.Vector3(island ? -145 : -146, -1, island ? -58 : -59),
      max: new THREE.Vector3(island ? 145 : 146, 0, island ? 63 : 64),
    });
    const heights = { bench: 1.0, lamp: 2.6, water: 0.22 };
    for (const collider of this.campus.colliders) {
      const height = heights[collider.id] ?? 14;
      solids.push({
        min: new THREE.Vector3(collider.minX, 0, collider.minZ),
        max: new THREE.Vector3(collider.maxX, height, collider.maxZ),
      });
    }
  }

  /**
   * Warm one anatomy student in an isolated scene: upload the shared teacher
   * textures/geometries and compile every material program before the first
   * night spawn. All six students share those resources, so this removes the
   * one-frame hitch when they become visible.
   */
  _warmupStudents() {
    if (this.studentsWarmed) return;
    const student = this.students[0] ?? this.defense?.teacher;
    if (!student) return;
    this.studentsWarmed = true;
    const root = student.root;
    const position = root.position.clone();
    const rotation = root.rotation.clone();
    const scale = root.scale.clone();
    const visible = root.visible;
    const parent = root.parent;

    const warmScene = new THREE.Scene();
    warmScene.add(new THREE.AmbientLight(0xffffff, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2, 4, 3);
    warmScene.add(key);
    warmScene.add(root);
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.copy(scale);
    root.visible = true;

    const warmCamera = new THREE.PerspectiveCamera(45, 1.5, 0.1, 20);
    warmCamera.position.set(0, 1.3, 3.2);
    warmCamera.lookAt(0, 1.0, 0);
    this.renderer.compile(warmScene, warmCamera);
    this.renderer.render(warmScene, warmCamera);
    this.renderer.render(this.scene, this.camera);

    warmScene.remove(root);
    if (parent) parent.add(root); else this.scene.add(root);
    root.position.copy(position);
    root.rotation.copy(rotation);
    root.scale.copy(scale);
    root.visible = visible;
    root.updateMatrixWorld(true);
  }

  /** First-person boot using the teacher-provided kick image. */
  _createBoot() {
    const group = new THREE.Group();
    group.name = 'first-person kick boot';
    group.visible = false;
    const texture = new THREE.TextureLoader().load(STUDENT_TEXTURES.kick);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new THREE.MeshBasicMaterial({
      map: texture, transparent: true, alphaTest: 0.03,
      depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), material);
    mesh.position.set(0, 0, 0);
    mesh.renderOrder = 1000;
    mesh.frustumCulled = false;
    group.add(mesh);
    group.position.set(0.34, -0.46, -0.68);
    group.rotation.set(-0.08, 0, -0.03);
    return group;
  }

  /* --------------------------------------------------------------- input */

  _initInput() {
    window.addEventListener('keydown', (event) => this._onKeyDown(event));
    window.addEventListener('keyup', (event) => this._onKeyUp(event));
    window.addEventListener('blur', () => this._onBlur());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._onBlur();
    });

    this.canvas.addEventListener('click', () => {
      if (this.state === STATE.PLAYING && !this.audio.muted) this.canvas.requestPointerLock?.();
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.pointerLocked) this.pointerLockAt = performance.now();
      this._syncCursor();
    });
    document.addEventListener('mousemove', (event) => {
      if (!this.pointerLocked || this.state !== STATE.PLAYING || this.audio.muted) return;
      // Straight 1:1 mapping, no smoothing and no acceleration: the view follows
      // the mouse exactly and stops the moment the mouse stops.
      // 但指针锁定重新获取的瞬间，浏览器可能送来一个上千像素的假增量，
      // 那一下会把视角甩到任意方向（"视角失控到处转"）。单次事件限幅即可。
      const MAX_STEP = 140;
      const lockAge = performance.now() - this.pointerLockAt;
      // Pointer lock often emits one huge synthetic delta on acquisition;
      // ignore that single spike instead of snapping the view.
      if (lockAge < 120 && Math.max(Math.abs(event.movementX), Math.abs(event.movementY)) > 45) return;
      const mx = clamp(event.movementX, -MAX_STEP, MAX_STEP);
      const my = clamp(event.movementY, -MAX_STEP, MAX_STEP);
      this.camYaw -= mx * CONFIG.camera.lookSensitivityX;
      // Mouse up (negative movementY) must look up, so subtract.
      this.camPitch = this._clampPitch(this.camPitch - my * CONFIG.camera.lookSensitivityY);
      this.manualLookTimer = 1.6;
    });

    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    this.canvas.addEventListener('pointerdown', (event) => {
      this.audio.unlock();
      if (event.button !== 0) return;
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      this.canvas.setPointerCapture(event.pointerId);
      this.canvas.style.cursor = 'grabbing';
    });

    this.canvas.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
      this.camYaw -= dx * CONFIG.camera.lookSensitivityX * 2;
      // Dragging up must look up as well.
      this.camPitch = this._clampPitch(this.camPitch - dy * CONFIG.camera.lookSensitivityY * 1.75);
      this.manualLookTimer = 1.6;
    });

    const endDrag = (event) => {
      if (!dragging) return;
      dragging = false;
      this.canvas.style.cursor = '';
      if (event.pointerId !== undefined && this.canvas.hasPointerCapture?.(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    this.canvas.addEventListener(
      'wheel',
      (event) => {
        // Wheel zoom belongs to the orbit/demo camera. In first-person human
        // play it would silently switch camDist to 4 m and enable follow-lag,
        // which reads as the view "floating" while running and turning.
        if (this.state !== STATE.DEMO) return;
        event.preventDefault();
        this.camDist = clamp(
          this.camDist + event.deltaY * CONFIG.camera.zoomSpeed * 2.5,
          CONFIG.camera.minDistance,
          CONFIG.camera.maxDistance,
        );
      },
      { passive: false },
    );

    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    // Any first gesture unlocks audio (browser autoplay policy).
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });

    this._bindButton('btn-start', () => {
      this.audio.unlock();
      this.startRun();
    });
    this._bindButton('btn-demo', () => {
      this.audio.unlock();
      this.startDemo();
    });
    this._bindButton('demo-stop', () => this.quitToMenu());
    this._bindButton('btn-resume', () => this.resume());
    this._bindButton('btn-restart', () => this.restart());
    this._bindButton('btn-pause-menu', () => this.quitToMenu());
    this._bindButton('btn-again', () => this.restart());
    this._bindButton('btn-end-demo', () => this.startDemo());
    this._bindButton('btn-next-level', () => this.startNextLevel());
    this._bindButton('btn-end-menu', () => this.quitToMenu());
    this._bindButton('btn-fullscreen', () => this._toggleFullscreen());
    this._bindButton('btn-mute', () => {
      this.audio.unlock();
      this.audioUi.paint();
      this._syncCursor();
    });
  }

  _bindButton(id, handler) {
    const element = document.getElementById(id);
    if (!element) return;
    element.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      try { this.audio.uiClick(); } catch (error) { console.warn('[core-run] UI sound unavailable:', error); }
      handler();
    });
  }

  _releasePointerLock() {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  _toggleFullscreen() {
    const fullscreen = document.fullscreenElement;
    const action = fullscreen ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
    if (action?.catch) action.catch(() => this.hud.toast('Fullscreen is unavailable in this browser', { duration: 1800 }));
  }

  _syncCursor() {
    const hide = this.state === STATE.PLAYING && !this.audio.muted;
    document.body.classList.toggle('cursor-hidden', hide);
    this.canvas.style.cursor = hide ? 'none' : '';
  }

  _onKeyUp(event) {
    if (event.code === 'KeyT') {
      this._releaseRoar();
      return;
    }
    this.keys.delete(event.code);
  }

  _onKeyDown(event) {
    if (event.repeat && !MOVE_KEYS.has(event.code)) return;
    this.audio.unlock();

    if (MOVE_KEYS.has(event.code)) event.preventDefault();

    // Latch a jump request briefly so a fast tap is never lost between frames.
    if (event.code === 'Space') this.jumpLatch = 0.16;

    if (event.code === 'Escape' || event.code === 'KeyP') {
      event.preventDefault();
      this.togglePause();
      return;
    }

      if (event.code === 'KeyM') {
      const muted = this.audio.toggleMute();
      this.audioUi.paint();
      this._syncCursor();
      this.hud.toast(muted ? 'Sound muted — mouse visible' : 'Sound on — click game to capture mouse', { duration: 1200 });
      return;
    }

    if (event.code === 'KeyG') {
      event.preventDefault();
      if (this.state === STATE.PLAYING && this.mode === 'playing') this._dropKey();
      return;
    }

    if (event.code === 'KeyT') {
      if (isEditableTarget(event.target)) return;
      event.preventDefault();
      if (this.state === STATE.PLAYING && this.mode === 'playing' && this.roar) this._startRoar();
      return;
    }

    if (event.code === 'KeyQ' && this.defense) {
      event.preventDefault();
      if (this.state === STATE.PLAYING && this.mode === 'playing') this.defense.giveItem();
      return;
    }

    if (event.code === 'KeyQ' && this.students.length) {
      event.preventDefault();
      if (this.state === STATE.PLAYING && this.mode === 'playing') this._startKick();
      return;
    }

    if (event.code === 'KeyL' && this.defense && this.flashlightAvailable) {
      event.preventDefault();
      if (this.state === STATE.PLAYING) this._toggleFlashlight();
      return;
    }

    if (event.code === 'KeyF') {
      event.preventDefault();
      if (this.state === STATE.PLAYING && this.defense) this.defense.useItem();
      else if (this.state === STATE.PLAYING && this.flashlightAvailable) this._toggleFlashlight();
      return;
    }

    if (this.defense && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
      if (this.state === STATE.PLAYING && this.mode === 'playing') {
        this.defense.inventory.select(Number(event.code.slice(-1)) - 1);
        this.hud.setInventory?.(this.defense.inventory);
      }
      return;
    }

    if (event.code === 'KeyR' && (this.state === STATE.PLAYING || this.state === STATE.PAUSED || this.state === STATE.WIN || this.state === STATE.FAIL)) {
      this.restart();
      return;
    }

    // Zip-line: E mounts the nearest line, Space releases early.
    if (event.code === 'KeyE' && (this.state === STATE.PLAYING || this.state === STATE.DEMO)) {
      event.preventDefault();
      if (this.defense) {
        this.keys.add('KeyE');
        this.defense.interactE();
      } else {
        this._tryMountZipline();
      }
      return;
    }

    if (event.code === 'Space' && this.zip?.active) {
      event.preventDefault();
      this._releaseZipline(true);
      return;
    }

    this.keys.add(event.code);
  }

  _onBlur() {
    this.keys.clear();
    this.roar?.cancelCharge();
    this.hud.paintRoar?.(this.roar?.debug?.() ?? null, false);
    if (this.state === STATE.PLAYING || this.state === STATE.DEMO) this.pause();
  }

  _onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /* --------------------------------------------------------------- states */

  _enterMenu() {
    this.state = STATE.MENU;
    this.mode = 'playing';
    this.roar?.reset();
    this.roarMarkers.clear();
    this.hud.hideKeyMarkers?.();
    this.hud.paintRoar?.(null, false);
    this.gbuRun = null;
    this.heldKey = null;
    this.foundKeys.clear();
    this.pickupCooldown = 0;
    this.gateRepeatHint = false;
    this.world.reset();
    this.player.reset(this.world);
    this.coresCollected = 0;
    this.battery = CONFIG.battery.max;
    this.elapsed = 0;
    this.endTimer = 0;
    this.eliminationPending = 0;
    this._setFlashlight(false);
    this.kickT = -1;
    this.kickCooldown = 0;
    if (this.boot) this.boot.visible = false;
    for (const student of this.students) {
      student.reset();
      student.root.visible = false;
    }
    this.defense?.reset(false);
    this.fiveNights?.reset();
    if (this.fiveNights) this.fiveNights.group.visible = false;
    this.ghost?.reset();
    if (this.ghost) this.ghost.group.visible = false;
    this.playerDown = 0;
    this.playerPinned = 0;
    this.lastDroppedKey = null;
    this.jumpLatch = 0;
    this.shake = 0;
    this.hud.hideToast();
    this.hud.showHud(false);
    this.hud.showScreen('menu');
    this.hud.setDemoBadge(false);
    this.hud.setCores(0, this.world.coreTotal);
    this.hud.setBattery(CONFIG.battery.max, CONFIG.battery.max);
    this.hud.setTimer(0);
    this.hud.setObjective(this.world.objective.initial, false);
    this.hud.setCoresLabel?.(this.world.map?.hud?.coresLabel ?? (this.world.mapId.startsWith('gbu') ? '候选钥匙' : 'Cores'));
    this._applyMapChrome();
    document.body.classList.toggle('gbu-mode', this.world.mapId.startsWith('gbu'));
    this.audio.setDanger(0);
    this.player.rig.group.visible = true;
    this.player.modelHidden = false;
    this._releasePointerLock();
    this._syncCursor();
    this.camDist = 13;
    this.camPitch = 0.4;
  }

  _beginRun(mode) {
    this.mode = mode;
    this.state = mode === 'demo' ? STATE.DEMO : STATE.PLAYING;
    this.roar?.reset();
    this.roarMarkers.clear();
    this.hud.hideKeyMarkers?.();
    this.hud.paintRoar?.(null, false);
    this.gbuRun = this.map.keyTest ? this._createGbuRun() : null;
    this.heldKey = null;
    this.foundKeys.clear();
    this.pickupCooldown = 0;
    this.gateRepeatHint = false;
    this.exitHintShown = false;
    this.kickT = -1;
    this.kickCooldown = 0;
    if (this.boot) this.boot.visible = false;
    for (const student of this.students) {
      student.reset();
      student.root.visible = true;
    }
    this.defense?.reset(true);
    this.fiveNights?.reset();
    this.ghost?.reset();
    this.playerDown = 0;
    this.playerPinned = 0;
    this.lastDroppedKey = null;
    document.body.classList.toggle('gbu-mode', this.world.mapId.startsWith('gbu'));
    this.world.reset();
    this.player.reset(this.world);
    this.bot.reset();
    this.coresCollected = 0;
    this.battery = CONFIG.battery.max;
    this.elapsed = 0;
    this.endTimer = 0;
    this.eliminationPending = 0;
    this._setFlashlight(false);
    this.shake = 0;
    this.jumpLatch = 0;
    this.debugCounters = { hits: 0, falls: 0, jumps: 0, kicks: 0 };
    this.camYaw = this.player.heading + Math.PI;
    this.camPitch = mode === 'demo' ? CONFIG.demo.cameraPitch : CONFIG.camera.firstPersonPitch;
    this.camDist = mode === 'demo' ? CONFIG.demo.cameraDistance : 0;
    this.manualLookTimer = 0;
    this.player.rig.group.visible = mode === 'demo';
    this.player.modelHidden = mode !== 'demo';

    this.hud.showHud(true);
    this.hud.showScreen(null);
    this.hud.setDemoBadge(mode === 'demo');
    this.hud.setCores(0, this.world.coreTotal);
    this.hud.setCoresLabel?.(this.world.map?.hud?.coresLabel ?? (this.world.mapId.startsWith('gbu') ? '候选钥匙' : 'Cores'));
    this._applyMapChrome();
    this.hud.setBattery(CONFIG.battery.max, CONFIG.battery.max);
    this.hud.setTimer(0);
    this.hud.setObjective(this.world.objective.initial, false);
    this.hud.fadeHints(11000);
    this._resetZipline();
    if (this.roar) this.hud.paintRoar?.(this.roar.debug(), true, 1);
    else this.hud.paintRoar?.(null, false, 0);
    this.hud.toast(
      mode === 'demo'
        ? 'Demo running — automated play'
        : this.world.goal === 'escape'
          ? `Click the game to capture mouse • ${this.world.objective.initial}`
          : 'Click the game to capture mouse • collect 5 cores',
      { duration: 2600 },
    );
    this._syncCursor();
    this.smoothTarget.copy(this.player.center);
  }

  startRun() {
    this._beginRun('playing');
  }

  startDemo() {
    if (!this.demoRoute) {
      this.hud.toast('This map has no scripted demo route', { warn: true, duration: 2400 });
      return;
    }
    this._beginRun('demo');
  }

  restart() {
    // Always start a fresh human run, even if the previous run was the demo.
    this._beginRun('playing');
  }

  pause() {
    if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
    this.pauseReturnState = this.state;
    this.state = STATE.PAUSED;
    this.keys.clear();
    this.roar?.cancelCharge();
    this.hud.paintRoar?.(this.roar?.debug?.() ?? null, false);
    this.kickT = -1;
    if (this.boot) this.boot.visible = false;
    this._releasePointerLock();
    this._syncCursor();
    this.hud.showScreen('pause');
    this.hud.setDemoBadge(false);
    this.audio.setDanger(0);
  }

  resume() {
    if (this.state !== STATE.PAUSED) return;
    this.state = this.pauseReturnState || STATE.PLAYING;
    this.hud.showScreen(null);
    this.hud.setDemoBadge(this.state === STATE.DEMO);
    this.lastFocusLoss = performance.now();
  }

  togglePause() {
    if (this.state === STATE.PLAYING || this.state === STATE.DEMO) this.pause();
    else if (this.state === STATE.PAUSED) this.resume();
  }

  quitToMenu() {
    this._enterMenu();
    this.hud.setMenuNote('Press Start Run when you are ready.', false);
  }

  /* ----------------------------------------------------------------- loop */

  _loop = () => {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.clockTime += dt;
    this._update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  _update(dt) {
    if (this.state === STATE.PAUSED) {
      this.audio.danger?.update(dt);
      return;
    }

    const running = this.state === STATE.PLAYING || this.state === STATE.DEMO;
    const demo = this.state === STATE.DEMO;

    if (this.manualLookTimer > 0) this.manualLookTimer = Math.max(0, this.manualLookTimer - dt);
    if (this.jumpLatch > 0) this.jumpLatch = Math.max(0, this.jumpLatch - dt);

    // 先更新昼夜，哨兵这一帧才能拿到正确的白天/夜晚状态。
    this.world.updateCycle?.(this.elapsed);
    if (this.campus) {
      // campus-world sets a day reflection environment at build time; fade it
      // with the cycle so night is not lit by a noon sky.
      this.scene.environmentIntensity = 0.18 + (1 - (this.world.nightLevel ?? 0)) * 0.30;
    }

    // World ambience keeps moving in the menu so the background feels alive.
    // 哨兵：白天只在地图配置的点位巡逻；夜里以 0.75× 玩家基础速度追人，
    // 被手电筒照住时完全静止，移开光束后恢复。
    const night = (this.world.nightLevel ?? 0) > 0.55;
    this.world.update(running ? dt : dt * 0.6, this.clockTime, {
      night,
      player: running ? this.player : null,
      frozen: this._sentriesLitByFlashlight(),
    });
    this.campus?.update(dt, this.clockTime, running ? { player: { x: this.player.pos.x, z: this.player.pos.z } } : {});

    let cmd = { x: 0, z: 0, jump: false, sprint: false };

    if (running) {
      this.elapsed += dt;
      if (this.playerPinned > 0) this.playerPinned = Math.max(0, this.playerPinned - dt);
      if (!demo) this._updateRoar(dt);
      // 演示机器人会躲 3 m 内的哨兵；守卡哨兵就停在卡上，喂给它就会永远靠不到卡。
      // 演示本来也不吃伤害（见 _updateSentries），所以这里直接给空列表。
      cmd = demo ? this.bot.update(dt, this.player, []) : this._humanCommand();
      if (this.playerPinned > 0) cmd = { x: 0, z: 0, jump: false, sprint: false };
      if (this.defense?.playerDown > 0) cmd = { x: 0, z: 0, jump: false, sprint: false };
      else if (this.defense?.speedBoost > 0) cmd.sprint = true;
      this.player.speedMultiplier = (this.defense?.speedBoost ?? 0) > 0 ? 1.6 : 1;

      if (!demo) this._applyCameraLook(dt);
      if (!demo) this._updateZiplineHint(dt);

      // The demo bot "presses E" for itself; only advance the route once the
      // game confirms the ride actually started.
      if (demo && cmd.mount && !this.zip.active && this.player.onGround) {
        this._tryMountZipline();
        if (this.zip.active) this.bot.advance();
      }

      if (this.zip.active) {
        this._advanceZipline(dt);
      } else {
        this.player.update(dt, cmd, this.world.solids);
      }
      if (this.player.justJumped) {
        this.audio.jump();
        this.debugCounters.jumps += 1;
      }
      if (this.player.justLanded) this.audio.land();
      if (this.player.onGround && this.player.speed > 2.4) this.audio.footstep(this.player.speed);

      this._updateKick(dt);
      this._updateBattery(dt, cmd);
      this._updatePickups(dt);
      this.defense?.update(dt);
      this._updateFiveNights(dt, night);
      this._updateGhost(dt, night);
      if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
      this._updateSentries(dt);
      this.world.updateStalker?.(dt, this.player);
      this._updateStalkerEncounter(dt);
      if (this.eliminationPending) return;
      this._updateFall();

      if (this.world.goal === 'escape') this._checkExit();
      else if (this.world.goal === 'destroy') { /* defense director owns the exit */ }
      else if (this.coresCollected >= this.world.coreTotal) this._checkWin();
      if (this.battery <= 0 && this.world.map?.battery?.enabled !== false) {
        this._setFlashlight(false);
        this._fail();
      }
    } else {
      // Menu / end screens: idle player, no physics.
      this.player.syncModel(dt, 0);
      this.audio.setDanger(0);
    }

    if (night) {
      if (this.studentNightAt == null) this.studentNightAt = this.clockTime;
    } else {
      this.studentNightAt = null;
    }
    for (const student of this.students) {
      student.update(dt, this.clockTime, running ? this.player : null, night, this);
    }
    this._updateStudentDrain(dt);

    if ((this.state === STATE.WIN || this.state === STATE.FAIL) && this.mode === 'demo' && this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) {
        this._enterMenu();
        this.hud.setMenuNote('Demo finished — press Start Run to play, or Watch Demo again.', true);
      }
    }

    this.audio.danger?.update(dt);
    this._updateCamera(dt);
    this._updateFlashlight();
    this.devPicker?.update();
  }

  /* ---------------------------------------------------------------- input */

  _humanCommand() {
    const forward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    // Camera-relative movement.
    const fx = -Math.sin(this.camYaw);
    const fz = -Math.cos(this.camYaw);
    const rx = -fz;
    const rz = fx;

    let x = fx * forward + rx * strafe;
    let z = fz * forward + rz * strafe;
    const length = Math.hypot(x, z);
    if (length > 1) {
      x /= length;
      z /= length;
    }

    return {
      x,
      z,
      jump: this.keys.has('Space') || this.jumpLatch > 0,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      forward,
    };
  }

  /**
   * Pitch clamp depends on the camera mode:
   * - first person (camDist ~ 0): symmetric range so you can look down at the floor
   * - orbit / third person: the old elevated range the level was tuned for
   */
  _clampPitch(value) {
    const fp = this.camDist <= 0.001;
    return fp
      ? clamp(value, CONFIG.camera.firstPersonMinPitch, CONFIG.camera.firstPersonMaxPitch)
      : clamp(value, CONFIG.camera.minPitch, CONFIG.camera.maxPitch);
  }

  _applyCameraLook(dt) {
    // Keyboard yaw is only a fallback for the orbit (third-person) camera. In
    // first person the mouse owns the look, and E belongs to the zipline.
    if (this.camDist <= 0.001) return;
    if (this.keys.has('KeyQ')) {
      this.camYaw += dt * 2.2;
      this.manualLookTimer = 1.2;
    }
    if (this.keys.has('KeyE')) {
      this.camYaw -= dt * 2.2;
      this.manualLookTimer = 1.2;
    }
  }

  _createGbuRun() {
    let forced = null;
    try {
      const value = Number.parseInt(new URLSearchParams(location.search).get('key') || '', 10);
      if (Number.isInteger(value) && value >= 1 && value <= 5) forced = value - 1;
    } catch {
      forced = null;
    }
    return {
      trueIndex: forced ?? this.map.trueKeyIndex ?? Math.floor(Math.random() * Math.max(1, this.world.coreTotal)),
      tested: new Set(),
      solved: false,
    };
  }

  _startRoar() {
    if (!this.roar) return;
    if (!this.roar.start()) {
      if (this.roar.state !== 'charging' && this.roar.state !== 'roaring' && this.roar.state !== 'recovering') {
        this.hud.toast('声带恢复中', { duration: 1200 });
      }
      return;
    }
    this.hud.paintRoar?.(this.roar.debug(), true);
  }

  _releaseRoar() {
    if (!this.roar || this.roar.state !== 'charging') return;
    const result = this.roar.release();
    if (result.cancelled) {
      this.hud.paintRoar?.(this.roar.debug(), false);
      this.hud.toast('蓄力不足 0.5 秒', { duration: 1400 });
      return;
    }
    this.audio.roar?.(result.pointer, result.roar);
    this.shake = Math.max(this.shake, 0.2 + result.pointer * 0.22);
    this.world.fx.burst(this.player.center.clone(), 0x6ff2ff, 20, 3);
    this._revealKeys(result.range, result.pointer >= 0.999);
    this.hud.paintRoar?.(this.roar.debug(), true, 0.55);
  }

  _updateRoar(dt = 0) {
    if (!this.roar) return;
    const snapshot = this.roar.update(dt);
    if (snapshot.state === 'idle' || snapshot.state === 'ready') {
      this.hud.paintRoar?.(snapshot, true, 1);
    } else {
      const opacity = snapshot.state === 'recovering' ? 0.35 : snapshot.state === 'roaring' ? 0.55 : 1;
      this.hud.paintRoar?.(snapshot, true, opacity);
    }
    this._updateKeyMarkers();
  }

  _revealKeys(range, full) {
    const now = this.elapsed;
    const pending = this.world.cores.filter((core) => !core.collected);
    const px = this.player.center.x;
    const py = this.player.center.y;
    const pz = this.player.center.z;
    const distanceTo = (core) => Math.hypot(px - core.base.x, py - core.base.y, pz - core.base.z);
    for (const core of pending) {
      if (distanceTo(core) <= range) {
        this.roarMarkers.set(core.index, { expiresAt: now + CONFIG.roar.markerSeconds, nearest: false });
      }
    }
    if (full && pending.length) {
      const nearest = pending.reduce((best, core) => distanceTo(core) < distanceTo(best) ? core : best, pending[0]);
      this.roarMarkers.set(nearest.index, { expiresAt: now + CONFIG.roar.nearestMarkerSeconds, nearest: true });
    }
    this._updateKeyMarkers();
    if (!pending.length) this.hud.toast('所有候选钥匙已收集——回算力机房门试锁', { duration: 1800 });
    else if (!this.roarMarkers.size) this.hud.toast('长啸回荡，但附近没有钥匙', { duration: 1600 });
  }

  _updateKeyMarkers() {
    if (!this.roar || !this.roarMarkers.size || this.state !== STATE.PLAYING) {
      this.hud.hideKeyMarkers?.();
      return;
    }
    const now = this.elapsed;
    const active = [];
    for (const [index, marker] of this.roarMarkers) {
      const core = this.world.cores[index];
      if (!core || core.collected || marker.expiresAt <= now) {
        this.roarMarkers.delete(index);
        continue;
      }
      const dx = core.base.x - this.player.center.x;
      const dz = core.base.z - this.player.center.z;
      const forwardX = -Math.sin(this.camYaw);
      const forwardZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);
      const forward = dx * forwardX + dz * forwardZ;
      const right = dx * rightX + dz * rightZ;
      active.push({ index, label: core.label || `${index + 1} 号楼`, angle: Math.atan2(right, forward), nearest: marker.nearest, remaining: marker.expiresAt - now });
    }
    if (active.length) this.hud.showKeyMarkers?.(active);
    else this.hud.hideKeyMarkers?.();
  }

  _dropKey(force = false) {
    if (!this.map.keyTest) return;
    if (!this.heldKey) {
      this.hud.toast('手里没有钥匙——先去拿一枚', { duration: 1400 });
      return;
    }
    const core = this.heldKey;
    // Drop just ahead of the boots, not under them, so it is visible and is not
    // instantly re-picked. If that spot is inside a wall, fall back to the feet.
    let dx = this.player.pos.x - Math.sin(this.camYaw) * 1.8;
    let dz = this.player.pos.z - Math.cos(this.camYaw) * 1.8;
    if (force || this._insideAnySolid(new THREE.Vector3(dx, 0.9, dz))) {
      dx = this.player.pos.x;
      dz = this.player.pos.z;
    }
    core.setCollected(false);
    core.carrier = null;
    core.base.set(dx, 0.95, dz);
    core.group.position.copy(core.base);
    core.group.visible = true;
    this.heldKey = null;
    this.lastDroppedKey = core;
    this.pickupCooldown = 0.6;
    this.hud.setCores(this.coresCollected, this.world.coreTotal);
    this.hud.setObjective(
      this.world.goal === 'destroy'
        ? `丢下 ${core.label}——机器人会来抢`
        : `已找到 ${this.coresCollected}/${this.world.coreTotal} · 手里空（去拿钥匙）`,
      false,
    );
    this.audio.uiClick?.();
    this.defense?.onKeyDropped(core);
    this.hud.toast(`丢下 ${core.label}——按 G 丢钥匙`, { duration: 1800 });
  }

  _tryGate() {
    if (!this.gbuRun) return false;
    const core = this.heldKey;
    if (!core) {
      if (!this.exitHintShown) {
        this.exitHintShown = true;
        this.hud.toast('大门锁着——先拿一枚钥匙（一次只能拿一枚）', { warn: true, duration: 2000 });
      }
      return false;
    }
    this.exitHintShown = true;
    if (this.gbuRun.tested.has(core.index)) {
      this.hud.setObjective(`已排除 ${this.gbuRun.tested.size}/5 · 手里：${core.label}（G 丢弃）`, false);
      if (!this.gateRepeatHint) {
        this.gateRepeatHint = true;
        this.hud.toast(`这枚（${core.label}）已经试过——按 G 丢掉，去拿别的`, { warn: true, duration: 2200 });
      }
      return false;
    }
    this.gbuRun.tested.add(core.index);
    if (core.index === this.gbuRun.trueIndex) {
      this.gbuRun.solved = true;
      this.world.exit?.setUnlocked(true);
      this.hud.setObjective(this.world.objective.unlocked, true);
      this.hud.toast('齿纹吻合——算力机房大门开启', { duration: 2400 });
      this.audio.beaconOnline?.();
      return true;
    }
    this.hud.setObjective(`已排除 ${this.gbuRun.tested.size}/5 · 手里：${core.label}（G 丢弃）`, false);
    this.hud.toast(`${core.label} 不对——按 G 丢掉，再去拿别的`, { warn: true, duration: 2400 });
    this.gateRepeatHint = true;
    return false;
  }

  /* ------------------------------------------------------------ kick mod */

  _startKick() {
    if (this.kickCooldown > 0 || this.kickT >= 0) return false;
    if (!this.students.length) return false;
    this.kickT = 0;
    this.kickHit = false;
    this.kickCooldown = CONFIG.kick.cooldown;
    return true;
  }

  _updateKick(dt) {
    if (this.kickCooldown > 0) this.kickCooldown = Math.max(0, this.kickCooldown - dt);
    if (this.kickT >= 0) {
      this.kickT += dt;
      if (!this.kickHit && this.kickT >= CONFIG.kick.hitTime) {
        this.kickHit = true;
        this._doKickHit();
      }
      if (this.kickT >= CONFIG.kick.duration) this.kickT = -1;
    }
    this._updateBoot();
  }

  _updateBoot() {
    if (!this.boot) return;
    if (this.kickT < 0) {
      this.boot.visible = false;
      return;
    }
    const p = Math.max(0, Math.min(1, this.kickT / CONFIG.kick.duration));
    const punch = Math.sin(p * Math.PI);
    this.boot.visible = true;
    this.boot.position.set(0.34 - punch * 0.04, -0.46 + punch * 0.08, -0.68 - punch * 0.35);
    this.boot.rotation.set(-0.08 + punch * 0.22, 0, -0.03);
  }

  _doKickHit() {
    const origin = this.player.center;
    // Yaw-only, like the prototype: aiming slightly down at the student's feet
    // should not turn a clean kick into a miss.
    const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    const to = new THREE.Vector3();
    let near = 0;
    let hits = 0;

    for (const student of this.students) {
      if (!student.canKick) continue;
      const distance = student.distanceTo(origin);
      if (distance > CONFIG.kick.range) continue;
      near += 1;

      const target = student.center;
      to.copy(target).sub(origin);
      const length = to.length() || 1;
      if (to.divideScalar(length).dot(forward) < CONFIG.kick.coneDot) continue;
      if (!this._lineOfSight(origin, target)) continue;

      if (student.kick(this.player.pos.x, this.player.pos.z)) {
        hits += 1;
        this.world.fx.burst(target, 0xff6b86, 14, 3.2);
        this.world.fx.burst(target.clone().setY(0.25), 0x9a2f3f, 9, 2.0);
      }
    }

    if (hits) {
      this.debugCounters.kicks += hits;
      this.shake = Math.max(this.shake, 0.34);
      this.audio.kick?.();
      this.hud.toast(`踢散了 ${hits} 个学生——8 秒后他们会爬回来`, { duration: 2200 });
    } else if (near) {
      this.hud.toast('踢空了——对准学生正面再按 Q', { warn: true, duration: 1500 });
    }
  }

  _lineOfSight(a, b) {
    const distance = a.distanceTo(b);
    const steps = Math.max(1, Math.ceil(distance / 0.25));
    const sample = new THREE.Vector3();
    for (let i = 1; i < steps; i += 1) {
      sample.copy(a).lerp(b, i / steps);
      if (this._insideAnySolid(sample)) return false;
    }
    return true;
  }

  /* ------------------------------------------------------------ mechanics */

  /* --------------------------------------------------------------- zipline */

  _resetZipline() {
    this.zip = { active: false, line: null, t: 0 };
    this.zipHintCooldown = 0;
    this.zipHintLine = null;
  }

  /** Nearest zipline whose mount point is within reach of the player's chest. */
  _nearestZipline() {
    const lines = this.world.ziplines ?? [];
    if (!lines.length) return null;
    const px = this.player.pos.x;
    const py = this.player.pos.y + 0.9;
    const pz = this.player.pos.z;
    let best = null;
    let bestDist = CONFIG.zipline.mountRadius;
    for (const line of lines) {
      const dx = px - line.a.x;
      const dy = py - (line.a.y + 0.95);
      const dz = pz - line.a.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance < bestDist) {
        best = line;
        bestDist = distance;
      }
    }
    return best;
  }

  _tryMountZipline() {
    if (this.zip.active) return;
    if (!this.player.onGround) {
      this.hud.toast('Land first, then press E', { duration: 1200 });
      return;
    }
    const line = this._nearestZipline();
    if (!line) {
      if (this.zipHintCooldown <= 0) {
        this.zipHintCooldown = 1.5;
        this.hud.toast('Walk under the glowing zipline ring, then press E', { duration: 1700 });
      }
      return;
    }

    this.zip = { active: true, line, t: 0 };
    this.player.vel.set(0, 0, 0);
    this.player.onGround = false;
    this.player.pos.set(line.a.x, line.a.y, line.a.z);
    this.player.heading = Math.atan2(line.dir.x, line.dir.z);
    this.hud.toast(`Zipline — ${line.label || 'ride'} • Space to drop`, { duration: 1800 });
    this.world.fx.burst(line.a.clone(), 0x9fe8ff, 10, 2.4);
  }

  _advanceZipline(dt) {
    const line = this.zip.line;
    if (!line) {
      this._resetZipline();
      return;
    }
    this.zip.t += (line.speed * dt) / Math.max(1, line.length);
    const t = Math.min(1, this.zip.t);
    const p = this.tmpVec.copy(line.a).lerp(line.b, t);
    this.player.pos.set(p.x, p.y, p.z);
    this.player.vel.set(line.dir.x * line.speed, line.dir.y * line.speed, line.dir.z * line.speed);
    this.player.onGround = false;
    this.player.heading = Math.atan2(line.dir.x, line.dir.z);
    this.player.syncModel(dt, line.speed);

    // Camera follows the cable direction so the ride reads clearly.
    this.camYaw = lerpAngle(this.camYaw, this.player.heading + Math.PI, Math.min(1, dt * 3));

    if (this.zip.t >= 1) this._releaseZipline(false);
  }

  _releaseZipline(early) {
    const line = this.zip.line;
    if (line) {
      const keep = early ? 0.45 : 0.6;
      this.player.vel.set(
        line.dir.x * line.speed * keep,
        early ? 2.6 : Math.max(-2.5, line.dir.y * line.speed * keep),
        line.dir.z * line.speed * keep,
      );
      this.player.onGround = false;
      this.hud.toast(early ? 'Dropped off the line' : 'Zipline end — keep moving', { duration: 1100 });
    }
    this.zip = { active: false, line: null, t: 0 };
  }

  _updateZiplineHint(dt) {
    if (this.zipHintCooldown > 0) this.zipHintCooldown = Math.max(0, this.zipHintCooldown - dt);
    if (this.zip.active || this.state !== STATE.PLAYING || this.mode === 'demo') return;
    const line = this._nearestZipline();
    if (!line) {
      this.zipHintLine = null;
      return;
    }
    if (this.zipHintLine !== line) {
      this.zipHintLine = line;
      this.zipHintCooldown = 2.2;
      this.hud.toast('Press E to ride the zipline', { duration: 1500 });
    }
  }

  _toggleFlashlight() {
    this._setFlashlight(!this.flashlightOn);
    this.hud.toast(this.flashlightOn ? 'Flashlight on — extra battery drain' : 'Flashlight off', { duration: 1300 });
  }

  _setFlashlight(on) {
    this.flashlightOn = Boolean(on) && this.flashlightAvailable;
    if (this.flashlight) {
      const intensity = this.world?.map?.flashlightIntensity ?? CONFIG.flashlight.intensity;
      this.flashlight.intensity = this.flashlightOn ? intensity : 0;
      this.flashlight.distance = this.world?.map?.flashlightDistance ?? CONFIG.flashlight.distance;
    }
  }

  _updateFlashlight() {
    if (!this.flashlight || !this.flashlightOn) return;
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.flashlight.position.copy(this.camera.position);
    this.flashlight.target.position.copy(this.camera.position).addScaledVector(direction, CONFIG.flashlight.distance);
    this.flashlight.target.updateMatrixWorld();
  }

  _updateStudentDrain(dt) {
    if (!this.map.studentDrain || this.state !== STATE.PLAYING) return;
    for (const student of this.students) {
      if (student.drainCooldown > 0) student.drainCooldown = Math.max(0, student.drainCooldown - dt);
      if (!student.spawned || student.state !== 'idle' || student.drainCooldown > 0) continue;
      const distance = Math.hypot(student.root.position.x - this.player.pos.x, student.root.position.z - this.player.pos.z);
      if (distance >= CONFIG.kick.range) continue;
      student.drainCooldown = 4;
      this.battery = Math.max(0, this.battery - 5);
      this.hud.setBattery(this.battery, CONFIG.battery.max);
      this.hud.flashHit?.();
      this.hud.toast('学生贴住了机体——漏电 5%！', { warn: true, duration: 1700 });
      this.audio.hit?.();
      this.shake = Math.max(this.shake, 0.25);
      if (this.battery <= 0) {
        this._fail('学生把机体电量耗尽了。', '机体断电');
        return;
      }
    }
  }


  _updateBattery(dt, cmd) {
    if (this.world.map?.battery?.enabled === false) {
      this.hud.setTimer(this.elapsed);
      return;
    }
    const sprinting = Boolean(cmd.sprint) && this.player.speed > 3;
    // A map may stretch the budget (big escape levels); falls back to CONFIG.
    const budget = this.world.battery ?? {};
    const baseDrain = budget.baseDrain ?? CONFIG.battery.baseDrain;
    const sprintDrain = budget.sprintDrain ?? CONFIG.battery.sprintDrain;
    const flashlightDrain = budget.flashlightDrain ?? CONFIG.flashlight.drain;
    const drain = (baseDrain + (this.flashlightOn ? flashlightDrain : 0) + (sprinting ? sprintDrain : 0)) * (this.hardMode ? 1.15 : 1);
    this.battery = Math.max(0, this.battery - drain * dt);
    this.hud.setBattery(this.battery, CONFIG.battery.max);
    this.hud.setTimer(this.elapsed);

    if (this.battery < CONFIG.battery.lowThreshold) this.audio.lowBattery();
  }

  _updatePickups(dt = 0.016) {
    const px = this.player.pos.x;
    const py = this.player.pos.y + 0.9;
    const pz = this.player.pos.z;
    const total = this.world.coreTotal;
    const radiusSq = CONFIG.core.pickupRadius * CONFIG.core.pickupRadius;

    if (this.pickupCooldown > 0) this.pickupCooldown = Math.max(0, this.pickupCooldown - dt);

    // GBU key-test maps: exactly one key in hand. Walking over another key does
    // nothing until G drops the current one.
    if (this.world.map?.keyTest) {
      if (this.heldKey || this.pickupCooldown > 0) return;
      for (const core of this.world.cores) {
        if (core.collected) continue;
        const dx = px - core.group.position.x;
        const dy = py - core.group.position.y;
        const dz = pz - core.group.position.z;
        if (dx * dx + dy * dy + dz * dz > radiusSq) continue;

        core.setCollected(true);
        this.heldKey = core;
        this.foundKeys.add(core.index);
        this.coresCollected = this.foundKeys.size;
        this.world.fx.burst(core.group.position, 0xffc85a, 24, 3.6);
        this.audio.collect(this.coresCollected);
        this.hud.setCores(this.coresCollected, total);
        if (this.world.goal === 'destroy') {
          this.hud.setObjective(`持有 ${core.label}——到销毁台按住 E`, false);
          this.hud.toast(`${core.trueKey ? '金钥匙到手' : '蓝钥匙到手'}——到销毁台按住 E 销毁`, { duration: 2400 });
        } else {
          this.hud.setObjective(`已找到 ${this.coresCollected}/${total} · 持有：${core.label}（G 丢弃）`, false);
          if (this.coresCollected >= total) {
            this.hud.toast('5 把候选钥匙都见过了——逐把拿去试锁', { duration: 2400 });
          } else {
            this.hud.toast(`拿到 ${core.label}——按 G 丢下，才能拿下一枚`, { duration: 2200 });
          }
        }
        return;
      }
      return;
    }

    const escape = this.world.goal === 'escape';
    for (const core of this.world.cores) {
      if (core.collected) continue;
      const dx = px - core.group.position.x;
      const dy = py - core.group.position.y;
      const dz = pz - core.group.position.z;
      if (dx * dx + dy * dy + dz * dz > radiusSq) continue;

      core.setCollected(true);
      this.coresCollected += 1;
      this.world.fx.burst(core.group.position, core.kind === 'key' ? 0xffc85a : 0x6ff2ff, 30, 4.2);
      this.audio.collect(this.coresCollected);
      this.hud.setCores(this.coresCollected, total);

      if (this.coresCollected >= total) {
        if (escape) {
          this.world.exit?.setUnlocked(true);
          this.hud.setObjective(this.world.objective.unlocked, true);
          this.hud.toast('All key cards found — the gate is open!', { duration: 3000 });
          if (this.world.exit) {
            this.world.fx.burst(
              new THREE.Vector3(this.world.exit.x, this.world.exit.y + 1.2, this.world.exit.z),
              0x6dffa8,
              44,
              5,
            );
          }
          this.audio.beaconOnline?.();
        } else {
          this.world.beacon.setActive(true);
          this.audio.beaconOnline();
          this.hud.setObjective(this.world.objective.unlocked, true);
          this.hud.toast('All cores secured — get back to the beacon!', { duration: 3000 });
          this.world.fx.burst(this.world.beacon.position.clone().setY(1.2), 0x9d8bff, 40, 5);
        }
      } else {
        const label = escape ? 'Key card' : 'Power core';
        this.hud.setObjective(`${this.world.objective.initial} — ${this.coresCollected}/${total}`, false);
        this.hud.toast(`${label} secured — ${this.coresCollected}/${total}`, { duration: 1800 });
      }
    }
  }

  /**
   * 手电筒光锥内的哨兵 index 集合。只有"正在追人"的哨兵会被定住（world.js 里判断），
   * 白天正常守点的哨兵照不照都照常巡逻；钥匙被拿走后转为追人的哨兵同样吃手电筒。
   * three.js 的 SpotLight.angle 是光锥半角，所以点积阈值取 cos(angle)。
   */
  _sentriesLitByFlashlight() {
    const lit = new Set();
    if (!this.flashlightOn || !this.flashlight) return lit;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const minDot = Math.cos(CONFIG.flashlight.angle);
    const toSentry = new THREE.Vector3();
    for (const sentry of this.world.sentries) {
      toSentry.copy(sentry.pos).sub(this.camera.position);
      const distance = toSentry.length();
      if (distance > CONFIG.flashlight.distance || distance < 0.001) continue;
      if (toSentry.divideScalar(distance).dot(forward) >= minDot) lit.add(sentry.index);
    }
    return lit;
  }

  _updateSentries(dt) {
    // 自动演示只展示动线，不参与伤害判定：守卡哨兵会把演示撞飞，
    // 直接把 85 点路线拖到超时（实测撞一次就慢 10 s 以上）。
    if (this.mode === 'demo') {
      this.audio.setDanger(0);
      return;
    }
    let nearest = Infinity;
    for (const sentry of this.world.sentries) {
      const distance = this.player.center.distanceTo(sentry.pos);
      nearest = Math.min(nearest, distance);
      if (this.player.invulnerable > 0 || distance > CONFIG.sentry.hitRadius) continue;

      const dx = this.player.pos.x - sentry.pos.x;
      const dz = this.player.pos.z - sentry.pos.z;
      const length = Math.hypot(dx, dz) || 1;
      // 只有距离足够远时方向才稳定；哨兵贴到身上时方向会随机跳，
      // 玩家被朝随机方向反复弹飞，看起来就是"视角失控"。兜底给一个固定方向。
      const knockDir = length > 0.25
        ? { x: dx / length, z: dz / length }
        : { x: Math.sin(this.camYaw + Math.PI), z: Math.cos(this.camYaw + Math.PI) };
      this.player.vel.x += knockDir.x * CONFIG.sentry.knockbackHorizontal;
      this.player.vel.z += knockDir.z * CONFIG.sentry.knockbackHorizontal;
      this.player.vel.y = Math.max(this.player.vel.y, CONFIG.sentry.knockbackVertical);
      this.player.onGround = false;
      this.player.invulnerable = CONFIG.sentry.invulnerableTime;

      this.battery = Math.max(0, this.battery - CONFIG.battery.hitDamage);
      this.hud.setBattery(this.battery, CONFIG.battery.max);
      this.hud.flashHit();
      this.hud.toast('Sentry hit — battery drained', { warn: true });
      this.audio.hit();
      this.shake = 0.55;
      this.debugCounters.hits += 1;
      this.world.fx.burst(sentry.pos.clone(), 0xff4b6a, 16, 3.2);
    }

    // Danger hum rises as an enemy gets close (0 = safe, 1 = on top of us).
    this.audio.setDanger(clamp(1 - nearest / 9, 0, 1) * 0.85);
  }

  _knockPlayer(source, horizontal = 8.5, vertical = 4.8) {
    const dx = this.player.pos.x - source.pos.x;
    const dz = this.player.pos.z - source.pos.z;
    const length = Math.hypot(dx, dz) || 1;
    const dirX = length > 0.2 ? dx / length : Math.sin(this.camYaw + Math.PI);
    const dirZ = length > 0.2 ? dz / length : Math.cos(this.camYaw + Math.PI);
    this.player.vel.x += dirX * horizontal;
    this.player.vel.z += dirZ * horizontal;
    this.player.vel.y = Math.max(this.player.vel.y, vertical);
    this.player.onGround = false;
    this.player.invulnerable = CONFIG.sentry.invulnerableTime;
    this.shake = 0.95;
    this.hud.flashHit?.();
    this.hud.toast('你被爆炸抛飞了！', { warn: true, duration: 1600 });
  }

  _updateFall() {
    const defense = this.defense;
    if (defense) {
      const fallY = this.world.map?.void?.fallY ?? -4;
      if (this.player.pos.y > fallY) return;
      if (defense.goldDestroyed) {
        this.voidWin = true;
        this.hud.toast('你与金钥匙一起跌入虚空……', { duration: 2600 });
        this._win();
        return;
      }
      this.player.pos.copy(this.world.spawn);
      this.player.vel.set(0, 0, 0);
      this.player.onGround = true;
      this.player.invulnerable = 1.0;
      this.hud.toast('还没有值得殉葬的钥匙——你被拉回了校园。', { warn: true, duration: 2200 });
      this.audio.fall?.();
      this.shake = 0.35;
      this.debugCounters.falls += 1;
      return;
    }

    const limit = this.world.fallLimit ?? CONFIG.world.fallLimit;
    if (this.player.pos.y > limit) return;
    this._releaseZipline(false);
    this.player.pos.copy(this.world.spawn);
    this.player.vel.set(0, 0, 0);
    this.player.onGround = true;
    this.player.invulnerable = 1.0;
    this.battery = Math.max(0, this.battery - CONFIG.battery.fallCost);
    this.hud.setBattery(this.battery, CONFIG.battery.max);
    this.hud.toast('Fell off the vault — respawned at the beacon (−8% battery)', { warn: true });
    this.audio.fall();
    this.shake = 0.35;
    this.debugCounters.falls += 1;
    if (this.battery <= 0) this._fail();
  }

  _checkWin() {
    if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
    const beacon = this.world.beacon;
    const distance = Math.hypot(this.player.pos.x - beacon.position.x, this.player.pos.z - beacon.position.z);
    if (distance > beacon.radius || this.player.pos.y > beacon.position.y + 2.2) return;
    this._win();
  }

  /** Escape maps: walk into the exit zone with every key card collected. */
  _checkExit() {
    const exit = this.world.exit;
    if (!exit) return;
    if (!exit.contains(this.player.pos)) {
      this.exitHintShown = false;
      this.gateRepeatHint = false;
      return;
    }
    if (!exit.unlocked) {
      if (this.world.map?.keyTest) {
        if (this._tryGate()) this._win();
        return;
      }
      if (!this.exitHintShown) {
        this.exitHintShown = true;
        const missing = Math.max(0, this.world.coreTotal - this.coresCollected);
        this.hud.toast(`${exit.label} is locked — ${missing} key card(s) missing`, { warn: true, duration: 2300 });
      }
      return;
    }
    this._win();
  }

  _endingCopy() {
    const end = this.world.map?.end;
    if (end) {
      return { eyebrow: end.eyebrow, title: end.winTitle ?? end.title, text: end.winText ?? end.text };
    }
    return this.world.map?.ending ?? null;
  }

  _win() {
    this._setFlashlight(false);
    this.roar?.reset();
    this.roarMarkers.clear();
    this.hud.hideKeyMarkers?.();
    this.hud.paintRoar?.(null, false);
    this.kickT = -1;
    if (this.boot) this.boot.visible = false;
    this.state = STATE.WIN;
    if (this.ghost) this.ghost.group.visible = false;
    if (this.fiveNights) this.fiveNights.group.visible = false;
    this.keys.clear();
    this._releasePointerLock();
    this._syncCursor();
    const timeText = formatTime(this.elapsed);
    const timeRate = this.world.map?.score?.timeRate ?? 4;
    const score = Math.max(
      0,
      Math.round(1200 - this.elapsed * timeRate - (CONFIG.battery.max - this.battery) * 3 + this.coresCollected * 40),
    );

    const burstAt = this.world.goal === 'escape' || this.world.goal === 'destroy'
      ? new THREE.Vector3(this.world.exit?.x ?? this.player.pos.x, (this.world.exit?.y ?? 0) + 1.4, this.world.exit?.z ?? this.player.pos.z)
      : this.world.beacon.position.clone().setY(1.4);
    this.world.fx.burst(burstAt, this.world.goal === 'escape' ? 0x6dffa8 : this.world.goal === 'destroy' ? 0xc07cff : 0x6ff2ff, 60, 6);
    this.audio.win();
    this.audio.setDanger(0);
    this.hud.setDemoBadge(false);
    for (const robot of this.defense?.robots ?? []) robot.setActive(false);
    if (this.defense?.teacher) this.defense.teacher.root.visible = false;

    let ending = this._endingCopy();
    if (this.world.goal === 'destroy') {
      const bestKey = this.world.map?.defense?.bestKey ?? 'gbu-defense-best';
      const previous = readBestTime(bestKey);
      const best = previous == null || this.elapsed < previous ? this.elapsed : previous;
      writeBestTime(bestKey, best);
      ending = {
        ...(ending ?? {}),
        text: `${ending?.text ?? '金钥匙已销毁。'} 用时 ${this.elapsed.toFixed(1)}s${previous != null ? ` · 最佳 ${best.toFixed(1)}s` : ' · 首次完成'}。`,
      };
    }

    this.hud.showScreen('end');
    this.hud.showEnd({
      won: true,
      timeText,
      cores: this.coresCollected,
      total: this.world.coreTotal,
      battery: this.battery,
      score,
      showDemoButton: this.mode !== 'demo' && Boolean(this.demoRoute),
      nextLevel: nextLevelAfter(this.mapId),
      ending,
    });

    if (this.mode === 'demo') {
      this.endTimer = CONFIG.demo.returnToMenuDelay;
      this.hud.setMenuNote('Demo finished — press Start Run to play, or Watch Demo again.', true);
      document.getElementById('end-text').textContent = 'Demo complete. Returning to the menu…';
    }
  }

  startNextLevel() {
    const next = nextLevelAfter(this.mapId);
    if (!next) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('map');
    url.searchParams.set('level', String(next.order));
    url.searchParams.set('autostart', '1');
    if (this.hardMode) url.searchParams.set('hard', '1');
    else url.searchParams.delete('hard');
    window.location.href = url.toString();
  }

  _flashlightHitsPoint(point) {
    if (!this.flashlightOn || !this.world.map?.flashlight) return false;
    const distance = this.camera.position.distanceTo(point);
    if (distance > (CONFIG.flashlight?.range ?? 26)) return false;
    const dx = point.x - this.camera.position.x;
    const dy = point.y - this.camera.position.y;
    const dz = point.z - this.camera.position.z;
    const length = Math.hypot(dx, dy, dz) || 1;
    const fx = -Math.sin(this.camYaw) * Math.cos(this.camPitch);
    const fy = Math.sin(this.camPitch);
    const fz = -Math.cos(this.camYaw) * Math.cos(this.camPitch);
    return (dx / length) * fx + (dy / length) * fy + (dz / length) * fz > 0.9;
  }

  _pinPlayer(seconds = 2.5) {
    if (this.playerPinned > 0) return;
    this.playerPinned = seconds;
    this.player.invulnerable = Math.max(this.player.invulnerable, seconds + 1.2);
    this.shake = Math.max(this.shake, 0.8);
    this.hud.flashHit?.();
    this.hud.toast('白衣鬼把你按倒在地！', { warn: true, duration: 2400 });
    this.audio.hit?.();
  }

  _updateGhost(dt, night) {
    if (!this.ghost) return;
    const point = this.ghost.pos.clone?.() ?? new THREE.Vector3(this.ghost.pos.x, 1.2, this.ghost.pos.z);
    point.y = 1.2;
    const lit = this._flashlightHitsPoint(point);
    this.ghost.update(dt, this.player, night, lit, this, this.hardMode ? Infinity : this.ghost.chaseRange);
    const distance = this.ghost.distanceTo(this.player);
    if (distance < 0.9 && this.ghost.cooldown <= 0 && this.playerPinned <= 0) {
      this.ghost.cooldown = 12;
      this._pinPlayer(2.5);
    }
  }

  _updateFiveNights(dt, night) {
    if (!this.fiveNights) return;
    const always = this.fiveNightsAlways === true || this.world.map?.fiveNightsAlways === true;
    if (!always && !this.hardMode) {
      this.fiveNights.group.visible = false;
      return;
    }
    this.fiveNights.update(dt, this.player, night, 1, this.hardMode ? 1.1 : 1);
    if (!this.fiveNights.active || this.fiveNights.animating) return;
    if (this.fiveNights.distanceToPlayer(this.player) > STALKER_HIT_DISTANCE) return;
    if (this.fiveNights.faceDot(this.player, this.camYaw) >= STALKER_FRONT_DOT) {
      this.fiveNights.triggerElimination();
      this._fail('五夜人形在夜里找到了你。', '五夜人形');
    } else {
      this.fiveNights.hideFor(5);
    }
  }

  _updateStalkerEncounter(dt) {
    const stalker = this.world.stalker;
    if (!stalker || this.mapId !== 'forest') return;
    if (this.eliminationPending < 0) {
      this.eliminationPending += dt;
      if (this.eliminationPending >= 0) this._fail('USB interface compromised — protect the USB interface on your face.');
      return;
    }
    if (!stalker.active || stalker.animating) return;
    const distance = stalker.distanceToPlayer(this.player);
    if (distance > STALKER_HIT_DISTANCE) return;
    const facingDot = stalker.faceDot(this.player, this.camYaw);
    if (facingDot >= STALKER_FRONT_DOT) {
      if (stalker.triggerElimination()) {
        this.eliminationPending = -2.1;
        this.audio.elimination?.();
        this.audio.shutdownBeep?.();
        this.hud.startShutdown?.();
        this.shake = 0.9;
      }
    } else {
      stalker.hideFor(5);
      this.hud.toast('The figure vanished behind you…', { warn: true, duration: 1500 });
    }
  }

  _fail(failureText = null, failureTitle = null) {
    this._setFlashlight(false);
    this.roar?.reset();
    this.roarMarkers.clear();
    this.hud.hideKeyMarkers?.();
    this.hud.paintRoar?.(null, false);
    this.kickT = -1;
    if (this.boot) this.boot.visible = false;
    if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
    this.state = STATE.FAIL;
    if (this.ghost) this.ghost.group.visible = false;
    if (this.fiveNights) this.fiveNights.group.visible = false;
    this.keys.clear();
    this._releasePointerLock();
    this._syncCursor();
    if (!failureText) this.audio.fail();
    this.audio.setDanger(0);
    this.hud.setDemoBadge(false);
    this.hud.showScreen('end');
    this.hud.showEnd({
      won: false,
      timeText: formatTime(this.elapsed),
      cores: this.coresCollected,
      total: this.world.coreTotal,
      battery: this.battery,
      score: 0,
      showDemoButton: this.mode !== 'demo' && Boolean(this.demoRoute),
      failureTitle: failureTitle ?? (failureText ? 'USB EXECUTION' : null),
      failureText,
    });
    if (this.mode === 'demo') {
      this.endTimer = CONFIG.demo.returnToMenuDelay;
      document.getElementById('end-text').textContent = 'Demo ended early. Returning to the menu…';
    }
  }

  /* --------------------------------------------------------------- camera */

  _updateCamera(dt) {
    const target = this.tmpVec.copy(this.player.pos);
    target.y += CONFIG.camera.height;

    if (this.state === STATE.MENU) {
      // Slow orbit over the vault so the menu shows the actual level.
      const yaw = this.clockTime * 0.075;
      const distance = 17;
      const pitch = 0.4;
      const focus = this.world.beacon.position.clone().setY(1.6);
      const desired = new THREE.Vector3(
        focus.x + Math.sin(yaw) * Math.cos(pitch) * distance,
        Math.max(4.5, focus.y + Math.sin(pitch) * distance),
        focus.z + Math.cos(yaw) * Math.cos(pitch) * distance,
      );
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 1.5));
      this.smoothTarget.lerp(focus, 1 - Math.exp(-dt * 2));
      this.camera.lookAt(this.smoothTarget);

      return;
    }

    const demo = this.state === STATE.DEMO || (this.mode === 'demo' && (this.state === STATE.WIN || this.state === STATE.FAIL));

    // Human play is strictly first-person. Any stale wheel/zoom value must not
    // re-enable the third-person follow/lag path.
    if (this.mode === 'playing') this.camDist = 0;

    if (!demo && this.mode === 'playing') {
      // First person: no smoothing at all. The camera is placed and oriented
      // exactly from camYaw/camPitch every frame, so the view is 1:1 with the
      // mouse — move the mouse by N pixels, turn by N*k radians, and it stops
      // the instant the mouse stops.
      const eye = this.tmpVec.copy(this.player.pos);
      const prone = this.playerPinned > 0;
      eye.y += CONFIG.camera.height - (prone ? 1.05 : 0);
      this.camera.position.copy(eye);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(prone ? -0.3 : this.camPitch, this.camYaw, prone ? -1.15 : 0);
      this.smoothTarget.copy(eye);
      return;
    }

    if (demo) {
      this.camYaw = this.player.heading + Math.PI + Math.sin(this.clockTime * 0.35) * 0.22;
      this.camPitch = CONFIG.demo.cameraPitch;
    } else if (this.manualLookTimer <= 0 && this.player.speed > 2) {
      const forwardX = -Math.sin(this.camYaw);
      const forwardZ = -Math.cos(this.camYaw);
      const moveLength = this.player.speed || 1;
      const dot = (this.player.vel.x * forwardX + this.player.vel.z * forwardZ) / moveLength;
      if (dot > 0.72) this.camYaw = lerpAngle(this.camYaw, this.player.heading + Math.PI, 1 - Math.exp(-dt * CONFIG.camera.followLag));
    }

    const distance = this._cameraDistance(target);
    const cosPitch = Math.cos(this.camPitch);
    const offset = new THREE.Vector3(
      Math.sin(this.camYaw) * cosPitch * distance,
      Math.sin(this.camPitch) * distance,
      Math.cos(this.camYaw) * cosPitch * distance,
    );

    const desired = target.clone().add(offset);
    const follow = 1 - Math.exp(-dt * 9);
    this.camera.position.lerp(desired, follow);
    this.camera.position.y = Math.max(this.camera.position.y, target.y - 2.2);
    this.smoothTarget.lerp(target, 1 - Math.exp(-dt * 13));

    if (this.shake > 0.001) {
      this.shake *= Math.exp(-dt * 7);
      const amount = this.shake * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * amount;
      this.camera.position.y += (Math.random() - 0.5) * amount;
      this.camera.position.z += (Math.random() - 0.5) * amount;
    }

    this.camera.lookAt(this.smoothTarget);

  }

  /** Shorten the boom when a platform is between the camera and the player. */
  _cameraDistance(target) {
    const cosPitch = Math.cos(this.camPitch);
    const dir = new THREE.Vector3(
      Math.sin(this.camYaw) * cosPitch,
      Math.sin(this.camPitch),
      Math.cos(this.camYaw) * cosPitch,
    );
    let allowed = this.camDist;
    const sample = new THREE.Vector3();
    for (let t = 0.2; t <= 1.0001; t += 0.1) {
      sample.copy(target).addScaledVector(dir, this.camDist * t);
      if (this._insideAnySolid(sample)) {
        allowed = Math.max(1.6, this.camDist * (t - 0.1));
        break;
      }
    }
    return allowed;
  }

  _insideAnySolid(point) {
    const pad = 0.28;
    for (const box of this.world.solids) {
      if (
        point.x > box.min.x - pad &&
        point.x < box.max.x + pad &&
        point.y > box.min.y - pad &&
        point.y < box.max.y + pad &&
        point.z > box.min.z - pad &&
        point.z < box.max.z + pad
      ) {
        return true;
      }
    }
    return false;
  }

  /* ---------------------------------------------------------------- debug */

  /** Snapshot used by the automated check script (see tools/check-game.mjs). */
  debugState() {
    return {
      state: this.state,
      mode: this.mode,
      mapId: this.world.mapId,
      goal: this.world.goal,
      hardMode: this.hardMode,
      defense: this.defense?.debug?.() ?? null,
      elapsed: Number(this.elapsed.toFixed(2)),
      battery: Number(this.battery.toFixed(1)),
      cores: this.coresCollected,
      coreTotal: this.world.coreTotal,
      batteryBudget: this.world.battery ?? null,
      beaconActive: this.world.beacon.active,
      exitUnlocked: this.world.exit ? this.world.exit.unlocked : null,
      zipline: this.zip.active ? { active: true, t: Number(this.zip.t.toFixed(2)), label: this.zip.line?.label ?? '' } : { active: false },
      ziplines: (this.world.ziplines ?? []).length,
      solids: this.world.solids.length,
      flashlight: { available: this.flashlightAvailable, on: this.flashlightOn, drain: this.flashlightOn ? CONFIG.flashlight.drain : 0 },
      night: Number((this.world.nightLevel ?? 0).toFixed(3)),
      roar: this.roar
        ? {
            ...this.roar.debug(),
            markers: this.roarMarkers.size,
            trueKey: this.gbuRun ? this.gbuRun.trueIndex + 1 : null,
            tested: this.gbuRun ? [...this.gbuRun.tested].map((i) => i + 1) : [],
            solved: this.gbuRun ? this.gbuRun.solved : null,
          }
        : null,
      gbu: this.world.mapId.startsWith('gbu')
        ? {
            cameraFar: this.camera.far,
            skyRadius: Number((this.world.skyRadius ?? 0).toFixed(1)),
            fogDensity: this.scene.fog?.density ?? null,
            exits: this.world.exit ? { unlocked: this.world.exit.unlocked, label: this.world.exit.label } : null,
            heldKey: this.heldKey ? { index: this.heldKey.index + 1, label: this.heldKey.label } : null,
            foundKeys: [...this.foundKeys].map((i) => i + 1),
          }
        : null,
      students: this.students.map((student) => ({
        ...student.debug(),
        distance: Number(student.distanceTo(this.player.pos).toFixed(2)),
      })),
      kick: {
        active: this.kickT >= 0,
        cooldown: Number(this.kickCooldown.toFixed(2)),
        hits: this.debugCounters.kicks,
      },
      sentries: (this.world.sentries ?? []).map((s) => ({
        index: s.index,
        frozen: Boolean(s.frozen),
        pos: [Number(s.pos.x.toFixed(2)), Number(s.pos.y.toFixed(2)), Number(s.pos.z.toFixed(2))],
      })),
      position: [Number(this.player.pos.x.toFixed(2)), Number(this.player.pos.y.toFixed(2)), Number(this.player.pos.z.toFixed(2))],
      counters: { ...this.debugCounters },
      demoWaypoint: this.bot.index,
      demoFinished: this.bot.finished,
    };
  }
}

function readHardMode() {
  try {
    const params = new URLSearchParams(location.search);
    if (params.get('hard') === '1') return true;
    if (params.get('hard') === '0') return false;
    return localStorage.getItem('gbu-hard-mode') === '1';
  } catch {
    return false;
  }
}

function readBestTime(key) {
  try {
    const value = Number.parseFloat(localStorage.getItem(key) ?? '');
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function writeBestTime(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* private mode: best time is optional */
  }
}

function isEditableTarget(target) {
  return Boolean(target && (target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT'));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
