// Rapier kinematic character controller — numbers from docs/spec/feel.md#move
import * as THREE from 'three';

export const MOVE_CFG = {
  radius: 0.3, halfHeight: 0.575, offset: 0.02, autostepH: 0.32, autostepW: 0.2, snap: 0.3, maxSlope: Math.PI / 4,
  walk: 2.7, run: 4.4, accel: 14, decel: 18, gravity: -9.81, mass: 80,
  pitchLimit: 80 * Math.PI / 180, pushScale: 1,
};

export function createPlayer(phys, spawn) {
  const { world, RAPIER } = phys, c = MOVE_CFG;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + c.halfHeight + c.radius + c.offset, spawn.z));
  const col = world.createCollider(RAPIER.ColliderDesc.capsule(c.halfHeight, c.radius).setCollisionGroups(phys.groups.player).setMass(c.mass), body);
  const ctl = world.createCharacterController(c.offset);
  ctl.setUp({ x: 0, y: 1, z: 0 }); ctl.setSlideEnabled(true);
  ctl.enableAutostep(c.autostepH, c.autostepW, false);
  ctl.enableSnapToGround(c.snap);
  ctl.setMaxSlopeClimbAngle(c.maxSlope); ctl.setMinSlopeSlideAngle(c.maxSlope + 0.1);
  ctl.setApplyImpulsesToDynamicBodies(true);
  ctl.setCharacterMass(c.mass);
  const p = { yaw: spawn.yaw || 0, pitch: 0, vel: new THREE.Vector3(), grounded: false, pos: new THREE.Vector3(), prev: new THREE.Vector3(), vy: 0 };
  const want = new THREE.Vector3(), _dv = new THREE.Vector3(), mv = { x: 0, y: 0, z: 0 };
  const feet = c.halfHeight + c.radius + c.offset;

  function look(dx, dy) {
    p.yaw -= dx; p.pitch = Math.max(-c.pitchLimit, Math.min(c.pitchLimit, p.pitch - dy));
  }
  function step(dt, input) {
    const sp = (input.run ? c.run : c.walk) * (input.speedMul ?? 1), s = Math.sin(p.yaw), co = Math.cos(p.yaw);
    let ix = input.moveX, iy = input.moveY; const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
    want.set((ix * co - iy * s) * sp, 0, (-ix * s - iy * co) * sp);
    const dv = _dv.set(want.x - p.vel.x, 0, want.z - p.vel.z), dl = dv.length();
    const rate = (want.lengthSq() > p.vel.lengthSq() * 0.0001 + 1e-6 && l > 0 ? c.accel : c.decel) * dt;
    if (dl > rate) dv.multiplyScalar(rate / dl);
    p.vel.x += dv.x; p.vel.z += dv.z;
    p.vy = p.grounded ? -0.5 : p.vy + c.gravity * dt;
    mv.x = p.vel.x * dt; mv.y = p.vy * dt; mv.z = p.vel.z * dt;
    ctl.computeColliderMovement(col, mv);
    const m = ctl.computedMovement(), t = body.translation();
    p.prev.copy(p.pos);
    body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    p.grounded = ctl.computedGrounded();
    if (p.grounded && p.vy < 0) p.vy = 0;
    // blocked horizontally → cut velocity into the wall
    if (Math.abs(m.x - mv.x) > 1e-4) p.vel.x = m.x / dt;
    if (Math.abs(m.z - mv.z) > 1e-4) p.vel.z = m.z / dt;
    p.pos.set(t.x + m.x, t.y + m.y - feet, t.z + m.z);
  }
  const tpVec = { x: 0, y: 0, z: 0 };
  function teleport(sp) {
    const x = sp.x || 0, y = sp.y ?? 0.1, z = sp.z || 0;
    tpVec.x = x; tpVec.y = y + feet; tpVec.z = z;
    body.setTranslation(tpVec, true);
    body.setNextKinematicTranslation(tpVec);
    p.vel.set(0, 0, 0); p.vy = 0; p.grounded = false;
    p.yaw = sp.yaw || 0; p.pitch = sp.pitch || 0;
    p.pos.set(x, y, z); p.prev.copy(p.pos);
  }
  p.pos.set(spawn.x, spawn.y, spawn.z); p.prev.copy(p.pos);
  return Object.assign(p, { step, look, teleport, body, collider: col });
}
