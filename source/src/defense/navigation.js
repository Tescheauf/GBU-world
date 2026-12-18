/**
 * Lightweight campus navigation for the second level.
 * 2 m grid + A*; the campus is small enough that rebuilding a path every
 * 0.6 s is cheaper than hand-authored waypoint graphs.
 */

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

export function createNavGrid(solids, bounds, cell = 2) {
  const minX = bounds.minX + 1;
  const maxX = bounds.maxX - 1;
  const minZ = bounds.minZ + 1;
  const maxZ = bounds.maxZ - 1;
  const cols = Math.max(1, Math.floor((maxX - minX) / cell) + 1);
  const rows = Math.max(1, Math.floor((maxZ - minZ) / cell) + 1);
  const blocked = new Uint8Array(cols * rows);

  const solidList = solids.filter((s) => s.max.y > 0.7 && s.min.y < 1.2);
  for (let z = 0; z < rows; z += 1) {
    for (let x = 0; x < cols; x += 1) {
      const wx = minX + x * cell;
      const wz = minZ + z * cell;
      const hit = solidList.some((s) => (
        wx > s.min.x - 0.55 && wx < s.max.x + 0.55
        && wz > s.min.z - 0.55 && wz < s.max.z + 0.55
      ));
      blocked[z * cols + x] = hit ? 1 : 0;
    }
  }

  const toCell = (x, z) => ({
    x: Math.max(0, Math.min(cols - 1, Math.round((x - minX) / cell))),
    z: Math.max(0, Math.min(rows - 1, Math.round((z - minZ) / cell))),
  });
  const toWorld = (x, z) => ({ x: minX + x * cell, z: minZ + z * cell });
  const index = (x, z) => z * cols + x;
  const free = (x, z) => x >= 0 && z >= 0 && x < cols && z < rows && !blocked[index(x, z)];

  function nearestFree(cx, cz) {
    if (free(cx, cz)) return { x: cx, z: cz };
    for (let r = 1; r <= 6; r += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          if (free(cx + dx, cz + dz)) return { x: cx + dx, z: cz + dz };
        }
      }
    }
    return null;
  }

  function findPath(startX, startZ, targetX, targetZ) {
    let start = toCell(startX, startZ);
    let target = toCell(targetX, targetZ);
    start = nearestFree(start.x, start.z);
    target = nearestFree(target.x, target.z);
    if (!start || !target) return [];
    if (start.x === target.x && start.z === target.z) return [{ x: targetX, z: targetZ }];

    const total = cols * rows;
    const gScore = new Float32Array(total).fill(Infinity);
    const fScore = new Float32Array(total).fill(Infinity);
    const came = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const open = [];

    const startIndex = index(start.x, start.z);
    const targetIndex = index(target.x, target.z);
    const heuristic = (x, z) => Math.hypot(x - target.x, z - target.z);
    gScore[startIndex] = 0;
    fScore[startIndex] = heuristic(start.x, start.z);
    open.push(startIndex);

    while (open.length) {
      let best = 0;
      for (let i = 1; i < open.length; i += 1) if (fScore[open[i]] < fScore[open[best]]) best = i;
      const current = open.splice(best, 1)[0];
      if (current === targetIndex) break;
      if (closed[current]) continue;
      closed[current] = 1;
      const cx = current % cols;
      const cz = Math.floor(current / cols);

      for (const [dx, dz] of DIRS) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!free(nx, nz)) continue;
        if (dx && dz) {
          if (!free(cx + dx, cz) && !free(cx, cz + dz)) continue;
        }
        const ni = index(nx, nz);
        const cost = dx && dz ? 1.414 : 1;
        const tentative = gScore[current] + cost;
        if (tentative >= gScore[ni]) continue;
        came[ni] = current;
        gScore[ni] = tentative;
        fScore[ni] = tentative + heuristic(nx, nz);
        if (!closed[ni]) open.push(ni);
      }
    }

    if (came[targetIndex] === -1 && startIndex !== targetIndex) return [];
    const path = [];
    let node = targetIndex;
    while (node !== -1 && node !== startIndex) {
      const cellPoint = toWorld(node % cols, Math.floor(node / cols));
      path.push(cellPoint);
      node = came[node];
    }
    path.reverse();
    path.push({ x: targetX, z: targetZ });
    return path;
  }

  return {
    findPath,
    nearestOpen(x, z) {
      const c = toCell(x, z);
      const open = nearestFree(c.x, c.z);
      if (!open) return null;
      return toWorld(open.x, open.z);
    },
    isBlocked(x, z) {
      const cx = Math.max(0, Math.min(cols - 1, Math.round((x - minX) / cell)));
      const cz = Math.max(0, Math.min(rows - 1, Math.round((z - minZ) / cell)));
      return !free(cx, cz);
    },
    debug: { cols, rows, minX, minZ, cell },
  };
}
