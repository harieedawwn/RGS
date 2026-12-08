// Swinging 2-link chained steel target suspended from an overhead anchor via chained Rapier spherical joints.
import * as THREE from 'three';
import { rbox, clayMat, claySteelMat, clayDarkMat, shadowed } from './clay.js';

export const HANGING_CFG = {
  frameW: 0.78, frameH: 2.15, postW: 0.055,
  linkLen: 0.26, linkR: 0.014, linkMass: 0.55,
  plateW: 0.36, plateH: 0.42, plateT: 0.022, plateMass: 2.5,
  damping: 0.36, impulseMul: 1.55, pitch: 1.08,
};

export default {
  id: 'hanging-target',
  static: true,
  spawn(ctx, x, y, z, ry = 0, opts = {}) {
    const { phys, scene } = ctx, R = phys.RAPIER, c = HANGING_CFG;
    const gantry = opts.gantry !== false;
    const anchorY = gantry ? c.frameH - c.postW : 0;
    const rot = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };

    const root = new THREE.Group(); root.name = 'prop_hanging-target';
    root.position.set(x, y, z); root.rotation.y = ry;
    const anchorBody = phys.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(rot));

    const fMat = clayMat(), dMat = clayDarkMat();
    const addStatic = (px, py, pz, w, h, d, mat = fMat) => {
      const m = rbox(w, h, d, 0.008, mat); m.position.set(px, py, pz); root.add(m);
      const col = phys.world.createCollider(
        R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(px, py, pz).setCollisionGroups(phys.groups.world),
        anchorBody
      );
      phys.registry.set(col.handle, { mesh: root, surface: 'metal', body: anchorBody });
    };

    if (gantry) {
      addStatic(-c.frameW / 2, 0.025, 0, 0.14, 0.05, 0.52, dMat);
      addStatic(c.frameW / 2, 0.025, 0, 0.14, 0.05, 0.52, dMat);
      addStatic(-c.frameW / 2, c.frameH / 2, 0, c.postW, c.frameH, c.postW);
      addStatic(c.frameW / 2, c.frameH / 2, 0, c.postW, c.frameH, c.postW);
      addStatic(0, c.frameH - c.postW / 2, 0, c.frameW + c.postW, c.postW, c.postW, dMat);
    } else {
      addStatic(0, 0.02, 0, 0.12, 0.04, 0.12, dMat);
    }
    scene.add(root);

    // 2 chain links connected by spherical joints so bullets whip & twist the hanging plate unpredictably
    const makeLink = (idx, wy) => {
      const g = new THREE.Group(); g.name = `hanging_link${idx}`;
      const bar = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(c.linkR, c.linkR, c.linkLen, 10), dMat));
      bar.position.y = -c.linkLen / 2; g.add(bar);
      const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 14), dMat));
      ring.position.y = -c.linkLen; g.add(ring);
      scene.add(g);
      return phys.addDynamic({
        mesh: g,
        colliders: [R.ColliderDesc.capsule(c.linkLen * 0.42, c.linkR).setTranslation(0, -c.linkLen / 2, 0)],
        mass: c.linkMass, surface: 'metal', linearDamping: 0.12, angularDamping: c.damping,
      }, x, wy, z, ry);
    };

    const y1 = y + anchorY;
    const link1 = makeLink(1, y1);
    const link2 = makeLink(2, y1 - c.linkLen);

    const plate = new THREE.Group(); plate.name = 'hanging_plate';
    const slab = rbox(c.plateW, c.plateH, c.plateT, 0.008, claySteelMat());
    slab.position.y = -c.plateH / 2; plate.add(slab);
    const ring = shadowed(new THREE.Mesh(new THREE.RingGeometry(0.075, 0.092, 32), clayDarkMat(0x9a9892)));
    ring.position.set(0, -c.plateH / 2, c.plateT / 2 + 0.001); plate.add(ring);
    scene.add(plate);

    const onHit = ({ point, impulse, audio }) => {
      audio?.play('steelPing', { pos: point, pitch: c.pitch });
      return { impulse: impulse * c.impulseMul, surface: 'metal', skipSound: true };
    };
    const plateRec = phys.addDynamic({
      mesh: plate,
      colliders: [R.ColliderDesc.cuboid(c.plateW / 2, c.plateH / 2, c.plateT / 2).setTranslation(0, -c.plateH / 2, 0)],
      mass: c.plateMass, surface: 'metal', linearDamping: 0.08, angularDamping: c.damping, onHit,
    }, x, y1 - c.linkLen * 2, z, ry);

    // Chain joints: anchor -> link1 -> link2 -> plate
    phys.world.createImpulseJoint(R.JointData.spherical({ x: 0, y: anchorY, z: 0 }, { x: 0, y: 0, z: 0 }), anchorBody, link1.body, true).setContactsEnabled(false);
    phys.world.createImpulseJoint(R.JointData.spherical({ x: 0, y: -c.linkLen, z: 0 }, { x: 0, y: 0, z: 0 }), link1.body, link2.body, true).setContactsEnabled(false);
    phys.world.createImpulseJoint(R.JointData.spherical({ x: 0, y: -c.linkLen, z: 0 }, { x: 0, y: 0, z: 0 }), link2.body, plateRec.body, true).setContactsEnabled(false);

    return root;
  },
};
