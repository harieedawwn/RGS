import { lathe } from './clay.js';
export const BOTTLE = { r: 0.035, h: 0.27, neckR: 0.014, mass: 0.4 };
export default { id: 'bottle', build({ R }) {
  const { r, h, neckR } = BOTTLE;
  const mesh = lathe([[0, 0], [r - 0.006, 0], [r, 0.008], [r, h * 0.55], [r * 0.7, h * 0.72], [neckR, h * 0.8], [neckR, h - 0.012], [neckR + 0.004, h - 0.008], [neckR + 0.004, h], [0, h]], 20);
  mesh.geometry.translate(0, -h / 2, 0);
  return { mesh, colliders: [R.ColliderDesc.cylinder(h * 0.28, r).setTranslation(0, -h * 0.22, 0), R.ColliderDesc.cylinder(h * 0.22, neckR + 0.004).setTranslation(0, h * 0.28, 0)], mass: BOTTLE.mass, surface: 'glass' };
} };
