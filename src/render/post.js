// EffectComposer pipeline with single BodycamShader pass, zero-alloc camera angular velocity tracking,
// and dynamic muzzle-flash auto-exposure boost & exponential recovery.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BodycamShader, LENS_CFG } from './bodycam-shader.js';

const D2R = Math.PI / 180;

/** Pure helper for gunshot exposure flash hold + exponential recovery (unit-testable). */
export function stepFlashBoost(state, dt, cfg = LENS_CFG) {
  if (state.hold > 0) {
    state.hold--;
    return state.boost;
  }
  if (state.boost > 1e-4 && dt > 0) {
    const decay = Math.max(0.02, cfg.flashDecay);
    state.boost *= Math.exp((-dt * 3.0) / decay);
    if (state.boost < 1e-4) state.boost = 0;
  }
  return state.boost;
}

/** Choose safe render-target pixel type: avoid HalfFloatType on software WebGL or when float color buffers are unsupported. */
export function chooseRenderTargetType(renderer, isSoftwareGl = false) {
  if (isSoftwareGl) return THREE.UnsignedByteType;
  if (!renderer?.capabilities?.isWebGL2) return THREE.UnsignedByteType;
  const gl = renderer.getContext?.();
  if (!gl) return THREE.UnsignedByteType;
  const floatOk = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  return floatOk ? THREE.HalfFloatType : THREE.UnsignedByteType;
}

export function createPost(renderer, scene, camera, opts = {}) {
  const isSoftwareGl = !!opts.isSoftwareGl;
  const size = new THREE.Vector2();
  renderer.getSize(size);
  const dpr = renderer.getPixelRatio();
  const samples = renderer.capabilities.isWebGL2 && !isSoftwareGl ? 4 : 0;
  const rtType = chooseRenderTargetType(renderer, isSoftwareGl);

  const rt = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(size.x * dpr)),
    Math.max(1, Math.floor(size.y * dpr)),
    { type: rtType, samples }
  );
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  const lensPass = new ShaderPass(BodycamShader);
  lensPass.material.toneMapped = true;
  composer.addPass(renderPass);
  composer.addPass(lensPass);

  const U = lensPass.uniforms;
  // Pre-allocated scratch vectors for zero-GC angular velocity computation
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _fwd = new THREE.Vector3();
  const _prevFwd = new THREE.Vector3();
  let hasPrev = false;
  let elapsed = 0;
  const flashState = { boost: 0, hold: 0 };

  function syncUniforms(dt) {
    const c = LENS_CFG;
    elapsed += dt;
    U.uK1.value = c.k1;
    U.uK2.value = c.k2;
    U.uZoom.value = 1 / (1 + c.k1 + c.k2 + c.zoomPad);
    U.uCa.value = c.ca;
    U.uSharpen.value = c.sharpen;
    U.uDesat.value = c.desat;
    U.uLift.value = c.lift;
    U.uCoolTint.value = c.coolTint;
    U.uVignette.value = c.vignette;
    U.uBorder.value.set(c.borderStart, c.borderEnd);
    U.uGrain.value = c.grain;
    U.uTime.value = elapsed;
    U.uAspect.value = camera.aspect || 1;
    U.uExposureBoost.value = flashState.boost;

    // Camera rotational delta from world basis (covers torso spring, recoil, footsteps, lean)
    camera.matrixWorld.extractBasis(_right, _up, _fwd);
    _fwd.negate(); // camera looks along -Z
    if (hasPrev) {
      const dYaw = -_prevFwd.dot(_right);
      const dPitch = -_prevFwd.dot(_up);
      const vFov = Math.max(0.1, camera.fov * D2R);
      const hFov = Math.max(0.1, 2 * Math.atan(Math.tan(vFov * 0.5) * (camera.aspect || 1)));
      let vx = (dYaw / hFov) * c.blurScale;
      let vy = (dPitch / vFov) * c.blurScale;
      const mag = Math.hypot(vx, vy);
      if (mag > c.blurMax && mag > 1e-6) {
        const s = c.blurMax / mag;
        vx *= s;
        vy *= s;
      }
      U.uAngVel.value.set(vx, vy);
    } else {
      U.uAngVel.value.set(0, 0);
      hasPrev = true;
    }
    _prevFwd.copy(_fwd);
  }

  return {
    composer,
    pass: lensPass,
    rtType,
    setSize(w, h, pr) {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      const pw = Math.max(1, w * pr);
      const ph = Math.max(1, h * pr);
      U.uTexel.value.set(1 / pw, 1 / ph);
      U.uAspect.value = w / Math.max(1, h);
    },
    triggerFlash(boost = LENS_CFG.flashBoost) {
      flashState.boost = Math.max(flashState.boost, boost);
      flashState.hold = Math.max(1, Math.round(LENS_CFG.flashHoldFrames));
      U.uExposureBoost.value = flashState.boost;
    },
    render(dt = 1 / 60) {
      lensPass.enabled = LENS_CFG.enabled > 0.5;
      syncUniforms(dt);
      if (lensPass.enabled) {
        composer.render(dt);
      } else {
        renderer.render(scene, camera);
      }
      stepFlashBoost(flashState, dt, LENS_CFG);
    },
    get exposureBoost() {
      return flashState.boost;
    },
    get angVel() {
      return U.uAngVel.value;
    },
    dispose() {
      rt.dispose();
      composer.dispose();
    },
  };
}
