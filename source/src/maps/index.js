/**
 * Map registry.
 *
 * Adding a map = create src/maps/<id>.js and register it here. Nothing else in
 * the engine needs to change. See 地图制作要求.md.
 *
 * 关卡顺序在 src/levels.js：第 1 关 gbu-campus，第 2 关 gbu-defense。
 * `?map=<id>` 或 `?level=<order>` 都能进来；旧图用 ?map=school/forest。
 */

import { testMap } from './test.js';
import { schoolMap } from './school.js';
import { forestMap } from './forest.js';
import { gbuMap } from './gbu.js';
import { gbuCampusMap } from './gbu-campus.js';
import { gbuDefenseMap } from './gbu-defense.js';
import { mapIdForLevel } from '../levels.js';

export const MAPS = {
  test: testMap,
  school: schoolMap,
  forest: forestMap,
  gbu: gbuMap,
  'gbu-campus': gbuCampusMap,
  'gbu-defense': gbuDefenseMap,
};

export const DEFAULT_MAP_ID = 'gbu-campus';

/** ?map=<id> 或 ?level=<order> 覆盖默认图；无法识别时回落到默认图。 */
export function resolveMapId(search = typeof location !== 'undefined' ? location.search : '') {
  let id = null;
  try {
    const params = new URLSearchParams(search);
    id = params.get('map');
    if (!id) {
      const level = params.get('level');
      if (level) id = mapIdForLevel(level);
    }
  } catch {
    id = null;
  }
  return id && MAPS[id] ? id : DEFAULT_MAP_ID;
}

export function getMap(id) {
  return MAPS[id] ?? MAPS[DEFAULT_MAP_ID];
}
