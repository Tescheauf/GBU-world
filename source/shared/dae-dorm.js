import * as THREE from 'three';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Private/local-only high-detail dormitory replacement for After the Last Bell.
 * The protected DAE is NEVER part of the public release; this module runs only
 * when the page is opened with ?dae=1 against a local private asset.
 */
export async function attachDaeDorm(scene, { url = '/宿舍楼.dae' } = {}) {
  const started = performance.now();
  const loader = new ColladaLoader();
  const collada = await loader.loadAsync(url);
  const model = collada.scene;
  model.updateMatrixWorld(true);

  // The DAE also contains a huge site/ground. Keep only the three towers.
  const buckets = new Map();
  model.traverse((object) => {
    if (!object.isMesh) return;
    const geometry = object.geometry;
    geometry.computeBoundingBox();
    const worldBox = geometry.boundingBox.clone().applyMatrix4(object.matrixWorld);
    if (worldBox.max.y < 10) return;
    let g = geometry.clone();
    g.applyMatrix4(object.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    }
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    const key = material?.uuid || 'default';
    if (!buckets.has(key)) buckets.set(key, { material, geometries: [] });
    buckets.get(key).geometries.push(g);
  });

  const group = new THREE.Group();
  group.name = 'Dormitory DAE (private)';
  let triangles = 0;
  for (const { material, geometries } of buckets.values()) {
    const merged = mergeGeometries(geometries, false);
    if (!merged) continue;
    const mat = new THREE.MeshStandardMaterial({
      name: material?.name || 'dorm-dae',
      color: material?.color || 0xd8d5ca,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.frustumCulled = false;
    group.add(mesh);
    triangles += merged.getAttribute('position').count / 3;
  }

  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = 0.44;
  group.scale.setScalar(scale);
  // The DAE is a three-tower cluster deeper than the procedural row. Put its
  // front (z≈-29) where the procedural dorm front was, and let the rear extend
  // past the playable boundary; the private demo is a visual substitute.
  group.position.set(104 - center.x * scale, -box.min.y * scale, -52 - center.z * scale);
  scene.add(group);

  window.__daeDormInfo = {
    url,
    meshes: group.children.length,
    triangles: Math.round(triangles),
    scale,
    size: size.toArray(),
    center: center.toArray(),
    loadMs: Math.round(performance.now() - started),
  };
  return group;
}
