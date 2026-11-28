import { rbox } from './clay.js';
export const CRATE = { size: 0.5, mass: 12, radius: 0.015 };
export default { id: 'crate', build({ R }) {
  const s = CRATE.size, mesh = rbox(s, s, s, CRATE.radius);
  return { mesh, colliders: [R.ColliderDesc.cuboid(s / 2, s / 2, s / 2)], mass: CRATE.mass, surface: 'wood' };
} };
