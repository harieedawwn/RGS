// Chest-mounted body camera (feel.md#camera, #lean): elliptical free-aim deadzone, torso springs,
// movement inertia, footstep impulses, fatigue-scaled micro-jitter, focus FOV, collision-clamped lean.
import * as THREE from 'three';
import { createSpring, impulseFor, valueNoise } from '../core/spring.js';

const D2R = Math.PI / 180;
export const CAM_CFG = {
  mountH: 1.36, mountFwd: 0.14, fov: 78, near: 0.02, far: 120,
  torsoOmega: 14, pitchShare: 0.55,
  deadzoneYaw: 7, deadzonePitch: 4.5, followInside: 0.18,
  inertia: { strafeRoll: 2.0, accelPitch: 0.8, refSpeed: 2.7, maxAccel: 14, omega: 10, zeta: 0.85 },
  step: { strideWalk: 0.72, strideRun: 1.05, runSpeed: 3.55, omega: 22, zeta: 0.55,
    downWalk: 0.012, downRun: 0.028, rollWalk: 0.6, rollRun: 2.4, pitchWalk: 0.28, pitchRun: 0.95, yaw: 0.25 },
  jitter: { idle: 0.08, move: 0.25, f1: 1.3, f2: 4.1, octave2: 0.45 },
  fatigue: { runRate: 0.45, fireBump: 0.18, decay: 2.5, jitterScale: 0.85 },
  focus: { fov: 71, deadzoneReduce: 0.55, jitterReduce: 0.45 },
  concussion: { fovPunch: 1.0, fovDecay: 0.08 },
  land: { dv: 2, down: 0.03 },
  lean: { omega: 10, roll: 14, lateral: 0.32, drop: 0.03, castR: 0.16, margin: 0.03, speedMul: 0.6, muzzleFwd: 0.6, muzzleDown: 0.1 },
};

/**
 * Pure zero-allocation elliptical free-aim deadzone solver.
 * Inside the ellipse, anchor stays fixed and torso follows weakly (`followInside`).
 * Outside the ellipse, anchor slides continuously along the ellipse edge so there is zero pop.
 */
export function solveEllipticalDeadzone(aimYaw, aimPitch, anchorYaw, anchorPitch, dzYaw, dzPitch, followInside, out) {
  const ry = Math.max(1e-4, dzYaw);
  const rp = Math.max(1e-4, dzPitch);
  let dy = aimYaw - anchorYaw;
  let dp = aimPitch - anchorPitch;
  const eDist = Math.hypot(dy / ry, dp / rp);
  let aY = anchorYaw;
  let aP = anchorPitch;
  if (eDist > 1) {
    const inv = 1 / eDist;
    aY = aimYaw - dy * inv;
    aP = aimPitch - dp * inv;
    dy = aimYaw - aY;
    dp = aimPitch - aP;
  }
  out.anchorYaw = aY;
  out.anchorPitch = aP;
  out.targetYaw = aY + dy * followInside;
  out.targetPitch = aP + dp * followInside;
  return out;
}

// shake channels: 0 y, 1 z, 2 pitch, 3 yaw, 4 roll (rad)
// inertiaS channels: 0 accelPitch, 1 strafeRoll (rad)
export function createCamRig(phys, player, camera) {
  const c = CAM_CFG, { world, RAPIER } = phys;
  camera.fov = c.fov; camera.near = c.near; camera.far = c.far; camera.updateProjectionMatrix();
  const torso = new THREE.Object3D(); torso.name = 'torso'; torso.rotation.order = 'YXZ';
  camera.parent?.add(torso); torso.add(camera);
  camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);

  const yawS = createSpring(2, c.torsoOmega, 1);            // 0 yaw, 1 pitch (critically damped)
  const shake = createSpring(5, c.step.omega, c.step.zeta);
  const inertiaS = createSpring(2, c.inertia.omega, c.inertia.zeta);
  const leanS = createSpring(1, c.lean.omega, 1);
  const noise = [0, 1, 2, 3, 4, 5].map((i) => valueNoise(i + 1));
  yawS.reset([player.yaw, player.pitch * c.pitchShare]);

  const dz = { anchorYaw: player.yaw, anchorPitch: player.pitch, targetYaw: player.yaw, targetPitch: player.pitch };
  const rig = { torso, camera, lean: 0, leanMax: 1, speed: 0, aimYaw: 0, aimPitch: 0, stepSide: 1, onStep: null, speedMul: 1, fatigue: 0, aimBlend: 0, fovKick: 0 };
  const foot = new THREE.Vector3(), lastFoot = new THREE.Vector3().copy(player.pos), base = new THREE.Vector3(), right = new THREE.Vector3();
  const p1 = new THREE.Vector3(), aimDir = new THREE.Vector3();
  const ball = new RAPIER.Ball(c.lean.castR), rot = { x: 0, y: 0, z: 0, w: 1 }, vel = { x: 0, y: 0, z: 0 };
  let dist = 0, t = 0, lastVy = 0, lastVFwd = 0, moveAmt = 0, hasVFwd = false;

  /** Fraction (0..1) of a full lean in direction `dir` (±1) that is free from `from`, minus the safety margin. */
  function freeLean(from, dir, len) {
    vel.x = right.x * dir * len; vel.y = -c.lean.drop; vel.z = right.z * dir * len;
    const hit = world.castShape(from, rot, vel, ball, 0, 1, false, undefined, phys.groups.player, player.collider, player.body);
    if (!hit) return 1;
    return Math.max(0, (hit.time_of_impact * len - c.lean.margin) / len);
  }

  rig.kick = (ch, amp) => { shake.v[ch] += impulseFor(amp, c.step.omega, c.step.zeta); };   // recoil camera share (peak ≈ amp)
  rig.punchFov = (deg = c.concussion.fovPunch) => {
    rig.fovKick = Math.min(deg * 1.6, rig.fovKick + deg);
    camera.fov = c.fov - (c.fov - c.focus.fov) * rig.aimBlend + rig.fovKick;
    camera.updateProjectionMatrix();
  };
  rig.addFatigue = (amount = c.fatigue.fireBump) => { rig.fatigue = Math.min(1, rig.fatigue + amount); };
  rig.snapToPlayer = () => {
    dz.anchorYaw = dz.targetYaw = player.yaw;
    dz.anchorPitch = dz.targetPitch = player.pitch;
    yawS.reset([player.yaw, player.pitch * c.pitchShare]);
    inertiaS.reset([0, 0]);
    leanS.reset([0]);
    rig.lean = 0; rig.speed = 0; rig.aimYaw = player.yaw; rig.aimPitch = player.pitch;
    lastFoot.copy(player.pos);
    dist = 0; lastVy = 0; lastVFwd = 0; hasVFwd = false;
    const sinY = Math.sin(player.yaw), cosY = Math.cos(player.yaw);
    torso.position.set(player.pos.x - sinY * c.mountFwd, player.pos.y + c.mountH, player.pos.z - cosY * c.mountFwd);
    torso.rotation.set(player.pitch * c.pitchShare, player.yaw, 0);
    torso.updateMatrixWorld(true);
  };
  rig.update = (dt, alpha, leanInput, aimBlend = 0) => {
    t += dt;
    const aimE = Math.max(0, Math.min(1, aimBlend || 0));
    rig.aimBlend = aimE;
    rig.aimYaw = player.yaw; rig.aimPitch = player.pitch;

    // Elliptical free-aim deadzone (shrunk smoothly during tactical focus aim)
    const dzScale = Math.max(0.05, 1 - c.focus.deadzoneReduce * aimE);
    solveEllipticalDeadzone(
      player.yaw, player.pitch,
      dz.anchorYaw, dz.anchorPitch,
      c.deadzoneYaw * D2R * dzScale,
      c.deadzonePitch * D2R * dzScale,
      c.followInside,
      dz
    );
    yawS.omega = c.torsoOmega; shake.omega = c.step.omega; shake.zeta = c.step.zeta;
    inertiaS.omega = c.inertia.omega; inertiaS.zeta = c.inertia.zeta; leanS.omega = c.lean.omega;
    yawS.target[0] = dz.targetYaw; yawS.target[1] = dz.targetPitch * c.pitchShare; yawS.step(dt);
    const ty = yawS.x[0], tp = yawS.x[1];

    // Smooth vertical FOV narrowing during tactical focus aim + gunshot concussion FOV punch (~80ms decay)
    if (rig.fovKick > 1e-4) {
      rig.fovKick *= Math.exp((-dt * 3) / Math.max(0.015, c.concussion.fovDecay));
      if (rig.fovKick < 1e-4) rig.fovKick = 0;
    }
    const targetFov = c.fov - (c.fov - c.focus.fov) * aimE + rig.fovKick;
    if (Math.abs(camera.fov - targetFov) > 1e-4) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    // position: interpolated feet → chest mount, 0.14 forward along torso yaw
    foot.lerpVectors(player.prev, player.pos, alpha);
    const sinY = Math.sin(ty), cosY = Math.cos(ty);
    right.set(cosY, 0, -sinY);
    base.set(foot.x - sinY * c.mountFwd, foot.y + c.mountH, foot.z - cosY * c.mountFwd);

    // movement inertia: lateral strafe roll + forward/back acceleration pitch tilt
    const I = c.inertia;
    const vRight = player.vel.x * right.x + player.vel.z * right.z;
    const vFwd = player.vel.x * (-sinY) + player.vel.z * (-cosY);
    if (!hasVFwd) { lastVFwd = vFwd; hasVFwd = true; }
    const aFwd = dt > 1e-5 ? Math.max(-I.maxAccel, Math.min(I.maxAccel, (vFwd - lastVFwd) / dt)) : 0;
    lastVFwd = vFwd;
    const strafeNorm = Math.max(-1.25, Math.min(1.25, vRight / Math.max(0.1, I.refSpeed)));
    inertiaS.target[0] = (aFwd / Math.max(0.1, I.maxAccel)) * I.accelPitch * D2R;
    inertiaS.target[1] = -strafeNorm * I.strafeRoll * D2R;
    inertiaS.step(dt);

    // footsteps: impulses every stride, stronger sprint bounce + subtle pitch dip on footfall
    const hs = Math.hypot(player.vel.x, player.vel.z); rig.speed = hs;
    const running = hs > c.step.runSpeed, s = c.step;
    dist += Math.hypot(foot.x - lastFoot.x, foot.z - lastFoot.z); lastFoot.copy(foot);
    if (dist >= (running ? s.strideRun : s.strideWalk)) {
      dist = 0; rig.stepSide = -rig.stepSide;
      const down = running ? s.downRun : s.downWalk;
      const roll = (running ? s.rollRun : s.rollWalk) * D2R * rig.stepSide;
      const pitchDip = (running ? s.pitchRun : s.pitchWalk) * D2R;
      shake.v[0] -= impulseFor(down, s.omega, s.zeta);
      shake.v[2] -= impulseFor(pitchDip, s.omega, s.zeta);
      shake.v[4] += impulseFor(roll, s.omega, s.zeta);
      shake.v[3] += impulseFor(s.yaw * D2R * -rig.stepSide, s.omega, s.zeta);
      rig.onStep?.(down, roll, running);
    }
    if (hs < 0.2) dist = Math.min(dist, 0.3);
    if (Math.abs(player.vy - lastVy) > c.land.dv) shake.v[0] -= impulseFor(c.land.down, s.omega, s.zeta);
    lastVy = player.vy;
    shake.step(dt);

    // sprint / fire fatigue (decays smoothly over ~2.5s)
    const F = c.fatigue;
    if (running) rig.fatigue = Math.min(1, rig.fatigue + F.runRate * dt);
    else if (rig.fatigue > 0) rig.fatigue = Math.max(0, rig.fatigue * Math.exp((-dt * 3) / Math.max(0.2, F.decay)));
    if (rig.fatigue < 1e-4) rig.fatigue = 0;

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

    // camera inside the torso: footstep spring + movement inertia + fatigue-scaled micro-jitter
    moveAmt += ((hs > 0.3 ? 1 : 0) - moveAmt) * Math.min(1, dt * 4);
    const J = c.jitter;
    const fatigueMul = 1 + F.jitterScale * rig.fatigue;
    const focusMul = 1 - c.focus.jitterReduce * aimE;
    const amp = (J.idle + (J.move - J.idle) * moveAmt) * fatigueMul * focusMul * D2R;
    const n = (i) => (noise[i](t * J.f1) + J.octave2 * noise[i + 3](t * J.f2)) / (1 + J.octave2) * amp;
    camera.position.set(0, shake.x[0], shake.x[1]);
    camera.rotation.set(
      shake.x[2] + inertiaS.x[0] + n(0),
      shake.x[3] + n(1),
      shake.x[4] + inertiaS.x[1] + n(2)
    );
    torso.updateMatrixWorld(true);
  };
  return rig;
}
