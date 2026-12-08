import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPhysics } from './physics.js';
import { createDebris } from './debris.js';
import { createFire } from '../weapon/fire.js';
import { createPlayer } from '../player/controller.js';
import rangeMap, { RANGE_CFG, zoneAt } from './maps/range.js';

function stepWorld(phys, steps = 90) {
  for (let i = 0; i < steps; i++) phys.update(1 / 60, () => {});
}

function shootFrom(fire, ox, oy, oz, tx, ty, tz) {
  const muzzle = new THREE.Object3D();
  muzzle.position.set(ox, oy, oz);
  muzzle.lookAt(tx, ty, tz);
  muzzle.rotateY(Math.PI); // shoot() fires along local -Z
  muzzle.updateMatrixWorld(true);
  return fire.shoot(muzzle, muzzle);
}

test('zoneAt maps coordinates across all 3 zones and acoustics profiles', () => {
  assert.equal(zoneAt(0, 11.2).id, 'destruction');
  assert.equal(zoneAt(0, 11.2).acoustics, 'indoor-large');
  assert.equal(zoneAt(8.6, 11.2).id, 'mechanical');
  assert.equal(zoneAt(8.6, 11.2).acoustics, 'indoor-large');
  assert.equal(zoneAt(-6.2, 10.8).id, 'cqb');
  assert.equal(zoneAt(-6.2, 10.8).acoustics, 'indoor-small');
  // Boundary transitions across x = +4 and x = -4 doorways
  assert.equal(zoneAt(4.2, 8.8).id, 'mechanical');
  assert.equal(zoneAt(-4.2, 8.8).id, 'cqb');
});

test('3-zone complex builds cleanly, doorways are walkable, contraptions work, and resetAll restores state', async () => {
  const phys = await createPhysics();
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight();
  const debris = createDebris(phys, scene);
  const stats = rangeMap.build({ scene, phys, sun });

  assert.ok(stats.destruction >= 30, `expected >= 30 Zone 1 props, got ${stats.destruction}`);
  assert.ok(stats.mechanical >= 20, `expected >= 20 Zone 2 props, got ${stats.mechanical}`);
  assert.ok(stats.cqb >= 10, `expected >= 10 Zone 3 props, got ${stats.cqb}`);
  assert.equal(scene.children.filter((c) => c.name === 'cqb_light').length, 2, 'CQB zone has 2 interior point lights');

  // Settle initial physics and ensure barrels stay chocked on the ramp before wedges are shot
  stepWorld(phys, 60);
  const barrels = phys.dynamics.filter((r) => r.mesh.name === 'prop_barrel');
  assert.equal(barrels.length, 2, 'Zone 2 spawns 2 laying barrels');
  const b0StartZ = barrels[0].body.translation().z;
  assert.ok(b0StartZ < -3.7, `barrel should remain chocked uphill, z=${b0StartZ.toFixed(2)}`);

  // Doorway walkability: verify KCC can pass cleanly through East (Zone 1->2) & West (Zone 1->3) doorways
  const player = createPlayer(phys, { x: 2.2, y: 0.1, z: 8.8, yaw: 0 });
  const eastMove = { moveX: 1, moveY: 0, run: true, speedMul: 1 };
  for (let i = 0; i < 65; i++) phys.update(1 / 60, (h) => player.step(h, eastMove));
  assert.ok(player.pos.x > 4.6, `player should walk through East doorway into Zone 2, got x=${player.pos.x.toFixed(2)}`);
  assert.equal(zoneAt(player.pos.x, player.pos.z).id, 'mechanical');

  player.teleport({ x: -2.2, y: 0.1, z: 8.8, yaw: 0 });
  const westMove = { moveX: -1, moveY: 0, run: true, speedMul: 1 };
  for (let i = 0; i < 65; i++) phys.update(1 / 60, (h) => player.step(h, westMove));
  assert.ok(player.pos.x < -4.6, `player should walk through West doorway into Zone 3, got x=${player.pos.x.toFixed(2)}`);
  assert.equal(zoneAt(player.pos.x, player.pos.z).id, 'cqb');

  // Shoot Zone 2 wedge to release barrel down the ramp
  const fire = createFire(phys, { impacts: { spawn() {} }, audio: { play() {} } });
  const wedges = phys.dynamics.filter((r) => r.mesh.name === 'prop_wedge');
  assert.equal(wedges.length, 2);
  const wt = wedges[0].body.translation();
  const wHit = shootFrom(fire, wt.x, wt.y + 0.04, wt.z + 1.5, wt.x, wt.y, wt.z);
  assert.ok(wHit, 'shot should strike chock wedge');
  stepWorld(phys, 130);
  const b0RolledZ = barrels[0].body.translation().z;
  assert.ok(b0RolledZ > b0StartZ + 1.5, `released barrel should roll downhill, z=${b0RolledZ.toFixed(2)} vs start ${b0StartZ.toFixed(2)}`);

  // Shoot Zone 1 first domino to trigger chain reaction along -Z
  const dominoes = phys.dynamics.filter((r) => Math.abs(r.p0.x - (-2.15)) < 0.05 && r.p0.z > -0.2 && r.p0.z < 2.8);
  assert.equal(dominoes.length, 8, 'Zone 1 spawns 8 domino slabs');
  const firstDom = dominoes.reduce((a, b) => (a.p0.z > b.p0.z ? a : b));
  const lastDom = dominoes.reduce((a, b) => (a.p0.z < b.p0.z ? a : b));
  const dHit = shootFrom(fire, -2.15, 0.56, 4.0, -2.15, 0.56, firstDom.p0.z);
  assert.ok(dHit, 'shot should strike lead domino');
  stepWorld(phys, 140);
  const tipped = dominoes.filter((r) => r.body.translation().y < 0.30).length;
  assert.ok(tipped >= 4, `domino chain should topple at least 4 slabs (tipped=${tipped}, lastY=${lastDom.body.translation().y.toFixed(2)})`);

  // Shoot Zone 3 Breach Door 1 near latch side and verify it swings freely without snagging
  const doors = phys.dynamics.filter((r) => r.mesh.name === 'door_leaf');
  assert.equal(doors.length, 2, 'Zone 3 spawns 2 physics-hinged CQB doors');
  const door1 = doors[0];
  const doorHit = shootFrom(fire, -5.85, 1.0, 8.2, -5.85, 1.0, 6.2);
  assert.ok(doorHit, 'shot should strike CQB Breach Door 1');
  stepWorld(phys, 45);
  const dq = door1.body.rotation();
  const yawAngle = 2 * Math.atan2(Math.abs(dq.y), Math.abs(dq.w));
  assert.ok(yawAngle > 0.25, `CQB door should swing open freely (>0.25 rad), got ${yawAngle.toFixed(3)}`);

  // Reset all props and verify clean restoration across all 3 zones
  phys.resetAll();
  debris.update(0.016);
  assert.ok(Math.abs(barrels[0].body.translation().z - barrels[0].p0.z) < 0.02, 'barrel restored on resetAll');
  assert.ok(Math.abs(firstDom.body.translation().y - firstDom.p0.y) < 0.02, 'domino restored on resetAll');
  const rq = door1.body.rotation();
  const resetYaw = 2 * Math.atan2(Math.abs(rq.y), Math.abs(rq.w));
  assert.ok(resetYaw < 0.02, `CQB door closed cleanly on resetAll, yaw=${resetYaw.toFixed(4)}`);
  assert.equal(RANGE_CFG.zones.length, 3);
});
