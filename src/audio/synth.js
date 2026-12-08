// Synthesised sounds (feel.md#audio). Each voice: (A, t, opts) — A = audio engine, t = start time.
export const SYNTH_CFG = {
  shot: {
    level: 1.6, jitterPitch: 0.04, jitterDb: 1.5,
    crack: { dur: 0.018, hp: 1800, tau: 0.004, gain: 1.0 },
    body: { dur: 0.14, bp: 700, q: 0.8, tau: 0.035, gain: 0.9 },
    thump: { f0: 72, f1: 38, dur: 0.09, tau: 0.045, gain: 0.8 },
    mech: { at: 0.012, dur: 0.01, bp: 4500, q: 3, tone: 1900, toneDur: 0.015, gain: 0.25 },
  },
  dry: { noise: { dur: 0.006, f: 3000, q: 1.5 }, tone: { f: 2400, dur: 0.008 }, gain: 0.55 },
  clink: { f: [3100, 5400, 7900], spread: 0.08, decay: [0.06, 0.14], gain: 0.22, second: -8 },
  click: { magOut: { n: 2, f: [2600, 4200], dur: [0.005, 0.012], gain: 0.4 }, magIn: { n: 2, f: [2200, 3600], dur: [0.008, 0.015], gain: 0.5, body: { f: 180, dur: 0.03, gain: 0.5 } },
    slideRelease: { n: 3, f: [2000, 5000], dur: [0.006, 0.015], gain: 0.75, body: { f: 220, dur: 0.025, gain: 0.45 } } },
  step: { concrete: { lp: 900, dur: 0.06, click: 2000, gain: 0.35 }, wood: { lp: 600, dur: 0.07, body: 140, gain: 0.4 }, runMul: 1.3, rattle: { f: 3000, gain: 0.05 } },
  impact: { gain: 0.55, plaster: { f: 1400, q: 0.9, dur: 0.05, body: 160 }, clay: { f: 1400, q: 0.9, dur: 0.05, body: 160 }, wood: { f: 900, q: 1.2, dur: 0.06, body: 120 },
    metal: { f: 3200, q: 2, dur: 0.03, ring: [1200, 2700], ringDur: 0.2 }, glass: { f: 5200, q: 1.5, dur: 0.06, ring: [4300, 6900], ringDur: 0.12 },
    fabric: { f: 600, q: 0.7, dur: 0.04, body: 90 }, paper: { f: 2200, q: 0.8, dur: 0.035, body: 0 } },
};
const db = (x) => Math.pow(10, x / 20);
const jit = (s) => 1 + (Math.random() * 2 - 1) * s;

/** Filtered noise burst with exponential decay. */
function noise(A, out, t, { dur, type = 'bandpass', f = 1000, q = 0.7, tau = dur / 3, gain = 1, rate = 1 }) {
  const ctx = A.ctx, src = ctx.createBufferSource(); src.buffer = A.noise; src.playbackRate.value = rate;
  const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.setTargetAtTime(0, t + Math.min(0.001, dur / 4), tau);
  src.connect(flt).connect(g).connect(out);
  const off = Math.random() * (A.noise.duration - dur - 0.1);
  src.start(t, Math.max(0, off), dur + tau * 5); src.stop(t + dur + tau * 5);
}
/** Sine with optional pitch glide and exponential decay. */
function tone(A, out, t, { f0, f1 = f0, dur, tau = dur / 3, gain = 1, type = 'sine' }) {
  const ctx = A.ctx, o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.0008); g.gain.setTargetAtTime(0, t + 0.001, tau);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + tau * 5);
}

function clicks(A, t, c, pos) {
  const out = A.out('mech', pos);
  for (let i = 0; i < c.n; i++) {
    const at = t + i * (0.004 + Math.random() * 0.006), dur = c.dur[0] + Math.random() * (c.dur[1] - c.dur[0]);
    noise(A, out, at, { dur, f: c.f[0] + Math.random() * (c.f[1] - c.f[0]), q: 2.5, tau: dur / 2.5, gain: c.gain * (i ? 0.7 : 1) });
  }
  if (c.body) tone(A, out, t, { f0: c.body.f, f1: c.body.f * 0.8, dur: c.body.dur, tau: c.body.dur / 3, gain: c.body.gain });
}

export const SOUNDS = {
  shot(A, t, o) {
    const S = SYNTH_CFG.shot, m = S.mech, sc = A.cfg?.shots;
    const p = jit(sc?.jitterPitch ?? S.jitterPitch);
    const jDb = sc?.jitterDb ?? S.jitterDb;
    const out = A.out('shot', o.pos, A.shotWet());
    const bufs = A.shotBuffers;
    if (bufs && bufs.length > 0) {
      let idx = (Math.random() * bufs.length) | 0;
      if (bufs.length > 1 && idx === A.lastShotIdx) idx = (idx + 1 + ((Math.random() * (bufs.length - 1)) | 0)) % bufs.length;
      A.lastShotIdx = idx;
      const src = A.ctx.createBufferSource();
      src.buffer = bufs[idx];
      src.playbackRate.value = p;
      const g = A.ctx.createGain();
      g.gain.value = (sc?.gain ?? 1.55) * db((Math.random() * 2 - 1) * jDb) * (o.gain ?? 1);
      src.connect(g).connect(out);
      src.start(t);
    } else {
      const lv = S.level * db((Math.random() * 2 - 1) * jDb) * (o.gain ?? 1);
      noise(A, out, t, { dur: S.crack.dur, type: 'highpass', f: S.crack.hp * p, q: 0.7, tau: S.crack.tau, gain: S.crack.gain * lv * 1.6, rate: p });
      noise(A, out, t, { dur: S.body.dur, f: S.body.bp * p, q: S.body.q, tau: S.body.tau, gain: S.body.gain * lv * 2.2, rate: p });
      tone(A, out, t, { f0: S.thump.f0 * p, f1: S.thump.f1 * p, dur: S.thump.dur, tau: S.thump.tau, gain: S.thump.gain * lv });
    }
    const mechAt = sc?.mechAt ?? 0.014;
    const mo = A.out('mech', o.pos);
    noise(A, mo, t + mechAt, { dur: m.dur, f: m.bp * p, q: m.q, tau: m.dur / 3, gain: m.gain * 2.5 });
    tone(A, mo, t + mechAt, { f0: m.tone * p, dur: m.toneDur, tau: m.toneDur / 3, gain: m.gain });
    A.duck?.(t);
  },
  dry(A, t, o) {
    const D = SYNTH_CFG.dry, out = A.out('mech', o.pos);
    noise(A, out, t, { dur: D.noise.dur, f: D.noise.f * jit(0.05), q: D.noise.q, tau: D.noise.dur / 2.5, gain: D.gain * 1.6 });
    tone(A, out, t + 0.001, { f0: D.tone.f * jit(0.04), dur: D.tone.dur, tau: D.tone.dur / 3, gain: D.gain * 0.5 });
  },
  clink(A, t, o) {
    const C = SYNTH_CFG.clink, out = A.out('fx', o.pos), g = C.gain * (o.second ? db(C.second) : 1) * Math.min(1, 0.4 + (o.speed || 2) / 4);
    for (const f of C.f) { const d = C.decay[0] + Math.random() * (C.decay[1] - C.decay[0]); tone(A, out, t, { f0: f * jit(C.spread), dur: d, tau: d / 3, gain: g / C.f.length * 2 }); }
  },
  magOut: (A, t, o) => clicks(A, t, SYNTH_CFG.click.magOut, o.pos),
  magIn: (A, t, o) => clicks(A, t, SYNTH_CFG.click.magIn, o.pos),
  slideRelease: (A, t, o) => clicks(A, t, SYNTH_CFG.click.slideRelease, o.pos),
  magDrop(A, t, o) { const out = A.out('fx', o.pos); noise(A, out, t, { dur: 0.05, f: 1100, q: 1, tau: 0.015, gain: 0.35 }); tone(A, out, t, { f0: 2300 * jit(0.08), dur: 0.08, tau: 0.025, gain: 0.08 }); },
  step(A, t, o) {
    const S = SYNTH_CFG.step, s = S[o.surface] || S.concrete, out = A.out('steps', o.pos), g = s.gain * (o.run ? S.runMul : 1) * jit(0.15);
    noise(A, out, t, { dur: s.dur, type: 'lowpass', f: s.lp * jit(0.1), q: 0.7, tau: s.dur / 3, gain: g * 2 });
    if (s.click) noise(A, out, t + 0.004, { dur: 0.008, f: s.click, q: 2, tau: 0.003, gain: g * 0.6 });
    if (s.body) tone(A, out, t, { f0: s.body, f1: s.body * 0.7, dur: 0.05, tau: 0.018, gain: g * 0.9 });
    if (o.rattle) for (let i = 0; i < 3; i++) noise(A, out, t + 0.02 + i * 0.017 + Math.random() * 0.01, { dur: 0.004, f: S.rattle.f * jit(0.2), q: 3, tau: 0.002, gain: S.rattle.gain * 4 });
  },
  impact(A, t, o) {
    const I = SYNTH_CFG.impact, s = I[o.surface] || I.plaster, out = A.out('fx', o.pos), g = I.gain;
    noise(A, out, t, { dur: s.dur, f: s.f * jit(0.08), q: s.q, tau: s.dur / 3, gain: g * 2 });
    if (s.body) tone(A, out, t, { f0: s.body * jit(0.1), f1: s.body * 0.6, dur: 0.05, tau: 0.015, gain: g * 0.8 });
    if (s.ring) for (const f of s.ring) tone(A, out, t, { f0: f * jit(0.05), dur: s.ringDur, tau: s.ringDur / 3, gain: g * 0.25 });
  },
};
