// Procedural polymer striker pistol (docs/spec/feel.md#pistol). Gun space: origin = grip web, −Z forward, +Y up, +X right.
// Profiles are drawn as side views in (u = forward, v = up) and extruded across X; slide top chamfers extrude along Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PISTOL_CFG = {
  bevel: 0.0014, bevelSegments: 2, curveSegments: 4,
  gripAngle: 18, frameW: 0.028, slideW: 0.026, guardW: 0.016,
  tex: {
    size: 256, anisotropy: 4,
    stippleRepeat: [40, 40], stippleBump: 0.0014,
    steelRepeat: [9, 24], slideBump: 0.00075, barrelBump: 0.0005,
  },
  mat: {
    polymer: { color: 0x2a2c31, roughness: 0.74, metalness: 0.04 },
    gripStipple: { color: 0x202226, roughness: 0.86, metalness: 0.02 },
    slide: { color: 0x484d55, roughness: 0.32, metalness: 0.38 },
    backplate: { color: 0x34383f, roughness: 0.44, metalness: 0.30 },
    barrel: { color: 0xaaa8a0, roughness: 0.26, metalness: 0.55 },
    rearDot: { color: 0xe6e3da, emissive: 0xe6e3da, emissiveIntensity: 0.08, roughness: 0.55 },
    frontDot: { color: 0x4dff88, emissive: 0x4dff88, emissiveIntensity: 0.85, roughness: 0.25 },
    sightRim: { color: 0x0b0c0e, roughness: 0.85, metalness: 0.1 },
    bore: { color: 0x050505, roughness: 1 },
  },
  // Frame top lowered slightly to v = 0.0058 so a crisp seam gap separates polymer frame from steel slide (v = 0.0072).
  frame: [[-0.022, 0.0058], [0.150, 0.0058], [0.150, -0.012], [0.128, -0.012], [0.128, -0.0092], [0.122, -0.0092], [0.122, -0.012],
    [0.113, -0.012], [0.113, -0.0092], [0.107, -0.0092], [0.107, -0.012], [0.098, -0.012], [0.098, -0.0092], [0.092, -0.0092],
    [0.092, -0.012], [0.0396, -0.012], [0.0114, -0.100], [-0.0466, -0.100], [-0.018, -0.012], [-0.026, -0.006], [-0.034, 0.000], [-0.031, 0.004]],
  gripPanel: [[-0.015, -0.020], [0.028, -0.020], [0.008, -0.092], [-0.039, -0.092]],
  guard: [[0.036, -0.010], [0.087, -0.010], [0.085, -0.033], [0.075, -0.046], [0.024, -0.047]],
  guardHole: [[0.0405, -0.0135], [0.077, -0.0135], [0.075, -0.031], [0.068, -0.0395], [0.0325, -0.0395]],
  // Slide lower rails + chamfered upper crown (chamfer catches longitudinal light lines straight to sights).
  slideBase: [[-0.030, 0.0072], [0.156, 0.0072], [0.156, 0.0280], [0.075, 0.0280], [0.075, 0.0205], [0.035, 0.0205],
    [0.035, 0.0280], [-0.030, 0.0280]],
  slideChamfer: { vLow: 0.0272, vTop: 0.036, topHalfW: 0.0086, portU0: 0.035, portU1: 0.075, portLeftX: -0.0055, noseTaperU: 0.151 },
  backplate: { u: -0.030, xHalf: 0.0082, v0: 0.011, v1: 0.0302, recess: 0.0012 },
  trigger: [[0.057, -0.0115], [0.0612, -0.0115], [0.0596, -0.0205], [0.0618, -0.0305], [0.0574, -0.0315], [0.0550, -0.021]],
  triggerPivot: [0.059, -0.0115, 0],
  slideStopPivot: [0.046, 0.0038, -0.014],
  magBody: [[-0.012, -0.010], [0.034, -0.010], [0.0135, -0.099], [-0.040, -0.099]],
  magBase: [[-0.050, -0.0985], [0.0135, -0.0985], [0.0145, -0.1065], [-0.051, -0.1065]],
  bore: { v: 0.019, r: 0.0068, from: 0.030, to: 0.157, pivotU: 0.115 },
  serrations: { n: 7, u0: -0.0262, pitch: 0.0034, len: 0.0013, v0: 0.010, v1: 0.0285 },
  sockets: { muzzle: [0.158, 0.019, 0], port: [0.055, 0.030, 0.013] },
};

// Deterministic PRNG for procedural micro-detail maps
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
function makeCanvasTex(draw, repeat) {
  const S = PISTOL_CFG.tex.size;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  draw(cv.getContext('2d'), S);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = PISTOL_CFG.tex.anisotropy;
  // Data maps (bump / roughness) stay in linear space (default NoColorSpace).
  t.needsUpdate = true;
  return t;
}

function getTextures() {
  if (texCache) return texCache;
  if (typeof document === 'undefined') return (texCache = {});
  const T = PISTOL_CFG.tex;

  // 1. Polymer grip stippling (tileable micro-pebbles + fine matte pores)
  const stippleBump = makeCanvasTex((g, S) => {
    const rng = mulberry32(1337);
    g.fillStyle = '#787878';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2400; i++) {
      const x = rng() * S, y = rng() * S, r = 0.9 + rng() * 2.1;
      const hi = rng() > 0.45 ? 165 + ((rng() * 70) | 0) : 45 + ((rng() * 55) | 0);
      g.fillStyle = `rgba(${hi},${hi},${hi},0.55)`;
      for (const ox of [-S, 0, S]) {
        if (x + ox + r < 0 || x + ox - r > S) continue;
        for (const oy of [-S, 0, S]) {
          if (y + oy + r < 0 || y + oy - r > S) continue;
          g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill();
        }
      }
    }
  }, T.stippleRepeat);

  const stippleRough = makeCanvasTex((g, S) => {
    const rng = mulberry32(4242);
    g.fillStyle = '#e0e0e0';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1800; i++) {
      const x = rng() * S, y = rng() * S, r = 1.0 + rng() * 2.2;
      const v = 192 + ((rng() * 60) | 0);
      g.fillStyle = `rgba(${v},${v},${v},0.5)`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }, T.stippleRepeat);

  // 2. Brushed blackened steel (longitudinal grain + edge-sheen roughness bands)
  const steelBump = makeCanvasTex((g, S) => {
    const rng = mulberry32(9001);
    g.fillStyle = '#808080';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1600; i++) {
      const y = rng() * S, x = rng() * S, len = 24 + rng() * 140;
      const v = 88 + ((rng() * 88) | 0);
      g.fillStyle = `rgba(${v},${v},${v},${0.16 + rng() * 0.22})`;
      g.fillRect(x, y, len, 1);
      if (x + len > S) g.fillRect(x - S, y, len, 1);
    }
  }, T.steelRepeat);

  const steelRough = makeCanvasTex((g, S) => {
    const rng = mulberry32(7777);
    // Subtle lower roughness near tile edges/chamfer sheen bands, rougher across flat mid-bands
    const grad = g.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0.0, '#b8b8b8');
    grad.addColorStop(0.18, '#dcdcdc');
    grad.addColorStop(0.5, '#eaeaea');
    grad.addColorStop(0.82, '#dcdcdc');
    grad.addColorStop(1.0, '#b8b8b8');
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1400; i++) {
      const y = rng() * S, x = rng() * S, len = 20 + rng() * 120;
      const v = 172 + ((rng() * 78) | 0);
      g.fillStyle = `rgba(${v},${v},${v},${0.15 + rng() * 0.2})`;
      g.fillRect(x, y, len, 1);
      if (x + len > S) g.fillRect(x - S, y, len, 1);
    }
  }, T.steelRepeat);

  texCache = { stippleBump, stippleRough, steelBump, steelRough };
  return texCache;
}

const mats = {};
function mat(k) {
  if (mats[k]) return mats[k];
  const cfg = { ...PISTOL_CFG.mat[k] };
  const tx = getTextures(), T = PISTOL_CFG.tex;
  if ((k === 'polymer' || k === 'gripStipple') && tx.stippleBump) {
    cfg.bumpMap = tx.stippleBump;
    cfg.bumpScale = k === 'gripStipple' ? T.stippleBump * 1.45 : T.stippleBump * 0.75;
    cfg.roughnessMap = tx.stippleRough;
  } else if ((k === 'slide' || k === 'barrel' || k === 'backplate') && tx.steelBump) {
    cfg.bumpMap = tx.steelBump;
    cfg.bumpScale = k === 'barrel' ? T.barrelBump : T.slideBump;
    cfg.roughnessMap = tx.steelRough;
  }
  return (mats[k] = new THREE.MeshStandardMaterial(cfg));
}
const gp = (u, v, x = 0) => new THREE.Vector3(x, v, -u);

/** Side profile → geometry in gun space, `w` wide across X, centred on `x`. */
function extrude(pts, w, { holes = [], x = 0, bevel = PISTOL_CFG.bevel } = {}) {
  const shape = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
  const depth = Math.max(1e-4, w - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8,
    bevelSegments: PISTOL_CFG.bevelSegments, curveSegments: PISTOL_CFG.curveSegments,
  });
  g.translate(0, 0, -depth / 2); g.rotateY(Math.PI / 2); g.translate(x, 0, 0);
  return g;
}

/** Cross-section profile in (x, v) extruded longitudinally along −Z from u0 to u1 (ideal for chamfered slide crown). */
function extrudeLong(xyPts, u0, u1, bevel = 0.0005) {
  const shape = new THREE.Shape(xyPts.map(([x, v]) => new THREE.Vector2(x, v)));
  const len = Math.max(1e-4, (u1 - u0) - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: len, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.7,
    bevelSegments: 1, curveSegments: 1,
  });
  // ExtrudeGeometry goes 0..+len along +Z; map z=0 → -u1 (front) and z=len → -u0 (rear)
  g.translate(0, 0, -(u1 - bevel));
  return g;
}

/** Axis-aligned box from gun-space ranges (u0..u1, v0..v1, x0..x1). */
function box(u0, u1, v0, v1, x0, x1, bevelScale = 0.5) {
  const pts = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  return extrude(pts, x1 - x0, { x: (x0 + x1) / 2, bevel: Math.min(PISTOL_CFG.bevel * bevelScale, (x1 - x0) / 4, (v1 - v0) / 4) });
}

const nonIndexed = (g) => (g.index ? g.toNonIndexed() : g);
function mesh(geos, m) {
  const g = Array.isArray(geos) ? mergeGeometries(geos.map(nonIndexed)) : geos;
  g.computeBoundingSphere();
  const o = new THREE.Mesh(g, mat(m)); o.castShadow = true; o.receiveShadow = true;
  return o;
}

/** Utility to count total triangles in a pistol hierarchy (useful for budget checks & tests). */
export function countTriangles(root) {
  let tris = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  });
  return Math.round(tris);
}

export function buildPistol(opts = {}) {
  const c = PISTOL_CFG;
  if (opts.bevelSegments) c.bevelSegments = opts.bevelSegments;
  const root = new THREE.Group(); root.name = 'pistol';
  const part = (name, obj) => { obj.name = name; root.add(obj); return obj; };

  // 1. Frame: polymer body + recessed inner steel-guide rail core + trigger guard + mag release + stippled grip panels
  const frame = part('frame', new THREE.Group());
  frame.add(mesh([
    extrude(c.frame, c.frameW),
    extrude(c.guard, c.guardW, { holes: [c.guardHole] }),
    // Inner recessed guide rail under the slide seam (prevents light leak while keeping a crisp shadow seam)
    box(-0.021, 0.148, 0.0052, 0.0078, -0.0102, 0.0102, 0.15),
    // Mag release button on left side
    box(0.033, 0.0405, -0.020, -0.013, -c.frameW / 2 - 0.0018, -c.frameW / 2 + 0.002),
  ], 'polymer'));
  // Subtle raised stippled grip side panels + backstrap grip texture
  const gpX = c.frameW / 2;
  frame.add(mesh([
    extrude(c.gripPanel, 0.002, { x: gpX - 0.0004, bevel: 0.0004 }),
    extrude(c.gripPanel, 0.002, { x: -gpX + 0.0004, bevel: 0.0004 }),
  ], 'gripStipple'));

  // 2. Slide: lower rails + angled top chamfer crown (catches dual specular lines) + serrations + recessed backplate + sights
  const s = c.serrations, sw = c.slideW, ch = c.slideChamfer, hw = sw / 2;
  const fullCrown = [[-hw, ch.vLow], [hw, ch.vLow], [ch.topHalfW, ch.vTop], [-ch.topHalfW, ch.vTop]];
  const portLeftCrown = [[-hw, ch.vLow], [ch.portLeftX, ch.vLow], [ch.portLeftX, ch.vTop], [-ch.topHalfW, ch.vTop]];
  const slideGeos = [
    extrude(c.slideBase, sw, { bevel: 0.0009 }),
    // Chamfered top crown: rear section, left bridge past ejection port, and front section
    extrudeLong(fullCrown, -0.030, ch.portU0, 0.0005),
    extrudeLong(portLeftCrown, ch.portU0, ch.portU1, 0.0004),
    extrudeLong(fullCrown, ch.portU1, ch.noseTaperU, 0.0005),
    // Nose bevel cap
    extrudeLong([[-hw * 0.92, ch.vLow + 0.001], [hw * 0.92, ch.vLow + 0.001], [ch.topHalfW * 0.9, ch.vTop - 0.0012], [-ch.topHalfW * 0.9, ch.vTop - 0.0012]], ch.noseTaperU - 0.0005, 0.156, 0.0006),
    // Left port interior wall
    box(ch.portU0, ch.portU1, 0.0205, ch.vLow + 0.001, -hw, ch.portLeftX, 0.25),
    // Subtle extractor bar detail on right side behind port
    box(0.012, 0.0345, 0.0225, 0.0268, hw - 0.0015, hw + 0.0004, 0.2),
  ];
  for (let i = 0; i < s.n; i++) {
    const u = s.u0 + i * s.pitch;
    slideGeos.push(box(u, u + s.len, s.v0, s.v1, -hw - 0.0005, hw + 0.0005, 0.25));
  }
  // Iron sight housings (crisp rear U-notch ears + sharp front blade)
  slideGeos.push(
    box(-0.024, -0.0155, 0.0352, 0.0432, -0.0108, -0.0033, 0.25),
    box(-0.024, -0.0155, 0.0352, 0.0432, 0.0033, 0.0108, 0.25),
    box(-0.024, -0.0155, 0.0350, 0.0384, -0.0108, 0.0108, 0.25),
    box(0.1422, 0.1494, 0.0352, 0.0434, -0.0021, 0.0021, 0.2),
  );
  const slide = part('slide', new THREE.Group());
  slide.add(mesh(slideGeos, 'slide'));

  // Recessed rear slide backplate (faces player 99% of the time): dark surround + inset machined cover + horizontal ribs
  const bp = c.backplate;
  const bpGeos = [
    // Slightly inset machined backplate body
    box(bp.u - 0.0005, bp.u + 0.0009, bp.v0, bp.v1, -bp.xHalf, bp.xHalf, 0.2),
    // Twin horizontal grip/machining ribs on the backplate
    box(bp.u - 0.0009, bp.u - 0.0003, bp.v0 + 0.004, bp.v0 + 0.006, -bp.xHalf + 0.0015, bp.xHalf - 0.0015, 0.15),
    box(bp.u - 0.0009, bp.u - 0.0003, bp.v0 + 0.010, bp.v0 + 0.012, -bp.xHalf + 0.0015, bp.xHalf - 0.0015, 0.15),
  ];
  slide.add(mesh(bpGeos, 'backplate'));
  // Dark recessed border frame framing the backplate
  const bpRim = mesh([
    box(bp.u - 0.0002, bp.u + 0.0006, bp.v1, bp.v1 + 0.0014, -bp.xHalf - 0.001, bp.xHalf + 0.001, 0.1),
    box(bp.u - 0.0002, bp.u + 0.0006, bp.v0 - 0.0014, bp.v0, -bp.xHalf - 0.001, bp.xHalf + 0.001, 0.1),
    box(bp.u - 0.0002, bp.u + 0.0006, bp.v0, bp.v1, -bp.xHalf - 0.0012, -bp.xHalf, 0.1),
    box(bp.u - 0.0002, bp.u + 0.0006, bp.v0, bp.v1, bp.xHalf, bp.xHalf + 0.0012, 0.1),
  ], 'sightRim');
  slide.add(bpRim);

  // Sight dots: muted off-white rear dots + vivid tritium/fiber-optic green front dot with dark contrast border
  const rearDotGeo = new THREE.CircleGeometry(0.00125, 12);
  for (const x of [-0.0070, 0.0070]) {
    const d = new THREE.Mesh(rearDotGeo, mat('rearDot'));
    d.position.copy(gp(-0.024, 0.0398, x)).add(new THREE.Vector3(0, 0, 0.00025));
    slide.add(d);
  }
  const frontRim = new THREE.Mesh(new THREE.CircleGeometry(0.00168, 14), mat('sightRim'));
  frontRim.position.copy(gp(0.1422, 0.0399, 0)).add(new THREE.Vector3(0, 0, 0.00022));
  const frontDot = new THREE.Mesh(new THREE.CircleGeometry(0.00122, 14), mat('frontDot'));
  frontDot.position.copy(gp(0.1422, 0.0399, 0)).add(new THREE.Vector3(0, 0, 0.00038));
  slide.add(frontRim, frontDot);

  // 3. Browning tilt-barrel: pivoted at bore.pivotU so rotating +X tilts muzzle UP and drops chamber hood −2.5mm
  const b = c.bore, bLen = b.to - b.from;
  const barrel = part('barrel', new THREE.Group());
  const bPivot = gp(b.pivotU, b.v, 0);
  barrel.position.copy(bPivot);
  const tube = new THREE.CylinderGeometry(b.r, b.r, bLen, 16, 1);
  tube.rotateX(Math.PI / 2);
  tube.translate(0, b.v - bPivot.y, -(b.from + bLen / 2) - bPivot.z);
  const hood = box(0.035, 0.074, 0.0188, 0.0342, -0.0076, 0.0076, 0.35);
  hood.translate(-bPivot.x, -bPivot.y, -bPivot.z);
  barrel.add(mesh([tube, hood], 'barrel'));
  const boreDisc = new THREE.Mesh(new THREE.CircleGeometry(b.r * 0.62, 12), mat('bore'));
  boreDisc.position.set(0, 0, -(b.to + 0.0003) - bPivot.z);
  boreDisc.rotation.y = Math.PI;
  barrel.add(boreDisc);

  // 4. Pivoting trigger: Group centered on upper trigger pin so rotation.x swings the shoe rearward
  const trigger = part('trigger', new THREE.Group());
  const tPivot = gp(...c.triggerPivot);
  trigger.position.copy(tPivot);
  const trigGeo = extrude(c.trigger, 0.0058, { bevel: 0.0007 });
  trigGeo.translate(-tPivot.x, -tPivot.y, -tPivot.z);
  trigger.add(mesh(trigGeo, 'polymer'));

  // 5. Detached animated slide stop lever on the left side of the frame (pivots at forward pin; rotates up on lock)
  const slideStop = part('slideStop', new THREE.Group());
  const ssPivot = gp(c.slideStopPivot[0], c.slideStopPivot[1], c.slideStopPivot[2]);
  slideStop.position.copy(ssPivot);
  const ssArm = box(0.0285, 0.0475, 0.0022, 0.0068, -c.frameW / 2 - 0.0018, -c.frameW / 2 + 0.0014, 0.25);
  const ssTab = box(0.0280, 0.0365, 0.0038, 0.0074, -c.frameW / 2 - 0.0034, -c.frameW / 2 - 0.0008, 0.25);
  ssArm.translate(-ssPivot.x, -ssPivot.y, -ssPivot.z);
  ssTab.translate(-ssPivot.x, -ssPivot.y, -ssPivot.z);
  slideStop.add(mesh([ssArm, ssTab], 'slide'));

  // 6. Magazine group (body + base plate) + mag release handle
  const magazine = part('magazine', new THREE.Group());
  magazine.add(mesh([extrude(c.magBody, 0.021, { bevel: 0.0006 })], 'slide'), mesh(extrude(c.magBase, 0.030), 'polymer'));
  const magRelease = part('magRelease', new THREE.Group());

  // 7. Sockets: unchanged coordinates so arms-model.js, fire.js, muzzle.js, casings.js stay 100% aligned
  const a = THREE.MathUtils.degToRad(c.gripAngle);
  const sockets = {};
  for (const n of ['gripR', 'gripL', 'supportThumb', 'muzzle', 'port']) { const o = new THREE.Object3D(); o.name = n; root.add(o); sockets[n] = o; }
  for (const n of ['gripR', 'gripL']) { sockets[n].position.copy(gp(0.0108, -0.012)); sockets[n].rotation.x = -a; }
  sockets.supportThumb.position.copy(gp(0.07, -0.016, -0.026));
  sockets.muzzle.position.copy(gp(...c.sockets.muzzle));
  sockets.port.position.copy(gp(c.sockets.port[0], c.sockets.port[1], c.sockets.port[2]));

  return { root, parts: { frame, slide, barrel, trigger, magazine, slideStop, magRelease }, sockets };
}
