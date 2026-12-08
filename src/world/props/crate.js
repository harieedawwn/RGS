import { rbox } from './clay.js';
export const CRATE = { size: 0.5, mass: 12, radius: 0.015 };
export default { id: 'crate', build({ R, opts = {} }) {
  const w = opts.w ?? CRATE.size, h = opts.h ?? CRATE.size, d = opts.d ?? CRATE.size;
  const r = Math.min(opts.radius ?? CRATE.radius, Math.min(w, h, d) * 0.25);
  const mesh = rbox(w, h, d, r);
  return { mesh, colliders: [R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)], mass: opts.mass ?? CRATE.mass, surface: opts.surface ?? 'wood' };
} };
