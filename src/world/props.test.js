import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPhysics } from './physics.js';
import { createDebris, DEBRIS_CFG } from './debris.js';
import { PROPS, spawnProp } from './props/index.js';
import { createFire } from '../weapon/fire.js';
import { SOUNDS } from '../audio/synth.js';

/** Helper: aim a synthetic muzzle & gun at target point `to` from `from` and fire 1 hitscan shot. */
function fireAt(fire, from, to) {
  const gun = new THREE.Group();
  const muzzle = new THREE.Object3D();
  gun.add(muzzle);
  gun.position.set(from[0], from[1], from[2]);
  const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  gun.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
  gun.updateMatrixWorld(true);
  return fire.shoot(muzzle, gun);
}

async function makeHarness() {
  const phys = await createPhysics();
  const scene = new THREE.Scene();
  const debris = createDebris(phys, scene);
  // Flat ground plane at y = 0
  const floor = new THREE.Mesh(new THREE.BoxGeometry(40, 0.5, 40));
  floor.position.set(0, -0.25, 0);
  scene.add(floor);
  phys.addStatic(floor, phys.RAPIER.ColliderDesc.cuboid(20, 0.25, 20), 'clay');

  const sounds = [];
  const impactLog = [];
  const audio = { play: (name, opts) => sounds.push({ name, opts }) };
  const impacts = { spawn: (p, n, surface, parent, skipDecal) => impactLog.push({ surface, skipDecal }) };
  const fire = createFire(phys, { impacts, audio });
  return { phys, scene, debris, fire, sounds, impactLog, ctx: { phys, scene } };
}

function stepPhys(phys, debris, frames = 60, dt = 1 / 60) {
  for (let i = 0; i < frames; i++) {
    phys.update(dt);
    debris.update(dt);
  }
}

test('PROPS registry contains all existing and new physics contraptions and synth exposes shatter/ping/woodBreak', () => {
  for (const id of ['crate', 'can', 'bottle', 'bench', 'target-stand', 'glass-pane', 'plank', 'steel-target', 'hanging-target', 'barrel', 'wedge', 'door']) {
    assert.ok(PROPS[id], `missing prop registration: ${id}`);
  }
  assert.equal(typeof SOUNDS.glassShatter, 'function');
  assert.equal(typeof SOUNDS.steelPing, 'function');
  assert.equal(typeof SOUNDS.woodBreak, 'function');
});

test('bottle and glass-pane shatter into pooled DEBRIS shards with glassShatter audio, cap at 48, despawn, and reset', async () => {
  const { phys, debris, fire, sounds, ctx } = await makeHarness();
  const bottle = spawnProp(ctx, 'bottle', 0, 0.14, 0, 0);
  const pane = spawnProp(ctx, 'glass-pane', 2, 0, 0, 0);
  const sheet = pane.getObjectByName('glassPane_sheet');
  stepPhys(phys, debris, 10);

  // Shoot bottle -> shatters into 6-9 pooled shards
  const hitB = fireAt(fire, [0, 0.14, 2], [0, 0.14, 0]);
  assert.equal(hitB.hit, true);
  assert.equal(bottle.visible, false, 'bottle should hide after shatter');
  assert.ok(debris.activeCount >= 6 && debris.activeCount <= 9, `expected 6-9 shards, got ${debris.activeCount}`);
  assert.ok(sounds.some((s) => s.name === 'glassShatter'), 'expected glassShatter audio');

  // Shoot glass-pane -> shatters sheet while frame stays intact
  const prevCount = debris.activeCount;
  const hitG = fireAt(fire, [2, 0.65, 2], [2, 0.65, 0]);
  assert.equal(hitG.hit, true);
  assert.equal(sheet.visible, false, 'glass pane sheet should hide after shatter');
  assert.ok(debris.activeCount >= prevCount + 7, 'glass pane should spawn 7-9 additional shards');

  // Rapid burst cap test: never exceeds DEBRIS_CFG.max (48)
  for (let i = 0; i < 10; i++) {
    debris.spawnBurst({ pos: { x: 0, y: 1, z: 0 }, dir: { x: 0, y: 0, z: -1 }, count: 9, kind: 'glass' });
  }
  assert.equal(debris.activeCount, DEBRIS_CFG.max);

  // Auto-despawn after 8.5s
  debris.update(8.5);
  assert.equal(debris.activeCount, 0, 'all debris shards should auto-despawn after 6-8s');

  // Reset restores both shattered bottle and glass pane
  phys.resetAll();
  assert.equal(bottle.visible, true, 'bottle should restore on resetAll()');
  assert.equal(sheet.visible, true, 'glass pane sheet should restore on resetAll()');
});

test('plank cracks on hit 1, snaps into 2 falling halves on hit 2 dropping perched props, and restores on reset', async () => {
  const { phys, scene, debris, fire, sounds, ctx } = await makeHarness();
  const plank = spawnProp(ctx, 'plank', 0, 0.60, 0, 0, { len: 1.2 });
  const can = spawnProp(ctx, 'can', 0, 0.69, 0, 0);
  const crack = plank.getObjectByName('plank_crack');
  const halfL = scene.getObjectByName('plank_halfL');
  const halfR = scene.getObjectByName('plank_halfR');
  stepPhys(phys, debris, 20);
  const canY0 = can.position.y;

  // Hit 1: cracks visibly, plank still intact
  fireAt(fire, [0, 0.60, 2], [0, 0.60, 0]);
  assert.equal(plank.visible, true);
  assert.equal(crack.visible, true, 'plank should show visible crack on hit 1');
  assert.equal(halfL.visible, false);
  assert.ok(sounds.some((s) => s.name === 'woodBreak' && s.opts.crack === true));

  // Hit 2: breaks into 2 dynamic falling halves and drops the perched can
  fireAt(fire, [0, 0.60, 2], [0, 0.60, 0]);
  assert.equal(plank.visible, false, 'intact plank should hide on hit 2');
  assert.equal(halfL.visible, true && halfR.visible === true, 'both dynamic halves should become visible');
  stepPhys(phys, debris, 45);
  assert.ok(halfL.position.y < 0.45 && halfR.position.y < 0.45, 'split halves should fall under gravity');
  assert.ok(can.position.y < canY0 - 0.35, `can perched above plank should drop (y0=${canY0}, y=${can.position.y})`);

  // Reset restores intact plank, hides crack & halves, and restores can
  phys.resetAll();
  assert.equal(plank.visible, true);
  assert.equal(crack.visible, false);
  assert.equal(halfL.visible, false);
  assert.equal(halfR.visible, false);
  assert.ok(Math.abs(can.position.y - 0.69) < 1e-4);
});

test('steel-target popper knocks flat, pendulum swings, hanging-target whips, door swings open, and resetAll restores all', async () => {
  const { phys, scene, debris, fire, sounds, ctx } = await makeHarness();
  spawnProp(ctx, 'steel-target', 0, 0, 0, 0, { mode: 'popper' });
  spawnProp(ctx, 'steel-target', 2.5, 0, 0, 0, { mode: 'pendulum' });
  spawnProp(ctx, 'hanging-target', 5.0, 0, 0, 0);
  spawnProp(ctx, 'door', -2.5, 0, 0, 0);

  const popper = scene.getObjectByName('steelPopper_plate');
  const gong = scene.getObjectByName('steelPendulum_gong');
  const hangPlate = scene.getObjectByName('hanging_plate');
  const doorLeaf = scene.getObjectByName('door_leaf');
  stepPhys(phys, debris, 15);

  // Shoot popper high center-mass -> rings steelPing and knocks flat backward (negative X rotation)
  fireAt(fire, [0, 0.72, 2.5], [0, 0.72, 0]);
  // Shoot pendulum gong -> swings dynamically
  fireAt(fire, [2.5, 0.90, 2.5], [2.5, 0.90, 0]);
  // Shoot hanging chain plate off-center -> whips unpredictably
  fireAt(fire, [5.12, 1.38, 2.5], [5.12, 1.38, 0]);
  // Shoot CQB door near latch edge (+X side of door) -> swings open around +Y
  fireAt(fire, [-2.12, 1.0, 2.5], [-2.12, 1.0, 0]);

  stepPhys(phys, debris, 65);
  assert.ok(sounds.filter((s) => s.name === 'steelPing').length >= 3, 'steel targets & hanging target should ring steelPing');

  const popperEuler = new THREE.Euler().setFromQuaternion(popper.quaternion, 'YXZ');
  assert.ok(popperEuler.x < -0.6, `expected steel popper to fall backward, got rx=${popperEuler.x}`);

  const doorEuler = new THREE.Euler().setFromQuaternion(doorLeaf.quaternion, 'YXZ');
  assert.ok(doorEuler.y > 0.12 && doorEuler.y <= 1.96, `expected CQB door to swing open within [0, 1.95], got ry=${doorEuler.y}`);

  assert.ok(Math.abs(hangPlate.position.z) > 0.04 || Math.abs(hangPlate.position.x - 5.0) > 0.02, 'hanging chain plate should whip dynamically');
  assert.ok(Math.abs(gong.quaternion.x) > 0.03, 'pendulum gong should swing dynamically');

  // Reset restores all hinged & chained props back to initial upright/closed poses
  phys.resetAll();
  const doorReset = new THREE.Euler().setFromQuaternion(doorLeaf.quaternion, 'YXZ');
  assert.ok(Math.abs(doorReset.y) < 1e-4, 'door should close cleanly on resetAll()');
  const popperReset = new THREE.Euler().setFromQuaternion(popper.quaternion, 'YXZ');
  assert.ok(popperReset.x > 0.04, 'steel popper should stand upright with forward lean on resetAll()');
});

test('rolling barrel held by wedge rolls down ramp when wedge is shot away', async () => {
  const { phys, scene, debris, fire, ctx } = await makeHarness();
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 2.2));
  ramp.position.set(0, 0.22, -1.0); ramp.rotation.x = 0.16;
  scene.add(ramp); ramp.updateMatrixWorld(true);
  phys.addStatic(ramp, phys.RAPIER.ColliderDesc.cuboid(0.6, 0.04, 1.1));

  const barrel = spawnProp(ctx, 'barrel', 0, 0.62, -1.40, 0, { laying: true });
  spawnProp(ctx, 'wedge', 0, 0.34, -0.98, Math.PI);
  stepPhys(phys, debris, 45);
  const heldZ = barrel.position.z;

  // Shoot wedge away from the side/front
  fireAt(fire, [0, 0.32, 1.5], [0, 0.32, -0.98]);
  stepPhys(phys, debris, 75);
  assert.ok(barrel.position.z > heldZ + 0.35, `expected barrel to roll down ramp once wedge shot away (heldZ=${heldZ}, newZ=${barrel.position.z})`);

  phys.resetAll();
  assert.ok(Math.abs(barrel.position.z - (-1.40)) < 1e-4, 'barrel should return to top of ramp on resetAll()');
});
