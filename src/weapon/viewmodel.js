// Gun + arms placement and motion (feel.md#viewmodel, #reload): ready pose along aim, sway, breathing, walk bob, low-ready,
// trigger + slide (lock on empty), recoil spring + aim climb, ammo 15+1, reload. Emits events; fire.js does the hitscan.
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
  recoil: { omega: 26, zeta: 0.62, back: 0.045, up: 0.012, pitch: 7.5, yaw: 1.4, roll: 1.8 },
  climb: { pitch: 0.55, yaw: 0.25, recover: 0.7, time: 0.35 },
  camKick: { pitch: 0.35, back: 0.004 },
  ammo: { mag: 15, chamber: 1 },
  reload: { dur: 1.95, tactical: 0.6, cant: 22, closer: 0.06, lift: 0.02, inputAt: 0.90, autoDelay: 0.3,
    keys: { inEnd: 0.12, magOut: 0.12, magGone: 0.2, magBack: 0.45, magIn: 0.62, slide: 0.78, outStart: 0.85 }, magDrop: 0.12, seatJolt: 0.008 },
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
  const rec = createSpring(6, c.recoil.omega, c.recoil.zeta);   // 0 x, 1 y, 2 z(back), 3 pitch, 4 yaw, 5 roll
  const mag = pistol.parts.magazine, magHome = mag.position.clone();
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  const vm = { root, pistol, arms, low: 0, wall: 99, slideT: 1, lastShot: -1, runStop: 0, t: 0, fired: 0, canFire: true,
    mag: c.ammo.mag, chamber: c.ammo.chamber, locked: false, reloading: false, rt: 0, rdur: 0, autoReloadAt: -1 };
  let wasDown = false, wasR = false, lowWant = 0, trig = 0, init = false, climbLeft = 0, climbYawLeft = 0, rkeys = 0, chamberedAtStart = false;
  const emit = (name) => vm.onEvent?.(name);

  function shoot() {
    vm.lastShot = vm.t; vm.fired++; vm.chamber = 0;
    if (vm.mag > 0) { vm.mag--; vm.chamber = 1; vm.slideT = 0; } else { vm.locked = true; vm.slideT = 0; }
    const R = c.recoil, w = R.omega, z = R.zeta;
    rec.v[2] += impulseFor(R.back, w, z); rec.v[1] += impulseFor(R.up, w, z); rec.v[3] += impulseFor(R.pitch * D2R, w, z);
    rec.v[4] += impulseFor(R.yaw * D2R * (Math.random() * 2 - 1), w, z); rec.v[5] += impulseFor(R.roll * D2R * (Math.random() * 2 - 1), w, z);
    const C = c.climb, dp = C.pitch * D2R, dy = C.yaw * D2R * (Math.random() < 0.5 ? -1 : 1);
    player.look(-dy, -dp); climbLeft += dp * C.recover; climbYawLeft += dy * C.recover;
    rig.kick(2, c.camKick.pitch * D2R); rig.kick(1, c.camKick.back);
    emit('fire');
  }
  vm.startReload = () => {
    if (vm.reloading || vm.mag >= c.ammo.mag) return;
    const Rl = c.reload; chamberedAtStart = vm.chamber > 0;
    vm.reloading = true; vm.rt = 0; vm.rdur = Rl.dur - (chamberedAtStart ? Rl.tactical : 0); rkeys = 0; vm.autoReloadAt = -1;
  };
  const due = (bit, at, t) => { if ((rkeys & bit) || t < at) return false; rkeys |= bit; return true; };
  function reloadStep(dt) {
    const Rl = c.reload, K = Rl.keys;
    vm.rt += dt; const t = Math.min(1, vm.rt / vm.rdur);
    if (due(1, K.magOut, t)) emit('magOut');
    if (due(2, K.magGone, t)) { mag.visible = false; vm.mag = 0; emit('magDrop'); }
    if (due(4, K.magBack, t)) mag.visible = true;
    if (due(8, K.magIn, t)) { vm.mag = c.ammo.mag; rec.v[1] += impulseFor(Rl.seatJolt, c.recoil.omega, c.recoil.zeta); emit('magIn'); }
    if (!chamberedAtStart && due(16, K.slide, t)) { vm.locked = false; vm.slideT = c.slide.back; vm.mag--; vm.chamber = 1; emit('slideRelease'); }
    // magazine motion: slides down out of the well, then rises back in
    let off = 0;
    if (t < K.magGone) off = Math.max(0, (t - K.magOut) / (K.magGone - K.magOut)) * 0.05;
    else if (t < K.magIn) off = t < K.magBack ? 0.3 : 0.12 * (1 - easeOut((t - K.magBack) / (K.magIn - K.magBack)));
    mag.position.set(magHome.x, magHome.y - off, magHome.z + off * 0.32);
    if (t >= 1) { vm.reloading = false; mag.position.copy(magHome); mag.visible = true; }
    // pose weight: in 0..inEnd, out outStart..1
    const w = t < K.inEnd ? easeOut(t / K.inEnd) : t > K.outStart ? 1 - smooth((t - K.outStart) / (1 - K.outStart)) : 1;
    return vm.reloading ? w : 0;
  }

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

    // recoil spring (gun space about the grip) + reload pose
    rec.omega = c.recoil.omega; rec.zeta = c.recoil.zeta; rec.step(dt);
    const rw = vm.reloading ? reloadStep(dt) : 0, Rl = c.reload;
    gun.position.x += rec.x[0]; gun.position.y += rec.x[1] + Rl.lift * rw; gun.position.z += rec.x[2] + Rl.closer * rw;
    e.set(rec.x[3], rec.x[4], rec.x[5] - Rl.cant * D2R * rw, 'YXZ'); gun.quaternion.multiply(qA.setFromEuler(e));
    // aim climb recovery: 70 % of each shot's climb returns over ~0.35 s
    if (climbLeft > 1e-6 || Math.abs(climbYawLeft) > 1e-6) {
      const k = 1 - Math.exp(-dt * 3 / c.climb.time), dp = climbLeft * k, dy = climbYawLeft * k;
      climbLeft -= dp; climbYawLeft -= dy; player.look(dy, dp);
    }

    // trigger: one shot per press, rate-capped, blocked in low-ready / right after running / while reloading
    const down = !!input.fire, rDown = !!input.reload;
    const busy = vm.reloading && vm.rt / vm.rdur < c.reload.inputAt;
    vm.canFire = vm.low < 0.5 && vm.t - vm.runStop > L.runFireBlock && !busy;
    if (down && !wasDown && vm.canFire && vm.t - vm.lastShot >= c.fireCap) {
      if (vm.chamber > 0) shoot();
      else { vm.lastShot = vm.t; emit('dry'); if (vm.mag === 0 && !vm.reloading) vm.autoReloadAt = vm.t + c.reload.autoDelay; }
    }
    if (rDown && !wasR && !busy) vm.startReload();
    if (vm.autoReloadAt > 0 && vm.t >= vm.autoReloadAt) vm.startReload();
    wasDown = down; wasR = rDown;
    trig += ((down ? 1 : 0) - trig) * Math.min(1, dt * c.trigger.speed);
    trigger.position.z = trig * c.trigger.travel;
    vm.slideT += dt;
    const S = c.slide, st = vm.slideT;
    const back = vm.locked ? Math.min(1, st / S.back) : st < S.back ? st / S.back : st < S.back + S.fwd ? 1 - easeOut((st - S.back) / S.fwd) : 0;
    slide.position.z = back * S.travel;

    root.updateMatrixWorld(true);
    arms.update();
  };
  return vm;
}
const easeOut = (x) => 1 - (1 - x) * (1 - x) * (1 - x);
const smooth = (x) => x * x * (3 - 2 * x);
