// Physics-hinged full-height clay CQB door with vertical Rapier revolute joint; swings open when pushed by KCC or shot.
import * as THREE from 'three';
import { rbox, clayMat, clayDarkMat } from './clay.js';

export const DOOR_CFG = {
  w: 0.90, h: 2.12, t: 0.054, frameW: 0.08, frameD: 0.14, clearance: 0.01,
  mass: 12, limit: 1.95, angularDamping: 0.55, latchBoost: 2.5,
};

const _localHit = new THREE.Vector3();

export default {
  id: 'door',
  static: true,
  spawn(ctx, x, y, z, ry = 0, opts = {}) {
    const { phys, scene } = ctx, R = phys.RAPIER, c = DOOR_CFG;
    const w = opts.w ?? c.w, h = opts.h ?? c.h, t = opts.t ?? c.t;
    const framed = opts.framed !== false, swingDir = opts.swingDir ?? 1, limit = opts.limit ?? c.limit;
    const rot = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };

    const root = new THREE.Group(); root.name = 'prop_door';
    root.position.set(x, y, z); root.rotation.y = ry;
    const frameBody = phys.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(rot));

    const fMat = clayMat(), dMat = clayDarkMat();
    if (framed) {
      const fw = c.frameW, fd = c.frameD, gap = c.clearance;
      const addJamb = (jx, jy, jz, jw, jh, jd) => {
        const m = rbox(jw, jh, jd, 0.008, fMat); m.position.set(jx, jy, jz); root.add(m);
        const col = phys.world.createCollider(
          R.ColliderDesc.cuboid(jw / 2, jh / 2, jd / 2).setTranslation(jx, jy, jz).setCollisionGroups(phys.groups.world).setFriction(0.8),
          frameBody
        );
        phys.registry.set(col.handle, { mesh: root, surface: 'clay', body: frameBody });
      };
      addJamb(-(w / 2 + fw / 2 + gap), h / 2, 0, fw, h + fw, fd);                // hinge jamb
      addJamb(w / 2 + fw / 2 + gap, h / 2, 0, fw, h + fw, fd);                   // latch jamb
      addJamb(0, h + fw / 2 + gap, 0, w + (fw + gap) * 2, fw, fd);               // lintel
    }
    scene.add(root);

    // Door leaf: origin on the vertical hinge line (x = 0), slab extends along +X (0..w), +Y (0..h)
    const leaf = new THREE.Group(); leaf.name = 'door_leaf';
    const slab = rbox(w, h, t, 0.008, clayMat(0xf0efe9, 0.88));
    slab.position.set(w / 2, h / 2, 0); leaf.add(slab);

    // Recessed architectural panel trim + twin matte clay lever handles near the latch edge
    const trimTop = rbox(w * 0.66, h * 0.34, t + 0.008, 0.004, clayMat(0xe7e5df, 0.92));
    trimTop.position.set(w * 0.5, h * 0.72, 0);
    const trimBot = rbox(w * 0.66, h * 0.34, t + 0.008, 0.004, clayMat(0xe7e5df, 0.92));
    trimBot.position.set(w * 0.5, h * 0.28, 0);
    const handleF = rbox(0.11, 0.024, 0.045, 0.005, dMat); handleF.position.set(w - 0.11, 1.0, t / 2 + 0.02);
    const handleB = rbox(0.11, 0.024, 0.045, 0.005, dMat); handleB.position.set(w - 0.11, 1.0, -(t / 2 + 0.02));
    const hingeTop = rbox(0.024, 0.11, 0.026, 0.005, dMat); hingeTop.position.set(0, h * 0.80, 0);
    const hingeBot = rbox(0.024, 0.11, 0.026, 0.005, dMat); hingeBot.position.set(0, h * 0.20, 0);
    leaf.add(trimTop, trimBot, handleF, handleB, hingeTop, hingeBot);
    scene.add(leaf);

    // World hinge anchor at local (-w/2, 0, 0) rotated by ry
    const s = Math.sin(ry), co = Math.cos(ry);
    const hx = x - (w / 2) * co, hz = z + (w / 2) * s;

    const onHit = ({ point, impulse }) => {
      _localHit.copy(point);
      leaf.worldToLocal(_localHit);
      const nearLatch = _localHit.x > w * 0.55;
      return { impulse: impulse * (nearLatch ? c.latchBoost : 1.35), surface: 'wood' };
    };

    const rec = phys.addDynamic({
      mesh: leaf,
      colliders: [R.ColliderDesc.cuboid(w / 2, h / 2 - 0.01, t / 2).setTranslation(w / 2, h / 2 + 0.005, 0)],
      mass: opts.mass ?? c.mass, surface: 'wood',
      friction: 0.4, restitution: 0.08, linearDamping: 0.1, angularDamping: c.angularDamping, onHit,
    }, hx, y, hz, ry);

    const joint = R.JointData.revolute({ x: -w / 2, y: h / 2, z: 0 }, { x: 0, y: h / 2, z: 0 }, { x: 0, y: 1, z: 0 });
    joint.limitsEnabled = true;
    joint.limits = swingDir > 0 ? [0, limit] : [-limit, 0];
    const j = phys.world.createImpulseJoint(joint, frameBody, rec.body, true);
    j.setContactsEnabled(false);

    return root;
  },
};
