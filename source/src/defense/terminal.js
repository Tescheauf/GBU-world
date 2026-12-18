/**
 * Per-key destruction terminal.
 *
 * Each key has its own 0..60s clock. Only 10/20/30/40/50 are safe checkpoints;
 * any interruption snaps the active key back to its last checkpoint.
 */

export class DestroyTerminal {
  constructor({ seconds = 60, checkpointSeconds = 10, trueKeyIndex = 0 } = {}) {
    this.seconds = seconds;
    this.checkpointSeconds = checkpointSeconds;
    this.trueKeyIndex = trueKeyIndex;
    this.progress = new Map();
    this.checkpoint = new Map();
    this.destroyed = new Set();
    this.activeKey = null;
    this.totalTime = 0;
  }

  get goldDestroyed() {
    return this.destroyed.has(this.trueKeyIndex);
  }

  get activeProgress() {
    return this.activeKey == null ? 0 : (this.progress.get(this.activeKey) ?? 0);
  }

  get activeCheckpoint() {
    return this.activeKey == null ? 0 : (this.checkpoint.get(this.activeKey) ?? 0);
  }

  rollback(index) {
    if (index == null || this.destroyed.has(index)) return;
    const saved = this.checkpoint.get(index) ?? 0;
    this.progress.set(index, saved);
  }

  interrupt(reason = 'stop') {
    if (this.activeKey != null) this.rollback(this.activeKey);
    this.activeKey = null;
    return reason;
  }

  update(dt, ctx) {
    const { player, heldKey, inside, holdingE, down } = ctx;
    const valid = Boolean(inside && heldKey && holdingE && !down);
    if (!valid) {
      this.interrupt('leave');
      return null;
    }

    const index = heldKey.index;
    if (this.destroyed.has(index)) return null;
    if (this.activeKey != null && this.activeKey !== index) this.rollback(this.activeKey);
    this.activeKey = index;

    let value = (this.progress.get(index) ?? 0) + dt;
    value = Math.min(this.seconds, value);
    this.progress.set(index, value);
    this.totalTime += dt;

    const checkpoint = Math.min(50, Math.floor(value / this.checkpointSeconds) * this.checkpointSeconds);
    if (checkpoint > (this.checkpoint.get(index) ?? 0)) this.checkpoint.set(index, checkpoint);

    if (value >= this.seconds) {
      this.destroyed.add(index);
      this.progress.set(index, this.seconds);
      this.checkpoint.set(index, this.seconds);
      this.activeKey = null;
      return { completed: index, gold: index === this.trueKeyIndex };
    }

    return {
      progress: value,
      checkpoint: this.checkpoint.get(index) ?? 0,
      index,
    };
  }

  reset() {
    this.progress.clear();
    this.checkpoint.clear();
    this.destroyed.clear();
    this.activeKey = null;
    this.totalTime = 0;
  }

  debug() {
    return {
      activeKey: this.activeKey,
      progress: Object.fromEntries(this.progress),
      checkpoint: Object.fromEntries(this.checkpoint),
      destroyed: [...this.destroyed],
      goldDestroyed: this.goldDestroyed,
    };
  }
}
