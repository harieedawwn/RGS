import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildPistol } from './pistol-model.js';
import { buildArms, computeIndexPose, computeElbowRecoilPole, evalReloadLeftPhase, ARMS_CFG } from './arms-model.js';
import { VM_CFG } from './viewmodel.js';

test('buildArms creates detached indexFinger, knuckle guards, wrist straps, and left tactical watch', () => {
  const root = new THREE.Group();
  const pistol = buildPistol();
  root.add(pistol.root);
  const arms = buildArms(pistol, root);

  assert.ok(arms.indexFinger && arms.indexFinger.mcp && arms.indexFinger.pip && arms.indexFinger.dip);
  assert.ok(arms.leftPivot);

  const names = new Set();
  root.traverse((o) => { if (o.name) names.add(o.name); });
  assert.ok(names.has('indexFinger'), 'detached indexFinger group missing');
  assert.ok(names.has('knuckleGuard_right') && names.has('knuckleGuard_left'), 'knuckle guards missing');
  assert.ok(names.has('wristStrap_right') && names.has('wristStrap_left'), 'wrist straps missing');
  assert.ok(names.has('tacticalWatch'), 'left-wrist tactical watch missing');
});

test('computeIndexPose curls deeper on trigger pull and straightens along frame on trigger discipline', () => {
  const ready = computeIndexPose(0, 0, ARMS_CFG.indexFinger, { mcp: [0, 0, 0], pip: [0, 0, 0], dip: [0, 0, 0] });
  const pulled = computeIndexPose(1, 0, ARMS_CFG.indexFinger, { mcp: [0, 0, 0], pip: [0, 0, 0], dip: [0, 0, 0] });
  const straight = computeIndexPose(1, 1, ARMS_CFG.indexFinger, { mcp: [0, 0, 0], pip: [0, 0, 0], dip: [0, 0, 0] });

  // Pulling trigger curls PIP and DIP inward more than ready pose
  assert.ok(pulled.pip[1] > ready.pip[1], 'expected trigger pull to increase PIP yaw curl');
  assert.ok(pulled.dip[1] > ready.dip[1], 'expected trigger pull to increase DIP yaw curl');

  // Trigger discipline straightens PIP and DIP near 0 yaw (even if fire input was pressed)
  assert.ok(Math.abs(straight.pip[1]) < 0.1 && Math.abs(straight.dip[1]) < 0.1, 'expected near-zero yaw curl in trigger discipline');
});

test('evalReloadLeftPhase choreographs belt drop, mag insert, empty slide rack, and tactical return', () => {
  const K = VM_CFG.reload.keys;
  assert.equal(evalReloadLeftPhase(0, false, K).free, 0);
  assert.equal(evalReloadLeftPhase(0.06, false, K).stage, 'release');
  assert.equal(evalReloadLeftPhase(0.30, false, K).stage, 'belt');
  assert.equal(evalReloadLeftPhase(0.54, false, K).stage, 'insert');
  // Empty reload visits slide rack; tactical reload goes straight to return
  assert.equal(evalReloadLeftPhase(0.70, false, K).stage, 'rack');
  assert.equal(evalReloadLeftPhase(0.70, true, K).stage, 'return');
  assert.equal(evalReloadLeftPhase(1, false, K).free, 0);
});

test('computeElbowRecoilPole flares elbows outward and downward under recoil without wrist detachment', () => {
  const restR = computeElbowRecoilPole(1, 0, 0, ARMS_CFG, { x: 0, y: 0, z: 0 });
  const kickR = computeElbowRecoilPole(1, 0.045, 0.15, ARMS_CFG, { x: 0, y: 0, z: 0 });
  const restL = computeElbowRecoilPole(-1, 0, 0, ARMS_CFG, { x: 0, y: 0, z: 0 });
  const kickL = computeElbowRecoilPole(-1, 0.045, 0.15, ARMS_CFG, { x: 0, y: 0, z: 0 });

  assert.ok(kickR.x > restR.x, 'right elbow should flare outward (+X)');
  assert.ok(kickL.x < restL.x, 'left elbow should flare outward (-X)');
  assert.ok(kickR.y < restR.y && kickL.y < restL.y, 'both elbows should dip slightly downward (-Y)');

  // Run full arms.update() across ready, reload, and recoil states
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

  pistol.root.position.z += 0.045;
  root.updateMatrixWorld(true);
  arms.update(0.045, 0.15, { trig: 1, indexStraight: 0, reload: { active: false, t: 0, chambered: false, keys: VM_CFG.reload.keys } });
  assert.ok(arms.arms.right.elbow.x > elbowRestX, 'real 2-bone IK right elbow should flare outward (+X) under recoil');
  assert.ok(arms.arms.right.elbow.y < elbowRestY, 'real 2-bone IK right elbow should dip downward (-Y) under recoil');
  pistol.root.position.z -= 0.045;
  root.updateMatrixWorld(true);

  // Verify left hand detaches cleanly toward belt during reload and re-locks at t=1
  arms.update(0, 0, { trig: 0, indexStraight: 1, reload: { active: true, t: 0.35, chambered: false, keys: VM_CFG.reload.keys } });
  assert.ok(arms.leftPivot.position.distanceTo(gripPos) > 0.15, 'left hand should move down to belt pouch during reload');
  arms.update(0, 0, { trig: 0, indexStraight: 0, reload: { active: false, t: 0, chambered: false, keys: VM_CFG.reload.keys } });
  assert.ok(arms.leftPivot.position.distanceTo(gripPos) < 1e-5, 'left hand should re-lock cleanly onto gripL after reload');
});
