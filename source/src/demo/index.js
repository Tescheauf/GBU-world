/**
 * 演示路线注册表。
 *
 * 每关一个 route 文件，各自独立；这里只决定「哪些关提供 Watch Demo」。
 * 按项目决定：只给第 1 关《樱花校园》提供演示；第 2 关起不提供，
 * 否则展示后面几关会让游戏显得过于简单。
 */

import { DemoBot } from './bot.js';
import { DEMO_ROUTE } from './test.route.js';
import { SCHOOL_DEMO_ROUTE } from './school.route.js';

export { DemoBot, DEMO_ROUTE };

export const DEMO_ROUTES = {
  test: DEMO_ROUTE,          // 回归测试图
  school: SCHOOL_DEMO_ROUTE, // 第 1 关：唯一的对外演示
};
