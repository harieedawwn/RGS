import test from 'node:test';
import assert from 'node:assert/strict';
import { sfxUrl, AUDIO_CFG } from '../audio/audio.js';
import { nextRapidHeat, VM_CFG } from './viewmodel.js';
import { createSpring, impulseFor } from '../core/spring.js';
import { MUZZLE_CFG } from '../fx/muzzle.js';
import { CASING_CFG } from '../fx/casings.js';
import { IMPACT_CFG } from '../fx/impacts.js';
import { CAM_CFG } from '../player/camrig.js';

const D2R = Math.PI / 180;

test('sfxUrl resolves relative and subpath Vite base URLs cleanly for all PPQ clips', () => {
  assert.equal(AUDIO_CFG.shots.files.length, 5);
  assert.equal(sfxUrl('shot-ppq-1.m4a', './'), './sfx/shot-ppq-1.m4a');
  assert.equal(sfxUrl('shot-ppq-5.m4a', '/'), '/sfx/shot-ppq-5.m4a');
  assert.equal(sfxUrl('shot-ppq-3.m4a', '/RGS'), '/RGS/sfx/shot-ppq-3.m4a');
  assert.equal(sfxUrl('shot-ppq-3.m4a', '/RGS/'), '/RGS/sfx/shot-ppq-3.m4a');
  for (const file of AUDIO_CFG.shots.files) {
    assert.ok(sfxUrl(file).endsWith(`sfx/${file}`));
  }
});

test('nextRapidHeat ramps steeply during rapid fire (< 0.25s) vs minimal gain on deliberate shots', () => {
  const cfg = VM_CFG.recoil.rapid;
  assert.equal(cfg.window, 0.25);

  const singleSlow = nextRapidHeat(0, 0.6, cfg);
  const singleFast = nextRapidHeat(0, 0.13, cfg);
  assert.ok(singleFast > singleSlow * 4, `expected rapid shot heat (${singleFast}) >> slow shot heat (${singleSlow})`);

  let heat = 0;
  for (let i = 0; i < 4; i++) heat = nextRapidHeat(heat, 0.13, cfg);
  assert.ok(heat > 0.7 && heat <= cfg.maxHeat, `expected high rapid heat, got ${heat}`);
});

test('dual-stage recoil springs produce sharp initial peak and heavy damped settle without toy bounce', () => {
  const { kick: K, settle: S } = VM_CFG.recoil;
  const kick = createSpring(1, K.omega, K.zeta);
  const settle = createSpring(1, S.omega, S.zeta);

  kick.v[0] += impulseFor(K.pitch * D2R, K.omega, K.zeta);
  settle.v[0] += impulseFor(S.pitch * D2R, S.omega, S.zeta);

  const dt = 1 / 240;
  let peak = 0;
  let peakT = 0;
  let minAfterPeak = Infinity;

  for (let i = 1; i <= 240; i++) {
    const t = i * dt;
    kick.step(dt);
    settle.step(dt);
    const total = kick.x[0] + settle.x[0];
    if (total > peak) {
      peak = total;
      peakT = t;
    } else if (t > peakT + 0.05 && total < minAfterPeak) {
      minAfterPeak = total;
    }
  }

  // Fast initial muzzle snap peaks early (< 45ms) and settles cleanly (< 1% negative overshoot)
  assert.ok(peak > 0.12, `expected substantial muzzle pitch peak, got ${peak}`);
  assert.ok(peakT < 0.045, `expected sharp peak < 45ms, got ${(peakT * 1000).toFixed(1)}ms`);
  assert.ok(minAfterPeak > -peak * 0.01, `expected damped settle without bouncy overshoot, min=${minAfterPeak} peak=${peak}`);
});

test('gunplay timing and FX configs match spec contracts', () => {
  assert.equal(MUZZLE_CFG.duration, 0.030);
  assert.ok(CASING_CFG.ejectDelay >= 0.018 && CASING_CFG.ejectDelay <= 0.024);
  assert.equal(CASING_CFG.roughness, 0.24);
  assert.equal(CASING_CFG.spin, 34);
  assert.ok(IMPACT_CFG.dust.size[1] >= 0.10);
  assert.ok(IMPACT_CFG.dust.life[1] >= 1.2);
  assert.equal(CAM_CFG.concussion.fovPunch, 1.0);
});
