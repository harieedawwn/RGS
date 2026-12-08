// Procedural gloved hands (posed on pistol sockets) + tactical gear + articulated right index finger + 2-bone IK arms (feel.md#arms).
// Hand coordinates are in the grip frame G: x right, y up along the grip, z back (perpendicular to the grip).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const D2R = Math.PI / 180;

export const ARMS_CFG = {
  tex: { size: 256, anisotropy: 4, gloveRepeat: [6, 6], gloveBump: 0.0014, sleeveRepeat: [8, 8], sleeveBump: 0.0018 },
  glove: { color: 0x303236, roughness: 0.86, metalness: 0.02 },
  sleeve: { color: 0x42464b, roughness: 0.94, metalness: 0.0 },
  knuckle: { color: 0x1b1d21, roughness: 0.38, metalness: 0.22 },
  strap: { color: 0x222428, roughness: 0.88, metalness: 0.02 },
  watchCase: { color: 0x1a1c20, roughness: 0.34, metalness: 0.52 },
  watch: { y: 0.058, bandH: 0.019, caseR: 0.0175, caseH: 0.0085, dialR: 0.0145, angleDeg: -32 },
  shoulderR: [0.19, -0.05, 0.03], shoulderL: [-0.19, -0.05, 0.03],
  upperLen: 0.29, foreLen: 0.27, pole: [1.0, -1.3, 0.25],
  foreR: [0.042, 0.033], gloveCuff: 0.12, sleeveR: 0.05, upperR: [0.056, 0.06],
  palm: [0.085, 0.03, 0.09],
  finger: { r: 0.0095, len: [0.045, 0.028, 0.022], scale: [1.12, 0.97, 0.84], knuckleScale: 1.07 },
  thumbR: 0.0108,
  grip: { hx: 0.0155, hz: 0.0285, rc: 0.004 },
  // Articulated right index finger (3 joints from MCP knuckle in grip space G)
  indexFinger: {
    base: [0.027, -0.018, 0.0],
    len: [0.044, 0.021, 0.016],
    r: [0.0096, 0.0086, 0.0076],
    ready: { mcp: [20, 7, 0], pip: [2, 38, 0], dip: [0, 42, 0] },       // curled onto trigger face (deg: pitch, yaw, roll)
    pull: { mcp: [0, 4, 0], pip: [0, 14, 0], dip: [0, 20, 0] },         // extra curl synced to trigger pull (0..1)
    straight: { mcp: [22, 2, 0], pip: [-3, 1, 0], dip: [-4, 2, 0] },    // trigger discipline straight along right frame
  },
  // 2-bone IK left-hand reload choreography offsets (viewmodel / pistol space)
  reload: {
    beltPos: [-0.24, -0.32, -0.22],
    beltRot: [-0.55, 0.35, 0.32],
    magHandOffset: [-0.012, -0.072, 0.012],
    magHandRot: [0.22, -0.18, 0.12],
    slideRackPos: [-0.014, 0.002, -0.006],
    slideRackRot: [0.06, 0.08, -0.14],
  },
  // Wrist & elbow recoil absorption
  recoil: { zGain: 14, pitchGain: 2.8, maxFlare: 1.0, elbowOut: 0.42, elbowDown: 0.34, wristBack: 0.14, wristPitchDeg: 3.2 },
  // right hand: palm on the right side, 3 fingers wrap the front strap, detached index on trigger, thumb forward on left
  right: {
    palm: { pos: [0.034, -0.046, 0.036], yaw: 22, pitch: 0, roll: 0 }, wrist: [0.045, -0.05, 0.088],
    knuckle: { pos: [0.047, -0.046, 0.005], size: [0.008, 0.068, 0.021], yaw: 22, pitch: 0, roll: 0 },
    wrap: { gap: 0.0015, z0: 0.004, levels: [[-0.039, 1], [-0.0595, 0.96], [-0.079, 0.8]] },
    thenar: { pts: [[0.038, -0.045, 0.07], [0.002, -0.012, 0.046]], r: 0.022 },
    thumb: [[0.0, -0.006, 0.044], [-0.022, 0.004, 0.024], [-0.0275, 0.012, -0.006], [-0.0275, 0.016, -0.036]],
  },
  // left (support) hand: palm on the left side over the right fingertips, fingers wrap over right fingers, thumb under right thumb
  left: {
    palm: { pos: [-0.051, -0.06, 0.03], yaw: -18, pitch: -14, roll: 0 }, wrist: [-0.062, -0.075, 0.08],
    knuckle: { pos: [-0.065, -0.060, 0.000], size: [0.008, 0.070, 0.021], yaw: -18, pitch: -14, roll: 0 },
    wrap: { gap: 0.0005, ax: 0.0405, az: 0.0575, rc: 0.019, z0: -0.006, levels: [[-0.039, 1], [-0.059, 1.04], [-0.078, 0.98], [-0.096, 0.8]] },
    thenar: { pts: [[-0.06, -0.068, 0.07], [-0.03, -0.03, 0.04]], r: 0.022 },
    thumb: [[-0.034, -0.026, 0.036], [-0.036, -0.010, 0.004], [-0.0295, -0.004, -0.03], [-0.027, 0.0, -0.058]],
  },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let texCache = null;
function makeTex(draw, repeat, srgb = false, size = ARMS_CFG.tex.size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = ARMS_CFG.tex.anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function getArmTextures() {
  if (texCache) return texCache;
  if (typeof document === 'undefined') return (texCache = {});
  const T = ARMS_CFG.tex;

  // 1. Tactical glove synthetic suede / leather micro-grain
  const gloveBump = makeTex((g, S) => {
    const rng = mulberry32(2025);
    g.fillStyle = '#7c7c7c'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 3200; i++) {
      const x = rng() * S, y = rng() * S, r = 0.7 + rng() * 1.6;
      const v = 90 + ((rng() * 85) | 0);
      g.fillStyle = `rgba(${v},${v},${v},0.48)`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // Subtle stitched leather seam line
    g.strokeStyle = 'rgba(40,40,40,0.45)'; g.lineWidth = 1.2; g.setLineDash([4, 3]);
    g.beginPath(); g.moveTo(0, S * 0.5); g.lineTo(S, S * 0.5); g.stroke();
  }, T.gloveRepeat);

  const gloveRough = makeTex((g, S) => {
    const rng = mulberry32(2026);
    g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2000; i++) {
      const x = rng() * S, y = rng() * S, r = 0.8 + rng() * 2.0;
      const v = 195 + ((rng() * 58) | 0);
      g.fillStyle = `rgba(${v},${v},${v},0.42)`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }, T.gloveRepeat);

  // 2. Ripstop tactical sleeve weave (warp/weft micro-threads + reinforced 16px ripstop grid)
  const sleeveBump = makeTex((g, S) => {
    g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 2) {
      g.fillStyle = (y & 2) ? 'rgba(155,155,155,0.34)' : 'rgba(95,95,95,0.34)';
      g.fillRect(0, y, S, 1);
    }
    for (let x = 0; x < S; x += 2) {
      g.fillStyle = (x & 2) ? 'rgba(150,150,150,0.30)' : 'rgba(98,98,98,0.30)';
      g.fillRect(x, 0, 1, S);
    }
    // Reinforced ripstop crosshatch grid every 16 px
    g.fillStyle = 'rgba(205,205,205,0.55)';
    for (let i = 0; i < S; i += 16) { g.fillRect(i, 0, 2, S); g.fillRect(0, i, S, 2); }
  }, T.sleeveRepeat);

  const sleeveRough = makeTex((g, S) => {
    g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(208,208,208,0.45)';
    for (let i = 0; i < S; i += 16) { g.fillRect(i, 0, 2, S); g.fillRect(0, i, S, 2); }
  }, T.sleeveRepeat);

  // 3. Tactical matte-black wristwatch dial with subtle luminous hour pips
  const watchDial = makeTex((g, S) => {
    const c = S / 2;
    g.fillStyle = '#0a0c0e'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#1f2429'; g.lineWidth = 3;
    g.beginPath(); g.arc(c, c, c - 4, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const major = (i % 3) === 0;
      const r0 = c * (major ? 0.68 : 0.77), r1 = c * 0.89;
      g.strokeStyle = i === 0 ? '#68ff9a' : major ? '#d8e8dc' : '#8aa092';
      g.lineWidth = major ? 3.5 : 2;
      g.beginPath();
      g.moveTo(c + Math.cos(ang) * r0, c + Math.sin(ang) * r0);
      g.lineTo(c + Math.cos(ang) * r1, c + Math.sin(ang) * r1);
      g.stroke();
    }
    // Tactical hands (10:10) + center pin
    g.strokeStyle = '#c8d6cc'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(c, c); g.lineTo(c - c * 0.36, c - c * 0.24); g.stroke();
    g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(c, c); g.lineTo(c + c * 0.52, c - c * 0.30); g.stroke();
    g.fillStyle = '#68ff9a'; g.beginPath(); g.arc(c, c, 3.2, 0, Math.PI * 2); g.fill();
  }, null, true, 128);

  texCache = { gloveBump, gloveRough, sleeveBump, sleeveRough, watchDial };
  return texCache;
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

/** Pure left-hand reload phase weights (unit-testable): gripWeight (0=gripL, 1=free) and stage info. */
export function evalReloadLeftPhase(t, chambered, keys) {
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const sm = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
  if (t <= 0 || t >= 1) return { free: 0, stage: 'grip', u: 0 };
  if (t < keys.magOut) {
    const u = sm(t / Math.max(1e-4, keys.magOut));
    return { free: u, stage: 'release', u };
  }
  if (t < keys.magBack) {
    const u = sm((t - keys.magOut) / Math.max(1e-4, keys.magBack - keys.magOut));
    return { free: 1, stage: 'belt', u };
  }
  if (t < keys.magIn) {
    const u = sm((t - keys.magBack) / Math.max(1e-4, keys.magIn - keys.magBack));
    return { free: 1, stage: 'insert', u };
  }
  if (!chambered && t < keys.slide) {
    const u = sm((t - keys.magIn) / Math.max(1e-4, keys.slide - keys.magIn));
    return { free: 1, stage: 'rack', u };
  }
  const startReturn = chambered ? keys.magIn : keys.slide;
  const u = sm((t - startReturn) / Math.max(1e-4, 1 - startReturn));
  return { free: 1 - u, stage: 'return', u };
}

let gloveMat, sleeveMat, knuckleMat, strapMat, watchCaseMat, watchDialMat;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const v3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);

function ensureMats() {
  if (gloveMat) return;
  const tx = getArmTextures(), T = ARMS_CFG.tex;
  gloveMat = new THREE.MeshStandardMaterial({
    ...ARMS_CFG.glove,
    ...(tx.gloveBump ? { bumpMap: tx.gloveBump, bumpScale: T.gloveBump, roughnessMap: tx.gloveRough } : {}),
  });
  sleeveMat = new THREE.MeshStandardMaterial({
    ...ARMS_CFG.sleeve,
    ...(tx.sleeveBump ? { bumpMap: tx.sleeveBump, bumpScale: T.sleeveBump, roughnessMap: tx.sleeveRough } : {}),
  });
  knuckleMat = new THREE.MeshStandardMaterial(ARMS_CFG.knuckle);
  strapMat = new THREE.MeshStandardMaterial({
    ...ARMS_CFG.strap,
    ...(tx.sleeveBump ? { bumpMap: tx.sleeveBump, bumpScale: T.sleeveBump * 0.8 } : {}),
  });
  watchCaseMat = new THREE.MeshStandardMaterial(ARMS_CFG.watchCase);
  watchDialMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.25, metalness: 0.1,
    ...(tx.watchDial ? { map: tx.watchDial, emissive: 0xffffff, emissiveMap: tx.watchDial, emissiveIntensity: 0.35 } : {}),
  });
}

function capsule(a, b, r) {
  _d.subVectors(b, a); const len = _d.length();
  const g = new THREE.CapsuleGeometry(r, Math.max(1e-4, len), 3, 8);
  _q.setFromUnitVectors(UP, _d.normalize());
  g.applyMatrix4(_m.compose(_a.addVectors(a, b).multiplyScalar(0.5), _q, _b.set(1, 1, 1)));
  return g;
}

/** Anatomical finger chain: thicker proximal phalanx, subtle knuckle joint bulges, slimmer fingertip. */
function fingerChain(points, r, isThumb = false) {
  const out = [], sc = ARMS_CFG.finger.scale, ks = ARMS_CFG.finger.knuckleScale;
  for (let i = 0; i < points.length - 1; i++) {
    const segR = isThumb ? r * Math.pow(0.93, i) : r * (sc[Math.min(i, sc.length - 1)] ?? 0.85);
    out.push(capsule(points[i], points[i + 1], segR));
    if (i > 0) out.push(new THREE.SphereGeometry(segR * ks, 8, 6).translate(points[i].x, points[i].y, points[i].z));
  }
  return out;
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
    out.push(...fingerChain(pts, f.r * (k < 0.85 ? 0.92 : 1)));
  }
  return out;
}

function boxGeo(p, size, radius = 0.012) {
  const g = new RoundedBoxGeometry(size[0], size[1], size[2], 3, radius);
  const e = new THREE.Euler(p.pitch * D2R, p.yaw * D2R, p.roll * D2R, 'YXZ');
  g.applyMatrix4(_m.compose(v3(p.pos), _q.setFromEuler(e), _b.set(1, 1, 1)));
  return g;
}
const nonIdx = (g) => (g.index ? g.toNonIndexed() : g);

/** Articulated 3-segment right index finger hierarchy (in grip space G, local −Z along finger). */
function buildIndexFinger() {
  const c = ARMS_CFG.indexFinger;
  const makeSeg = (len, r) => {
    const g = new THREE.CapsuleGeometry(r, Math.max(1e-4, len - r), 3, 8);
    g.rotateX(Math.PI / 2); g.translate(0, 0, -len * 0.5);
    const k = new THREE.SphereGeometry(r * 1.07, 8, 6);
    const m = new THREE.Mesh(mergeGeometries([nonIdx(g), nonIdx(k)]), gloveMat);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const root = new THREE.Group(); root.name = 'indexFinger';
  root.position.set(...c.base);
  const mcp = new THREE.Group(); mcp.rotation.order = 'YXZ'; mcp.add(makeSeg(c.len[0], c.r[0]));
  const pip = new THREE.Group(); pip.rotation.order = 'YXZ'; pip.position.set(0, 0, -c.len[0]); pip.add(makeSeg(c.len[1], c.r[1]));
  const dip = new THREE.Group(); dip.rotation.order = 'YXZ'; dip.position.set(0, 0, -c.len[1]); dip.add(makeSeg(c.len[2], c.r[2]));
  pip.add(dip); mcp.add(pip); root.add(mcp);
  return { root, mcp, pip, dip };
}

/** Builds one gloved hand + molded knuckle guard in grip space. */
function buildHand(side) {
  const h = ARMS_CFG[side], sx = side === 'right' ? 1 : -1;
  const [w, t, l] = ARMS_CFG.palm;
  const geos = [boxGeo(h.palm, [t, w, l], 0.012), ...wrapFingers(h, sx)];
  geos.push(...fingerChain(h.thumb.map(v3), ARMS_CFG.thumbR, true));
  geos.push(capsule(v3(h.thenar.pts[0]), v3(h.thenar.pts[1]), h.thenar.r));
  geos.push(new THREE.SphereGeometry(0.034, 14, 10).translate(...h.wrist));

  const group = new THREE.Group(); group.name = `hand_${side}`;
  const glove = new THREE.Mesh(mergeGeometries(geos.map(nonIdx)), gloveMat);
  glove.castShadow = glove.receiveShadow = true;
  group.add(glove);

  // Molded carbon/polymer hard knuckle guard across dorsal knuckle ridge
  const k = h.knuckle;
  const guardMesh = new THREE.Mesh(boxGeo(k, k.size, 0.003), knuckleMat);
  guardMesh.name = `knuckleGuard_${side}`;
  guardMesh.castShadow = guardMesh.receiveShadow = true;
  group.add(guardMesh);

  let indexFinger = null;
  if (side === 'right') {
    indexFinger = buildIndexFinger();
    group.add(indexFinger.root);
  }
  const wrist = new THREE.Object3D(); wrist.position.set(...h.wrist); group.add(wrist);
  return { mesh: group, wrist, indexFinger };
}

/** Forearm (glove gauntlet + velcro wrist cuff strap + tactical wristwatch on left + ripstop sleeve) along +Y. */
function buildForearm(side) {
  const c = ARMS_CFG, L = c.foreLen, [re, rw] = c.foreR, cuff = c.gloveCuff;
  const rAt = (y) => rw + (re - rw) * (y / L);
  const glove = new THREE.LatheGeometry([[0, -0.012], [rw * 1.04, -0.004], [rAt(cuff) * 1.02, cuff + 0.01], [0, cuff + 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const sleeve = new THREE.LatheGeometry([[0, cuff], [c.sleeveR * 1.06, cuff], [c.sleeveR * 1.06, cuff + 0.018], [c.sleeveR, cuff + 0.026], [c.sleeveR * 1.1, L], [0, L + 0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const g = new THREE.Group();
  const m1 = new THREE.Mesh(glove, gloveMat), m2 = new THREE.Mesh(sleeve, sleeveMat);
  for (const m of [m1, m2]) { m.castShadow = m.receiveShadow = true; g.add(m); }

  // Velcro wrist strap / cuff band wrapping around the wrist seam (hides spherical joint transition)
  const band = new THREE.CylinderGeometry(rw * 1.14, rw * 1.16, 0.024, 18, 1);
  band.translate(0, 0.008, 0);
  const tab = new THREE.BoxGeometry(0.016, 0.016, 0.008);
  tab.translate(0, 0.008, -(rw * 1.16));
  const strap = new THREE.Mesh(mergeGeometries([nonIdx(band), nonIdx(tab)]), strapMat);
  strap.name = `wristStrap_${side}`; strap.castShadow = strap.receiveShadow = true;
  g.add(strap);

  // Low-profile matte-black tactical wristwatch on the left forearm just above the glove wrist strap
  if (side === 'left') {
    const W = c.watch, rW = rAt(W.y);
    const watch = new THREE.Group(); watch.name = 'tacticalWatch';
    watch.position.set(0, W.y, 0);
    watch.rotation.y = W.angleDeg * D2R;
    const wBand = new THREE.Mesh(new THREE.CylinderGeometry(rW + 0.0024, rW + 0.0024, W.bandH, 18), strapMat);
    const wCase = new THREE.Mesh(new THREE.CylinderGeometry(W.caseR, W.caseR * 1.06, W.caseH, 18), watchCaseMat);
    wCase.rotation.x = Math.PI / 2; wCase.position.set(0, 0, -(rW + W.caseH * 0.32));
    const wDial = new THREE.Mesh(new THREE.CircleGeometry(W.dialR, 18), watchDialMat);
    wDial.rotation.y = Math.PI; wDial.position.set(0, 0, -(rW + W.caseH * 0.84));
    for (const o of [wBand, wCase, wDial]) { o.castShadow = o.receiveShadow = true; watch.add(o); }
    g.add(watch);
  }
  return g;
}

function buildUpper() {
  const c = ARMS_CFG, [r0, r1] = c.upperR;
  const geo = new THREE.LatheGeometry([[0, -0.03], [r0 * 0.9, -0.02], [r0, 0.02], [r1, c.upperLen - 0.02], [0, c.upperLen + 0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const m = new THREE.Mesh(geo, sleeveMat); m.castShadow = m.receiveShadow = true;
  return m;
}

/** Arms rig: right hand attaches to gripR; left hand uses a torso-space pivot blending gripL ↔ reload choreography. */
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

  // Zero-allocation scratch objects for per-frame IK, index finger, reload choreography, and recoil absorption
  const pole = new THREE.Vector3(), n = new THREE.Vector3(), tmp = new THREE.Vector3();
  const basisX = new THREE.Vector3(), basisZ = new THREE.Vector3(), basisM = new THREE.Matrix4();
  const gripPos = new THREE.Vector3(), gripQuat = new THREE.Quaternion(), parentInvQ = new THREE.Quaternion();
  const freePos = new THREE.Vector3(), freeQuat = new THREE.Quaternion();
  const beltPos = new THREE.Vector3(), beltQuat = new THREE.Quaternion();
  const magPos = new THREE.Vector3(), magQuat = new THREE.Quaternion();
  const rackPos = new THREE.Vector3(), rackQuat = new THREE.Quaternion();
  const relE = new THREE.Euler(0, 0, 0, 'YXZ');
  const idxPose = { mcp: [0, 0, 0], pip: [0, 0, 0], dip: [0, 0, 0] };
  const poleOut = { x: 0, y: 0, z: 0 };
  const indexFinger = arms.right.hand.indexFinger;

  function place(obj, from, to, len, refFwd) {
    tmp.subVectors(to, from); const l = tmp.length();
    if (l < 1e-5) return;
    tmp.divideScalar(l);
    // Twist-stable orthonormal basis (prevents wristwatch / velcro strap from spinning around the forearm)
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
    // Reference vector pointing outward-up from elbow keeps wrist watch facing the camera cleanly
    place(a.upper, a.elbow, S, L1, pole);
    place(a.fore, W, a.elbow, L2, pole);
  }

  function updateLeftHand(reload) {
    // Convert pistol.sockets.gripL world transform into parent (viewmodel) local space
    pistol.sockets.gripL.getWorldPosition(gripPos);
    parent.worldToLocal(gripPos);
    parent.getWorldQuaternion(parentInvQ).invert();
    pistol.sockets.gripL.getWorldQuaternion(gripQuat).premultiply(parentInvQ);

    if (!reload || !reload.active) {
      leftPivot.position.copy(gripPos);
      leftPivot.quaternion.copy(gripQuat);
      return;
    }

    const R = ARMS_CFG.reload;
    const phase = evalReloadLeftPhase(reload.t, reload.chambered, reload.keys);
    beltPos.set(R.beltPos[0], R.beltPos[1], R.beltPos[2]);
    relE.set(R.beltRot[0], R.beltRot[1], R.beltRot[2], 'YXZ');
    beltQuat.setFromEuler(relE);

    // Sync rising left hand directly to the magazine baseplate in parent space during insertion
    pistol.parts.magazine.getWorldPosition(magPos);
    parent.worldToLocal(magPos);
    pistol.parts.magazine.getWorldQuaternion(magQuat).premultiply(parentInvQ);
    tmp.set(R.magHandOffset[0], R.magHandOffset[1], R.magHandOffset[2]).applyQuaternion(magQuat);
    magPos.add(tmp);
    relE.set(R.magHandRot[0], R.magHandRot[1], R.magHandRot[2], 'YXZ');
    magQuat.multiply(freeQuat.setFromEuler(relE));

    if (phase.stage === 'release') {
      freePos.lerpVectors(gripPos, beltPos, phase.u * 0.25);
      freeQuat.slerpQuaternions(gripQuat, beltQuat, phase.u * 0.25);
    } else if (phase.stage === 'belt') {
      const drop = Math.min(1, phase.u * 1.45);
      freePos.lerpVectors(gripPos, beltPos, 0.25 + 0.75 * drop);
      freeQuat.slerpQuaternions(gripQuat, beltQuat, 0.25 + 0.75 * drop);
    } else if (phase.stage === 'insert') {
      freePos.lerpVectors(beltPos, magPos, Math.min(1, phase.u * 1.2));
      freeQuat.slerpQuaternions(beltQuat, magQuat, Math.min(1, phase.u * 1.2));
    } else if (phase.stage === 'rack') {
      // Empty reload: left hand sweeps up to tap/rack the slide release
      tmp.set(R.slideRackPos[0], R.slideRackPos[1], R.slideRackPos[2]);
      pistol.root.localToWorld(tmp); parent.worldToLocal(tmp);
      rackPos.copy(tmp);
      pistol.root.getWorldQuaternion(rackQuat).premultiply(parentInvQ);
      relE.set(R.slideRackRot[0], R.slideRackRot[1], R.slideRackRot[2], 'YXZ');
      rackQuat.multiply(freeQuat.setFromEuler(relE));
      freePos.lerpVectors(magPos, rackPos, phase.u);
      freeQuat.slerpQuaternions(magQuat, rackQuat, phase.u);
    } else {
      // Return smoothly back to gripL from rack (empty) or mag seat (tactical)
      if (!reload.chambered) {
        tmp.set(R.slideRackPos[0], R.slideRackPos[1], R.slideRackPos[2]);
        pistol.root.localToWorld(tmp); parent.worldToLocal(tmp);
        freePos.copy(tmp);
        pistol.root.getWorldQuaternion(freeQuat).premultiply(parentInvQ);
        relE.set(R.slideRackRot[0], R.slideRackRot[1], R.slideRackRot[2], 'YXZ');
        freeQuat.multiply(rackQuat.setFromEuler(relE));
      } else {
        freePos.copy(magPos);
        freeQuat.copy(magQuat);
      }
    }

    leftPivot.position.lerpVectors(gripPos, freePos, phase.free);
    leftPivot.quaternion.slerpQuaternions(gripQuat, freeQuat, phase.free);
  }

  return {
    arms,
    indexFinger,
    leftPivot,
    update(recoilZ = 0, recoilPitch = 0, state = null) {
      // 1. Articulated right index finger: curl on trigger pull vs straight trigger discipline
      const trig = state ? state.trig : 0;
      const straight = state ? state.indexStraight : 0;
      computeIndexPose(trig, straight, ARMS_CFG.indexFinger, idxPose);
      indexFinger.mcp.rotation.set(idxPose.mcp[0], idxPose.mcp[1], idxPose.mcp[2]);
      indexFinger.pip.rotation.set(idxPose.pip[0], idxPose.pip[1], idxPose.pip[2]);
      indexFinger.dip.rotation.set(idxPose.dip[0], idxPose.dip[1], idxPose.dip[2]);

      // 2. Subtle wrist recoil compliance (clamped tightly so fingers stay seated on the grip)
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

      // 3. Left-hand reload choreography + 2-bone IK solve with elbow recoil absorption
      updateLeftHand(state ? state.reload : null);
      leftPivot.updateMatrixWorld(true);
      solve(arms.right, recoilZ, recoilPitch);
      solve(arms.left, leftOnGrip ? recoilZ : 0, leftOnGrip ? recoilPitch : 0);
    },
  };
}
