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
  focus: { blend: 0.16, offset: [0.004, -0.004, -0.34], cant: 4.0, swayMul: 0.45, breathMul: 0.35, bobMul: 0.5 },
  sway: { omega: 16, zeta: 0.8, max: 0.025, gain: 1 },
  breath: { pitch: 0.15, pf: 0.25, yaw: 0.1, yf: 0.18 },
  bob: { mul: 1.4, delay: 0.05, omega: 22, zeta: 0.55, rollMul: 0.6 },
  low: { pitch: 38, back: 0.12, down: 0.04, blend: 0.22, margin: 0.15, hysteresis: 0.06, runFireBlock: 0.18 },
  compress: { pitch: 34, back: 0.26, down: 0.1, wallGap: 0.05 }, // extra on top of low-ready when the wall is closer than the gun is long
  slide: { travel: 0.032, back: 0.022, fwd: 0.045 },
  barrel: { threshold: 0.15, fullAt: 0.65, tilt: 2.6, drop: 0.0005, back: 0.0025 },
  trigger: { angle: 20, speed: 60 },
  index: { lowThreshold: 0.25, blendSpeed: 14 },
  slideStop: { angle: 12, speed: 42 },
  fireCap: 0.11,
  recoil: {
    kick: { omega: 46, zeta: 0.86, back: 0.044, up: 0.008, pitch: 7.2, yaw: 1.5, roll: 2.0 },
    settle: { omega: 14, zeta: 0.96, back: 0.012, up: 0.009, pitch: 2.4, yaw: 0.55, roll: 0.8 },
    rapid: { window: 0.25, heatPerShot: 0.28, decay: 0.9, maxHeat: 1.0, yawRollBoost: 1.45, stiffDrop: 0.28 },
  },
  climb: { pitch: 0.55, yaw: 0.25, recover: 0.7, time: 0.35 },
  camKick: { pitch: 0.40, back: 0.0045, roll: 0.28, fov: 1.0 },
  ammo: { mag: 15, chamber: 1 },
  reload: { dur: 1.95, tactical: 0.6, cant: 22, closer: 0.06, lift: 0.02, inputAt: 0.90, autoDelay: 0.3,
    keys: { inEnd: 0.12, magOut: 0.12, magGone: 0.2, magBack: 0.45, magIn: 0.62, slide: 0.78, outStart: 0.85 }, magDrop: 0.12, seatJolt: 0.008 },
};

/** Pure rapid-fire heat accumulation helper (unit-testable). */
export function nextRapidHeat(heat, gap, cfg = VM_CFG.recoil.rapid) {
  if (gap >= 0 && gap < cfg.window) {
    const closeness = 1 + (cfg.window - gap) / Math.max(0.01, cfg.window);
    return Math.min(cfg.maxHeat, heat + cfg.heatPerShot * closeness);
  }
  return Math.min(cfg.maxHeat, heat + cfg.heatPerShot * 0.25);
}

/** Pure Browning tilt-barrel kinematics from normalized slide travel `back` ∈ [0, 1]. */
export function computeBarrelAction(back, cfg = VM_CFG.barrel, out = { tiltRad: 0, dropY: 0, backZ: 0 }) {
  const span = Math.max(1e-4, cfg.fullAt - cfg.threshold);
  const raw = Math.max(0, Math.min(1, (back - cfg.threshold) / span));
  const t = raw * raw * (3 - 2 * raw);
  out.tiltRad = t * cfg.tilt * D2R;
  out.dropY = t * cfg.drop;
  out.backZ = t * cfg.back;
  return out;
}

/** Pure trigger pivot rotation (rad) around upper pin — negative X swings shoe rearward (+Z). */
export function computeTriggerRotation(pull, cfg = VM_CFG.trigger) {
  return (-Math.max(0, Math.min(1, pull)) * cfg.angle * D2R) || 0;
}

/** Pure slide-stop lever rotation (rad) around forward pin — negative X lifts rear lever upward (+Y). */
export function computeSlideStopRotation(upAmt, cfg = VM_CFG.slideStop) {
  return (-Math.max(0, Math.min(1, upAmt)) * cfg.angle * D2R) || 0;
}

export function createViewmodel(phys, player, rig, opts = {}) {
  const c = VM_CFG, { world, RAPIER } = phys;
  const root = new THREE.Group(); root.name = 'viewmodel'; rig.torso.add(root);
  const pistol = buildPistol(opts); root.add(pistol.root);
  const arms = buildArms(pistol, root);
  const gun = pistol.root, slide = pistol.parts.slide, barrel = pistol.parts.barrel, trigger = pistol.parts.trigger, slideStop = pistol.parts.slideStop;

  const sway = createSpring(3, c.sway.omega, c.sway.zeta);
  const bob = createSpring(2, c.bob.omega, c.bob.zeta);       // 0 y, 1 roll
  const pending = [];                                         // delayed bob impulses [time, dy, roll]
  const pivot = new THREE.Vector3(...c.pivot), offset = new THREE.Vector3(...c.offset);
  const focusOffset = new THREE.Vector3(...c.focus.offset), curOffset = new THREE.Vector3();
  const qT = new THREE.Quaternion(), qA = new THREE.Quaternion(), qR = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const v = new THREE.Vector3(), lastPos = new THREE.Vector3(), lastVel = new THREE.Vector3(), vel = new THREE.Vector3(), inv = new THREE.Quaternion();
  const recKick = createSpring(6, c.recoil.kick.omega, c.recoil.kick.zeta);       // 0 x, 1 y, 2 z(back), 3 pitch, 4 yaw, 5 roll
  const recSettle = createSpring(6, c.recoil.settle.omega, c.recoil.settle.zeta);
  const mag = pistol.parts.magazine, magHome = mag.position.clone(), barrelHome = barrel.position.clone();
  const barrelAct = { tiltRad: 0, dropY: 0, backZ: 0 };
  const armsState = { trig: 0, indexStraight: 0, reload: { active: false, t: 0, chambered: false, keys: c.reload.keys } };
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  const vm = { root, pistol, arms, low: 0, aim: 0, heat: 0, wall: 99, slideT: 1, slideBack: 0, barrelTilt: 0, slideStopUp: 0, indexStraight: 0, lastShot: -1, runStop: 0, t: 0, fired: 0, canFire: true,
    mag: c.ammo.mag, chamber: c.ammo.chamber, locked: false, reloading: false, rt: 0, rdur: 0, autoReloadAt: -1 };
  let wasDown = false, wasR = false, lowWant = 0, trig = 0, ssAmt = 0, init = false, climbLeft = 0, climbYawLeft = 0, rkeys = 0, chamberedAtStart = false;
  const emit = (name) => vm.onEvent?.(name);

  function shoot() {
    const R = c.recoil, K = R.kick, S = R.settle, Rp = R.rapid;
    const gap = vm.lastShot >= 0 ? vm.t - vm.lastShot : 99;
    vm.heat = nextRapidHeat(vm.heat, gap, Rp);
    vm.lastShot = vm.t; vm.fired++; vm.chamber = 0;
    if (vm.mag > 0) { vm.mag--; vm.chamber = 1; vm.slideT = 0; } else { vm.locked = true; vm.slideT = 0; }

    const instab = 1 + Rp.yawRollBoost * vm.heat;
    const yawDir = Math.random() * 2 - 1;
    const rollDir = Math.random() * 2 - 1;
    // Stage 1: violent sharp kick impulse
    recKick.v[2] += impulseFor(K.back, K.omega, K.zeta);
    recKick.v[1] += impulseFor(K.up, K.omega, K.zeta);
    recKick.v[3] += impulseFor(K.pitch * D2R, K.omega, K.zeta);
    recKick.v[4] += impulseFor(K.yaw * D2R * yawDir * instab, K.omega, K.zeta);
    recKick.v[5] += impulseFor(K.roll * D2R * rollDir * instab, K.omega, K.zeta);
    // Stage 2: heavier grip recovery without bouncy oscillation
    const sOmega = S.omega * Math.max(0.4, 1 - Rp.stiffDrop * vm.heat);
    recSettle.v[2] += impulseFor(S.back, sOmega, S.zeta);
    recSettle.v[1] += impulseFor(S.up, sOmega, S.zeta);
    recSettle.v[3] += impulseFor(S.pitch * D2R, sOmega, S.zeta);
    recSettle.v[4] += impulseFor(S.yaw * D2R * yawDir * instab, sOmega, S.zeta);
    recSettle.v[5] += impulseFor(S.roll * D2R * rollDir * instab, sOmega, S.zeta);

    const C = c.climb, dp = C.pitch * D2R, dy = C.yaw * D2R * (Math.random() < 0.5 ? -1 : 1) * (1 + 0.5 * vm.heat);
    player.look(-dy, -dp); climbLeft += dp * C.recover; climbYawLeft += dy * C.recover;
    // Camera gunshot concussion: pitch + back jolt + randomized roll + brief FOV punch
    rig.kick(2, c.camKick.pitch * D2R);
    rig.kick(1, c.camKick.back);
    rig.kick(4, c.camKick.roll * D2R * (Math.random() < 0.5 ? -1 : 1) * (1 + 0.35 * vm.heat));
    rig.punchFov?.(c.camKick.fov);
    rig.addFatigue?.();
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
    vm.rt += dt; const t = Math.min(1, vm.rt / Math.max(0.05, vm.rdur));
    if (due(1, K.magOut, t)) emit('magOut');
    if (due(2, K.magGone, t)) { mag.visible = false; vm.mag = 0; emit('magDrop'); }
    if (due(4, K.magBack, t)) mag.visible = true;
    if (due(8, K.magIn, t)) { vm.mag = c.ammo.mag; recSettle.v[1] += impulseFor(Rl.seatJolt, c.recoil.settle.omega, c.recoil.settle.zeta); emit('magIn'); }
    if (!chamberedAtStart && due(16, K.slide, t)) { vm.locked = false; vm.slideT = c.slide.back; vm.mag--; vm.chamber = 1; emit('slideRelease'); }
    // magazine motion: slides down out of the well, then rises synced with the left hand into magHome
    let off = 0;
    if (t < K.magGone) off = Math.max(0, (t - K.magOut) / Math.max(1e-4, K.magGone - K.magOut)) * 0.05;
    else if (t < K.magIn) off = t < K.magBack ? 0.28 : 0.16 * (1 - easeOut((t - K.magBack) / Math.max(1e-4, K.magIn - K.magBack)));
    mag.position.set(magHome.x, magHome.y - off, magHome.z + off * 0.32);
    armsState.reload.active = t < 1;
    armsState.reload.t = t;
    armsState.reload.chambered = chamberedAtStart;
    if (t >= 1) { vm.reloading = false; mag.position.copy(magHome); mag.visible = true; }
    // pose weight: in 0..inEnd, out outStart..1
    const w = t < K.inEnd ? easeOut(t / K.inEnd) : t > K.outStart ? 1 - smooth((t - K.outStart) / (1 - K.outStart)) : 1;
    return vm.reloading ? w : 0;
  }

  rig.onStep = (down, roll) => pending.push([vm.t + c.bob.delay, down * c.bob.mul, roll * c.bob.rollMul]);

  vm.update = (dt, input) => {
    vm.t += dt;
    sway.omega = c.sway.omega; sway.zeta = c.sway.zeta; bob.omega = c.bob.omega; bob.zeta = c.bob.zeta;
    pivot.set(c.pivot[0], c.pivot[1], c.pivot[2]);
    offset.set(c.offset[0], c.offset[1], c.offset[2]);
    focusOffset.set(c.focus.offset[0], c.focus.offset[1], c.focus.offset[2]);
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
    const lowE = smooth(vm.low);
    const comp = Math.max(0, Math.min(1, (c.reach + c.compress.wallGap - vm.wall) / (c.reach * 0.7)));

    // right-click tactical focus aim: blocked when sprinting, reloading, or in low-ready
    const F = c.focus;
    const aimWant = input.aim && !running && !vm.reloading && lowWant < 0.5 && vm.low < 0.5 ? 1 : 0;
    vm.aim += Math.sign(aimWant - vm.aim) * Math.min(Math.abs(aimWant - vm.aim), dt / Math.max(0.02, F.blend));
    const aimE = smooth(vm.aim);
    const swayMul = 1 + (F.swayMul - 1) * aimE;
    const breathMul = 1 + (F.breathMul - 1) * aimE;
    const bobMul = 1 + (F.bobMul - 1) * aimE;

    // ready/focus pose: gun always points along aim (free-aim, never hard-locked to screen center)
    e.set(rig.aimPitch, rig.aimYaw, rig.torso.rotation.z); qA.setFromEuler(e);
    qT.copy(rig.torso.quaternion).invert(); qR.multiplyQuaternions(qT, qA);
    curOffset.lerpVectors(offset, focusOffset, aimE);
    gun.position.copy(curOffset).applyQuaternion(qR).add(pivot);
    gun.quaternion.copy(qR);
    // breathing + lean cant + tactical focus cant + bob roll
    const B = c.breath;
    e.set(
      Math.sin(vm.t * B.pf * 2 * Math.PI) * B.pitch * breathMul * D2R - (L.pitch * lowE + c.compress.pitch * comp) * D2R,
      Math.sin(vm.t * B.yf * 2 * Math.PI + 1.3) * B.yaw * breathMul * D2R,
      -c.cant * D2R * rig.lean + F.cant * D2R * aimE + bob.x[1] * bobMul,
      'YXZ'
    );
    gun.quaternion.multiply(qA.setFromEuler(e));
    gun.position.x += sway.x[0] * swayMul;
    gun.position.y += sway.x[1] * swayMul + bob.x[0] * bobMul - L.down * lowE - c.compress.down * comp;
    gun.position.z += sway.x[2] * swayMul + L.back * lowE + c.compress.back * comp;

    // dual-stage recoil springs (fast violent kick + heavier damped settle) + rapid-fire heat decay + reload pose
    const R = c.recoil, Rp = R.rapid;
    if (vm.heat > 0) vm.heat = Math.max(0, vm.heat - dt / Math.max(0.1, Rp.decay));
    recKick.omega = R.kick.omega; recKick.zeta = R.kick.zeta; recKick.step(dt);
    recSettle.omega = R.settle.omega * Math.max(0.4, 1 - Rp.stiffDrop * vm.heat); recSettle.zeta = R.settle.zeta; recSettle.step(dt);
    const rw = vm.reloading ? reloadStep(dt) : 0, Rl = c.reload;
    if (!vm.reloading) {
      armsState.reload.active = false;
      armsState.reload.t = 0;
      if (!mag.visible) mag.visible = true;
      mag.position.copy(magHome);
    }
    const recoilZ = recKick.x[2] + recSettle.x[2];
    const recoilPitch = recKick.x[3] + recSettle.x[3];
    gun.position.x += recKick.x[0] + recSettle.x[0];
    gun.position.y += recKick.x[1] + recSettle.x[1] + Rl.lift * rw;
    gun.position.z += recoilZ + Rl.closer * rw;
    e.set(recoilPitch, recKick.x[4] + recSettle.x[4], recKick.x[5] + recSettle.x[5] - Rl.cant * D2R * rw, 'YXZ');
    gun.quaternion.multiply(qA.setFromEuler(e));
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
    trigger.rotation.x = computeTriggerRotation(trig, c.trigger);
    vm.slideT += dt;
    const S = c.slide, st = vm.slideT;
    const back = vm.locked ? Math.min(1, st / S.back) : st < S.back ? st / S.back : st < S.back + S.fwd ? 1 - easeOut((st - S.back) / S.fwd) : 0;
    vm.slideBack = back;
    slide.position.z = back * S.travel;

    // Browning tilt-barrel recoil action: chamber drops slightly and muzzle tilts up when slide cycles past threshold
    computeBarrelAction(back, c.barrel, barrelAct);
    vm.barrelTilt = barrelAct.tiltRad;
    barrel.rotation.x = barrelAct.tiltRad;
    barrel.position.set(barrelHome.x, barrelHome.y - barrelAct.dropY, barrelHome.z + barrelAct.backZ);

    // Slide-stop lever: rotates upward when locked back on empty, snaps down on slide release
    const ssTarget = vm.locked && back > 0.72 ? 1 : 0;
    ssAmt += (ssTarget - ssAmt) * Math.min(1, dt * c.slideStop.speed);
    vm.slideStopUp = ssAmt;
    slideStop.rotation.x = computeSlideStopRotation(ssAmt, c.slideStop);

    // Index finger trigger discipline: straight along frame during low-ready (sprint/wall) or reload
    const straightWant = vm.low > c.index.lowThreshold || vm.reloading ? 1 : 0;
    vm.indexStraight += (straightWant - vm.indexStraight) * Math.min(1, dt * c.index.blendSpeed);
    armsState.trig = trig;
    armsState.indexStraight = vm.indexStraight;

    root.updateMatrixWorld(true);
    arms.update(recoilZ, recoilPitch, armsState);
  };
  return vm;
}
const easeOut = (x) => 1 - (1 - x) * (1 - x) * (1 - x);
const smooth = (x) => x * x * (3 - 2 * x);
