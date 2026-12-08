// Breakable wooden plank (hp: 2): splinters visibly on hit 1, snaps into 2 falling dynamic halves + wood chips on hit 2.
import * as THREE from 'three';
import { rbox, clayWoodMat, clayDarkMat } from './clay.js';

export const PLANK_CFG = {
  len: 1.25, w: 0.24, t: 0.038, hp: 2, mass: 3.4, halfMass: 1.6,
  crackChips: 4, breakChips: 6, chipSpeed: [1.8, 4.4],
};

const _pos = new THREE.Vector3(), _quat = new THREE.Quaternion(), _off = new THREE.Vector3();
const _vel = { x: 0, y: 0, z: 0 }, _ang = { x: 0, y: 0, z: 0 };

export default {
  id: 'plank',
  spawn(ctx, x, y, z, ry = 0, opts = {}) {
    const { phys, scene } = ctx, R = phys.RAPIER, c = PLANK_CFG;
    const len = opts.len ?? c.len, w = opts.w ?? c.w, t = opts.t ?? c.t;
    const maxHp = opts.hp ?? c.hp, isDynamic = !!opts.dynamic;
    const rot = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };

    const intact = new THREE.Group();
    intact.name = 'prop_plank';
    const board = rbox(len, t, w, 0.005, clayWoodMat());
    intact.add(board);

    // Visible splinter crack overlay revealed on hit 1
    const crack = new THREE.Group();
    crack.name = 'plank_crack';
    crack.visible = false;
    const cMat = clayDarkMat(0x8e867a);
    const seamA = rbox(0.012, t + 0.004, w * 0.72, 0.002, cMat); seamA.rotation.y = 0.22;
    const seamB = rbox(0.010, t + 0.004, w * 0.45, 0.002, cMat); seamB.position.set(0.024, 0, -w * 0.16); seamB.rotation.y = -0.36;
    crack.add(seamA, seamB);
    intact.add(crack);
    scene.add(intact);

    // Pre-allocated split dynamic halves (disabled until plank breaks — zero runtime body allocation)
    const halfLen = len * 0.485;
    const makeHalf = (side) => {
      const m = rbox(halfLen, t, w, 0.004, clayWoodMat());
      m.name = side < 0 ? 'plank_halfL' : 'plank_halfR';
      m.visible = false;
      scene.add(m);
      return phys.addDynamic({
        mesh: m,
        colliders: [R.ColliderDesc.cuboid(halfLen / 2, t / 2, w / 2)],
        mass: c.halfMass, surface: 'wood', enabled: false, friction: 0.72, restitution: 0.12,
      }, x, y - 5, z, ry);
    };
    const halfL = makeHalf(-1), halfR = makeHalf(1);

    let hp = maxHp;
    let intactBody = null, intactRec = null;

    const activateHalf = (rec, side, dir, imp) => {
      _off.set(side * (len * 0.255), 0, 0).applyQuaternion(_quat).add(_pos);
      const b = rec.body;
      b.setEnabled(true);
      b.setTranslation({ x: _off.x, y: _off.y, z: _off.z }, true);
      b.setRotation({ x: _quat.x, y: _quat.y, z: _quat.z, w: _quat.w }, true);
      _vel.x = dir.x * imp * 0.55 + side * 0.45;
      _vel.y = dir.y * imp * 0.4 - 0.65;
      _vel.z = dir.z * imp * 0.55;
      _ang.x = (Math.random() - 0.5) * 3.5;
      _ang.y = side * (Math.random() - 0.5) * 2.0;
      _ang.z = -side * 3.8;
      b.setLinvel(_vel, true); b.setAngvel(_ang, true);
      rec.p0.x = _off.x; rec.p0.y = _off.y; rec.p0.z = _off.z;
      rec.q0.x = _quat.x; rec.q0.y = _quat.y; rec.q0.z = _quat.z; rec.q0.w = _quat.w;
      rec.mesh.position.copy(_off); rec.mesh.quaternion.copy(_quat);
      rec.mesh.visible = true;
    };

    const onHit = ({ point, dir, impulse, audio }) => {
      if (hp <= 0) return { skipImpulse: true, skipDecal: true, skipSound: true };
      hp--;
      if (hp > 0) {
        crack.visible = true;
        phys.debris?.spawnBurst({ pos: point, dir, count: c.crackChips, kind: 'wood', speed: c.chipSpeed, spread: 1.0, scale: 0.85, area: 0.06 });
        audio?.play('woodBreak', { pos: point, crack: true });
        return { skipSound: true };
      }
      // Final hit: snap intact plank into 2 dynamic falling halves
      const tr = intactBody.translation(), qr = intactBody.rotation();
      _pos.set(tr.x, tr.y, tr.z); _quat.set(qr.x, qr.y, qr.z, qr.w);
      intact.visible = false;
      intactBody.setEnabled(false);
      activateHalf(halfL, -1, dir, impulse);
      activateHalf(halfR, 1, dir, impulse);
      phys.debris?.spawnBurst({ pos: point, dir, count: c.breakChips, kind: 'wood', speed: c.chipSpeed, spread: 1.05, scale: 1.15, area: 0.14 });
      audio?.play('woodBreak', { pos: point, crack: false });
      return { skipImpulse: true, skipDecal: true, skipSound: true };
    };

    if (isDynamic) {
      intactRec = phys.addDynamic({
        mesh: intact, colliders: [R.ColliderDesc.cuboid(len / 2, t / 2, w / 2)],
        mass: c.mass, surface: 'wood', onHit,
      }, x, y, z, ry);
      intactBody = intactRec.body;
    } else {
      intact.position.set(x, y, z); intact.rotation.y = ry;
      intactBody = phys.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(rot));
      const col = phys.world.createCollider(
        R.ColliderDesc.cuboid(len / 2, t / 2, w / 2).setCollisionGroups(phys.groups.props).setFriction(0.75),
        intactBody
      );
      phys.registry.set(col.handle, { mesh: intact, surface: 'wood', body: intactBody, onHit });
    }

    phys.addReset(() => {
      hp = maxHp;
      crack.visible = false;
      intact.visible = true;
      intactBody.setEnabled(true);
    });
    return intact;
  },
};
