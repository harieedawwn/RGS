import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildPistol, countTriangles, PISTOL_CFG } from './pistol-model.js';
import { computeBarrelAction, computeTriggerRotation, computeSlideStopRotation, VM_CFG } from './viewmodel.js';

const R2D = 180 / Math.PI;

test('buildPistol stays under 8000 triangles and preserves all sockets and parts contracts', () => {
  const pistol = buildPistol();
  const tris = countTriangles(pistol.root);
  assert.ok(tris > 500 && tris < 8000, `expected pistol triangle count in (500, 8000), got ${tris}`);

  for (const key of ['gripR', 'gripL', 'supportThumb', 'muzzle', 'port']) {
    assert.ok(pistol.sockets[key], `missing socket: ${key}`);
  }
  for (const key of ['frame', 'slide', 'barrel', 'trigger', 'magazine', 'slideStop', 'magRelease']) {
    assert.ok(pistol.parts[key], `missing part: ${key}`);
  }
  assert.ok(countTriangles(pistol.parts.slideStop) > 0, 'slideStop must be a detached mesh, not an empty group');
  assert.ok(countTriangles(pistol.parts.trigger) > 0, 'trigger must contain mesh geometry');
  assert.ok(countTriangles(pistol.parts.barrel) > 0, 'barrel must contain mesh geometry');
});

test('Browning tilt-barrel stays locked for back <= 0.15, tilts muzzle up and drops chamber hood on recoil', () => {
  const act = { tiltRad: 0, dropY: 0, backZ: 0 };

  // Short-recoil dwell: no tilt before threshold
  computeBarrelAction(0.15, VM_CFG.barrel, act);
  assert.equal(act.tiltRad, 0);
  assert.equal(act.dropY, 0);

  // Full lockback / recoil travel
  computeBarrelAction(1.0, VM_CFG.barrel, act);
  const tiltDeg = act.tiltRad * R2D;
  assert.ok(tiltDeg >= 2.2 && tiltDeg <= 3.0, `expected barrel tilt in [2.2°, 3.0°], got ${tiltDeg.toFixed(2)}°`);

  // Verify actual 3D displacement of chamber hood (u=0.055) vs muzzle tip (u=0.157) around barrel pivot
  const pivotU = PISTOL_CFG.bore.pivotU;
  const chamberLocal = new THREE.Vector3(0, 0, pivotU - 0.055);
  const muzzleLocal = new THREE.Vector3(0, 0, pivotU - 0.157);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(act.tiltRad, 0, 0));
  chamberLocal.applyQuaternion(q);
  muzzleLocal.applyQuaternion(q);
  const chamberDy = chamberLocal.y - act.dropY;
  const muzzleDy = muzzleLocal.y - act.dropY;

  assert.ok(chamberDy < -0.002 && chamberDy > -0.005, `expected chamber hood drop ~ -2.5mm..-4mm, got ${(chamberDy * 1000).toFixed(2)}mm`);
  assert.ok(muzzleDy > 0.0005, `expected muzzle tip to tilt upward (> 0), got ${(muzzleDy * 1000).toFixed(2)}mm`);
});

test('pivoting trigger swings rearward (+Z) around upper pin by ~20 deg', () => {
  assert.equal(computeTriggerRotation(0), 0);
  const rot = computeTriggerRotation(1);
  assert.ok(Math.abs(Math.abs(rot * R2D) - 20) < 0.01);

  // Tip below upper pin (y = -0.020) must swing rearward (+Z)
  const tip = new THREE.Vector3(0, -0.020, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), rot);
  assert.ok(tip.z > 0.005, `expected trigger shoe to swing rearward (+Z), got z=${tip.z}`);
});

test('detached slide-stop lever lifts upward (+Y) by ~12 deg when locked', () => {
  assert.equal(computeSlideStopRotation(0), 0);
  const rot = computeSlideStopRotation(1);
  assert.ok(Math.abs(Math.abs(rot * R2D) - 12) < 0.01);

  // Rear thumb tab behind forward pin (z = +0.016) must rotate upward (+Y)
  const rearTab = new THREE.Vector3(0, 0, 0.016).applyAxisAngle(new THREE.Vector3(1, 0, 0), rot);
  assert.ok(rearTab.y > 0.0025, `expected slide-stop rear tab to lift upward (+Y), got y=${rearTab.y}`);
});
