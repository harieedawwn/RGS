// Shatterable clay-glass bottle: bursts into pooled Rapier glass DEBRIS shards on first hit; resets cleanly on T.
import { lathe, clayGlassMat } from './clay.js';

export const BOTTLE = { r: 0.035, h: 0.27, neckR: 0.014, mass: 0.4, shards: [6, 9], shardSpeed: [2.2, 5.2] };

export default {
  id: 'bottle',
  spawn(ctx, x, y, z, ry = 0) {
    const { phys, scene } = ctx, R = phys.RAPIER, { r, h, neckR, shards, shardSpeed } = BOTTLE;
    const mesh = lathe([
      [0, 0], [r - 0.006, 0], [r, 0.008], [r, h * 0.55], [r * 0.7, h * 0.72],
      [neckR, h * 0.8], [neckR, h - 0.012], [neckR + 0.004, h - 0.008], [neckR + 0.004, h], [0, h],
    ], 20, clayGlassMat(0.58));
    mesh.geometry.translate(0, -h / 2, 0);
    mesh.name = 'prop_bottle';
    scene.add(mesh);

    let broken = false;
    let rec = null;
    const onHit = ({ point, dir, audio }) => {
      if (broken) return { skipImpulse: true, skipDecal: true, skipSound: true };
      broken = true;
      mesh.visible = false;
      rec.body.setEnabled(false);
      const count = shards[0] + ((Math.random() * (shards[1] - shards[0] + 1)) | 0);
      phys.debris?.spawnBurst({ pos: mesh.position, dir, count, kind: 'glass', speed: shardSpeed, spread: 0.95, scale: 0.85, area: 0.05 });
      audio?.play('glassShatter', { pos: point });
      return { skipImpulse: true, skipDecal: true, skipSound: true };
    };

    rec = phys.addDynamic({
      mesh,
      colliders: [
        R.ColliderDesc.cylinder(h * 0.28, r).setTranslation(0, -h * 0.22, 0),
        R.ColliderDesc.cylinder(h * 0.22, neckR + 0.004).setTranslation(0, h * 0.28, 0),
      ],
      mass: BOTTLE.mass, surface: 'glass', onHit,
    }, x, y, z, ry);

    phys.addReset(() => { broken = false; });
    return mesh;
  },
};
