// Gun + arms placement and motion (feel.md#viewmodel): ready pose along aim, sway, breathing, walk bob, low-ready, trigger + slide.
import * as THREE from 'three';
import { buildPistol } from './pistol-model.js';
import { buildArms } from './arms-model.js';
import { createSpring, impulseFor } from '../core/spring.js';

const D2R = Math.PI / 180;
export const VM_CFG = {
  pivot: [0, -0.05, 0], offset: [0, -0.065, -0.46], reach: 0.62,
  cant: 3,                                                   // extra roll per full lean (deg)
  sway: { omega: 16, zeta: 0.8, max: 0.025, gain: 1 },
  breath: { pitch: 0.15, pf: 0.25, yaw: 0.1, yf: 0.18 },
  bob: { mul: 1.4, delay: 0.05, omega: 22, zeta: 0.55, rollMul: 0.6 },
  low: { pitch: 38, back: 0.12, down: 0.04, blend: 0.22, margin: 0.15, hysteresis: 0.06, runFireBlock: 0.18 },
  compress: { pitch: 34, back: 0.26, down: 0.1, wallGap: 0.05 }, // extra on top of low-ready when the wall is closer than the gun is long
  slide: { travel: 0.032, back: 0.022, fwd: 0.045 },
  trigger: { travel: 0.004, speed: 60 },
  fireCap: 0.11,
};

export function createViewmodel(phys, player, rig, opts = {}) {
  const c = VM_CFG, { world, RAPIER } = phys;
  const root = new THREE.Group(); root.name = 'viewmodel'; rig.torso.add(root);
  const pistol = buildPistol(opts); root.add(pistol.root);
  const arms = buildArms(pistol, root);
  const gun = pistol.root, slide = pistol.parts.slide, trigger = pistol.parts.trigger;

  const sway = createSpring(3, c.sway.omega, c.sway.zeta);
  const bob = createSpring(2, c.bob.omega, c.bob.zeta);       // 0 y, 1 roll
  const pending = [];                                         // delayed bob impulses [time, dy, roll]
  const pivot = new THREE.Vector3(...c.pivot), offset = new THREE.Vector3(...c.offset);
  const qT = new THREE.Quaternion(), qA = new THREE.Quaternion(), qR = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const v = new THREE.Vector3(), lastPos = new THREE.Vector3(), lastVel = new THREE.Vector3(), vel = new THREE.Vector3(), inv = new THREE.Quaternion();
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  const vm = { root, pistol, arms, low: 0, wall: 99, slideT: 1, lastShot: -1, runStop: 0, t: 0, fired: 0, canFire: true };
  let wasDown = false, lowWant = 0, trig = 0, init = false;

  rig.onStep = (down, roll) => pending.push([vm.t + c.bob.delay, down * c.bob.mul, roll * c.bob.rollMul]);

  vm.update = (dt, input) => {
    vm.t += dt;
    sway.omega = c.sway.omega; sway.zeta = c.sway.zeta; bob.omega = c.bob.omega; bob.zeta = c.bob.zeta;
    const tpos = rig.torso.position;
    // inertia: torso acceleration (in torso space) kicks the gun the other way
    if (!init) { lastPos.copy(tpos); init = true; }
    vel.subVectors(tpos, lastPos).divideScalar(Math.max(dt, 1e-4)); lastPos.copy(tpos);
    v.subVectors(vel, lastVel); lastVel.copy(vel);
    inv.copy(rig.torso.quaternion).invert(); v.applyQuaternion(inv).multiplyScalar(c.sway.gain);
    if (dt > 0 && v.lengthSq() < 4) { sway.v[0] -= v.x; sway.v[1] -= v.y; sway.v[2] -= v.z; }
    sway.step(dt);
    for (let i = 0; i < 3; i++) sway.x[i] = Math.max(-c.sway.max, Math.min(c.sway.max, sway.x[i]));

    while (pending.length && pending[0][0] <= vm.t) { const [, dy, r] = pending.shift(); bob.v[0] -= impulseFor(dy, c.bob.omega, c.bob.zeta); bob.v[1] += impulseFor(r, c.bob.omega, c.bob.zeta); }
    bob.step(dt);

    // wall check along aim from the chest → low-ready (+ compress when the gun physically does not fit)
    e.set(rig.aimPitch, rig.aimYaw, 0); qA.setFromEuler(e); v.set(0, 0, -1).applyQuaternion(qA);
    ray.origin.x = tpos.x; ray.origin.y = tpos.y; ray.origin.z = tpos.z; ray.dir.x = v.x; ray.dir.y = v.y; ray.dir.z = v.z;
    const hit = world.castRay(ray, 3, true, undefined, phys.groups.player, player.collider, player.body);
    vm.wall = hit ? hit.timeOfImpact : 99;
    const L = c.low, near = c.reach + L.margin;
    const running = input.run && rig.speed > 3.0;
    if (running) vm.runStop = vm.t;
    lowWant = running || vm.wall < near - (vm.low > 0.5 ? -L.hysteresis : 0) ? 1 : 0;
    vm.low += Math.sign(lowWant - vm.low) * Math.min(Math.abs(lowWant - vm.low), dt / L.blend);
    const lowE = vm.low * vm.low * (3 - 2 * vm.low);
    const comp = Math.max(0, Math.min(1, (c.reach + c.compress.wallGap - vm.wall) / (c.reach * 0.7)));

    // ready pose: gun points along aim; pivot = shoulder midpoint
    e.set(rig.aimPitch, rig.aimYaw, rig.torso.rotation.z); qA.setFromEuler(e);
    qT.copy(rig.torso.quaternion).invert(); qR.multiplyQuaternions(qT, qA);
    gun.position.copy(offset).applyQuaternion(qR).add(pivot);
    gun.quaternion.copy(qR);
    // breathing + cant + bob roll
    const B = c.breath;
    e.set(Math.sin(vm.t * B.pf * 2 * Math.PI) * B.pitch * D2R - (L.pitch * lowE + c.compress.pitch * comp) * D2R,
      Math.sin(vm.t * B.yf * 2 * Math.PI + 1.3) * B.yaw * D2R, -c.cant * D2R * rig.lean + bob.x[1], 'YXZ');
    gun.quaternion.multiply(qA.setFromEuler(e));
    gun.position.x += sway.x[0]; gun.position.y += sway.x[1] + bob.x[0] - L.down * lowE - c.compress.down * comp; gun.position.z += sway.x[2] + L.back * lowE + c.compress.back * comp;

    // trigger + slide (no hitscan yet): one cycle per press, rate-capped, blocked in low-ready / right after running
    const down = !!input.fire;
    vm.canFire = vm.low < 0.5 && vm.t - vm.runStop > L.runFireBlock;
    if (down && !wasDown && vm.canFire && vm.t - vm.lastShot >= c.fireCap) { vm.lastShot = vm.t; vm.slideT = 0; vm.fired++; vm.onFire?.(); }
    wasDown = down;
    trig += ((down ? 1 : 0) - trig) * Math.min(1, dt * c.trigger.speed);
    trigger.position.z = trig * c.trigger.travel;
    vm.slideT += dt;
    const S = c.slide, st = vm.slideT;
    const back = st < S.back ? st / S.back : st < S.back + S.fwd ? 1 - easeOut((st - S.back) / S.fwd) : 0;
    slide.position.z = back * S.travel;

    root.updateMatrixWorld(true);
    arms.update();
  };
  return vm;
}
const easeOut = (x) => 1 - (1 - x) * (1 - x) * (1 - x);
