import { build } from '../../shared/campus-world.js';
export async function createWorld(scene, renderer, onProgress = () => {}, options = {}) {
  return build(scene, renderer, { night: true, replaceDorms: options.replaceDorms === true, onProgress });
}
