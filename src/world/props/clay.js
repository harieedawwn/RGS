import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const CLAY = { wall: 0xecebe7, floor: 0xe4e2dd, prop: 0xf4f3f0, rough: 0.9 };
const cache = new Map();
export function clayMat(color = CLAY.prop, rough = CLAY.rough) {
  const k = color + ':' + rough;
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 }));
  return cache.get(k);
}
export function shadowed(m) { m.castShadow = true; m.receiveShadow = true; return m; }
export function rbox(w, h, d, r = 0.01, mat = clayMat()) {
  return shadowed(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)), mat));
}
export function lathe(points, seg = 20, mat = clayMat()) {
  return shadowed(new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat));
}
