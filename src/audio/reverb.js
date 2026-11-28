// Generated room impulse responses (feel.md#audio): noise tails with early reflections, slap echoes and HF damping.
export const REVERB_CFG = {
  'indoor-small': { len: 1.1, early: [[0.007, 0.55], [0.013, 0.42], [0.021, 0.3]], damp: 5000, tail: 0.5, pre: 0.004 },
  'indoor-large': { len: 1.8, early: [[0.011, 0.5], [0.019, 0.38], [0.031, 0.3], [0.043, 0.22]], damp: 4200, tail: 0.45, pre: 0.008 },
  'outdoor-alley': { len: 1.4, early: [[0.09, 0.42], [0.16, 0.3]], damp: 3500, tail: 0.18, pre: 0.012 },
};

/** Build a stereo IR AudioBuffer for an acoustics key. */
export function buildIR(ctx, key) {
  const c = REVERB_CFG[key] || REVERB_CFG['indoor-large'], sr = ctx.sampleRate, n = Math.floor(c.len * sr);
  const buf = ctx.createBuffer(2, n, sr), k60 = 6.9 / c.len;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0, seed = 1234 + ch * 777;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
    const pre = Math.floor(c.pre * sr);
    for (let i = pre; i < n; i++) {
      const t = i / sr;
      // damping: the one-pole lowpass closes over time (air + wall absorption)
      const fc = c.damp * Math.exp(-t * 1.6), a = 1 - Math.exp(-2 * Math.PI * fc / sr);
      lp += (rnd() - lp) * a;
      const fadeIn = Math.min(1, (i - pre) / (0.004 * sr));
      d[i] = lp * Math.exp(-k60 * t) * c.tail * fadeIn;
    }
    for (const [t, g] of c.early) {
      const i = Math.floor((t + (ch ? 0.0013 : 0)) * sr);
      for (let j = 0; j < 48 && i + j < n; j++) d[i + j] += g * (j < 2 ? 1 : 0.6) * Math.exp(-j / 6) * (j % 2 ? -1 : 1);
    }
  }
  return buf;
}
