import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const CLAY = {
  wall: 0xecebe7, floor: 0xe4e2dd, prop: 0xf4f3f0, rough: 0.9,
  glass: 0xdde8ec, steel: 0xc9c8c3, wood: 0xe7e0d4, dark: 0xb0ada6,
};
const cache = new Map();

export function clayMat(color = CLAY.prop, rough = CLAY.rough, metal = 0) {
  const k = `${color}:${rough}:${metal}`;
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return cache.get(k);
}

export function clayGlassMat(opacity = 0.42) {
  const k = `glass:${opacity}`;
  if (!cache.has(k)) {
    cache.set(k, new THREE.MeshStandardMaterial({
      color: CLAY.glass, roughness: 0.14, metalness: 0.06, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
    }));
  }
  return cache.get(k);
}

export function claySteelMat(color = CLAY.steel) {
  return clayMat(color, 0.44, 0.42);
}

export function clayWoodMat(color = CLAY.wood) {
  return clayMat(color, 0.88, 0.0);
}

export function clayDarkMat(color = CLAY.dark) {
  return clayMat(color, 0.82, 0.12);
}

export function shadowed(m) { m.castShadow = true; m.receiveShadow = true; return m; }
export function rbox(w, h, d, r = 0.01, mat = clayMat()) {
  return shadowed(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)), mat));
}
export function lathe(points, seg = 20, mat = clayMat()) {
  return shadowed(new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat));
}
