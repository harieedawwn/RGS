// Procedural polymer striker pistol (docs/spec/feel.md#pistol). Gun space: origin = grip web, −Z forward, +Y up, +X right.
// Profiles are drawn as side views in (u = forward, v = up) and extruded across X.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PISTOL_CFG = {
  bevel: 0.0015, bevelSegments: 3, curveSegments: 4,
  gripAngle: 18, frameW: 0.028, slideW: 0.026, guardW: 0.016,
  mat: {
    polymer: { color: 0x1b1c1e, roughness: 0.72, metalness: 0 },
    slide: { color: 0x232527, roughness: 0.45, metalness: 0.6 },
    barrel: { color: 0x6b6a66, roughness: 0.35, metalness: 0.9 },
    dot: { color: 0xf2f0ea, emissive: 0xf2f0ea, emissiveIntensity: 0.15, roughness: 0.5 },
    bore: { color: 0x050505, roughness: 1 },
  },
  frame: [[-0.022, 0.006], [0.150, 0.006], [0.150, -0.012], [0.128, -0.012], [0.128, -0.0092], [0.122, -0.0092], [0.122, -0.012],
    [0.113, -0.012], [0.113, -0.0092], [0.107, -0.0092], [0.107, -0.012], [0.098, -0.012], [0.098, -0.0092], [0.092, -0.0092],
    [0.092, -0.012], [0.0396, -0.012], [0.0114, -0.100], [-0.0466, -0.100], [-0.018, -0.012], [-0.026, -0.006], [-0.034, 0.000], [-0.031, 0.004]],
  guard: [[0.036, -0.010], [0.087, -0.010], [0.085, -0.033], [0.075, -0.046], [0.024, -0.047]],
  guardHole: [[0.0405, -0.0135], [0.077, -0.0135], [0.075, -0.031], [0.068, -0.0395], [0.0325, -0.0395]],
  slide: [[-0.030, 0.004], [0.156, 0.004], [0.156, 0.030], [0.151, 0.036], [0.075, 0.036], [0.075, 0.021], [0.035, 0.021],
    [0.035, 0.036], [-0.026, 0.036], [-0.030, 0.032]],
  trigger: [[0.057, -0.0125], [0.061, -0.0125], [0.0595, -0.021], [0.0615, -0.030], [0.0575, -0.031], [0.0552, -0.021]],
  magBody: [[-0.012, -0.010], [0.034, -0.010], [0.0135, -0.099], [-0.040, -0.099]],
  magBase: [[-0.050, -0.0985], [0.0135, -0.0985], [0.0145, -0.1065], [-0.051, -0.1065]],
  bore: { v: 0.019, r: 0.0068, from: 0.03, to: 0.157 },
  serrations: { n: 7, u0: -0.0262, pitch: 0.0034, len: 0.0013, v0: 0.009, v1: 0.033 },
  sockets: { muzzle: [0.158, 0.019, 0], port: [0.055, 0.030, 0.013] },
};

const mats = {};
function mat(k) { return mats[k] ||= new THREE.MeshStandardMaterial(PISTOL_CFG.mat[k]); }
const gp = (u, v, x = 0) => new THREE.Vector3(x, v, -u);

/** Side profile → geometry in gun space, `w` wide across X, centred on `x`. */
function extrude(pts, w, { holes = [], x = 0, bevel = PISTOL_CFG.bevel } = {}) {
  const shape = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
  const depth = Math.max(1e-4, w - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8,
    bevelSegments: PISTOL_CFG.bevelSegments, curveSegments: PISTOL_CFG.curveSegments });
  g.translate(0, 0, -depth / 2); g.rotateY(Math.PI / 2); g.translate(x, 0, 0);
  return g;
}
/** Axis-aligned box from gun-space ranges (u0..u1, v0..v1, x0..x1). */
function box(u0, u1, v0, v1, x0, x1) {
  const pts = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  return extrude(pts, x1 - x0, { x: (x0 + x1) / 2, bevel: Math.min(PISTOL_CFG.bevel * 0.5, (x1 - x0) / 4, (v1 - v0) / 4) });
}
const nonIndexed = (g) => (g.index ? g.toNonIndexed() : g);
function mesh(geos, m) {
  const g = Array.isArray(geos) ? mergeGeometries(geos.map(nonIndexed)) : geos;
  g.computeBoundingSphere();
  const o = new THREE.Mesh(g, mat(m)); o.castShadow = true; o.receiveShadow = true;
  return o;
}

export function buildPistol(opts = {}) {
  const c = PISTOL_CFG;
  if (opts.bevelSegments) c.bevelSegments = opts.bevelSegments;
  const root = new THREE.Group(); root.name = 'pistol';
  const part = (name, obj) => { obj.name = name; root.add(obj); return obj; };

  // frame: body + trigger guard ring + slide stop + mag release
  const frame = part('frame', mesh([
    extrude(c.frame, c.frameW),
    extrude(c.guard, c.guardW, { holes: [c.guardHole] }),
    box(0.030, 0.046, 0.0025, 0.0075, -c.frameW / 2 - 0.0022, -c.frameW / 2 + 0.002),  // slide stop lever (part of frame visually)
    box(0.033, 0.0405, -0.020, -0.013, -c.frameW / 2 - 0.0018, -c.frameW / 2 + 0.002), // mag release
  ], 'polymer'));

  // slide: body with ejection-port notch + left port wall + serrations + sights
  const s = c.serrations, sw = c.slideW;
  const slideGeos = [extrude(c.slide, sw), box(0.035, 0.075, 0.021, 0.0355, -sw / 2, -sw / 2 + 0.006)];
  for (let i = 0; i < s.n; i++) { const u = s.u0 + i * s.pitch; slideGeos.push(box(u, u + s.len, s.v0, s.v1, -sw / 2 - 0.0005, sw / 2 + 0.0005)); }
  slideGeos.push(box(-0.024, -0.0155, 0.035, 0.0425, -0.011, -0.0035), box(-0.024, -0.0155, 0.035, 0.0425, 0.0035, 0.011), // rear sight posts
    box(-0.024, -0.0155, 0.035, 0.0385, -0.011, 0.011), box(0.1425, 0.1490, 0.035, 0.0425, -0.0019, 0.0019));            // rear base, front post
  const slide = part('slide', new THREE.Group());
  slide.add(mesh(slideGeos, 'slide'));
  const dotGeo = new THREE.CircleGeometry(0.00135, 12);
  for (const [u, v, x] of [[-0.024, 0.0395, -0.0072], [-0.024, 0.0395, 0.0072], [0.1424, 0.0395, 0]]) {
    const d = new THREE.Mesh(dotGeo, mat('dot')); d.position.copy(gp(u, v, x)).add(new THREE.Vector3(0, 0, 0.0002)); slide.add(d);
  }

  // barrel: tube visible in the port and at the muzzle, plus the chamber hood
  const b = c.bore, len = b.to - b.from;
  const tube = new THREE.CylinderGeometry(b.r, b.r, len, 18, 1); tube.rotateX(Math.PI / 2); tube.translate(0, b.v, -(b.from + len / 2));
  const barrel = part('barrel', mesh([tube, box(0.035, 0.074, 0.019, 0.0335, -0.0078, 0.0078)], 'barrel'));
  const boreDisc = new THREE.Mesh(new THREE.CircleGeometry(b.r * 0.62, 14), mat('bore'));
  boreDisc.position.copy(gp(b.to + 0.0003, b.v)); boreDisc.rotation.y = Math.PI; barrel.add(boreDisc);

  // trigger (own pivot so it can slide back), magazine group (body + base plate), mag release & slide stop as handles
  const trigger = part('trigger', mesh(extrude(c.trigger, 0.0058, { bevel: 0.0008 }), 'polymer'));
  const magazine = part('magazine', new THREE.Group());
  magazine.add(mesh([extrude(c.magBody, 0.021, { bevel: 0.0006 })], 'slide'), mesh(extrude(c.magBase, 0.030), 'polymer'));
  const slideStop = part('slideStop', new THREE.Group());   // animation handle (lever geometry is merged into the frame)
  const magRelease = part('magRelease', new THREE.Group());

  // sockets: hands attach to the grip frame G (x right, y up the grip, z back)
  const a = THREE.MathUtils.degToRad(c.gripAngle);
  const sockets = {};
  for (const n of ['gripR', 'gripL', 'supportThumb', 'muzzle', 'port']) { const o = new THREE.Object3D(); o.name = n; root.add(o); sockets[n] = o; }
  for (const n of ['gripR', 'gripL']) { sockets[n].position.copy(gp(0.0108, -0.012)); sockets[n].rotation.x = -a; }
  sockets.supportThumb.position.copy(gp(0.07, -0.016, -0.026));
  sockets.muzzle.position.copy(gp(...c.sockets.muzzle));
  sockets.port.position.copy(gp(c.sockets.port[0], c.sockets.port[1], c.sockets.port[2]));

  return { root, parts: { frame, slide, barrel, trigger, magazine, slideStop, magRelease }, sockets };
}
