// Shootable wooden chock wedge designed to hold a laying barrel on a ramp until blasted away.
import * as THREE from 'three';
import { clayWoodMat, shadowed } from './clay.js';

export const WEDGE_CFG = { w: 0.26, h: 0.15, d: 0.24, mass: 0.45, friction: 0.92, restitution: 0.08, popSide: 4.6, popOut: 3.4, popUp: 1.4, wakeRadius: 1.4 };
const _vel = { x: 0, y: 0, z: 0 }, _ang = { x: 0, y: 0, z: 0 }, _fwd = new THREE.Vector3();

export default {
  id: 'wedge',
  spawn(ctx, x, y, z, ry = 0, opts = {}) {
    const { phys, scene } = ctx, R = phys.RAPIER, c = WEDGE_CFG;
    const w = opts.w ?? c.w, h = opts.h ?? c.h, d = opts.d ?? c.d;

    // Triangular right-prism chock: flat bottom on Y=-h/2, tall back face at Z=-d/2, sloped ramp toward +Z
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, -h / 2);
    shape.lineTo(d / 2, -h / 2);
    shape.lineTo(-d / 2, h / 2);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    geo.translate(0, 0, -w / 2);
    geo.rotateY(-Math.PI / 2); // map shape X -> local Z, extrusion Z -> local X
    const mesh = shadowed(new THREE.Mesh(geo, clayWoodMat()));
    mesh.name = 'prop_wedge';
    scene.add(mesh);

    const posAttr = geo.getAttribute('position');
    const col = R.ColliderDesc.convexHull(new Float32Array(posAttr.array)) || R.ColliderDesc.cuboid(w / 2, h / 2, d / 2);
    let rec = null;

    // Shooting the wedge pops it clear downhill & sideways out from under a chocked barrel
    const onHit = ({ dir }) => {
      const side = Math.abs(dir.x) > 0.2 ? Math.sign(dir.x) : (Math.random() < 0.5 ? -1 : 1);
      // Local -Z is the tall back face (away from the barrel); pop wedge out along local -Z + lateral
      _fwd.set(0, 0, -1).applyQuaternion(mesh.quaternion);
      _vel.x = _fwd.x * c.popOut + side * c.popSide;
      _vel.y = c.popUp;
      _vel.z = _fwd.z * c.popOut;
      _ang.x = (Math.random() - 0.5) * 10; _ang.y = side * 12; _ang.z = -side * 8;
      rec.body.setLinvel(_vel, true);
      rec.body.setAngvel(_ang, true);
      const t = rec.body.translation();
      const r2 = c.wakeRadius * c.wakeRadius;
      for (let i = 0; i < phys.dynamics.length; i++) {
        const dRec = phys.dynamics[i];
        if (dRec.isDebris || !dRec.body.isEnabled()) continue;
        const dt = dRec.body.translation();
        const dx = dt.x - t.x, dy = dt.y - t.y, dz = dt.z - t.z;
        if (dx * dx + dy * dy + dz * dz < r2) dRec.body.wakeUp();
      }
      return { skipImpulse: true };
    };

    rec = phys.addDynamic({
      mesh, colliders: [col], mass: opts.mass ?? c.mass, surface: 'wood',
      friction: c.friction, restitution: c.restitution, onHit,
    }, x, y, z, ry);

    return mesh;
  },
};
