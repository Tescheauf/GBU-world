/**
 * 演示用机器人：沿 waypoint 走，遇到 jump / mount 会跳或挂滑索。
 * 只依赖 test 路线作为默认值，不关心是哪一关。
 */

import { DEMO_ROUTE } from './test.route.js';

export class DemoBot {
  constructor(route = DEMO_ROUTE) {
    this.route = route ?? DEMO_ROUTE;
    this.reset();
  }

  reset() {
    this.index = 0;
    this.stuckTime = 0;
    this.finished = false;
  }

  get waypoint() {
    return this.route[Math.min(this.index, this.route.length - 1)];
  }

  advance() {
    if (this.index < this.route.length - 1) {
      this.index += 1;
      this.stuckTime = 0;
    } else {
      this.finished = true;
    }
  }

  /**
   * @param {number} dt
   * @param {{pos:{x:number,z:number}, speed:number}} player
   * @param {Array<{pos:{x:number,y:number,z:number}}>} sentries
   * @returns {{x:number,z:number,jump:boolean,sprint:boolean,mount:boolean}}
   */
  update(dt, player, sentries = []) {
    let waypoint = this.waypoint;
    let dx = waypoint.x - player.pos.x;
    let dz = waypoint.z - player.pos.z;
    let distance = Math.hypot(dx, dz);

    // Zip-line waypoints: stop on the pad and let the game press E for us. The
    // game calls advance() once the ride actually starts, so a failed mount does
    // not send the bot walking off the tower.
    if (waypoint.mount && distance < 2.4) {
      return { x: 0, z: 0, jump: false, sprint: false, mount: true };
    }

    if (distance < (waypoint.r ?? 1.0)) {
      this.advance();
      waypoint = this.waypoint;
      dx = waypoint.x - player.pos.x;
      dz = waypoint.z - player.pos.z;
      distance = Math.hypot(dx, dz);
    }

    // Unstick: hop, then give up on a waypoint that cannot be reached.
    if (player.speed < 0.8) this.stuckTime += dt;
    else this.stuckTime = Math.max(0, this.stuckTime - dt * 1.5);

    let jump = false;
    if (this.stuckTime > 0.45) jump = true;
    if (this.stuckTime > 2.6) {
      this.advance();
      this.stuckTime = 0;
      jump = true;
    }
    // Explicit hop for a planned gap (e.g. the old 1.7 m stair gap).
    if (waypoint.jump && distance < 3.2) jump = true;

    const denom = distance || 1;
    const ease = Math.min(1, distance / 1.6);
    let x = (dx / denom) * ease;
    let z = (dz / denom) * ease;

    // Light avoidance: nudge away from a drone that is already close.
    const avoidRadius = 3.0;
    for (const sentry of sentries) {
      const sx = player.pos.x - sentry.pos.x;
      const sz = player.pos.z - sentry.pos.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < avoidRadius) {
        const weight = ((avoidRadius - sd) / avoidRadius) * 1.7;
        x += (sx / sd) * weight;
        z += (sz / sd) * weight;
      }
    }

    const length = Math.hypot(x, z);
    if (length > 1) {
      x /= length;
      z /= length;
    }

    return { x, z, jump, sprint: false, mount: false };
  }
}
