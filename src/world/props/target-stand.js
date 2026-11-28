import * as THREE from 'three';
import { rbox, clayMat, shadowed } from './clay.js';
export const TARGET = { boardW: 0.45, boardH: 0.75, boardT: 0.012, hingeY: 1.55, postH: 1.6, ringColor: 0xd9d6d0, mass: 0.8, swing: 1.2 };
export default { id: 'target-stand', static: true, build({ R }) {
  const c = TARGET, g = new THREE.Group();
  const base = rbox(0.5, 0.05, 0.5, 0.012); base.position.y = 0.025; g.add(base);
  const post = rbox(0.05, c.postH, 0.05, 0.01); post.position.y = c.postH / 2; g.add(post);
  const arm = rbox(0.05, 0.05, 0.12, 0.01); arm.position.set(0, c.hingeY, -0.06); g.add(arm);
  // paper board hangs from the arm, hinge axis = X, swings in Z
  const board = new THREE.Group();
  const sheet = rbox(c.boardW, c.boardH, c.boardT, 0.004); sheet.position.y = -c.boardH / 2; board.add(sheet);
  for (const [r, y] of [[0.17, 0.4], [0.11, 0.4], [0.05, 0.4]]) {
    const ring = shadowed(new THREE.Mesh(new THREE.RingGeometry(r - 0.006, r, 40), clayMat(c.ringColor, 0.95)));
    ring.position.set(0, -y, c.boardT / 2 + 0.0005); board.add(ring);
  }
  return {
    mesh: g,
    colliders: [R.ColliderDesc.cuboid(0.25, 0.025, 0.25).setTranslation(0, 0.025, 0), R.ColliderDesc.cuboid(0.025, c.postH / 2, 0.025).setTranslation(0, c.postH / 2, 0)],
    mass: 0, surface: 'wood',
    hinge: { mesh: board, anchor: [0, c.hingeY, -0.12], axis: [1, 0, 0], mass: c.mass, surface: 'paper',
      colliders: [R.ColliderDesc.cuboid(c.boardW / 2, c.boardH / 2, c.boardT / 2).setTranslation(0, -c.boardH / 2, 0)], limit: c.swing },
  };
} };
