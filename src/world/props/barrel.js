// Heavy clay/steel industrial barrel drum (mass ~14, low rolling friction); supports upright or laying rolling orientation.
import * as THREE from 'three';
import { lathe, claySteelMat } from './clay.js';

export const BARREL_CFG = {
  r: 0.27, h: 0.84, mass: 14, friction: 0.18, restitution: 0.12,
  linearDamping: 0.03, angularDamping: 0.10, impulseMul: 2.2, pitch: 0.56,
};

const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion();

export default {
  id: 'barrel',
  spawn(ctx, x, y, z, ry = 0, opts = {}) {
    const { phys, scene } = ctx, R = phys.RAPIER, c = BARREL_CFG;
    const { r, h } = c, laying = !!opts.laying;
    const rb = r + 0.012;
    const mesh = lathe([
      [0, 0], [r * 0.92, 0], [rb, 0.018], [rb, 0.04], [r, 0.055],
      [r, h * 0.31], [rb, h * 0.33], [r, h * 0.35],
      [r, h * 0.65], [rb, h * 0.67], [r, h * 0.69],
      [r, h - 0.055], [rb, h - 0.04], [rb, h - 0.018], [r * 0.92, h], [0, h],
    ], 24, claySteelMat(0xd4d3cd));
    mesh.geometry.translate(0, -h / 2, 0);
    mesh.name = 'prop_barrel';
    scene.add(mesh);

    _e.set(0, ry, laying ? Math.PI / 2 : 0, 'YXZ'); _q.setFromEuler(_e);
    const onHit = ({ point, impulse, audio }) => {
      audio?.play('steelPing', { pos: point, pitch: c.pitch, gain: 0.72 });
      return { impulse: impulse * c.impulseMul, surface: 'metal', skipSound: true };
    };

    phys.addDynamic({
      mesh,
      colliders: [R.ColliderDesc.cylinder(h / 2, r)],
      mass: opts.mass ?? c.mass, surface: 'metal',
      friction: c.friction, restitution: c.restitution,
      linearDamping: c.linearDamping, angularDamping: c.angularDamping,
      rot: { x: _q.x, y: _q.y, z: _q.z, w: _q.w }, onHit,
    }, x, y, z, ry);

    return mesh;
  },
};
