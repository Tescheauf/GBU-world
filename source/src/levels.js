/**
 * 正式版剧情关卡表。
 *
 * 第 1 关《算力窃取》机器人视角；第 2 关《殉葬》学生视角。
 * 旧图 school / forest 仍可用 ?map=school、?map=forest 直接进入。
 */

export const LEVELS = [
  { order: 1, mapId: 'gbu-campus', title: '算力窃取', subtitle: '机器人视角' },
  { order: 2, mapId: 'gbu-defense', title: '殉葬', subtitle: '学生视角' },
];

export const LEVEL_BY_ORDER = new Map(LEVELS.map((level) => [level.order, level]));
export const LEVEL_BY_MAP = new Map(LEVELS.map((level) => [level.mapId, level]));

/** `?level=2` → 'gbu-defense'；不存在的序号返回 null。 */
export function mapIdForLevel(order) {
  const level = LEVEL_BY_ORDER.get(Number(order));
  return level ? level.mapId : null;
}

export function levelOfMap(mapId) {
  return LEVEL_BY_MAP.get(mapId) ?? null;
}

export function nextLevelAfter(mapId) {
  const level = levelOfMap(mapId);
  if (!level) return null;
  return LEVEL_BY_ORDER.get(level.order + 1) ?? null;
}
