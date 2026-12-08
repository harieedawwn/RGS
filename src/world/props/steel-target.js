// Reactive AR500 steel target: mode 'popper' (knockdown hinge with forward lean) or 'pendulum' (top-hinged swinging gong).
import * as THREE from 'three';
import { rbox, clayMat, claySteelMat, clayDarkMat, shadowed } from './clay.js';

export const STEEL_CFG = {
  popper: {
    baseW: 0.44, baseH: 0.04, baseD: 0.50, hingeY: 0.055,
    stemW: 0.15, stemH: 0.56, headR: 0.145, plateT: 0.024,
    mass: 5.5, leanRad: 0.06, limits: [-1.48, 0.08], damping: 0.42, impulseMul: 2.6, pitch: 0.94,
  },
  pendulum: {
    frameW: 0.72, frameH: 1.56, postW: 0.055, hingeY: 1.49,
    armLen: 0.44, plateR: 0.185, plateT: 0.022,
    mass: 4.2, limits: [-2.4, 2.4], damping: 0.26, impulseMul: 1.75, pitch: 1.20,
  },
};

const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion();

function buildPopper(ctx, x, y, z, ry) {
  const { phys, scene } = ctx, R = phys.RAPIER, c = STEEL_CFG.popper;
  const rot = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };

  const base = new THREE.Group(); base.name = 'prop_steel-target_popper';
  base.position.set(x, y, z); base.rotation.y = ry;
  const foot = rbox(c.baseW, c.baseH, c.baseD, 0.008, clayDarkMat()); foot.position.y = c.baseH / 2; base.add(foot);
  const stop = rbox(0.20, 0.05, 0.04, 0.006, clayDarkMat()); stop.position.set(0, c.baseH + 0.02, 0.065); base.add(stop);
  scene.add(base);

  const baseBody = phys.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(rot));
  const bCol = phys.world.createCollider(
    R.ColliderDesc.cuboid(c.baseW / 2, c.baseH / 2, c.baseD / 2).setTranslation(0, c.baseH / 2, 0).setCollisionGroups(phys.groups.world),
    baseBody
  );
  phys.registry.set(bCol.handle, { mesh: base, surface: 'metal', body: baseBody });

  // Pepper popper steel silhouette (origin at bottom hinge)
  const plate = new THREE.Group(); plate.name = 'steelPopper_plate';
  const sMat = claySteelMat();
  const stem = rbox(c.stemW, c.stemH, c.plateT, 0.006, sMat); stem.position.y = c.stemH / 2; plate.add(stem);
  const head = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(c.headR, c.headR, c.plateT, 20), sMat));
  head.rotation.x = Math.PI / 2; head.position.y = c.stemH + c.headR * 0.72; plate.add(head);
  scene.add(plate);

  _e.set(c.leanRad, ry, 0, 'YXZ'); _q.setFromEuler(_e);
  const onHit = ({ point, impulse, audio }) => {
    audio?.play('steelPing', { pos: point, pitch: c.pitch });
    return { impulse: impulse * c.impulseMul, surface: 'metal', skipSound: true };
  };
  const rec = phys.addDynamic({
    mesh: plate,
    colliders: [
      R.ColliderDesc.cuboid(c.stemW / 2, c.stemH / 2, c.plateT / 2).setTranslation(0, c.stemH / 2, 0),
      R.ColliderDesc.cuboid(c.headR * 0.92, c.headR * 0.92, c.plateT / 2).setTranslation(0, c.stemH + c.headR * 0.72, 0),
    ],
    mass: c.mass, surface: 'metal', angularDamping: c.damping,
    rot: { x: _q.x, y: _q.y, z: _q.z, w: _q.w }, onHit,
  }, x, y + c.hingeY, z, ry);

  const joint = R.JointData.revolute({ x: 0, y: c.hingeY, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  joint.limitsEnabled = true; joint.limits = c.limits;
  phys.world.createImpulseJoint(joint, baseBody, rec.body, true).setContactsEnabled(false);
  return base;
}

function buildPendulum(ctx, x, y, z, ry) {
  const { phys, scene } = ctx, R = phys.RAPIER, c = STEEL_CFG.pendulum;
  const rot = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };

  const frame = new THREE.Group(); frame.name = 'prop_steel-target_pendulum';
  frame.position.set(x, y, z); frame.rotation.y = ry;
  const fMat = clayMat(), dMat = clayDarkMat();
  const baseBody = phys.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(rot));
  const addPart = (px, py, pz, w, h, d, mat = fMat) => {
    const m = rbox(w, h, d, 0.008, mat); m.position.set(px, py, pz); frame.add(m);
    const col = phys.world.createCollider(
      R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(px, py, pz).setCollisionGroups(phys.groups.world),
      baseBody
    );
    phys.registry.set(col.handle, { mesh: frame, surface: 'metal', body: baseBody });
  };
  addPart(-c.frameW / 2, 0.025, 0, 0.14, 0.05, 0.46, dMat);
  addPart(c.frameW / 2, 0.025, 0, 0.14, 0.05, 0.46, dMat);
  addPart(-c.frameW / 2, c.frameH / 2, 0, c.postW, c.frameH, c.postW);
  addPart(c.frameW / 2, c.frameH / 2, 0, c.postW, c.frameH, c.postW);
  addPart(0, c.frameH - c.postW / 2, 0, c.frameW + c.postW, c.postW, c.postW, dMat);
  scene.add(frame);

  // Hanging circular steel gong (origin at top pivot)
  const gong = new THREE.Group(); gong.name = 'steelPendulum_gong';
  const arm = rbox(0.032, c.armLen, 0.02, 0.004, dMat); arm.position.y = -c.armLen / 2; gong.add(arm);
  const disc = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(c.plateR, c.plateR, c.plateT, 24), claySteelMat()));
  disc.rotation.x = Math.PI / 2; disc.position.y = -(c.armLen + c.plateR * 0.82); gong.add(disc);
  scene.add(gong);

  const onHit = ({ point, impulse, audio }) => {
    audio?.play('steelPing', { pos: point, pitch: c.pitch });
    return { impulse: impulse * c.impulseMul, surface: 'metal', skipSound: true };
  };
  const discY = -(c.armLen + c.plateR * 0.82);
  const rec = phys.addDynamic({
    mesh: gong,
    colliders: [
      R.ColliderDesc.cuboid(0.018, c.armLen / 2, 0.012).setTranslation(0, -c.armLen / 2, 0),
      R.ColliderDesc.cuboid(c.plateR * 0.9, c.plateR * 0.9, c.plateT / 2).setTranslation(0, discY, 0),
    ],
    mass: c.mass, surface: 'metal', angularDamping: c.damping, onHit,
  }, x, y + c.hingeY, z, ry);

  const joint = R.JointData.revolute({ x: 0, y: c.hingeY, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  joint.limitsEnabled = true; joint.limits = c.limits;
  phys.world.createImpulseJoint(joint, baseBody, rec.body, true).setContactsEnabled(false);
  return frame;
}

export default {
  id: 'steel-target',
  static: true,
  spawn(ctx, x, y, z, ry = 0, opts = {}) {
    return opts.mode === 'pendulum' ? buildPendulum(ctx, x, y, z, ry) : buildPopper(ctx, x, y, z, ry);
  },
};
