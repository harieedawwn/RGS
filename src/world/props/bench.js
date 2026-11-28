import * as THREE from 'three';
import { rbox } from './clay.js';
export const BENCH = { w: 1.8, d: 0.6, h: 0.9, top: 0.06, leg: 0.07 };
export default { id: 'bench', static: true, build({ R }) {
  const { w, d, h, top, leg } = BENCH, g = new THREE.Group(), cols = [];
  const t = rbox(w, top, d, 0.012); t.position.y = h - top / 2; g.add(t);
  cols.push(R.ColliderDesc.cuboid(w / 2, top / 2, d / 2).setTranslation(0, h - top / 2, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const l = rbox(leg, h - top, leg, 0.01); l.position.set(sx * (w / 2 - leg), (h - top) / 2, sz * (d / 2 - leg)); g.add(l);
    cols.push(R.ColliderDesc.cuboid(leg / 2, (h - top) / 2, leg / 2).setTranslation(l.position.x, l.position.y, l.position.z));
  }
  const sh = rbox(w - 0.2, 0.03, d - 0.15, 0.008); sh.position.y = 0.3; g.add(sh);
  return { mesh: g, colliders: cols, mass: 0, surface: 'wood' };
} };
