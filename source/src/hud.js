/**
 * Core Run — HUD and screen layer.
 * Thin wrapper over the DOM in index.html; no game logic lives here.
 */

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.root = $('hud');
    this.pipsRoot = $('core-pips');
    this.coreCount = $('core-count');
    this.objectiveEl = $('objective');
    this.timerEl = $('timer');
    this.batteryFill = $('battery-fill');
    this.batteryPct = $('battery-pct');
    this.toastEl = $('toast');
    this.demoBadge = $('demo-badge');
    this.flashEl = $('flash');
    this.hintEl = document.querySelector('.hint');
    this.roarBar = $('roar-bar');
    this.roarFill = this.roarBar?.querySelector('.roar-bar-fill');
    this.roarNeedles = {
      white: this.roarBar?.querySelector('.roar-needle-white'),
      red: this.roarBar?.querySelector('.roar-needle-red'),
      gray: this.roarBar?.querySelector('.roar-needle-gray'),
    };
    this.keyMarkers = $('key-markers');
    this.coresLabel = $('cores-label');
    this.hotbar = $('hotbar');
    this.destroyBar = $('destroy-bar');
    this.destroyFill = $('destroy-fill');
    this.destroyText = $('destroy-text');
    this.destroyTicks = $('destroy-ticks');

    this.screens = {
      menu: $('menu'),
      pause: $('pause'),
      end: $('end'),
    };

    this.menuNote = $('menu-note');
    this.endEyebrow = $('end-eyebrow');
    this.endTitle = $('end-title');
    this.endText = $('end-text');
    this.statTime = $('stat-time');
    this.statCores = $('stat-cores');
    this.statBattery = $('stat-battery');
    this.statScore = $('stat-score');
    this.btnEndDemo = $('btn-end-demo');
    this.btnNextLevel = $('btn-next-level');

    this.pips = [];
    this._toastTimer = 0;
    this._lastBatteryClass = '';
    this._timerText = '';
    this._coresText = '';
  }

  /* ------------------------------------------------------------- core pips */

  buildCores(total) {
    this.pipsRoot.innerHTML = '';
    this.pips = [];
    for (let i = 0; i < total; i += 1) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      this.pipsRoot.appendChild(pip);
      this.pips.push(pip);
    }
  }

  setCores(count, total) {
    const text = `${count}/${total}`;
    if (text !== this._coresText) {
      this.coreCount.textContent = text;
      this._coresText = text;
    }
    for (let i = 0; i < this.pips.length; i += 1) {
      this.pips[i].classList.toggle('on', i < count);
    }
  }

  setCoresLabel(text = 'Cores') {
    if (this.coresLabel) this.coresLabel.textContent = text;
  }

  setInventory(inventory) {
    if (!this.hotbar || !inventory) return;
    this.hotbar.innerHTML = '';
    for (let i = 0; i < inventory.slots.length; i += 1) {
      const slot = inventory.slots[i];
      const el = document.createElement('div');
      el.className = `hotbar-slot${i === inventory.selected ? ' is-selected' : ''}${slot ? '' : ' is-empty'}`;
      if (slot) {
        el.style.setProperty('--slot-color', slotColor(slot.type));
        el.innerHTML = `<span class="hotbar-key">${i + 1}</span><span class="hotbar-icon">${slotIcon(slot.type)}</span><span class="hotbar-name">${slotName(slot.type)}</span><span class="hotbar-count">×${slot.count}</span>`;
      } else {
        el.innerHTML = `<span class="hotbar-key">${i + 1}</span><span class="hotbar-empty">空</span>`;
      }
      this.hotbar.appendChild(el);
    }
    this.hotbar.classList.remove('is-hidden');
  }

  setDestroyBar(terminal, heldKey) {
    if (!this.destroyBar) return;
    const active = terminal?.activeKey != null && heldKey;
    this.destroyBar.classList.toggle('is-hidden', !active);
    if (!active) return;
    const progress = Math.min(60, terminal.activeProgress ?? 0);
    const checkpoint = Math.min(60, terminal.activeCheckpoint ?? 0);
    if (this.destroyFill) this.destroyFill.style.width = `${(progress / 60) * 100}%`;
    if (this.destroyText) this.destroyText.textContent = `销毁 ${progress.toFixed(1)}s / 60s · 检查点 ${checkpoint}s`;
    if (this.destroyTicks && !this.destroyTicks.childElementCount) {
      for (let i = 1; i <= 5; i += 1) {
        const tick = document.createElement('span');
        tick.className = 'destroy-tick';
        tick.style.left = `${(i * 10 / 60) * 100}%`;
        this.destroyTicks.appendChild(tick);
      }
    }
  }

  paintRoar(snapshot = {}, visible = true, opacity = 1) {
    if (!this.roarBar) return;
    snapshot = snapshot ?? {};
    this.roarBar.classList.toggle('is-hidden', !visible);
    this.roarBar.style.opacity = String(Math.max(0, Math.min(1, opacity)));
    const raw = (key) => Math.max(0, Math.min(1, Number(snapshot[key] ?? snapshot.pointer) || 0));
    const pointer = raw('pointer');
    const red = raw('red');
    const gray = raw('gray');
    const state = snapshot.state;
    const fill = state === 'charging' ? pointer : state === 'roaring' ? red : state === 'recovering' ? gray : 0;
    if (this.roarFill) this.roarFill.style.width = `${fill * 100}%`;
    if (this.roarNeedles.white) this.roarNeedles.white.style.left = `${pointer * 100}%`;
    if (this.roarNeedles.red) this.roarNeedles.red.style.left = `${red * 100}%`;
    if (this.roarNeedles.gray) this.roarNeedles.gray.style.left = `${gray * 100}%`;
  }

  showKeyMarkers(markers = []) {
    if (!this.keyMarkers) return;
    this.keyMarkers.innerHTML = '';
    for (const marker of markers) {
      const el = document.createElement('span');
      el.className = `key-marker${marker?.nearest ? ' is-nearest' : ''}`;
      const angle = Number(marker?.angle) || 0;
      const x = 50 + Math.sin(angle) * 38;
      const y = 50 - Math.cos(angle) * 28;
      el.style.left = `${Math.max(5, Math.min(95, x))}%`;
      el.style.top = `${Math.max(18, Math.min(82, y))}%`;
      el.textContent = marker?.label ?? marker?.key ?? 'KEY';
      el.title = marker?.nearest ? 'Nearest key' : 'Key in roar range';
      this.keyMarkers.appendChild(el);
    }
    this.keyMarkers.setAttribute('aria-hidden', markers.length ? 'false' : 'true');
  }

  hideKeyMarkers() {
    if (!this.keyMarkers) return;
    this.keyMarkers.innerHTML = '';
    this.keyMarkers.setAttribute('aria-hidden', 'true');
  }


  setBattery(value, max) {
    const ratio = Math.max(0, Math.min(1, value / max));
    this.batteryFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    this.batteryPct.textContent = `${Math.max(0, Math.round(value))}%`;

    let cls = '';
    if (ratio <= 0.12) cls = 'is-critical';
    else if (ratio <= 0.25) cls = 'is-low';
    if (cls !== this._lastBatteryClass) {
      this.batteryFill.classList.remove('is-low', 'is-critical');
      if (cls) this.batteryFill.classList.add(cls);
      this._lastBatteryClass = cls;
    }
  }

  /* --------------------------------------------------------------- others */

  setTimer(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const mm = Math.floor(total / 60);
    const ss = String(total % 60).padStart(2, '0');
    const text = `${mm}:${ss}`;
    if (text !== this._timerText) {
      this.timerEl.textContent = text;
      this._timerText = text;
    }
  }

  setObjective(text, hot = false) {
    if (this.objectiveEl.textContent !== text) this.objectiveEl.textContent = text;
    this.objectiveEl.classList.toggle('is-hot', hot);
  }

  toast(text, { warn = false, duration = 2200 } = {}) {
    this.toastEl.textContent = text;
    this.toastEl.classList.toggle('is-warn', warn);
    this.toastEl.classList.add('is-visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-visible'), duration);
  }

  hideToast() {
    clearTimeout(this._toastTimer);
    this.toastEl.classList.remove('is-visible');
  }

  flashHit() {
    this.flashEl.classList.add('is-on');
    clearTimeout(this._flashTimer);
    this._flashTimer = window.setTimeout(() => this.flashEl.classList.remove('is-on'), 260);
  }

  setDemoBadge(visible) {
    this.demoBadge.classList.toggle('is-hidden', !visible);
  }

  /** Fade the control hints once the player has had a moment to read them. */
  fadeHints(after = 12000) {
    this.hintEl.classList.remove('is-faded');
    clearTimeout(this._hintTimer);
    this._hintTimer = window.setTimeout(() => this.hintEl.classList.add('is-faded'), after);
  }

  /* -------------------------------------------------------------- screens */

  showHud(visible) {
    this.root.classList.toggle('is-hidden', !visible);
  }

  showScreen(name) {
    for (const [key, element] of Object.entries(this.screens)) {
      element.classList.toggle('is-hidden', key !== name);
    }
  }

  /** Show the run-summary screen. */
  showEnd({ won, timeText, cores, total, battery, score, showDemoButton = true, nextLevel = null, failureTitle = null, failureText = null, ending = null }) {
    this.endEyebrow.textContent = won ? (ending?.eyebrow ?? 'Beacon restored') : 'Run failed';
    this.endTitle.textContent = won ? (ending?.title ?? 'Vault online') : (failureTitle || 'Battery depleted');
    this.endText.textContent = won
      ? (ending?.text ?? 'All five power cores are back in the beacon. The vault holds for another cycle.')
      : (failureText || 'The courier body shut down before the cores were delivered. Try a shorter route.');
    this.statTime.textContent = timeText;
    this.statCores.textContent = `${cores}/${total}`;
    this.statBattery.textContent = `${Math.max(0, Math.round(battery))}%`;
    this.statScore.textContent = String(score);
    this.btnEndDemo.classList.toggle('is-hidden', !showDemoButton);
    this.btnNextLevel.classList.toggle('is-hidden', !(won && nextLevel));
    this.showScreen('end');
  }

  startShutdown() {
    document.body.classList.add('crt-shutdown');
    window.setTimeout(() => document.body.classList.remove('crt-shutdown'), 2100);
  }

  setMenuNote(text, hot = false) {
    this.menuNote.textContent = text;
    this.menuNote.classList.toggle('is-hot', hot);
  }
}

const SLOT_INFO = {
  emp: { name: 'EMP', icon: 'EMP', color: '#66d9ff' },
  dash: { name: '冲刺剂', icon: '>>', color: '#ffd166' },
  repair: { name: '维修包', icon: '+', color: '#8dffb0' },
};
const slotName = (type) => SLOT_INFO[type]?.name ?? type;
const slotIcon = (type) => SLOT_INFO[type]?.icon ?? '?';
const slotColor = (type) => SLOT_INFO[type]?.color ?? '#ffffff';

/* ------------------------------------------------------------ audio bar */

export function bindAudioControls(audio) {
  const muteButton = $('btn-mute');
  const slider = $('volume');
  const label = $('volume-label');
  const iconSound = $('icon-sound');
  const iconMuted = $('icon-muted');

  slider.value = String(Math.round(audio.volume * 100));
  label.textContent = String(Math.round(audio.volume * 100));

  const paint = () => {
    const muted = audio.muted || audio.volume === 0;
    muteButton.classList.toggle('is-muted', muted);
    muteButton.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    muteButton.title = muted ? 'Unmute (M)' : 'Mute (M)';
    iconSound.classList.toggle('is-hidden', muted);
    iconMuted.classList.toggle('is-hidden', !muted);
  };

  slider.addEventListener('input', () => {
    audio.setVolume(Number.parseFloat(slider.value) / 100);
    label.textContent = String(Math.round(audio.volume * 100));
    paint();
  });

  muteButton.addEventListener('click', () => {
    audio.toggleMute();
    paint();
  });

  paint();

  return {
    paint,
    setValue(value) {
      slider.value = String(Math.round(value * 100));
      label.textContent = String(Math.round(value * 100));
      paint();
    },
  };
}
