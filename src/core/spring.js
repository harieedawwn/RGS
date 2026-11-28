// Damped springs (semi-implicit, sub-stepped so stiff ω stays stable on slow frames).
export const SPRING_CFG = { maxSub: 1 / 120 };
/** Peak displacement of a unit-velocity impulse ≈ 0.522/ω at ζ 0.55 → use impulseFor() to hit a target amplitude. */
export const impulseFor = (amp, omega, zeta = 0.55) => amp * omega / peakFactor(zeta);
function peakFactor(z) {
  const wd = Math.sqrt(1 - z * z), t = Math.atan2(wd, z);
  return Math.exp(-z * t / wd) * Math.sin(t);
}

/** N-channel spring toward per-channel targets (default 0). */
export function createSpring(n, omega, zeta = 1) {
  const s = { x: new Float32Array(n), v: new Float32Array(n), target: new Float32Array(n), omega, zeta };
  s.step = (dt) => {
    let left = dt;
    while (left > 1e-6) {
      const h = Math.min(left, SPRING_CFG.maxSub), w = s.omega, k = w * w, c = 2 * s.zeta * w;
      for (let i = 0; i < n; i++) { s.v[i] += (k * (s.target[i] - s.x[i]) - c * s.v[i]) * h; s.x[i] += s.v[i] * h; }
      left -= h;
    }
  };
  s.reset = (vals) => { for (let i = 0; i < n; i++) { s.x[i] = vals ? vals[i] : 0; s.v[i] = 0; } };
  return s;
}

/** Cheap 1D value noise (smooth), deterministic per seed. */
export function valueNoise(seed) {
  const h = (i) => { const x = Math.sin((i + seed * 57.13) * 127.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  return (t) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return h(i) + (h(i + 1) - h(i)) * u; };
}
