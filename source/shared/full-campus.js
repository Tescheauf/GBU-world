import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Private/local-only full-campus visual replacement.
 * The protected GLB never enters the public release; load it only from a
 * private local build with ?full=1. Gameplay collision/routes remain the
 * existing compressed campus logic until the model is surveyed.
 */
export async function attachFullCampus(scene, { url = '/campus-opt2.glb' } = {}) {
  const started = performance.now();
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  model.name = 'Full campus GLB (private)';
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = 0.4;
  // Align the full model's dormitory cluster (about x=-1257, z=-375) with the
  // game's dorm row (x=104, z=-35.9); this keeps the game camera/objectives
  // over the same part of the campus.
  model.scale.setScalar(scale);
  // Keep the dorm cluster base at y=0 (the site's lower terrain is below it).
  model.position.set(104 - (-1256.556) * scale, 0, -35.9 - (-374.884) * scale);
  scene.add(model);
  window.__fullCampusInfo = {
    url,
    meshes: 0,
    triangles: 0,
    size: size.toArray(),
    center: center.toArray(),
    scale,
    loadMs: Math.round(performance.now() - started),
  };
  let meshes = 0, triangles = 0;
  model.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    triangles += (g.index ? g.index.count : g.attributes.position?.count || 0) / 3;
  });
  window.__fullCampusInfo.meshes = meshes;
  window.__fullCampusInfo.triangles = Math.round(triangles);
  return model;
}
