// Procedural gloved hands (sculpted palms, 4 carbon knuckle domes, baked vertex AO, articulated right index & left fingers),
// lofted elliptical forearms/sleeves with bunched fabric folds, contoured oval watch, and Bezier 2-bone IK reload (feel.md#arms).
// Hand coordinates are in the grip frame G: x right, y up along the grip, z back (perpendicular to the grip).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  getArmTextures, applyVertexAO, buildLoftedTube, buildSculptedPalm,
  buildKnuckleDomes, buildWatch, capsule, fingerChain, nonIdx,
} from './arms-geo.js';

export { buildLoftedTube, applyVertexAO };

const D2R = Math.PI / 180;

export const ARMS_CFG = {
  tex: { size: 256, anisotropy: 4, gloveRepeat: [6, 6], gloveBump: 0.0014, sleeveRepeat: [8, 8], sleeveBump: 0.0018 },
  glove: { color: 0x33363b, roughness: 0.85, metalness: 0.02 },
  sleeve: { color: 0x45494f, roughness: 0.93, metalness: 0.0 },
  knuckle: { color: 0x1a1c20, roughness: 0.34, metalness: 0.24 },
  strap: { color: 0x222529, roughness: 0.88, metalness: 0.02 },
  watchCase: { color: 0x181a1e, roughness: 0.32, metalness: 0.56 },
  watchGlass: { color: 0x8ea0b2, roughness: 0.06, metalness: 0.18, transparent: true, opacity: 0.14, depthWrite: false },
  watch: { y: 0.056, bandH: 0.019, bandThick: 0.0022, caseR: 0.0168, caseH: 0.0078, dialR: 0.0138, angleDeg: -28 },
  shoulderR: [0.19, -0.05, 0.03], shoulderL: [-0.19, -0.05, 0.03],
  upperLen: 0.29, foreLen: 0.27, pole: [1.0, -1.3, 0.25],
  radialSegs: 20,
  // Anatomical lofted elliptical forearm stations along +Y (wrist=0 -> elbow=0.27): flat oval wrist (rx > rz) + muscle swell
  foreGloveStations: [
    { y: -0.018, rx: 0.027, rz: 0.019, ox: 0.0,    oz: 0.0,     ao: 0.66 },
    { y: 0.0,    rx: 0.031, rz: 0.022, ox: 0.0,    oz: 0.0,     ao: 0.74 },
    { y: 0.024,  rx: 0.032, rz: 0.023, ox: 0.0008, oz: -0.0006, ao: 0.88 },
    { y: 0.068,  rx: 0.035, rz: 0.026, ox: 0.0022, oz: -0.0014, ao: 0.96 },
    { y: 0.114,  rx: 0.038, rz: 0.030, ox: 0.0032, oz: -0.0018, ao: 0.72 },
    { y: 0.124,  rx: 0.035, rz: 0.028, ox: 0.0032, oz: -0.0018, ao: 0.58 },
  ],
  // Ripstop sleeve cuff with 3 organic bunched fabric fold rings + asymmetric brachioradialis swell toward elbow
  foreSleeveStations: [
    { y: 0.108, rx: 0.043, rz: 0.035, ox: 0.0032, oz: -0.0018, foldAmp: 0.0022, foldFreq: 3, phase: 0.2,  twist: 0.0,  ao: 0.64 },
    { y: 0.118, rx: 0.049, rz: 0.041, ox: 0.0036, oz: -0.0022, foldAmp: 0.0044, foldFreq: 4, phase: 0.9,  twist: 0.12, ao: 0.94 },
    { y: 0.130, rx: 0.045, rz: 0.037, ox: 0.0038, oz: -0.0024, foldAmp: 0.0034, foldFreq: 3, phase: 2.1,  twist: 0.20, ao: 0.76 },
    { y: 0.144, rx: 0.050, rz: 0.042, ox: 0.0042, oz: -0.0028, foldAmp: 0.0042, foldFreq: 4, phase: 3.4,  twist: 0.28, ao: 0.95 },
    { y: 0.160, rx: 0.048, rz: 0.040, ox: 0.0046, oz: -0.0030, foldAmp: 0.0028, foldFreq: 3, phase: 4.5,  twist: 0.34, ao: 0.84 },
    { y: 0.208, rx: 0.053, rz: 0.045, ox: 0.0052, oz: -0.0032, foldAmp: 0.0020, foldFreq: 3, phase: 1.4,  twist: 0.22, ao: 0.96 },
    { y: 0.268, rx: 0.055, rz: 0.048, ox: 0.0025, oz: -0.0015, foldAmp: 0.0016, foldFreq: 2, phase: 0.6,  twist: 0.08, ao: 0.88 },
    { y: 0.295, rx: 0.046, rz: 0.042, ox: 0.0,    oz: 0.0,     foldAmp: 0.0,    foldFreq: 2, phase: 0.0,  twist: 0.0,  ao: 0.72 },
  ],
  // Contoured oval velcro wrist strap hiding the wrist transition cleanly
  wristCuff: { y0: -0.006, y1: 0.020, padRx: 0.0032, padRz: 0.0030, tabSize: [0.016, 0.015, 0.006] },
  // Lofted elliptical upper arm (elbow=0 -> shoulder=0.29) with soft sleeve crease near elbow
  upperStations: [
    { y: -0.028, rx: 0.048, rz: 0.044, ox: 0.0,   oz: 0.0,    foldAmp: 0.0,    foldFreq: 2, phase: 0.0, ao: 0.72 },
    { y: 0.010,  rx: 0.055, rz: 0.050, ox: 0.002, oz: -0.002, foldAmp: 0.0028, foldFreq: 3, phase: 0.7, ao: 0.86 },
    { y: 0.048,  rx: 0.053, rz: 0.049, ox: 0.003, oz: -0.003, foldAmp: 0.0032, foldFreq: 4, phase: 2.3, ao: 0.80 },
    { y: 0.145,  rx: 0.059, rz: 0.054, ox: 0.002, oz: -0.004, foldAmp: 0.0018, foldFreq: 3, phase: 1.1, ao: 0.96 },
    { y: 0.265,  rx: 0.062, rz: 0.057, ox: 0.0,   oz: -0.002, foldAmp: 0.0014, foldFreq: 2, phase: 0.4, ao: 0.92 },
    { y: 0.305,  rx: 0.050, rz: 0.048, ox: 0.0,   oz: 0.0,    foldAmp: 0.0,    foldFreq: 2, phase: 0.0, ao: 0.74 },
  ],
  // Sculpted metacarpal palm cross-sections (z=-0.044 knuckles -> z=+0.046 oval wrist taper)
  palmShape: {
    dorsalArch: 0.0042, palmHollow: 0.0024, palmarAo: 0.28,
    stations: [
      { z: -0.044, thick: 0.0115, width: 0.036, arch: 0.0005, yShift: 0.001,  ao: 0.78 },
      { z: -0.030, thick: 0.0148, width: 0.042, arch: 0.0018, yShift: 0.002,  ao: 0.94 },
      { z: -0.008, thick: 0.0155, width: 0.041, arch: 0.0022, yShift: 0.001,  ao: 0.98 },
      { z: 0.016,  thick: 0.0150, width: 0.037, arch: 0.0012, yShift: -0.001, ao: 0.94 },
      { z: 0.036,  thick: 0.0145, width: 0.031, arch: 0.0,    yShift: -0.002, ao: 0.80 },
      { z: 0.048,  thick: 0.0135, width: 0.026, arch: 0.0,    yShift: -0.002, ao: 0.68 },
    ],
  },
  ao: { inner: 0.25, joint: 0.14, fold: 0.24 },
  finger: { r: 0.0091, len: [0.044, 0.027, 0.021], scale: [1.06, 0.94, 0.82], knuckleScale: 1.06 },
  thumbR: 0.0104,
  grip: { hx: 0.0155, hz: 0.0285, rc: 0.004 },
  // Articulated right index finger (3 joints from MCP knuckle in grip space G)
  indexFinger: {
    base: [0.027, -0.018, 0.0],
    len: [0.044, 0.021, 0.016],
    r: [0.0093, 0.0083, 0.0073],
    ready: { mcp: [20, 7, 0], pip: [2, 38, 0], dip: [0, 42, 0] },
    pull: { mcp: [0, 4, 0], pip: [0, 14, 0], dip: [0, 20, 0] },
    straight: { mcp: [22, 2, 0], pip: [-3, 1, 0], dip: [-4, 2, 0] },
  },
  // Articulated left-hand finger cluster hinge (opens smoothly during reload to grip fresh magazine)
  leftFingers: {
    pivot: [-0.044, -0.068, -0.012],
    relaxYawDeg: 24,
    relaxPitchDeg: 8,
    relaxRollDeg: -4,
    relaxShiftX: -0.005,
  },
  // 2-bone IK left-hand reload choreography + outward-left quadratic Bezier arc offsets (non-clipping)
  reload: {
    beltPos: [-0.24, -0.32, -0.22],
    beltRot: [-0.55, 0.35, 0.32],
    releaseBlend: 0.25,
    releaseOffset: [-0.032, -0.018, 0.012],
    magHandOffset: [-0.012, -0.072, 0.012],
    magHandRot: [0.22, -0.18, 0.12],
    slideRackPos: [-0.014, 0.002, -0.006],
    slideRackRot: [0.06, 0.08, -0.14],
    arcs: {
      release: [-0.072, -0.028, 0.018],
      belt:    [-0.095, -0.055, 0.024],
      insert:  [-0.054, -0.032, 0.014],
      rack:    [-0.082,  0.024, 0.016],
      return:  [-0.074, -0.026, 0.016],
    },
  },
  // Wrist & elbow recoil absorption
  recoil: { zGain: 14, pitchGain: 2.8, maxFlare: 1.0, elbowOut: 0.42, elbowDown: 0.34, wristBack: 0.14, wristPitchDeg: 3.2 },
  // Right hand: sculpted palm on right, 3 wrapped fingers, detached index finger on trigger, 4 carbon knuckle domes
  right: {
    palm: { pos: [0.034, -0.046, 0.036], yaw: 22, pitch: 0, roll: 0 }, wrist: [0.045, -0.050, 0.086],
    knuckle: {
      pos: [0.042, -0.046, 0.006], yaw: 22, pitch: 0, roll: 0,
      domes: [
        [0.024, -0.001, 0.0028, 0.0048, 0.0074, 0.0084],
        [0.008,  0.000, 0.0034, 0.0052, 0.0076, 0.0086],
        [-0.009, 0.001, 0.0028, 0.0048, 0.0070, 0.0080],
        [-0.025, 0.002, 0.0020, 0.0042, 0.0064, 0.0074],
      ],
    },
    wrap: { gap: 0.0015, z0: 0.004, levels: [[-0.039, 1], [-0.059, 0.96], [-0.078, 0.80]] },
    thenar: { pts: [[0.038, -0.045, 0.068], [0.002, -0.012, 0.045]], r: 0.020 },
    thumb: [[0.0, -0.006, 0.044], [-0.022, 0.004, 0.024], [-0.0275, 0.012, -0.006], [-0.0275, 0.016, -0.036]],
  },
  // Left (support) hand: refined thumbs-forward ulnar tilt (pitch -18 deg), hinged leftFingers, 4 carbon knuckle domes
  left: {
    palm: { pos: [-0.050, -0.059, 0.029], yaw: -20, pitch: -18, roll: 4 }, wrist: [-0.061, -0.074, 0.078],
    knuckle: {
      pos: [-0.057, -0.059, 0.002], yaw: -20, pitch: -18, roll: 4,
      domes: [
        [0.024, -0.001, 0.0028, 0.0048, 0.0074, 0.0084],
        [0.008,  0.000, 0.0034, 0.0052, 0.0076, 0.0086],
        [-0.009, 0.001, 0.0028, 0.0048, 0.0070, 0.0080],
        [-0.025, 0.002, 0.0020, 0.0042, 0.0064, 0.0074],
      ],
    },
    wrap: { gap: 0.0005, ax: 0.0398, az: 0.0565, rc: 0.0185, z0: -0.006, levels: [[-0.039, 1], [-0.0585, 1.03], [-0.077, 0.97], [-0.094, 0.79]] },
    thenar: { pts: [[-0.052, -0.063, 0.060], [-0.031, -0.033, 0.036]], r: 0.0175 },
    thumb: [[-0.033, -0.025, 0.034], [-0.034, -0.011, 0.003], [-0.0285, -0.005, -0.030], [-0.0265, -0.001, -0.057]],
  },
};

/** Pure zero-allocation quadratic Bezier evaluator: B(t) = (1-t)^2 p0 + 2(1-t)t p1 + t^2 p2. */
export function evalQuadraticBezier(p0, p1, p2, t, out) {
  const k = Math.max(0, Math.min(1, t));
  const u = 1 - k, a = u * u, b = 2 * u * k, c = k * k;
  out.x = a * p0.x + b * p1.x + c * p2.x;
  out.y = a * p0.y + b * p1.y + c * p2.y;
  out.z = a * p0.z + b * p1.z + c * p2.z;
  return out;
}

/** Pure articulated right index finger joint angles (rad) blending ready+pull vs straight trigger discipline. */
export function computeIndexPose(trig, straight, cfg = ARMS_CFG.indexFinger, out = { mcp: [0, 0, 0], pip: [0, 0, 0], dip: [0, 0, 0] }) {
  const s = Math.max(0, Math.min(1, straight || 0));
  const p = Math.max(0, Math.min(1, trig || 0)) * (1 - s);
  for (const j of ['mcp', 'pip', 'dip']) {
    const r = cfg.ready[j], pl = cfg.pull[j], st = cfg.straight[j], o = out[j];
    for (let i = 0; i < 3; i++) {
      const readyDeg = r[i] + pl[i] * p;
      o[i] = (readyDeg + (st[i] - readyDeg) * s) * D2R;
    }
  }
  return out;
}

/** Pure elbow recoil flare helper: returns outward/downward IK pole offset from recoilZ and recoilPitch. */
export function computeElbowRecoilPole(sx, recoilZ, recoilPitch, cfg = ARMS_CFG, out = { x: 0, y: 0, z: 0 }) {
  const R = cfg.recoil;
  const flare = Math.max(0, Math.min(R.maxFlare, Math.max(0, recoilZ) * R.zGain + Math.max(0, recoilPitch) * R.pitchGain));
  out.x = (cfg.pole[0] + flare * R.elbowOut) * sx;
  out.y = cfg.pole[1] - flare * R.elbowDown;
  out.z = cfg.pole[2];
  return out;
}

/** Pure left-hand reload phase weights (unit-testable): free (0=gripL, 1=free) and stage info. */
export function evalReloadLeftPhase(t, chambered, keys) {
  const sm = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  if (t <= 0 || t >= 1) return { free: 0, stage: 'grip', u: 0 };
  if (t < keys.magOut) { const u = sm(t / Math.max(1e-4, keys.magOut)); return { free: u, stage: 'release', u }; }
  if (t < keys.magBack) return { free: 1, stage: 'belt', u: sm((t - keys.magOut) / Math.max(1e-4, keys.magBack - keys.magOut)) };
  if (t < keys.magIn) return { free: 1, stage: 'insert', u: sm((t - keys.magBack) / Math.max(1e-4, keys.magIn - keys.magBack)) };
  if (!chambered && t < keys.slide) return { free: 1, stage: 'rack', u: sm((t - keys.magIn) / Math.max(1e-4, keys.slide - keys.magIn)) };
  const startReturn = chambered ? keys.magIn : keys.slide;
  const u = sm((t - startReturn) / Math.max(1e-4, 1 - startReturn));
  return { free: 1 - u, stage: 'return', u };
}

let mats = null;
const v3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);

function ensureMats() {
  if (mats) return mats;
  const tx = getArmTextures(ARMS_CFG.tex), T = ARMS_CFG.tex;
  mats = {
    glove: new THREE.MeshStandardMaterial({
      ...ARMS_CFG.glove, vertexColors: true,
      ...(tx.gloveBump ? { bumpMap: tx.gloveBump, bumpScale: T.gloveBump, roughnessMap: tx.gloveRough } : {}),
    }),
    sleeve: new THREE.MeshStandardMaterial({
      ...ARMS_CFG.sleeve, vertexColors: true,
      ...(tx.sleeveBump ? { bumpMap: tx.sleeveBump, bumpScale: T.sleeveBump, roughnessMap: tx.sleeveRough } : {}),
    }),
    knuckle: new THREE.MeshStandardMaterial(ARMS_CFG.knuckle),
    strap: new THREE.MeshStandardMaterial({
      ...ARMS_CFG.strap, vertexColors: true,
      ...(tx.sleeveBump ? { bumpMap: tx.sleeveBump, bumpScale: T.sleeveBump * 0.8 } : {}),
    }),
    watchCase: new THREE.MeshStandardMaterial(ARMS_CFG.watchCase),
    watchDial: new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.72, metalness: 0.08, emissive: 0x000000, emissiveIntensity: 0,
      ...(tx.watchDial ? { map: tx.watchDial } : {}),
    }),
    watchGlass: new THREE.MeshStandardMaterial(ARMS_CFG.watchGlass),
  };
  return mats;
}

function wrapPoint(s, ax, az, rc, z0, sx, y) {
  const segs = [z0 - (-az + rc), Math.PI / 2 * rc, 2 * (ax - rc), Math.PI / 2 * rc, 1];
  let x, z;
  if (s <= segs[0]) { x = ax; z = z0 - s; }
  else if ((s -= segs[0]) <= segs[1]) { const t = s / rc; x = ax - rc + rc * Math.cos(t); z = -az + rc - rc * Math.sin(t); }
  else if ((s -= segs[1]) <= segs[2]) { x = ax - rc - s; z = -az; }
  else if ((s -= segs[2]) <= segs[3]) { const t = s / rc; x = -ax + rc - rc * Math.sin(t); z = -az + rc - rc * Math.cos(t); }
  else { s -= segs[3]; x = -ax; z = -az + rc + s; }
  return new THREE.Vector3(x * sx, y, z);
}

function wrapFingers(h, sx) {
  const f = ARMS_CFG.finger, gr = ARMS_CFG.grip, w = h.wrap, out = [];
  const ax = w.ax ?? gr.hx + f.r + w.gap, az = w.az ?? gr.hz + f.r + w.gap, rc = w.rc ?? gr.rc + f.r + w.gap;
  for (const [y, k] of w.levels) {
    let s = 0; const pts = [wrapPoint(0, ax, az, rc, w.z0, sx, y)];
    for (const l of f.len) { s += l * k; pts.push(wrapPoint(s, ax, az, rc, w.z0, sx, y)); }
    pts.unshift(pts[0].clone().add(new THREE.Vector3(sx * 0.004, 0, 0.012)));
    out.push(...fingerChain(pts, f.r * (k < 0.85 ? 0.92 : 1), f, sx, false, ARMS_CFG.ao));
  }
  return out;
}

function buildIndexFinger() {
  const c = ARMS_CFG.indexFinger;
  const makeSeg = (len, r) => {
    const g = new THREE.CapsuleGeometry(r, Math.max(1e-4, len - r), 3, 8);
    g.rotateX(Math.PI / 2); g.translate(0, 0, -len * 0.5);
    applyVertexAO(g, (_x, _y, _z, nx) => 0.95 - Math.max(0, -nx) * ARMS_CFG.ao.inner);
    const k = new THREE.SphereGeometry(r * 1.06, 8, 6);
    applyVertexAO(k, (_x, _y, _z, nx) => 0.93 - Math.max(0, -nx) * ARMS_CFG.ao.inner);
    const m = new THREE.Mesh(mergeGeometries([nonIdx(g), nonIdx(k)]), mats.glove);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const root = new THREE.Group(); root.name = 'indexFinger'; root.position.set(...c.base);
  const mcp = new THREE.Group(); mcp.rotation.order = 'YXZ'; mcp.add(makeSeg(c.len[0], c.r[0]));
  const pip = new THREE.Group(); pip.rotation.order = 'YXZ'; pip.position.set(0, 0, -c.len[0]); pip.add(makeSeg(c.len[1], c.r[1]));
  const dip = new THREE.Group(); dip.rotation.order = 'YXZ'; dip.position.set(0, 0, -c.len[1]); dip.add(makeSeg(c.len[2], c.r[2]));
  pip.add(dip); mcp.add(pip); root.add(mcp);
  return { root, mcp, pip, dip };
}

/** Builds one gloved hand: sculpted palm, baked AO fingers, 4 curved carbon knuckle domes, oval carpal transition. */
function buildHand(side) {
  const h = ARMS_CFG[side], sx = side === 'right' ? 1 : -1;
  const geos = [buildSculptedPalm(h.palm, ARMS_CFG.palmShape, sx)];
  if (side === 'right') geos.push(...wrapFingers(h, sx));
  geos.push(...fingerChain(h.thumb.map(v3), ARMS_CFG.thumbR, ARMS_CFG.finger, sx, true, ARMS_CFG.ao));
  const thenar = capsule(v3(h.thenar.pts[0]), v3(h.thenar.pts[1]), h.thenar.r);
  applyVertexAO(thenar, (_x, _y, _z, nx) => 0.92 - Math.max(0, -nx * sx) * ARMS_CFG.ao.inner);
  geos.push(thenar);
  // Compact tapered carpal wrist bridge (replaces protruding spherical joint)
  const carpal = capsule(v3(h.palm.pos).lerp(v3(h.wrist), 0.52), v3(h.wrist), 0.021);
  applyVertexAO(carpal, () => 0.72);
  geos.push(carpal);

  const group = new THREE.Group(); group.name = `hand_${side}`;
  const glove = new THREE.Mesh(mergeGeometries(geos.map(nonIdx)), mats.glove);
  glove.castShadow = glove.receiveShadow = true;
  group.add(glove);

  const domes = new THREE.Mesh(buildKnuckleDomes(h.knuckle, sx), mats.knuckle);
  domes.name = `knuckleDomes_${side}`;
  domes.castShadow = domes.receiveShadow = true;
  group.add(domes);

  let indexFinger = null, leftFingers = null;
  if (side === 'right') {
    indexFinger = buildIndexFinger();
    group.add(indexFinger.root);
  } else {
    const lf = ARMS_CFG.leftFingers, [px, py, pz] = lf.pivot;
    const fGeos = wrapFingers(h, -1).map((g) => nonIdx(g).translate(-px, -py, -pz));
    const fMesh = new THREE.Mesh(mergeGeometries(fGeos), mats.glove);
    fMesh.castShadow = fMesh.receiveShadow = true;
    leftFingers = new THREE.Group(); leftFingers.name = 'leftFingers';
    leftFingers.rotation.order = 'YXZ';
    leftFingers.position.set(px, py, pz);
    leftFingers.add(fMesh);
    group.add(leftFingers);
  }

  const wrist = new THREE.Object3D(); wrist.position.set(...h.wrist); group.add(wrist);
  return { mesh: group, wrist, indexFinger, leftFingers };
}

function sampleStation(stations, y, key) {
  if (y <= stations[0].y) return stations[0][key] || 0;
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    if (y <= b.y) {
      const t = (y - a.y) / Math.max(1e-5, b.y - a.y);
      return (a[key] || 0) + ((b[key] || 0) - (a[key] || 0)) * t;
    }
  }
  return stations[stations.length - 1][key] || 0;
}

/** Lofted elliptical forearm: flat oval wrist gauntlet, contoured velcro cuff, bunched sleeve folds, oval watch. */
function buildForearm(side) {
  const c = ARMS_CFG, segs = c.radialSegs;
  const g = new THREE.Group();
  const gloveGeo = buildLoftedTube(c.foreGloveStations, segs, { uvScaleU: 1.8, uvScaleV: 1.5, foldAo: c.ao.fold });
  const sleeveGeo = buildLoftedTube(c.foreSleeveStations, segs, { uvScaleU: 2.0, uvScaleV: 2.2, foldAo: c.ao.fold });
  const m1 = new THREE.Mesh(gloveGeo, mats.glove), m2 = new THREE.Mesh(sleeveGeo, mats.sleeve);
  for (const m of [m1, m2]) { m.castShadow = m.receiveShadow = true; g.add(m); }

  const rxAt = (y) => sampleStation(c.foreGloveStations, y, 'rx');
  const rzAt = (y) => sampleStation(c.foreGloveStations, y, 'rz');
  const oxAt = (y) => sampleStation(c.foreGloveStations, y, 'ox');
  const ozAt = (y) => sampleStation(c.foreGloveStations, y, 'oz');

  // Contoured oval velcro wrist strap wrapping cleanly over the wrist transition
  const wc = c.wristCuff, ym = (wc.y0 + wc.y1) * 0.5;
  const cuffBand = buildLoftedTube([
    { y: wc.y0, rx: rxAt(wc.y0) + wc.padRx * 0.7, rz: rzAt(wc.y0) + wc.padRz * 0.7, ao: 0.68 },
    { y: wc.y0 + 0.005, rx: rxAt(ym) + wc.padRx, rz: rzAt(ym) + wc.padRz, ao: 0.94 },
    { y: wc.y1 - 0.005, rx: rxAt(ym) + wc.padRx, rz: rzAt(ym) + wc.padRz, ao: 0.94 },
    { y: wc.y1, rx: rxAt(wc.y1) + wc.padRx * 0.7, rz: rzAt(wc.y1) + wc.padRz * 0.7, ao: 0.68 },
  ], segs, { capStart: false, capEnd: false, uvScaleU: 2, uvScaleV: 0.5 });
  const tab = new THREE.BoxGeometry(...wc.tabSize);
  tab.translate(0, ym, -(rzAt(ym) + wc.padRz + wc.tabSize[2] * 0.2));
  applyVertexAO(tab, (_x, _y, _z, _nx, _ny, nz) => 0.88 - Math.max(0, nz) * 0.22);
  const strap = new THREE.Mesh(mergeGeometries([nonIdx(cuffBand), nonIdx(tab)]), mats.strap);
  strap.name = `wristStrap_${side}`; strap.castShadow = strap.receiveShadow = true;
  g.add(strap);

  if (side === 'left') g.add(buildWatch(c.watch, rxAt, rzAt, oxAt, ozAt, mats));
  return g;
}

function buildUpper() {
  const geo = buildLoftedTube(ARMS_CFG.upperStations, ARMS_CFG.radialSegs, { uvScaleU: 2.0, uvScaleV: 2.4, foldAo: ARMS_CFG.ao.fold });
  const m = new THREE.Mesh(geo, mats.sleeve); m.castShadow = m.receiveShadow = true;
  return m;
}

/** Arms rig: right hand attaches to gripR; left hand uses a torso-space pivot with Bezier reload arcs & articulated fingers. */
export function buildArms(pistol, parent) {
  ensureMats();
  const arms = {};
  const leftPivot = new THREE.Group(); leftPivot.name = 'leftHandPivot';
  parent.add(leftPivot);

  for (const side of ['right', 'left']) {
    const hand = buildHand(side);
    if (side === 'right') pistol.sockets.gripR.add(hand.mesh);
    else leftPivot.add(hand.mesh);
    const fore = buildForearm(side), upper = buildUpper();
    parent.add(fore, upper);
    arms[side] = {
      hand, fore, upper,
      shoulder: v3(side === 'right' ? ARMS_CFG.shoulderR : ARMS_CFG.shoulderL),
      sx: side === 'right' ? 1 : -1, elbow: new THREE.Vector3(), wrist: new THREE.Vector3(),
    };
  }

  // Zero-allocation scratch objects for per-frame IK, index/left fingers, Bezier reload arcs, and recoil absorption
  const pole = new THREE.Vector3(), n = new THREE.Vector3(), tmp = new THREE.Vector3();
  const basisX = new THREE.Vector3(), basisZ = new THREE.Vector3(), basisM = new THREE.Matrix4();
  const gripPos = new THREE.Vector3(), gripQuat = new THREE.Quaternion(), parentInvQ = new THREE.Quaternion();
  const relPos = new THREE.Vector3(), relQuat = new THREE.Quaternion(), ctrlPos = new THREE.Vector3();
  const beltPos = new THREE.Vector3(), beltQuat = new THREE.Quaternion();
  const magPos = new THREE.Vector3(), magQuat = new THREE.Quaternion();
  const rackPos = new THREE.Vector3(), rackQuat = new THREE.Quaternion(), tmpQ = new THREE.Quaternion();
  const relE = new THREE.Euler(0, 0, 0, 'YXZ');
  const idxPose = { mcp: [0, 0, 0], pip: [0, 0, 0], dip: [0, 0, 0] };
  const poleOut = { x: 0, y: 0, z: 0 };
  const indexFinger = arms.right.hand.indexFinger;
  const leftFingers = arms.left.hand.leftFingers;

  function setCtrl(a, b, arc) {
    ctrlPos.addVectors(a, b).multiplyScalar(0.5);
    ctrlPos.x += arc[0]; ctrlPos.y += arc[1]; ctrlPos.z += arc[2];
  }

  function place(obj, from, to, len, refFwd) {
    tmp.subVectors(to, from); const l = tmp.length();
    if (l < 1e-5) return;
    tmp.divideScalar(l);
    basisX.crossVectors(tmp, refFwd);
    if (basisX.lengthSq() < 1e-5) basisX.set(1, 0, 0);
    basisX.normalize();
    basisZ.crossVectors(basisX, tmp).normalize();
    basisM.makeBasis(basisX, tmp, basisZ);
    obj.position.copy(from);
    obj.quaternion.setFromRotationMatrix(basisM);
    obj.scale.set(1, l / len, 1);
  }

  function solve(a, recoilZ, recoilPitch) {
    const c = ARMS_CFG, L1 = c.upperLen, L2 = c.foreLen, S = a.shoulder, W = a.wrist;
    a.hand.wrist.getWorldPosition(W); parent.worldToLocal(W);
    n.subVectors(W, S); let d = n.length(); n.divideScalar(d || 1);
    d = Math.min(Math.max(d, Math.abs(L1 - L2) + 1e-3), (L1 + L2) * 0.999);
    const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    computeElbowRecoilPole(a.sx, recoilZ, recoilPitch, c, poleOut);
    pole.set(poleOut.x, poleOut.y, poleOut.z);
    pole.addScaledVector(n, -pole.dot(n)).normalize();
    a.elbow.copy(S).addScaledVector(n, x).addScaledVector(pole, h);
    place(a.upper, a.elbow, S, L1, pole);
    place(a.fore, W, a.elbow, L2, pole);
  }

  function updateLeftHand(reload) {
    pistol.sockets.gripL.getWorldPosition(gripPos);
    parent.worldToLocal(gripPos);
    parent.getWorldQuaternion(parentInvQ).invert();
    pistol.sockets.gripL.getWorldQuaternion(gripQuat).premultiply(parentInvQ);

    const lf = ARMS_CFG.leftFingers;
    if (!reload || !reload.active) {
      leftPivot.position.copy(gripPos);
      leftPivot.quaternion.copy(gripQuat);
      leftFingers.rotation.set(0, 0, 0);
      leftFingers.position.set(lf.pivot[0], lf.pivot[1], lf.pivot[2]);
      return;
    }

    const R = ARMS_CFG.reload, A = R.arcs;
    const phase = evalReloadLeftPhase(reload.t, reload.chambered, reload.keys);
    beltPos.set(R.beltPos[0], R.beltPos[1], R.beltPos[2]);
    relE.set(R.beltRot[0], R.beltRot[1], R.beltRot[2], 'YXZ');
    beltQuat.setFromEuler(relE);

    relPos.lerpVectors(gripPos, beltPos, R.releaseBlend);
    relPos.x += R.releaseOffset[0]; relPos.y += R.releaseOffset[1]; relPos.z += R.releaseOffset[2];
    relQuat.slerpQuaternions(gripQuat, beltQuat, R.releaseBlend);

    pistol.parts.magazine.getWorldPosition(magPos);
    parent.worldToLocal(magPos);
    pistol.parts.magazine.getWorldQuaternion(magQuat).premultiply(parentInvQ);
    tmp.set(R.magHandOffset[0], R.magHandOffset[1], R.magHandOffset[2]).applyQuaternion(magQuat);
    magPos.add(tmp);
    relE.set(R.magHandRot[0], R.magHandRot[1], R.magHandRot[2], 'YXZ');
    magQuat.multiply(tmpQ.setFromEuler(relE));

    if (!reload.chambered) {
      tmp.set(R.slideRackPos[0], R.slideRackPos[1], R.slideRackPos[2]);
      pistol.root.localToWorld(tmp); parent.worldToLocal(tmp);
      rackPos.copy(tmp);
      pistol.root.getWorldQuaternion(rackQuat).premultiply(parentInvQ);
      relE.set(R.slideRackRot[0], R.slideRackRot[1], R.slideRackRot[2], 'YXZ');
      rackQuat.multiply(tmpQ.setFromEuler(relE));
    }

    if (phase.stage === 'release') {
      setCtrl(gripPos, relPos, A.release);
      evalQuadraticBezier(gripPos, ctrlPos, relPos, phase.u, leftPivot.position);
      leftPivot.quaternion.slerpQuaternions(gripQuat, relQuat, phase.u);
    } else if (phase.stage === 'belt') {
      const k = Math.min(1, phase.u * 1.35);
      setCtrl(relPos, beltPos, A.belt);
      evalQuadraticBezier(relPos, ctrlPos, beltPos, k, leftPivot.position);
      leftPivot.quaternion.slerpQuaternions(relQuat, beltQuat, k);
    } else if (phase.stage === 'insert') {
      const k = Math.min(1, phase.u * 1.15);
      setCtrl(beltPos, magPos, A.insert);
      evalQuadraticBezier(beltPos, ctrlPos, magPos, k, leftPivot.position);
      leftPivot.quaternion.slerpQuaternions(beltQuat, magQuat, k);
    } else if (phase.stage === 'rack') {
      setCtrl(magPos, rackPos, A.rack);
      evalQuadraticBezier(magPos, ctrlPos, rackPos, phase.u, leftPivot.position);
      leftPivot.quaternion.slerpQuaternions(magQuat, rackQuat, phase.u);
    } else {
      const fromPos = reload.chambered ? magPos : rackPos;
      const fromQ = reload.chambered ? magQuat : rackQuat;
      setCtrl(fromPos, gripPos, A.return);
      evalQuadraticBezier(fromPos, ctrlPos, gripPos, phase.u, leftPivot.position);
      leftPivot.quaternion.slerpQuaternions(fromQ, gripQuat, phase.u);
    }

    // Relax/open left hand fingers while detached so hand grips magazine instead of staying in a rigid claw
    const relax = phase.free * (phase.stage === 'rack' ? 0.72 : 1.0);
    leftFingers.rotation.set(relax * lf.relaxPitchDeg * D2R, relax * lf.relaxYawDeg * D2R, relax * lf.relaxRollDeg * D2R);
    leftFingers.position.set(lf.pivot[0] + relax * lf.relaxShiftX, lf.pivot[1], lf.pivot[2]);
  }

  return {
    arms,
    indexFinger,
    leftFingers,
    leftPivot,
    update(recoilZ = 0, recoilPitch = 0, state = null) {
      const trig = state ? state.trig : 0;
      const straight = state ? state.indexStraight : 0;
      computeIndexPose(trig, straight, ARMS_CFG.indexFinger, idxPose);
      indexFinger.mcp.rotation.set(idxPose.mcp[0], idxPose.mcp[1], idxPose.mcp[2]);
      indexFinger.pip.rotation.set(idxPose.pip[0], idxPose.pip[1], idxPose.pip[2]);
      indexFinger.dip.rotation.set(idxPose.dip[0], idxPose.dip[1], idxPose.dip[2]);

      const R = ARMS_CFG.recoil;
      const flare = Math.max(0, Math.min(R.maxFlare, Math.max(0, recoilZ) * R.zGain + Math.max(0, recoilPitch) * R.pitchGain));
      const wristPitch = -flare * R.wristPitchDeg * D2R;
      const wristBack = Math.max(0, recoilZ) * R.wristBack;
      arms.right.hand.mesh.rotation.x = wristPitch;
      arms.right.hand.mesh.position.z = wristBack;
      arms.right.hand.mesh.updateMatrixWorld(true);
      const leftOnGrip = !(state && state.reload && state.reload.active);
      arms.left.hand.mesh.rotation.x = leftOnGrip ? wristPitch * 0.85 : 0;
      arms.left.hand.mesh.position.z = leftOnGrip ? wristBack * 0.85 : 0;

      updateLeftHand(state ? state.reload : null);
      leftPivot.updateMatrixWorld(true);
      solve(arms.right, recoilZ, recoilPitch);
      solve(arms.left, leftOnGrip ? recoilZ : 0, leftOnGrip ? recoilPitch : 0);
    },
  };
}
