// Temporary single tier (= Cao values). Real 4 tiers come in P4.
export const TIER = {
  dprCap: 2, shadowMap: 2048, shadowRadius: 4, fog: [30, 90],
  // FX pools + budgets (placeholder; P4 sets these per tier — Thấp/Vừa/Cao/Tối đa)
  pools: { casings: 24, decals: 96, particles: 640, mags: 3 },
  muzzleLight: true, smoke: [3, 6],
};
export const PREFS = { sensitivity: 0.0022, invertY: false, volume: 0.8 };
