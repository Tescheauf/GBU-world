/**
 * Pure, frame-driven GBU roar state machine.
 *
 * The module deliberately has no dependency on the game, DOM, or a clock.  Feed
 * elapsed seconds to update() from the game loop; omitting update while paused
 * freezes the roar naturally.
 */

const DEFAULT_CONFIG = Object.freeze({
  chargeMin: 0.5,
  chargeMax: 3,
  roarMin: 0.5,
  roarMax: 3,
  cooldownMin: 10,
  cooldownMax: 60,
  rangeMin: 10,
  rangeMax: 300,
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class Roar {
  constructor(config = DEFAULT_CONFIG) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.reset();
  }

  reset() {
    this._state = 'idle';
    this._charge = 0;
    this._q = 0;
    this._roar = 0;
    this._recovery = 0;
    this._roarLeft = 0;
    this._recoverLeft = 0;
    this._pointer = 0;
    this._red = 0;
    this._gray = 0;
    return this;
  }

  get state() { return this._state; }

  get canStart() { return this._state === 'idle' || this._state === 'ready'; }

  /** Begin holding T. */
  start() {
    if (!this.canStart) return false;
    this._state = 'charging';
    this._charge = 0;
    this._q = 0;
    this._roar = 0;
    this._recovery = 0;
    this._roarLeft = 0;
    this._recoverLeft = 0;
    this._pointer = 0;
    this._red = 0;
    this._gray = 0;
    return true;
  }

  /** Stop holding T, starting the roar if the minimum charge was reached. */
  release() {
    if (this._state !== 'charging') return { cancelled: true };
    if (this._charge < this.config.chargeMin) {
      this.cancelCharge();
      return { cancelled: true };
    }

    const charge = clamp(this._charge, this.config.chargeMin, this.config.chargeMax);
    const span = this.config.chargeMax - this.config.chargeMin;
    const q = span > 0 ? clamp((charge - this.config.chargeMin) / span, 0, 1) : 1;
    const roar = this.config.roarMin + (this.config.roarMax - this.config.roarMin) * q;
    const recovery = this.config.cooldownMin + (this.config.cooldownMax - this.config.cooldownMin) * q;
    const range = this.config.rangeMin * Math.pow(this.config.rangeMax / this.config.rangeMin, q);

    this._charge = charge;
    this._q = q;
    this._roar = roar;
    this._recovery = recovery;
    this._roarLeft = roar;
    this._recoverLeft = 0;
    this._pointer = clamp(charge / this.config.chargeMax, 0, 1);
    this._red = this._pointer;
    this._gray = this._pointer;
    this._state = 'roaring';

    return { roar, recovery, range, pointer: this._pointer };
  }

  /** Cancel only an in-progress charge; an active roar/cooldown is untouched. */
  cancelCharge() {
    if (this._state !== 'charging') return false;
    this._state = 'idle';
    this._charge = 0;
    this._q = 0;
    this._pointer = 0;
    this._red = 0;
    this._gray = 0;
    return true;
  }

  /** Advance by elapsed seconds and return the current public snapshot. */
  update(dt = 0) {
    let remaining = Number.isFinite(dt) ? Math.max(0, dt) : 0;

    if (this._state === 'charging') {
      this._charge = clamp(this._charge + remaining, 0, this.config.chargeMax);
      this._pointer = clamp(this._charge / this.config.chargeMax, 0, 1);
      return this._snapshot();
    }

    // Consume excess dt across the roar and recovery boundaries. This keeps
    // low-frame-rate/headless tests deterministic rather than losing time.
    if (this._state === 'roaring') {
      const used = Math.min(remaining, this._roarLeft);
      this._roarLeft -= used;
      remaining -= used;
      this._red = this._roar > 0 ? this._pointer * (this._roarLeft / this._roar) : 0;
      this._gray = this._pointer;
      if (this._roarLeft <= 0) {
        this._roarLeft = 0;
        this._red = 0;
        this._state = 'recovering';
        this._recoverLeft = this._recovery;
      }
    }

    if (this._state === 'recovering') {
      const used = Math.min(remaining, this._recoverLeft);
      this._recoverLeft -= used;
      this._gray = this._recovery > 0 ? this._pointer * (this._recoverLeft / this._recovery) : 0;
      if (this._recoverLeft <= 0) {
        this._recoverLeft = 0;
        this._gray = 0;
        this._state = 'ready';
      }
    }

    return this._snapshot();
  }

  /** Test-only convenience: advance simulated time without a real clock. */
  debugAdvance(seconds) {
    this.update(seconds);
    return this.debug();
  }

  debug() {
    return {
      state: this._state,
      charge: this._charge,
      q: this._q,
      range: this._roar > 0 ? this.config.rangeMin * Math.pow(this.config.rangeMax / this.config.rangeMin, this._q) : 0,
      roarLeft: this._roarLeft,
      recoverLeft: this._recoverLeft,
      pointer: this._pointer,
      red: this._red,
      gray: this._gray,
    };
  }

  _snapshot() {
    return {
      ...this.debug(),
      ready: this._state === 'ready',
    };
  }
}

export default Roar;
