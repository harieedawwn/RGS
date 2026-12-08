import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { barrelDistortUv, LENS_CFG } from './bodycam-shader.js';
import { stepFlashBoost, chooseRenderTargetType } from './post.js';
import { solveEllipticalDeadzone, CAM_CFG } from '../player/camrig.js';

const D2R = Math.PI / 180;

test('chooseRenderTargetType falls back to UnsignedByteType on software GL or missing float extensions', () => {
  const mkRenderer = (isWebGL2, exts = []) => ({
    capabilities: { isWebGL2 },
    getContext: () => ({ getExtension: (name) => (exts.includes(name) ? {} : null) }),
  });

  // Software GL always falls back to UnsignedByteType even if extensions claim support
  assert.equal(chooseRenderTargetType(mkRenderer(true, ['EXT_color_buffer_float']), true), THREE.UnsignedByteType);
  // WebGL1 falls back to UnsignedByteType
  assert.equal(chooseRenderTargetType(mkRenderer(false, ['EXT_color_buffer_half_float']), false), THREE.UnsignedByteType);
  // WebGL2 without half-float/float color buffer extension falls back to UnsignedByteType
  assert.equal(chooseRenderTargetType(mkRenderer(true, []), false), THREE.UnsignedByteType);
  // WebGL2 hardware GPU with either float extension uses HalfFloatType
  assert.equal(chooseRenderTargetType(mkRenderer(true, ['EXT_color_buffer_float']), false), THREE.HalfFloatType);
  assert.equal(chooseRenderTargetType(mkRenderer(true, ['EXT_color_buffer_half_float']), false), THREE.HalfFloatType);
});

test('barrelDistortUv keeps center fixed and all corners inside [0, 1] with zero black gaps', () => {
  const c = barrelDistortUv(0.5, 0.5, 16 / 9);
  assert.equal(c.u, 0.5);
  assert.equal(c.v, 0.5);
  assert.equal(c.r2, 0);

  for (const aspect of [16 / 9, 4 / 3, 21 / 9, 1]) {
    for (const u of [0, 0.5, 1]) {
      for (const v of [0, 0.5, 1]) {
        const res = barrelDistortUv(u, v, aspect, LENS_CFG.k1, LENS_CFG.k2, LENS_CFG.zoomPad);
        assert.ok(res.u > 0 && res.u < 1, `u=${res.u} out of bounds for (${u},${v}) aspect=${aspect}`);
        assert.ok(res.v > 0 && res.v < 1, `v=${res.v} out of bounds for (${u},${v}) aspect=${aspect}`);
      }
    }
  }
});

test('stepFlashBoost holds peak for flashHoldFrames and decays exponentially over ~0.25s', () => {
  const st = { boost: LENS_CFG.flashBoost, hold: LENS_CFG.flashHoldFrames };
  assert.ok(st.boost >= 0.35 && st.boost <= 0.55);

  // Hold frames keep full boost
  assert.equal(stepFlashBoost(st, 1 / 60, LENS_CFG), LENS_CFG.flashBoost);
  assert.equal(stepFlashBoost(st, 1 / 60, LENS_CFG), LENS_CFG.flashBoost);

  // After 0.25s of decay, boost drops to ~5% of initial peak
  let t = 0;
  while (t < LENS_CFG.flashDecay) {
    stepFlashBoost(st, 1 / 60, LENS_CFG);
    t += 1 / 60;
  }
  assert.ok(st.boost < LENS_CFG.flashBoost * 0.08, `expected decayed boost < 8% of peak, got ${st.boost}`);
  assert.ok(st.boost > 0, 'expected smooth exponential tail, not abrupt zero');
});

test('solveEllipticalDeadzone follows weakly inside ellipse and tracks continuously outside', () => {
  const dzY = CAM_CFG.deadzoneYaw * D2R;
  const dzP = CAM_CFG.deadzonePitch * D2R;
  const out = { anchorYaw: 0, anchorPitch: 0, targetYaw: 0, targetPitch: 0 };

  // Inside deadzone: 4 deg yaw, 2 deg pitch -> anchor stays at 0, torso follows by followInside (0.18)
  solveEllipticalDeadzone(4 * D2R, 2 * D2R, 0, 0, dzY, dzP, CAM_CFG.followInside, out);
  assert.equal(out.anchorYaw, 0);
  assert.equal(out.anchorPitch, 0);
  assert.ok(Math.abs(out.targetYaw - 4 * D2R * CAM_CFG.followInside) < 1e-9);
  assert.ok(Math.abs(out.targetPitch - 2 * D2R * CAM_CFG.followInside) < 1e-9);

  // Outside deadzone: 15 deg yaw -> anchor slides to 15 - 7 = 8 deg continuously
  solveEllipticalDeadzone(15 * D2R, 0, 0, 0, dzY, dzP, CAM_CFG.followInside, out);
  assert.ok(Math.abs(out.anchorYaw - 8 * D2R) < 1e-9);
  assert.ok(Math.abs(out.targetYaw - (8 + 7 * CAM_CFG.followInside) * D2R) < 1e-9);

  // Focus aim shrinks deadzone by 55% -> pulls anchor closer to aim without snapping past aim
  const focusScale = 1 - CAM_CFG.focus.deadzoneReduce;
  solveEllipticalDeadzone(15 * D2R, 0, out.anchorYaw, out.anchorPitch, dzY * focusScale, dzP * focusScale, CAM_CFG.followInside, out);
  assert.ok(out.anchorYaw > 11.5 * D2R && out.anchorYaw < 15 * D2R);
});
