import * as THREE from 'three';
import { lathe } from './clay.js';
export const CAN = { r: 0.033, h: 0.122, mass: 0.35, bevel: 0.004 };
export default { id: 'can', build({ R }) {
  const { r, h, bevel: b } = CAN;
  const mesh = lathe([[0, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0, h]], 18);
  mesh.geometry.translate(0, -h / 2, 0);
  return { mesh, colliders: [R.ColliderDesc.cylinder(h / 2, r)], mass: CAN.mass, surface: 'metal' };
} };
