import * as THREE from 'three';
import { rbox, clayMat, CLAY } from '../props/clay.js';
import { spawnProp } from '../props/index.js';

export const RANGE = { lane: { w: 6, len: 28, h: 3.2 }, wall: 0.2, stepH: 0.15 };

/** helper: static box (visual + collider) from min corner coordinates */
function box(ctx, cx, cy, cz, w, h, d, color = CLAY.wall, r = 0.02) {
  const m = rbox(w, h, d, r, clayMat(color)); m.position.set(cx, cy, cz); ctx.scene.add(m); m.updateMatrixWorld(true);
  ctx.phys.addStatic(m, ctx.phys.RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2));
  return m;
}

export default {
  id: 'range', name: 'Trường bắn', acoustics: 'indoor-large', spawn: { x: 0, y: 0.1, z: 12, yaw: 0 },
  build(ctx) {
    const { w, len, h } = RANGE.lane, t = RANGE.wall, hw = w / 2, z0 = -len / 2 + 2; // lane runs z=+14 .. -14
    box(ctx, 0, -0.25, 0, 60, 0.5, 80, CLAY.floor, 0.01);                 // ground
    box(ctx, -hw - t / 2, h / 2, 0, t, h, len, CLAY.wall);                // side walls
    box(ctx, hw + t / 2, h / 2, 0, t, h, len, CLAY.wall);
    box(ctx, 0, h / 2, -len / 2 - t / 2, w + 2 * t, h, t);                // back wall
    box(ctx, 0, h + 0.1, 0, w + 2 * t, 0.2, len + 0.4).castShadow = false; // ceiling slab (lets the sun in)
    // doorway wall with a corner at z=6 (lean test): opening 0.9 wide on the right
    box(ctx, -hw + 1.55, h / 2, 6, 3.1, h, t);
    box(ctx, hw - 0.7, h / 2, 6, 1.4, h, t);
    box(ctx, hw - 1.45 + 0.0, 2.55 + 0.325, 6, 0.9 + 0.2, 0.65, t);       // lintel over opening
    // low step (stepping test) and a ramp-free platform at the start
    box(ctx, -hw + 0.6, RANGE.stepH / 2, 9, 1.2, RANGE.stepH, 1.2, CLAY.prop, 0.01);
    // bench with cans and bottles
    spawnProp(ctx, 'bench', 1.6, 0, 9.5, 0);
    const top = 0.9;
    [[-0.5, 'can'], [-0.2, 'bottle'], [0.1, 'can'], [0.4, 'bottle'], [0.65, 'can']].forEach(([dx, id]) => {
      const hh = id === 'can' ? 0.061 : 0.135;
      spawnProp(ctx, id, 1.6 + dx, top + hh + 0.002, 9.5);
    });
    // crate stack + loose crates
    for (let i = 0; i < 3; i++) spawnProp(ctx, 'crate', -1.6, 0.25 + i * 0.5 + 0.002, 11 - 0.0, i * 0.15);
    spawnProp(ctx, 'crate', -0.4, 0.26, 7.6, 0.4);
    spawnProp(ctx, 'crate', 0.35, 0.26, 7.2, 0.0);
    spawnProp(ctx, 'crate', 2.0, 0.26, 3.5, 0.7);
    // target stands at 5/10/15 m from the shooting line (z = 9)
    [4, -1, -6].forEach((z, i) => spawnProp(ctx, 'target-stand', (i - 1) * 1.2, 0, z, 0));
    // cans on the floor downrange
    for (let i = 0; i < 4; i++) spawnProp(ctx, 'can', -1.5 + i * 0.4, 0.062, -9);
    // a sun that follows the lane
    ctx.sun.target.position.set(0, 0, 0);
  },
};
