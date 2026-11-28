// Chest-mounted body camera (feel.md#camera, #lean): aim vs torso springs, footstep impulses, micro-jitter, collision-clamped lean.
import * as THREE from 'three';
import { createSpring, impulseFor, valueNoise } from '../core/spring.js';

const D2R = Math.PI / 180;
export const CAM_CFG = {
  mountH: 1.36, mountFwd: 0.14, fov: 78, near: 0.02, far: 120,
  torsoOmega: 14, pitchShare: 0.55,
  step: { strideWalk: 0.72, strideRun: 1.05, runSpeed: 3.55, omega: 22, zeta: 0.55, downWalk: 0.012, downRun: 0.024, rollWalk: 0.6, rollRun: 1.2, yaw: 0.25 },
  jitter: { idle: 0.08, move: 0.25, f1: 1.3, f2: 4.1, octave2: 0.45 },
  land: { dv: 2, down: 0.03 },
  lean: { omega: 10, roll: 14, lateral: 0.32, drop: 0.03, castR: 0.16, margin: 0.03, speedMul: 0.6, muzzleFwd: 0.6, muzzleDown: 0.1 },
};

// shake channels: 0 y, 1 z, 2 pitch, 3 yaw, 4 roll (rad)
export function createCamRig(phys, player, camera) {
  const c = CAM_CFG, { world, RAPIER } = phys;
  camera.fov = c.fov; camera.near = c.near; camera.far = c.far; camera.updateProjectionMatrix();
  const torso = new THREE.Object3D(); torso.name = 'torso'; torso.rotation.order = 'YXZ';
  camera.parent?.add(torso); torso.add(camera);
  camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);

  const yawS = createSpring(2, c.torsoOmega, 1);            // 0 yaw, 1 pitch (critically damped)
  const shake = createSpring(5, c.step.omega, c.step.zeta);
  const leanS = createSpring(1, c.lean.omega, 1);
  const noise = [0, 1, 2, 3, 4, 5].map((i) => valueNoise(i + 1));
  yawS.reset([player.yaw, player.pitch * c.pitchShare]);

  const rig = { torso, camera, lean: 0, leanMax: 1, speed: 0, aimYaw: 0, aimPitch: 0, stepSide: 1, onStep: null, speedMul: 1 };
  const foot = new THREE.Vector3(), lastFoot = new THREE.Vector3().copy(player.pos), base = new THREE.Vector3(), right = new THREE.Vector3();
  const p1 = new THREE.Vector3(), aimDir = new THREE.Vector3();
  const ball = new RAPIER.Ball(c.lean.castR), rot = { x: 0, y: 0, z: 0, w: 1 }, vel = { x: 0, y: 0, z: 0 };
  let dist = 0, t = 0, lastVy = 0, moveAmt = 0;

  /** Fraction (0..1) of a full lean in direction `dir` (±1) that is free from `from`, minus the safety margin. */
  function freeLean(from, dir, len) {
    vel.x = right.x * dir * len; vel.y = -c.lean.drop; vel.z = right.z * dir * len;
    const hit = world.castShape(from, rot, vel, ball, 0, 1, false, undefined, phys.groups.player, player.collider, player.body);
    if (!hit) return 1;
    return Math.max(0, (hit.time_of_impact * len - c.lean.margin) / len);
  }

  rig.kick = (ch, amp) => { shake.v[ch] += impulseFor(amp, c.step.omega, c.step.zeta); };   // recoil camera share (peak ≈ amp)
  rig.update = (dt, alpha, leanInput) => {
    t += dt;
    rig.aimYaw = player.yaw; rig.aimPitch = player.pitch;
    yawS.omega = c.torsoOmega; shake.omega = c.step.omega; shake.zeta = c.step.zeta; leanS.omega = c.lean.omega;
    yawS.target[0] = player.yaw; yawS.target[1] = player.pitch * c.pitchShare; yawS.step(dt);
    const ty = yawS.x[0], tp = yawS.x[1];

    // position: interpolated feet → chest mount, 0.14 forward along torso yaw
    foot.lerpVectors(player.prev, player.pos, alpha);
    right.set(Math.cos(ty), 0, -Math.sin(ty));
    base.set(foot.x - Math.sin(ty) * c.mountFwd, foot.y + c.mountH, foot.z - Math.cos(ty) * c.mountFwd);

    // footsteps: impulses every stride, nothing in between
    const hs = Math.hypot(player.vel.x, player.vel.z); rig.speed = hs;
    const running = hs > c.step.runSpeed, s = c.step;
    dist += Math.hypot(foot.x - lastFoot.x, foot.z - lastFoot.z); lastFoot.copy(foot);
    if (dist >= (running ? s.strideRun : s.strideWalk)) {
      dist = 0; rig.stepSide = -rig.stepSide;
      const down = running ? s.downRun : s.downWalk, roll = (running ? s.rollRun : s.rollWalk) * D2R * rig.stepSide;
      shake.v[0] -= impulseFor(down, s.omega, s.zeta);
      shake.v[4] += impulseFor(roll, s.omega, s.zeta);
      shake.v[3] += impulseFor(s.yaw * D2R * -rig.stepSide, s.omega, s.zeta);
      rig.onStep?.(down, roll, running);
    }
    if (hs < 0.2) dist = Math.min(dist, 0.3);
    if (Math.abs(player.vy - lastVy) > c.land.dv) shake.v[0] -= impulseFor(c.land.down, s.omega, s.zeta);
    lastVy = player.vy;
    shake.step(dt);

    // lean: clamp by sphere casts from the un-leaned camera and muzzle points
    const L = c.lean, want = Math.max(-1, Math.min(1, leanInput || 0));
    let max = 1;
    if (want !== 0 || Math.abs(rig.lean) > 1e-3) {
      const dir = Math.sign(want || rig.lean);
      max = freeLean(base, dir, L.lateral);
      aimDir.set(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch));
      p1.copy(base).addScaledVector(aimDir, L.muzzleFwd); p1.y -= L.muzzleDown;
      max = Math.min(max, freeLean(p1, dir, L.lateral));
      if (Math.sign(rig.lean) === dir && Math.abs(rig.lean) > max) { leanS.x[0] = max * dir; leanS.v[0] = 0; }
      leanS.target[0] = Math.sign(want) === dir ? dir * Math.min(Math.abs(want), max) : 0;
    } else leanS.target[0] = 0;
    leanS.step(dt);
    const l = rig.lean = leanS.x[0]; rig.leanMax = max;
    rig.speedMul = 1 - (1 - L.speedMul) * Math.min(1, Math.abs(l));

    torso.position.copy(base).addScaledVector(right, L.lateral * l); torso.position.y -= L.drop * Math.abs(l);
    torso.rotation.set(tp, ty, -L.roll * D2R * l);

    // camera inside the torso: footstep spring + handheld micro-jitter
    moveAmt += ((hs > 0.3 ? 1 : 0) - moveAmt) * Math.min(1, dt * 4);
    const J = c.jitter, amp = (J.idle + (J.move - J.idle) * moveAmt) * D2R;
    const n = (i) => (noise[i](t * J.f1) + J.octave2 * noise[i + 3](t * J.f2)) / (1 + J.octave2) * amp;
    camera.position.set(0, shake.x[0], shake.x[1]);
    camera.rotation.set(shake.x[2] + n(0), shake.x[3] + n(1), shake.x[4] + n(2));
    torso.updateMatrixWorld(true);
  };
  return rig;
}
