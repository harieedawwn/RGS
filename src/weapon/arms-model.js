// Procedural gloved hands (posed on the pistol's grip sockets) + sleeved arms solved with analytic 2-bone IK (feel.md#arms).
// Hand coordinates are in the grip frame G: x right, y up along the grip, z back (perpendicular to the grip).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const ARMS_CFG = {
  glove: { color: 0x2a2b2d, roughness: 0.9, metalness: 0 },
  sleeve: { color: 0x3a3d40, roughness: 0.95, metalness: 0 },
  shoulderR: [0.19, -0.05, 0.03], shoulderL: [-0.19, -0.05, 0.03],
  upperLen: 0.29, foreLen: 0.27, pole: [1.0, -1.3, 0.25],
  foreR: [0.042, 0.034], gloveCuff: 0.12, sleeveR: 0.05, upperR: [0.056, 0.06],
  palm: [0.085, 0.03, 0.09], finger: { r: 0.0095, len: [0.045, 0.028, 0.022] }, thumbR: 0.0108,
  grip: { hx: 0.0155, hz: 0.0285, rc: 0.004 },
  // right hand: palm on the right side, 3 fingers wrap the front strap, index on the trigger, thumb forward on the left
  right: {
    palm: { pos: [0.034, -0.046, 0.036], yaw: 22, pitch: 0, roll: 0 }, wrist: [0.045, -0.05, 0.088],
    wrap: { gap: 0.0015, z0: 0.004, levels: [[-0.039, 1], [-0.0595, 0.96], [-0.079, 0.8]] },
    index: [[0.027, -0.018, 0.0], [0.0225, -0.002, -0.044], [0.0105, 0.003, -0.058], [-0.004, 0.003, -0.057]],
    thenar: { pts: [[0.038, -0.045, 0.07], [0.002, -0.012, 0.046]], r: 0.022 },     // thumb base fills the backstrap
    thumb: [[0.0, -0.006, 0.044], [-0.022, 0.004, 0.024], [-0.0275, 0.012, -0.006], [-0.0275, 0.016, -0.036]],
  },
  // left (support) hand: palm on the left side over the right fingertips, fingers wrap over the right fingers, thumb under the right thumb
  left: {
    palm: { pos: [-0.051, -0.06, 0.03], yaw: -18, pitch: -14, roll: 0 }, wrist: [-0.062, -0.075, 0.08],
    wrap: { gap: 0.0005, ax: 0.0405, az: 0.0575, rc: 0.019, z0: -0.006, levels: [[-0.039, 1], [-0.059, 1.04], [-0.078, 0.98], [-0.096, 0.8]] },
    thenar: { pts: [[-0.06, -0.068, 0.07], [-0.03, -0.03, 0.04]], r: 0.022 },
    thumb: [[-0.034, -0.026, 0.036], [-0.036, -0.010, 0.004], [-0.0295, -0.004, -0.03], [-0.027, 0.0, -0.058]],
  },
};

let gloveMat, sleeveMat;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const v3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);

function capsule(a, b, r) {
  _d.subVectors(b, a); const len = _d.length();
  const g = new THREE.CapsuleGeometry(r, Math.max(1e-4, len), 3, 8);
  _q.setFromUnitVectors(UP, _d.normalize());
  g.applyMatrix4(_m.compose(_a.addVectors(a, b).multiplyScalar(0.5), _q, _b.set(1, 1, 1)));
  return g;
}
function chain(points, r, taper = 0.92) { const out = []; for (let i = 0; i < points.length - 1; i++) out.push(capsule(points[i], points[i + 1], r * Math.pow(taper, i))); return out; }

/** Point at arc length s on a rounded rectangle (half extents ax, az, corner rc) in the xz plane, starting on side `sx` at z0 heading −z. */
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
    pts.unshift(pts[0].clone().add(new THREE.Vector3(sx * 0.004, 0, 0.012)));   // knuckle buried in the palm
    out.push(...chain(pts, f.r * (k < 0.85 ? 0.9 : 1)));
  }
  return out;
}
function palmGeo(p) {
  const [w, t, l] = ARMS_CFG.palm, g = new RoundedBoxGeometry(t, w, l, 3, 0.012);
  const e = new THREE.Euler(THREE.MathUtils.degToRad(p.pitch), THREE.MathUtils.degToRad(p.yaw), THREE.MathUtils.degToRad(p.roll), 'YXZ');
  g.applyMatrix4(_m.compose(v3(p.pos), _q.setFromEuler(e), _b.set(1, 1, 1)));
  return g;
}
const nonIdx = (g) => (g.index ? g.toNonIndexed() : g);

/** Builds one gloved hand in grip space. Returns { mesh, wrist (Object3D anchor) }. */
function buildHand(side) {
  const h = ARMS_CFG[side], sx = side === 'right' ? 1 : -1, geos = [palmGeo(h.palm), ...wrapFingers(h, sx)];
  geos.push(...chain(h.thumb.map(v3), ARMS_CFG.thumbR, 0.94));
  if (h.index) geos.push(...chain(h.index.map(v3), ARMS_CFG.finger.r));
  geos.push(capsule(v3(h.thenar.pts[0]), v3(h.thenar.pts[1]), h.thenar.r));
  geos.push(new THREE.SphereGeometry(0.036, 14, 10).translate(...h.wrist));   // wrist / glove cuff joint
  const mesh = new THREE.Mesh(mergeGeometries(geos.map(nonIdx)), gloveMat);
  mesh.castShadow = mesh.receiveShadow = true;
  const wrist = new THREE.Object3D(); wrist.position.set(...h.wrist); mesh.add(wrist);
  return { mesh, wrist };
}

/** Forearm (glove gauntlet → cuff ring → sleeve) along +Y from wrist (0) to elbow (foreLen). */
function buildForearm() {
  const c = ARMS_CFG, L = c.foreLen, [re, rw] = c.foreR, cuff = c.gloveCuff;
  const rAt = (y) => rw + (re - rw) * (y / L);
  const glove = new THREE.LatheGeometry([[0, -0.01], [rw, 0], [rAt(cuff) * 1.02, cuff + 0.01], [0, cuff + 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const sleeve = new THREE.LatheGeometry([[0, cuff], [c.sleeveR * 1.06, cuff], [c.sleeveR * 1.06, cuff + 0.018], [c.sleeveR, cuff + 0.026], [c.sleeveR * 1.1, L], [0, L + 0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const g = new THREE.Group();
  const m1 = new THREE.Mesh(glove, gloveMat), m2 = new THREE.Mesh(sleeve, sleeveMat);
  for (const m of [m1, m2]) { m.castShadow = m.receiveShadow = true; g.add(m); }
  return g;
}
function buildUpper() {
  const c = ARMS_CFG, [r0, r1] = c.upperR;
  const geo = new THREE.LatheGeometry([[0, -0.03], [r0 * 0.9, -0.02], [r0, 0.02], [r1, c.upperLen - 0.02], [0, c.upperLen + 0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const m = new THREE.Mesh(geo, sleeveMat); m.castShadow = m.receiveShadow = true;
  return m;
}

/** Arms rig. Hands are parented to the pistol sockets; arms live in `parent` space and are solved by update(). */
export function buildArms(pistol, parent) {
  gloveMat ||= new THREE.MeshStandardMaterial(ARMS_CFG.glove);
  sleeveMat ||= new THREE.MeshStandardMaterial(ARMS_CFG.sleeve);
  const arms = {};
  for (const side of ['right', 'left']) {
    const hand = buildHand(side);
    pistol.sockets[side === 'right' ? 'gripR' : 'gripL'].add(hand.mesh);
    const fore = buildForearm(), upper = buildUpper();
    parent.add(fore, upper);
    arms[side] = { hand, fore, upper, shoulder: v3(side === 'right' ? ARMS_CFG.shoulderR : ARMS_CFG.shoulderL), sx: side === 'right' ? 1 : -1, elbow: new THREE.Vector3(), wrist: new THREE.Vector3() };
  }
  const pole = new THREE.Vector3(), n = new THREE.Vector3(), tmp = new THREE.Vector3();
  function solve(a) {
    const c = ARMS_CFG, L1 = c.upperLen, L2 = c.foreLen, S = a.shoulder, W = a.wrist;
    a.hand.wrist.getWorldPosition(W); parent.worldToLocal(W);
    n.subVectors(W, S); let d = n.length(); n.divideScalar(d || 1);
    d = Math.min(Math.max(d, Math.abs(L1 - L2) + 1e-3), (L1 + L2) * 0.999);
    const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    pole.set(c.pole[0] * a.sx, c.pole[1], c.pole[2]); pole.addScaledVector(n, -pole.dot(n)).normalize();
    a.elbow.copy(S).addScaledVector(n, x).addScaledVector(pole, h);
    place(a.upper, a.elbow, S, L1);
    place(a.fore, W, a.elbow, L2);
  }
  function place(obj, from, to, len) {
    tmp.subVectors(to, from); const l = tmp.length();
    obj.position.copy(from); obj.quaternion.setFromUnitVectors(UP, tmp.divideScalar(l || 1));
    obj.scale.set(1, l / len, 1);
  }
  return { arms, update() { solve(arms.right); solve(arms.left); } };
}
