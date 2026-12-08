import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildPistol } from './pistol-model.js';
import {
  buildArms, buildLoftedTube, applyVertexAO, evalQuadraticBezier,
  computeIndexPose, computeElbowRecoilPole, evalReloadLeftPhase, ARMS_CFG,
} from './arms-model.js';
import { VM_CFG } from './viewmodel.js';

test('buildLoftedTube creates elliptical cross-sections (rx > rz) with fabric fold displacement and vertex AO', () => {
  const geo = buildLoftedTube(ARMS_CFG.foreSleeveStations, 20);
  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color');
  const nrm = geo.getAttribute('normal');
  assert.ok(pos && nrm && col && geo.getAttribute('uv'), 'lofted tube must include position, normal, uv, color');

  // Verify elliptical width > depth on flat wrist glove gauntlet
  const gloveGeo = buildLoftedTube(ARMS_CFG.foreGloveStations, 20);
  gloveGeo.computeBoundingBox();
  const size = new THREE.Vector3();
  gloveGeo.boundingBox.getSize(size);
  assert.ok(size.x > size.z * 1.15, `expected elliptical wrist rx > rz, got x=${size.x}, z=${size.z}`);

  // Verify fold-valley AO stays within [0.55, 1.0] and actually varies
  let minC = 1, maxC = 0;
  for (let i = 0; i < col.count; i++) {
    const v = col.getX(i);
    minC = Math.min(minC, v);
    maxC = Math.max(maxC, v);
  }
  assert.ok(minC >= 0.549 && maxC <= 1.001, `vertex AO out of bounds: [${minC}, ${maxC}]`);
  assert.ok(maxC - minC > 0.15, 'expected noticeable fold-valley AO contrast');
});

test('applyVertexAO clamps vertex color values into [0.55, 1.0]', () => {
  const g = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  applyVertexAO(g, (x) => (x < 0 ? 0.1 : 1.5));
  const c = g.getAttribute('color');
  assert.ok(c);
  for (let i = 0; i < c.count; i++) {
    assert.ok(c.getX(i) >= 0.55 - 1e-6 && c.getX(i) <= 1.0 + 1e-6);
  }
});

test('evalQuadraticBezier evaluates endpoints and outward midpoint curvature cleanly', () => {
  const p0 = { x: 0, y: 0, z: 0 }, p1 = { x: -0.2, y: -0.1, z: 0.05 }, p2 = { x: 0, y: -0.2, z: 0 };
  const out = { x: 0, y: 0, z: 0 };
  evalQuadraticBezier(p0, p1, p2, 0, out);
  assert.deepEqual(out, p0);
  evalQuadraticBezier(p0, p1, p2, 1, out);
  assert.deepEqual(out, p2);
  evalQuadraticBezier(p0, p1, p2, 0.5, out);
  assert.ok(Math.abs(out.x - (-0.1)) < 1e-9, 'midpoint should bow outward-left toward control point');
  assert.ok(Math.abs(out.y - (-0.1)) < 1e-9);
});

test('buildArms creates sculpted hands, 4 knuckle domes, oval straps, matte non-glowing watch, indexFinger & leftFingers', () => {
  const root = new THREE.Group();
  const pistol = buildPistol();
  root.add(pistol.root);
  const arms = buildArms(pistol, root);

  assert.ok(arms.indexFinger && arms.indexFinger.mcp && arms.indexFinger.pip && arms.indexFinger.dip);
  assert.ok(arms.leftFingers && arms.leftFingers.name === 'leftFingers');
  assert.ok(arms.leftPivot);

  const byName = new Map();
  root.traverse((o) => { if (o.name) byName.set(o.name, o); });
  assert.ok(byName.has('indexFinger'), 'detached indexFinger group missing');
  assert.ok(byName.has('leftFingers'), 'articulated leftFingers group missing');
  assert.ok(byName.has('knuckleDomes_right') && byName.has('knuckleDomes_left'), '4-dome carbon knuckle guards missing');
  assert.ok(byName.has('wristStrap_right') && byName.has('wristStrap_left'), 'contoured oval wrist straps missing');
  assert.ok(byName.has('tacticalWatch'), 'left-wrist tactical watch missing');

  const dial = byName.get('watchDial');
  assert.ok(dial && dial.material, 'watch dial mesh missing');
  assert.equal(dial.material.emissiveIntensity, 0, 'watch dial must not glow (emissiveIntensity === 0)');
  assert.ok(byName.has('watchGlass'), 'watch crystal glass overlay missing');

  // Glove and sleeve materials must use baked vertexColors AO
  assert.equal(arms.arms.right.upper.material.vertexColors, true, 'sleeve material must enable vertexColors AO');
});

test('computeIndexPose curls deeper on trigger pull and straightens along frame on trigger discipline', () => {
  const ready = computeIndexPose(0, 0, ARMS_CFG.indexFinger, { mcp: [0, 0, 0], pip: [0, 0, 0], dip: [0, 0, 0] });
  const pulled = computeIndexPose(1, 0, ARMS_CFG.indexFinger, { mcp: [0, 0, 0], pip: [0, 0, 0], dip: [0, 0, 0] });
  const straight = computeIndexPose(1, 1, ARMS_CFG.indexFinger, { mcp: [0, 0, 0], pip: [0, 0, 0], dip: [0, 0, 0] });

  assert.ok(pulled.pip[1] > ready.pip[1], 'expected trigger pull to increase PIP yaw curl');
  assert.ok(pulled.dip[1] > ready.dip[1], 'expected trigger pull to increase DIP yaw curl');
  assert.ok(Math.abs(straight.pip[1]) < 0.1 && Math.abs(straight.dip[1]) < 0.1, 'expected near-zero yaw curl in trigger discipline');
});

test('evalReloadLeftPhase choreographs belt drop, mag insert, empty slide rack, and tactical return', () => {
  const K = VM_CFG.reload.keys;
  assert.equal(evalReloadLeftPhase(0, false, K).free, 0);
  assert.equal(evalReloadLeftPhase(0.06, false, K).stage, 'release');
  assert.equal(evalReloadLeftPhase(0.30, false, K).stage, 'belt');
  assert.equal(evalReloadLeftPhase(0.54, false, K).stage, 'insert');
  assert.equal(evalReloadLeftPhase(0.70, false, K).stage, 'rack');
  assert.equal(evalReloadLeftPhase(0.70, true, K).stage, 'return');
  assert.equal(evalReloadLeftPhase(1, false, K).free, 0);
});

test('arms.update curves left hand outward-left via Bezier arcs and relaxes leftFingers during reload', () => {
  const root = new THREE.Group();
  const pistol = buildPistol();
  pistol.root.position.set(0, -0.115, -0.46);
  root.add(pistol.root);
  const arms = buildArms(pistol, root);
  root.updateMatrixWorld(true);

  arms.update(0, 0, { trig: 0, indexStraight: 0, reload: { active: false, t: 0, chambered: false, keys: VM_CFG.reload.keys } });
  const elbowRestX = arms.arms.right.elbow.x;
  const elbowRestY = arms.arms.right.elbow.y;
  const gripPos = arms.leftPivot.position.clone();
  assert.equal(arms.leftFingers.rotation.y, 0, 'leftFingers should be closed in ready grip');

  // Verify recoil flare + wrist compliance
  pistol.root.position.z += 0.045;
  root.updateMatrixWorld(true);
  arms.update(0.045, 0.15, { trig: 1, indexStraight: 0, reload: { active: false, t: 0, chambered: false, keys: VM_CFG.reload.keys } });
  assert.ok(arms.arms.right.elbow.x > elbowRestX, 'right elbow should flare outward (+X) under recoil');
  assert.ok(arms.arms.right.elbow.y < elbowRestY, 'right elbow should dip downward (-Y) under recoil');
  pistol.root.position.z -= 0.045;
  root.updateMatrixWorld(true);

  // Sample reload arc across release, belt, insert, rack, and return: hand must bow outward-left (x < gripPos.x) and relax fingers
  for (const t of [0.06, 0.30, 0.54, 0.70, 0.88]) {
    arms.update(0, 0, { trig: 0, indexStraight: 1, reload: { active: true, t, chambered: false, keys: VM_CFG.reload.keys } });
    assert.ok(arms.leftPivot.position.x < gripPos.x - 0.015, `expected outward-left Bezier clearance at t=${t}, got x=${arms.leftPivot.position.x} vs gripX=${gripPos.x}`);
    assert.ok(arms.leftFingers.rotation.y > 0.05, `expected leftFingers to relax/open during reload at t=${t}`);
  }

  // Re-lock cleanly onto gripL and close fingers after reload completes
  arms.update(0, 0, { trig: 0, indexStraight: 0, reload: { active: false, t: 0, chambered: false, keys: VM_CFG.reload.keys } });
  assert.ok(arms.leftPivot.position.distanceTo(gripPos) < 1e-5, 'left hand should re-lock cleanly onto gripL after reload');
  assert.equal(arms.leftFingers.rotation.y, 0, 'leftFingers should close back to 0 after reload');
});
